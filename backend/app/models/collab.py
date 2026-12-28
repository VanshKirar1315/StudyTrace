"""Shared workspace: two members, things they chose to share, goals and messages about them."""

import uuid
from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, String, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.user import Timestamps, utcnow


def pk() -> Mapped[uuid.UUID]:
    return mapped_column(Uuid, primary_key=True, default=uuid.uuid4)


def link(target: str, **kw) -> Mapped[uuid.UUID]:
    return mapped_column(ForeignKey(target, ondelete="CASCADE"), **kw)


def moment() -> Mapped[datetime]:
    return mapped_column(DateTime(timezone=True), default=utcnow, server_default=func.now())


class Workspace(Timestamps, Base):
    __tablename__ = "workspaces"

    id: Mapped[uuid.UUID] = pk()


class WorkspaceMember(Timestamps, Base):
    __tablename__ = "workspace_members"

    # user_id is the key, so a person can only be in one workspace.
    user_id: Mapped[uuid.UUID] = link("users.id", primary_key=True)
    workspace_id: Mapped[uuid.UUID] = link("workspaces.id", index=True)
    share_study_time: Mapped[bool] = mapped_column(default=False)


class WorkspaceInvite(Timestamps, Base):
    __tablename__ = "workspace_invites"

    id: Mapped[uuid.UUID] = pk()
    workspace_id: Mapped[uuid.UUID] = link("workspaces.id", index=True)
    code_hash: Mapped[str] = mapped_column(String(64), unique=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class TaskShare(Base):
    """A task is private unless it has a row here."""

    __tablename__ = "task_shares"

    task_id: Mapped[uuid.UUID] = link("tasks.id", primary_key=True)


class Goal(Timestamps, Base):
    __tablename__ = "goals"

    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = link("users.id", index=True)
    # Set for a goal both people work on together.
    workspace_id: Mapped[uuid.UUID | None] = mapped_column(
        ForeignKey("workspaces.id", ondelete="CASCADE"), index=True
    )
    title: Mapped[str] = mapped_column(String(120))
    # For a personal goal: may the partner see it?
    shared: Mapped[bool] = mapped_column(default=False)
    target: Mapped[int]
    unit: Mapped[str] = mapped_column(String(30))
    due_date: Mapped[date | None] = mapped_column(Date)

    milestones: Mapped[list["Milestone"]] = relationship(
        cascade="all, delete-orphan", order_by="Milestone.created_at", lazy="selectin"
    )
    progress: Mapped[list["GoalProgress"]] = relationship(
        cascade="all, delete-orphan", order_by="GoalProgress.created_at", lazy="selectin"
    )


class Milestone(Base):
    __tablename__ = "milestones"

    id: Mapped[uuid.UUID] = pk()
    goal_id: Mapped[uuid.UUID] = link("goals.id", index=True)
    title: Mapped[str] = mapped_column(String(120))
    done_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    done_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = moment()


class GoalProgress(Base):
    __tablename__ = "goal_progress"

    id: Mapped[uuid.UUID] = pk()
    goal_id: Mapped[uuid.UUID] = link("goals.id", index=True)
    user_id: Mapped[uuid.UUID] = link("users.id")
    amount: Mapped[int]
    created_at: Mapped[datetime] = moment()


class Reaction(Base):
    __tablename__ = "reactions"

    workspace_id: Mapped[uuid.UUID] = link("workspaces.id", primary_key=True)
    item_key: Mapped[str] = mapped_column(String(50), primary_key=True)
    user_id: Mapped[uuid.UUID] = link("users.id", primary_key=True)
    kind: Mapped[str] = mapped_column(String(10), primary_key=True)


class Reply(Base):
    __tablename__ = "replies"

    id: Mapped[uuid.UUID] = pk()
    workspace_id: Mapped[uuid.UUID] = link("workspaces.id", index=True)
    item_key: Mapped[str] = mapped_column(String(50))
    user_id: Mapped[uuid.UUID] = link("users.id")
    text: Mapped[str] = mapped_column(String(280))
    created_at: Mapped[datetime] = moment()


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = link("users.id", index=True)
    text: Mapped[str] = mapped_column(String(300))
    created_at: Mapped[datetime] = moment()
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))