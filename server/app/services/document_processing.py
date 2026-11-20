from dataclasses import dataclass

from langchain_core.documents import Document

from app.services.document_storage import get_uploaded_file_path
from app.services.langchain_pdf_processing import chunk_pages
from app.services.pdf_extraction import extract_pdf_pages
from app.services.text_preprocessing import normalize_document_text


@dataclass
class ProcessedPdf:
    text: str
    page_count: int
    chunks: list[Document]


def process_stored_pdf(storage_key: str) -> ProcessedPdf:
    """Parse a stored PDF once and return its full text, page count and chunks."""
    file_path = get_uploaded_file_path(storage_key=storage_key)

    pages = extract_pdf_pages(file_path=file_path)

    return ProcessedPdf(
        text=normalize_document_text("\n\n".join(pages)),
        page_count=len(pages),
        chunks=chunk_pages(pages),
    )
