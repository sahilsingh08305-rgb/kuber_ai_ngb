import re
from typing import Tuple
from app.services.screenshot_scanner.ocr_engine import OcrResult


def detect_payment_app(ocr_result: OcrResult) -> Tuple[str, str]:
    """
    Identifies the payment application using OCR signatures, brand text,
    receipt-specific labels, and layout structure.

    Returns:
        (app_name, confidence)
        app_name in ('phonepe', 'paytm', 'google_pay', 'unknown')
        confidence in ('high', 'needs_review', 'not_detected')
    """
    text = (ocr_result.raw_text or "").lower()
    if not text:
        return "unknown", "not_detected"

    # 1. PhonePe Signatures
    phonepe_strong = [
        r"\bphonepe\b",
        r"\bphonepe\s*transaction\s*id\b",
        r"\btransfer\s*details\b",
        r"@(?:ptybl|ybl|ibl|axl)\b",
    ]
    phonepe_weak = [
        r"\bdebited\s*from\b",
        r"\btransaction\s*successful\b",
        r"\bmessage\b.*?\bzomato\s*payment\b",
    ]
    phonepe_score = sum(2 for p in phonepe_strong if re.search(p, text)) + \
                    sum(1 for p in phonepe_weak if re.search(p, text))

    # 2. Paytm Signatures
    paytm_strong = [
        r"\bpaytm\b",
        r"\bpaytm\s*upi\b",
        r"\bpaid\s*successfully\b",
        r"@(ptyes|paytm)\b",
        r"rupees\s+[a-z\s]+only\b",
    ]
    paytm_weak = [
        r"\bupi\s*ref\s*no\b",
        r"\bstate\s*bank\s*of\s*india\s*-\s*\d{4}\b",
        r"\bfrom\s*:\s*[a-z\s]+\b",
    ]
    paytm_score = sum(2 for p in paytm_strong if re.search(p, text)) + \
                  sum(1 for p in paytm_weak if re.search(p, text))

    # 3. Google Pay Signatures
    gpay_strong = [
        r"\bgoogle\s*pay\b",
        r"\bgpay\b",
        r"\bgoogle\s*transaction\s*id\b",
        r"\bpay\s*via\s*razorpay\b",
        r"\bpayment\s*of\s*.*?completed\b",
        r"\breceiver'?s\s*bank\s*has\s*confirmed\b",
    ]
    gpay_weak = [
        r"\bupi\s*transaction\s*id\b",
        r"\bidfc\s*first\s*bank\b",
        r"\bto\s+[a-z0-9\s.,'-]+\s*pay\s*via\b",
    ]
    gpay_score = sum(2 for p in gpay_strong if re.search(p, text)) + \
                 sum(1 for p in gpay_weak if re.search(p, text))

    # 4. BHIM Signatures
    bhim_strong = [
        r"\bbhim\b",
        r"\bbhim\s*upi\b",
        r"\bnpci\b",
        r"@upi\b",
    ]
    bhim_score = sum(2 for p in bhim_strong if re.search(p, text))

    # 5. SuperMoney Signatures
    supermoney_strong = [
        r"\bsuper\.?money\b",
        r"\bsuper\s*money\b",
        r"\bflipkart\s*upi\b",
    ]
    supermoney_score = sum(2 for p in supermoney_strong if re.search(p, text))

    scores = {
        "phonepe": phonepe_score,
        "paytm": paytm_score,
        "google_pay": gpay_score,
        "bhim": bhim_score,
        "supermoney": supermoney_score,
    }
    best_app = max(scores, key=scores.get)
    best_score = scores[best_app]

    # Distinguish high vs needs_review vs unknown
    if best_score >= 4:
        # Clear dominance over competitors
        other_scores = [s for a, s in scores.items() if a != best_app]
        if best_score > max(other_scores):
            return best_app, "high"
        return best_app, "needs_review"
    elif best_score >= 2:
        return best_app, "needs_review"
    else:
        return "unknown", "not_detected"

