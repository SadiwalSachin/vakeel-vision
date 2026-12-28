from langchain_core.documents import Document as ChunkDocument
from sqlmodel import Session, delete, select

from app.models import (
    AnalysisFinding,
    ChunkEmbedding,
    DocumentAnalysis,
    DocumentChunk,
    DocumentContent,
)
from app.services.embedding_service import (
    EMBEDDING_MODEL,
    EMBEDDING_MODEL_VERSION,
    generate_document_embeddings,
)


def embed_chunks(chunks: list[ChunkDocument]) -> list[list[float]]:
    """Embed chunk texts. Call this BEFORE opening a DB transaction,
    so slow network calls don't hold database locks."""
    return generate_document_embeddings([chunk.page_content for chunk in chunks])


def save_document_chunks(
    session: Session,
    document_id: int,
    chunks: list[ChunkDocument],
    embeddings: list[list[float]],
) -> int:
    """Stage chunk and embedding rows for a document. Caller commits."""
    if len(chunks) != len(embeddings):
        raise ValueError("Each chunk must have exactly one embedding.")

    chunk_records = [
        DocumentChunk(
            document_id=document_id,
            chunk_index=index,
            text=chunk.page_content,
            page_number=(
                chunk.metadata["page"] + 1
                if isinstance(chunk.metadata.get("page"), int)
                else None
            ),
            start_index=chunk.metadata.get("start_index"),
        )
        for index, chunk in enumerate(chunks)
    ]

    session.add_all(chunk_records)
    session.flush()  # assigns chunk ids

    session.add_all(
        ChunkEmbedding(
            chunk_id=chunk_record.id,
            model_name=EMBEDDING_MODEL,
            model_version=EMBEDDING_MODEL_VERSION,
            embedding=embedding,
        )
        for chunk_record, embedding in zip(chunk_records, embeddings)
    )

    return len(chunk_records)


def delete_document_index(session: Session, document_id: int) -> None:
    """Stage deletion of every row that belongs to a document. Caller commits."""
    chunk_ids = select(DocumentChunk.id).where(
        DocumentChunk.document_id == document_id
    )

    analysis_ids = select(DocumentAnalysis.id).where(
        DocumentAnalysis.document_id == document_id
    )

    # Children first, to satisfy the foreign keys.
    session.exec(delete(AnalysisFinding).where(AnalysisFinding.analysis_id.in_(analysis_ids)))
    session.exec(delete(DocumentAnalysis).where(DocumentAnalysis.document_id == document_id))
    session.exec(delete(ChunkEmbedding).where(ChunkEmbedding.chunk_id.in_(chunk_ids)))
    session.exec(delete(DocumentChunk).where(DocumentChunk.document_id == document_id))
    session.exec(delete(DocumentContent).where(DocumentContent.document_id == document_id))
