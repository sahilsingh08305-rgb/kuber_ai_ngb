import re
from typing import Dict, Any, Optional
from decimal import Decimal
from datetime import date
from PIL import Image

from app.services.screenshot_scanner.parsers.base_parser import BaseReceiptParser
from app.services.screenshot_scanner.amount_validator import (
    to_decimal,
    is_exclusion,
    verify_and_correct_rupee_prefix
)


class GooglePayReceiptParser(BaseReceiptParser):
    """
    Dedicated parser for Google Pay (GPay) payment receipts.
    Handles:
    - Clean merchant extraction without contamination from amounts or 'Pay via Razorpay'
    - Central large amount display and 'Payment of ... completed' confirmation sentences
    - Morphological verification when ₹ is misrecognized as '2'
    - Google Transaction ID and UPI transaction ID
    - Date, time, and payment status
    """

    def parse(self) -> Dict[str, Any]:
        result = self._init_result(payment_app="Google Pay")

        # 1. Status
        status, warnings = self._extract_status()
        result["payment_status"] = status
        result["warning_messages"].extend(warnings)

        # 2. Date and Time
        dt, tm, dt_conf = self._extract_date_time()
        result["transaction_date"] = dt or date.today().isoformat()
        result["transaction_time"] = tm
        result["confidence_scores"]["transaction_date"] = dt_conf

        # 3. Payee / Merchant Name (Bug C fix: strict boundary stopping before amounts and 'Pay via')
        merchant_name = None
        merchant_conf = "not_detected"

        # Check line by line for "Paid to" or "To <Merchant>" or "To: <Merchant>"
        for idx, line in enumerate(self.lines):
            clean_l = line.strip().lower()
            if clean_l == "paid to" and idx + 1 < len(self.lines):
                cand = self.lines[idx + 1].strip()
                cand_clean = re.sub(r"\s+[~`'\"‘`´₹¥RsINRर278]*\s*[0-9]+(?:\.[0-9]{1,2})?$", "", cand).strip()
                cand_clean = re.sub(r"^['\"‘`´\s]+|['\"’`´\s]+$", "", cand_clean).strip()
                if cand_clean and not cand_clean.lower().startswith("upi"):
                    merchant_name = cand_clean[:100]
                    merchant_conf = "high"
                    break

            m = re.match(r"^(?:to|paid to)\s*:?\s+([^0-9\n\r]+?)(?:\s+(?:pay via|completed|paid|₹|¥|Rs|INR|र|\d)|$)", line, re.IGNORECASE)
            if m:
                cand = m.group(1).strip()
                cand_clean = re.sub(r"^['\"‘`´\s]+|['\"’`´\s&]+$", "", cand).strip()
                if cand_clean and cand_clean.lower() not in ("upi", "google pay", "gpay", "successful", "completed"):
                    merchant_name = cand_clean[:100]
                    merchant_conf = "high"
                    break

        # Fallback: "money to <Merchant>'s bank account"
        if not merchant_name:
            m_bank = re.search(r"money\s+to\s+([A-Za-z0-9\s&.,'-]+?)'s\s+bank\s+account", self.text, re.IGNORECASE)
            if m_bank:
                cand = m_bank.group(1).strip()
                cand_clean = re.sub(r"^['\"‘`´\s]+|['\"’`´\s]+$", "", cand).strip()
                if cand_clean:
                    merchant_name = cand_clean[:100]
                    merchant_conf = "high"

        result["merchant_name"] = merchant_name
        result["confidence_scores"]["merchant_name"] = merchant_conf

        # 4. Payee VPA / UPI ID
        clean_vpa = None
        vpa_conf = "not_detected"
        all_vpas = re.findall(r"\b([a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64})\b", self.text)
        for v in all_vpas:
            clean_vpa = v
            vpa_conf = "high"
            break

        result["payee_vpa"] = clean_vpa
        result["confidence_scores"]["payee_vpa"] = vpa_conf

        # 5. UTR / UPI Transaction ID
        utr_num = None
        utr_conf = "not_detected"
        utr_m = re.search(r"(?:upi\s*transaction\s*id|utr(?:\s*no)?)\s*[:#-]?\s*([0-9]{12})\b", self.text, re.IGNORECASE)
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

        # 6. Amount Extraction (Bug A & B fix: morphological verification of ₹ vs 2)
        amount_val = None
        amount_conf = "not_detected"

        # Pass 1: Standard currency symbol prefix (e.g. ₹94.56)
        m_sym = re.search(r"(?:₹|¥|Rs\.?|INR|र\.?)\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)", self.text, re.IGNORECASE)
        if m_sym and not is_exclusion(m_sym.group(1)):
            amount_val = to_decimal(m_sym.group(1))
            if amount_val:
                amount_conf = "high"

        # Pass 1b: Contextual label preceding amount (e.g. "Paid\n349.00", "Amount: 349.00")
        if not amount_val:
            m_ctx = re.search(r"(?:^|\n)\s*(?:paid|amount|total|debited)\s*[:\-]?\s*(?:[₹¥RsINRर])?\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)", self.text, re.IGNORECASE)
            if m_ctx and not is_exclusion(m_ctx.group(1)):
                dec_val = to_decimal(m_ctx.group(1))
                if dec_val:
                    amount_val = dec_val
                    amount_conf = "high"

        # Pass 2: Central amount or confirmation sentence ("Payment of 294.56 completed")
        if not amount_val:
            candidate_words = []
            for w in self.ocr_result.words:
                cleaned = re.sub(r"^[₹¥RsINRर\s]+", "", w.text)
                if re.match(r"^[0-9]+(?:\.[0-9]{2})$", cleaned):
                    candidate_words.append((cleaned, w))

            # Also check lines
            for raw_cand, w_obj in candidate_words:
                if is_exclusion(raw_cand):
                    continue
                w_box = {"left": w_obj.left, "top": w_obj.top, "width": w_obj.width, "height": w_obj.height}
                corrected_raw, was_corrected = verify_and_correct_rupee_prefix(
                    raw_cand, self.image, self.ocr_result.char_boxes, word_box=w_box
                )
                dec_val = to_decimal(corrected_raw)
                if dec_val:
                    amount_val = dec_val
                    amount_conf = "needs_review" if was_corrected else "high"
                    if was_corrected:
                        result["warning_messages"].append(
                            "Rupee symbol was misrecognized as a leading digit by OCR and recovered via glyph analysis. Please verify amount before saving."
                        )
                    break

        # Pass 3: Fallback bare decimal amount on lines not containing IDs
        if not amount_val:
            for line in self.lines:
                if "transaction" in line.lower() or "upi" in line.lower() or "bank" in line.lower():
                    continue
                m_bare = re.search(r"(?<![0-9,.%])([0-9]{2,6}\.[0-9]{2})(?![0-9%])", line)
                if m_bare and not is_exclusion(m_bare.group(1)):
                    dec_val = to_decimal(m_bare.group(1))
                    if dec_val:
                        amount_val = dec_val
                        amount_conf = "needs_review"
                        break

        result["amount"] = amount_val
        result["confidence_scores"]["amount"] = amount_conf
        if amount_conf == "needs_review":
            result["warning_messages"].append("Extracted amount requires review. Please verify against your receipt before saving.")
        elif amount_conf == "not_detected":
            result["warning_messages"].append("Payment amount could not be detected automatically. Please enter manually.")

        # 7. Note / Payment method note
        if "pay via razorpay" in self.text.lower():
            result["note"] = "Paid via Razorpay"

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
