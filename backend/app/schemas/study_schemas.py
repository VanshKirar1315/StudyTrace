import uuid
from datetime import date, datetime, time
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator

Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=160)]
SubjectName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=60)]
StoredStatus = Literal["not_started", "in_progress", "completed", "cancelled"]


class SubjectIn(BaseModel):
    name: SubjectName


class SubjectOut(SubjectIn):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID


class TaskIn(BaseModel):
    title: Title
    subject_id: uuid.UUID | None = None
    topic: str = Field(default="", max_length=120)
    description: str = Field(default="", max_length=2000)
    planned_date: date
    priority: int = Field(default=2, ge=1, le=3)
    estimated_minutes: int = Field(default=30, ge=5, le=960)
    start_time: time | None = None
    end_time: time | None = None
    status: StoredStatus = "not_started"

    @model_validator(mode="after")
    def times_in_order(self):
        if self.start_time and self.end_time and self.end_time <= self.start_time:
            raise ValueError("End time must be after start time")
        return self


class TaskOut(BaseModel):
    id: uuid.UUID
    title: str
    subject_id: uuid.UUID | None
    topic: str
    description: str
    planned_date: date
    priority: int
    estimated_minutes: int
    actual_minutes: int
    start_time: time | None
    end_time: time | None
    status: str  # also "pending": past its date and still not done
    completed_at: datetime | None


class StartIn(BaseModel):
    subject_id: uuid.UUID | None = None
    task_id: uuid.UUID | None = None
    topic: str = Field(default="", max_length=120)


class EndIn(BaseModel):
    # For a timer left running by mistake: keep only this many minutes.
    keep_minutes: int | None = Field(default=None, ge=1)


class SessionOut(BaseModel):
    id: uuid.UUID
    subject_id: uuid.UUID | None
    task_id: uuid.UUID | None
    topic: str
    started_at: datetime
    ended_at: datetime | None
    seconds: int
    running: bool