from langchain_core.documents import Document
from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.services.text_preprocessing import normalize_document_text

# Smaller chunks give more precise retrieval; top_k=5 still sends ~7.5k chars of context.
CHUNK_SIZE = 1500
CHUNK_OVERLAP = 200


def _get_splitter(chunk_size: int, chunk_overlap: int) -> RecursiveCharacterTextSplitter:
    if chunk_size <= 0:
        raise ValueError("chunk_size must be greater than zero.")

    if chunk_overlap < 0 or chunk_overlap >= chunk_size:
        raise ValueError(
            "chunk_overlap must be non-negative and smaller than chunk_size."
        )

    return RecursiveCharacterTextSplitter(
        chunk_size=chunk_size,
        chunk_overlap=chunk_overlap,
        add_start_index=True,
    )


def chunk_pages(
    pages: list[str],
    chunk_size: int = CHUNK_SIZE,
    chunk_overlap: int = CHUNK_OVERLAP,
) -> list[Document]:
    """Split already-extracted PDF pages into chunks.

    Each chunk keeps a zero-based "page" in its metadata, so the PDF is
    parsed only once (by pypdf) instead of being re-read by a loader.
    """
    page_documents = []

    for page_index, page_text in enumerate(pages):
        normalized = normalize_document_text(page_text)

        if normalized:
            page_documents.append(
                Document(page_content=normalized, metadata={"page": page_index})
            )

    return _get_splitter(chunk_size, chunk_overlap).split_documents(page_documents)


def chunk_text(
    text: str,
    chunk_size: int = CHUNK_SIZE,
    chunk_overlap: int = CHUNK_OVERLAP,
) -> list[Document]:
    """Split plain text (no page structure) into chunks."""
    normalized = normalize_document_text(text)

    if not normalized:
        return []

    return _get_splitter(chunk_size, chunk_overlap).split_documents(
        [Document(page_content=normalized, metadata={})]
    )
