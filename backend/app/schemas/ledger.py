from datetime import datetime
from decimal import Decimal
from typing import Optional
from pydantic import ConfigDict, BaseModel, Field


class ContactCreate(BaseModel):
    name: str = Field(..., min_length=2, max_length=255)
    phone: Optional[str] = None
    email: Optional[str] = None
    relationship: Optional[str] = "friend"


class ContactOut(BaseModel):
    id: str
    user_id: str
    name: str
    phone: Optional[str] = None
    email: Optional[str] = None
    avatar: Optional[str] = None
    relationship: str
    net_balance: Decimal
    total_lent: Decimal
    total_borrowed: Decimal
    total_settled: Decimal
    last_interaction: datetime
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class LedgerEntryCreate(BaseModel):
    contact_id: str
    amount: Decimal = Field(..., gt=0)
    entry_type: str = Field(..., description="gave, received, settlement, expense_split")
    description: str = Field(..., min_length=1, max_length=255)
    date: datetime
    due_date: Optional[datetime] = None
    notes: Optional[str] = None


class LedgerEntryOut(BaseModel):
    id: str
    contact_id: str
    user_id: str
    amount: Decimal
    entry_type: str
    description: str
    date: datetime
    due_date: Optional[datetime] = None
    notes: Optional[str] = None
    settled: bool
    settled_date: Optional[datetime] = None
    transaction_id: Optional[str] = None
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)


class SettleBalanceRequest(BaseModel):
    contact_id: str
    amount: Decimal = Field(..., gt=0)
    date: datetime
    payment_method: Optional[str] = "upi"
    notes: Optional[str] = None

