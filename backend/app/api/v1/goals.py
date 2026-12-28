import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.models import Goal, GoalProgress, Milestone, User
from app.schemas.collab_schemas import GoalIn, MilestoneDoneIn, MilestoneIn, ProgressIn, ShareIn
from app.services import collab_service as collab
from app.services.study_service import utc_now

router = APIRouter(prefix="/goals", tags=["goals"])


def _out(db: Session, goal: Goal, me: User) -> dict:
    by: dict[uuid.UUID, int] = {}
    for p in goal.progress:
        by[p.user_id] = by.get(p.user_id, 0) + p.amount
    together = goal.workspace_id is not None
    owner = db.get(User, goal.user_id)
    return {
        "id": str(goal.id),
        "title": goal.title,
        "together": together,
        "shared": goal.shared,
        "mine": goal.user_id == me.id,
        "editable": together or goal.user_id == me.id,
        "owner_name": owner.name,
        "target": goal.target,
        "unit": goal.unit,
        "due_date": goal.due_date,
        "total": sum(by.values()),
        "your_total": by.get(me.id, 0),
        "milestones": [{"id": str(m.id), "title": m.title, "done": m.done_at is not None} for m in goal.milestones],
    }


def _seen(db: Session, auth: Auth, goal_id: uuid.UUID) -> Goal:
    goal = next((g for g in collab.visible_goals(db, auth.user.id) if g.id == goal_id), None)
    if goal is None:
        raise HTTPException(404, "Not found.")
    return goal


def _editable(db: Session, auth: Auth, goal_id: uuid.UUID) -> Goal:
    goal = _seen(db, auth, goal_id)
    if goal.workspace_id is None and goal.user_id != auth.user.id:
        raise HTTPException(403, "Only your partner can change this goal.")
    return goal


def _tell_partner(db: Session, auth: Auth, goal: Goal, what: str) -> None:
    partner = collab.partner_of(db, auth.user.id)
    if partner and goal.workspace_id is not None:
        collab.notify(db, partner.id, f"{collab.first_name(auth.user)} {what} a goal you share.")


@router.get("")
def list_goals(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    return [_out(db, g, auth.user) for g in collab.visible_goals(db, auth.user.id)]


@router.post("", status_code=201)
def add_goal(data: GoalIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    workspace_id = None
    if data.together or data.shared:
        mine, _ = collab.need_partner(db, auth.user.id)
        workspace_id = mine.workspace_id if data.together else None
    goal = Goal(
        user_id=auth.user.id, workspace_id=workspace_id, title=data.title, target=data.target,
        unit=data.unit, due_date=data.due_date, shared=data.shared and not data.together,
    )
    db.add(goal)
    _tell_partner(db, auth, goal, "created")
    db.commit()
    return _out(db, goal, auth.user)


@router.delete("/{goal_id}", status_code=204)
def delete_goal(goal_id: uuid.UUID, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    goal = _editable(db, auth, goal_id)
    _tell_partner(db, auth, goal, "deleted")
    db.delete(goal)
    db.commit()


@router.put("/{goal_id}/sharing", status_code=204)
def set_sharing(goal_id: uuid.UUID, data: ShareIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    goal = _editable(db, auth, goal_id)
    if goal.workspace_id is not None:
        raise HTTPException(409, "A goal you do together is always shared.")
    if data.shared:
        collab.need_partner(db, auth.user.id)
    goal.shared = data.shared
    db.commit()


@router.post("/{goal_id}/progress", status_code=201)
def add_progress(goal_id: uuid.UUID, data: ProgressIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    goal = _editable(db, auth, goal_id)
    goal.progress.append(GoalProgress(user_id=auth.user.id, amount=data.amount))
    _tell_partner(db, auth, goal, "added progress to")
    db.commit()
    return _out(db, goal, auth.user)


@router.delete("/{goal_id}/progress/last", status_code=204)
def undo_progress(goal_id: uuid.UUID, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    goal = _editable(db, auth, goal_id)
    last = next((p for p in reversed(goal.progress) if p.user_id == auth.user.id), None)
    if last is None:
        raise HTTPException(409, "You have not added any progress.")
    goal.progress.remove(last)
    db.commit()


@router.post("/{goal_id}/milestones", status_code=201)
def add_milestone(goal_id: uuid.UUID, data: MilestoneIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    goal = _editable(db, auth, goal_id)
    goal.milestones.append(Milestone(title=data.title))
    db.commit()
    return _out(db, goal, auth.user)


@router.put("/{goal_id}/milestones/{milestone_id}", status_code=204)
def tick_milestone(
    goal_id: uuid.UUID, milestone_id: uuid.UUID, data: MilestoneDoneIn,
    auth: Auth = Depends(current_auth), db: Session = Depends(get_db),
):
    goal = _editable(db, auth, goal_id)
    milestone = next((m for m in goal.milestones if m.id == milestone_id), None)
    if milestone is None:
        raise HTTPException(404, "Not found.")
    if data.done and milestone.done_at is None:
        milestone.done_at, milestone.done_by = utc_now(), auth.user.id
        _tell_partner(db, auth, goal, "reached a milestone in")
    elif not data.done:
        milestone.done_at, milestone.done_by = None, None
    db.commit()