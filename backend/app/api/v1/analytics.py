"""Your own study numbers. Nothing here ever reads another person's records."""

from datetime import date, timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.models import StudySession, Subject, Task
from app.services.collab_service import active_days, streak
from app.services.study_service import seconds_by_day, seconds_by_hour, today_for

router = APIRouter(prefix="/analytics", tags=["analytics"])

NAMED_SUBJECTS = 4
HEATMAP_WEEKS = 16
TASK_WEEKS = 6


def _best_streak(days: set[date]) -> int:
    best = run = 0
    previous = None
    for day in sorted(days):
        run = run + 1 if previous and day - previous == timedelta(days=1) else 1
        best, previous = max(best, run), day
    return best


@router.get("")
def analytics(days: int = Query(30), auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    if days not in (7, 30, 90):
        raise HTTPException(422, "Choose 7, 30 or 90 days.")
    user = auth.user
    today = today_for(user.timezone)
    span = [today - timedelta(days=i) for i in range(days - 1, -1, -1)]
    chosen = set(span)
    monday = today - timedelta(days=today.weekday())

    sessions = list(db.scalars(select(StudySession).where(StudySession.user_id == user.id)))
    totals = seconds_by_day(sessions, user.timezone)
    per_day: dict[date, float] = {}
    all_time: dict = {}
    in_range: dict = {}
    for (day, subject_id), seconds in totals.items():
        per_day[day] = per_day.get(day, 0) + seconds
        all_time[subject_id] = all_time.get(subject_id, 0) + seconds
        if day in chosen:
            in_range[subject_id] = in_range.get(subject_id, 0) + seconds

    # Colour slots come from all-time totals, so changing the range does not repaint a subject.
    names = {s.id: s.name for s in db.scalars(select(Subject).where(Subject.user_id == user.id))}
    ranked = sorted(all_time, key=lambda key: (-all_time[key], str(key)))[:NAMED_SUBJECTS]
    subjects = [
        {"name": names.get(key, "No subject"), "slot": slot, "minutes": int(in_range[key] // 60)}
        for slot, key in enumerate(ranked) if in_range.get(key, 0) >= 60
    ]
    other = sum(v for key, v in in_range.items() if key not in ranked)
    if other >= 60:
        subjects.append({"name": "Other", "slot": None, "minutes": int(other // 60)})

    tasks = [t for t in db.scalars(select(Task).where(Task.user_id == user.id)) if t.status != "cancelled"]
    due = [t for t in tasks if t.planned_date in chosen]
    weeks = []
    for i in range(TASK_WEEKS - 1, -1, -1):
        start = monday - timedelta(weeks=i)
        week = [t for t in tasks if start <= t.planned_date < start + timedelta(days=7)]
        weeks.append({"start": start, "planned": len(week), "done": sum(t.status == "completed" for t in week)})

    first = monday - timedelta(weeks=HEATMAP_WEEKS - 1)
    heat = [first + timedelta(days=i) for i in range((today - first).days + 1)]
    hours = seconds_by_hour(sessions, user.timezone, chosen)
    total = sum(per_day.get(d, 0) for d in span)
    active = active_days(db, user)
    return {
        "days": days,
        "total_minutes": int(total // 60),
        "average_minutes": int(total // 60 // days),
        "target_minutes": user.daily_target_minutes,
        "tasks_planned": len(due),
        "tasks_done": sum(t.status == "completed" for t in due),
        "streak": streak(db, user),
        "best_streak": _best_streak(active),
        "daily": [{"date": d, "minutes": int(per_day.get(d, 0) // 60)} for d in span],
        "subjects": subjects,
        "heatmap": [{"date": d, "minutes": int(per_day.get(d, 0) // 60)} for d in heat],
        "weeks": weeks,
        # Two-hour blocks: 12 am-2 am, 2-4 am and so on.
        "hours": [int((hours[h] + hours[h + 1]) // 60) for h in range(0, 24, 2)],
    }