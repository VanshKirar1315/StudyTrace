import uuid
from datetime import date, datetime, time

from sqlalchemy import Date, DateTime, ForeignKey, Index, String, Time, UniqueConstraint, Uuid, text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.user import Timestamps


def pk() -> Mapped[uuid.UUID]:
    return mapped_column(Uuid, primary_key=True, default=uuid.uuid4)


def owner() -> Mapped[uuid.UUID]:
    return mapped_column(ForeignKey("users.id", ondelete="CASCADE"))


def subject_link() -> Mapped[uuid.UUID | None]:
    return mapped_column(ForeignKey("subjects.id", ondelete="SET NULL"))


class Subject(Timestamps, Base):
    __tablename__ = "subjects"
    __table_args__ = (UniqueConstraint("user_id", "name"),)

    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = owner()
    name: Mapped[str] = mapped_column(String(60))


class Task(Timestamps, Base):
    __tablename__ = "tasks"
    __table_args__ = (Index("ix_tasks_user_date", "user_id", "planned_date"),)

    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = owner()
    subject_id: Mapped[uuid.UUID | None] = subject_link()
    title: Mapped[str] = mapped_column(String(160))
    topic: Mapped[str] = mapped_column(String(120), default="")
    description: Mapped[str] = mapped_column(String(2000), default="")
    planned_date: Mapped[date] = mapped_column(Date)
    priority: Mapped[int] = mapped_column(default=2)  # 1 low, 2 medium, 3 high
    estimated_minutes: Mapped[int] = mapped_column(default=30)
    start_time: Mapped[time | None] = mapped_column(Time)
    end_time: Mapped[time | None] = mapped_column(Time)
    status: Mapped[str] = mapped_column(String(20), default="not_started")
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class StudySession(Timestamps, Base):
    __tablename__ = "study_sessions"
    __table_args__ = (
        Index("ix_sessions_user_started", "user_id", "started_at"),
        # The database itself allows only one unfinished session per person.
        Index(
            "uq_one_active_session",
            "user_id",
            unique=True,
            postgresql_where=text("ended_at IS NULL"),
            sqlite_where=text("ended_at IS NULL"),
        ),
    )

    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = owner()
    subject_id: Mapped[uuid.UUID | None] = subject_link()
    task_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("tasks.id", ondelete="SET NULL"))
    topic: Mapped[str] = mapped_column(String(120), default="")
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    segments: Mapped[list["SessionSegment"]] = relationship(
        cascade="all, delete-orphan", order_by="SessionSegment.started_at", lazy="selectin"
    )


class SessionSegment(Base):
    """One stretch between pauses. Study time is the sum of these."""

    __tablename__ = "session_segments"

    id: Mapped[uuid.UUID] = pk()
    session_id: Mapped[uuid.UUID] = mapped_column(
        ForeignKey("study_sessions.id", ondelete="CASCADE"), index=True
    )
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ended_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))