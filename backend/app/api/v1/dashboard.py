from datetime import datetime, time, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.models import StudySession, Subject, Task
from app.services.study_service import seconds_by_day, tasks_out, today_for

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("")
def summary(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    user = auth.user
    today = today_for(user.timezone)
    week = [today - timedelta(days=i) for i in range(6, -1, -1)]

    since = datetime.combine(week[0], time(), ZoneInfo(user.timezone))
    sessions = list(db.scalars(select(StudySession).where(
        StudySession.user_id == user.id,
        or_(StudySession.started_at >= since - timedelta(days=1), StudySession.ended_at.is_(None)),
    )))
    totals = seconds_by_day(sessions, user.timezone)
    day_minutes = {d: int(sum(v for (day, _), v in totals.items() if day == d) // 60) for d in week}

    names = {s.id: s.name for s in db.scalars(select(Subject).where(Subject.user_id == user.id))}
    by_subject: dict[str, float] = {}
    for (day, subject_id), seconds in totals.items():
        if day in week:
            name = names.get(subject_id, "No subject")
            by_subject[name] = by_subject.get(name, 0) + seconds

    tasks = list(db.scalars(select(Task).where(Task.user_id == user.id).order_by(Task.planned_date, Task.priority.desc())))
    todays = [t for t in tasks if t.planned_date == today and t.status != "cancelled"]
    done = sum(t.status == "completed" for t in todays)
    open_tasks = [t for t in tasks if t.status in ("not_started", "in_progress")]

    # Score = 40% tasks, 40% study time, 20% consistency. Parts without data are left out.
    active_days = sum(1 for d in week if day_minutes[d] > 0)
    parts = []
    if todays:
        parts.append(("Tasks done", 40, done / len(todays)))
    if todays or active_days:
        parts.append(("Study time", 40, min(1, day_minutes[today] / user.daily_target_minutes)))
        parts.append(("Consistency", 20, active_days / 7))
    weight = sum(w for _, w, _ in parts)

    return {
        "today_minutes": day_minutes[today],
        "target_minutes": user.daily_target_minutes,
        "tasks_total": len(todays),
        "tasks_done": done,
        "overdue": sum(t.planned_date < today for t in open_tasks),
        "score": round(100 * sum(w * r for _, w, r in parts) / weight) if weight else None,
        "score_parts": [{"label": label, "percent": round(r * 100)} for label, _, r in parts],
        "week": [{"day": d.strftime("%a"), "hours": round(day_minutes[d] / 60, 2)} for d in week],
        "subjects": [{"name": n, "hours": round(s / 3600, 2)} for n, s in sorted(by_subject.items(), key=lambda x: -x[1])],
        "today": tasks_out(db, todays, user.timezone),
        "upcoming": tasks_out(db, [t for t in open_tasks if t.planned_date > today][:5], user.timezone),
    }