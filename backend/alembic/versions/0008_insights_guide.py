"""task move history and guide answers

Revision ID: 0008
Revises: 0007
"""

import sqlalchemy as sa
from alembic import op

revision = "0008"
down_revision = "0007"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.create_table(
        "task_moves",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("task_id", sa.Uuid(), sa.ForeignKey("tasks.id", ondelete="CASCADE"), nullable=False),
        sa.Column("from_date", sa.Date(), nullable=False),
        sa.Column("to_date", sa.Date(), nullable=False),
    )
    op.create_index("ix_task_moves_task_id", "task_moves", ["task_id"])
    op.create_table(
        "guide_answers",
        sa.Column("id", sa.Uuid(), primary_key=True),
        sa.Column("user_id", sa.Uuid(), sa.ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("step", sa.String(20), nullable=False),
        sa.Column("question", sa.Integer(), nullable=False),
        sa.Column("correct", sa.Boolean(), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), server_default=sa.func.now(), nullable=False),
    )
    op.create_index("ix_guide_answers_user_id", "guide_answers", ["user_id"])
    op.create_table(
        "guide_tasks",
        sa.Column("task_id", sa.Uuid(), sa.ForeignKey("tasks.id", ondelete="CASCADE"), primary_key=True),
        sa.Column("step", sa.String(20), nullable=False),
    )


def downgrade() -> None:
    op.drop_table("guide_tasks")
    op.drop_index("ix_guide_answers_user_id", "guide_answers")
    op.drop_table("guide_answers")
    op.drop_index("ix_task_moves_task_id", "task_moves")
    op.drop_table("task_moves")