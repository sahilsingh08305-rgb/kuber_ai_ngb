import io
import uuid
from decimal import Decimal
from datetime import datetime, timezone, timedelta
import pytest
from PIL import Image

from app.models.user import User
from app.models.transaction import Transaction
from app.core.security import create_access_token


def create_test_image(format="PNG", size=(150, 150), color="white") -> bytes:
    """Helper to generate valid image bytes for tests."""
    img = Image.new("RGB", size, color=color)
    buf = io.BytesIO()
    img.save(buf, format=format)
    return buf.getvalue()


@pytest.fixture
def scanner_user(db_session):
    user = User(
        email=f"scanner_test_{uuid.uuid4().hex[:6]}@kuber.ai",
        full_name="Screenshot Scanner Tester",
        hashed_password="hashed_pwd_placeholder",
    )
    db_session.add(user)
    db_session.commit()
    db_session.refresh(user)
    return user


@pytest.fixture
def auth_headers(scanner_user):
    token = create_access_token(scanner_user.id)
    return {"Authorization": f"Bearer {token}"}


def test_extract_google_pay_screenshot_png(client, scanner_user, auth_headers):
    png_bytes = create_test_image("PNG")
    ocr_text = """
    Google Pay
    Paid to
    Starbucks Coffee
    ₹450.00
    Completed
    12 Nov 2026, 2:30 pm
    UPI transaction ID
    412345678901
    To: starbucks@okhdfcbank
    """

    res = client.post(
        "/api/v1/transactions/extract-payment-screenshot",
        headers=auth_headers,
        files={"file": ("receipt.png", png_bytes, "image/png")},
        data={"mock_text": ocr_text}
    )

    assert res.status_code == 200
    data = res.json()
    assert Decimal(str(data["amount"])) == Decimal("450.00")
    assert data["merchant_name"] == "Starbucks Coffee"
    assert data["payee_vpa"] == "starbucks@okhdfcbank"
    assert data["utr_number"] == "412345678901"
    assert data["payment_status"] == "successful"
    assert data["payment_app"] == "Google Pay"
    assert data["suggested_category"] == "food_dining"
    assert data["overall_confidence"] == "high"
    assert data["is_duplicate"] is False


def test_extract_phonepe_screenshot_jpeg(client, scanner_user, auth_headers):
    jpeg_bytes = create_test_image("JPEG")
    ocr_text = """
    PhonePe
    Transaction Successful
    Paid to
    Swiggy Limited
    ₹680.50
    12 Nov 2026, 08:45 PM
    UTR: 498765432109
    To UPI ID: swiggy@ybl
    Debited from: State Bank of India XX9876
    """

    res = client.post(
        "/api/v1/transactions/extract-payment-screenshot",
        headers=auth_headers,
        files={"file": ("phonepe_receipt.jpg", jpeg_bytes, "image/jpeg")},
        data={"mock_text": ocr_text}
    )

    assert res.status_code == 200
    data = res.json()
    assert Decimal(str(data["amount"])) == Decimal("680.50")
    assert data["merchant_name"] == "Swiggy Limited"
    assert data["payee_vpa"] == "swiggy@ybl"
    assert data["utr_number"] == "498765432109"
    assert data["payment_status"] == "successful"
    assert data["payment_app"] == "PhonePe"
    assert data["suggested_category"] == "food_dining"
    assert data["overall_confidence"] == "high"


def test_extract_paytm_screenshot_webp(client, scanner_user, auth_headers):
    webp_bytes = create_test_image("WEBP")
    ocr_text = """
    Paytm
    Money Sent Successfully to
    Blinkit Grocery Store
    ₹1,240.00
    UPI Ref No: 422233344455
    To UPI ID: blinkit@paytm
    12-11-2026 14:15
    """

    res = client.post(
        "/api/v1/transactions/extract-payment-screenshot",
        headers=auth_headers,
        files={"file": ("paytm_receipt.webp", webp_bytes, "image/webp")},
        data={"mock_text": ocr_text}
    )

    assert res.status_code == 200
    data = res.json()
    assert Decimal(str(data["amount"])) == Decimal("1240.00")
    assert "Blinkit" in data["merchant_name"]
    assert data["payee_vpa"] == "blinkit@paytm"
    assert data["utr_number"] == "422233344455"
    assert data["suggested_category"] == "groceries"
    assert data["payment_app"] == "Paytm"


def test_extract_bhim_screenshot(client, scanner_user, auth_headers):
    png_bytes = create_test_image("PNG")
    ocr_text = """
    BHIM
    Transaction Successful
    To: Bescom Electricity Board
    UPI ID: bescom@upi
    Amount: ₹2,150.00
    UPI Ref ID: 433344455566
    Date: 12/11/2026
    """

    res = client.post(
        "/api/v1/transactions/extract-payment-screenshot",
        headers=auth_headers,
        files={"file": ("bhim.png", png_bytes, "image/png")},
        data={"mock_text": ocr_text}
    )

    assert res.status_code == 200
    data = res.json()
    assert Decimal(str(data["amount"])) == Decimal("2150.00")
    assert "Bescom" in data["merchant_name"]
    assert data["payee_vpa"] == "bescom@upi"
    assert data["utr_number"] == "433344455566"
    assert data["suggested_category"] == "utilities"
    assert data["payment_app"] == "BHIM"


def test_failed_payment_status_and_safety_warning(client, scanner_user, auth_headers):
    png_bytes = create_test_image("PNG")
    ocr_text = """
    Google Pay
    Payment Failed
    To: BigBasket
    ₹1,850.00
    Your bank declined the transaction
    12 Nov 2026
    """

    res = client.post(
        "/api/v1/transactions/extract-payment-screenshot",
        headers=auth_headers,
        files={"file": ("failed.png", png_bytes, "image/png")},
        data={"mock_text": ocr_text}
    )

    assert res.status_code == 200
    data = res.json()
    assert data["payment_status"] == "failed"
    assert any("FAILED" in w for w in data["warning_messages"])


def test_pending_payment_status_and_safety_warning(client, scanner_user, auth_headers):
    png_bytes = create_test_image("PNG")
    ocr_text = """
    PhonePe
    Payment Processing
    Paid to: Uber India
    ₹340.00
    Awaiting confirmation from bank
    """

    res = client.post(
        "/api/v1/transactions/extract-payment-screenshot",
        headers=auth_headers,
        files={"file": ("pending.png", png_bytes, "image/png")},
        data={"mock_text": ocr_text}
    )

    assert res.status_code == 200
    data = res.json()
    assert data["payment_status"] == "pending"
    assert any("PENDING" in w for w in data["warning_messages"])


def test_invalid_file_extension_rejected(client, auth_headers):
    res = client.post(
        "/api/v1/transactions/extract-payment-screenshot",
        headers=auth_headers,
        files={"file": ("statement.pdf", b"%PDF-1.4...", "application/pdf")}
    )
    assert res.status_code == 422
    assert "Unsupported file extension" in res.json()["detail"]


def test_empty_file_rejected(client, auth_headers):
    res = client.post(
        "/api/v1/transactions/extract-payment-screenshot",
        headers=auth_headers,
        files={"file": ("empty.png", b"", "image/png")}
    )
    assert res.status_code == 422
    assert "empty" in res.json()["detail"].lower()


def test_mime_or_signature_mismatch_rejected(client, auth_headers):
    res = client.post(
        "/api/v1/transactions/extract-payment-screenshot",
        headers=auth_headers,
        files={"file": ("fake.png", b"Plain text disguised as image", "image/png")}
    )
    assert res.status_code == 422
    assert "signature mismatch" in res.json()["detail"].lower()


def test_oversized_file_rejected(client, auth_headers):
    # 5.5 MB fake png
    large_payload = b"\x89PNG\r\n\x1a\n" + b"X" * int(5.5 * 1024 * 1024)
    res = client.post(
        "/api/v1/transactions/extract-payment-screenshot",
        headers=auth_headers,
        files={"file": ("large.png", large_payload, "image/png")}
    )
    assert res.status_code == 422
    assert "exceeds maximum allowed limit" in res.json()["detail"].lower()


def test_duplicate_detection_by_utr(client, db_session, scanner_user, auth_headers):
    # Pre-populate transaction with specific UTR
    tx = Transaction(
        user_id=scanner_user.id,
        title="Dominos Pizza",
        amount=Decimal("599.00"),
        type="expense",
        category="food_dining",
        notes="UPI: dominos@icici | UTR: 488877766655"
    )
    db_session.add(tx)
    db_session.commit()

    png_bytes = create_test_image("PNG")
    ocr_text = """
    PhonePe
    Transaction Successful
    Paid to: Dominos Pizza
    ₹599.00
    UTR: 488877766655
    """

    res = client.post(
        "/api/v1/transactions/extract-payment-screenshot",
        headers=auth_headers,
        files={"file": ("receipt.png", png_bytes, "image/png")},
        data={"mock_text": ocr_text}
    )

    assert res.status_code == 200
    data = res.json()
    assert data["is_duplicate"] is True
    assert "488877766655" in data["duplicate_warning"]
    assert data["existing_transaction_id"] == tx.id


def test_cross_user_isolation_prevents_duplicate_leak(client, db_session, scanner_user, auth_headers):
    # Another user owns a transaction with UTR 499911122233
    other_user = User(
        email=f"other_{uuid.uuid4().hex[:6]}@kuber.ai",
        full_name="Other User",
        hashed_password="hashed_pwd_placeholder"
    )
    db_session.add(other_user)
    db_session.commit()

    tx = Transaction(
        user_id=other_user.id,
        title="Private Purchase",
        amount=Decimal("1500.00"),
        type="expense",
        category="shopping",
        notes="UTR: 499911122233"
    )
    db_session.add(tx)
    db_session.commit()

    png_bytes = create_test_image("PNG")
    ocr_text = """
    Google Pay
    Paid to: Amazon
    ₹1,500.00
    UPI transaction ID: 499911122233
    """

    res = client.post(
        "/api/v1/transactions/extract-payment-screenshot",
        headers=auth_headers,
        files={"file": ("receipt.png", png_bytes, "image/png")},
        data={"mock_text": ocr_text}
    )

    assert res.status_code == 200
    data = res.json()
    # Must NOT flag as duplicate because it belongs to a different user
    assert data["is_duplicate"] is False
    assert data["existing_transaction_id"] is None


def test_read_only_safety_no_database_record_created(client, db_session, scanner_user, auth_headers):
    tx_count_before = db_session.query(Transaction).filter(Transaction.user_id == scanner_user.id).count()

    png_bytes = create_test_image("PNG")
    ocr_text = """
    Google Pay
    Paid to: Cafe Coffee Day
    ₹320.00
    Completed
    UPI transaction ID: 477766655544
    """

    res = client.post(
        "/api/v1/transactions/extract-payment-screenshot",
        headers=auth_headers,
        files={"file": ("receipt.png", png_bytes, "image/png")},
        data={"mock_text": ocr_text}
    )

    assert res.status_code == 200
    tx_count_after = db_session.query(Transaction).filter(Transaction.user_id == scanner_user.id).count()

    # Extraction must NEVER create or alter database transactions
    assert tx_count_before == tx_count_after


def test_missing_or_unclear_fields_confidence_handling(client, auth_headers):
    png_bytes = create_test_image("PNG")
    # Low info text where amount and merchant cannot be detected
    ocr_text = """
    Screenshot
    Settings
    Battery: 85%
    WiFi Connected
    """

    res = client.post(
        "/api/v1/transactions/extract-payment-screenshot",
        headers=auth_headers,
        files={"file": ("unclear.png", png_bytes, "image/png")},
        data={"mock_text": ocr_text}
    )

    assert res.status_code == 200
    data = res.json()
    assert data["amount"] is None
    assert data["merchant_name"] is None
    assert data["overall_confidence"] == "not_detected"
    assert data["confidence_scores"]["amount"] == "not_detected"
    assert data["confidence_scores"]["merchant_name"] == "not_detected"
    assert len(data["warning_messages"]) > 0



# ---------------------------------------------------------------------------
# Regression test: Real OCR path (no mock_text) using synthetic PIL image
# Skipped automatically when Tesseract binary is not installed.
# ---------------------------------------------------------------------------

def _make_upi_receipt_image() -> bytes:
    """
    Create a synthetic 400x600 white image with realistic UPI receipt text
    drawn with Pillow's ImageDraw. Used to test the actual Tesseract pipeline.
    """
    from PIL import ImageDraw, ImageFont

    img = Image.new("RGB", (400, 600), "white")
    draw = ImageDraw.Draw(img)

    # Use default PIL bitmap font (always available, no extra install needed)
    try:
        font = ImageFont.load_default()
    except Exception:
        font = None

    receipt_lines = [
        "Google Pay",
        "",
        "Paid to",
        "Starbucks Coffee",
        "",
        "Rs. 450.00",
        "",
        "Completed",
        "",
        "12 Nov 2026  2:30 PM",
        "",
        "UPI transaction ID",
        "412345678901",
        "",
        "To: starbucks@okhdfcbank",
    ]

    y = 30
    for line in receipt_lines:
        draw.text((30, y), line, fill="black", font=font)
        y += 28

    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


@pytest.mark.skipif(
    not __import__("app.services.screenshot_scanner_service", fromlist=["is_tesseract_available"]).is_tesseract_available(),
    reason="Tesseract-OCR binary is not installed on this machine; skipping real-OCR test."
)
def test_real_tesseract_ocr_synthetic_upi_image(client, scanner_user, auth_headers):
    """
    End-to-end OCR test WITHOUT mock_text: uploads a synthetic PIL receipt image,
    goes through the real Tesseract pipeline, and verifies that:
      - The Tesseract engine was used (not mock or fallback).
      - Some text was extracted (overall_confidence != "not_detected").
      - The payee name or VPA was recognised (fields Tesseract reads reliably).

    Amount is NOT asserted here because Tesseract can garble the currency symbol
    (e.g. reading "Rs." as "Ps") in synthetic images rendered with a bitmap font.
    Amount extraction accuracy is tested separately via TestAmountExtraction with
    realistic OCR-text strings.
    Only runs when Tesseract binary is available.
    """
    png_bytes = _make_upi_receipt_image()

    res = client.post(
        "/api/v1/transactions/extract-payment-screenshot",
        headers=auth_headers,
        files={"file": ("upi_real.png", png_bytes, "image/png")},
        # NO mock_text — uses real Tesseract
    )

    assert res.status_code == 200, f"Expected 200, got {res.status_code}: {res.text}"
    data = res.json()

    # Engine must be tesseract, not mock or fallback
    assert data.get("ocr_engine_used") == "tesseract", (
        f"Expected 'tesseract' engine, got: {data.get('ocr_engine_used')}"
    )

    # OCR must have extracted *some* text — overall_confidence must not be "not_detected"
    assert data.get("overall_confidence") != "not_detected", (
        "Real Tesseract OCR returned no text. "
        f"Engine: {data.get('ocr_engine_used')}. "
        f"Warnings: {data.get('warning_messages')}"
    )

    # At minimum, merchant name or payee VPA must be detected
    # (Tesseract reads plain alphabetic text reliably even with font noise)
    merchant_or_vpa = data.get("merchant_name") or data.get("payee_vpa")
    assert merchant_or_vpa is not None, (
        f"Neither merchant_name nor payee_vpa extracted. "
        f"raw_text snippet: {str(data.get('raw_text', ''))[:300]}"
    )


@pytest.mark.skipif(
    __import__("app.services.screenshot_scanner_service", fromlist=["is_tesseract_available"]).is_tesseract_available(),
    reason="Tesseract is installed; skipping the 'engines unavailable' diagnostic message test."
)
def test_no_ocr_engines_gives_clear_diagnostic_message(client, scanner_user, auth_headers):
    """
    When NO OCR engine is available (no Tesseract, no Gemini key),
    the response must include a clear diagnostic message rather than a generic one.
    """
    png_bytes = create_test_image("PNG", size=(200, 200))

    res = client.post(
        "/api/v1/transactions/extract-payment-screenshot",
        headers=auth_headers,
        files={"file": ("blank.png", png_bytes, "image/png")},
        # NO mock_text — real pipeline
    )

    assert res.status_code == 200
    data = res.json()
    assert data["overall_confidence"] == "not_detected"

    # The warning must be informative — must mention Tesseract or OCR unavailability
    warnings_text = " ".join(data.get("warning_messages", []))
    assert any(
        kw in warnings_text.lower()
        for kw in ["tesseract", "gemini_api_key", "gemini", "unavailable", "not installed"]
    ), f"Expected diagnostic message about missing OCR engines, got: {warnings_text}"


# ---------------------------------------------------------------------------
# Unit tests: Tesseract module-level configuration (_configure_tesseract_cmd)
# and is_tesseract_available() — no HTTP requests, test the service directly.
# ---------------------------------------------------------------------------

class TestTesseractConfiguration:
    """
    Unit tests for the module-level Tesseract binary detection and
    pytesseract.tesseract_cmd configuration logic.
    These run with or without a real Tesseract binary.
    """

    def test_is_tesseract_available_returns_bool(self):
        """is_tesseract_available() must always return a plain bool."""
        from app.services.screenshot_scanner_service import is_tesseract_available
        result = is_tesseract_available()
        assert isinstance(result, bool)

    def test_tesseract_cmd_is_string_after_import(self):
        """
        After import, pytesseract.tesseract_cmd must be a non-empty string
        regardless of whether the binary exists.
        """
        import pytesseract as pt
        cmd = pt.pytesseract.tesseract_cmd
        assert isinstance(cmd, str)
        assert len(cmd) > 0

    @pytest.mark.skipif(
        not __import__(
            "app.services.screenshot_scanner_service",
            fromlist=["is_tesseract_available"],
        ).is_tesseract_available(),
        reason="Tesseract binary not installed — skipping Windows-path config test.",
    )
    def test_tesseract_cmd_points_to_existing_file_when_available(self):
        """
        When is_tesseract_available() is True, tesseract_cmd must point to
        an actual file on disk (absolute path) or be resolvable via PATH.
        """
        import os, shutil
        import pytesseract as pt
        from app.services.screenshot_scanner_service import is_tesseract_available

        assert is_tesseract_available() is True
        cmd = pt.pytesseract.tesseract_cmd
        # Either an absolute path that exists, or a PATH-resolvable command.
        file_exists = os.path.isabs(cmd) and os.path.isfile(cmd)
        on_path = shutil.which(cmd) is not None
        assert file_exists or on_path, (
            f"tesseract_cmd {cmd!r} is neither an existing file nor on PATH"
        )

    def test_configure_tesseract_cmd_respects_pre_set_absolute_path(self, tmp_path):
        """
        _configure_tesseract_cmd() must leave tesseract_cmd unchanged when it
        already points at a valid absolute path (simulate a pre-configured env).
        """
        import pytesseract as pt
        from app.services.screenshot_scanner_service import _configure_tesseract_cmd

        # Create a dummy executable file in a temp dir.
        fake_exe = tmp_path / "tesseract.exe"
        fake_exe.write_bytes(b"fake")

        original_cmd = pt.pytesseract.tesseract_cmd
        pt.pytesseract.tesseract_cmd = str(fake_exe)
        try:
            _configure_tesseract_cmd()
            # Must NOT overwrite the already-valid absolute path.
            assert pt.pytesseract.tesseract_cmd == str(fake_exe)
        finally:
            # Restore so other tests are unaffected.
            pt.pytesseract.tesseract_cmd = original_cmd

    def test_configure_tesseract_cmd_sets_windows_path_when_found(self, tmp_path, monkeypatch):
        """
        _configure_tesseract_cmd() must set tesseract_cmd to a Windows path
        when the default command is not on PATH but the file exists at the
        known Windows location.
        """
        import pytesseract as pt
        import app.services.screenshot_scanner_service as svc

        original_cmd = pt.pytesseract.tesseract_cmd

        # Simulate: default "tesseract" not on PATH.
        monkeypatch.setattr("shutil.which", lambda _cmd: None)

        # Simulate: first Windows path exists.
        fake_win_path = tmp_path / "tesseract.exe"
        fake_win_path.write_bytes(b"fake")
        monkeypatch.setattr(
            svc, "_WINDOWS_TESSERACT_PATHS", [str(fake_win_path)]
        )

        # Reset to the unresolved default so the initializer probes again.
        pt.pytesseract.tesseract_cmd = "tesseract"
        try:
            svc._configure_tesseract_cmd()
            assert pt.pytesseract.tesseract_cmd == str(fake_win_path), (
                f"Expected tesseract_cmd={fake_win_path!r}, got {pt.pytesseract.tesseract_cmd!r}"
            )
        finally:
            pt.pytesseract.tesseract_cmd = original_cmd


# ---------------------------------------------------------------------------
# Regression tests: Amount extraction logic (PhonePe, Paytm, BHIM layouts)
# Tests exercise extract_upi_fields_from_text() directly — no HTTP, no DB.
# ---------------------------------------------------------------------------


class TestAmountExtraction:
    """
    Unit tests for the multi-pass amount extraction logic.
    Each test uses realistic OCR text that mimics what Tesseract reads from
    an actual PhonePe, Paytm, or BHIM payment receipt screenshot.
    No transactions are saved; no fabricated amounts are introduced.
    """

    @staticmethod
    def _parse(text: str):
        from app.services.screenshot_scanner_service import ScreenshotScannerService
        return ScreenshotScannerService.extract_upi_fields_from_text(text)

    # -----------------------------------------------------------------------
    # PhonePe layouts
    # -----------------------------------------------------------------------

    def test_phonepe_rupee_prefix_decimal(self):
        """PhonePe: ₹ 349.00 — standard symbol-prefix with decimal."""
        r = self._parse(
            "PhonePe\nPaid to\nSwiggy\n₹ 349.00\nPayment Successful\nUTR: 412345678901"
        )
        from decimal import Decimal
        assert r["amount"] == Decimal("349.00"), f"Got {r['amount']}"
        assert r["confidence_scores"]["amount"] == "high"

    def test_phonepe_rupee_prefix_no_decimal(self):
        """PhonePe: ₹500 — no decimal point."""
        r = self._parse(
            "PhonePe\nPaid to\nMerchant\n₹500\nPayment Successful\nUTR 412345678902"
        )
        from decimal import Decimal
        assert r["amount"] == Decimal("500"), f"Got {r['amount']}"
        assert r["confidence_scores"]["amount"] == "high"

    def test_phonepe_utr_not_mistaken_for_amount(self):
        """PhonePe: 12-digit UTR must never be returned as the amount."""
        r = self._parse(
            "PhonePe\nPaid to Merchant\n₹ 500\nUTR 412345678906\nCompleted"
        )
        from decimal import Decimal
        assert r["amount"] == Decimal("500"), f"Got {r['amount']}"
        # Verify the UTR is extracted separately, not as amount
        assert r["utr_number"] == "412345678906"

    def test_phonepe_amount_via_contextual_label_no_symbol(self):
        """
        PhonePe: amount appears after a contextual label with no currency symbol.
        This covers receipts where Tesseract drops or completely garbles ₹.
        The 'Paid' label is enough to anchor extraction at high confidence.
        """
        r = self._parse(
            "Google Pay\nPaid to Zomato\nPaid\n349.00\nCompleted\n412345678905"
        )
        from decimal import Decimal
        assert r["amount"] == Decimal("349.00"), f"Got {r['amount']}"
        assert r["confidence_scores"]["amount"] == "high"

    def test_phonepe_percent_sign_not_treated_as_rupee(self):
        """
        Design-explicit test: '%349.00' (bare percent sign before number) must
        NOT extract 349.00 as an amount, because '%' is intentionally excluded
        from the currency marker set to avoid false positives from battery/
        percentage values in non-payment screenshots.
        The amount must be None since there is no label or confirmed symbol.
        """
        r = self._parse(
            "Google Pay\nPaid to Zomato\n%349.00\nCompleted\n412345678905"
        )
        # No confirmed label (only 'Paid to', not an amount-label).
        # 'Paid to' is a *merchant* label, not an amount label.
        # So the amount cannot be anchored and must be None.
        assert r["amount"] is None, (
            f"Got {r['amount']} — '%' should not be treated as ₹ currency symbol "
            "to avoid false positives from battery/percentage text."
        )

    def test_phonepe_lone_rupee_symbol_on_own_line(self):
        """PhonePe: currency symbol on its own line, amount on the next line."""
        r = self._parse(
            "Google Pay\nPaid to\nStarbucks\n₹\n450\nCompleted\nUTR: 412345678907"
        )
        from decimal import Decimal
        assert r["amount"] == Decimal("450"), f"Got {r['amount']}"
        assert r["confidence_scores"]["amount"] == "high"

    # -----------------------------------------------------------------------
    # Paytm layouts
    # -----------------------------------------------------------------------

    def test_paytm_amount_paid_label_next_line_rs(self):
        """Paytm: 'Amount Paid' label on its own line; 'Rs. 1,250' on next."""
        r = self._parse(
            "Paytm\nAmount Paid\nRs. 1,250\nTransaction Successful\n"
            "To: merchant@paytm\nTransaction ID: 412345678902"
        )
        from decimal import Decimal
        assert r["amount"] == Decimal("1250"), f"Got {r['amount']}"
        assert r["confidence_scores"]["amount"] == "high"

    def test_paytm_transaction_amount_inr(self):
        """Paytm: 'Transaction Amount' label with INR prefix."""
        r = self._parse(
            "Paytm\nTransaction Amount\nINR 2,000.00\nStatus: Success"
        )
        from decimal import Decimal
        assert r["amount"] == Decimal("2000.00"), f"Got {r['amount']}"
        assert r["confidence_scores"]["amount"] == "high"

    def test_paytm_you_paid_label_rupee_inline(self):
        """Paytm: 'You Paid ₹1,999' — label and symbol on same line."""
        r = self._parse(
            "Paytm\nYou Paid\n₹1,999\nTo: Airtel@paytm\nSuccess\n"
            "Transaction ID: 412345678912"
        )
        from decimal import Decimal
        assert r["amount"] == Decimal("1999"), f"Got {r['amount']}"
        assert r["confidence_scores"]["amount"] == "high"

    def test_paytm_amount_paid_colon_inline(self):
        """Paytm/CRED: 'Amount Paid: ₹ 5,000' all on one line."""
        r = self._parse("CRED\nAmount Paid: ₹ 5,000\nTransaction Successful")
        from decimal import Decimal
        assert r["amount"] == Decimal("5000"), f"Got {r['amount']}"
        assert r["confidence_scores"]["amount"] == "high"

    def test_paytm_rs_without_period(self):
        """Paytm: 'Rs 450' — Rs without period."""
        r = self._parse(
            "Paytm\nAmount Paid\nRs 450\nPayment Successful\n"
            "Transaction ID: 412345678915"
        )
        from decimal import Decimal
        assert r["amount"] == Decimal("450"), f"Got {r['amount']}"
        assert r["confidence_scores"]["amount"] == "high"

    # -----------------------------------------------------------------------
    # BHIM layouts
    # -----------------------------------------------------------------------

    def test_bhim_debited_bare_decimal(self):
        """BHIM: 'Debited' on its own line; amount on next line as bare decimal."""
        r = self._parse(
            "BHIM UPI\nDebited\n750.00\nTransaction ID: 412345678903\n"
            "To: 9876543210@upi\nDate: 13 Nov 2026"
        )
        from decimal import Decimal
        assert r["amount"] == Decimal("750.00"), f"Got {r['amount']}"
        assert r["confidence_scores"]["amount"] == "high"

    def test_bhim_you_have_paid_rs_inline(self):
        """BHIM: 'You have paid Rs 500 to …' all on one line."""
        r = self._parse(
            "BHIM\nYou have paid Rs 500 to\nSomeone\nUTR 412345678904"
        )
        from decimal import Decimal
        assert r["amount"] == Decimal("500"), f"Got {r['amount']}"
        assert r["confidence_scores"]["amount"] == "high"

    def test_bhim_amount_debited_rs_inline(self):
        """BHIM: 'Amount Debited Rs.1,750.50' — combined label+symbol inline."""
        r = self._parse(
            "BHIM UPI\nAmount Debited Rs.1,750.50\nTo upi@sbi\n"
            "Date 13 Nov 2026\nUTR 412345678913"
        )
        from decimal import Decimal
        assert r["amount"] == Decimal("1750.50"), f"Got {r['amount']}"
        assert r["confidence_scores"]["amount"] == "high"

    def test_bhim_inr_prefix_no_comma(self):
        """BHIM: 'Amount INR 1250.00' — INR prefix, no comma thousands-sep."""
        r = self._parse(
            "BHIM\nAmount INR 1250.00\nDate 13 Nov 2026\nUTR 412345678911"
        )
        from decimal import Decimal
        assert r["amount"] == Decimal("1250.00"), f"Got {r['amount']}"
        assert r["confidence_scores"]["amount"] == "high"

    # -----------------------------------------------------------------------
    # Safety rules — amounts that must NOT be extracted
    # -----------------------------------------------------------------------

    def test_12_digit_utr_never_returned_as_amount(self):
        """A 12-digit UTR must not be returned as the transaction amount."""
        r = self._parse(
            "BHIM\nTransaction complete\nUTR 412345678908\nTo: merchant@upi"
        )
        # No actual amount in this receipt
        assert r["amount"] is None, f"Got {r['amount']} — UTR was mistaken for amount"

    def test_4_digit_year_never_returned_as_amount(self):
        """A 4-digit plain integer (e.g. a year) must not be returned as amount."""
        r = self._parse("BHIM\n2026\nTransaction complete\nUTR 412345678908")
        assert r["amount"] is None, f"Got {r['amount']} — year was mistaken for amount"

    def test_10_digit_phone_never_returned_as_amount(self):
        """10-digit phone number must not be returned as the amount."""
        r = self._parse(
            "PhonePe\nSent to 9876543210\n₹ 200\nCompleted\nUTR 412345678914"
        )
        from decimal import Decimal
        # Only ₹ 200 should be extracted, NOT 9876543210
        assert r["amount"] == Decimal("200"), f"Got {r['amount']}"

    def test_no_amount_in_receipt_returns_null(self):
        """When no recognisable amount exists, amount must be None — no fabrication."""
        r = self._parse(
            "PhonePe\nPayment Successful\nUTR: 412345678909\nTo: someone@ybl"
        )
        assert r["amount"] is None
        assert r["confidence_scores"]["amount"] == "not_detected"
        assert any("amount" in w.lower() for w in r["warning_messages"])

    # -----------------------------------------------------------------------
    # OCR noise variants
    # -----------------------------------------------------------------------

    def test_rs_large_amount_with_comma(self):
        """Rs 10,000 — 5-digit amount with thousands comma."""
        r = self._parse(
            "Google Pay\nRs 10,000\nPaid to Merchant\nCompleted\nUTR: 412345678910"
        )
        from decimal import Decimal
        assert r["amount"] == Decimal("10000"), f"Got {r['amount']}"
        assert r["confidence_scores"]["amount"] == "high"


    # -----------------------------------------------------------------------
    # Words cross-validation regression tests (Paytm ₹1,655.50 OCR failure)
    # -----------------------------------------------------------------------

    def test_paytm_rupee_read_as_digit_7_corrected_by_words(self):
        """
        Regression: Tesseract reads ₹1,655.50 as '71,655.50 @' (₹ → '7').
        Paytm's receipt format has NO 'Rupees' word — the clause is:
        'One Thousand Six Hundred Fifty Five and Fifty Paise Only'.

        Pass E extracts 71655.50 (wrong numeric).
        Words cross-validator detects mismatch → returns 1655.50 as
        needs_review with an explicit OCR-noise warning.
        The corrupted 71655.50 must NEVER be returned.
        """
        from decimal import Decimal
        ocr_text = (
            "PAYTM\nPayment Successful\n\n71,655.50 @\n\n"
            "One Thousand Six Hundred Fifty Five and Fifty Paise Only\n\n"
            "Paid to\nSomeShop Pvt Ltd\n\nTransaction ID\n412345678901\n\n"
            "13 Nov 2026, 03:30 PM"
        )
        r = self._parse(ocr_text)
        # Must NOT return the corrupted 71655.50
        assert r["amount"] != Decimal("71655.50"), (
            "Corrupted numeric value 71655.50 was returned — words cross-validation failed"
        )
        # Must return the correct words-based value (1655.5 == 1655.50 in Decimal)
        assert r["amount"] in (Decimal("1655.50"), Decimal("1655.5")), (
            f"Expected 1655.50 from words cross-validation, got {r['amount']}"
        )
        # Must be needs_review (not high, not null)
        assert r["confidence_scores"]["amount"] == "needs_review", (
            f"Expected needs_review confidence, got {r['confidence_scores']['amount']}"
        )
        # Must have an explicit OCR-noise warning
        warnings_text = " ".join(r["warning_messages"])
        assert (
            "OCR noise" in warnings_text
            or "written words" in warnings_text
            or "mismatch" in warnings_text.lower()
        ), f"Expected OCR-noise warning, got: {r['warning_messages']}"

    def test_paytm_words_and_numeric_agree_gives_high_confidence(self):
        """
        When ₹1,655.50 is read correctly AND words say 1655.50 → high confidence.
        No OCR-noise warning should be present.
        """
        from decimal import Decimal
        ocr_text = (
            "PAYTM\nPayment Successful\n₹ 1,655.50\n"
            "One Thousand Six Hundred Fifty Five and Fifty Paise Only\n"
            "Paid to\nShop\nTransaction ID\n412345678901"
        )
        r = self._parse(ocr_text)
        assert r["amount"] in (Decimal("1655.50"), Decimal("1655.5")), (
            f"Got {r['amount']}"
        )
        assert r["confidence_scores"]["amount"] == "high", (
            f"Expected high confidence when numeric+words agree, "
            f"got {r['confidence_scores']['amount']}"
        )
        # No OCR-noise warning should be present
        assert not any("OCR noise" in w for w in r["warning_messages"]), (
            f"Unexpected OCR-noise warning: {r['warning_messages']}"
        )

    def test_words_only_no_numeric_gives_needs_review(self):
        """
        When only words are present (no numeric amount extracted), return
        words amount as needs_review — not high confidence.
        Paytm/BHIM format: no 'Rupees' word in clause.
        """
        from decimal import Decimal
        ocr_text = (
            "PAYTM\nPayment Successful\n"
            "One Thousand Two Hundred Fifty and Zero Paise Only\n"
            "Paid to\nMerchant\nTransaction ID\n412345678901"
        )
        r = self._parse(ocr_text)
        assert r["amount"] == Decimal("1250"), (
            f"Expected 1250 from words, got {r['amount']}"
        )
        assert r["confidence_scores"]["amount"] == "needs_review", (
            f"Expected needs_review, got {r['confidence_scores']['amount']}"
        )
        assert any("written words" in w for w in r["warning_messages"]), (
            f"Expected 'written words' warning, got: {r['warning_messages']}"
        )

    def test_paytm_with_rupees_word_format_a(self):
        """
        Format A: 'N Rupees and N Paise Only' — still handled correctly
        after the dual-pattern refactor.
        """
        from decimal import Decimal
        ocr_text = (
            "PAYTM\nPayment Successful\n\n71,655.50 @\n\n"
            "One Thousand Six Hundred Fifty Five Rupees and Fifty Paise Only\n\n"
            "Paid to\nSomeShop Pvt Ltd\n\nTransaction ID\n412345678901"
        )
        r = self._parse(ocr_text)
        assert r["amount"] in (Decimal("1655.50"), Decimal("1655.5")), (
            f"Format A regression: got {r['amount']}"
        )
        assert r["confidence_scores"]["amount"] == "needs_review"

    def test_bhim_words_only_no_numeric(self):
        """
        BHIM receipt where the numeric is completely missing from OCR output
        but words are present without 'Rupees' word.
        Returns words amount as needs_review.
        """
        from decimal import Decimal
        ocr_text = (
            "BHIM UPI\nTransaction Successful\n"
            "Seven Hundred Fifty and Zero Paise Only\n"
            "To: merchant@upi\nUTR 412345678903"
        )
        r = self._parse(ocr_text)
        assert r["amount"] == Decimal("750"), (
            f"Expected 750 from BHIM words-only, got {r['amount']}"
        )
        assert r["confidence_scores"]["amount"] == "needs_review"

    def test_phonepe_flow_payee_amount_no_symbol(self):
        """
        PhonePe receipt where rupee symbol is omitted by OCR:
        Paid to -> Swiggy -> 349.00
        Must reliably extract 349.00 as the amount and Swiggy as the merchant.
        """
        from decimal import Decimal
        ocr_text = (
            "PhonePe\n"
            "Transaction Successful\n"
            "Paid to\n"
            "Swiggy\n"
            "349.00\n"
            "Debited from: State Bank of India - 1234\n"
            "UTR: 432109876543\n"
            "04:25 PM on 12 Nov 2026"
        )
        r = self._parse(ocr_text)
        assert r["amount"] == Decimal("349.00"), f"Expected 349.00, got {r['amount']}"
        assert r["merchant_name"] == "Swiggy", f"Expected Swiggy, got {r['merchant_name']}"
        assert r["utr_number"] == "432109876543"
        assert r["payment_app"] == "PhonePe"
        assert r["payment_status"] == "successful"

    def test_supermoney_app_and_flow_extraction(self):
        """
        SuperMoney receipt layout:
        'super.money' app identifier, 'sent to' merchant, and decimal amount.
        """
        from decimal import Decimal
        ocr_text = (
            "super.money\n"
            "Payment Successful\n"
            "sent to\n"
            "Zomato Limited\n"
            "520.00\n"
            "UPI ID: zomato@hdfcbank\n"
            "Transaction ID: 412345678999\n"
            "Date: 13 Nov 2026, 01:15 PM"
        )
        r = self._parse(ocr_text)
        assert r["payment_app"] == "SuperMoney"
        assert r["amount"] == Decimal("520.00"), f"Expected 520.00, got {r['amount']}"
        assert r["merchant_name"] == "Zomato Limited"
        assert r["payee_vpa"] == "zomato@hdfcbank"
        assert r["utr_number"] == "412345678999"
        assert r["transaction_date"] == "2026-11-13"

    def test_bhim_merged_words_token_correction(self):
        """
        BHIM receipt where OCR merged words into 'Fiftyand':
        'Seven Hundred Fiftyand Zero Paise Only'.
        Normalized and correctly extracted as 750.
        """
        from decimal import Decimal
        ocr_text = (
            "BHIM UPI\n"
            "Transaction Successful\n"
            "Paid to\n"
            "Ramesh Kumar\n"
            "ramesh@upi\n"
            "8750.00\n"
            "Seven Hundred Fiftyand Zero Paise Only\n"
            "UPI Ref No: 412345678903\n"
            "Date: 13 Nov 2026"
        )
        r = self._parse(ocr_text)
        assert r["payment_app"] == "BHIM"
        assert r["amount"] in (Decimal("750.00"), Decimal("750")), f"Expected 750 from words, got {r['amount']}"
        assert r["confidence_scores"]["amount"] == "needs_review"
        assert any("OCR noise detected" in w for w in r["warning_messages"])
        assert r["merchant_name"] == "Ramesh Kumar"
        assert r["utr_number"] == "412345678903"

    def test_generic_bank_receipt_debited_inr(self):
        """
        Generic Indian Bank transaction receipt:
        'Your A/c XXXX1234 Debited by INR 1,250.00 on 13-Nov-2026'
        """
        from decimal import Decimal
        ocr_text = (
            "HDFC Bank\n"
            "Payment Alert\n"
            "Your A/c Ending in 1234 Debited by INR 1,250.00 on 13-Nov-2026\n"
            "To: Merchant Services\n"
            "Ref: 412345678920\n"
            "Transaction Successful"
        )
        r = self._parse(ocr_text)
        assert r["amount"] == Decimal("1250.00")
        assert r["confidence_scores"]["amount"] == "high"
        assert r["utr_number"] == "412345678920"
        assert r["payment_status"] == "successful"

    def test_supermoney_failed_status_and_app_identification(self):
        """
        SuperMoney failed transaction receipt gives proper status and warnings.
        """
        ocr_text = (
            "super.money\n"
            "Payment Failed\n"
            "Sent to\n"
            "Flipkart Internet Pvt Ltd\n"
            "₹ 1,999.00\n"
            "Ref No: 412345678930"
        )
        r = self._parse(ocr_text)
        assert r["payment_app"] == "SuperMoney"
        assert r["payment_status"] == "failed"
        assert any("FAILED" in w for w in r["warning_messages"])


class TestRealScreenshotReceiptFixtures:
    """
    Dedicated regression test suite verifying real-world payment receipt screenshots
    for PhonePe, Google Pay, and Paytm directly with Tesseract OCR and glyph morphological analysis.
    """

    def test_real_phonepe_fixture_image(self, db_session, scanner_user):
        import os
        from app.services.screenshot_scanner_service import ScreenshotScannerService
        fixture_path = os.path.join(
            "backend", "tests", "fixtures", "payment_receipts", "phonepe",
            "WhatsApp Image 2026-11-12 at 7.53.06 PM.jpeg"
        )
        if not os.path.exists(fixture_path) or not ScreenshotScannerService.is_tesseract_available():
            pytest.skip("PhonePe fixture image or Tesseract binary unavailable.")

        with open(fixture_path, "rb") as f:
            file_bytes = f.read()

        res = ScreenshotScannerService.extract_from_image(
            db_session, scanner_user.id, file_bytes, "phonepe.jpeg", "image/jpeg"
        )

        assert res.payment_app == "PhonePe"
        assert res.merchant_name == "ZOMATO LIMITED"
        assert res.amount == Decimal("144.65")
        assert res.utr_number == "253867727790"
        assert res.payee_vpa == "zomato-order@ptybl"
        assert res.payment_status == "successful"
        assert res.suggested_category == "food_dining"
        assert res.overall_confidence == "high"

    def test_real_google_pay_fixture_image(self, db_session, scanner_user):
        import os
        from app.services.screenshot_scanner_service import ScreenshotScannerService
        fixture_path = os.path.join(
            "backend", "tests", "fixtures", "payment_receipts", "google_pay",
            "WhatsApp Image 2026-11-13 at 7.46.57 PM.jpeg"
        )
        if not os.path.exists(fixture_path) or not ScreenshotScannerService.is_tesseract_available():
            pytest.skip("Google Pay fixture image or Tesseract binary unavailable.")

        with open(fixture_path, "rb") as f:
            file_bytes = f.read()

        res = ScreenshotScannerService.extract_from_image(
            db_session, scanner_user.id, file_bytes, "gpay.jpeg", "image/jpeg"
        )

        assert res.payment_app == "Google Pay"
        # Bug C verification: merchant extracted cleanly without 294.56 or Pay via Razorpay
        assert res.merchant_name == "ZOMATO LTD"
        # Bug A & B verification: rupee symbol verified via glyph morphology, recovered as 94.56
        assert res.amount == Decimal("94.56")
        assert res.confidence_scores["amount"] == "needs_review"
        assert res.payment_status == "successful"
        assert res.transaction_date == "2026-10-19"
        assert res.suggested_category == "food_dining"
        assert any("Rupee symbol was misrecognized" in w for w in res.warning_messages)

    def test_real_paytm_fixture_image_1(self, db_session, scanner_user):
        import os
        from app.services.screenshot_scanner_service import ScreenshotScannerService
        fixture_path = os.path.join(
            "backend", "tests", "fixtures", "payment_receipts", "paytm",
            "WhatsApp Image 2026-11-12 at 7.26.48 PM.jpeg"
        )
        if not os.path.exists(fixture_path) or not ScreenshotScannerService.is_tesseract_available():
            pytest.skip("Paytm fixture image 1 or Tesseract binary unavailable.")

        with open(fixture_path, "rb") as f:
            file_bytes = f.read()

        res = ScreenshotScannerService.extract_from_image(
            db_session, scanner_user.id, file_bytes, "paytm1.jpeg", "image/jpeg"
        )

        assert res.payment_app == "Paytm"
        assert res.merchant_name == "District Dining"
        assert res.amount == Decimal("1655.50")
        assert res.payee_vpa == "district.dining@hdfcbank"
        assert res.utr_number == "318770018921"
        assert res.payment_status == "successful"
        assert res.suggested_category == "food_dining"

    def test_real_paytm_fixture_image_2(self, db_session, scanner_user):
        import os
        from app.services.screenshot_scanner_service import ScreenshotScannerService
        fixture_path = os.path.join(
            "backend", "tests", "fixtures", "payment_receipts", "paytm",
            "WhatsApp Image 2026-11-13 at 8.02.19 PM.jpeg"
        )
        if not os.path.exists(fixture_path) or not ScreenshotScannerService.is_tesseract_available():
            pytest.skip("Paytm fixture image 2 or Tesseract binary unavailable.")

        with open(fixture_path, "rb") as f:
            file_bytes = f.read()

        res = ScreenshotScannerService.extract_from_image(
            db_session, scanner_user.id, file_bytes, "paytm2.jpeg", "image/jpeg"
        )

        assert res.payment_app == "Paytm"
        assert res.merchant_name == "Electrical And Electronics Engg Association"
        assert res.amount == Decimal("899")
        assert res.payee_vpa == "elec9945471@barodampay"
        assert res.utr_number == "318519627404"
        assert res.payment_status == "successful"
        assert res.suggested_category == "shopping"
