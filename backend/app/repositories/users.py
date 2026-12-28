import uuid
from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models import RefreshSession, User


def by_email(db: Session, email: str) -> User | None:
    return db.scalar(select(User).where(User.email == email.lower()))


def session_by_hash(db: Session, token_hash: str) -> RefreshSession | None:
    # Row lock: two requests cannot rotate the same token at once.
    return db.scalar(
        select(RefreshSession).where(RefreshSession.token_hash == token_hash).with_for_update()
    )


def revoke_sessions(
    db: Session, user_id: uuid.UUID, now: datetime, keep: uuid.UUID | None = None
) -> None:
    query = update(RefreshSession).where(
        RefreshSession.user_id == user_id, RefreshSession.revoked_at.is_(None)
    )
    if keep:
        query = query.where(RefreshSession.id != keep)
    db.execute(query.values(revoked_at=now))
