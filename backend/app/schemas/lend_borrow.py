from datetime import datetime
from decimal import Decimal
from typing import Optional, List
from pydantic import ConfigDict, BaseModel, Field, field_serializer


class RepaymentCreate(BaseModel):
    loan_id: Optional[str] = None
    amount: Decimal = Field(..., gt=0)
    date: datetime
    payment_method: Optional[str] = "upi"
    notes: Optional[str] = None


class RepaymentOut(BaseModel):
    id: str
    loan_id: str
    amount: Decimal
    date: datetime
    notes: Optional[str] = None
    payment_method: Optional[str] = "upi"
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @field_serializer("amount", when_used="json")
    def serialize_amount(self, v: Decimal) -> float:
        return float(v)


class LendBorrowCreate(BaseModel):
    contact_id: Optional[str] = None
    contact_name: str = Field(..., min_length=1, max_length=255)
    type: str = Field(..., description="lend, borrow")
    principal_amount: Decimal = Field(..., gt=0)
    start_date: datetime
    due_date: datetime
    interest_rate: Optional[Decimal] = Decimal("0.00")
    notes: Optional[str] = None


class LendBorrowOut(BaseModel):
    id: str
    user_id: str
    contact_id: Optional[str] = None
    contact_name: str
    contact_avatar: Optional[str] = None
    contact_phone: Optional[str] = None
    type: str
    principal_amount: Decimal
    amount_paid: Decimal
    remaining_amount: Decimal
    status: str
    start_date: datetime
    due_date: datetime
    interest_rate: Decimal
    notes: Optional[str] = None
    repayments: List[RepaymentOut] = []
    reminders: List["PaymentReminderOut"] = []
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @field_serializer("principal_amount", "amount_paid", "remaining_amount", "interest_rate", when_used="json")
    def serialize_amounts(self, v: Decimal) -> float:
        return float(v)


class PaymentReminderOut(BaseModel):
    id: str
    loan_id: str
    user_id: str
    contact_id: Optional[str] = None
    contact_name: str
    contact_phone: Optional[str] = None
    channel: str = "whatsapp"
    amount: Decimal
    message: str
    status: str
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

    @field_serializer("amount", when_used="json")
    def serialize_amount(self, v: Decimal) -> float:
        return float(v)


class PaymentReminderPreviewOut(BaseModel):
    loan_id: str
    contact_id: Optional[str] = None
    contact_name: str
    contact_phone: Optional[str] = None
    raw_phone: Optional[str] = None
    has_valid_phone: bool
    phone_validation_error: Optional[str] = None
    outstanding_amount: Decimal
    due_date: Optional[datetime] = None
    default_message: str
    whatsapp_url: Optional[str] = None
    is_fully_repaid: bool
    can_send_reminder: bool

    @field_serializer("outstanding_amount", when_used="json")
    def serialize_amount(self, v: Decimal) -> float:
        return float(v)



class PaymentReminderConfirmCreate(BaseModel):
    message: str = Field(..., min_length=1)
    phone: Optional[str] = None
    status: Optional[str] = "user_confirmed_sent"
    idempotency_key: Optional[str] = None

