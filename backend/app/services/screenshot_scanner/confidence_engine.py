from typing import Dict, Any, List
from decimal import Decimal


def assess_field_confidences(result: Dict[str, Any]) -> Dict[str, Any]:
    """
    Evaluates and finalizes field-level and overall confidence scores,
    ensuring that warnings and confidence levels conform to strict safety invariants.
    """
    scores = result.setdefault("confidence_scores", {})
    warnings: List[str] = result.setdefault("warning_messages", [])

    # App confidence
    app = result.get("payment_app")
    if not app or app == "unknown":
        scores["payment_app"] = "not_detected"
    elif "payment_app" not in scores:
        scores["payment_app"] = "high"

    # Amount confidence
    amount = result.get("amount")
    if amount is None:
        scores["amount"] = "not_detected"
    elif not isinstance(amount, Decimal) and not isinstance(amount, (int, float)):
        scores["amount"] = "not_detected"
    elif "amount" not in scores:
        scores["amount"] = "high"

    # Merchant confidence
    merchant = result.get("merchant_name")
    if not merchant:
        scores["merchant_name"] = "not_detected"
    elif "merchant_name" not in scores:
        scores["merchant_name"] = "high"

    # VPA confidence
    vpa = result.get("payee_vpa")
    if not vpa:
        scores["payee_vpa"] = "not_detected"
    elif "payee_vpa" not in scores:
        scores["payee_vpa"] = "high"

    # UTR confidence
    utr = result.get("utr_number")
    if not utr:
        scores["utr_number"] = "not_detected"
    elif "utr_number" not in scores:
        scores["utr_number"] = "high"

    # Date confidence
    dt = result.get("transaction_date")
    if not dt:
        scores["transaction_date"] = "not_detected"
    elif "transaction_date" not in scores:
        scores["transaction_date"] = "high"

    # Payment status
    status = result.get("payment_status", "unknown")

    # Overall confidence calculation
    has_amount = scores.get("amount") in ("high", "needs_review")
    has_merchant = scores.get("merchant_name") in ("high", "needs_review")
    is_status_valid = status in ("successful", "completed")

    if has_amount and has_merchant and is_status_valid and scores.get("amount") == "high":
        result["overall_confidence"] = "high"
    elif has_amount or has_merchant:
        result["overall_confidence"] = "needs_review"
    else:
        result["overall_confidence"] = "not_detected"

    # Deduplicate warning messages while preserving order
    seen = set()
    deduped_warnings = []
    for w in warnings:
        if w not in seen:
            seen.add(w)
            deduped_warnings.append(w)
    result["warning_messages"] = deduped_warnings

    return result

