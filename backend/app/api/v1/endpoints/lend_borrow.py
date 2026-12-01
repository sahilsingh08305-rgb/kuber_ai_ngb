from typing import List, Optional
from fastapi import APIRouter, Depends, Query, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.schemas.lend_borrow import (
    LendBorrowCreate,
    LendBorrowOut,
    RepaymentCreate,
    RepaymentOut,
    PaymentReminderOut,
    PaymentReminderPreviewOut,
    PaymentReminderConfirmCreate
)
from app.services.lend_borrow_service import LendBorrowService

router = APIRouter()


@router.get("", response_model=List[LendBorrowOut])
def get_lend_borrow_records(
    type: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return LendBorrowService.get_records(db, current_user.id, type)


@router.post("", response_model=LendBorrowOut, status_code=status.HTTP_201_CREATED)
def create_lend_borrow_record(
    payload: LendBorrowCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return LendBorrowService.create_record(db, current_user.id, payload)


@router.get("/{id}", response_model=LendBorrowOut)
def get_lend_borrow_record(
    id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return LendBorrowService.get_record(db, current_user.id, id)


@router.post("/{loan_id}/repayments", response_model=RepaymentOut, status_code=status.HTTP_201_CREATED)
def record_repayment(
    loan_id: str,
    payload: RepaymentCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    payload.loan_id = loan_id
    return LendBorrowService.record_repayment(db, current_user.id, payload)


@router.delete("/{id}")
def delete_lend_borrow_record(
    id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return LendBorrowService.delete_record(db, current_user.id, id)


@router.get("/{loan_id}/reminder-preview", response_model=PaymentReminderPreviewOut)
def get_payment_reminder_preview(
    loan_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Calculates the latest outstanding amount, validates the contact's phone number,
    generates a personalized WhatsApp reminder message, and constructs the click-to-chat URL.
    """
    return LendBorrowService.get_reminder_preview(db, current_user.id, loan_id)


@router.post("/{loan_id}/reminders/confirm", response_model=PaymentReminderOut, status_code=status.HTTP_201_CREATED)
def confirm_payment_reminder(
    loan_id: str,
    payload: PaymentReminderConfirmCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Records a payment reminder history entry only after the user explicitly confirms
    they have sent the message. Never logs raw PII or creates phantom sent states.
    """
    return LendBorrowService.confirm_reminder(db, current_user.id, loan_id, payload)


@router.get("/{loan_id}/reminders", response_model=List[PaymentReminderOut])
def get_payment_reminders(
    loan_id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Retrieves the chronological audit history of confirmed payment reminders for a loan.
    """
    return LendBorrowService.get_reminders(db, current_user.id, loan_id)


