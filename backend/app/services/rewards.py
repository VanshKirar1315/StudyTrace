"""The weekly race, treats, cards and the journey.

Everything counts timer sessions only, so ticking a box cannot win anything. Cards and
journey levels are worked out from the records each time; nothing to get out of step.
"""

import uuid
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import RaceEntry, RaceTreat, StudySession, User
from app.services import collab_service as collab
from app.services.study_service import aware, today_for, utc_now

DAY_SECONDS = 600  # a day or a week counts once it has 10 minutes of study
LEVELS = (("New Benchmates", 1, 0), ("Study Buddies", 14, 1), ("Focus Friends", 30, 3),
          ("Exam Allies", 90, 8), ("Best Study Mates", 180, 18), ("Soul Scholars", 365, 36))


def monday(day: date) -> date:
    return day - timedelta(days=day.weekday())


def stretches(db: Session, user: User) -> list[tuple[datetime, float]]:
    """Every finished stretch as (when it began, seconds), oldest first."""
    rows = db.scalars(select(StudySession).where(StudySession.user_id == user.id))
    now = utc_now()
    out = [(aware(s.started_at), ((aware(s.ended_at) if s.ended_at else now) - aware(s.started_at)).total_seconds())
           for row in rows for s in row.segments]
    return sorted(out)


def day_seconds(found, zone: str) -> dict[date, float]:
    out: dict[date, float] = {}
    for start, seconds in found:
        day = start.astimezone(ZoneInfo(zone)).date()
        out[day] = out.get(day, 0) + seconds
    return out


def progress(found, zone: str, week: date, target: int, joined: datetime) -> tuple[int, datetime | None]:
    """Minutes studied that week after joining, and the moment the target was reached.

    Earlier study is left out, so nobody can study first and then join with a target already met.
    """
    total, reached = 0.0, None
    for start, seconds in found:
        if monday(start.astimezone(ZoneInfo(zone)).date()) != week:
            continue
        skipped = max(0.0, (joined - start).total_seconds())
        start, seconds = start + timedelta(seconds=skipped), seconds - skipped
        if seconds <= 0:
            continue
        if reached is None and total + seconds >= target * 60:
            reached = start + timedelta(seconds=target * 60 - total)
        total += seconds
    return int(total // 60), reached


class Pair:
    """Both people's records, read once."""

    def __init__(self, db: Session, user: User):
        self.db, self.user = db, user
        self.mine, self.partner = collab.need_partner(db, user.id)
        self.people = {user.id: user, self.partner.id: self.partner}
        self.found = {uid: stretches(db, person) for uid, person in self.people.items()}
        self.workspace = self.mine.workspace_id

    def entries(self) -> dict[date, dict[uuid.UUID, int]]:
        out: dict[date, dict] = {}
        for e in self.db.scalars(select(RaceEntry).where(RaceEntry.workspace_id == self.workspace)):
            if e.user_id in self.people:
                out.setdefault(e.week_start, {})[e.user_id] = (e.target_minutes, aware(e.joined_at))
        return out

    def result(self, week: date, targets: dict) -> tuple[uuid.UUID | None, dict]:
        """Winner (if any) and each entrant's progress. A race needs both of you."""
        done = {uid: progress(self.found[uid], self.people[uid].timezone, week, target, joined)
                for uid, (target, joined) in targets.items()}
        finished = [(at, str(uid), uid) for uid, (_, at) in done.items() if at]
        winner = min(finished)[2] if finished and len(targets) == 2 else None
        return winner, done


def race(db: Session, user: User) -> dict:
    pair = Pair(db, user)
    week = monday(today_for(user.timezone))
    every = pair.entries()
    targets = every.get(week, {})
    winner, done = pair.result(week, targets)
    treats = {t.week_start: t for t in db.scalars(select(RaceTreat).where(RaceTreat.workspace_id == pair.workspace))}
    names = {uid: collab.first_name(p) for uid, p in pair.people.items()}

    def side(uid):
        if uid not in targets:
            return {"name": names[uid], "joined": False}
        return {"name": names[uid], "joined": True, "target": targets[uid][0], "minutes": done[uid][0],
                "finished": done[uid][1] is not None}

    treat = treats.get(week)
    owed = []
    for start, row in sorted(treats.items(), reverse=True):
        won_by, _ = pair.result(start, every.get(start, {}))
        if row.agreed and won_by:
            owed.append({"week": start, "treat": row.treat, "i_won": won_by == user.id,
                         "received": row.received_at is not None})
    return {
        "week": week, "me": side(user.id), "partner": side(pair.partner.id),
        "winner": None if winner is None else ("me" if winner == user.id else "partner"),
        "treat": None if treat is None else
        {"treat": treat.treat, "agreed": treat.agreed, "mine": treat.proposed_by == user.id},
        "owed": owed,
    }


def _bonded_weeks(pair: Pair) -> list[tuple[date, date]]:
    """Weeks where both reached their target, with the day the second one got there."""
    out = []
    for week, targets in sorted(pair.entries().items()):
        _, done = pair.result(week, targets)
        times = [at for _, at in done.values() if at]
        if len(targets) == 2 and len(times) == 2:
            out.append((week, max(times).astimezone(ZoneInfo(pair.user.timezone)).date()))
    return out


def cards(db: Session, user: User) -> list[dict]:
    found = stretches(db, user)
    days = sorted(d for d, s in day_seconds(found, user.timezone).items() if s >= DAY_SECONDS)
    best = run = 0
    previous = None
    for day in days:
        run = run + 1 if previous and day - previous == timedelta(days=1) else 1
        best, previous = max(best, run), day
    longest = int(max((seconds for _, seconds in found), default=0) // 60)
    bonded = len(_bonded_weeks(Pair(db, user))) if collab.partner_of(db, user.id) else 0
    made = [("spark", "First Spark", "3 day streak", "Common", best, 3),
            ("flame", "Steady Flame", "7 day streak", "Rare", best, 7),
            ("diver", "Deep Diver", "90 minutes without a pause", "Rare", longest, 90),
            ("bond", "Two Rings", "You both finish the week", "Epic", bonded, 1),
            ("summit", "Summit", "30 day streak", "Legendary", best, 30)]
    return [{"key": k, "name": n, "how": how, "rarity": rarity, "have": min(have, need), "need": need,
             "earned": have >= need} for k, n, how, rarity, have, need in made]


def journey(db: Session, user: User) -> dict:
    pair = Pair(db, user)
    theirs = collab.membership(db, pair.partner.id)
    zone = ZoneInfo(user.timezone)
    since = max(aware(pair.mine.created_at), aware(theirs.created_at)).astimezone(zone).date()
    today = today_for(user.timezone)
    days = (today - since).days + 1
    sharing = pair.mine.share_study_time and theirs.share_study_time

    week_days: list[date] = []  # for each week you both studied, the day that became true
    minutes = None
    if sharing:
        each = {uid: day_seconds(pair.found[uid], p.timezone) for uid, p in pair.people.items()}
        firsts = []
        for totals in each.values():
            first: dict[date, date] = {}
            sums: dict[date, float] = {}
            for day in sorted(d for d in totals if d >= since):
                week = monday(day)
                sums[week] = sums.get(week, 0) + totals[day]
                if sums[week] >= DAY_SECONDS:
                    first.setdefault(week, day)
            firsts.append(first)
        week_days = sorted(max(firsts[0][w], firsts[1][w]) for w in firsts[0].keys() & firsts[1].keys())
        minutes = int(sum(s for totals in each.values() for d, s in totals.items() if d >= since) // 60)

    levels, reached = [], 0
    for i, (name, need_days, need_weeks) in enumerate(LEVELS):
        on = None
        if days >= need_days and len(week_days) >= need_weeks:
            on = since + timedelta(days=need_days - 1)
            if need_weeks:
                on = max(on, week_days[need_weeks - 1])
            reached = i
        levels.append({"name": name, "days": need_days, "weeks": need_weeks, "reached_on": on})

    moments = [{"date": since, "text": "You connected"}]
    moments += [{"date": l["reached_on"], "text": f"Became {l['name']}"} for l in levels[1:] if l["reached_on"]]
    bonded = _bonded_weeks(pair)
    if bonded:
        moments.append({"date": bonded[0][1], "text": "First week you both reached your targets"})
    return {"names": [collab.first_name(user), collab.first_name(pair.partner)], "since": since, "days": days,
            "sharing": sharing, "weeks": len(week_days) if sharing else None, "minutes": minutes,
            "level": reached, "levels": levels, "moments": sorted(moments, key=lambda m: m["date"])}