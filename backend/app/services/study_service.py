"""Time and task calculations. Days are always the user's own timezone."""

import uuid
from collections import defaultdict
from datetime import date, datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import StudySession, Task
from app.schemas.study_schemas import SessionOut, TaskOut


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def aware(value: datetime) -> datetime:
    # SQLite (tests) drops the timezone; PostgreSQL keeps it.
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def today_for(tz: str) -> date:
    return utc_now().astimezone(ZoneInfo(tz)).date()


def owned(db: Session, model, item_id: uuid.UUID, user_id: uuid.UUID):
    """Someone else's record looks exactly like a missing one."""
    item = db.get(model, item_id)
    if item is None or item.user_id != user_id:
        raise HTTPException(404, "Not found.")
    return item


def session_seconds(session: StudySession) -> int:
    now = utc_now()
    total = sum(
        (aware(s.ended_at or now) - aware(s.started_at)).total_seconds() for s in session.segments
    )
    return max(0, int(total))


def session_out(session: StudySession) -> SessionOut:
    return SessionOut(
        id=session.id,
        subject_id=session.subject_id,
        task_id=session.task_id,
        topic=session.topic,
        started_at=aware(session.started_at),
        ended_at=aware(session.ended_at) if session.ended_at else None,
        seconds=session_seconds(session),
        running=any(s.ended_at is None for s in session.segments),
    )


def seconds_by_day(sessions: list[StudySession], tz: str) -> dict[tuple[date, object], float]:
    """(local day, subject id) -> seconds. A stretch over midnight is split between days."""
    zone = ZoneInfo(tz)
    totals: dict[tuple[date, object], float] = defaultdict(float)
    for session in sessions:
        for segment in session.segments:
            start = aware(segment.started_at)
            end = aware(segment.ended_at or utc_now())
            while start < end:
                day = start.astimezone(zone).date()
                midnight = datetime.combine(day + timedelta(days=1), time(), zone)
                cut = min(end, midnight.astimezone(timezone.utc))
                totals[(day, session.subject_id)] += (cut - start).total_seconds()
                start = cut
    return totals


def seconds_by_hour(sessions: list[StudySession], tz: str, days: set[date]) -> list[float]:
    """Seconds studied in each local clock hour (0-23), counting only the given days."""
    zone = ZoneInfo(tz)
    totals = [0.0] * 24
    for session in sessions:
        for segment in session.segments:
            start = aware(segment.started_at)
            end = aware(segment.ended_at or utc_now())
            while start < end:
                local = start.astimezone(zone)
                left = 3600 - (local.minute * 60 + local.second + local.microsecond / 1e6)
                cut = min(end, start + timedelta(seconds=left))
                if local.date() in days:
                    totals[local.hour] += (cut - start).total_seconds()
                start = cut
    return totals


def tasks_out(db: Session, tasks: list[Task], tz: str) -> list[TaskOut]:
    spent: dict[uuid.UUID, int] = defaultdict(int)
    ids = [t.id for t in tasks]
    if ids:
        for session in db.scalars(select(StudySession).where(StudySession.task_id.in_(ids))):
            spent[session.task_id] += session_seconds(session)
    today = today_for(tz)
    result = []
    for task in tasks:
        status = task.status
        if status in ("not_started", "in_progress") and task.planned_date < today:
            status = "pending"
        fields = {name: getattr(task, name, None) for name in TaskOut.model_fields}
        fields.update(status=status, actual_minutes=spent[task.id] // 60)
        result.append(TaskOut(**fields))
    return result