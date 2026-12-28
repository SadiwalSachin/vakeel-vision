from functools import lru_cache

import httpx
from google.genai import errors as genai_errors
from langchain_google_genai import GoogleGenerativeAIEmbeddings
from langchain_google_genai._common import GoogleGenerativeAIError
from tenacity import (
    retry,
    retry_if_exception_type,
    stop_after_attempt,
    wait_exponential,
)

EMBEDDING_DIMENSIONS = 1536
EMBEDDING_MODEL = "gemini-embedding-2"
EMBEDDING_MODEL_VERSION = str(EMBEDDING_DIMENSIONS)

# The Gemini API accepts at most 100 texts per embedding request.
EMBEDDING_BATCH_SIZE = 100

# Every error the Gemini SDK / LangChain wrapper raises for API failures,
# including timeouts and dropped connections.
# Routes catch this to return a clean 502 instead of a 500.
AI_SERVICE_ERRORS = (
    GoogleGenerativeAIError,
    genai_errors.APIError,
    httpx.TransportError,
)

# Retry transient API failures (rate limits, timeouts) with exponential backoff.
_retry_transient = retry(
    retry=retry_if_exception_type(AI_SERVICE_ERRORS),
    stop=stop_after_attempt(3),
    wait=wait_exponential(multiplier=1, min=1, max=10),
    reraise=True,
)


@lru_cache(maxsize=1)
def get_embedding_model() -> GoogleGenerativeAIEmbeddings:
    """Create the Gemini embedding client once and reuse it."""
    return GoogleGenerativeAIEmbeddings(
        model=EMBEDDING_MODEL,
        output_dimensionality=EMBEDDING_DIMENSIONS,
    )


def _validate_dimensions(embedding: list[float]) -> None:
    if len(embedding) != EMBEDDING_DIMENSIONS:
        raise ValueError(
            f"Expected {EMBEDDING_DIMENSIONS} dimensions, "
            f"received {len(embedding)}."
        )


@_retry_transient
def _embed_document_batch(inputs: list[str]) -> list[list[float]]:
    return get_embedding_model().embed_documents(
        inputs,
        batch_size=EMBEDDING_BATCH_SIZE,
        task_type="RETRIEVAL_DOCUMENT",
    )


def generate_document_embeddings(texts: list[str]) -> list[list[float]]:
    """Embed many document chunks using batched API calls (100 per request)."""
    if not texts:
        return []

    if any(not text or not text.strip() for text in texts):
        raise ValueError("Text to embed cannot be empty.")

    # Gemini Embedding 2 uses task instructions in the text input.
    inputs = [
        "task: search_document\n"
        "title: Legal document chunk\n"
        f"text: {text.strip()}"
        for text in texts
    ]

    embeddings: list[list[float]] = []

    # Batch here (not only inside the SDK) so a retry repeats one batch, not all.
    for start in range(0, len(inputs), EMBEDDING_BATCH_SIZE):
        embeddings.extend(
            _embed_document_batch(inputs[start:start + EMBEDDING_BATCH_SIZE])
        )

    if len(embeddings) != len(texts):
        raise ValueError(
            f"Expected {len(texts)} embeddings, received {len(embeddings)}."
        )

    for embedding in embeddings:
        _validate_dimensions(embedding)

    return embeddings


@_retry_transient
def generate_query_embedding(query: str) -> list[float]:
    """Generate an embedding for a user query."""
    if not query or not query.strip():
        raise ValueError("Query to embed cannot be empty.")

    # Gemini Embedding 2 uses task instructions in the text input.
    query_input = (
        "task: search_query\n"
        "title: User search query\n"
        f"text: {query.strip()}"
    )

    embedding = get_embedding_model().embed_query(
        query_input,
        task_type="RETRIEVAL_QUERY",
    )

    _validate_dimensions(embedding)

    return embedding
