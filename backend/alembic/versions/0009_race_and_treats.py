"""weekly race and treats

Revision ID: 0009
Revises: 0008
"""

import sqlalchemy as sa
from alembic import op

revision = "0009"
down_revision = "0008"
branch_labels = None
depends_on = None


def _ref(name: str, target: str) -> sa.Column:
    return sa.Column(name, sa.Uuid(), sa.ForeignKey(target, ondelete="CASCADE"), nullable=False)


def upgrade() -> None:
    op.create_table(
        "race_entries",
        sa.Column("id", sa.Uuid(), primary_key=True),
        _ref("workspace_id", "workspaces.id"),
        _ref("user_id", "users.id"),
        sa.Column("week_start", sa.Date(), nullable=False),
        sa.Column("target_minutes", sa.Integer(), nullable=False),
        sa.Column("joined_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("user_id", "week_start"),
    )
    op.create_index("ix_race_entries_workspace_id", "race_entries", ["workspace_id"])
    op.create_table(
        "race_treats",
        sa.Column("id", sa.Uuid(), primary_key=True),
        _ref("workspace_id", "workspaces.id"),
        sa.Column("week_start", sa.Date(), nullable=False),
        sa.Column("treat", sa.String(60), nullable=False),
        _ref("proposed_by", "users.id"),
        sa.Column("agreed", sa.Boolean(), nullable=False),
        sa.Column("received_at", sa.DateTime(timezone=True)),
        sa.UniqueConstraint("workspace_id", "week_start"),
    )


def downgrade() -> None:
    op.drop_table("race_treats")
    op.drop_index("ix_race_entries_workspace_id", "race_entries")
    op.drop_table("race_entries")