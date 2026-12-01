import re
from typing import Dict, Any, Optional
from decimal import Decimal
from datetime import date
from PIL import Image
from app.services.screenshot_scanner.ocr_engine import OcrResult
from app.services.screenshot_scanner.parsers.base_parser import BaseReceiptParser
from app.services.screenshot_scanner.amount_validator import (
    to_decimal,
    is_exclusion,
    extract_words_amount,
    verify_and_correct_rupee_prefix,
    _NUM_PATTERN,
    _CURRENCY_MARKER
)


class GenericFallbackReceiptParser(BaseReceiptParser):
    """
    Conservative fallback parser for unclassified or generic payment receipts.
    Ensures safe, robust extraction across arbitrary Indian UPI and banking receipts
    without making app-specific assumptions.
    """

    def __init__(self, ocr_result: OcrResult, image: Optional[Image.Image] = None, app_hint: Optional[str] = None):
        super().__init__(ocr_result, image)
        self.app_hint = app_hint

    def parse(self) -> Dict[str, Any]:
        app_name = "unknown"
        lower_t = self.text.lower()
        if self.app_hint == "bhim" or "bhim" in lower_t:
            app_name = "BHIM"
        elif self.app_hint == "supermoney" or "supermoney" in lower_t or "super.money" in lower_t:
            app_name = "SuperMoney"
        elif "cred" in lower_t:
            app_name = "CRED"
        elif "amazon pay" in lower_t:
            app_name = "Amazon Pay"

        result = self._init_result(payment_app=app_name)

        # 1. Status
        status, warnings = self._extract_status()
        result["payment_status"] = status
        result["warning_messages"].extend(warnings)

        # 2. Date and Time
        dt, tm, dt_conf = self._extract_date_time()
        result["transaction_date"] = dt or date.today().isoformat()
        result["transaction_time"] = tm
        result["confidence_scores"]["transaction_date"] = dt_conf

        # 3. Payee / Merchant Name
        merchant_name = None
        merchant_conf = "not_detected"

        for idx, line in enumerate(self.lines):
            clean_l = line.strip().lower()
            if clean_l in ("paid to", "sent to", "to", "transfer to") and idx + 1 < len(self.lines):
                next_l = self.lines[idx + 1].strip()
                if next_l and not re.match(r"^[0-9₹¥RsINRर~]", next_l):
                    cln = re.sub(r"^['\"‘`´\s]+|['\"’`´\s&]+$", "", next_l).strip()
                    if cln and cln.lower() not in ("upi", "successful", "payment", "completed"):
                        merchant_name = cln[:100]
                        merchant_conf = "high"
                        break

        if not merchant_name:
            merchant_patterns = [
                r"(?:sent\s*to|paid\s*to|to\s*:|merchant\s*:|biller\s*:|transfer\s*to)\s*([A-Za-z0-9 &.,'-]{2,50})",
                r"(?:payee\s*name|beneficiary\s*name)\s*[:\-]?\s*([A-Za-z0-9 &.,'-]{2,50})"
            ]
            for pat in merchant_patterns:
                m = re.search(pat, self.text, re.IGNORECASE)
                if m:
                    cand = m.group(1).strip()
                    cand_clean = re.sub(r"^['\"‘`´\s]+|['\"’`´\s&]+$", "", cand).strip()
                    if cand_clean and cand_clean.lower() not in ("upi", "successful", "payment", "completed"):
                        merchant_name = cand_clean[:100]
                        merchant_conf = "high"
                        break

        result["merchant_name"] = merchant_name
        result["confidence_scores"]["merchant_name"] = merchant_conf

        # 4. Payee VPA / UPI ID
        clean_vpa = None
        vpa_conf = "not_detected"
        vpa_matches = re.findall(r"\b([a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64})\b", self.text)
        for v in vpa_matches:
            clean_vpa = v
            vpa_conf = "high"
            break

        result["payee_vpa"] = clean_vpa
        result["confidence_scores"]["payee_vpa"] = vpa_conf

        # 5. UTR / Reference Number
        utr_num = None
        utr_conf = "not_detected"
        utr_m = re.search(r"(?:upi\s*ref(?:\s*no|\s*id)?|utr(?:\s*no)?|rrn)\s*[:#-]?\s*([0-9]{12})\b", self.text, re.IGNORECASE)
        if utr_m:
            utr_num = utr_m.group(1)
            utr_conf = "high"
        else:
            twelve_digits = re.findall(r"\b([0-9]{12})\b", self.text)
            for cand in twelve_digits:
                utr_num = cand
                utr_conf = "high"
                break

        result["utr_number"] = utr_num
        result["confidence_scores"]["utr_number"] = utr_conf

        # 6. Amount Extraction
        amount_val = None
        amount_conf = "not_detected"

        # Pass 1: Words cross-validation if present
        words_val = extract_words_amount(self.text)

        # Pass 2: Contextual label + currency (e.g. Paid ₹1,250.00)
        context_pat = rf"(?:paid|amount|total|debited|transfer\s*amount)\s*[:\-]?\s*(?:{_CURRENCY_MARKER})?\s*({_NUM_PATTERN})"
        m_ctx = re.search(context_pat, self.text, re.IGNORECASE)
        if m_ctx and not is_exclusion(m_ctx.group(1)):
            dec = to_decimal(m_ctx.group(1))
            if dec:
                amount_val = dec
                amount_conf = "high"

        # Pass 3: Currency marker + number
        if not amount_val:
            m_curr = re.search(rf"{_CURRENCY_MARKER}\s*({_NUM_PATTERN})", self.text, re.IGNORECASE)
            if m_curr and not is_exclusion(m_curr.group(1)):
                dec = to_decimal(m_curr.group(1))
                if dec:
                    amount_val = dec
                    amount_conf = "high"

        # Pass 4: Bare decimal amount
        if not amount_val:
            for line in self.lines:
                if re.search(r"\b(utr|ref|id|date|time|phone|account)\b", line, re.IGNORECASE):
                    continue
                m_bare = re.search(r"(?<![0-9,.%])([0-9]{2,6}\.[0-9]{2})(?![0-9%])", line)
                if m_bare and not is_exclusion(m_bare.group(1)):
                    dec = to_decimal(m_bare.group(1))
                    if dec:
                        amount_val = dec
                        amount_conf = "needs_review"
                        break

        # Pass 5: Words Cross-Validation & Fallback
        if words_val is not None:
            if amount_val is not None:
                if amount_val != words_val:
                    amount_val = words_val
                    amount_conf = "needs_review"
                    result["warning_messages"].append(
                        f"OCR noise detected: numeric amount differs from words amount ({words_val}). "
                        f"The word-based value is shown for review. Please verify against your original receipt before saving."
                    )
            else:
                amount_val = words_val
                amount_conf = "needs_review"
                result["warning_messages"].append(
                    "Amount extracted from words description. Please verify against receipt before saving."
                )

        result["amount"] = amount_val
        result["confidence_scores"]["amount"] = amount_conf
        if amount_conf == "needs_review":
            result["warning_messages"].append("Extracted amount requires review. Please verify against your receipt before saving.")
        elif amount_conf == "not_detected":
            result["warning_messages"].append("Payment amount could not be detected automatically. Please enter manually.")

        # 7. Note
        note_m = re.search(r"(?:for|note|message|remarks)\s*[:\-]?\s*([^\n\r]+)", self.text, re.IGNORECASE)
        if note_m:
            c_note = note_m.group(1).strip()
            if c_note.lower() not in ("upi", "successful", "payment", "completed"):
                result["note"] = c_note[:100]

        # 8. Category
        result["suggested_category"] = self._suggest_category(result["merchant_name"], result["note"], result["payee_vpa"])

        # 9. Overall confidence
        if result["amount"] and result["merchant_name"] and result["payment_status"] != "unknown":
            result["overall_confidence"] = "high" if result["confidence_scores"]["amount"] == "high" else "needs_review"
        elif result["amount"] or result["merchant_name"]:
            result["overall_confidence"] = "needs_review"
        else:
            result["overall_confidence"] = "not_detected"

        return result

