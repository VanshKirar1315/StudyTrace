import uuid

from fastapi import APIRouter, Depends, Form, HTTPException, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.models import Resource
from app.schemas.library_schemas import NewResource, ResourceFields
from app.services import collab_service as collab
from app.services import file_store
from app.services.study_service import aware, owned

router = APIRouter(prefix="/resources", tags=["resources"])
MAX_ITEMS = 500  # per person


def _out(item: Resource, user_id: uuid.UUID) -> dict:
    return {
        "id": str(item.id), "kind": item.kind, "title": item.title, "body": item.body, "url": item.url,
        "tags": item.tags, "shared": item.shared, "mine": item.user_id == user_id,
        "file_name": item.file_name, "file_size": item.file_size,
        "created_at": aware(item.created_at).isoformat(),
    }


def _room(db: Session, user_id: uuid.UUID) -> None:
    ids = db.scalars(select(Resource.id).where(Resource.user_id == user_id).limit(MAX_ITEMS)).all()
    if len(ids) >= MAX_ITEMS:
        raise HTTPException(409, "You have reached the limit. Delete something first.")


def _tell_partner(db: Session, auth: Auth) -> None:
    _, partner = collab.need_partner(db, auth.user.id)
    collab.notify(db, partner.id, f"{collab.first_name(auth.user)} shared a resource with you.")


def _check_kind(kind: str, data: ResourceFields) -> None:
    if kind == "link" and not data.url:
        raise HTTPException(422, "Add the web address, starting with http:// or https://.")


@router.get("")
def listing(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    user_id = auth.user.id
    partner = collab.partner_of(db, user_id)
    visible = [Resource.user_id == user_id]
    if partner:
        visible.append((Resource.user_id == partner.id) & Resource.shared.is_(True))
    items = db.scalars(select(Resource).where(or_(*visible)).order_by(Resource.created_at.desc()))
    return {"partner_name": partner.name if partner else None, "items": [_out(i, user_id) for i in items]}


@router.post("", status_code=201)
def create(data: NewResource, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _check_kind(data.kind, data)
    _room(db, auth.user.id)
    if data.shared:
        _tell_partner(db, auth)
    item = Resource(user_id=auth.user.id, **data.model_dump())
    db.add(item)
    db.commit()
    return _out(item, auth.user.id)


@router.post("/file", status_code=201)
def upload(
    file: UploadFile,
    title: str = Form("", max_length=120),
    tags: str = Form("", max_length=220),
    shared: bool = Form(False),
    auth: Auth = Depends(current_auth),
    db: Session = Depends(get_db),
):
    _room(db, auth.user.id)
    name = file_store.clean_name(file.filename or "")
    data = file.file.read(file_store.MAX_BYTES + 1)
    file_store.check(name, data)
    words = [t.strip()[:24] for t in tags.split(",") if t.strip()][:8]
    if shared:
        _tell_partner(db, auth)
    item = Resource(
        user_id=auth.user.id, kind="file", title=(title.strip() or name)[:120], tags=words, shared=shared,
        file_name=name, file_size=len(data), stored_name=file_store.save(data))
    db.add(item)
    try:
        db.commit()
    except Exception:
        file_store.remove(item.stored_name)
        raise
    return _out(item, auth.user.id)


@router.put("/{resource_id}")
def update(resource_id: uuid.UUID, data: ResourceFields, auth: Auth = Depends(current_auth),
           db: Session = Depends(get_db)):
    item = owned(db, Resource, resource_id, auth.user.id)  # the partner can only read
    _check_kind(item.kind, data)
    if data.shared and not item.shared:
        _tell_partner(db, auth)
    for field, value in data.model_dump().items():
        setattr(item, field, value)
    db.commit()
    return _out(item, auth.user.id)


@router.delete("/{resource_id}", status_code=204)
def delete(resource_id: uuid.UUID, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    item = owned(db, Resource, resource_id, auth.user.id)
    stored = item.stored_name
    db.delete(item)
    db.commit()
    file_store.remove(stored)


@router.get("/{resource_id}/file")
def download(resource_id: uuid.UUID, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    item = db.get(Resource, resource_id)
    partner = collab.partner_of(db, auth.user.id)
    allowed = item is not None and (
        item.user_id == auth.user.id or (item.shared and partner is not None and item.user_id == partner.id))
    if not allowed or item.kind != "file" or not file_store.path_of(item.stored_name).is_file():
        raise HTTPException(404, "Not found.")
    # Always a download: an uploaded file is never opened as a page of this site.
    return FileResponse(
        file_store.path_of(item.stored_name), media_type="application/octet-stream", filename=item.file_name,
        headers={"X-Content-Type-Options": "nosniff", "Cache-Control": "private, no-store"})