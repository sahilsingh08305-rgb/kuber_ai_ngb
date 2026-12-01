import uuid
from datetime import datetime, date, timedelta, timezone
from decimal import Decimal
from typing import List
from sqlalchemy.orm import Session
from sqlalchemy import select, and_

from app.models.insight import FinancialInsight
from app.models.transaction import Transaction
from app.models.budget import Budget
from app.models.lend_borrow import LendBorrowRecord
from app.schemas.insight import SpendingForecastOut
from app.core.exceptions import NotFoundException


class InsightService:
    @staticmethod
    def get_user_insights(db: Session, user_id: str) -> List[FinancialInsight]:
        # Generate dynamic insights if few or none exist
        existing = db.scalars(
            select(FinancialInsight)
            .where(and_(FinancialInsight.user_id == user_id, FinancialInsight.is_dismissed == False))
            .order_by(FinancialInsight.date_detected.desc())
        ).all()

        if len(existing) < 2:
            InsightService._detect_and_create_insights(db, user_id)
            existing = db.scalars(
                select(FinancialInsight)
                .where(and_(FinancialInsight.user_id == user_id, FinancialInsight.is_dismissed == False))
                .order_by(FinancialInsight.date_detected.desc())
            ).all()

        return existing

    @staticmethod
    def _detect_and_create_insights(db: Session, user_id: str):
        txs = db.scalars(select(Transaction).where(Transaction.user_id == user_id)).all()
        loans = db.scalars(select(LendBorrowRecord).where(LendBorrowRecord.user_id == user_id)).all()

        total_income = sum((t.amount for t in txs if t.type == "income"), Decimal("0"))
        total_expenses = sum((t.amount for t in txs if t.type == "expense"), Decimal("0"))

        # Category spending
        category_spending = {}
        for t in txs:
            if t.type == "expense":
                category_spending[t.category] = category_spending.get(t.category, Decimal("0")) + t.amount

        # Rule 1: High category concentration
        for cat, amt in category_spending.items():
            if total_expenses > Decimal("0") and (amt / total_expenses) > Decimal("0.35"):
                # Avoid duplicate title
                dup = db.scalar(
                    select(FinancialInsight).where(
                        and_(
                            FinancialInsight.user_id == user_id,
                            FinancialInsight.title.like(f"%High {cat}%")
                        )
                    )
                )
                if not dup:
                    potential = amt * Decimal("0.15")
                    db.add(FinancialInsight(
                        id=str(uuid.uuid4()),
                        user_id=user_id,
                        title=f"High {cat} Spending Concentration",
                        description=f"{cat} represents {round(float(amt/total_expenses)*100)}% of your total expenses. A 15% reduction can save ₹{potential:,.2f}.",
                        category=cat,
                        severity="warning",
                        potential_savings=potential,
                        confidence_score=Decimal("0.92"),
                        impact_area="cashflow",
                        action_recommended=f"Set a monthly budget cap on {cat}",
                        is_dismissed=False
                    ))

        # Rule 2: Overdue loans / outstanding receivables
        overdue_lent = [l for l in loans if l.type == "lend" and l.status == "overdue"]
        if overdue_lent:
            overdue_sum = Decimal("0")
            for l in overdue_lent:
                rep_sum = sum((r.amount for r in (l.repayments or [])), Decimal("0"))
                overdue_sum += max(Decimal("0"), l.principal_amount - rep_sum)

            dup = db.scalar(
                select(FinancialInsight).where(
                    and_(
                        FinancialInsight.user_id == user_id,
                        FinancialInsight.title == "Overdue Lend Receivables"
                    )
                )
            )
            if not dup:
                db.add(FinancialInsight(
                    id=str(uuid.uuid4()),
                    user_id=user_id,
                    title="Overdue Lend Receivables",
                    description=f"You have {len(overdue_lent)} overdue loan(s) totaling ₹{overdue_sum:,.2f}. Consider sending friendly reminders.",
                    category="Lend & Borrow",
                    severity="critical",
                    potential_savings=overdue_sum,
                    confidence_score=Decimal("0.98"),
                    impact_area="liquidity",
                    action_recommended="Check Lend & Borrow page to send settlement reminders",
                    is_dismissed=False
                ))

        # Rule 3: General positive cashflow tip
        if total_income > total_expenses and total_income > Decimal("0"):
            savings = total_income - total_expenses
            dup = db.scalar(
                select(FinancialInsight).where(
                    and_(
                        FinancialInsight.user_id == user_id,
                        FinancialInsight.title == "Emergency Reserve Opportunity"
                    )
                )
            )
            if not dup:
                db.add(FinancialInsight(
                    id=str(uuid.uuid4()),
                    user_id=user_id,
                    title="Emergency Reserve Opportunity",
                    description=f"You have a positive cash surplus of ₹{savings:,.2f}. Stashing 30% of this into a liquid fund builds your 6-month safety net.",
                    category="Savings",
                    severity="tip",
                    potential_savings=savings * Decimal("0.30"),
                    confidence_score=Decimal("0.95"),
                    impact_area="savings",
                    action_recommended="Automate recurring savings on income deposit dates",
                    is_dismissed=False
                ))

        db.commit()

    @staticmethod
    def get_forecast(db: Session, user_id: str) -> SpendingForecastOut:
        txs = db.scalars(select(Transaction).where(Transaction.user_id == user_id)).all()
        now = datetime.now(timezone.utc)
        current_day = now.day
        days_in_month = 30  # Standard financial month

        this_month_expenses = Decimal("0")
        last_month_expenses = Decimal("0")
        this_month_income = Decimal("0")

        for t in txs:
            try:
                if isinstance(t.date, datetime):
                    t_date = t.date.date()
                elif isinstance(t.date, date):
                    t_date = t.date
                else:
                    t_date = datetime.strptime(str(t.date)[:10], "%Y-%m-%d").date()

                if t_date.year == now.year and t_date.month == now.month:
                    if t.type == "expense":
                        this_month_expenses += t.amount
                    elif t.type == "income":
                        this_month_income += t.amount
                elif (now.month == 1 and t_date.year == now.year - 1 and t_date.month == 12) or \
                     (t_date.year == now.year and t_date.month == now.month - 1):
                    if t.type == "expense":
                        last_month_expenses += t.amount
            except Exception:
                pass

        # Projected spend = (spent so far / current day) * days_in_month
        if current_day > 0 and this_month_expenses > Decimal("0"):
            projected = (this_month_expenses / Decimal(str(current_day))) * Decimal(str(days_in_month))
        else:
            projected = this_month_expenses

        diff_from_last = projected - last_month_expenses

        # Safe daily spend limit for remaining days
        remaining_days = max(1, days_in_month - current_day)
        remaining_budget = max(Decimal("0"), this_month_income - this_month_expenses)
        safe_daily = remaining_budget / Decimal(str(remaining_days))

        # End of month savings
        projected_savings = this_month_income - projected

        # Runway in days
        daily_burn = (this_month_expenses / Decimal(str(current_day))) if current_day > 0 and this_month_expenses > 0 else Decimal("100")
        net_liquid = sum((t.amount for t in txs if t.type == "income"), Decimal("0")) - sum((t.amount for t in txs if t.type == "expense"), Decimal("0"))
        if daily_burn > Decimal("0") and net_liquid > Decimal("0"):
            runway_days = int(net_liquid / daily_burn)
        else:
            runway_days = 30

        return SpendingForecastOut(
            current_month_projected=projected.quantize(Decimal("0.01")),
            difference_from_last_month=diff_from_last.quantize(Decimal("0.01")),
            safe_daily_spend_limit=safe_daily.quantize(Decimal("0.01")),
            end_of_month_projected_savings=projected_savings.quantize(Decimal("0.01")),
            projected_days_runway=max(0, min(runway_days, 365))
        )

    @staticmethod
    def dismiss_insight(db: Session, insight_id: str, user_id: str) -> bool:
        insight = db.scalar(
            select(FinancialInsight).where(
                and_(FinancialInsight.id == insight_id, FinancialInsight.user_id == user_id)
            )
        )
        if not insight:
            raise NotFoundException(f"Insight {insight_id} not found")
        insight.is_dismissed = True
        db.commit()
        return True

