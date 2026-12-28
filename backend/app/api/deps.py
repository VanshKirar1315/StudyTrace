import uuid
from dataclasses import dataclass

import jwt
from fastapi import Depends, HTTPException
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import decode_access_token
from app.models import RefreshSession, User

bearer = HTTPBearer(auto_error=False)


@dataclass
class Auth:
    user: User
    session_id: uuid.UUID


def current_auth(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer),
    db: Session = Depends(get_db),
) -> Auth:
    denied = HTTPException(401, "Please sign in.", headers={"WWW-Authenticate": "Bearer"})
    if credentials is None:
        raise denied
    try:
        user_id, session_id = decode_access_token(credentials.credentials)
    except (jwt.InvalidTokenError, ValueError):
        raise denied from None
    # Checking the session makes sign-out take effect immediately.
    session = db.get(RefreshSession, session_id)
    if session is None or session.revoked_at is not None or session.user_id != user_id:
        raise denied
    return Auth(db.get(User, user_id), session_id)
