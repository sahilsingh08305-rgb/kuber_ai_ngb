import io
import csv
import json
import uuid
from decimal import Decimal
from datetime import datetime, timezone
from typing import List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import select, and_, delete

from app.models.user import User, UserPreferences, UserSession
from app.models.transaction import Transaction
from app.models.contact import Contact
from app.models.ledger import LedgerEntry
from app.models.lend_borrow import LendBorrowRecord
from app.models.budget import Budget
from app.schemas.settings import (
    UserPreferencesOut,
    UserPreferencesUpdate,
    ProfileUpdate,
    EmailNotificationSettings,
    PushNotificationSettings,
    PrivacySettings,
    UserSessionOut
)
from app.core.security import verify_password, hash_password
from app.core.exceptions import NotFoundException, FinancialValidationException


class SettingsService:
    @staticmethod
    def _model_to_schema(pref: UserPreferences) -> UserPreferencesOut:
        return UserPreferencesOut(
            currency=pref.currency,
            date_format=pref.date_format,
            language=pref.language,
            theme=pref.theme,
            email_notifications=EmailNotificationSettings(
                due_dates=pref.email_due_dates,
                budget_alerts=pref.email_budget_alerts,
                monthly_summary=pref.email_monthly_summary,
                product_updates=pref.email_product_updates,
            ),
            push_notifications=PushNotificationSettings(
                due_dates=pref.push_due_dates,
                budget_alerts=pref.push_budget_alerts,
                ledger_entries=pref.push_ledger_entries,
            ),
            privacy=PrivacySettings(
                share_anonymous_insights=pref.privacy_share_anonymous_insights,
                enable_ai_statement_parsing=pref.privacy_enable_ai_statement_parsing,
            )
        )

    @staticmethod
    def get_user_preferences(db: Session, user_id: str) -> UserPreferencesOut:
        pref = db.scalar(select(UserPreferences).where(UserPreferences.user_id == user_id))
        if not pref:
            pref = UserPreferences(
                id=str(uuid.uuid4()),
                user_id=user_id,
                currency="INR",
                date_format="DD/MM/YYYY",
                language="English (US)",
                theme="light"
            )
            db.add(pref)
            db.commit()
            db.refresh(pref)
        return SettingsService._model_to_schema(pref)

    @staticmethod
    def update_user_preferences(
        db: Session,
        user_id: str,
        payload: dict
    ) -> UserPreferencesOut:
        pref = db.scalar(select(UserPreferences).where(UserPreferences.user_id == user_id))
        if not pref:
            pref = UserPreferences(
                id=str(uuid.uuid4()),
                user_id=user_id,
                currency="INR",
                date_format="DD/MM/YYYY",
                language="English (US)",
                theme="light"
            )
            db.add(pref)

        if "currency" in payload and payload["currency"] is not None:
            pref.currency = payload["currency"]
        if "date_format" in payload and payload["date_format"] is not None:
            pref.date_format = payload["date_format"]
        if "language" in payload and payload["language"] is not None:
            pref.language = payload["language"]
        if "theme" in payload and payload["theme"] is not None:
            pref.theme = payload["theme"]

        if "email_notifications" in payload and payload["email_notifications"]:
            en = payload["email_notifications"]
            if hasattr(en, "due_dates"):
                pref.email_due_dates = en.due_dates
                pref.email_budget_alerts = en.budget_alerts
                pref.email_monthly_summary = en.monthly_summary
                pref.email_product_updates = en.product_updates
            elif isinstance(en, dict):
                pref.email_due_dates = en.get("due_dates", pref.email_due_dates)
                pref.email_budget_alerts = en.get("budget_alerts", pref.email_budget_alerts)
                pref.email_monthly_summary = en.get("monthly_summary", pref.email_monthly_summary)
                pref.email_product_updates = en.get("product_updates", pref.email_product_updates)

        if "push_notifications" in payload and payload["push_notifications"]:
            pn = payload["push_notifications"]
            if hasattr(pn, "due_dates"):
                pref.push_due_dates = pn.due_dates
                pref.push_budget_alerts = pn.budget_alerts
                pref.push_ledger_entries = pn.ledger_entries
            elif isinstance(pn, dict):
                pref.push_due_dates = pn.get("due_dates", pref.push_due_dates)
                pref.push_budget_alerts = pn.get("budget_alerts", pref.push_budget_alerts)
                pref.push_ledger_entries = pn.get("ledger_entries", pref.push_ledger_entries)

        if "privacy" in payload and payload["privacy"]:
            pr = payload["privacy"]
            if hasattr(pr, "share_anonymous_insights"):
                pref.privacy_share_anonymous_insights = pr.share_anonymous_insights
                pref.privacy_enable_ai_statement_parsing = pr.enable_ai_statement_parsing
            elif isinstance(pr, dict):
                pref.privacy_share_anonymous_insights = pr.get("share_anonymous_insights", pref.privacy_share_anonymous_insights)
                pref.privacy_enable_ai_statement_parsing = pr.get("enable_ai_statement_parsing", pref.privacy_enable_ai_statement_parsing)

        db.commit()
        db.refresh(pref)
        return SettingsService._model_to_schema(pref)

    @staticmethod
    def update_profile(db: Session, user_id: str, payload: ProfileUpdate) -> User:
        user = db.scalar(select(User).where(User.id == user_id))
        if not user:
            raise NotFoundException("User not found")

        if payload.full_name is not None:
            user.full_name = payload.full_name
        if payload.phone_number is not None:
            user.phone_number = payload.phone_number
        if payload.avatar_url is not None:
            user.avatar_url = payload.avatar_url

        db.commit()
        db.refresh(user)
        return user

    @staticmethod
    def change_password(db: Session, user_id: str, current_password: str, new_password: str) -> bool:
        user = db.scalar(select(User).where(User.id == user_id))
        if not user:
            raise NotFoundException("User not found")

        if not verify_password(current_password, user.hashed_password):
            raise FinancialValidationException("Current password does not match.")

        if len(new_password) < 8:
            raise FinancialValidationException("New password must be at least 8 characters long.")

        user.hashed_password = hash_password(new_password)
        db.commit()
        return True

    @staticmethod
    def get_active_sessions(db: Session, user_id: str) -> List[UserSession]:
        sessions = db.scalars(
            select(UserSession).where(UserSession.user_id == user_id).order_by(UserSession.last_active.desc())
        ).all()
        if not sessions:
            # Seed default current session
            current_sess = UserSession(
                id=str(uuid.uuid4()),
                user_id=user_id,
                device_name="Windows 11 PC",
                browser="Chrome 122",
                ip_address="127.0.0.1",
                is_current=True
            )
            db.add(current_sess)
            db.commit()
            db.refresh(current_sess)
            return [current_sess]
        return sessions

    @staticmethod
    def revoke_session(db: Session, session_id: str, user_id: str) -> bool:
        session = db.scalar(
            select(UserSession).where(
                and_(UserSession.id == session_id, UserSession.user_id == user_id)
            )
        )
        if not session:
            raise NotFoundException(f"Session {session_id} not found")
        db.delete(session)
        db.commit()
        return True

    @staticmethod
    def export_data(db: Session, user_id: str, format_type: str) -> tuple[bytes, str, str]:
        user = db.scalar(select(User).where(User.id == user_id))
        txs = db.scalars(select(Transaction).where(Transaction.user_id == user_id)).all()
        contacts = db.scalars(select(Contact).where(Contact.user_id == user_id)).all()
        loans = db.scalars(select(LendBorrowRecord).where(LendBorrowRecord.user_id == user_id)).all()
        budgets = db.scalars(select(Budget).where(Budget.user_id == user_id)).all()

        if format_type.lower() == "csv":
            output = io.StringIO()
            writer = csv.writer(output)
            writer.writerow(["ID", "Date", "Title", "Amount", "Type", "Category", "Payment Method", "Notes"])
            for t in txs:
                tx_date_str = t.date.isoformat() if hasattr(t.date, "isoformat") else str(t.date)
                writer.writerow([t.id, tx_date_str, t.title, str(t.amount), t.type, t.category, t.payment_method, t.notes or ""])
            csv_bytes = output.getvalue().encode("utf-8")
            return csv_bytes, "text/csv", "kuber_financial_records.csv"

        else:
            loans_data = []
            for l in loans:
                repayments_sum = sum((r.amount for r in (l.repayments or [])), Decimal("0.00"))
                rem = max(Decimal("0.00"), l.principal_amount - repayments_sum)
                due_str = l.due_date.isoformat() if hasattr(l.due_date, "isoformat") else str(l.due_date)
                loans_data.append({
                    "id": l.id,
                    "contact_name": l.contact_name,
                    "type": l.type,
                    "principal_amount": float(l.principal_amount),
                    "remaining_amount": float(rem),
                    "status": l.status,
                    "due_date": due_str,
                })

            data = {
                "user": {
                    "id": user.id if user else user_id,
                    "email": user.email if user else "",
                    "full_name": user.full_name if user else "",
                    "currency": user.currency if user else "INR",
                    "exported_at": datetime.now(timezone.utc).isoformat()
                },
                "transactions": [
                    {
                        "id": t.id,
                        "date": t.date.isoformat() if hasattr(t.date, "isoformat") else str(t.date),
                        "title": t.title,
                        "amount": float(t.amount),
                        "type": t.type,
                        "category": t.category,
                        "payment_method": t.payment_method,
                        "notes": t.notes
                    }
                    for t in txs
                ],
                "contacts": [
                    {
                        "id": c.id,
                        "name": c.name,
                        "phone": c.phone,
                        "email": c.email,
                        "relationship": c.relationship_type
                    }
                    for c in contacts
                ],
                "loans": loans_data,
                "budgets": [
                    {
                        "id": b.id,
                        "name": b.name,
                        "category": b.category,
                        "limit_amount": float(b.limit_amount)
                    }
                    for b in budgets
                ]
            }
            json_bytes = json.dumps(data, indent=2).encode("utf-8")
            return json_bytes, "application/json", "kuber_financial_backup.json"

