"""The weekly race and the treat riding on it."""

import uuid
from datetime import date, datetime

from sqlalchemy import Date, DateTime, ForeignKey, String, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base


def link(target: str, **kw) -> Mapped[uuid.UUID]:
    return mapped_column(ForeignKey(target, ondelete="CASCADE"), **kw)


class RaceEntry(Base):
    """One person's study target for one week. Joining shares that week's progress."""

    __tablename__ = "race_entries"
    __table_args__ = (UniqueConstraint("user_id", "week_start"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    workspace_id: Mapped[uuid.UUID] = link("workspaces.id", index=True)
    user_id: Mapped[uuid.UUID] = link("users.id")
    week_start: Mapped[date] = mapped_column(Date)
    target_minutes: Mapped[int]
    joined_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))


class RaceTreat(Base):
    __tablename__ = "race_treats"
    __table_args__ = (UniqueConstraint("workspace_id", "week_start"),)

    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    workspace_id: Mapped[uuid.UUID] = link("workspaces.id")
    week_start: Mapped[date] = mapped_column(Date)
    treat: Mapped[str] = mapped_column(String(60))
    proposed_by: Mapped[uuid.UUID] = link("users.id")
    agreed: Mapped[bool] = mapped_column(default=False)
    received_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))