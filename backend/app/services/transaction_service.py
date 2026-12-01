import uuid
import math
from decimal import Decimal
from datetime import datetime, timezone
from typing import Optional, List, Tuple
from sqlalchemy.orm import Session
from sqlalchemy import or_, desc, asc
from app.models.transaction import Transaction
from app.models.contact import Contact
from app.schemas.transaction import TransactionCreate, TransactionUpdate, TransactionOut, TransactionListResponse
from app.core.exceptions import NotFoundException, ForbiddenException, FinancialValidationException


class TransactionService:
    @staticmethod
    def get_transactions(
        db: Session,
        user_id: str,
        search: Optional[str] = None,
        type: Optional[str] = None,
        category: Optional[str] = None,
        payment_method: Optional[str] = None,
        start_date: Optional[datetime] = None,
        end_date: Optional[datetime] = None,
        min_amount: Optional[Decimal] = None,
        max_amount: Optional[Decimal] = None,
        sort_by: str = "date",
        sort_order: str = "desc",
        page: int = 1,
        limit: int = 50,
    ) -> TransactionListResponse:
        query = db.query(Transaction).filter(Transaction.user_id == user_id)

        if search:
            s = f"%{search.strip()}%"
            query = query.filter(
                or_(
                    Transaction.title.ilike(s),
                    Transaction.notes.ilike(s),
                    Transaction.contact_name.ilike(s),
                )
            )

        if type and type != "all":
            query = query.filter(Transaction.type == type)

        if category and category != "all":
            query = query.filter(Transaction.category == category)

        if payment_method and payment_method != "all":
            query = query.filter(Transaction.payment_method == payment_method)

        if start_date:
            query = query.filter(Transaction.date >= start_date)

        if end_date:
            query = query.filter(Transaction.date <= end_date)

        if min_amount is not None:
            query = query.filter(Transaction.amount >= min_amount)

        if max_amount is not None:
            query = query.filter(Transaction.amount <= max_amount)

        total = query.count()

        # Stable Sorting
        order_col = Transaction.date
        if sort_by == "amount":
            order_col = Transaction.amount
        elif sort_by == "title":
            order_col = Transaction.title

        if sort_order == "asc":
            query = query.order_by(asc(order_col), asc(Transaction.id))
        else:
            query = query.order_by(desc(order_col), desc(Transaction.id))

        # Pagination
        offset = (page - 1) * limit
        items = query.offset(offset).limit(limit).all()

        total_pages = math.ceil(total / limit) if total > 0 else 1

        return TransactionListResponse(
            transactions=[TransactionOut.model_validate(t) for t in items],
            total=total,
            page=page,
            limit=limit,
            total_pages=total_pages,
        )

    @staticmethod
    def get_transaction(db: Session, user_id: str, transaction_id: str) -> TransactionOut:
        tx = db.query(Transaction).filter(
            Transaction.id == transaction_id,
            Transaction.user_id == user_id,
        ).first()
        if not tx:
            raise NotFoundException("Transaction not found")
        return TransactionOut.model_validate(tx)

    @staticmethod
    def create_transaction(db: Session, user_id: str, payload: TransactionCreate) -> TransactionOut:
        if payload.amount <= 0:
            raise FinancialValidationException("Transaction amount must be greater than zero")

        contact_name = None
        if payload.contact_id:
            contact = db.query(Contact).filter(
                Contact.id == payload.contact_id,
                Contact.user_id == user_id,
            ).first()
            if contact:
                contact_name = contact.name

        tx = Transaction(
            id=str(uuid.uuid4()),
            user_id=user_id,
            title=payload.title.strip(),
            amount=payload.amount,
            type=payload.type,
            category=payload.category,
            payment_method=payload.payment_method or "upi",
            date=payload.date,
            notes=payload.notes,
            tags=payload.tags,
            contact_id=payload.contact_id,
            contact_name=contact_name,
            is_verified=True,
        )
        db.add(tx)
        db.commit()
        db.refresh(tx)
        return TransactionOut.model_validate(tx)

    @staticmethod
    def update_transaction(
        db: Session, user_id: str, transaction_id: str, payload: TransactionUpdate
    ) -> TransactionOut:
        tx = db.query(Transaction).filter(
            Transaction.id == transaction_id,
            Transaction.user_id == user_id,
        ).first()
        if not tx:
            raise NotFoundException("Transaction not found")

        update_data = payload.model_dump(exclude_unset=True)
        if "amount" in update_data and update_data["amount"] is not None:
            if update_data["amount"] <= 0:
                raise FinancialValidationException("Transaction amount must be greater than zero")
            tx.amount = update_data["amount"]

        if "title" in update_data and update_data["title"]:
            tx.title = update_data["title"].strip()
        if "type" in update_data and update_data["type"]:
            tx.type = update_data["type"]
        if "category" in update_data and update_data["category"]:
            tx.category = update_data["category"]
        if "payment_method" in update_data and update_data["payment_method"]:
            tx.payment_method = update_data["payment_method"]
        if "date" in update_data and update_data["date"]:
            tx.date = update_data["date"]
        if "notes" in update_data:
            tx.notes = update_data["notes"]
        if "tags" in update_data:
            tx.tags = update_data["tags"]

        try:
            tx.updated_at = datetime.now(timezone.utc)
            db.commit()
            db.refresh(tx)
            return TransactionOut.model_validate(tx)
        except Exception:
            db.rollback()
            raise

    @staticmethod
    def delete_transaction(db: Session, user_id: str, transaction_id: str) -> dict:
        tx = db.query(Transaction).filter(
            Transaction.id == transaction_id,
            Transaction.user_id == user_id,
        ).first()
        if not tx:
            raise NotFoundException("Transaction not found")

        db.delete(tx)
        db.commit()
        return {"success": True, "id": transaction_id}

