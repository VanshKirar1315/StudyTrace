"""chat attachments and stickers

Revision ID: 0007
Revises: 0006
"""

import sqlalchemy as sa
from alembic import op

revision = "0007"
down_revision = "0006"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column("messages", sa.Column("kind", sa.String(10), nullable=False, server_default="text"))
    op.add_column("messages", sa.Column("file_name", sa.String(200), nullable=False, server_default=""))
    op.add_column("messages", sa.Column("file_size", sa.Integer(), nullable=False, server_default="0"))
    op.add_column("messages", sa.Column("stored_name", sa.String(40), nullable=False, server_default=""))


def downgrade() -> None:
    for column in ("stored_name", "file_size", "file_name", "kind"):
        op.drop_column("messages", column)