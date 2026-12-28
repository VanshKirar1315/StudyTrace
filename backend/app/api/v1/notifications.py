from fastapi import APIRouter, Depends
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.models import Notification
from app.schemas.collab_schemas import NotificationOut
from app.services.study_service import aware, utc_now

router = APIRouter(prefix="/notifications", tags=["notifications"])


@router.get("", response_model=list[NotificationOut])
def latest(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    query = select(Notification).where(Notification.user_id == auth.user.id)
    return [
        NotificationOut(id=n.id, text=n.text, created_at=aware(n.created_at).isoformat(), read=n.read_at is not None)
        for n in db.scalars(query.order_by(Notification.created_at.desc()).limit(20))
    ]


@router.post("/read", status_code=204)
def mark_read(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    db.execute(update(Notification)
               .where(Notification.user_id == auth.user.id, Notification.read_at.is_(None))
               .values(read_at=utc_now()))
    db.commit()