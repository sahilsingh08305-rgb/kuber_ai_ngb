import io
import re
import os
import shutil
from decimal import Decimal, InvalidOperation
from datetime import datetime, date, timedelta, timezone
from typing import Optional, Dict, Any, Tuple, List
from PIL import Image, ImageOps, ImageFilter, ImageEnhance
from sqlalchemy.orm import Session

from app.models.transaction import Transaction
from app.schemas.screenshot_scanner import PaymentScreenshotExtractionOut
from app.core.exceptions import FinancialValidationException
from app.core.config import settings
from app.core.logging import logger
from app.services.screenshot_scanner import (
    load_and_preprocess_image,
    run_tesseract_ocr,
    is_tesseract_available,
    detect_payment_app,
    assess_field_confidences,
    OcrResult,
    PhonePeReceiptParser,
    PaytmReceiptParser,
    GooglePayReceiptParser,
    GenericFallbackReceiptParser,
)

try:
    import pytesseract
except ImportError:
    pytesseract = None


# ---------------------------------------------------------------------------
# Module-level Tesseract configuration
#
# Configure pytesseract.tesseract_cmd eagerly at import time so every
# subsequent call to pytesseract.image_to_string() uses the right binary
# without needing to probe the filesystem on every request.
#
# Priority:
#   1. Already set to a valid binary (e.g. via environment or previous call)
#   2. Known Windows installation paths (checked in order)
#   3. Linux/macOS: rely on PATH — pytesseract defaults to "tesseract"
# ---------------------------------------------------------------------------
_WINDOWS_TESSERACT_PATHS: List[str] = [
    r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
]


def _configure_tesseract_cmd() -> None:
    """
    Probe known Tesseract locations and set pytesseract.tesseract_cmd once
    at module load. Logs the outcome so the server boot log shows whether
    OCR is available without exposing any user data.
    """
    if not pytesseract:
        logger.warning("[Tesseract] pytesseract package not installed — OCR unavailable.")
        return

    current_cmd = pytesseract.pytesseract.tesseract_cmd  # default is "tesseract"

    # 1. If already pointing at a valid absolute path, trust it.
    if os.path.isabs(current_cmd) and os.path.isfile(current_cmd):
        logger.info(f"[Tesseract] Using pre-configured binary: {current_cmd!r}")
        return

    # 2. If resolvable through PATH (Linux / macOS / Windows with PATH set), use it.
    if shutil.which(current_cmd):
        resolved = shutil.which(current_cmd)
        logger.info(f"[Tesseract] Binary found on PATH: {resolved!r}")
        return

    # 3. Try known Windows installation paths.
    for path in _WINDOWS_TESSERACT_PATHS:
        if os.path.isfile(path):
            pytesseract.pytesseract.tesseract_cmd = path
            logger.info(f"[Tesseract] Configured from Windows install path: {path!r}")
            return

    # 4. Try user-local Windows path (winget / scoop installs).
    user_local = os.path.join(
        os.path.expanduser("~"),
        "AppData", "Local", "Programs", "Tesseract-OCR", "tesseract.exe",
    )
    if os.path.isfile(user_local):
        pytesseract.pytesseract.tesseract_cmd = user_local
        logger.info(f"[Tesseract] Configured from user-local install path: {user_local!r}")
        return

    logger.warning(
        "[Tesseract] Binary not found on PATH or in known Windows locations. "
        "OCR will be unavailable unless GEMINI_API_KEY is configured. "
        "Install Tesseract-OCR from https://github.com/UB-Mannheim/tesseract/wiki "
        "or set GEMINI_API_KEY in backend/.env."
    )


# Run once at import time — no user data involved, safe as a module-level call.
_configure_tesseract_cmd()


def is_tesseract_available() -> bool:
    """
    Return True if the Tesseract binary configured by _configure_tesseract_cmd()
    is accessible and executable. This is a cheap status check; it does NOT
    modify pytesseract.tesseract_cmd.
    """
    if not pytesseract:
        return False
    try:
        cmd = pytesseract.pytesseract.tesseract_cmd
        if os.path.isabs(cmd):
            return os.path.isfile(cmd)
        return shutil.which(cmd) is not None
    except Exception:
        return False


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


class ScreenshotScannerService:
    MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB limit
    ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
    ALLOWED_MIME_TYPES = {
        "image/png",
        "image/jpeg",
        "image/jpg",
        "image/pjpeg",
        "image/webp"
    }

    @staticmethod
    def validate_image_file(file_bytes: bytes, filename: str, content_type: Optional[str] = None) -> str:
        """
        Thoroughly validate image file size, extension, MIME type, magic bytes, and Pillow decoding.
        Returns the detected image format (PNG, JPEG, or WEBP).
        """
        if not file_bytes or len(file_bytes) == 0:
            raise FinancialValidationException("Uploaded file is empty (0 bytes).")

        if len(file_bytes) > ScreenshotScannerService.MAX_FILE_SIZE_BYTES:
            raise FinancialValidationException(
                f"File size ({round(len(file_bytes) / (1024 * 1024), 2)} MB) exceeds maximum allowed limit of 5 MB."
            )

        # Check extension
        ext = os.path.splitext(filename.lower())[1]
        if ext not in ScreenshotScannerService.ALLOWED_EXTENSIONS:
            raise FinancialValidationException(
                f"Unsupported file extension '{ext}'. Allowed formats are PNG, JPG/JPEG, and WEBP."
            )

        # Check MIME type if provided
        if content_type and content_type.lower() not in ScreenshotScannerService.ALLOWED_MIME_TYPES:
            raise FinancialValidationException(
                f"Invalid MIME type '{content_type}'. Must be a valid image (PNG, JPEG, or WEBP)."
            )

        # Check Magic bytes / file signatures
        is_png = file_bytes.startswith(b"\x89PNG\r\n\x1a\n")
        is_jpeg = file_bytes.startswith(b"\xff\xd8\xff")
        is_webp = len(file_bytes) >= 12 and file_bytes[:4] == b"RIFF" and file_bytes[8:12] == b"WEBP"

        if not (is_png or is_jpeg or is_webp):
            raise FinancialValidationException(
                "File signature mismatch. The file content does not match a valid PNG, JPEG, or WEBP image header."
            )

        # Pillow image integrity verification
        try:
            with Image.open(io.BytesIO(file_bytes)) as pil_img:
                pil_img.verify()
                img_format = (pil_img.format or "UNKNOWN").upper()
        except Exception as e:
            raise FinancialValidationException(f"Corrupted or invalid image file could not be decoded: {str(e)}")

        return img_format

    @staticmethod
    def is_tesseract_available() -> bool:
        """Return True if Tesseract OCR binary is accessible."""
        return is_tesseract_available()

    @staticmethod
    def _run_ocr_pipeline(file_bytes: bytes) -> Tuple[str, str, Dict[str, Any]]:
        """
        Executes layout-aware OCR extraction:
          1. Validates and preprocesses image (EXIF orientation, upscale).
          2. Runs OCR extracting both line text, bounding boxes, and char boxes.
          3. Detects target payment app (PhonePe, Paytm, Google Pay, or generic).
          4. Dispatches to dedicated layout-aware receipt parser with morphological verification.
          5. Falls back to Gemini Vision if configured and local OCR could not extract fields.
        Returns (raw_text, engine_name, parsed_result_dict).
        """
        tess_available = is_tesseract_available()
        gemini_api_key = getattr(settings, "GEMINI_API_KEY", None)
        gemini_configured = bool(gemini_api_key and gemini_api_key != "YOUR_GEMINI_API_KEY" and len(gemini_api_key) > 10)

        logger.info(
            f"[OCR Pipeline] Starting extraction — "
            f"tesseract_available={tess_available}, "
            f"gemini_configured={gemini_configured}, "
            f"image_bytes={len(file_bytes)}"
        )

        raw_text = ""
        engine_used = "rule_based_fallback"
        parsed: Dict[str, Any] = {}

        if tess_available:
            try:
                proc_img = load_and_preprocess_image(file_bytes)
                ocr_res = run_tesseract_ocr(proc_img)
                raw_text = ocr_res.raw_text
                engine_used = "tesseract"
                app_name, app_conf = detect_payment_app(ocr_res)

                if app_name == "phonepe":
                    parser = PhonePeReceiptParser(ocr_res, proc_img)
                elif app_name == "paytm":
                    parser = PaytmReceiptParser(ocr_res, proc_img)
                elif app_name == "google_pay":
                    parser = GooglePayReceiptParser(ocr_res, proc_img)
                else:
                    parser = GenericFallbackReceiptParser(ocr_res, proc_img)

                parsed = parser.parse()
                parsed = assess_field_confidences(parsed)

                if parsed.get("amount") is not None:
                    return raw_text, engine_used, parsed
            except Exception as ocr_err:
                logger.warning(f"[OCR Pipeline] Local Tesseract attempt encountered error: {ocr_err}")

        # Pass 4: Gemini Vision fallback (if configured and amount missing)
        if gemini_configured and (not parsed or parsed.get("amount") is None):
            logger.info("[OCR Pipeline] Attempting Gemini Vision fallback...")
            try:
                import base64
                import urllib.request
                import json

                b64_image = base64.b64encode(file_bytes).decode("utf-8")
                prompt_text = (
                    "Extract all text and UPI payment details verbatim from this payment screenshot receipt. "
                    "Include Amount, Merchant/Payee name, UPI ID, UTR/Transaction reference, Date, Time, and Status."
                )

                payload = {
                    "contents": [{
                        "parts": [
                            {"text": prompt_text},
                            {
                                "inlineData": {
                                    "mimeType": "image/jpeg",
                                    "data": b64_image
                                }
                            }
                        ]
                    }]
                }

                url = (
                    f"https://generativelanguage.googleapis.com/v1beta/models/"
                    f"gemini-1.5-flash:generateContent?key={gemini_api_key}"
                )
                req = urllib.request.Request(
                    url,
                    data=json.dumps(payload).encode("utf-8"),
                    headers={"Content-Type": "application/json"},
                    method="POST"
                )
                with urllib.request.urlopen(req, timeout=15) as resp:
                    if resp.status == 200:
                        res_data = json.loads(resp.read().decode("utf-8"))
                        parts = res_data.get("candidates", [])[0].get("content", {}).get("parts", [])
                        if parts:
                            gemini_extracted = parts[0].get("text", "").strip()
                            logger.info(f"[OCR Pipeline] Gemini Vision extracted {len(gemini_extracted)} characters")
                            gemini_parsed = ScreenshotScannerService.extract_upi_fields_from_text(gemini_extracted)
                            return gemini_extracted, "gemini_vision", gemini_parsed
            except Exception as gemini_err:
                logger.warning(f"[OCR Pipeline] Gemini Vision API extraction failed: {gemini_err}")

        if parsed:
            return raw_text, engine_used, parsed

        empty_parsed = ScreenshotScannerService.extract_upi_fields_from_text("")
        return "", "rule_based_fallback", empty_parsed

    @staticmethod
    def _run_ocr_on_bytes(file_bytes: bytes) -> Tuple[str, str]:
        """
        Backward-compatible wrapper that executes the multi-pass OCR pipeline
        and returns (raw_text, engine_name).
        """
        raw_text, engine, _ = ScreenshotScannerService._run_ocr_pipeline(file_bytes)
        return raw_text, engine

    @staticmethod
    def extract_upi_fields_from_text(raw_text: str) -> Dict[str, Any]:
        """
        Parses OCR text extracted from Indian UPI receipts (Google Pay, PhonePe, Paytm, BHIM, SuperMoney, etc.)
        Returns structured dictionary of extracted fields, confidence scores, and warnings.
        """
        text = raw_text or ""
        lines = [line.strip() for line in text.splitlines() if line.strip()]

        result: Dict[str, Any] = {
            "amount": None,
            "currency": "INR",
            "merchant_name": None,
            "payee_vpa": None,
            "transaction_date": None,
            "transaction_time": None,
            "utr_number": None,
            "payment_status": "successful",
            "payment_app": None,
            "note": None,
            "suggested_category": "other",
            "transaction_type": "expense",
            "confidence_scores": {},
            "warning_messages": []
        }

        if not text:
            result["overall_confidence"] = "not_detected"
            tess_ok = is_tesseract_available()
            gemini_key = getattr(settings, "GEMINI_API_KEY", None)
            gemini_ok = bool(gemini_key and gemini_key != "YOUR_GEMINI_API_KEY" and len(gemini_key) > 10)
            if not tess_ok and not gemini_ok:
                result["warning_messages"].append(
                    "OCR text extraction is unavailable: Tesseract-OCR binary is not installed on this server "
                    "and no GEMINI_API_KEY is configured. "
                    "Please install Tesseract-OCR or add a GEMINI_API_KEY to your backend .env to enable automatic extraction. "
                    "You can still enter transaction details manually."
                )
            elif not tess_ok:
                result["warning_messages"].append(
                    "Could not extract text from this image. Tesseract-OCR is not installed; "
                    "Gemini Vision also could not read the image. Please verify your screenshot or enter details manually."
                )
            else:
                result["warning_messages"].append(
                    "Could not automatically detect text from image. "
                    "Please verify your screenshot is a clear, readable UPI payment receipt or enter transaction details manually."
                )
            return result

        ocr_res = OcrResult(raw_text=text, lines=lines, words=[])
        app_name, _ = detect_payment_app(ocr_res)

        if app_name == "phonepe":
            parser = PhonePeReceiptParser(ocr_res)
        elif app_name == "paytm":
            parser = PaytmReceiptParser(ocr_res)
        elif app_name == "google_pay":
            parser = GooglePayReceiptParser(ocr_res)
        else:
            parser = GenericFallbackReceiptParser(ocr_res)

        parsed = parser.parse()
        return assess_field_confidences(parsed)

    @staticmethod
    def check_duplicate_transaction(
        db: Session,
        user_id: str,
        extracted_data: Dict[str, Any]
    ) -> Tuple[bool, Optional[str], Optional[str]]:
        """
        Detects possible duplicate transactions using extracted UTR or combination of Amount + Date + Type.
        Does NOT flag on amount alone. Strictly read-only.
        Returns: (is_duplicate, duplicate_warning, existing_transaction_id)
        """
        utr = extracted_data.get("utr_number")
        amount = extracted_data.get("amount")
        tx_date_str = extracted_data.get("transaction_date")
        tx_type = extracted_data.get("transaction_type") or "expense"

        # 1. Check by UTR if available (strongest duplicate signal)
        if utr:
            existing = (
                db.query(Transaction)
                .filter(
                    Transaction.user_id == user_id,
                    Transaction.notes.like(f"%{utr}%")
                )
                .first()
            )
            if existing:
                formatted_date = existing.date.strftime("%d %b %Y") if existing.date else "recent"
                warning = (
                    f"Possible duplicate: A transaction with UTR '{utr}' already exists on {formatted_date} "
                    f"for ₹{existing.amount:,.2f} ({existing.title})."
                )
                return True, warning, existing.id

        # 2. Check by Amount + Date Window (+/- 1 day) + Type (fuzzy signal)
        if amount and tx_date_str:
            try:
                base_dt = datetime.strptime(tx_date_str, "%Y-%m-%d").replace(tzinfo=timezone.utc)
                start_dt = base_dt - timedelta(days=1)
                end_dt = base_dt + timedelta(days=2)

                match = (
                    db.query(Transaction)
                    .filter(
                        Transaction.user_id == user_id,
                        Transaction.amount == amount,
                        Transaction.type.in_([tx_type, "debit" if tx_type == "expense" else "credit"]),
                        Transaction.date >= start_dt,
                        Transaction.date < end_dt
                    )
                    .first()
                )
                if match:
                    formatted_date = match.date.strftime("%d %b %Y") if match.date else tx_date_str
                    warning = (
                        f"Possible duplicate: An existing {match.type} transaction for ₹{match.amount:,.2f} "
                        f"({match.title}) was found on {formatted_date}."
                    )
                    return True, warning, match.id
            except Exception as e:
                logger.warning(f"Fuzzy duplicate check failed: {e}")

        return False, None, None

    @staticmethod
    def extract_from_image(
        db: Session,
        user_id: str,
        file_bytes: bytes,
        filename: str,
        content_type: Optional[str] = None,
        mock_ocr_text: Optional[str] = None
    ) -> PaymentScreenshotExtractionOut:
        """
        Validates file, performs multi-pass OCR extraction, parses UPI fields,
        runs duplicate check, and constructs response. Strictly read-only on transaction records.
        """
        # Step 1: Validate file
        ScreenshotScannerService.validate_image_file(file_bytes, filename, content_type)

        # Step 2: Run OCR
        engine_used = "mock"
        if mock_ocr_text is not None:
            raw_text = mock_ocr_text
            engine_used = "mock"
            parsed = ScreenshotScannerService.extract_upi_fields_from_text(raw_text)
        else:
            raw_text, engine_used, parsed = ScreenshotScannerService._run_ocr_pipeline(file_bytes)

        # Step 3: Duplicate check against existing transactions
        is_dup, dup_warn, dup_id = ScreenshotScannerService.check_duplicate_transaction(db, user_id, parsed)

        # Step 4: Construct output
        return PaymentScreenshotExtractionOut(
            amount=parsed["amount"],
            currency=parsed["currency"],
            merchant_name=parsed["merchant_name"],
            payee_vpa=parsed["payee_vpa"],
            transaction_date=parsed["transaction_date"],
            transaction_time=parsed["transaction_time"],
            utr_number=parsed["utr_number"],
            payment_status=parsed["payment_status"],
            payment_app=parsed["payment_app"],
            note=parsed["note"],
            suggested_category=parsed["suggested_category"],
            transaction_type=parsed["transaction_type"],
            confidence_scores=parsed["confidence_scores"],
            overall_confidence=parsed.get("overall_confidence", "high"),
            raw_text=raw_text if len(raw_text) < 500 else raw_text[:500] + "...",
            is_duplicate=is_dup,
            duplicate_warning=dup_warn,
            existing_transaction_id=dup_id,
            warning_messages=parsed["warning_messages"],
            ocr_engine_used=engine_used
        )
