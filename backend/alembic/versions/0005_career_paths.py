"""career path progress

Revision ID: 0005
Revises: 0004
"""

import sqlalchemy as sa
from alembic import op

revision = "0005"
down_revision = "0004"
branch_labels = None
depends_on = None


def _owner(name: str, target: str) -> sa.Column:
    return sa.Column(name, sa.Uuid(), sa.ForeignKey(target, ondelete="CASCADE"), primary_key=True)


def upgrade() -> None:
    op.create_table(
        "path_ticks",
        _owner("user_id", "users.id"),
        sa.Column("slug", sa.String(40), primary_key=True),
        sa.Column("node_key", sa.String(12), primary_key=True),
    )
    op.create_table(
        "path_shares",
        _owner("user_id", "users.id"),
        sa.Column("slug", sa.String(40), primary_key=True),
    )
    op.create_table(
        "path_tasks",
        _owner("task_id", "tasks.id"),
        sa.Column("slug", sa.String(40), nullable=False),
        sa.Column("node_key", sa.String(12), nullable=False),
    )


def downgrade() -> None:
    for table in ("path_tasks", "path_shares", "path_ticks"):
        op.drop_table(table)