from decimal import Decimal
from typing import List
from pydantic import BaseModel


class CategoryBreakdown(BaseModel):
    category: str
    label: str
    amount: Decimal
    percentage: Decimal
    transaction_count: int
    color: str


class MonthlyTrendItem(BaseModel):
    period: str
    label: str
    income: Decimal
    expenses: Decimal
    savings: Decimal
    lent: Decimal
    borrowed: Decimal


class LendBorrowRatio(BaseModel):
    total_lent: Decimal
    total_borrowed: Decimal
    ratio: Decimal


class AnalyticsSummary(BaseModel):
    period: str
    total_income: Decimal
    total_expenses: Decimal
    savings_rate: Decimal
    highest_spending_category: str
    highest_spending_amount: Decimal
    average_daily_spend: Decimal
    category_breakdown: List[CategoryBreakdown]
    monthly_trends: List[MonthlyTrendItem]
    lend_borrow_ratio: LendBorrowRatio

