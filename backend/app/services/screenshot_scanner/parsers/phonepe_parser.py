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


class PhonePeReceiptParser(BaseReceiptParser):
    """
    Dedicated parser for PhonePe UPI receipt layouts.
    Handles:
    - Side-by-side merchant and amount layout
    - Two-column table structures
    - PhonePe Transaction ID and 12-digit UTR
    - Morphological verification when ₹ is misread as '2'
    """

    def parse(self) -> Dict[str, Any]:
        result = self._init_result(payment_app="PhonePe")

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

        # Look for "Paid to" followed by merchant
        for idx, line in enumerate(self.lines):
            clean_l = line.strip().lower()
            if clean_l == "paid to" and idx + 1 < len(self.lines):
                cand = self.lines[idx + 1].strip()
                # Clean candidate: PhonePe puts amount on same line: 'ZOMATO LIMITED ~144.65' or 'ZOMATO LIMITED 2144.65'
                # Strip trailing amount and any OCR artifacts (~, `, 2, 7, 8, etc.)
                cand_clean = re.sub(r"\s+[~`'\"‘`´₹¥RsINRर278]*\s*[0-9]+(?:\.[0-9]{1,2})?$", "", cand).strip()
                cand_clean = re.sub(r"^['\"‘`´\s]+|['\"’`´\s]+$", "", cand_clean).strip()
                if cand_clean and not cand_clean.lower().startswith("upi"):
                    merchant_name = cand_clean[:100]
                    merchant_conf = "high"
                    break

        if not merchant_name:
            m = re.search(r"Paid\s*to\s*[:\n]?\s*([A-Za-z0-9\s&.,'-]{2,50})", self.text, re.IGNORECASE)
            if m:
                cand = m.group(1).strip()
                cand_clean = re.sub(r"\s+[~`'\"‘`´₹¥RsINRर278]*\s*[0-9]+(?:\.[0-9]{1,2})?$", "", cand).strip()
                cand_clean = re.sub(r"^['\"‘`´\s]+|['\"’`´\s]+$", "", cand_clean).strip()
                if cand_clean and cand_clean.lower() not in ("upi", "phonepe", "successful"):
                    merchant_name = cand_clean[:100]
                    merchant_conf = "high"

        result["merchant_name"] = merchant_name
        result["confidence_scores"]["merchant_name"] = merchant_conf

        # 4. Payee VPA / UPI ID
        clean_vpa = None
        vpa_conf = "not_detected"
        vpa_matches = re.findall(r"\b([a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64})\b", self.text)
        for v in vpa_matches:
            if v.lower().endswith(("@ptybl", "@ybl", "@ibl", "@axl")):
                clean_vpa = v
                vpa_conf = "high"
                break
            elif not clean_vpa:
                clean_vpa = v
                vpa_conf = "needs_review"

        result["payee_vpa"] = clean_vpa
        result["confidence_scores"]["payee_vpa"] = vpa_conf

        # 5. UTR and Transaction ID
        utr_num = None
        utr_conf = "not_detected"
        utr_m = re.search(r"(?:utr(?:\s*no|\s*number)?|upi\s*ref(?:\s*no|\s*id)?)\s*[:#-]?\s*([0-9]{12})\b", self.text, re.IGNORECASE)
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

        # Pass 1: Standard currency symbol or ~ prefix
        m_sym = re.search(r"(?:₹|¥|Rs\.?|INR|र\.?|~)\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)", self.text, re.IGNORECASE)
        if m_sym and not is_exclusion(m_sym.group(1)):
            amount_val = to_decimal(m_sym.group(1))
            if amount_val:
                amount_conf = "high"

        # Pass 2: In PhonePe, amount is next to merchant or on 'Debited from: XXXXXX7032 <Amount>'
        if not amount_val:
            for line in self.lines:
                # Strictly skip date/time lines
                if re.search(r"\b(pm|am|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec|202\d)\b", line, re.IGNORECASE):
                    continue
                m_num = re.search(r"(?:XXXXXX\d{4}|\b(?:paid\s+to|debited\s+from))\s+([0-9]+(?:\.[0-9]{1,2})?|[0-9]+(?:,[0-9]{3})+(?:\.[0-9]{1,2})?)", line, re.IGNORECASE)
                if m_num and not is_exclusion(m_num.group(1)):
                    raw_cand = m_num.group(1)
                    # Verify if leading character is a misread Rupee symbol '₹'
                    corrected_raw, was_corrected = verify_and_correct_rupee_prefix(
                        raw_cand, self.image, self.ocr_result.char_boxes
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

        # Pass 3: Morphological check on any candidate word starting with '2' or '7'
        if not amount_val:
            for w in self.ocr_result.words:
                cleaned = re.sub(r"^[₹¥RsINRर~\s]+", "", w.text)
                if re.match(r"^[278][0-9]{2,}\.[0-9]{2}$", cleaned) and not is_exclusion(cleaned):
                    w_box = {"left": w.left, "top": w.top, "width": w.width, "height": w.height}
                    corrected_raw, was_corrected = verify_and_correct_rupee_prefix(
                        cleaned, self.image, self.ocr_result.char_boxes, word_box=w_box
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

        # Pass 4: Bare decimal amount
        if not amount_val:
            for line in self.lines:
                if re.search(r"\b(phonepe|transaction|id|utr|date|time|pm|am)\b", line, re.IGNORECASE):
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

        # 7. Note / Message
        msg_m = re.search(r"(?:Message|Note)\s*[:\-]?\s*([^\n\r]+)", self.text, re.IGNORECASE)
        if msg_m:
            cand_msg = msg_m.group(1).strip()
            if cand_msg.lower() not in ("upi", "successful", "phonepe"):
                result["note"] = cand_msg[:100]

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
