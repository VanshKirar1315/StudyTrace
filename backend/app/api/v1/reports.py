from typing import Literal

from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.orm import Session

from app.api.deps import Auth, current_auth
from app.core.database import get_db
from app.services import reports

router = APIRouter(prefix="/reports", tags=["reports"])

Period = Literal["week", "month"]


@router.get("")
def report(period: Period = "week", offset: int = Query(0, ge=0, le=120),
           auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    return reports.build(db, auth.user, period, offset)


@router.get("/pdf")
def report_pdf(period: Period = "week", offset: int = Query(0, ge=0, le=120),
               totals: bool = True, tasks: bool = True, goals: bool = True, partner: bool = False,
               auth: Auth = Depends(current_auth), db: Session = Depends(get_db)):
    body = reports.pdf(db, auth.user, period, offset, totals=totals, tasks=tasks, goals=goals, partner=partner)
    return Response(body, media_type="application/pdf", headers={
        "Content-Disposition": 'attachment; filename="studytrace-report.pdf"', "Cache-Control": "no-store"})