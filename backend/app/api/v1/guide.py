"""Ask Trace. Questions are answered and then forgotten; only quiz answers are stored."""

from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.models import GuideAnswer, GuideTask, Task
from app.services import guide
from app.services.guide_content import STEPS
from app.services.study_service import today_for

router = APIRouter(prefix="/guide", tags=["guide"])

Role = Literal["ml", "da", "sde"]


class Ask(BaseModel):
    text: str = Field(min_length=1, max_length=300)
    role: Role | None = None


class Answer(BaseModel):
    step: str
    question: int = Field(ge=0)
    choice: int = Field(ge=0, le=3)


class Step(BaseModel):
    step: str


def _quiz_step(key: str) -> dict:
    step = STEPS.get(key)
    if not step or not step["questions"]:
        raise HTTPException(404, "Not found.")
    return step


@router.post("/ask")
def ask(data: Ask, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    return guide.answer(db, auth.user, data.text, data.role)


@router.get("/path")
def path(role: Role = Query(...), auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    return guide.path(db, auth.user, role)


@router.get("/check")
def check(step: str, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _quiz_step(step)
    return guide.next_question(db, auth.user, step)


@router.post("/answer")
def answer(data: Answer, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    questions = _quiz_step(data.step)["questions"]
    if data.question >= len(questions):
        raise HTTPException(404, "Not found.")
    _, options, right = questions[data.question]
    db.add(GuideAnswer(user_id=auth.user.id, step=data.step, question=data.question, correct=data.choice == right))
    db.commit()
    known = guide.mastery(db, auth.user)[data.step]["p"]
    return {"correct": data.choice == right, "right": options[right], "percent": round(100 * known),
            "mastered": known >= guide.MASTERED}


@router.post("/tasks", status_code=201)
def add_tasks(data: Step, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    step = STEPS.get(data.step)
    if not step:
        raise HTTPException(404, "Not found.")
    open_titles = set(db.scalars(select(Task.title).where(Task.user_id == auth.user.id,
                                                          Task.status.in_(("not_started", "in_progress")))))
    today, added = today_for(auth.user.timezone), 0
    for i, (title, minutes) in enumerate(step["tasks"]):
        if title in open_titles:
            continue
        task = Task(user_id=auth.user.id, title=title, topic=step["name"],
                    planned_date=today + timedelta(days=2 * i), estimated_minutes=minutes)
        db.add(task)
        db.flush()
        db.add(GuideTask(task_id=task.id, step=data.step))
        added += 1
    db.commit()
    return {"added": added}