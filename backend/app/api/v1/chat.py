import uuid

from fastapi import APIRouter, BackgroundTasks, Depends, Form, HTTPException, Query, Response, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import func, or_, select, update
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.models import Message, Resource, User
from app.schemas.library_schemas import GifIn, MessageIn, SignalIn, StickerIn
from app.services import collab_service as collab
from app.services import file_store, live
from app.services.study_service import aware, utc_now

router = APIRouter(prefix="/chat", tags=["chat"])
MEDIA = {
    "image": (set(file_store.IMAGES), file_store.MAX_BYTES, "PNG, JPG, WebP or GIF"),
    "sticker": (set(file_store.IMAGES), file_store.MAX_BYTES, "PNG, JPG, WebP or GIF"),
    "video": (file_store.VIDEOS, file_store.MAX_VIDEO_BYTES, "MP4, WebM or MOV"),
    "audio": (file_store.AUDIO, file_store.MAX_BYTES, "voice"),
    "document": (file_store.DOCUMENTS, file_store.MAX_BYTES, "PDF, Word, PowerPoint, Excel, TXT, MD or CSV"),
}


def _between(me: uuid.UUID, other: uuid.UUID):
    return (((Message.sender_id == me) & (Message.recipient_id == other))
            | ((Message.sender_id == other) & (Message.recipient_id == me)))


def _out(m: Message, me: uuid.UUID) -> dict:
    return {"id": str(m.id), "kind": m.kind, "body": m.body, "file_name": m.file_name, "file_size": m.file_size,
            "mine": m.sender_id == me, "seen": m.read_at is not None, "at": aware(m.created_at).isoformat()}


def _add(db: Session, sender: User, partner: User, **fields) -> Message:
    waiting = db.scalar(select(Message.id).where(
        Message.sender_id == sender.id, Message.recipient_id == partner.id, Message.read_at.is_(None)).limit(1))
    if waiting is None:  # one notification per unread bunch, without the message text
        collab.notify(db, partner.id, f"{collab.first_name(sender)} sent you a message.")
    message = Message(sender_id=sender.id, recipient_id=partner.id, **fields)
    db.add(message)
    return message


@router.get("")
def history(limit: int = Query(50, ge=1, le=1000), auth: Auth = Depends(current_auth),
            db: Session = Depends(get_db)):
    me = auth.user.id
    partner = collab.partner_of(db, me)
    if partner is None:
        return {"partner": None, "messages": [], "has_more": False, "unread": 0}
    rows = list(db.scalars(select(Message).where(_between(me, partner.id))
                           .order_by(Message.created_at.desc(), Message.id).limit(limit + 1)))
    unread = db.scalar(select(func.count()).select_from(Message).where(
        Message.sender_id == partner.id, Message.recipient_id == me, Message.read_at.is_(None)))
    return {
        "partner": {"id": str(partner.id), "name": partner.name, "bio": partner.bio,
                    "avatar_version": partner.avatar_version, "online": live.is_online(partner.id)},
        "messages": [_out(m, me) for m in reversed(rows[:limit])],
        "has_more": len(rows) > limit,
        "unread": unread,
    }


@router.get("/shared")
def shared(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    """Everything for the profile column: media, documents and links."""
    me = auth.user.id
    partner = collab.partner_of(db, me)
    if partner is None:
        return {"media": [], "documents": [], "links": [], "resource_files": [], "resource_links": []}
    rows = db.scalars(select(Message).where(
        _between(me, partner.id),
        or_(Message.kind.in_(["image", "video", "document", "gif"]), Message.body.like("%http%")),
    ).order_by(Message.created_at.desc()).limit(300)).all()
    resources = db.scalars(select(Resource).where(
        Resource.user_id.in_([me, partner.id]), Resource.shared.is_(True),
        Resource.kind.in_(["file", "link"])).order_by(Resource.created_at.desc())).all()
    return {
        "media": [_out(m, me) for m in rows if m.kind in ("image", "video", "gif")],
        "documents": [_out(m, me) for m in rows if m.kind == "document"],
        "links": [_out(m, me) for m in rows if m.kind == "text"],
        "resource_files": [{"id": str(r.id), "title": r.title, "file_name": r.file_name}
                           for r in resources if r.kind == "file"],
        "resource_links": [{"id": str(r.id), "title": r.title, "url": r.url} for r in resources if r.kind == "link"],
    }


@router.post("", status_code=201)
def send(data: MessageIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _, partner = collab.need_partner(db, auth.user.id)
    _add(db, auth.user, partner, body=data.body)
    db.commit()
    return {"ok": True}


@router.post("/sticker", status_code=201)
def sticker(data: StickerIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _, partner = collab.need_partner(db, auth.user.id)
    _add(db, auth.user, partner, kind="sticker", body=data.sticker)
    db.commit()
    return {"ok": True}


@router.post("/gif", status_code=201)
def gif(data: GifIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _, partner = collab.need_partner(db, auth.user.id)
    _add(db, auth.user, partner, kind="gif", body=data.url)
    db.commit()
    return {"ok": True}


@router.post("/call/signal", status_code=204)
def signal(data: SignalIn, tasks: BackgroundTasks, auth: Auth = Depends(current_auth),
           db: Session = Depends(get_db)):
    _, partner = collab.need_partner(db, auth.user.id)
    if data.kind == "offer":
        if not live.is_online(partner.id):
            raise HTTPException(409, f"{collab.first_name(partner)} is not online right now.")
        kind = "video" if data.video else "voice"
        collab.notify(db, partner.id, f"{collab.first_name(auth.user)} started a {kind} call with you.")
        db.commit()
    message = {"type": "signal", **data.model_dump()}
    tasks.add_task(live.send, partner.id, message)
    # Your other open tabs should stop ringing once one of them has answered.
    if data.kind in ("answer", "decline"):
        tasks.add_task(live.send, auth.user.id, {"type": "signal", "kind": "handled", "call_id": data.call_id})


@router.post("/file", status_code=201)
def send_file(file: UploadFile, kind: str = Form(...), auth: Auth = Depends(current_auth),
              db: Session = Depends(get_db)):
    if kind not in MEDIA:
        raise HTTPException(422, "Unknown attachment type.")
    _, partner = collab.need_partner(db, auth.user.id)
    suffixes, limit, label = MEDIA[kind]
    name = file_store.clean_name(file.filename or "")
    data = file.file.read(limit + 1)
    file_store.check(name, data, suffixes, limit, label)
    message = _add(db, auth.user, partner, kind=kind, file_name=name, file_size=len(data),
                   stored_name=file_store.save(data))
    try:
        db.commit()
    except Exception:
        file_store.remove(message.stored_name)
        raise
    return {"ok": True}


@router.get("/avatar")
def partner_avatar(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _, partner = collab.need_partner(db, auth.user.id)
    if partner.avatar is None:
        raise HTTPException(404, "No profile picture yet.")
    return Response(partner.avatar, media_type="image/webp", headers={"Cache-Control": "private, no-store"})


@router.get("/{message_id}/file")
def attachment(message_id: uuid.UUID, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    me = auth.user.id
    partner = collab.partner_of(db, me)
    message = db.get(Message, message_id)
    allowed = (message is not None and partner is not None and message.stored_name != ""
               and {message.sender_id, message.recipient_id} == {me, partner.id})
    if not allowed or not file_store.path_of(message.stored_name).is_file():
        raise HTTPException(404, "Not found.")
    return FileResponse(
        file_store.path_of(message.stored_name), media_type="application/octet-stream", filename=message.file_name,
        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, max-age=3600"})


@router.post("/typing", status_code=204)
def typing(tasks: BackgroundTasks, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _, partner = collab.need_partner(db, auth.user.id)
    tasks.add_task(live.ping, partner.id, "typing")


@router.post("/read", status_code=204)
def read(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _, partner = collab.need_partner(db, auth.user.id)
    db.execute(update(Message).where(
        Message.sender_id == partner.id, Message.recipient_id == auth.user.id, Message.read_at.is_(None)
    ).values(read_at=utc_now()))
    db.commit()