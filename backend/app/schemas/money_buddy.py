from datetime import datetime
from decimal import Decimal
from typing import Optional, List, Dict, Any
from pydantic import BaseModel, Field, AliasChoices, ConfigDict


class FinancialInsightCardOut(BaseModel):
    title: str
    type: str  # tip, warning, opportunity, projection
    summary: str
    action_label: Optional[str] = None
    action_route: Optional[str] = None
    metric: Optional[str] = None


class ChatMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True, populate_by_name=True)

    id: str
    role: str  # user, assistant, system
    content: str
    timestamp: datetime = Field(validation_alias=AliasChoices("timestamp", "created_at"))
    insight_cards: Optional[List[Dict[str, Any]]] = None
    suggested_followups: Optional[List[str]] = None


class SendMessageRequest(BaseModel):
    message: str = Field(..., min_length=1)
    context: Optional[Dict[str, Any]] = None


class SuggestedQuestionOut(BaseModel):
    id: str
    label: str
    category: str
    prompt: str


class TopCategoryItem(BaseModel):
    category: str
    amount: Decimal
    percentage: Decimal


class ActiveLoanItem(BaseModel):
    contact: str
    type: str  # lend, borrow
    remaining: Decimal
    due: Optional[str] = None
    status: str


class BudgetContextItem(BaseModel):
    name: str
    category: str
    limit: Decimal
    spent: Decimal
    remaining: Decimal
    is_exceeded: bool


class MoneyBuddyFinancialContextOut(BaseModel):
    total_income: Decimal
    total_expenses: Decimal
    net_balance: Decimal
    savings_rate: Decimal
    transaction_count: int
    top_categories: List[TopCategoryItem]
    total_receivable: Decimal
    total_payable: Decimal
    net_ledger_balance: Decimal
    active_loans: List[ActiveLoanItem]
    budgets: List[BudgetContextItem]

