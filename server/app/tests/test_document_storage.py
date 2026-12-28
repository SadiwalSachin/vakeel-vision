from types import SimpleNamespace

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import event
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine, select

from app.api.dependencies.auth import get_current_user
from app.api.routes import documents as routes
from app.db.dependencies import get_session
from app.main import app
from app.models import ChunkEmbedding, Document, DocumentChunk, User
from app.services import document_storage as storage


@pytest.fixture
def env(tmp_path, monkeypatch):
    engine = create_engine(
        "sqlite://",
        connect_args={"check_same_thread": False},
        poolclass=StaticPool,
    )

    # SQLite ignores foreign keys by default; PostgreSQL always enforces them.
    @event.listens_for(engine, "connect")
    def enable_foreign_keys(connection, _):
        connection.execute("PRAGMA foreign_keys=ON")

    SQLModel.metadata.create_all(engine)

    with Session(engine) as session:
        user = User(email="test@example.com", name="Test User")
        session.add(user)
        session.commit()
        user_id = user.id

    def override_session():
        with Session(engine) as session:
            yield session

    app.dependency_overrides[get_session] = override_session
    app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(id=user_id)

    # Keep files in a temporary folder and avoid calling the embedding API.
    monkeypatch.setattr(storage, "UPLOAD_DIR", tmp_path)
    monkeypatch.setattr(routes, "extract_stored_pdf", lambda storage_key: ("text", 1))
    monkeypatch.setattr(
        routes,
        "prepare_stored_pdf_chunks",
        lambda storage_key: [SimpleNamespace(page_content="text", metadata={"page": 0})],
    )
    monkeypatch.setattr(
        routes, "generate_document_embedding", lambda text: [0.0] * 1536
    )

    try:
        with TestClient(app, raise_server_exceptions=False) as client:
            yield SimpleNamespace(client=client, engine=engine, folder=tmp_path)
    finally:
        app.dependency_overrides.clear()


def upload(env, content):
    return env.client.post(
        "/documents/upload",
        files={"file": ("contract.pdf", content, "application/pdf")},
    )


def test_deleting_pdf_removes_file_and_rows(env):
    response = upload(env, b"%PDF-1.4 test")
    assert response.status_code == 201
    assert len(list(env.folder.iterdir())) == 1

    response = env.client.delete(f"/documents/{response.json()['id']}")

    assert response.status_code == 204
    assert list(env.folder.iterdir()) == []
    with Session(env.engine) as session:
        for model in (Document, DocumentChunk, ChunkEmbedding):
            assert session.exec(select(model)).all() == []


@pytest.mark.parametrize(
    "content, expected_status",
    [
        (b"", 400),
        (b"not a pdf", 400),
        (b"%PDF-" + b"x" * storage.MAX_UPLOAD_SIZE_BYTES, 413),
    ],
    ids=["empty", "not-a-pdf", "too-large"],
)
def test_rejected_upload_returns_clear_error_and_leaves_no_file(
    env, content, expected_status
):
    assert upload(env, content).status_code == expected_status
    assert list(env.folder.iterdir()) == []


def test_failed_processing_removes_uploaded_file(env, monkeypatch):
    monkeypatch.setattr(routes, "extract_stored_pdf", lambda storage_key: ("", 1))

    assert upload(env, b"%PDF-1.4 scanned").status_code == 422
    assert list(env.folder.iterdir()) == []


def test_delete_rejects_path_outside_upload_folder(env):
    with pytest.raises(ValueError):
        storage.delete_uploaded_file("../outside.pdf")
