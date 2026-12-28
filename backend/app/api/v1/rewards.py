"""Race, treats, cards and journey."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.models import RaceEntry, RaceTreat
from app.services import collab_service as collab
from app.services import rewards
from app.services.study_service import today_for, utc_now

router = APIRouter(prefix="/rewards", tags=["rewards"])


class Target(BaseModel):
    minutes: int = Field(ge=60, le=6000)


class Treat(BaseModel):
    treat: str = Field(max_length=60)

    @field_validator("treat")
    @classmethod
    def not_blank(cls, value: str) -> str:
        if not value.strip():
            raise ValueError("Name the treat")
        return value.strip()


def _this_week(db: Session, auth: Auth):
    mine, partner = collab.need_partner(db, auth.user.id)
    week = rewards.monday(today_for(auth.user.timezone))
    treat = db.scalar(select(RaceTreat).where(RaceTreat.workspace_id == mine.workspace_id,
                                              RaceTreat.week_start == week))
    return mine, partner, week, treat


def _save(db: Session):
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "That was already saved. Refresh and try again.") from None


@router.get("/race")
def race(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    return rewards.race(db, auth.user)


@router.post("/race", status_code=201)
def join(data: Target, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    mine, partner, week, _ = _this_week(db, auth)
    if db.scalar(select(RaceEntry).where(RaceEntry.user_id == auth.user.id, RaceEntry.week_start == week)):
        raise HTTPException(409, "Your target is locked for this week.")
    db.add(RaceEntry(workspace_id=mine.workspace_id, user_id=auth.user.id, week_start=week,
                     target_minutes=data.minutes, joined_at=utc_now()))
    collab.notify(db, partner.id, f"{collab.first_name(auth.user)} joined this week's race.")
    _save(db)
    return {"ok": True}


@router.put("/treat")
def propose(data: Treat, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    mine, partner, week, treat = _this_week(db, auth)
    if rewards.race(db, auth.user)["winner"]:
        raise HTTPException(409, "This week's race is already over.")
    if treat and treat.agreed:
        raise HTTPException(409, "You have both already agreed on this week's treat.")
    if treat is None:
        treat = RaceTreat(workspace_id=mine.workspace_id, week_start=week)
        db.add(treat)
    treat.treat, treat.proposed_by, treat.agreed = data.treat, auth.user.id, False
    collab.notify(db, partner.id, f"{collab.first_name(auth.user)} suggested a treat for this week.")
    _save(db)
    return {"ok": True}


@router.post("/treat/agree")
def agree(data: Treat, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    """The treat is sent back, so nobody agrees to something that changed meanwhile."""
    _, partner, _, treat = _this_week(db, auth)
    if rewards.race(db, auth.user)["winner"]:
        raise HTTPException(409, "This week's race is already over.")
    if not treat or treat.proposed_by == auth.user.id or treat.treat != data.treat:
        raise HTTPException(409, "There is no matching suggestion to agree to. Refresh and try again.")
    treat.agreed = True
    collab.notify(db, partner.id, f"{collab.first_name(auth.user)} agreed to the treat. It's on!")
    db.commit()
    return {"ok": True}


@router.post("/treat/received")
def received(week: str, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    owed = next((o for o in rewards.race(db, auth.user)["owed"] if str(o["week"]) == week and o["i_won"]), None)
    if owed is None:
        raise HTTPException(404, "Not found.")
    mine = collab.membership(db, auth.user.id)
    row = db.scalar(select(RaceTreat).where(RaceTreat.workspace_id == mine.workspace_id,
                                            RaceTreat.week_start == owed["week"]))
    row.received_at = row.received_at or utc_now()
    db.commit()
    return {"ok": True}


@router.post("/treat/remind")
def remind(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    if not any(o["i_won"] and not o["received"] for o in rewards.race(db, auth.user)["owed"]):
        raise HTTPException(409, "No treat is waiting for you.")
    partner = collab.partner_of(db, auth.user.id)
    collab.notify(db, partner.id, f"{collab.first_name(auth.user)} is waiting for that treat.")
    db.commit()
    return {"ok": True}


@router.get("/cards")
def cards(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    return rewards.cards(db, auth.user)


@router.get("/journey")
def journey(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    return rewards.journey(db, auth.user)