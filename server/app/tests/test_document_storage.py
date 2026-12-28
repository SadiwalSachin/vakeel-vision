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
from app.models import ChunkEmbedding, Document, DocumentChunk, DocumentContent, User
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
    monkeypatch.setattr(
        routes, "embed_chunks", lambda chunks: [[0.0] * 1536 for _ in chunks]
    )

    try:
        with TestClient(app, raise_server_exceptions=False) as client:
            yield SimpleNamespace(client=client, engine=engine, folder=tmp_path)
    finally:
        app.dependency_overrides.clear()


def make_pdf(text):
    """Build a minimal one-page PDF; empty text acts like a scanned page."""
    stream = f"BT /F1 12 Tf 60 700 Td ({text}) Tj ET" if text else ""
    objects = [
        "<</Type/Catalog/Pages 2 0 R>>",
        "<</Type/Pages/Kids[3 0 R]/Count 1>>",
        "<</Type/Page/Parent 2 0 R/MediaBox[0 0 612 792]/Contents 4 0 R"
        "/Resources<</Font<</F1 5 0 R>>>>>>",
        f"<</Length {len(stream)}>>stream\n{stream}\nendstream",
        "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
    ]
    body, offsets = "%PDF-1.4\n", []
    for number, value in enumerate(objects, start=1):
        offsets.append(len(body))
        body += f"{number} 0 obj\n{value}\nendobj\n"
    xref = "".join(f"{offset:010d} 00000 n \n" for offset in offsets)
    body += (
        f"xref\n0 6\n0000000000 65535 f \n{xref}"
        f"trailer<</Size 6/Root 1 0 R>>\nstartxref\n{len(body)}\n%%EOF"
    )
    return body.encode()


def upload(env, content):
    return env.client.post(
        "/documents/upload",
        files={"file": ("contract.pdf", content, "application/pdf")},
    )


def test_deleting_pdf_removes_file_and_rows(env):
    response = upload(env, make_pdf("Fee is INR 45000"))
    assert response.status_code == 201
    assert response.json()["status"] == "processed"
    assert len(list(env.folder.iterdir())) == 1

    response = env.client.delete(f"/documents/{response.json()['id']}")

    assert response.status_code == 204
    assert list(env.folder.iterdir()) == []
    with Session(env.engine) as session:
        for model in (Document, DocumentContent, DocumentChunk, ChunkEmbedding):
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


def test_pdf_without_text_is_rejected_and_file_removed(env):
    assert upload(env, make_pdf("")).status_code == 422
    assert list(env.folder.iterdir()) == []


def test_delete_rejects_path_outside_upload_folder(env):
    with pytest.raises(ValueError):
        storage.delete_uploaded_file("../outside.pdf")
