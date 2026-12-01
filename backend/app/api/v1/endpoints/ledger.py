from typing import List
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.schemas.ledger import (
    ContactCreate,
    ContactOut,
    LedgerEntryCreate,
    LedgerEntryOut,
    SettleBalanceRequest
)
from app.services.ledger_service import LedgerService

router = APIRouter()


@router.get("/contacts", response_model=List[ContactOut])
def get_contacts(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return LedgerService.get_contacts(db, current_user.id)


@router.post("/contacts", response_model=ContactOut, status_code=status.HTTP_201_CREATED)
def create_contact(
    payload: ContactCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return LedgerService.create_contact(db, current_user.id, payload)


@router.get("/contacts/{id}", response_model=ContactOut)
def get_contact_by_id(
    id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return LedgerService.get_contact(db, current_user.id, id)


@router.get("/contacts/{id}/entries", response_model=List[LedgerEntryOut])
def get_contact_entries(
    id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return LedgerService.get_contact_entries(db, current_user.id, id)


@router.post("/entries", response_model=LedgerEntryOut, status_code=status.HTTP_201_CREATED)
def create_ledger_entry(
    payload: LedgerEntryCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return LedgerService.create_entry(db, current_user.id, payload)


@router.post("/settle", response_model=LedgerEntryOut)
def settle_balance(
    payload: SettleBalanceRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return LedgerService.settle_contact_balance(db, current_user.id, payload)

