"""Account and session rules. Routers call these; they own the transactions."""

import logging
import time
from collections import defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core import security
from app.core.config import get_settings
from app.models import RefreshSession, User
from app.repositories import users
from app.schemas.user import LoginIn, RegisterIn

log = logging.getLogger("studytrace.auth")

MAX_FAILURES = 10
WINDOW_SECONDS = 15 * 60
# In memory: fine for a single server instance.
_failures: dict[str, list[float]] = defaultdict(list)


def _throttle(key: str) -> None:
    cutoff = time.monotonic() - WINDOW_SECONDS
    _failures[key] = [t for t in _failures[key] if t > cutoff]
    if len(_failures[key]) >= MAX_FAILURES:
        raise HTTPException(429, "Too many attempts. Try again in a few minutes.")


def _aware(value: datetime) -> datetime:
    # SQLite (used in tests) drops the timezone; PostgreSQL keeps it.
    return value if value.tzinfo else value.replace(tzinfo=timezone.utc)


def start_session(db: Session, user: User) -> tuple[RefreshSession, str]:
    token = security.new_refresh_token()
    session = RefreshSession(
        user_id=user.id,
        token_hash=security.hash_token(token),
        expires_at=datetime.now(timezone.utc)
        + timedelta(days=get_settings().refresh_token_days),
    )
    db.add(session)
    db.flush()
    return session, token


def register(db: Session, data: RegisterIn) -> User:
    code = get_settings().registration_code
    if code and data.code != code:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "That invite code is not correct.")
    user = User(
        email=data.email.lower(),
        name=data.name,
        password_hash=security.hash_password(data.password),
    )
    db.add(user)
    try:
        db.flush()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, "An account with this email already exists.") from None
    return user


def authenticate(db: Session, data: LoginIn, client: str) -> User:
    key = f"{client}:{data.email.lower()}"
    _throttle(key)
    user = users.by_email(db, data.email)
    stored = user.password_hash if user else security.DUMMY_HASH
    if not security.verify_password(stored, data.password) or not user:
        _failures[key].append(time.monotonic())
        log.warning("Failed sign-in from %s", client)
        raise HTTPException(401, "Email or password is incorrect.")
    _failures.pop(key, None)
    return user


def rotate(db: Session, token: str) -> tuple[User, RefreshSession, str]:
    """Swap a refresh token for a new one. A reused token signs the user out everywhere."""
    now = datetime.now(timezone.utc)
    current = users.session_by_hash(db, security.hash_token(token))
    if current is None:
        raise HTTPException(401, "Please sign in again.")
    if current.revoked_at is not None:
        users.revoke_sessions(db, current.user_id, now)
        db.commit()
        log.warning("Refresh token reused for user %s", current.user_id)
        raise HTTPException(401, "Please sign in again.")
    if _aware(current.expires_at) <= now:
        raise HTTPException(401, "Your session expired. Please sign in again.")
    current.revoked_at = now
    user = db.get(User, current.user_id)
    session, new_token = start_session(db, user)
    return user, session, new_token
