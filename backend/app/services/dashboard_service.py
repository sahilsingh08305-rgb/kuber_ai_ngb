from decimal import Decimal
from datetime import datetime, timezone, timedelta
from typing import List
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.models.transaction import Transaction
from app.models.lend_borrow import LendBorrowRecord
from app.models.insight import FinancialInsight
from app.schemas.dashboard import DashboardData, FinancialSummary, MonthlyOverviewPoint
from app.schemas.transaction import TransactionOut
from app.schemas.insight import FinancialInsightOut
from app.services.budget_service import BudgetService
from app.services.lend_borrow_service import LendBorrowService


class DashboardService:
    @staticmethod
    def get_dashboard_data(db: Session, user_id: str, currency: str = "INR") -> DashboardData:
        # Total income across all types (income, credit)
        total_income = (
            db.query(func.coalesce(func.sum(Transaction.amount), Decimal("0.00")))
            .filter(
                Transaction.user_id == user_id,
                Transaction.type.in_(["income", "credit"]),
            )
            .scalar()
        ) or Decimal("0.00")

        # Total expenses across all types (expense, debit)
        total_expenses = (
            db.query(func.coalesce(func.sum(Transaction.amount), Decimal("0.00")))
            .filter(
                Transaction.user_id == user_id,
                Transaction.type.in_(["expense", "debit"]),
            )
            .scalar()
        ) or Decimal("0.00")

        net_savings = total_income - total_expenses
        total_balance = net_savings

        savings_rate = Decimal("0.00")
        if total_income > Decimal("0.00"):
            savings_rate = Decimal(round((net_savings / total_income) * 100, 1))

        # Lending & Borrowing dues
        all_loans = LendBorrowService.get_records(db, user_id)
        money_lent = sum(
            (l.remaining_amount for l in all_loans if l.type == "lend" and l.status != "paid"),
            Decimal("0.00"),
        )
        money_borrowed = sum(
            (l.remaining_amount for l in all_loans if l.type == "borrow" and l.status != "paid"),
            Decimal("0.00"),
        )
        receivables = money_lent
        payables = money_borrowed
        net_ledger_balance = money_lent - money_borrowed

        # Active Budgets
        budgets = BudgetService.get_budgets(db, user_id)
        monthly_budget = sum((b.limit_amount for b in budgets), Decimal("0.00"))
        monthly_spent = sum((b.spent_amount for b in budgets), Decimal("0.00"))

        summary = FinancialSummary(
            total_balance=total_balance,
            total_income=total_income,
            total_expenses=total_expenses,
            net_savings=net_savings,
            savings_rate=savings_rate,
            money_lent=money_lent,
            money_borrowed=money_borrowed,
            net_ledger_balance=net_ledger_balance,
            receivables=receivables,
            payables=payables,
            monthly_budget=monthly_budget,
            monthly_spent=monthly_spent,
            currency=currency,
        )

        # Monthly Overview Points (dynamically covers active transaction history, min 6 months)
        now = datetime.now(timezone.utc)
        monthly_overview: List[MonthlyOverviewPoint] = []
        months_short = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

        earliest_tx = (
            db.query(func.min(Transaction.date))
            .filter(Transaction.user_id == user_id)
            .scalar()
        )

        months_back = 5  # default to last 6 months (5 down to 0)
        if earliest_tx:
            earliest_dt = earliest_tx.replace(tzinfo=timezone.utc) if earliest_tx.tzinfo is None else earliest_tx
            diff_months = (now.year - earliest_dt.year) * 12 + (now.month - earliest_dt.month)
            if diff_months > months_back:
                months_back = min(diff_months, 23)

        for i in range(months_back, -1, -1):
            target_year = now.year
            target_month = now.month - i
            while target_month <= 0:
                target_month += 12
                target_year -= 1

            start_month_dt = datetime(target_year, target_month, 1, 0, 0, 0, tzinfo=timezone.utc)
            if target_month == 12:
                next_month_dt = datetime(target_year + 1, 1, 1, 0, 0, 0, tzinfo=timezone.utc)
            else:
                next_month_dt = datetime(target_year, target_month + 1, 1, 0, 0, 0, tzinfo=timezone.utc)

            m_income = (
                db.query(func.coalesce(func.sum(Transaction.amount), Decimal("0.00")))
                .filter(
                    Transaction.user_id == user_id,
                    Transaction.type.in_(["income", "credit"]),
                    Transaction.date >= start_month_dt,
                    Transaction.date < next_month_dt,
                )
                .scalar()
            ) or Decimal("0.00")

            m_expense = (
                db.query(func.coalesce(func.sum(Transaction.amount), Decimal("0.00")))
                .filter(
                    Transaction.user_id == user_id,
                    Transaction.type.in_(["expense", "debit"]),
                    Transaction.date >= start_month_dt,
                    Transaction.date < next_month_dt,
                )
                .scalar()
            ) or Decimal("0.00")

            m_lent = (
                db.query(func.coalesce(func.sum(Transaction.amount), Decimal("0.00")))
                .filter(
                    Transaction.user_id == user_id,
                    Transaction.type == "lent",
                    Transaction.date >= start_month_dt,
                    Transaction.date < next_month_dt,
                )
                .scalar()
            ) or Decimal("0.00")

            m_borrowed = (
                db.query(func.coalesce(func.sum(Transaction.amount), Decimal("0.00")))
                .filter(
                    Transaction.user_id == user_id,
                    Transaction.type == "borrowed",
                    Transaction.date >= start_month_dt,
                    Transaction.date < next_month_dt,
                )
                .scalar()
            ) or Decimal("0.00")

            month_label = months_short[target_month - 1]
            if target_year != now.year:
                month_label = f"{month_label} '{str(target_year)[2:]}"

            monthly_overview.append(
                MonthlyOverviewPoint(
                    month=month_label,
                    income=m_income,
                    expenses=m_expense,
                    savings=m_income - m_expense,
                    lent=m_lent,
                    borrowed=m_borrowed,
                )
            )

        # Recent transactions (5 latest)
        recent_txs = (
            db.query(Transaction)
            .filter(Transaction.user_id == user_id)
            .order_by(Transaction.date.desc())
            .limit(5)
            .all()
        )

        # Upcoming dues
        upcoming_dues = [l for l in all_loans if l.status in ("active", "partially_paid", "overdue")][:5]

        # Recent Insights
        insights = (
            db.query(FinancialInsight)
            .filter(FinancialInsight.user_id == user_id, FinancialInsight.is_dismissed == False)
            .order_by(FinancialInsight.date_detected.desc())
            .limit(3)
            .all()
        )

        return DashboardData(
            summary=summary,
            monthly_overview=monthly_overview,
            recent_transactions=[TransactionOut.model_validate(t) for t in recent_txs],
            upcoming_dues=upcoming_dues,
            active_budgets=budgets,
            recent_insights=[FinancialInsightOut.model_validate(ins) for ins in insights],
        )

