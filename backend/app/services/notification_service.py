import uuid
from datetime import datetime, date, timedelta, timezone
from decimal import Decimal
from typing import List
from sqlalchemy.orm import Session
from sqlalchemy import select, and_, update

from app.models.notification import Notification
from app.models.lend_borrow import LendBorrowRecord
from app.models.budget import Budget
from app.models.transaction import Transaction
from app.core.exceptions import NotFoundException


class NotificationService:
    @staticmethod
    def get_user_notifications(db: Session, user_id: str) -> List[Notification]:
        # Sync system notifications
        NotificationService._generate_system_alerts(db, user_id)

        return db.scalars(
            select(Notification)
            .where(Notification.user_id == user_id)
            .order_by(Notification.created_at.desc())
        ).all()

    @staticmethod
    def _generate_system_alerts(db: Session, user_id: str):
        today = datetime.now(timezone.utc).date()
        loans = db.scalars(select(LendBorrowRecord).where(LendBorrowRecord.user_id == user_id)).all()

        for l in loans:
            if l.status in ("active", "overdue"):
                try:
                    if isinstance(l.due_date, datetime):
                        due = l.due_date.date()
                    elif isinstance(l.due_date, date):
                        due = l.due_date
                    else:
                        due = datetime.strptime(str(l.due_date)[:10], "%Y-%m-%d").date()

                    if due <= today:
                        # compute remaining amount from repayments
                        repayments_sum = sum((r.amount for r in (l.repayments or [])), Decimal("0.00"))
                        rem = max(Decimal("0.00"), l.principal_amount - repayments_sum)
                        if rem > 0:
                            title = f"Due Date Alert: {l.contact_name}"
                            exists = db.scalar(
                                select(Notification).where(
                                    and_(Notification.user_id == user_id, Notification.title == title)
                                )
                            )
                            if not exists:
                                due_fmt = due.strftime("%d %b %Y")
                                db.add(Notification(
                                    id=str(uuid.uuid4()),
                                    user_id=user_id,
                                    title=title,
                                    message=f"Loan balance of ₹{rem:,.2f} with {l.contact_name} is due ({due_fmt}).",
                                    type="due_date",
                                    read=False,
                                    action_url="/app/lend-borrow"
                                ))
                except Exception:
                    pass

        db.commit()

    @staticmethod
    def mark_as_read(db: Session, notification_id: str, user_id: str) -> bool:
        notif = db.scalar(
            select(Notification).where(
                and_(Notification.id == notification_id, Notification.user_id == user_id)
            )
        )
        if not notif:
            raise NotFoundException(f"Notification {notification_id} not found")
        notif.read = True
        db.commit()
        return True

    @staticmethod
    def mark_all_as_read(db: Session, user_id: str) -> bool:
        db.execute(
            update(Notification)
            .where(Notification.user_id == user_id)
            .values(read=True)
        )
        db.commit()
        return True

    @staticmethod
    def delete_notification(db: Session, notification_id: str, user_id: str) -> bool:
        notif = db.scalar(
            select(Notification).where(
                and_(Notification.id == notification_id, Notification.user_id == user_id)
            )
        )
        if not notif:
            raise NotFoundException(f"Notification {notification_id} not found")
        db.delete(notif)
        db.commit()
        return True

