import secrets
import time
import uuid
from collections import defaultdict
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.core.security import hash_token
from app.models import (
    Goal, PathShare, Reaction, Reply, Resource, Roadmap, Task, TaskShare, Workspace, WorkspaceInvite, WorkspaceMember,
)
from app.schemas.collab_schemas import CheerIn, JoinIn, ReactionIn, ReplyIn, ShareIn, SharingIn
from app.services import collab_service as collab
from app.services import live
from app.services.study_service import aware, owned, utc_now

router = APIRouter(prefix="/workspace", tags=["workspace"])
ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # no look-alike characters
_join_failures: dict[uuid.UUID, list[float]] = defaultdict(list)


@router.get("")
def overview(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    user = auth.user
    mine = collab.membership(db, user.id)
    partner = collab.partner_of(db, user.id)
    shared_ids = db.scalars(select(TaskShare.task_id).join(Task, Task.id == TaskShare.task_id).where(Task.user_id == user.id))
    reply = {
        "partner": None,
        "share_study_time": bool(mine and mine.share_study_time),
        "shared_task_ids": [str(i) for i in shared_ids],
        "streak": collab.streak(db, user),
        "you": collab.today_stats(db, user, only_shared=False, show_time=True),
    }
    if partner:
        theirs = collab.membership(db, partner.id)
        reply["partner"] = {
            "id": str(partner.id),
            "name": partner.name,
            **collab.today_stats(db, partner, only_shared=True, show_time=theirs.share_study_time),
        }
    return reply


@router.post("/invite", status_code=201)
def invite(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    mine = collab.membership(db, auth.user.id)
    if mine is None:
        workspace = Workspace()
        db.add(workspace)
        db.flush()
        mine = WorkspaceMember(user_id=auth.user.id, workspace_id=workspace.id)
        db.add(mine)
    elif collab.partner_of(db, auth.user.id):
        raise HTTPException(409, "Your workspace already has two people.")
    code = "".join(secrets.choice(ALPHABET) for _ in range(8))
    db.execute(delete(WorkspaceInvite).where(WorkspaceInvite.workspace_id == mine.workspace_id))
    db.add(WorkspaceInvite(
        workspace_id=mine.workspace_id, code_hash=hash_token(code), expires_at=utc_now() + timedelta(hours=24)))
    db.commit()
    return {"code": f"{code[:4]}-{code[4:]}"}


@router.post("/join", status_code=204)
def join(data: JoinIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    user = auth.user
    now = time.monotonic()
    failures = _join_failures[user.id] = [t for t in _join_failures[user.id] if now - t < 900]
    if len(failures) >= 10:
        raise HTTPException(429, "Too many wrong codes. Try again in a while.")
    code = data.code.replace("-", "").replace(" ", "").upper()
    found = db.scalar(select(WorkspaceInvite).where(WorkspaceInvite.code_hash == hash_token(code)))
    if found is None or aware(found.expires_at) < utc_now():
        failures.append(now)
        raise HTTPException(400, "That code is wrong or has expired.")
    # Lock the workspace so two people cannot take the last place together.
    db.get(Workspace, found.workspace_id, with_for_update=True)
    mine = collab.membership(db, user.id)
    if mine and mine.workspace_id == found.workspace_id:
        raise HTTPException(409, "That is your own code. Send it to your partner.")
    if collab.partner_of(db, user.id):
        raise HTTPException(409, "Leave your current workspace first.")
    others = collab.members(db, found.workspace_id)
    if len(others) >= 2:
        raise HTTPException(409, "That workspace is already full.")
    if mine:
        old = mine.workspace_id
        db.delete(mine)
        db.flush()
        db.execute(delete(Workspace).where(Workspace.id == old))
    db.add(WorkspaceMember(user_id=user.id, workspace_id=found.workspace_id))
    db.delete(found)  # single use
    for other in others:
        collab.notify(db, other.user_id, f"{collab.first_name(user)} joined your workspace.")
    db.commit()


@router.post("/leave", status_code=204)
def leave(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    user = auth.user
    mine = collab.membership(db, user.id)
    if mine is None:
        raise HTTPException(409, "You are not in a workspace.")
    partner = collab.partner_of(db, user.id)
    # Everything goes back to private, so a future partner sees nothing by accident.
    db.execute(delete(TaskShare).where(TaskShare.task_id.in_(select(Task.id).where(Task.user_id == user.id))))
    db.execute(update(Goal).where(Goal.user_id == user.id, Goal.workspace_id.is_(None)).values(shared=False))
    db.execute(update(Roadmap).where(Roadmap.user_id == user.id).values(shared=False))
    db.execute(delete(PathShare).where(PathShare.user_id == user.id))
    db.execute(update(Resource).where(Resource.user_id == user.id).values(shared=False))
    workspace_id = mine.workspace_id
    db.delete(mine)
    db.execute(delete(WorkspaceInvite).where(WorkspaceInvite.workspace_id == workspace_id))
    db.flush()
    if partner:
        collab.notify(db, partner.id, f"{collab.first_name(user)} left your workspace.")
    else:
        db.execute(delete(Workspace).where(Workspace.id == workspace_id))
    db.commit()


@router.put("/sharing", status_code=204)
def sharing(data: SharingIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    mine, _ = collab.need_partner(db, auth.user.id)
    mine.share_study_time = data.share_study_time
    db.commit()


@router.put("/tasks/{task_id}", status_code=204)
def share_task(task_id: uuid.UUID, data: ShareIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    owned(db, Task, task_id, auth.user.id)
    share = db.get(TaskShare, task_id)
    if data.shared:
        collab.need_partner(db, auth.user.id)
        if share is None:
            db.add(TaskShare(task_id=task_id))
    elif share:
        db.delete(share)
    db.commit()


@router.get("/feed")
def activity(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    mine = collab.membership(db, auth.user.id)
    items = collab.feed(db, auth.user)
    partner = collab.partner_of(db, auth.user.id)
    # Someone who has left the workspace does not stay visible to the next person.
    people = [auth.user.id] + ([partner.id] if partner else [])
    if not mine or not items:
        return []
    keys = [i["key"] for i in items]
    reactions = list(db.scalars(select(Reaction).where(
        Reaction.workspace_id == mine.workspace_id, Reaction.item_key.in_(keys), Reaction.user_id.in_(people))))
    replies = list(db.scalars(select(Reply).where(
        Reply.workspace_id == mine.workspace_id, Reply.item_key.in_(keys), Reply.user_id.in_(people)).order_by(Reply.created_at)))
    for item in items:
        key = item["key"]
        item["reactions"] = [{"kind": r.kind, "user_id": str(r.user_id)} for r in reactions if r.item_key == key]
        item["replies"] = [{"text": r.text, "user_id": str(r.user_id)} for r in replies if r.item_key == key]
    return items


def _item(db: Session, auth: Auth, key: str):
    mine, partner = collab.need_partner(db, auth.user.id)
    item = next((i for i in collab.feed(db, auth.user) if i["key"] == key), None)
    if item is None:
        raise HTTPException(404, "That activity is no longer shared.")
    return mine, partner, item


@router.post("/reactions", status_code=204)
def react(data: ReactionIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    """Pressing the same reaction again takes it back."""
    mine, partner, item = _item(db, auth, data.item_key)
    spot = (mine.workspace_id, data.item_key, auth.user.id, data.kind)
    existing = db.get(Reaction, spot)
    if existing:
        db.delete(existing)
    else:
        db.add(Reaction(workspace_id=spot[0], item_key=spot[1], user_id=spot[2], kind=spot[3]))
        if item["actor_id"] == str(partner.id):
            collab.notify(db, partner.id, f"{collab.first_name(auth.user)} reacted to your activity.")
    db.commit()


@router.post("/replies", status_code=201)
def reply(data: ReplyIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    mine, partner, _ = _item(db, auth, data.item_key)
    db.add(Reply(workspace_id=mine.workspace_id, item_key=data.item_key, user_id=auth.user.id, text=data.text))
    collab.notify(db, partner.id, f"{collab.first_name(auth.user)} replied: {data.text}"[:300])
    db.commit()
    return {"ok": True}


@router.post("/cheer", status_code=201)
def cheer(data: CheerIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _, partner = collab.need_partner(db, auth.user.id)
    collab.notify(db, partner.id, f"{collab.first_name(auth.user)}: {data.text}"[:300])
    db.commit()
    return {"ok": True}


@router.post("/ticket")
def ticket(auth: Auth = Depends(current_auth)):
    return {"ticket": live.new_ticket(auth.user.id)}


@router.websocket("/ws")
async def socket(websocket: WebSocket, ticket: str = ""):
    user_id = live.use_ticket(ticket)
    if user_id is None:
        await websocket.close(code=1008)
        return
    await websocket.accept()
    live.add(user_id, websocket)
    try:
        while True:
            await websocket.receive_text()  # keep-alive messages from the browser
    except WebSocketDisconnect:
        pass
    finally:
        live.remove(user_id, websocket)