from decimal import Decimal
from datetime import datetime, timezone, timedelta
from typing import List
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.models.transaction import Transaction
from app.schemas.analytics import AnalyticsSummary, CategoryBreakdown, MonthlyTrendItem, LendBorrowRatio
from app.services.lend_borrow_service import LendBorrowService

CATEGORY_COLORS = {
    "investment": "#3B82F6",
    "rent_housing": "#6366F1",
    "food_dining": "#EC4899",
    "groceries": "#10B981",
    "utilities": "#F59E0B",
    "transport": "#14B8A6",
    "shopping": "#8B5CF6",
    "entertainment": "#F43F5E",
    "health_medical": "#06B6D4",
    "education": "#3B82F6",
    "travel": "#F97316",
    "loans_lending": "#84CC16",
    "social_settlement": "#A855F7",
    "other": "#64748B",
}


class AnalyticsService:
    @staticmethod
    def get_analytics(db: Session, user_id: str, time_range: str = "all") -> AnalyticsSummary:
        now = datetime.now(timezone.utc)
        days = 30
        start_dt = None

        if time_range == "90d":
            days = 90
            start_dt = now - timedelta(days=days)
        elif time_range == "6m":
            days = 180
            start_dt = now - timedelta(days=days)
        elif time_range == "1y":
            days = 365
            start_dt = now - timedelta(days=days)
        elif time_range == "all":
            start_dt = None
        else:  # "30d" or default
            days = 30
            start_dt = now - timedelta(days=days)

        # Inflow & Outflow in period
        inc_q = db.query(func.coalesce(func.sum(Transaction.amount), Decimal("0.00"))).filter(
            Transaction.user_id == user_id,
            Transaction.type.in_(["income", "credit"]),
        )
        if start_dt:
            inc_q = inc_q.filter(Transaction.date >= start_dt)
        total_income = inc_q.scalar() or Decimal("0.00")

        exp_q = db.query(func.coalesce(func.sum(Transaction.amount), Decimal("0.00"))).filter(
            Transaction.user_id == user_id,
            Transaction.type.in_(["expense", "debit"]),
        )
        if start_dt:
            exp_q = exp_q.filter(Transaction.date >= start_dt)
        total_expenses = exp_q.scalar() or Decimal("0.00")

        savings_rate = Decimal("0.00")
        if total_income > Decimal("0.00"):
            savings_rate = Decimal(round(((total_income - total_expenses) / total_income) * 100, 1))

        # Average daily spend calculation
        earliest_tx = (
            db.query(func.min(Transaction.date))
            .filter(Transaction.user_id == user_id)
            .scalar()
        )

        if start_dt:
            calc_days = days
        elif earliest_tx:
            earliest_dt = earliest_tx.replace(tzinfo=timezone.utc) if earliest_tx.tzinfo is None else earliest_tx
            calc_days = max(1, (now - earliest_dt).days)
        else:
            calc_days = 30

        average_daily_spend = Decimal(round(total_expenses / Decimal(calc_days), 2)) if calc_days > 0 else Decimal("0.00")

        # Category breakdown
        cat_q = (
            db.query(
                Transaction.category,
                func.sum(Transaction.amount).label("total_amt"),
                func.count(Transaction.id).label("tx_count"),
            )
            .filter(
                Transaction.user_id == user_id,
                Transaction.type.in_(["expense", "debit"]),
            )
        )
        if start_dt:
            cat_q = cat_q.filter(Transaction.date >= start_dt)

        cat_rows = (
            cat_q.group_by(Transaction.category)
            .order_by(func.sum(Transaction.amount).desc())
            .all()
        )

        category_breakdown: List[CategoryBreakdown] = []
        highest_category = "None"
        highest_amount = Decimal("0.00")

        for row in cat_rows:
            raw_cat = row[0] or "other"
            amt = Decimal(str(row[1] or "0.00"))
            cnt = int(row[2] or 0)
            pct = Decimal(round((amt / total_expenses * 100), 1)) if total_expenses > Decimal("0.00") else Decimal("0.00")

            if not highest_category or highest_category == "None":
                highest_category = raw_cat.replace("_", " ").title()
                highest_amount = amt

            category_breakdown.append(
                CategoryBreakdown(
                    category=raw_cat,
                    label=raw_cat.replace("_", " ").title(),
                    amount=amt,
                    percentage=pct,
                    transaction_count=cnt,
                    color=CATEGORY_COLORS.get(raw_cat.lower(), "#64748B"),
                )
            )

        # Monthly Trends
        months_short = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]
        diff_months = 5
        if earliest_tx:
            earliest_dt = earliest_tx.replace(tzinfo=timezone.utc) if earliest_tx.tzinfo is None else earliest_tx
            diff_months = (now.year - earliest_dt.year) * 12 + (now.month - earliest_dt.month)

        if time_range == "30d" or time_range == "90d" or time_range == "6m":
            months_back = max(5, min(diff_months, 11))
        else:  # "1y" or "all"
            months_back = max(11, min(diff_months, 23))

        monthly_trends: List[MonthlyTrendItem] = []

        for i in range(months_back, -1, -1):
            t_year = now.year
            t_month = now.month - i
            while t_month <= 0:
                t_month += 12
                t_year -= 1

            s_dt = datetime(t_year, t_month, 1, 0, 0, 0, tzinfo=timezone.utc)
            if t_month == 12:
                next_m_dt = datetime(t_year + 1, 1, 1, 0, 0, 0, tzinfo=timezone.utc)
            else:
                next_m_dt = datetime(t_year, t_month + 1, 1, 0, 0, 0, tzinfo=timezone.utc)

            m_inc = (
                db.query(func.coalesce(func.sum(Transaction.amount), Decimal("0.00")))
                .filter(
                    Transaction.user_id == user_id,
                    Transaction.type.in_(["income", "credit"]),
                    Transaction.date >= s_dt,
                    Transaction.date < next_m_dt,
                )
                .scalar()
            ) or Decimal("0.00")

            m_exp = (
                db.query(func.coalesce(func.sum(Transaction.amount), Decimal("0.00")))
                .filter(
                    Transaction.user_id == user_id,
                    Transaction.type.in_(["expense", "debit"]),
                    Transaction.date >= s_dt,
                    Transaction.date < next_m_dt,
                )
                .scalar()
            ) or Decimal("0.00")

            m_lent = (
                db.query(func.coalesce(func.sum(Transaction.amount), Decimal("0.00")))
                .filter(
                    Transaction.user_id == user_id,
                    Transaction.type == "lent",
                    Transaction.date >= s_dt,
                    Transaction.date < next_m_dt,
                )
                .scalar()
            ) or Decimal("0.00")

            m_borrowed = (
                db.query(func.coalesce(func.sum(Transaction.amount), Decimal("0.00")))
                .filter(
                    Transaction.user_id == user_id,
                    Transaction.type == "borrowed",
                    Transaction.date >= s_dt,
                    Transaction.date < next_m_dt,
                )
                .scalar()
            ) or Decimal("0.00")

            period_str = f"{t_year}-{t_month:02d}"
            label_str = months_short[t_month - 1]
            if t_year != now.year:
                label_str = f"{label_str} '{str(t_year)[2:]}"

            monthly_trends.append(
                MonthlyTrendItem(
                    period=period_str,
                    label=label_str,
                    income=m_inc,
                    expenses=m_exp,
                    savings=m_inc - m_exp,
                    lent=m_lent,
                    borrowed=m_borrowed,
                )
            )

        # Lending and Borrowing ratio
        loans = LendBorrowService.get_records(db, user_id)
        total_lent = sum((l.principal_amount for l in loans if l.type == "lend"), Decimal("0.00"))
        total_borrowed = sum((l.principal_amount for l in loans if l.type == "borrow"), Decimal("0.00"))
        ratio = (
            Decimal(round(total_lent / total_borrowed, 1))
            if total_borrowed > Decimal("0.00")
            else (Decimal("1.00") if total_lent > 0 else Decimal("0.00"))
        )

        return AnalyticsSummary(
            period=f"Last {days} Days",
            total_income=total_income,
            total_expenses=total_expenses,
            savings_rate=savings_rate,
            highest_spending_category=highest_category,
            highest_spending_amount=highest_amount,
            average_daily_spend=average_daily_spend,
            category_breakdown=category_breakdown,
            monthly_trends=monthly_trends,
            lend_borrow_ratio=LendBorrowRatio(
                total_lent=total_lent,
                total_borrowed=total_borrowed,
                ratio=ratio,
            ),
        )

