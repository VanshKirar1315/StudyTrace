"""The models behind Smart Insights. Each one trains on a single person's own records.

Nothing is shown before there is enough data, and the task model is only used when it
does better on later weeks than always guessing the more common outcome.
"""

import random
import uuid
from datetime import date, timedelta
from zoneinfo import ZoneInfo

import numpy as np
from sklearn.cluster import KMeans
from sklearn.ensemble import RandomForestClassifier
from sklearn.linear_model import LogisticRegression
from sklearn.preprocessing import StandardScaler
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import StudySession, Subject, Task, TaskMove, User
from app.services.collab_service import active_days
from app.services.study_service import aware, seconds_by_day, today_for

MIN_SESSION_SECONDS = 300
CLUSTER_NEEDS = 30
MODEL_NEEDS = 60
CLASS_NEEDS = 10
SLOTS = (("Morning", "5 am to 12 pm", range(5, 12)), ("Afternoon", "12 to 5 pm", range(12, 17)),
         ("Evening", "5 to 10 pm", range(17, 22)), ("Night", "10 pm to 5 am", (22, 23, 0, 1, 2, 3, 4)))
WEEKDAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")


# ---------- focus score (a fixed formula, not a model) ----------

def session_shape(session: StudySession) -> dict | None:
    runs = [(aware(s.ended_at) - aware(s.started_at)).total_seconds() for s in session.segments if s.ended_at]
    total = sum(runs)
    if session.ended_at is None or total < MIN_SESSION_SECONDS:
        return None
    longest = max(runs)
    pauses_per_hour = (len(runs) - 1) / (total / 3600)
    score = 100 * (0.5 * min(longest / 2700, 1) + 0.3 * longest / total + 0.2 / (1 + pauses_per_hour / 2))
    return {"minutes": total / 60, "longest": longest / 60, "share": longest / total,
            "pauses": pauses_per_hour, "score": score, "started": aware(session.started_at)}


def shapes(db: Session, user: User) -> list[dict]:
    rows = db.scalars(select(StudySession).where(StudySession.user_id == user.id).order_by(StudySession.started_at))
    zone = ZoneInfo(user.timezone)
    out = []
    for row in rows:
        shape = session_shape(row)
        if shape:
            shape["local"] = shape["started"].astimezone(zone)
            out.append(shape)
    return out


def _weighted(items: list[dict]) -> float | None:
    total = sum(s["minutes"] for s in items)
    return sum(s["score"] * s["minutes"] for s in items) / total if total else None


def focus(found: list[dict], today: date) -> dict:
    monday = today - timedelta(days=today.weekday())
    week = [s for s in found if s["local"].date() >= monday]
    days = []
    for i in range(7):
        score = _weighted([s for s in week if s["local"].weekday() == i])
        if score is not None:
            days.append({"day": WEEKDAYS[i], "score": round(score)})
    total = sum(s["minutes"] for s in week)
    return {
        "score": round(_weighted(week)) if week else None,
        "longest_minutes": round(float(np.median([s["longest"] for s in week]))) if week else None,
        "pauses_per_hour": round(sum(s["pauses"] * s["minutes"] for s in week) / total, 1) if week else None,
        "days": sorted(days, key=lambda d: -d["score"]),
    }


# ---------- best time to study: Thompson sampling ----------

def best_time(found: list[dict], seed: str) -> dict:
    """Each time of day is an arm. Its reward is the focus score of sessions started then.

    A Beta posterior is kept per arm and one sample is drawn from each; the highest sample
    is suggested, so a slot with little data still gets tried now and then.
    """
    rng = random.Random(seed)  # same suggestion all day
    slots, draws = [], []
    for name, hours, members in SLOTS:
        rewards = [s["score"] / 100 for s in found if s["local"].hour in members]
        draws.append(rng.betavariate(1 + sum(rewards), 1 + len(rewards) - sum(rewards)))
        slots.append({"name": name, "hours": hours, "sessions": len(rewards),
                      "focus": round(100 * sum(rewards) / len(rewards)) if rewards else None})
    pick = max(range(len(slots)), key=lambda i: draws[i])
    return {"slots": slots, "suggestion": slots[pick]["name"] if found else None,
            "little_data": slots[pick]["sessions"] < 5}


# ---------- study styles: k-means ----------

def study_styles(found: list[dict]) -> dict:
    if len(found) < CLUSTER_NEEDS:
        return {"ready": False, "have": len(found), "need": CLUSTER_NEEDS}
    raw = np.array([[s["minutes"], s["share"], s["pauses"]] for s in found])
    if len(np.unique(raw.round(3), axis=0)) < 3:
        return {"ready": False, "have": len(found), "need": CLUSTER_NEEDS, "same": True}
    groups = KMeans(n_clusters=3, n_init=10, random_state=0).fit_predict(StandardScaler().fit_transform(raw))
    centres = {g: raw[groups == g].mean(axis=0) for g in set(groups)}
    # Name the groups by comparing their centres with each other.
    left = sorted(centres, key=lambda g: -centres[g][2])
    names = {left[0]: "Most interrupted"}
    rest = sorted(left[1:], key=lambda g: -centres[g][0])
    for g, name in zip(rest, ("Longer sessions", "Shorter sessions")):
        names[g] = name
    styles = [{"name": names[g], "percent": round(100 * float((groups == g).mean())),
               "minutes": round(float(c[0])), "pauses_per_hour": round(float(c[2]), 1)}
              for g, c in centres.items()]
    return {"ready": True, "styles": sorted(styles, key=lambda s: -s["percent"])}


# ---------- will this task be finished on the day it is planned? ----------

GROUPS = ("How long it is", "Priority", "Subject", "Day of the week", "Planned time", "Times carried over",
          "Tasks on that day", "Study in the 3 days before", "Streak before that day")


class History:
    def __init__(self, db: Session, user: User):
        self.zone = ZoneInfo(user.timezone)
        self.today = today_for(user.timezone)
        self.tasks = [t for t in db.scalars(select(Task).where(Task.user_id == user.id)) if t.status != "cancelled"]
        self.moves: dict[uuid.UUID, list[TaskMove]] = {}
        for move in db.scalars(select(TaskMove).join(Task, Task.id == TaskMove.task_id)
                               .where(Task.user_id == user.id).order_by(TaskMove.from_date)):
            self.moves.setdefault(move.task_id, []).append(move)
        names = db.scalars(select(Subject).where(Subject.user_id == user.id).order_by(Subject.name))
        self.subjects = [s.id for s in names]
        sessions = list(db.scalars(select(StudySession).where(StudySession.user_id == user.id)))
        self.minutes: dict[date, float] = {}
        for (day, _), seconds in seconds_by_day(sessions, user.timezone).items():
            self.minutes[day] = self.minutes.get(day, 0) + seconds / 60
        self.active = active_days(db, user)
        self.per_day: dict[date, int] = {}
        for task, day, *_ in self._attempts():
            self.per_day[day] = self.per_day.get(day, 0) + 1

    def _attempts(self):
        """One row for every day a task was planned: (task, day, times carried before, finished)."""
        for task in self.tasks:
            moves = self.moves.get(task.id, [])
            for i, move in enumerate(moves):
                yield task, move.from_date, i, False
            done = (task.status == "completed" and task.completed_at is not None
                    and aware(task.completed_at).astimezone(self.zone).date() <= task.planned_date)
            yield task, task.planned_date, len(moves), done

    def features(self, task: Task, day: date, carried: int) -> tuple[list[float], list[int]]:
        """Only things known before the day is over. Returns values and the group of each."""
        streak, back = 0, day - timedelta(days=1)
        while back in self.active:
            streak, back = streak + 1, back - timedelta(days=1)
        recent = sum(self.minutes.get(day - timedelta(days=i), 0) for i in (1, 2, 3))
        values: list[float] = [task.estimated_minutes, task.priority]
        groups = [0, 1]
        for subject in self.subjects:
            values.append(float(task.subject_id == subject))
            groups.append(2)
        for i in range(7):
            values.append(float(day.weekday() == i))
            groups.append(3)
        values += [float(task.start_time is not None), task.start_time.hour if task.start_time else 0]
        groups += [4, 4]
        values += [carried, self.per_day.get(day, 1), recent, streak]
        groups += [5, 6, 7, 8]
        return values, groups

    def examples(self):
        rows = sorted((r for r in self._attempts() if r[1] < self.today), key=lambda r: (r[1], str(r[0].id)))
        x = [self.features(task, day, carried)[0] for task, day, carried, _ in rows]
        return np.array(x, dtype=float), np.array([r[3] for r in rows], dtype=int), [r[1] for r in rows]


def task_model(history: History) -> dict:
    x, y, days = history.examples()
    done = int(y.sum()) if len(y) else 0
    info = {"ready": False, "have": len(y), "need": MODEL_NEEDS, "finished": done,
            "missed": len(y) - done, "class_need": CLASS_NEEDS}
    if len(y) < MODEL_NEEDS or min(done, len(y) - done) < CLASS_NEEDS:
        return info
    # Walk forward: learn from earlier days, test on the latest quarter.
    boundary = days[int(len(y) * 0.75)]
    earlier = np.array([d < boundary for d in days])
    if earlier.sum() < 30 or (~earlier).sum() < 10 or len(set(y[earlier])) < 2:
        return info
    scaler = StandardScaler().fit(x[earlier])
    logistic = LogisticRegression(C=0.3, max_iter=2000).fit(scaler.transform(x[earlier]), y[earlier])
    forest = RandomForestClassifier(n_estimators=100, min_samples_leaf=4, random_state=0).fit(x[earlier], y[earlier])
    usual = int(y[earlier].mean() >= 0.5)
    accuracy = float((logistic.predict(scaler.transform(x[~earlier])) == y[~earlier]).mean())
    baseline = float((y[~earlier] == usual).mean())
    info.update(ready=True, tested_on=int((~earlier).sum()), accuracy=round(100 * accuracy),
                forest=round(100 * float((forest.predict(x[~earlier]) == y[~earlier]).mean())),
                baseline=round(100 * baseline), useful=accuracy > baseline)
    # The model used for predictions learns from everything.
    info["scaler"] = StandardScaler().fit(x)
    info["model"] = LogisticRegression(C=0.3, max_iter=2000).fit(info["scaler"].transform(x), y)
    return info


def predictions(history: History, model: dict) -> list[dict]:
    if not model.get("useful"):
        return []
    open_today = sorted((t for t in history.tasks if t.planned_date == history.today and t.status != "completed"),
                        key=lambda t: (-t.priority, -t.estimated_minutes))[:5]
    out = []
    for task in open_today:
        values, groups = history.features(task, history.today, len(history.moves.get(task.id, [])))
        row = model["scaler"].transform([values])[0]
        chance = float(model["model"].predict_proba([row])[0, 1])
        effects = []
        for index, name in enumerate(GROUPS):
            flat = np.array([0 if g == index else v for v, g in zip(row, groups)])  # 0 = a typical value
            change = chance - float(model["model"].predict_proba([flat])[0, 1])
            if abs(change) >= 0.02:
                effects.append({"name": name, "points": round(100 * change)})
        out.append({"id": str(task.id), "title": task.title, "minutes": task.estimated_minutes,
                    "percent": round(100 * chance),
                    "effects": sorted(effects, key=lambda e: -abs(e["points"]))[:3]})
    return out


def everything(db: Session, user: User) -> dict:
    found = shapes(db, user)
    today = today_for(user.timezone)
    history = History(db, user)
    model = task_model(history)
    tasks = predictions(history, model)
    model.pop("model", None)
    model.pop("scaler", None)
    return {"focus": focus(found, today), "time": best_time(found, f"{user.id}:{today}"),
            "styles": study_styles(found), "model": model, "predictions": tasks, "sessions": len(found)}