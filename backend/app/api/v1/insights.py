"""Models over your own records. Nothing here reads another person's data."""

from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.services.insights import everything

router = APIRouter(prefix="/insights", tags=["insights"])


@router.get("")
def insights(auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    return everything(db, auth.user)