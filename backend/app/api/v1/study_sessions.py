import uuid
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.models import SessionSegment, StudySession, Subject, Task
from app.schemas.study_schemas import EndIn, SessionOut, StartIn
from app.services.study_service import aware, owned, session_out, session_seconds, utc_now

router = APIRouter(prefix="/sessions", tags=["study sessions"])


def _active(db: Session, user_id: uuid.UUID) -> StudySession | None:
    return db.scalar(
        select(StudySession).where(StudySession.user_id == user_id, StudySession.ended_at.is_(None))
    )


def _need_active(db: Session, auth: Auth) -> StudySession:
    session = _active(db, auth.user.id)
    if session is None:
        raise HTTPException(409, "No study session is in progress.")
    return session


def _close_segment(session: StudySession) -> None:
    for segment in session.segments:
        if segment.ended_at is None:
            segment.ended_at = utc_now()


@router.get("", response_model=list[SessionOut])
def history(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    query = (
        select(StudySession)
        .where(StudySession.user_id == auth.user.id, StudySession.ended_at.is_not(None))
        .order_by(StudySession.started_at.desc())
        .limit(50)
    )
    return [session_out(s) for s in db.scalars(query)]


@router.get("/active", response_model=SessionOut | None)
def active(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    session = _active(db, auth.user.id)
    return session_out(session) if session else None


@router.post("/start", response_model=SessionOut, status_code=201)
def start(data: StartIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    if _active(db, auth.user.id):
        raise HTTPException(409, "A session is already in progress.")
    subject_id = data.subject_id
    if subject_id:
        owned(db, Subject, subject_id, auth.user.id)
    if data.task_id:
        task = owned(db, Task, data.task_id, auth.user.id)
        subject_id = subject_id or task.subject_id
        if task.status == "not_started":
            task.status = "in_progress"
    now = utc_now()
    session = StudySession(
        user_id=auth.user.id, subject_id=subject_id, task_id=data.task_id,
        topic=data.topic, started_at=now, segments=[SessionSegment(started_at=now)],
    )
    db.add(session)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "A session is already in progress.") from None
    return session_out(session)


@router.post("/pause", response_model=SessionOut)
def pause(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    session = _need_active(db, auth)
    _close_segment(session)
    db.commit()
    return session_out(session)


@router.post("/resume", response_model=SessionOut)
def resume(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    session = _need_active(db, auth)
    if all(s.ended_at for s in session.segments):
        session.segments.append(SessionSegment(started_at=utc_now()))
        db.commit()
    return session_out(session)


@router.post("/end", response_model=SessionOut)
def end(data: EndIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    session = _need_active(db, auth)
    _close_segment(session)
    if data.keep_minutes:
        extra = session_seconds(session) - data.keep_minutes * 60
        # Trim from the end, newest stretch first.
        for segment in reversed(session.segments):
            if extra <= 0:
                break
            length = (aware(segment.ended_at) - aware(segment.started_at)).total_seconds()
            cut = min(extra, length)
            segment.ended_at = aware(segment.ended_at) - timedelta(seconds=cut)
            extra -= cut
    session.ended_at = utc_now()
    db.commit()
    return session_out(session)


@router.delete("/{session_id}", status_code=204)
def delete(session_id: uuid.UUID, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    db.delete(owned(db, StudySession, session_id, auth.user.id))
    db.commit()