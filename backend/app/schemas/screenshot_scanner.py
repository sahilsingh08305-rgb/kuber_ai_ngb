from decimal import Decimal
from typing import Optional, List, Dict
from pydantic import BaseModel, Field


class PaymentScreenshotExtractionOut(BaseModel):
    amount: Optional[Decimal] = Field(None, description="Extracted payment amount")
    currency: str = Field("INR", description="Payment currency code")
    merchant_name: Optional[str] = Field(None, description="Merchant or payee recipient name")
    payee_vpa: Optional[str] = Field(None, description="UPI Virtual Payment Address / UPI ID")
    transaction_date: Optional[str] = Field(None, description="Date in YYYY-MM-DD format")
    transaction_time: Optional[str] = Field(None, description="Time of transaction e.g. 14:30 or 02:30 PM")
    utr_number: Optional[str] = Field(None, description="12-digit UTR or UPI reference number")
    payment_status: str = Field("successful", description="successful, failed, pending, cancelled, or unknown")
    payment_app: Optional[str] = Field(None, description="Identified source UPI application e.g. Google Pay, PhonePe")
    note: Optional[str] = Field(None, description="Transaction note or description if present")
    suggested_category: str = Field("other", description="Auto-categorized expense category")
    transaction_type: str = Field("expense", description="expense or income")
    confidence_scores: Dict[str, str] = Field(
        default_factory=dict,
        description="Field-level confidence: high, needs_review, or not_detected"
    )
    overall_confidence: str = Field("high", description="high, needs_review, or not_detected")
    raw_text: Optional[str] = Field(None, description="Extracted OCR text snippet for audit")
    is_duplicate: bool = Field(False, description="Whether an existing duplicate transaction was detected")
    duplicate_warning: Optional[str] = Field(None, description="Human-readable duplicate description")
    existing_transaction_id: Optional[str] = Field(None, description="ID of the matching duplicate transaction")
    warning_messages: List[str] = Field(default_factory=list, description="List of financial warnings or cautions")
    ocr_engine_used: str = Field("rule_based_fallback", description="Name of OCR engine or extractor used")

