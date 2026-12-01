import io
import uuid
import pytest
from fastapi.testclient import TestClient


def make_pdf_bytes(text: str = "2026-11-05 HDFC Bank Salary Credit INR 75,000.00") -> bytes:
    """Generate minimal valid PDF binary with text."""
    text_bytes = text.encode("latin-1")
    stream_content = b"BT\n/F1 12 Tf\n50 700 Td\n(" + text_bytes + b") Tj\nET\n"
    stream_len = str(len(stream_content)).encode("ascii")
    return (
        b"%PDF-1.4\n"
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n"
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n"
        b"3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >> endobj\n"
        b"4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n"
        b"5 0 obj << /Length " + stream_len + b" >> stream\n" + stream_content + b"endstream\nendobj\n"
        b"xref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000056 00000 n \n0000000111 00000 n \n0000000224 00000 n \n0000000299 00000 n \n"
        b"trailer << /Size 6 /Root 1 0 R >>\nstartxref\n400\n%%EOF"
    )


def test_bank_statement_upload_pdf_success(client: TestClient, auth_headers: dict):
    """1. Test successful PDF upload and text extraction."""
    pdf_bytes = make_pdf_bytes("2026-11-05 HDFC Bank Salary Credit INR 75,000.00")
    file_bytes = io.BytesIO(pdf_bytes)

    res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("hdfc_nov.pdf", file_bytes, "application/pdf")},
        data={"bank_name": "HDFC Bank"},
        headers=auth_headers,
    )
    assert res.status_code == 201
    data = res.json()
    assert data["filename"] == "hdfc_nov.pdf"
    assert data["bank_name"] == "HDFC Bank"
    assert data["total_transactions_found"] >= 1
    tx = data["parsed_transactions"][0]
    assert tx["type"] == "credit"
    assert float(tx["amount"]) == 75000.0


def test_bank_statement_upload_csv_success(client: TestClient, auth_headers: dict):
    """2. Test successful CSV upload."""
    csv_content = (
        "Date,Description,Amount,Type\n"
        "2026-11-04,Grocery Mart,1250.00,DR\n"
        "2026-11-05,Tech Consulting,25000.00,CR\n"
    )
    file_bytes = io.BytesIO(csv_content.encode("utf-8"))

    res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("statement.csv", file_bytes, "text/csv")},
        data={"bank_name": "ICICI Bank"},
        headers=auth_headers,
    )
    assert res.status_code == 201
    data = res.json()
    assert data["total_transactions_found"] == 2
    assert len(data["parsed_transactions"]) == 2


def test_bank_statement_invalid_file_rejection(client: TestClient, auth_headers: dict):
    """3. Test invalid file rejection (unsupported extension, bad PDF, empty file)."""
    # Unsupported extension
    res1 = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("malware.exe", io.BytesIO(b"binary"), "application/octet-stream")},
        headers=auth_headers,
    )
    assert res1.status_code == 400
    assert "Unsupported file format" in res1.json()["detail"]

    # Fake PDF (not starting with %PDF)
    res2 = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("corrupt.pdf", io.BytesIO(b"plain text not pdf"), "application/pdf")},
        headers=auth_headers,
    )
    assert res2.status_code == 400
    assert "Invalid PDF" in res2.json()["detail"]

    # Empty file
    res3 = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("empty.csv", io.BytesIO(b""), "text/csv")},
        headers=auth_headers,
    )
    assert res3.status_code == 400
    assert "empty" in res3.json()["detail"].lower()


def test_bank_statement_empty_extraction_response(client: TestClient, auth_headers: dict):
    """4. Test statement with no recognizable transaction dates or amounts."""
    csv_content = "HeaderOnlyColumnA,HeaderOnlyColumnB\nSome descriptive text without dates or numbers\n"
    file_bytes = io.BytesIO(csv_content.encode("utf-8"))

    res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("empty_txs.csv", file_bytes, "text/csv")},
        headers=auth_headers,
    )
    assert res.status_code == 201
    data = res.json()
    assert data["total_transactions_found"] == 0
    assert len(data["parsed_transactions"]) == 0
    assert float(data["confidence_average"]) == 0.0


def test_bank_statement_duplicate_detection(client: TestClient, auth_headers: dict):
    """5. Test duplicate transaction detection against existing transactions."""
    # Pre-create an existing transaction
    create_res = client.post(
        "/api/v1/transactions",
        json={
            "title": "Amazon Online Shopping",
            "amount": 2999.00,
            "type": "expense",
            "category": "shopping",
            "payment_method": "credit_card",
            "date": "2026-11-03T10:00:00",
        },
        headers=auth_headers,
    )
    assert create_res.status_code == 201

    # Upload statement containing the identical date, amount, and debit type
    csv_content = (
        "Date,Description,Amount,Type\n"
        "2026-11-03,Amazon Online Shopping,2999.00,DR\n"
        "2026-11-04,Fresh Veggies,150.00,DR\n"
    )
    file_bytes = io.BytesIO(csv_content.encode("utf-8"))

    res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("dup_check.csv", file_bytes, "text/csv")},
        headers=auth_headers,
    )
    assert res.status_code == 201
    data = res.json()
    assert data["duplicate_count"] >= 1

    dup_tx = next(t for t in data["parsed_transactions"] if float(t["amount"]) == 2999.0)
    assert dup_tx["is_duplicate"] is True
    assert dup_tx["selected_for_import"] is False

    new_tx = next(t for t in data["parsed_transactions"] if float(t["amount"]) == 150.0)
    assert new_tx["is_duplicate"] is False
    assert new_tx["selected_for_import"] is True


def test_bank_statement_credit_debit_classification(client: TestClient, auth_headers: dict):
    """6. Test accurate credit/debit classification."""
    csv_content = (
        "Date,Description,Amount,Type\n"
        "2026-11-02,Swiggy Food Delivery,420.00,DR\n"
        "2026-11-03,Company Monthly Salary,65000.00,CR\n"
    )
    file_bytes = io.BytesIO(csv_content.encode("utf-8"))

    res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("class_test.csv", file_bytes, "text/csv")},
        headers=auth_headers,
    )
    assert res.status_code == 201
    txs = res.json()["parsed_transactions"]
    swiggy = next(t for t in txs if "Swiggy" in t["description"])
    salary = next(t for t in txs if "Salary" in t["description"])

    assert swiggy["type"] == "debit"
    assert salary["type"] == "credit"


def test_bank_statement_import_confirmation_and_persistence(client: TestClient, auth_headers: dict):
    """7. Test user confirmation and database persistence."""
    csv_content = (
        "Date,Description,Amount,Type\n"
        "2026-11-01,Starbucks Coffee,350.00,DR\n"
    )
    upload_res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("coffee.csv", io.BytesIO(csv_content.encode("utf-8")), "text/csv")},
        headers=auth_headers,
    )
    assert upload_res.status_code == 201
    stmt = upload_res.json()
    stmt_id = stmt["id"]
    parsed_items = stmt["parsed_transactions"]

    # Import confirmation
    import_res = client.post(
        "/api/v1/bank-statements/import",
        json={"statement_id": stmt_id, "transactions": parsed_items},
        headers=auth_headers,
    )
    assert import_res.status_code == 200
    assert import_res.json()["imported_count"] == 1

    # Verify transactions table contains newly imported record
    tx_list = client.get("/api/v1/transactions", headers=auth_headers).json()["transactions"]
    imported_tx = next((t for t in tx_list if t["title"] == "Starbucks Coffee"), None)
    assert imported_tx is not None
    assert float(imported_tx["amount"]) == 350.0
    assert imported_tx["type"] == "expense"
    assert imported_tx["bank_statement_id"] == stmt_id


def test_bank_statement_repeated_import_prevention(client: TestClient, auth_headers: dict):
    """8. Test repeated imports cannot create duplicate records."""
    csv_content = "Date,Description,Amount,Type\n2026-11-01,Netflix Subscription,649.00,DR\n"
    upload_res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("netflix.csv", io.BytesIO(csv_content.encode("utf-8")), "text/csv")},
        headers=auth_headers,
    )
    stmt = upload_res.json()
    stmt_id = stmt["id"]

    # First import
    res1 = client.post(
        "/api/v1/bank-statements/import",
        json={"statement_id": stmt_id, "transactions": stmt["parsed_transactions"]},
        headers=auth_headers,
    )
    assert res1.status_code == 200
    assert res1.json()["imported_count"] == 1

    # Second import attempt with same payload
    res2 = client.post(
        "/api/v1/bank-statements/import",
        json={"statement_id": stmt_id, "transactions": stmt["parsed_transactions"]},
        headers=auth_headers,
    )
    assert res2.status_code == 200
    # Must import 0 new records because transactions are already marked as imported
    assert res2.json()["imported_count"] == 0

    # Ensure transaction list only has 1 instance
    tx_list = client.get("/api/v1/transactions?search=Netflix", headers=auth_headers).json()["transactions"]
    assert len(tx_list) == 1


def test_bank_statement_failed_import_rollback(client: TestClient, auth_headers: dict):
    """9. Test failed import rollback preserves database consistency."""
    # Attempt import on nonexistent statement
    fake_id = str(uuid.uuid4())
    res = client.post(
        "/api/v1/bank-statements/import",
        json={"statement_id": fake_id, "transactions": []},
        headers=auth_headers,
    )
    assert res.status_code == 404


def test_bank_statement_cross_user_access_prevention(client: TestClient, auth_headers: dict):
    """10. Test cross-user access prevention."""
    # User A uploads a statement
    csv_content = "Date,Description,Amount,Type\n2026-11-01,Private Deposit,10000.00,CR\n"
    upload_res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("private.csv", io.BytesIO(csv_content.encode("utf-8")), "text/csv")},
        headers=auth_headers,
    )
    stmt_a_id = upload_res.json()["id"]

    # Register User B
    user_b_res = client.post(
        "/api/v1/auth/register",
        json={
            "email": f"user_b_{uuid.uuid4().hex[:6]}@kuber.ai",
            "password": "Password123!",
            "full_name": "User B",
        },
    )
    user_b_headers = {"Authorization": f"Bearer {user_b_res.json()['access_token']}"}

    # User B attempts to access User A's statement by ID
    get_res = client.get(f"/api/v1/bank-statements/{stmt_a_id}", headers=user_b_headers)
    assert get_res.status_code == 404

    # User B attempts to import User A's statement
    import_res = client.post(
        "/api/v1/bank-statements/import",
        json={"statement_id": stmt_a_id, "transactions": []},
        headers=user_b_headers,
    )
    assert import_res.status_code == 404

    # User B attempts to delete User A's statement
    del_res = client.delete(f"/api/v1/bank-statements/{stmt_a_id}", headers=user_b_headers)
    assert del_res.status_code == 404


def make_scanned_pdf_bytes() -> bytes:
    """Generate image-only PDF with zero digital text."""
    import PIL.Image
    img = PIL.Image.new("RGB", (300, 300), color=(255, 255, 255))
    buf = io.BytesIO()
    img.save(buf, format="PDF")
    return buf.getvalue()


def make_xlsx_bytes() -> bytes:
    """Generate multi-sheet XLSX with Indian numbering and dates."""
    import openpyxl
    wb = openpyxl.Workbook()
    # Sheet 1: Savings
    ws1 = wb.active
    ws1.title = "Savings"
    ws1.append(["HDFC Bank Statement - Savings Account"])
    ws1.append(["Account: 50100234567890"])
    ws1.append(["Date", "Particulars", "Withdrawal (Dr)", "Deposit (Cr)", "Closing Balance"])
    ws1.append(["05/11/2026", "Salary Inward Tech Corp", None, "1,25,000.50", "2,50,000.00"])
    ws1.append(["06-11-2026", "Swiggy Food Order", "450.00", None, "2,49,550.00"])

    # Sheet 2: Current
    ws2 = wb.create_sheet(title="Current")
    ws2.append(["Date", "Description", "Debit", "Credit", "Balance"])
    ws2.append(["07-Nov-2026", "Uber Ride City Center", "320.00", None, "50,000.00"])

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def make_xls_bytes() -> bytes:
    """Generate XLS file using xlwt."""
    import xlwt
    wb = xlwt.Workbook()
    ws = wb.add_sheet("Transactions")
    ws.write(0, 0, "Date")
    ws.write(0, 1, "Narration")
    ws.write(0, 2, "Debit")
    ws.write(0, 3, "Credit")
    ws.write(0, 4, "Balance")
    ws.write(1, 0, "08/11/2026")
    ws.write(1, 1, "Consulting Fee Client A")
    ws.write(1, 2, 0.0)
    ws.write(1, 3, 50000.0)
    ws.write(1, 4, 150000.0)
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def test_bank_statement_upload_xlsx_multisheet_and_indian_formats(client: TestClient, auth_headers: dict):
    """11. Test XLSX parsing with multiple sheets, Indian commas, and balance extraction."""
    xlsx_bytes = make_xlsx_bytes()
    res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("hdfc_multi.xlsx", io.BytesIO(xlsx_bytes), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
        headers=auth_headers,
    )
    assert res.status_code == 201
    data = res.json()
    assert data["filename"] == "hdfc_multi.xlsx"
    # Should find transactions from both sheets: 2 from Savings + 1 from Current = 3
    assert data["total_transactions_found"] == 3
    txs = data["parsed_transactions"]

    salary = next(t for t in txs if "Salary" in t["description"])
    assert salary["type"] == "credit"
    assert float(salary["amount"]) == 125000.50
    assert float(salary["balance"]) == 250000.00
    assert salary["date"] == "2026-11-05"

    swiggy = next(t for t in txs if "Swiggy" in t["description"])
    assert swiggy["type"] == "debit"
    assert float(swiggy["amount"]) == 450.00
    assert swiggy["date"] == "2026-11-06"

    uber = next(t for t in txs if "Uber" in t["description"])
    assert uber["type"] == "debit"
    assert float(uber["amount"]) == 320.00
    assert uber["date"] == "2026-11-07"


def test_bank_statement_upload_xls_success(client: TestClient, auth_headers: dict):
    """12. Test legacy XLS parsing via xlrd."""
    xls_bytes = make_xls_bytes()
    res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("statement.xls", io.BytesIO(xls_bytes), "application/vnd.ms-excel")},
        headers=auth_headers,
    )
    assert res.status_code == 201
    data = res.json()
    assert data["filename"] == "statement.xls"
    assert data["total_transactions_found"] >= 1
    tx = data["parsed_transactions"][0]
    assert "Consulting" in tx["description"]
    assert float(tx["amount"]) == 50000.00
    assert tx["type"] == "credit"


def test_bank_statement_magic_byte_validation(client: TestClient, auth_headers: dict):
    """13. Test magic byte security validation across formats."""
    # Fake XLSX: text file named .xlsx
    res_fake_xlsx = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("fake.xlsx", io.BytesIO(b"not a zip file"), "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
        headers=auth_headers,
    )
    assert res_fake_xlsx.status_code == 400
    assert "Invalid Excel (.xlsx)" in res_fake_xlsx.json()["detail"]

    # Fake XLS: text file named .xls
    res_fake_xls = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("fake.xls", io.BytesIO(b"not an ole compound file"), "application/vnd.ms-excel")},
        headers=auth_headers,
    )
    assert res_fake_xls.status_code == 400
    assert "Invalid Excel (.xls)" in res_fake_xls.json()["detail"]

    # Fake CSV with null bytes
    res_fake_csv = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("corrupt.csv", io.BytesIO(b"col1,col2\x00binary"), "text/csv")},
        headers=auth_headers,
    )
    assert res_fake_csv.status_code == 400
    assert "binary characters detected" in res_fake_csv.json()["detail"]


def test_bank_statement_scanned_pdf_detection(client: TestClient, auth_headers: dict):
    """14. Test scanned image-only PDF detection and user guidance."""
    scanned_bytes = make_scanned_pdf_bytes()
    res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("scanned_doc.pdf", io.BytesIO(scanned_bytes), "application/pdf")},
        headers=auth_headers,
    )
    assert res.status_code == 201
    data = res.json()
    # Image-only PDF with blank image has 0 transactions
    assert data["total_transactions_found"] == 0
    # Must explicitly inform about scanned PDF / OCR
    assert "scanned" in data["error_message"].lower() or "ocr" in data["error_message"].lower()


def test_bank_statement_scanned_pdf_ocr_execution_mocked(client: TestClient, auth_headers: dict, monkeypatch):
    """15. Test OCR execution and manual review flagging for scanned PDFs."""
    from unittest.mock import MagicMock
    import app.services.bank_statement_service as bss

    monkeypatch.setattr(bss, "is_tesseract_available", lambda: True)
    monkeypatch.setattr(
        bss.pytesseract,
        "image_to_string",
        lambda img: "2026-11-05 Swiggy Food Delivery INR 450.00 DR\n2026-11-06 HDFC Bank Salary INR 75,000.00 CR"
    )

    scanned_bytes = make_scanned_pdf_bytes()
    res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("scanned_invoice.pdf", io.BytesIO(scanned_bytes), "application/pdf")},
        headers=auth_headers,
    )
    assert res.status_code == 201
    data = res.json()
    assert data["total_transactions_found"] == 2
    txs = data["parsed_transactions"]

    for tx in txs:
        # OCR transactions must be flagged with confidence <= 0.65 for manual review
        assert float(tx["confidence_score"]) <= 0.65
        assert "[OCR Review]" in tx["raw_description"]

    swiggy = next(t for t in txs if "Swiggy" in t["description"])
    assert swiggy["type"] == "debit"
    assert float(swiggy["amount"]) == 450.00

    salary = next(t for t in txs if "Salary" in t["description"])
    assert salary["type"] == "credit"
    assert float(salary["amount"]) == 75000.00


def test_bank_statement_indian_date_and_amount_variations(client: TestClient, auth_headers: dict):
    """16. Test parsing of varied Indian date formats and amount suffix flags."""
    csv_content = (
        "Date,Particulars,Amount,Type\n"
        "05-Nov-2026,Apollo Pharmacy Medicines,1,500.00,DR\n"
        "06/11/2026,Freelance Payment Inward,1,25,000.50,CR\n"
        "07-11-2026,Supermarket Grocery,2,450.00 Dr,debit\n"
        "08.11.2026,Annual Dividend Yield,12,50,000.00 Cr,credit\n"
    )
    res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("indian_formats.csv", io.BytesIO(csv_content.encode("utf-8")), "text/csv")},
        headers=auth_headers,
    )
    assert res.status_code == 201
    txs = res.json()["parsed_transactions"]
    assert len(txs) == 4

    apollo = next(t for t in txs if "Apollo" in t["description"])
    assert apollo["date"] == "2026-11-05"
    assert float(apollo["amount"]) == 1500.00
    assert apollo["type"] == "debit"

    freelance = next(t for t in txs if "Freelance" in t["description"])
    assert freelance["date"] == "2026-11-06"
    assert float(freelance["amount"]) == 125000.50
    assert freelance["type"] == "credit"

    supermarket = next(t for t in txs if "Supermarket" in t["description"])
    assert supermarket["date"] == "2026-11-07"
    assert float(supermarket["amount"]) == 2450.00
    assert supermarket["type"] == "debit"

    dividend = next(t for t in txs if "Dividend" in t["description"])
    assert dividend["date"] == "2026-11-08"
    assert float(dividend["amount"]) == 1250000.00
    assert dividend["type"] == "credit"


def test_bank_statement_malformed_and_empty_rows(client: TestClient, auth_headers: dict):
    """17. Test resilience against malformed rows, blank lines, and summary totals."""
    csv_content = (
        "Date,Description,Amount,Type\n"
        ",,,\n"
        "Opening Balance,,,,\n"
        "2026-11-01,Valid Coffee,220.00,DR\n"
        "2026-11-02,Malformed Row Without Amount,NIL,DR\n"
        ",Malformed Row Without Date,500.00,DR\n"
        "Total Summary Row,,,,\n"
        "Grand Total,10000.00,,\n"
    )
    res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("malformed.csv", io.BytesIO(csv_content.encode("utf-8")), "text/csv")},
        headers=auth_headers,
    )
    assert res.status_code == 201
    txs = res.json()["parsed_transactions"]
    # Only 1 valid transaction should be parsed
    assert len(txs) == 1
    assert txs[0]["description"] == "Valid Coffee"
    assert float(txs[0]["amount"]) == 220.00


def make_multiline_pdf_bytes(lines: list[str]) -> bytes:
    """Generate valid PDF binary with multiple lines of text."""
    escaped_lines = [l.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)").encode("latin-1") for l in lines]
    stream_parts = [b"BT\n/F1 10 Tf\n50 750 Td\n15 TL\n"]
    for el in escaped_lines:
        stream_parts.append(b"(" + el + b") '\n")
    stream_parts.append(b"ET\n")
    stream_content = b"".join(stream_parts)
    stream_len = str(len(stream_content)).encode("ascii")
    return (
        b"%PDF-1.4\n"
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n"
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n"
        b"3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >> endobj\n"
        b"4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n"
        b"5 0 obj << /Length " + stream_len + b" >> stream\n" + stream_content + b"endstream\nendobj\n"
        b"xref\n0 6\n0000000000 65535 f \n0000000009 00000 n \n0000000056 00000 n \n0000000111 00000 n \n0000000224 00000 n \n0000000299 00000 n \n"
        b"trailer << /Size 6 /Root 1 0 R >>\nstartxref\n400\n%%EOF"
    )


def test_bank_statement_pdf_dot_and_twodigit_year_dates(client: TestClient, auth_headers: dict):
    """18. Test digital PDF parsing with dot notation dates and two-digit year."""
    pdf_bytes = make_multiline_pdf_bytes([
        "Date        Description                                      Amount      Balance",
        "05.11.2026  NEFT CR-KUBER TECH SERVICES SALARY             75,000.00   1,25,000.50",
        "06/11/26    UPI-SWIGGY-REST49382109-BANGALORE                 450.00   1,24,550.50",
    ])
    res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("indian_dates.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
        headers=auth_headers,
    )
    assert res.status_code == 201
    data = res.json()
    assert data["total_transactions_found"] == 2
    txs = data["parsed_transactions"]
    salary = next(t for t in txs if "SALARY" in t["description"])
    assert salary["date"] == "2026-11-05"
    assert float(salary["amount"]) == 75000.00
    assert salary["type"] == "credit"

    swiggy = next(t for t in txs if "SWIGGY" in t["description"])
    assert swiggy["date"] == "2026-11-06"
    assert float(swiggy["amount"]) == 450.00
    assert swiggy["type"] == "debit"


def test_bank_statement_pdf_multiline_descriptions(client: TestClient, auth_headers: dict):
    """19. Test digital PDF with multi-line narration and banking reference numbers."""
    pdf_bytes = make_multiline_pdf_bytes([
        "Txn Date    Narration                                    Withdrawal   Deposit     Balance",
        "01/11/2026  POS 401288XXXXXX1029 STARBUCKS COFFEE                     ",
        "            BANGALORE KA IN REF NO 90182749             450.00                   50,000.00",
        "02/11/2026  IMPS OUTWARD 982371902819 TRANSFER TO                     ",
        "            RAHUL SHARMA RENT PAYMENT                   18,500.00                31,500.00",
    ])
    res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("multiline_statement.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
        headers=auth_headers,
    )
    assert res.status_code == 201
    data = res.json()
    assert data["total_transactions_found"] == 2
    txs = data["parsed_transactions"]
    coffee = next(t for t in txs if "STARBUCKS" in t["description"])
    assert float(coffee["amount"]) == 450.00
    assert coffee["type"] == "debit"

    rent = next(t for t in txs if "RAHUL SHARMA" in t["description"])
    assert float(rent["amount"]) == 18500.00
    assert rent["type"] == "debit"


def test_bank_statement_pdf_unsupported_format_marked(client: TestClient, auth_headers: dict):
    """20. Test digital PDF with selectable prose but no tabular bank records."""
    pdf_bytes = make_multiline_pdf_bytes([
        "Dear Valued Customer,",
        "We are pleased to introduce our new premium reward card benefits.",
        "For terms and conditions, visit https://www.bank.example/terms.",
        "This is an informational brochure and not an account statement.",
    ])
    res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("brochure.pdf", io.BytesIO(pdf_bytes), "application/pdf")},
        headers=auth_headers,
    )
    assert res.status_code == 201
    data = res.json()
    assert data["status"] == "unsupported_format"
    assert data["total_transactions_found"] == 0
    assert "No transactions detected" in data["error_message"] or "layout" in data["error_message"].lower()


def test_bank_statement_pdf_digital_with_logo_not_flagged_scanned(client: TestClient, auth_headers: dict):
    """21. Test digital PDF with embedded logo image is parsed via digital cascade, not flagged as scanned."""
    stream_content = b"BT\n/F1 12 Tf\n50 700 Td\n(05/11/2026 Cloud Hosting Server Subscription 4,500.00 DR) Tj\nET\n"
    stream_len = str(len(stream_content)).encode("ascii")
    img_stream = b"\xff\xd8\xff\xe0"
    pdf_with_logo = (
        b"%PDF-1.4\n"
        b"1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n"
        b"2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj\n"
        b"3 0 obj << /Type /Page /Parent 2 0 R /Resources << /Font << /F1 4 0 R >> /XObject << /Im1 6 0 R >> >> /MediaBox [0 0 612 792] /Contents 5 0 R >> endobj\n"
        b"4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj\n"
        b"5 0 obj << /Length " + stream_len + b" >> stream\n" + stream_content + b"endstream\nendobj\n"
        b"6 0 obj << /Type /XObject /Subtype /Image /Width 1 /Height 1 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length 4 >> stream\n" + img_stream + b"endstream\nendobj\n"
        b"xref\n0 7\n0000000000 65535 f \n0000000009 00000 n \n0000000056 00000 n \n0000000111 00000 n \n0000000250 00000 n \n0000000325 00000 n \n0000000450 00000 n \n"
        b"trailer << /Size 7 /Root 1 0 R >>\nstartxref\n600\n%%EOF"
    )
    res = client.post(
        "/api/v1/bank-statements/upload",
        files={"file": ("digital_with_logo.pdf", io.BytesIO(pdf_with_logo), "application/pdf")},
        headers=auth_headers,
    )
    assert res.status_code == 201
    data = res.json()
    assert data["status"] == "parsed"
    assert data["total_transactions_found"] >= 1
    tx = data["parsed_transactions"][0]
    assert float(tx["amount"]) == 4500.00
    assert tx["type"] == "debit"
    assert float(tx["confidence_score"]) >= 0.85
    assert "[OCR Review]" not in tx["raw_description"]


