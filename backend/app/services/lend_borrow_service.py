import re
import uuid
import urllib.parse
from decimal import Decimal
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Tuple
from sqlalchemy import func
from sqlalchemy.orm import Session
from app.models.lend_borrow import LendBorrowRecord, RepaymentRecord, LendBorrowReminderHistory
from app.models.contact import Contact
from app.schemas.lend_borrow import (
    LendBorrowCreate,
    LendBorrowOut,
    RepaymentCreate,
    RepaymentOut,
    PaymentReminderOut,
    PaymentReminderPreviewOut,
    PaymentReminderConfirmCreate
)
from app.core.exceptions import NotFoundException, FinancialValidationException
from app.core.logging import logger


class LendBorrowService:
    @staticmethod
    def _compute_loan_status_and_balances(loan: LendBorrowRecord) -> Tuple[Decimal, Decimal, str]:
        repayments = loan.repayments or []
        amount_paid = sum((r.amount for r in repayments), Decimal("0.00"))
        remaining = loan.principal_amount - amount_paid

        now = datetime.now(timezone.utc)
        due = loan.due_date
        if due.tzinfo is None:
            due = due.replace(tzinfo=timezone.utc)

        if remaining <= 0:
            status = "paid"
            remaining = Decimal("0.00")
        elif amount_paid > 0:
            status = "overdue" if now > due else "partially_paid"
        else:
            status = "overdue" if now > due else "active"

        return amount_paid, remaining, status

    @staticmethod
    def get_records(db: Session, user_id: str, type_filter: Optional[str] = None) -> List[LendBorrowOut]:
        query = db.query(LendBorrowRecord).filter(LendBorrowRecord.user_id == user_id)
        if type_filter and type_filter in ("lend", "borrow"):
            query = query.filter(LendBorrowRecord.type == type_filter)

        loans = query.order_by(LendBorrowRecord.created_at.desc()).all()

        contacts = db.query(Contact).filter(Contact.user_id == user_id).all()
        contact_phone_by_id = {c.id: c.phone for c in contacts}
        contact_phone_by_name = {c.name.strip().lower(): c.phone for c in contacts if c.name}

        result = []
        for loan in loans:
            amt_paid, remaining, computed_status = LendBorrowService._compute_loan_status_and_balances(loan)
            repayments_out = [RepaymentOut.model_validate(r) for r in loan.repayments]
            reminders_out = [PaymentReminderOut.model_validate(r) for r in (loan.reminders or [])]

            contact_phone = contact_phone_by_id.get(loan.contact_id)
            if not contact_phone and loan.contact_name:
                contact_phone = contact_phone_by_name.get(loan.contact_name.strip().lower())

            result.append(
                LendBorrowOut(
                    id=loan.id,
                    user_id=loan.user_id,
                    contact_id=loan.contact_id,
                    contact_name=loan.contact_name,
                    contact_avatar=loan.contact_avatar,
                    contact_phone=contact_phone,
                    type=loan.type,
                    principal_amount=loan.principal_amount,
                    amount_paid=amt_paid,
                    remaining_amount=remaining,
                    status=computed_status,
                    start_date=loan.start_date,
                    due_date=loan.due_date,
                    interest_rate=loan.interest_rate,
                    notes=loan.notes,
                    repayments=repayments_out,
                    reminders=reminders_out,
                    created_at=loan.created_at,
                    updated_at=loan.updated_at,
                )
            )
        return result

    @staticmethod
    def get_record(db: Session, user_id: str, record_id: str) -> LendBorrowOut:
        loan = db.query(LendBorrowRecord).filter(
            LendBorrowRecord.id == record_id,
            LendBorrowRecord.user_id == user_id,
        ).first()
        if not loan:
            raise NotFoundException("Lend/Borrow contract not found")

        amt_paid, remaining, computed_status = LendBorrowService._compute_loan_status_and_balances(loan)
        repayments_out = [RepaymentOut.model_validate(r) for r in loan.repayments]
        reminders_out = [PaymentReminderOut.model_validate(r) for r in (loan.reminders or [])]

        contact_phone = None
        if loan.contact_id:
            c = db.query(Contact).filter(Contact.id == loan.contact_id, Contact.user_id == user_id).first()
            if c:
                contact_phone = c.phone
        if not contact_phone and loan.contact_name:
            c = db.query(Contact).filter(func.lower(Contact.name) == func.lower(loan.contact_name.strip()), Contact.user_id == user_id).first()
            if c:
                contact_phone = c.phone

        return LendBorrowOut(
            id=loan.id,
            user_id=loan.user_id,
            contact_id=loan.contact_id,
            contact_name=loan.contact_name,
            contact_avatar=loan.contact_avatar,
            contact_phone=contact_phone,
            type=loan.type,
            principal_amount=loan.principal_amount,
            amount_paid=amt_paid,
            remaining_amount=remaining,
            status=computed_status,
            start_date=loan.start_date,
            due_date=loan.due_date,
            interest_rate=loan.interest_rate,
            notes=loan.notes,
            repayments=repayments_out,
            reminders=reminders_out,
            created_at=loan.created_at,
            updated_at=loan.updated_at,
        )

    @staticmethod
    def create_record(db: Session, user_id: str, payload: LendBorrowCreate) -> LendBorrowOut:
        if payload.principal_amount <= 0:
            raise FinancialValidationException("Principal amount must be greater than zero")

        contact_avatar = None
        contact_id = payload.contact_id
        contact_phone = None

        if contact_id:
            c = db.query(Contact).filter(Contact.id == contact_id, Contact.user_id == user_id).first()
            if c:
                contact_avatar = c.avatar
                contact_phone = c.phone
        else:
            c = db.query(Contact).filter(func.lower(Contact.name) == func.lower(payload.contact_name.strip()), Contact.user_id == user_id).first()
            if c:
                contact_id = c.id
                contact_avatar = c.avatar
                contact_phone = c.phone

        loan = LendBorrowRecord(
            id=str(uuid.uuid4()),
            user_id=user_id,
            contact_id=contact_id,
            contact_name=payload.contact_name.strip(),
            contact_avatar=contact_avatar,
            type=payload.type,
            principal_amount=payload.principal_amount,
            start_date=payload.start_date,
            due_date=payload.due_date,
            interest_rate=payload.interest_rate or Decimal("0.00"),
            status="active",
            notes=payload.notes,
        )
        db.add(loan)
        db.commit()
        db.refresh(loan)

        return LendBorrowOut(
            id=loan.id,
            user_id=loan.user_id,
            contact_id=loan.contact_id,
            contact_name=loan.contact_name,
            contact_avatar=loan.contact_avatar,
            contact_phone=contact_phone,
            type=loan.type,
            principal_amount=loan.principal_amount,
            amount_paid=Decimal("0.00"),
            remaining_amount=loan.principal_amount,
            status="active",
            start_date=loan.start_date,
            due_date=loan.due_date,
            interest_rate=loan.interest_rate,
            notes=loan.notes,
            repayments=[],
            reminders=[],
            created_at=loan.created_at,
            updated_at=loan.updated_at,
        )

    @staticmethod
    def record_repayment(db: Session, user_id: str, payload: RepaymentCreate) -> RepaymentOut:
        if payload.amount <= 0:
            raise FinancialValidationException("Repayment amount must be greater than zero")

        loan = db.query(LendBorrowRecord).filter(
            LendBorrowRecord.id == payload.loan_id,
            LendBorrowRecord.user_id == user_id,
        ).first()
        if not loan:
            raise NotFoundException("Lend/Borrow contract not found")

        amt_paid, remaining, _ = LendBorrowService._compute_loan_status_and_balances(loan)
        if remaining <= 0:
            raise FinancialValidationException("Loan has already been fully paid")

        if payload.amount > remaining:
            raise FinancialValidationException(
                f"Repayment amount ({payload.amount}) cannot exceed outstanding remaining balance ({remaining})"
            )

        rep = RepaymentRecord(
            id=str(uuid.uuid4()),
            loan_id=loan.id,
            user_id=user_id,
            amount=payload.amount,
            date=payload.date,
            payment_method=payload.payment_method or "upi",
            notes=payload.notes,
        )
        db.add(rep)

        # Update loan status
        new_paid = amt_paid + payload.amount
        if new_paid >= loan.principal_amount:
            loan.status = "paid"
        else:
            loan.status = "partially_paid"
        loan.updated_at = datetime.now(timezone.utc)

        db.commit()
        db.refresh(rep)
        return RepaymentOut.model_validate(rep)

    @staticmethod
    def delete_record(db: Session, user_id: str, record_id: str) -> dict:
        loan = db.query(LendBorrowRecord).filter(
            LendBorrowRecord.id == record_id,
            LendBorrowRecord.user_id == user_id,
        ).first()
        if not loan:
            raise NotFoundException("Lend/Borrow contract not found")

        db.delete(loan)
        db.commit()
        return {"success": True}

    @staticmethod
    def normalize_phone_number(raw_phone: Optional[str]) -> Tuple[Optional[str], Optional[str]]:
        """
        Normalizes a phone number for WhatsApp click-to-chat.
        - Strips whitespace, hyphens, parentheses, dots.
        - Standard Indian 10-digit number (starts with 6-9) gets prefixed with 91.
        - 11-digit number starting with 0 followed by 6-9 gets leading 0 stripped and 91 prefixed.
        - 12-digit number starting with 91 followed by 6-9 is preserved without duplicating country code.
        - International numbers conforming to E.164 (7-15 digits) preserved without '+'.
        - Returns (normalized_digits, error_message). If invalid, (None, error_message).
        """
        if not raw_phone or not raw_phone.strip():
            return None, "No phone number saved for this contact"

        cleaned = raw_phone.strip()
        has_plus = cleaned.startswith("+")
        digits = re.sub(r"\D", "", cleaned)

        if not digits:
            return None, "Phone number contains no digits"

        if len(set(digits)) == 1 and digits[0] in ("0", "1"):
            return None, "Phone number appears to be invalid"

        if has_plus:
            if digits.startswith("91") and len(digits) == 12:
                return digits, None
            elif 7 <= len(digits) <= 15:
                return digits, None
            else:
                return None, f"Invalid international phone number length ({len(digits)} digits)"

        # No leading plus
        if len(digits) == 10:
            return f"91{digits}", None

        if len(digits) == 11 and digits.startswith("0"):
            return f"91{digits[1:]}", None

        if len(digits) == 12 and digits.startswith("91"):
            return digits, None

        if 7 <= len(digits) <= 15:
            return digits, None

        return None, f"Phone number must be a valid 10-digit mobile or international number (got {len(digits)} digits)"

    @staticmethod
    def mask_phone_number(phone: Optional[str]) -> str:
        """Masks phone number for safe logging without exposing PII (e.g. +91 ******3210)."""
        if not phone:
            return "[none]"
        clean = re.sub(r"\D", "", phone)
        if len(clean) >= 4:
            return f"{'*' * (len(clean) - 4)}{clean[-4:]}"
        return "****"

    @staticmethod
    def generate_whatsapp_reminder_message(
        borrower_name: str,
        outstanding_amount: Decimal,
        due_date: Optional[datetime] = None,
        notes: Optional[str] = None
    ) -> str:
        """
        Generates a personalized, professional repayment reminder for WhatsApp.
        """
        if outstanding_amount == outstanding_amount.to_integral_value():
            amt_str = f"₹{int(outstanding_amount):,}"
        else:
            amt_str = f"₹{outstanding_amount:,.2f}"

        borrower_display = borrower_name.strip()

        if due_date:
            if due_date.tzinfo is None:
                due_date = due_date.replace(tzinfo=timezone.utc)
            now = datetime.now(timezone.utc)
            due_fmt = f"{due_date.day} {due_date.strftime('%B %Y')}"
            if now.date() > due_date.date():
                due_sentence = f"The repayment date was {due_fmt}."
            elif now.date() == due_date.date():
                due_sentence = f"The repayment is due today ({due_fmt})."
            else:
                due_sentence = f"The repayment date is {due_fmt}."

            return (
                f"Hi {borrower_display}! Just a friendly reminder about the {amt_str} "
                f"remaining from the amount you borrowed. {due_sentence} "
                f"Please let me know when you can make the repayment. Thanks!"
            )
        else:
            return (
                f"Hi {borrower_display}! Just a friendly reminder about the {amt_str} "
                f"remaining from the amount you borrowed. "
                f"Please let me know when you can make the repayment. Thanks!"
            )

    @staticmethod
    def get_reminder_preview(db: Session, user_id: str, loan_id: str) -> PaymentReminderPreviewOut:
        loan = db.query(LendBorrowRecord).filter(
            LendBorrowRecord.id == loan_id,
            LendBorrowRecord.user_id == user_id,
        ).first()
        if not loan:
            raise NotFoundException("Lend/Borrow contract not found")

        amt_paid, remaining, computed_status = LendBorrowService._compute_loan_status_and_balances(loan)
        is_fully_repaid = remaining <= Decimal("0.00") or computed_status == "paid"

        if loan.type != "lend":
            can_send_reminder = False
            error_reason = "WhatsApp reminders can only be sent for money you lent to borrowers."
        elif is_fully_repaid:
            can_send_reminder = False
            error_reason = "This loan has been fully repaid. No reminder is required."
        else:
            can_send_reminder = True
            error_reason = None

        contact_phone = None
        contact_id = loan.contact_id
        if contact_id:
            c = db.query(Contact).filter(Contact.id == contact_id, Contact.user_id == user_id).first()
            if c:
                contact_phone = c.phone
        if not contact_phone and loan.contact_name:
            c = db.query(Contact).filter(func.lower(Contact.name) == func.lower(loan.contact_name.strip()), Contact.user_id == user_id).first()
            if c:
                contact_id = c.id
                contact_phone = c.phone

        normalized_phone, phone_err = LendBorrowService.normalize_phone_number(contact_phone)
        has_valid_phone = normalized_phone is not None

        default_message = LendBorrowService.generate_whatsapp_reminder_message(
            borrower_name=loan.contact_name,
            outstanding_amount=remaining,
            due_date=loan.due_date,
            notes=loan.notes,
        )

        whatsapp_url = None
        if has_valid_phone and can_send_reminder:
            encoded_text = urllib.parse.quote(default_message)
            whatsapp_url = f"https://wa.me/{normalized_phone}?text={encoded_text}"

        return PaymentReminderPreviewOut(
            loan_id=loan.id,
            contact_id=contact_id,
            contact_name=loan.contact_name,
            contact_phone=normalized_phone,
            raw_phone=contact_phone,
            has_valid_phone=has_valid_phone,
            phone_validation_error=phone_err if not has_valid_phone else error_reason,
            outstanding_amount=remaining,
            due_date=loan.due_date,
            default_message=default_message,
            whatsapp_url=whatsapp_url,
            is_fully_repaid=is_fully_repaid,
            can_send_reminder=can_send_reminder and has_valid_phone,
        )

    @staticmethod
    def confirm_reminder(db: Session, user_id: str, loan_id: str, payload: PaymentReminderConfirmCreate) -> PaymentReminderOut:
        loan = db.query(LendBorrowRecord).filter(
            LendBorrowRecord.id == loan_id,
            LendBorrowRecord.user_id == user_id,
        ).first()
        if not loan:
            raise NotFoundException("Lend/Borrow contract not found")

        if loan.type != "lend":
            raise FinancialValidationException("Reminders are only applicable to money lent to borrowers")

        amt_paid, remaining, computed_status = LendBorrowService._compute_loan_status_and_balances(loan)
        if remaining <= Decimal("0.00") or computed_status == "paid":
            raise FinancialValidationException("Cannot send or confirm reminder for a fully repaid loan")

        # Idempotency check 1: Client idempotency key
        if payload.idempotency_key:
            existing = db.query(LendBorrowReminderHistory).filter(
                LendBorrowReminderHistory.loan_id == loan.id,
                LendBorrowReminderHistory.user_id == user_id,
                LendBorrowReminderHistory.idempotency_key == payload.idempotency_key,
            ).first()
            if existing:
                logger.info(f"Duplicate reminder confirmation prevented via idempotency key: {payload.idempotency_key}")
                return PaymentReminderOut.model_validate(existing)

        # Idempotency check 2: Prevent rapid double-clicks (within 10 seconds with exact same message)
        recent = db.query(LendBorrowReminderHistory).filter(
            LendBorrowReminderHistory.loan_id == loan.id,
            LendBorrowReminderHistory.user_id == user_id,
            LendBorrowReminderHistory.message == payload.message.strip(),
            LendBorrowReminderHistory.created_at >= datetime.now(timezone.utc) - timedelta(seconds=10),
        ).first()
        if recent:
            logger.info(f"Duplicate reminder confirmation prevented via time window for loan: {loan.id}")
            return PaymentReminderOut.model_validate(recent)

        # Resolve phone number
        contact_phone = payload.phone
        contact_id = loan.contact_id
        if not contact_phone:
            if contact_id:
                c = db.query(Contact).filter(Contact.id == contact_id, Contact.user_id == user_id).first()
                if c:
                    contact_phone = c.phone
            if not contact_phone and loan.contact_name:
                c = db.query(Contact).filter(func.lower(Contact.name) == func.lower(loan.contact_name.strip()), Contact.user_id == user_id).first()
                if c:
                    contact_id = c.id
                    contact_phone = c.phone

        normalized_phone, _ = LendBorrowService.normalize_phone_number(contact_phone)

        reminder = LendBorrowReminderHistory(
            id=str(uuid.uuid4()),
            loan_id=loan.id,
            user_id=user_id,
            contact_id=contact_id,
            contact_name=loan.contact_name,
            contact_phone=normalized_phone or contact_phone,
            channel="whatsapp",
            amount=remaining,
            message=payload.message.strip(),
            status=payload.status or "user_confirmed_sent",
            idempotency_key=payload.idempotency_key,
            created_at=datetime.now(timezone.utc),
        )
        db.add(reminder)
        db.commit()
        db.refresh(reminder)

        masked_phone = LendBorrowService.mask_phone_number(normalized_phone or contact_phone)
        logger.info(f"WhatsApp payment reminder confirmed for loan {loan.id} to borrower {loan.contact_name} (phone: {masked_phone}) for ₹{remaining}")

        return PaymentReminderOut.model_validate(reminder)

    @staticmethod
    def get_reminders(db: Session, user_id: str, loan_id: str) -> List[PaymentReminderOut]:
        loan = db.query(LendBorrowRecord).filter(
            LendBorrowRecord.id == loan_id,
            LendBorrowRecord.user_id == user_id,
        ).first()
        if not loan:
            raise NotFoundException("Lend/Borrow contract not found")

        reminders = db.query(LendBorrowReminderHistory).filter(
            LendBorrowReminderHistory.loan_id == loan_id,
            LendBorrowReminderHistory.user_id == user_id,
        ).order_by(LendBorrowReminderHistory.created_at.desc()).all()

        return [PaymentReminderOut.model_validate(r) for r in reminders]

