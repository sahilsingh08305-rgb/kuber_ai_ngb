from datetime import datetime
from decimal import Decimal
from typing import Optional
from fastapi import APIRouter, Depends, Query, status, UploadFile, File, Form
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.schemas.transaction import (
    TransactionCreate,
    TransactionUpdate,
    TransactionOut,
    TransactionListResponse
)
from app.schemas.screenshot_scanner import PaymentScreenshotExtractionOut
from app.services.transaction_service import TransactionService
from app.services.screenshot_scanner_service import ScreenshotScannerService

router = APIRouter()


@router.post("/extract-payment-screenshot", response_model=PaymentScreenshotExtractionOut)
async def extract_payment_screenshot(
    file: UploadFile = File(...),
    mock_text: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    """
    Extracts structured payment data (amount, payee, UPI ID, UTR, date/time, status)
    from an uploaded UPI payment receipt screenshot (Google Pay, PhonePe, Paytm, BHIM, etc.).
    Performs duplicate detection against existing user records without saving any transaction.
    """
    file_bytes = await file.read()
    return ScreenshotScannerService.extract_from_image(
        db=db,
        user_id=current_user.id,
        file_bytes=file_bytes,
        filename=file.filename or "screenshot.png",
        content_type=file.content_type,
        mock_ocr_text=mock_text
    )


@router.get("", response_model=TransactionListResponse)
def get_transactions(
    search: Optional[str] = Query(None),
    type: Optional[str] = Query(None),
    category: Optional[str] = Query(None),
    payment_method: Optional[str] = Query(None),
    start_date: Optional[datetime] = Query(None),
    end_date: Optional[datetime] = Query(None),
    min_amount: Optional[Decimal] = Query(None),
    max_amount: Optional[Decimal] = Query(None),
    sort_by: str = Query("date"),
    sort_order: str = Query("desc"),
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return TransactionService.get_transactions(
        db=db,
        user_id=current_user.id,
        search=search,
        type=type,
        category=category,
        payment_method=payment_method,
        start_date=start_date,
        end_date=end_date,
        min_amount=min_amount,
        max_amount=max_amount,
        sort_by=sort_by,
        sort_order=sort_order,
        page=page,
        limit=limit
    )


@router.post("", response_model=TransactionOut, status_code=status.HTTP_201_CREATED)
def create_transaction(
    payload: TransactionCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return TransactionService.create_transaction(db, current_user.id, payload)


@router.get("/{id}", response_model=TransactionOut)
def get_transaction(
    id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return TransactionService.get_transaction(db, current_user.id, id)


@router.put("/{id}", response_model=TransactionOut)
def update_transaction(
    id: str,
    payload: TransactionUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return TransactionService.update_transaction(db, current_user.id, id, payload)


@router.delete("/{id}")
def delete_transaction(
    id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return TransactionService.delete_transaction(db, current_user.id, id)

