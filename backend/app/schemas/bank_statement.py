from datetime import datetime
from decimal import Decimal
from typing import Optional, List
from pydantic import ConfigDict, BaseModel


class ParsedBankTransactionOut(BaseModel):
    id: str
    date: str
    description: str
    raw_description: str
    amount: Decimal
    type: str
    suggested_category: str
    confidence_score: Decimal
    balance: Optional[Decimal] = None
    is_duplicate: bool
    matched_transaction_id: Optional[str] = None
    selected_for_import: bool = True
    is_imported: bool = False

    model_config = ConfigDict(from_attributes=True)


class BankStatementOut(BaseModel):
    id: str
    user_id: str
    filename: str
    bank_name: Optional[str] = None
    account_number_masked: Optional[str] = None
    uploaded_at: datetime
    status: str
    file_size_bytes: int
    total_transactions_found: int
    duplicate_count: int
    confidence_average: Decimal
    parsed_transactions: List[ParsedBankTransactionOut] = []
    error_message: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class ImportTransactionsRequest(BaseModel):
    statement_id: str
    transactions: List[ParsedBankTransactionOut]

