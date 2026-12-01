from datetime import datetime
from decimal import Decimal
from typing import Optional
from pydantic import ConfigDict, BaseModel


class FinancialInsightOut(BaseModel):
    id: str
    title: str
    description: str
    category: str
    severity: str
    potential_savings: Optional[Decimal] = None
    confidence_score: Decimal
    impact_area: str
    action_recommended: Optional[str] = None
    date_detected: datetime
    is_dismissed: bool = False

    model_config = ConfigDict(from_attributes=True)


class SpendingForecastOut(BaseModel):
    current_month_projected: Decimal
    difference_from_last_month: Decimal
    safe_daily_spend_limit: Decimal
    end_of_month_projected_savings: Decimal
    projected_days_runway: int

