"""Who may see what. Every read of a partner's data goes through here."""

import uuid
from datetime import date, timedelta
from zoneinfo import ZoneInfo

from fastapi import HTTPException
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models import (
    Goal, Notification, StudySession, Task, TaskShare, User, WorkspaceMember,
)
from app.services.study_service import aware, seconds_by_day, session_seconds, today_for, utc_now

FEED_DAYS = 14


def membership(db: Session, user_id: uuid.UUID) -> WorkspaceMember | None:
    return db.get(WorkspaceMember, user_id)


def members(db: Session, workspace_id: uuid.UUID) -> list[WorkspaceMember]:
    return list(db.scalars(select(WorkspaceMember).where(WorkspaceMember.workspace_id == workspace_id)))


def partner_of(db: Session, user_id: uuid.UUID) -> User | None:
    mine = membership(db, user_id)
    if mine is None:
        return None
    for other in members(db, mine.workspace_id):
        if other.user_id != user_id:
            return db.get(User, other.user_id)
    return None


def need_partner(db: Session, user_id: uuid.UUID) -> tuple[WorkspaceMember, User]:
    mine, partner = membership(db, user_id), partner_of(db, user_id)
    if mine is None or partner is None:
        raise HTTPException(409, "You do not have a study partner yet.")
    return mine, partner


def first_name(user: User) -> str:
    return user.name.split()[0]


def notify(db: Session, user_id: uuid.UUID, text: str) -> None:
    # Keep these free of private titles: they stay even if something is unshared later.
    db.add(Notification(user_id=user_id, text=text))


def visible_goals(db: Session, user_id: uuid.UUID) -> list[Goal]:
    mine, partner = membership(db, user_id), partner_of(db, user_id)
    rules = [(Goal.user_id == user_id) & Goal.workspace_id.is_(None)]
    if mine:
        rules.append(Goal.workspace_id == mine.workspace_id)
    if partner:
        rules.append((Goal.user_id == partner.id) & Goal.workspace_id.is_(None) & Goal.shared.is_(True))
    return list(db.scalars(select(Goal).where(or_(*rules)).order_by(Goal.created_at.desc())))


def active_days(db: Session, user: User) -> set[date]:
    """Days with at least a minute of study or a completed task."""
    sessions = list(db.scalars(select(StudySession).where(StudySession.user_id == user.id)))
    days = {day for (day, _), seconds in seconds_by_day(sessions, user.timezone).items() if seconds >= 60}
    done = db.scalars(select(Task.completed_at).where(Task.user_id == user.id, Task.completed_at.is_not(None)))
    return days | {aware(at).astimezone(ZoneInfo(user.timezone)).date() for at in done}


def streak(db: Session, user: User) -> int:
    """Days in a row, up to today."""
    days = active_days(db, user)
    day = today_for(user.timezone)
    if day not in days:
        day -= timedelta(days=1)  # today is not over yet
    count = 0
    while day in days:
        count, day = count + 1, day - timedelta(days=1)
    return count


def today_stats(db: Session, user: User, only_shared: bool, show_time: bool) -> dict:
    today = today_for(user.timezone)
    query = select(Task).where(Task.user_id == user.id, Task.planned_date == today, Task.status != "cancelled")
    if only_shared:
        query = query.join(TaskShare, TaskShare.task_id == Task.id)
    tasks = list(db.scalars(query))
    minutes = None
    if show_time:
        sessions = list(db.scalars(select(StudySession).where(StudySession.user_id == user.id)))
        totals = seconds_by_day(sessions, user.timezone)
        minutes = int(sum(v for (day, _), v in totals.items() if day == today) // 60)
    return {
        "minutes": minutes,
        "target_minutes": user.daily_target_minutes if show_time else None,
        "tasks_done": sum(t.status == "completed" for t in tasks),
        "tasks_total": len(tasks),
        "tasks": [{"id": str(t.id), "title": t.title, "done": t.status == "completed"} for t in tasks],
    }


def feed(db: Session, user: User) -> list[dict]:
    """Built from what is shared right now, so unsharing removes it immediately."""
    mine = membership(db, user.id)
    if mine is None:
        return []
    people = {m.user_id: m for m in members(db, mine.workspace_id)}
    since = utc_now() - timedelta(days=FEED_DAYS)
    items: list[dict] = []

    def add(key, actor, kind, text, at):
        if actor in people and at and aware(at) >= since:
            items.append({"key": key, "actor_id": str(actor), "kind": kind, "text": text, "at": aware(at)})

    shared_tasks = db.scalars(select(Task).join(TaskShare, TaskShare.task_id == Task.id).where(
        Task.user_id.in_(people), Task.completed_at.is_not(None)))
    for task in shared_tasks:
        add(f"task:{task.id}", task.user_id, "task", f"completed “{task.title}”", task.completed_at)

    for goal in visible_goals(db, user.id):
        if goal.workspace_id is None and not goal.shared:
            continue  # my own private goal
        for m in goal.milestones:
            add(f"milestone:{m.id}", m.done_by, "goal", f"reached “{m.title}” in {goal.title}", m.done_at)
        for p in goal.progress:
            add(f"progress:{p.id}", p.user_id, "goal", f"added {p.amount} {goal.unit} to {goal.title}", p.created_at)

    for member in people.values():
        if not member.share_study_time:
            continue
        for session in db.scalars(select(StudySession).where(
                StudySession.user_id == member.user_id, StudySession.ended_at >= since)):
            minutes = session_seconds(session) // 60
            if minutes:
                add(f"session:{session.id}", member.user_id, "session", f"studied for {minutes} min", session.ended_at)

    return sorted(items, key=lambda i: i["at"], reverse=True)[:40]