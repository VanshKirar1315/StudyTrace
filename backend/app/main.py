import logging
import uuid

import jwt
from fastapi import Depends, FastAPI, Request
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.api.v1 import (
    analytics, auth, chat, dashboard, goals, guide, insights, know, notifications, paths, planner, reports, resources, rewards,
    roadmaps, study_sessions, tasks, users, workspace,
)
from app.core.config import get_settings
from app.core.database import SessionLocal, get_db
from app.core.security import decode_access_token
from app.services import collab_service, live

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

app = FastAPI(title="StudyTrace API", version="0.11.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in get_settings().cors_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)
# A successful change to any of these tells the partner's browser to refetch.
WATCHED = tuple(f"/api/v1/{name}" for name in ("tasks", "sessions", "goals", "workspace", "roadmaps", "paths", "users/me", "resources", "chat", "rewards", "know"))


def _partner_id(user_id: uuid.UUID) -> uuid.UUID | None:
    with SessionLocal() as db:
        partner = collab_service.partner_of(db, user_id)
        return partner.id if partner else None


@app.middleware("http")
async def tell_partner(request: Request, call_next):
    path = request.url.path
    header = request.headers.get("authorization", "")
    watched = (request.method in ("POST", "PUT", "PATCH", "DELETE")
               and path.startswith(WATCHED) and not path.endswith(("/ticket", "/typing", "/signal"))
               and header.lower().startswith("bearer "))
    user_id = before = None
    if watched:
        try:
            user_id, _ = decode_access_token(header[7:])
            before = await run_in_threadpool(_partner_id, user_id)  # needed when leaving
        except (jwt.InvalidTokenError, ValueError):
            user_id = None
    response = await call_next(request)
    if user_id and response.status_code < 400:
        after = await run_in_threadpool(_partner_id, user_id)
        for target in {before, after} - {None}:
            await live.ping(target)
    return response


for module in (auth, users, tasks, study_sessions, dashboard, workspace, goals, notifications, roadmaps, paths, analytics, resources, chat, reports, insights, guide, planner, rewards, know):
    app.include_router(module.router, prefix="/api/v1")


@app.get("/", include_in_schema=False)
def root():
    """The bare backend address opens the app, instead of answering "Not Found"."""
    first = get_settings().cors_origins.split(",")[0].strip()
    return RedirectResponse(first if first.startswith("http") else "/docs")


@app.api_route("/ping", methods=["GET", "HEAD"], include_in_schema=False)
def ping():
    """For the uptime monitor that keeps a free host awake. It skips the database on purpose."""
    return {"ok": True}


@app.get("/api/v1/health", tags=["health"])
def health(db: Session = Depends(get_db)):
    db.execute(text("SELECT 1"))
    return {"status": "ok"}