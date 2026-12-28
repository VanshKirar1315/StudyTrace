import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.models import Subject, Task, TaskMove
from app.schemas.study_schemas import SubjectIn, SubjectOut, TaskIn, TaskOut
from app.services.study_service import owned, tasks_out, utc_now

router = APIRouter(tags=["tasks"])


@router.get("/subjects", response_model=list[SubjectOut])
def list_subjects(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    return db.scalars(select(Subject).where(Subject.user_id == auth.user.id).order_by(Subject.name)).all()


@router.post("/subjects", response_model=SubjectOut, status_code=201)
def add_subject(data: SubjectIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    subject = Subject(user_id=auth.user.id, name=data.name)
    db.add(subject)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "You already have that subject.") from None
    return subject


@router.delete("/subjects/{subject_id}", status_code=204)
def delete_subject(subject_id: uuid.UUID, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    db.delete(owned(db, Subject, subject_id, auth.user.id))
    db.commit()


def _save(db: Session, task: Task, data: TaskIn, auth: Auth) -> TaskOut:
    if data.subject_id:
        owned(db, Subject, data.subject_id, auth.user.id)
    # Remember unfinished work being pushed to a later day; the insights page learns from it.
    if task.id and task.status != "completed" and data.planned_date > task.planned_date:
        db.add(TaskMove(task_id=task.id, from_date=task.planned_date, to_date=data.planned_date))
    for field, value in data.model_dump().items():
        setattr(task, field, value)
    if data.status != "completed":
        task.completed_at = None
    elif task.completed_at is None:
        task.completed_at = utc_now()
    db.add(task)
    db.commit()
    return tasks_out(db, [task], auth.user.timezone)[0]


@router.get("/tasks", response_model=list[TaskOut])
def list_tasks(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    # Two students' task lists are small; filtering and sorting happen in the browser.
    query = select(Task).where(Task.user_id == auth.user.id).order_by(Task.planned_date.desc(), Task.priority.desc())
    return tasks_out(db, list(db.scalars(query)), auth.user.timezone)


@router.post("/tasks", response_model=TaskOut, status_code=201)
def add_task(data: TaskIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    return _save(db, Task(user_id=auth.user.id), data, auth)


@router.put("/tasks/{task_id}", response_model=TaskOut)
def edit_task(task_id: uuid.UUID, data: TaskIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    return _save(db, owned(db, Task, task_id, auth.user.id), data, auth)


@router.delete("/tasks/{task_id}", status_code=204)
def delete_task(task_id: uuid.UUID, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    db.delete(owned(db, Task, task_id, auth.user.id))
    db.commit()