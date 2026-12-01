from decimal import Decimal
from typing import List
from pydantic import BaseModel
from app.schemas.transaction import TransactionOut
from app.schemas.lend_borrow import LendBorrowOut
from app.schemas.budget import BudgetOut
from app.schemas.insight import FinancialInsightOut


class FinancialSummary(BaseModel):
    total_balance: Decimal
    total_income: Decimal
    total_expenses: Decimal
    net_savings: Decimal
    savings_rate: Decimal  # percentage
    money_lent: Decimal
    money_borrowed: Decimal
    net_ledger_balance: Decimal
    receivables: Decimal
    payables: Decimal
    monthly_budget: Decimal
    monthly_spent: Decimal
    currency: str = "INR"


class MonthlyOverviewPoint(BaseModel):
    month: str
    income: Decimal
    expenses: Decimal
    savings: Decimal
    lent: Decimal
    borrowed: Decimal


class DashboardData(BaseModel):
    summary: FinancialSummary
    monthly_overview: List[MonthlyOverviewPoint]
    recent_transactions: List[TransactionOut]
    upcoming_dues: List[LendBorrowOut]
    active_budgets: List[BudgetOut]
    recent_insights: List[FinancialInsightOut]

