"""Plan by voice. The sentence is read and forgotten; saving uses the normal task routes."""

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.models import Subject
from app.services import voice_plan

router = APIRouter(prefix="/planner", tags=["planner"])


class Item(BaseModel):
    title: str = Field(min_length=1, max_length=60)
    minutes: int = Field(ge=5, le=480)


class Sentence(BaseModel):
    text: str = Field(min_length=1, max_length=500)
    current: list[Item] = Field(default_factory=list, max_length=10)


@router.post("/parse")
def parse(data: Sentence, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    names = list(db.scalars(select(Subject.name).where(Subject.user_id == auth.user.id)))
    return voice_plan.parse(data.text, names, [i.model_dump() for i in data.current])