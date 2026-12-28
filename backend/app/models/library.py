"""Notes, links and files, plus the chat between the two study partners."""

import uuid
from datetime import datetime

from sqlalchemy import JSON, DateTime, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.collab import link, moment, pk
from app.models.user import Timestamps


class Resource(Timestamps, Base):
    __tablename__ = "resources"

    id: Mapped[uuid.UUID] = pk()
    user_id: Mapped[uuid.UUID] = link("users.id", index=True)
    kind: Mapped[str] = mapped_column(String(10))  # note, link or file
    title: Mapped[str] = mapped_column(String(120))
    body: Mapped[str] = mapped_column(Text, default="")
    url: Mapped[str] = mapped_column(String(500), default="")
    tags: Mapped[list[str]] = mapped_column(JSON, default=list)
    shared: Mapped[bool] = mapped_column(default=False)
    file_name: Mapped[str] = mapped_column(String(200), default="")
    file_size: Mapped[int] = mapped_column(default=0)
    # Random name on disk. The uploaded name is never used as a path.
    stored_name: Mapped[str] = mapped_column(String(40), default="")


class Message(Base):
    __tablename__ = "messages"

    id: Mapped[uuid.UUID] = pk()
    # Tied to the two people, not the workspace, so a later partner can never read it.
    sender_id: Mapped[uuid.UUID] = link("users.id", index=True)
    recipient_id: Mapped[uuid.UUID] = link("users.id", index=True)
    # text, sticker, image, video, audio or document
    kind: Mapped[str] = mapped_column(String(10), default="text", server_default="text")
    body: Mapped[str] = mapped_column(String(2000), default="")
    file_name: Mapped[str] = mapped_column(String(200), default="", server_default="")
    file_size: Mapped[int] = mapped_column(default=0, server_default="0")
    stored_name: Mapped[str] = mapped_column(String(40), default="", server_default="")
    created_at: Mapped[datetime] = moment()
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))