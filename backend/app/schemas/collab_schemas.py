import uuid
from datetime import date
from typing import Annotated, Literal

from pydantic import BaseModel, Field, StringConstraints

Short = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120)]
Message = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=280)]
Unit = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=30)]


class JoinIn(BaseModel):
    code: str = Field(max_length=20)


class SharingIn(BaseModel):
    share_study_time: bool


class ShareIn(BaseModel):
    shared: bool


class GoalIn(BaseModel):
    title: Short
    together: bool = False  # one goal that both people add to
    shared: bool = False  # personal goal the partner may see
    target: int = Field(ge=1, le=100_000)
    unit: Unit
    due_date: date | None = None


class ProgressIn(BaseModel):
    amount: int = Field(ge=1, le=100_000)


class MilestoneIn(BaseModel):
    title: Short


class MilestoneDoneIn(BaseModel):
    done: bool


class ReactionIn(BaseModel):
    item_key: str = Field(max_length=50)
    kind: Literal["clap", "fire", "proud"]


class ReplyIn(BaseModel):
    item_key: str = Field(max_length=50)
    text: Message


class CheerIn(BaseModel):
    text: Message


class NotificationOut(BaseModel):
    id: uuid.UUID
    text: str
    created_at: str
    read: bool