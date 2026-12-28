from datetime import datetime, timezone

from fastapi import APIRouter, Cookie, Depends, Request, Response
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.config import get_settings
from app.core.database import get_db
from app.core.security import create_access_token, hash_token
from app.models import User
from app.repositories import users
from app.schemas.user import AuthOut, LoginIn, RegisterIn, UserOut
from app.services import auth as service

router = APIRouter(prefix="/auth", tags=["auth"])
COOKIE = "st_refresh"
COOKIE_PATH = "/api/v1/auth"


def _set_cookie(response: Response, token: str) -> None:
    settings = get_settings()
    response.set_cookie(
        COOKIE,
        token,
        max_age=settings.refresh_token_days * 86400,
        httponly=True,
        secure=settings.cookie_secure,
        samesite="lax",
        path=COOKIE_PATH,
    )


def _reply(response: Response, user: User, session_id, token: str) -> AuthOut:
    _set_cookie(response, token)
    return AuthOut(
        access_token=create_access_token(user.id, session_id),
        user=UserOut.model_validate(user),
    )


@router.post("/register", response_model=AuthOut, status_code=201)
def register(data: RegisterIn, response: Response, db: Session = Depends(get_db)):
    user = service.register(db, data)
    session, token = service.start_session(db, user)
    db.commit()
    return _reply(response, user, session.id, token)


@router.post("/login", response_model=AuthOut)
def login(data: LoginIn, request: Request, response: Response, db: Session = Depends(get_db)):
    client = request.client.host if request.client else "unknown"
    user = service.authenticate(db, data, client)
    session, token = service.start_session(db, user)
    db.commit()
    return _reply(response, user, session.id, token)


@router.post("/refresh", response_model=AuthOut)
def refresh(
    response: Response,
    st_refresh: str | None = Cookie(default=None),
    db: Session = Depends(get_db),
):
    user, session, token = service.rotate(db, st_refresh or "")
    db.commit()
    return _reply(response, user, session.id, token)


@router.post("/logout", status_code=204)
def logout(
    response: Response,
    st_refresh: str | None = Cookie(default=None),
    db: Session = Depends(get_db),
):
    if st_refresh:
        session = users.session_by_hash(db, hash_token(st_refresh))
        if session and session.revoked_at is None:
            session.revoked_at = datetime.now(timezone.utc)
            db.commit()
    response.delete_cookie(COOKIE, path=COOKIE_PATH)


@router.post("/logout-others", status_code=204)
def logout_others(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    users.revoke_sessions(db, auth.user.id, datetime.now(timezone.utc), keep=auth.session_id)
    db.commit()
