"""Weekly and monthly reports, and their PDF."""

from datetime import date, timedelta
from io import BytesIO
from xml.sax.saxutils import escape
from zoneinfo import ZoneInfo

from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import PathTick, StudySession, Subject, Task, TaskMove, TaskShare, User
from app.services import collab_service as collab
from app.services.career_paths import PATHS, keys_of
from app.services.study_service import seconds_by_day, today_for


def bounds(period: str, offset: int, today: date) -> tuple[date, date]:
    """offset 0 is the current week or month, 1 the one before."""
    if period == "week":
        start = today - timedelta(days=today.weekday(), weeks=offset)
        return start, start + timedelta(days=6)
    month = today.year * 12 + today.month - 1 - offset
    start = date(month // 12, month % 12 + 1, 1)
    following = date((month + 1) // 12, (month + 1) % 12 + 1, 1)
    return start, following - timedelta(days=1)


def label(start: date, end: date, period: str) -> str:
    if period == "month":
        return f"{start:%B %Y}"
    first = f"{start.day}" if start.month == end.month else f"{start.day} {start:%b}"
    return f"{first} to {end.day} {end:%b %Y}"


def _span(start: date, end: date) -> list[date]:
    return [start + timedelta(days=i) for i in range((end - start).days + 1)]


def _hm(minutes: int) -> str:
    return f"{minutes // 60} h {minutes % 60:02d} m"


def build(db: Session, user: User, period: str, offset: int) -> dict:
    today = today_for(user.timezone)
    start, end = bounds(period, offset, today)
    sessions = list(db.scalars(select(StudySession).where(StudySession.user_id == user.id)))
    totals = seconds_by_day(sessions, user.timezone)
    per_day: dict[date, float] = {}
    for (day, _), seconds in totals.items():
        per_day[day] = per_day.get(day, 0) + seconds / 60
    tasks = [t for t in db.scalars(select(Task).where(Task.user_id == user.id).order_by(Task.planned_date))
             if t.status != "cancelled"]
    mine = [t for t in tasks if start <= t.planned_date <= end]
    moved = list(db.scalars(select(TaskMove).join(Task, Task.id == TaskMove.task_id).where(
        Task.user_id == user.id, TaskMove.from_date >= start, TaskMove.from_date <= end)))

    days = _span(start, end)
    minutes = int(sum(per_day.get(d, 0) for d in days))
    before_start, before_end = bounds(period, offset + 1, today)
    previous = int(sum(per_day.get(d, 0) for d in _span(before_start, before_end)))
    studied = sum(per_day.get(d, 0) >= 1 for d in days)
    elapsed = max(1, (min(end, today) - start).days + 1)
    done = sum(t.status == "completed" for t in mine)

    names = {s.id: s.name for s in db.scalars(select(Subject).where(Subject.user_id == user.id))}
    by_subject: dict[str, float] = {}
    for (day, subject), seconds in totals.items():
        if start <= day <= end:
            name = names.get(subject, "No subject")
            by_subject[name] = by_subject.get(name, 0) + seconds / 60
    subjects = [{"name": n, "minutes": int(m)} for n, m in sorted(by_subject.items(), key=lambda i: -i[1]) if m >= 1]

    # Bars: each day of a week, or each week of a month.
    groups = [[d] for d in days] if period == "week" else [days[i:i + 7] for i in range(0, len(days), 7)]
    bars = [{
        "label": f"{g[0]:%a}" if period == "week" else f"{g[0].day}-{g[-1].day}",
        "planned": sum(t.estimated_minutes for t in mine if t.planned_date in g),
        "studied": int(sum(per_day.get(d, 0) for d in g)),
    } for g in groups]

    parts = [(0.4, min(1, minutes / (user.daily_target_minutes * elapsed)) if user.daily_target_minutes else 0),
             (0.2, studied / elapsed)]
    if mine:
        parts.append((0.4, done / len(mine)))
    score = round(100 * sum(w * v for w, v in parts) / sum(w for w, _ in parts)) if minutes or mine else None

    findings = []
    if minutes:
        best = max(days, key=lambda d: per_day.get(d, 0))
        findings.append({"title": f"{best:%A} {best.day} {best:%b} had your most study time",
                         "text": f"{_hm(int(per_day[best]))}."})
        if subjects:
            findings.append({"title": f"{subjects[0]['name']} took the most time",
                             "text": f"{round(100 * subjects[0]['minutes'] / minutes)}% of this {period}."})
    if previous:
        gap = minutes - previous
        word = "more" if gap >= 0 else "less"
        so_far = f" so far this {period}" if offset == 0 else ""
        findings.append({"title": f"{_hm(abs(gap))} {word} than last {period}{so_far}",
                         "text": f"The {period} before: {_hm(previous)}."})

    earlier = []
    for back in range(offset + 1, offset + 5):
        a, b = bounds(period, back, today)
        spent = int(sum(per_day.get(d, 0) for d in _span(a, b)))
        finished = sum(t.status == "completed" and a <= t.planned_date <= b for t in tasks)
        if spent or finished:
            earlier.append({"offset": back, "label": label(a, b, period), "minutes": spent, "tasks_done": finished})

    partner = collab.partner_of(db, user.id)
    return {
        "period": period, "offset": offset, "label": label(start, end, period), "start": start, "end": end,
        "minutes": minutes, "planned_minutes": sum(t.estimated_minutes for t in mine),
        "tasks_done": done, "tasks_total": len(mine), "carried": len(moved),
        "days_studied": studied, "days_total": len(days), "streak": collab.streak(db, user), "score": score,
        "bars": bars, "subjects": subjects, "findings": findings, "earlier": earlier,
        "partner_name": collab.first_name(partner) if partner else None,
    }


def pdf(db: Session, user: User, period: str, offset: int, *, totals: bool, tasks: bool,
        goals: bool, partner: bool) -> bytes:
    data = build(db, user, period, offset)
    start, end = data["start"], data["end"]
    styles = getSampleStyleSheet()
    say = lambda text, style="BodyText": Paragraph(escape(str(text)), styles[style])

    def table(rows, widths):
        grid = Table([[say(c) for c in row] for row in rows], colWidths=widths, repeatRows=1, hAlign="LEFT")
        grid.setStyle(TableStyle([("GRID", (0, 0), (-1, -1), 0.5, colors.lightgrey),
                                  ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#efeaff")),
                                  ("VALIGN", (0, 0), (-1, -1), "TOP")]))
        return grid

    story = [say("StudyTrace report", "Title"), say(f"{user.name}, {data['label']}", "Heading3")]
    if totals:
        score = "no data" if data["score"] is None else data["score"]
        story += [table([["Time studied", "Tasks finished", "Days studied", "Score"],
                         [_hm(data["minutes"]), f"{data['tasks_done']} of {data['tasks_total']}",
                          f"{data['days_studied']} of {data['days_total']}", score]], [120] * 4),
                  say("Planned and studied", "Heading2"),
                  table([["When", "Planned", "Studied"]]
                        + [[b["label"], _hm(b["planned"]), _hm(b["studied"])] for b in data["bars"]], [120] * 3)]
        if data["subjects"]:
            story += [say("By subject", "Heading2"),
                      table([["Subject", "Time"]] + [[s["name"], _hm(s["minutes"])] for s in data["subjects"]], [240, 120])]
    if tasks:
        rows = db.scalars(select(Task).where(Task.user_id == user.id, Task.planned_date >= start,
                                             Task.planned_date <= end, Task.status != "cancelled")
                          .order_by(Task.planned_date))
        found = [[t.title, f"{t.planned_date:%d %b}", "Finished" if t.status == "completed" else "Not finished"]
                 for t in rows]
        story.append(say("Tasks", "Heading2"))
        story.append(table([["Task", "Planned", "Status"]] + found, [280, 80, 100]) if found else say("No tasks."))
    if goals:
        story.append(say("Goals and roadmap (as of today)", "Heading2"))
        lines = [f"{g.title}: {sum(p.amount for p in g.progress)} of {g.target} {g.unit}"
                 for g in collab.visible_goals(db, user.id) if g.user_id == user.id or g.workspace_id]
        for slug, path in PATHS.items():
            ticks = set(db.scalars(select(PathTick.node_key).where(PathTick.user_id == user.id, PathTick.slug == slug)))
            ticks &= set(keys_of(slug))
            if ticks:
                lines.append(f"{path['name']}: {len(ticks)} of {len(keys_of(slug))} topics")
        story += [say(line) for line in lines] or [say("Nothing yet.")]
    other = collab.partner_of(db, user.id) if partner else None
    if other:
        # Only what the partner has chosen to share, checked at the moment of export.
        name = collab.first_name(other)
        story.append(say(f"Shared by {name}", "Heading2"))
        rows = db.scalars(select(Task).join(TaskShare, TaskShare.task_id == Task.id).where(
            Task.user_id == other.id, Task.planned_date >= start, Task.planned_date <= end,
            Task.status != "cancelled").order_by(Task.planned_date))
        shared = [[t.title, "Finished" if t.status == "completed" else "Not finished"] for t in rows]
        story.append(table([["Task", "Status"]] + shared, [340, 120]) if shared else say("No shared tasks."))
        if collab.membership(db, other.id).share_study_time:
            sessions = list(db.scalars(select(StudySession).where(StudySession.user_id == other.id)))
            theirs = seconds_by_day(sessions, other.timezone)
            story.append(say(f"Study time: {_hm(int(sum(v for (d, _), v in theirs.items() if start <= d <= end) // 60))}"))
    now = today_for(user.timezone)
    story += [Spacer(1, 16), say(f"Made on {now.day} {now:%B %Y}.")]
    out = BytesIO()
    SimpleDocTemplate(out, pagesize=A4, title=f"StudyTrace report {data['label']}").build(story)
    return out.getvalue()