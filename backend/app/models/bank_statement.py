import uuid
from decimal import Decimal
from datetime import datetime, timezone
from sqlalchemy import String, Numeric, Integer, Boolean, DateTime, ForeignKey, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.db.base import Base


def generate_uuid() -> str:
    return str(uuid.uuid4())


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class BankStatement(Base):
    __tablename__ = "bank_statements"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    filename: Mapped[str] = mapped_column(String(255), nullable=False)
    file_path: Mapped[str] = mapped_column(String(512), nullable=False)
    bank_name: Mapped[str | None] = mapped_column(String(100), nullable=True)
    account_number_masked: Mapped[str | None] = mapped_column(String(50), nullable=True)
    file_size_bytes: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    status: Mapped[str] = mapped_column(String(50), default="parsed", nullable=False)  # uploaded, processing, parsed, failed, imported
    total_transactions_found: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    duplicate_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    confidence_average: Mapped[Decimal] = mapped_column(Numeric(4, 2), default=Decimal("0.95"), nullable=False)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    uploaded_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False)

    parsed_transactions: Mapped[list["ParsedBankTransaction"]] = relationship(
        "ParsedBankTransaction", back_populates="statement", cascade="all, delete-orphan"
    )


class ParsedBankTransaction(Base):
    __tablename__ = "parsed_bank_transactions"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    statement_id: Mapped[str] = mapped_column(String(36), ForeignKey("bank_statements.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    date: Mapped[str] = mapped_column(String(50), nullable=False)
    description: Mapped[str] = mapped_column(String(255), nullable=False)
    raw_description: Mapped[str] = mapped_column(Text, nullable=False)
    amount: Mapped[Decimal] = mapped_column(Numeric(14, 2), nullable=False)
    type: Mapped[str] = mapped_column(String(20), nullable=False)  # credit, debit
    suggested_category: Mapped[str] = mapped_column(String(50), default="other", nullable=False)
    confidence_score: Mapped[Decimal] = mapped_column(Numeric(4, 2), default=Decimal("0.95"), nullable=False)
    is_duplicate: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    matched_transaction_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    selected_for_import: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_imported: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    statement: Mapped["BankStatement"] = relationship("BankStatement", back_populates="parsed_transactions")

    @property
    def balance(self) -> Decimal | None:
        if not self.raw_description:
            return None
        import re
        match = re.search(r"\[Balance:\s*([\d.]+)\]", self.raw_description)
        if match:
            try:
                return Decimal(match.group(1))
            except Exception:
                return None
        return None


