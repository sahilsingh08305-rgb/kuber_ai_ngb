from typing import List
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.schemas.insight import FinancialInsightOut, SpendingForecastOut
from app.services.insight_service import InsightService

router = APIRouter()


@router.get("", response_model=List[FinancialInsightOut])
def get_insights(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return InsightService.get_user_insights(db, current_user.id)


@router.get("/forecast", response_model=SpendingForecastOut)
def get_forecast(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return InsightService.get_forecast(db, current_user.id)


@router.post("/{id}/dismiss")
def dismiss_insight(
    id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    InsightService.dismiss_insight(db, id, current_user.id)
    return {"success": True}

