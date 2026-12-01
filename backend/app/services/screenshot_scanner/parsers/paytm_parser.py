import re
from typing import Dict, Any, Optional
from decimal import Decimal
from datetime import date

from app.services.screenshot_scanner.parsers.base_parser import BaseReceiptParser
from app.services.screenshot_scanner.amount_validator import (
    to_decimal,
    is_exclusion,
    extract_words_amount,
    _NUM_PATTERN,
    _CURRENCY_MARKER
)


class PaytmReceiptParser(BaseReceiptParser):
    """
    Dedicated parser for Paytm payment receipts.
    Preserves all previously working Paytm behavior:
    - Independent amount-in-words cross-validation (Format A, B, and C)
    - Handling of ₹ misread as '7' or '~'
    - Multi-line merchant extraction ('To: <Merchant>')
    - 12-digit UPI Ref No extraction
    """

    def parse(self) -> Dict[str, Any]:
        result = self._init_result(payment_app="Paytm")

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

        # Pattern: "To: <Merchant Name>" or "Paid to <Merchant>" or "Money Sent Successfully to"
        for idx, line in enumerate(self.lines):
            clean_l = line.strip()
            to_m = re.match(r"^(?:to|paid to|money sent successfully to|transferred to|sent to)\s*:?\s*(.*)$", clean_l, re.IGNORECASE)
            if to_m:
                first_part = to_m.group(1).strip()
                name_parts = []
                if first_part and not re.search(r"\b(upi\s*id|from\s*:|state\s*bank|upi\s*ref)\b", first_part, re.IGNORECASE):
                    cln = re.sub(r"^['\"‘`´\s]+|['\"’`´\s&©]+$", "", first_part).strip()
                    if cln and not cln.startswith("₹") and not cln.lower().startswith("upi"):
                        name_parts.append(cln)
                # Next lines until UPI ID or From:
                curr_idx = idx + 1
                while curr_idx < len(self.lines):
                    next_l = self.lines[curr_idx].strip()
                    if re.search(r"\b(upi\s*id|from\s*:|state\s*bank|upi\s*ref)\b", next_l, re.IGNORECASE):
                        break
                    cln = re.sub(r"^['\"‘`´\s]+|['\"’`´\s&©]+$", "", next_l).strip()
                    if cln and not cln.startswith("₹") and not cln.lower().startswith("upi"):
                        name_parts.append(cln)
                    curr_idx += 1
                if name_parts:
                    merchant_name = " ".join(name_parts)[:100]
                    merchant_conf = "high"
                    break

        result["merchant_name"] = merchant_name
        result["confidence_scores"]["merchant_name"] = merchant_conf

        # 4. Payee VPA / UPI ID
        clean_vpa = None
        vpa_conf = "not_detected"
        # Find UPI ID after To:
        vpa_m = re.search(r"To\s*:?.*?(?:UPI\s*ID\s*:?\s*)?([a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64})", self.text, re.DOTALL | re.IGNORECASE)
        if vpa_m:
            clean_vpa = vpa_m.group(1).strip()
            vpa_conf = "high"
        else:
            all_vpas = re.findall(r"\b([a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64})\b", self.text)
            for v in all_vpas:
                # Prefer recipient VPA (not user's personal VPA which often has * or ptyes)
                if not v.startswith("*"):
                    clean_vpa = v
                    vpa_conf = "high"
                    break

        result["payee_vpa"] = clean_vpa
        result["confidence_scores"]["payee_vpa"] = vpa_conf

        # 5. UTR / UPI Ref No
        utr_num = None
        utr_conf = "not_detected"
        utr_m = re.search(r"(?:upi\s*ref\s*no|utr(?:\s*no)?)\s*[:#-]?\s*([0-9]{12})\b", self.text, re.IGNORECASE)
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

        # 6. Amount Extraction & Words Cross-Validation
        numeric_amt = None
        amount_conf = "not_detected"

        # Candidates
        cands = []
        # Pass A: Currency marker prefix (including OCR ~ symbol)
        for m in re.finditer(rf"(?:{_CURRENCY_MARKER}|~)\s*({_NUM_PATTERN})", self.text, re.IGNORECASE):
            if not is_exclusion(m.group(1)):
                d = to_decimal(m.group(1))
                if d:
                    cands.append({"val": d, "score": 100})

        # Pass B: Amount Paid label
        for m in re.finditer(rf"(?:amount\s*paid|you\s*paid|transaction\s*amount)\s*[:\-]?\s*(?:{_CURRENCY_MARKER}|~)?\s*({_NUM_PATTERN})", self.text, re.IGNORECASE):
            if not is_exclusion(m.group(1)):
                d = to_decimal(m.group(1))
                if d:
                    cands.append({"val": d, "score": 90})

        # Pass C: Bare grouped or decimal
        for m in re.finditer(r"(?<![0-9,])([0-9]+(?:,[0-9]{3})+\.[0-9]{1,2})(?![0-9])", self.text):
            if not is_exclusion(m.group(1)):
                d = to_decimal(m.group(1))
                if d:
                    cands.append({"val": d, "score": 60})

        for m in re.finditer(r"(?<![0-9,.%])([0-9]{2,6}\.[0-9]{2})(?![0-9%])", self.text):
            if not is_exclusion(m.group(1)):
                d = to_decimal(m.group(1))
                if d:
                    cands.append({"val": d, "score": 50})

        # Pass D: Numbers on line immediately above 'Rupees ... Only'
        for idx, line in enumerate(self.lines):
            if re.search(r"rupees\s+[a-z\s]+only", line, re.IGNORECASE) and idx > 0:
                prev_line = self.lines[idx - 1]
                m_prev = re.search(r"(?:~|[₹¥RsINRर])?\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?)", prev_line)
                if m_prev and not is_exclusion(m_prev.group(1)):
                    d = to_decimal(m_prev.group(1))
                    if d:
                        cands.append({"val": d, "score": 80})

        if cands:
            cands.sort(key=lambda x: (x["score"], x["val"]), reverse=True)
            numeric_amt = cands[0]["val"]
            amount_conf = "high" if cands[0]["score"] >= 85 else "needs_review"

        # Words Cross-Validation
        words_amt = extract_words_amount(self.text)
        final_amt = numeric_amt

        if words_amt is not None:
            if numeric_amt is not None:
                if numeric_amt == words_amt:
                    final_amt = numeric_amt
                    amount_conf = "high"
                else:
                    # Check if numeric amount has a corrupted leading digit (e.g. ₹ read as 7, so 7899 instead of 899)
                    num_str = str(int(numeric_amt) if numeric_amt % 1 == 0 else numeric_amt)
                    words_str = str(int(words_amt) if words_amt % 1 == 0 else words_amt)
                    if len(num_str) > len(words_str) and num_str.endswith(words_str) and num_str[0] in ("7", "2", "8", "~"):
                        final_amt = words_amt
                        amount_conf = "needs_review"
                        result["warning_messages"].append(
                            f"OCR noise detected: numeric currency prefix was misread as digit '{num_str[0]}'. "
                            f"Amount recovered and cross-validated with written words ({words_amt}). Please verify before saving."
                        )
                    else:
                        final_amt = words_amt
                        amount_conf = "needs_review"
                        result["warning_messages"].append(
                            f"OCR noise detected: the numeric amount ({numeric_amt}) "
                            f"does not match the amount written in words ({words_amt}). "
                            f"The word-based value is shown for review. Please verify against your original receipt before saving."
                        )
            else:
                final_amt = words_amt
                amount_conf = "needs_review"
                result["warning_messages"].append(
                    "Amount extracted from the written words on the receipt (no clear numeric value was detected). "
                    "Please verify against the original amount before saving."
                )

        result["amount"] = final_amt
        result["confidence_scores"]["amount"] = amount_conf
        if amount_conf == "needs_review" and not any("OCR noise" in w or "written words" in w for w in result["warning_messages"]):
            result["warning_messages"].append("Extracted amount requires review. Please verify before saving.")
        elif amount_conf == "not_detected":
            result["warning_messages"].append("Payment amount could not be detected automatically.")

        # 7. Category & Overall Confidence
        result["suggested_category"] = self._suggest_category(result["merchant_name"], result["note"], result["payee_vpa"])
        if result["amount"] and result["merchant_name"] and result["payment_status"] != "unknown":
            result["overall_confidence"] = "high" if result["confidence_scores"]["amount"] == "high" else "needs_review"
        elif result["amount"] or result["merchant_name"]:
            result["overall_confidence"] = "needs_review"
        else:
            result["overall_confidence"] = "not_detected"

        return result
