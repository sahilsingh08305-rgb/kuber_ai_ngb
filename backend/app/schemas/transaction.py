from datetime import datetime
from decimal import Decimal
from typing import Optional, List
from pydantic import ConfigDict, BaseModel, Field


class TransactionBase(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    amount: Decimal = Field(..., gt=0)
    type: str = Field(..., description="income, expense, transfer, lent, borrowed, settlement")
    category: str
    payment_method: str = "upi"
    date: datetime
    notes: Optional[str] = None
    tags: Optional[List[str]] = None
    contact_id: Optional[str] = None
    contact_name: Optional[str] = None


class TransactionCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=255)
    amount: Decimal = Field(..., gt=0)
    type: str
    category: str
    payment_method: str = "upi"
    date: datetime
    notes: Optional[str] = None
    tags: Optional[List[str]] = None
    contact_id: Optional[str] = None


class TransactionUpdate(BaseModel):
    title: Optional[str] = None
    amount: Optional[Decimal] = Field(None, gt=0)
    type: Optional[str] = None
    category: Optional[str] = None
    payment_method: Optional[str] = None
    date: Optional[datetime] = None
    notes: Optional[str] = None
    tags: Optional[List[str]] = None
    contact_id: Optional[str] = None


class TransactionOut(TransactionBase):
    id: str
    user_id: str
    bank_statement_id: Optional[str] = None
    is_verified: bool = True
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class TransactionListResponse(BaseModel):
    transactions: List[TransactionOut]
    total: int
    page: Optional[int] = 1
    limit: Optional[int] = 50
    total_pages: Optional[int] = 1

