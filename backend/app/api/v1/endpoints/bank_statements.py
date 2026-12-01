from typing import List, Optional
from fastapi import APIRouter, Depends, UploadFile, File, Form, status
from sqlalchemy.orm import Session

from app.db.session import get_db
from app.api.deps import get_current_user
from app.models.user import User
from app.schemas.bank_statement import BankStatementOut, ImportTransactionsRequest
from app.services.bank_statement_service import BankStatementService

router = APIRouter()


@router.get("", response_model=List[BankStatementOut])
def get_statements(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return BankStatementService.get_user_statements(db, current_user.id)


@router.get("/{id}", response_model=BankStatementOut)
def get_statement_by_id(
    id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return BankStatementService.get_statement_by_id(db, id, current_user.id)


@router.post("/upload", response_model=BankStatementOut, status_code=status.HTTP_201_CREATED)
async def upload_statement(
    file: UploadFile = File(...),
    bank_name: Optional[str] = Form(None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return await BankStatementService.process_and_save_statement(
        db=db,
        user_id=current_user.id,
        file=file,
        bank_name=bank_name
    )


@router.post("/import")
def import_transactions(
    payload: ImportTransactionsRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    count = BankStatementService.import_parsed_transactions(db, current_user.id, payload)
    return {"imported_count": count}


@router.delete("/{id}")
def delete_statement(
    id: str,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    BankStatementService.delete_statement(db, id, current_user.id)
    return {"success": True}

