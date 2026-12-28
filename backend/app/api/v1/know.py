"""Know-each-other cards."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.models import KnowAnswer
from app.services import collab_service as collab
from app.services import know

router = APIRouter(prefix="/know", tags=["know"])


class Answer(BaseModel):
    answer: str = Field(max_length=80)

    @field_validator("answer")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Write or pick an answer")
        return value.strip()


def _rows(db: Session, workspace_id, user_id) -> dict[str, KnowAnswer]:
    query = select(KnowAnswer).where(KnowAnswer.workspace_id == workspace_id, KnowAnswer.user_id == user_id)
    return {row.question: row for row in db.scalars(query)}


def _known(question: str) -> None:
    if question not in know.KEYS:
        raise HTTPException(404, "Not found.")


@router.get("")
def cards(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    mine, partner = collab.need_partner(db, auth.user.id)
    answers = [{k: r.answer for k, r in _rows(db, mine.workspace_id, uid).items()}
               for uid in (auth.user.id, partner.id)]
    return {"partner": collab.first_name(partner), "questions": know.view(*answers)}


@router.put("/{question}")
def answer(question: str, data: Answer, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _known(question)
    mine, _ = collab.need_partner(db, auth.user.id)
    row = _rows(db, mine.workspace_id, auth.user.id).get(question)
    if row is None:
        row = KnowAnswer(workspace_id=mine.workspace_id, user_id=auth.user.id, question=question)
        db.add(row)
    row.answer = data.answer
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "That was already saved. Refresh and try again.") from None
    return {"ok": True}


@router.delete("/{question}", status_code=204)
def forget(question: str, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _known(question)
    mine, _ = collab.need_partner(db, auth.user.id)
    row = _rows(db, mine.workspace_id, auth.user.id).get(question)
    if row:
        db.delete(row)
        db.commit()