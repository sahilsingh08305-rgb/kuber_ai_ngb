from typing import List
from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.schemas.budget import BudgetCreate, BudgetUpdate, BudgetOut
from app.services.budget_service import BudgetService

router = APIRouter()


@router.get("", response_model=List[BudgetOut])
def get_budgets(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return BudgetService.get_budgets(db, current_user.id)


@router.post("", response_model=BudgetOut, status_code=status.HTTP_201_CREATED)
def create_budget(
    payload: BudgetCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return BudgetService.create_budget(db, current_user.id, payload)


@router.put("/{id}", response_model=BudgetOut)
def update_budget(
    id: str,
    payload: BudgetUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return BudgetService.update_budget(db, current_user.id, id, payload)


@router.delete("/{id}")
def delete_budget(
    id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return BudgetService.delete_budget(db, current_user.id, id)

