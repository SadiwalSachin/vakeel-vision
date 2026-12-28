"""mark already-indexed documents as processed

Uploads used to stay at status "uploaded" even after they were fully
chunked and embedded. The frontend now enables Q&A for "processed"
documents, so promote every document that already has embeddings.

Revision ID: 7b3f9a1c2d4e
Revises: 062e3cc0de7c
Create Date: 2026-11-20 12:00:00.000000

"""

from typing import Sequence, Union

from alembic import op


revision: str = '7b3f9a1c2d4e'
down_revision: Union[str, Sequence[str], None] = '062e3cc0de7c'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.execute(
        """
        UPDATE document
        SET status = 'processed'
        WHERE status = 'uploaded'
          AND EXISTS (
              SELECT 1
              FROM documentchunk c
              JOIN chunk_embedding e ON e.chunk_id = c.id
              WHERE c.document_id = document.id
          )
        """
    )


def downgrade() -> None:
    # Data-only migration; the previous status can't be told apart reliably.
    pass
