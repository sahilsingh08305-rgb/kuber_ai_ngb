import re
from abc import ABC, abstractmethod
from typing import Dict, Any, Optional, List, Tuple
from datetime import datetime, date
from PIL import Image

from app.services.screenshot_scanner.ocr_engine import OcrResult
from app.services.screenshot_scanner.amount_validator import (
    to_decimal,
    is_exclusion,
    extract_words_amount,
    verify_and_correct_rupee_prefix
)

CATEGORY_KEYWORD_MAP = {
    "food_dining": [
        "swiggy", "zomato", "starbucks", "mcdonald", "kfc", "burger", "pizza",
        "cafe", "coffee", "restaurant", "dining", "domino", "subway", "chai",
        "bakery", "dhabha", "hotel", "food", "kitchen", "biryani", "sweets"
    ],
    "groceries": [
        "bigbasket", "zepto", "blinkit", "dmart", "supermarket", "grocery",
        "kirana", "provision", "milk", "vegetable", "fruits", "spencer",
        "nature basket", "more retail", "reliance fresh", "instamart"
    ],
    "shopping": [
        "amazon", "flipkart", "myntra", "zara", "h&m", "retail", "store",
        "mall", "meesho", "ajio", "nykaa", "croma", "reliance digital",
        "lifestyle", "shoppers stop", "clothing", "fashion", "electronics"
    ],
    "transport": [
        "uber", "ola", "rapido", "metro", "irctc", "railways", "petrol",
        "fuel", "shell", "hpcl", "bpcl", "iocl", "parking", "toll",
        "fastag", "auto", "cab", "taxi", "flight", "indigo", "air india"
    ],
    "utilities": [
        "bescom", "electricity", "water", "gas", "airtel", "jio", "vi",
        "vodafone", "broadband", "wifi", "internet", "dth", "tata play",
        "bill", "recharge", "postpaid", "cylinder", "power"
    ],
    "health": [
        "apollo", "pharmeasy", "1mg", "hospital", "clinic", "medical",
        "pharmacy", "doctor", "diagnostic", "dr.", "care", "wellness",
        "medplus", "netmeds", "dental"
    ],
    "entertainment": [
        "bookmyshow", "netflix", "spotify", "prime", "cinema", "pvr",
        "inox", "theatre", "movie", "youtube", "hotstar", "game", "gaming"
    ],
    "investment": [
        "zerodha", "groww", "kuvera", "mutual fund", "sip", "stocks",
        "indmoney", "upstox", "angel one", "gold", "crypto"
    ]
}


class BaseReceiptParser(ABC):
    """
    Abstract base class for payment receipt parsers.
    Defines common interface and standard fallback extraction methods.
    """

    def __init__(self, ocr_result: OcrResult, image: Optional[Image.Image] = None):
        self.ocr_result = ocr_result
        self.image = image
        self.text = ocr_result.raw_text or ""
        self.lines = [l.strip() for l in ocr_result.lines if l.strip()]

    @abstractmethod
    def parse(self) -> Dict[str, Any]:
        """Parse receipt and return structured result dictionary."""
        pass

    def _init_result(self, payment_app: Optional[str] = None) -> Dict[str, Any]:
        return {
            "amount": None,
            "currency": "INR",
            "merchant_name": None,
            "payee_vpa": None,
            "transaction_date": None,
            "transaction_time": None,
            "utr_number": None,
            "payment_status": "successful",
            "payment_app": payment_app,
            "note": None,
            "suggested_category": "other",
            "transaction_type": "expense",
            "confidence_scores": {},
            "warning_messages": []
        }

    def _extract_date_time(self) -> Tuple[Optional[str], Optional[str], str]:
        extracted_date = None
        extracted_time = None
        date_conf = "not_detected"

        date_patterns = [
            (r"\b([0-3]?[0-9]\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+20\d\d)\b", "%d %b %Y"),
            (r"\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+[0-3]?[0-9],?\s+20\d\d)\b", "%b %d %Y"),
            (r"\b([0-3]?[0-9][/-][0-1]?[0-9][/-]20\d\d)\b", "%d/%m/%Y"),
            (r"\b(20\d\d-[0-1][0-9]-[0-3][0-9])\b", "%Y-%m-%d"),
        ]

        for pat, fmt in date_patterns:
            m = re.search(pat, self.text, re.IGNORECASE)
            if m:
                raw_dt_str = m.group(1).replace(",", "").replace("-", "/").strip()
                raw_dt_str = " ".join(raw_dt_str.split())
                try:
                    if fmt == "%d %b %Y":
                        parts = raw_dt_str.split()
                        parsed = datetime.strptime(f"{parts[0]} {parts[1][:3]} {parts[2]}", "%d %b %Y")
                        extracted_date = parsed.strftime("%Y-%m-%d")
                        date_conf = "high"
                        break
                    elif fmt == "%b %d %Y":
                        parts = raw_dt_str.split()
                        parsed = datetime.strptime(f"{parts[0][:3]} {parts[1]} {parts[2]}", "%b %d %Y")
                        extracted_date = parsed.strftime("%Y-%m-%d")
                        date_conf = "high"
                        break
                    elif fmt == "%d/%m/%Y":
                        parsed = datetime.strptime(raw_dt_str, "%d/%m/%Y")
                        extracted_date = parsed.strftime("%Y-%m-%d")
                        date_conf = "high"
                        break
                    elif fmt == "%Y-%m-%d":
                        extracted_date = raw_dt_str
                        date_conf = "high"
                        break
                except Exception:
                    continue

        time_match = re.search(r"\b([0-1]?[0-9]:[0-5][0-9](?::[0-5][0-9])?\s*(?:am|pm)?)\b", self.text, re.IGNORECASE)
        if time_match:
            extracted_time = time_match.group(1).strip()

        return extracted_date, extracted_time, date_conf

    def _extract_status(self) -> Tuple[str, List[str]]:
        lower_text = self.text.lower()
        warnings = []
        if re.search(r"\b(failed|payment failed|transaction failed|declined|timed out|could not process|unsuccessful|payment returned)\b", lower_text):
            status = "failed"
            warnings.append("Caution: Payment is marked as FAILED in this receipt. Please verify your bank account before recording.")
        elif re.search(r"\b(pending|payment pending|processing|in progress|awaiting confirmation|order placed)\b", lower_text):
            status = "pending"
            warnings.append("Notice: Payment status is PENDING. Verify that funds were actually debited before recording.")
        elif re.search(r"\b(cancelled|canceled|payment cancelled)\b", lower_text):
            status = "cancelled"
            warnings.append("Caution: Payment is marked as CANCELLED in this receipt.")
        elif re.search(r"\b(success\w*|paid\s+successfully|paid\s+to|sent\s+successfully|completed|money\s+sent|debited\s+from|transfer\s+successful|payment\s+to|sent\s+to)\b", lower_text):
            status = "successful"
        else:
            status = "unknown"
            warnings.append("Payment status could not be verified automatically. Please verify receipt details.")
        return status, warnings

    def _suggest_category(self, merchant: Optional[str], note: Optional[str], vpa: Optional[str]) -> str:
        combined = f"{merchant or ''} {note or ''} {vpa or ''}".lower()
        for cat, kw_list in CATEGORY_KEYWORD_MAP.items():
            if any(kw in combined for kw in kw_list):
                return cat
        return "other"
