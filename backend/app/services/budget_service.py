import uuid
from decimal import Decimal
from datetime import datetime, timezone, timedelta
from typing import List
from sqlalchemy.orm import Session
from sqlalchemy import func
from app.models.budget import Budget
from app.models.transaction import Transaction
from app.schemas.budget import BudgetCreate, BudgetUpdate, BudgetOut
from app.core.exceptions import NotFoundException, FinancialValidationException


class BudgetService:
    @staticmethod
    def _compute_budget_metrics(db: Session, budget: Budget) -> BudgetOut:
        # Sum of user's expense transactions in this category within the budget interval
        start = budget.start_date
        end = budget.end_date

        spent = (
            db.query(func.coalesce(func.sum(Transaction.amount), Decimal("0.00")))
            .filter(
                Transaction.user_id == budget.user_id,
                Transaction.type == "expense",
                Transaction.category == budget.category,
                Transaction.date >= start,
                Transaction.date <= end,
            )
            .scalar()
        ) or Decimal("0.00")

        remaining = max(Decimal("0.00"), budget.limit_amount - spent)
        is_exceeded = spent > budget.limit_amount

        return BudgetOut(
            id=budget.id,
            user_id=budget.user_id,
            category=budget.category,
            name=budget.name,
            limit_amount=budget.limit_amount,
            spent_amount=spent,
            remaining_amount=remaining,
            period=budget.period,
            alert_threshold=budget.alert_threshold,
            is_exceeded=is_exceeded,
            start_date=budget.start_date,
            end_date=budget.end_date,
            created_at=budget.created_at,
        )

    @staticmethod
    def get_budgets(db: Session, user_id: str) -> List[BudgetOut]:
        budgets = db.query(Budget).filter(Budget.user_id == user_id).order_by(Budget.created_at.desc()).all()
        return [BudgetService._compute_budget_metrics(db, b) for b in budgets]

    @staticmethod
    def create_budget(db: Session, user_id: str, payload: BudgetCreate) -> BudgetOut:
        if payload.limit_amount <= 0:
            raise FinancialValidationException("Budget limit must be greater than zero")

        now = datetime.now(timezone.utc)
        # By default, compute current month boundaries
        start_date = datetime(now.year, now.month, 1, 0, 0, 0, tzinfo=timezone.utc)
        # End of month
        if now.month == 12:
            end_date = datetime(now.year + 1, 1, 1, 23, 59, 59, tzinfo=timezone.utc) - timedelta(days=1)
        else:
            end_date = datetime(now.year, now.month + 1, 1, 23, 59, 59, tzinfo=timezone.utc) - timedelta(days=1)

        budget = Budget(
            id=str(uuid.uuid4()),
            user_id=user_id,
            category=payload.category,
            name=payload.name.strip(),
            limit_amount=payload.limit_amount,
            period=payload.period or "monthly",
            alert_threshold=payload.alert_threshold or 80,
            start_date=start_date,
            end_date=end_date,
        )
        db.add(budget)
        db.commit()
        db.refresh(budget)

        return BudgetService._compute_budget_metrics(db, budget)

    @staticmethod
    def update_budget(db: Session, user_id: str, budget_id: str, payload: BudgetUpdate) -> BudgetOut:
        budget = db.query(Budget).filter(Budget.id == budget_id, Budget.user_id == user_id).first()
        if not budget:
            raise NotFoundException("Budget not found")

        update_data = payload.model_dump(exclude_unset=True)
        if "limit_amount" in update_data and update_data["limit_amount"] is not None:
            if update_data["limit_amount"] <= 0:
                raise FinancialValidationException("Budget limit must be greater than zero")
            budget.limit_amount = update_data["limit_amount"]
        if "name" in update_data and update_data["name"]:
            budget.name = update_data["name"].strip()
        if "category" in update_data and update_data["category"]:
            budget.category = update_data["category"]
        if "period" in update_data and update_data["period"]:
            budget.period = update_data["period"]
        if "alert_threshold" in update_data and update_data["alert_threshold"] is not None:
            budget.alert_threshold = update_data["alert_threshold"]

        budget.updated_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(budget)

        return BudgetService._compute_budget_metrics(db, budget)

    @staticmethod
    def delete_budget(db: Session, user_id: str, budget_id: str) -> dict:
        budget = db.query(Budget).filter(Budget.id == budget_id, Budget.user_id == user_id).first()
        if not budget:
            raise NotFoundException("Budget not found")

        db.delete(budget)
        db.commit()
        return {"success": True}

