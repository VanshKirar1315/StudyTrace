import uuid

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.models import PathShare, PathTask, PathTick, Task
from app.schemas.career_schemas import LinkIn
from app.schemas.collab_schemas import ShareIn
from app.services import collab_service as collab
from app.services.career_paths import PATHS, keys_of, node_key
from app.services.study_service import owned

router = APIRouter(prefix="/paths", tags=["career paths"])


def _known(slug: str, key: str | None = None) -> None:
    if slug not in PATHS or (key is not None and key not in keys_of(slug)):
        raise HTTPException(404, "Not found.")


def _ticks(db: Session, user_id: uuid.UUID, slug: str) -> set[str]:
    found = db.scalars(select(PathTick.node_key).where(PathTick.user_id == user_id, PathTick.slug == slug))
    # Topics that have since left the outline are not counted.
    return set(found) & set(keys_of(slug))


@router.get("")
def overview(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    me = auth.user.id
    partner = collab.partner_of(db, me)
    started = set(db.scalars(select(PathTick.slug).where(PathTick.user_id == me).group_by(PathTick.slug)))
    theirs = set(db.scalars(select(PathShare.slug).where(PathShare.user_id == partner.id))) if partner else set()
    paths = [
        {
            "slug": slug, "name": path["name"], "line": path["line"], "total": len(keys_of(slug)),
            "done": len(_ticks(db, me, slug)) if slug in started else 0,
            "partner_done": len(_ticks(db, partner.id, slug)) if slug in theirs else None,
        }
        for slug, path in PATHS.items()
    ]
    return {"partner_name": partner.name if partner else None, "paths": paths}


@router.get("/{slug}")
def detail(slug: str, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _known(slug)
    me = auth.user.id
    partner = collab.partner_of(db, me)
    path = PATHS[slug]
    links: dict[str, list] = {}
    rows = db.execute(
        select(PathTask.node_key, Task).join(Task, Task.id == PathTask.task_id)
        .where(PathTask.slug == slug, Task.user_id == me)
    )
    for key, task in rows:
        links.setdefault(key, []).append({"id": task.id, "title": task.title, "done": task.status == "completed"})
    theirs = partner is not None and db.get(PathShare, (partner.id, slug)) is not None
    return {
        "slug": slug, "name": path["name"],
        "phases": [
            {"name": phase, "topics": [
                {"name": topic, "items": [{"key": node_key(phase, topic, sub), "name": sub} for sub in subs]}
                for topic, subs in topics
            ]}
            for phase, topics in path["phases"].items()
        ],
        "done": sorted(_ticks(db, me, slug)),
        "links": links,
        "shared": db.get(PathShare, (me, slug)) is not None,
        "partner_name": partner.name if partner else None,
        "partner_done": sorted(_ticks(db, partner.id, slug)) if theirs else None,
    }


@router.put("/{slug}/ticks/{key}", status_code=204)
def tick(slug: str, key: str, data: LinkIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    """`linked` true means done. Only the person ever ticks a topic."""
    _known(slug, key)
    row = db.get(PathTick, (auth.user.id, slug, key))
    if data.linked and row is None:
        db.add(PathTick(user_id=auth.user.id, slug=slug, node_key=key))
    elif not data.linked and row:
        db.delete(row)
    db.commit()


@router.put("/{slug}/sharing", status_code=204)
def share(slug: str, data: ShareIn, auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _known(slug)
    row = db.get(PathShare, (auth.user.id, slug))
    if data.shared:
        collab.need_partner(db, auth.user.id)
        if row is None:
            db.add(PathShare(user_id=auth.user.id, slug=slug))
    elif row:
        db.delete(row)
    db.commit()


@router.put("/{slug}/topics/{key}/tasks/{task_id}", status_code=204)
def link_task(slug: str, key: str, task_id: uuid.UUID, data: LinkIn,
              auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    _known(slug, key)
    owned(db, Task, task_id, auth.user.id)
    row = db.get(PathTask, task_id)
    if data.linked:
        if row is None:
            db.add(PathTask(task_id=task_id, slug=slug, node_key=key))
        else:
            row.slug, row.node_key = slug, key
    elif row and (row.slug, row.node_key) == (slug, key):
        db.delete(row)
    db.commit()