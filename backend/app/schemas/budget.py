from datetime import datetime
from decimal import Decimal
from typing import Optional
from pydantic import ConfigDict, BaseModel, Field


class BudgetCreate(BaseModel):
    category: str
    name: str = Field(..., min_length=1, max_length=255)
    limit_amount: Decimal = Field(..., gt=0)
    period: str = "monthly"
    alert_threshold: Optional[int] = 80


class BudgetUpdate(BaseModel):
    category: Optional[str] = None
    name: Optional[str] = None
    limit_amount: Optional[Decimal] = Field(None, gt=0)
    period: Optional[str] = None
    alert_threshold: Optional[int] = None


class BudgetOut(BaseModel):
    id: str
    user_id: str
    category: str
    name: str
    limit_amount: Decimal
    spent_amount: Decimal
    remaining_amount: Decimal
    period: str
    alert_threshold: int
    is_exceeded: bool
    start_date: datetime
    end_date: datetime
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

