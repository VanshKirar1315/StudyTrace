"""History the models learn from, and answers to the guide's short checks."""

import uuid
from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, String, Uuid, func
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.user import utcnow


def pk() -> Mapped[uuid.UUID]:
    return mapped_column(Uuid, primary_key=True, default=uuid.uuid4)


def link(target: str, **kw) -> Mapped[uuid.UUID]:
    return mapped_column(ForeignKey(target, ondelete="CASCADE"), **kw)


class TaskMove(Base):
    """An unfinished task pushed to a later day."""

    __tablename__ = "task_moves"

    id: Mapped[uuid.UUID] = pk()
    task_id: Mapped[uuid.UUID] = link("tasks.id", index=True)
    from_date: Mapped[date] = mapped_column(Date)
    to_date: Mapped[date] = mapped_column(Date)


class GuideAnswer(Base):
    __tablename__ = "guide_answers"

    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = link("users.id", index=True)
    step: Mapped[str] = mapped_column(String(20))
    question: Mapped[int]
    correct: Mapped[bool]
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, server_default=func.now())


class GuideTask(Base):
    """A task the guide added, so finishing it counts as practice for that step."""

    __tablename__ = "guide_tasks"

    task_id: Mapped[uuid.UUID] = link("tasks.id", primary_key=True)
    step: Mapped[str] = mapped_column(String(20))