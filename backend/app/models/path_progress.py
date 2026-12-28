"""A person's progress on the built-in career paths. The outlines themselves live in code."""

import uuid

from sqlalchemy import ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def owner(target: str) -> Mapped[uuid.UUID]:
    return mapped_column(ForeignKey(target, ondelete="CASCADE"), primary_key=True)


class PathTick(Base):
    __tablename__ = "path_ticks"

    user_id: Mapped[uuid.UUID] = owner("users.id")
    slug: Mapped[str] = mapped_column(String(40), primary_key=True)
    node_key: Mapped[str] = mapped_column(String(12), primary_key=True)


class PathShare(Base):
    """A row means the partner may see which topics are ticked."""

    __tablename__ = "path_shares"

    user_id: Mapped[uuid.UUID] = owner("users.id")
    slug: Mapped[str] = mapped_column(String(40), primary_key=True)


class PathTask(Base):
    """A task practises at most one topic."""

    __tablename__ = "path_tasks"

    task_id: Mapped[uuid.UUID] = owner("tasks.id")
    slug: Mapped[str] = mapped_column(String(40))
    node_key: Mapped[str] = mapped_column(String(12))