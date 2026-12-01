import io
import os
import re
import csv
import uuid
import shutil
from datetime import datetime, date, timezone
from decimal import Decimal
from typing import List, Optional, Tuple, Any
from fastapi import UploadFile, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import select, and_

from app.models.bank_statement import BankStatement, ParsedBankTransaction
from app.models.transaction import Transaction
from app.schemas.bank_statement import ImportTransactionsRequest
from app.core.exceptions import NotFoundException
from app.core.logging import logger

try:
    import pypdf
except ImportError:
    pypdf = None

try:
    import openpyxl
except ImportError:
    openpyxl = None

try:
    import xlrd
except ImportError:
    xlrd = None

try:
    import PIL.Image
    import PIL.ImageEnhance
    import PIL.ImageOps
except ImportError:
    PIL = None

try:
    import pytesseract
except ImportError:
    pytesseract = None


MONTH_NAMES = {
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "may": 5, "jun": 6,
    "jul": 7, "aug": 8, "sep": 9, "oct": 10, "nov": 11, "dec": 12
}

CATEGORY_KEYWORDS = {
    "food_dining": ["swiggy", "zomato", "restaurant", "cafe", "starbucks", "mcdonalds", "burger", "pizza", "food", "dining", "eats"],
    "groceries": ["blinkit", "zepto", "instamart", "bigbasket", "supermarket", "dmart", "groceries", "spencer", "reliance fresh"],
    "transport": ["uber", "ola", "rapido", "metro", "fuel", "petrol", "diesel", "indian oil", "hpcl", "bpcl", "irctc", "railway"],
    "shopping": ["amazon", "flipkart", "myntra", "ajio", "zara", "h&m", "retail", "croma", "reliance", "lifestyle"],
    "utilities": ["electricity", "water", "gas", "bescom", "tneb", "broadband", "jio", "airtel", "vi", "recharge", "billdesk", "utility"],
    "entertainment": ["netflix", "spotify", "prime", "hotstar", "bookmyshow", "cinema", "pvr", "steam", "disney"],
    "health_medical": ["pharmacy", "apollo", "medplus", "hospital", "clinic", "1mg", "pharmeasy", "doctor", "health"],
    "investment": ["zerodha", "groww", "kuvera", "mutual fund", "sip", "uti", "camspay", "nse", "bse"],
    "salary": ["salary", "payroll", "dividend", "interest cr", "refund", "cashback", "incentive", "bonus"],
}


def is_tesseract_available() -> bool:
    """Check if Tesseract binary is available on the system."""
    if not pytesseract:
        return False
    try:
        cmd = pytesseract.pytesseract.tesseract_cmd
        if shutil.which(cmd):
            return True
        # Check standard Windows paths
        win_paths = [
            r"C:\Program Files\Tesseract-OCR\tesseract.exe",
            r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
            os.path.expanduser(r"~\AppData\Local\Programs\Tesseract-OCR\tesseract.exe"),
        ]
        for p in win_paths:
            if os.path.exists(p):
                pytesseract.pytesseract.tesseract_cmd = p
                return True
        return False
    except Exception:
        return False


def guess_category(description: str, tx_type: str) -> tuple[str, Decimal]:
    lower_desc = description.lower()
    if tx_type in ("income", "credit") or "salary" in lower_desc or "payroll" in lower_desc:
        return "salary" if "salary" in lower_desc else "other", Decimal("0.95")

    for category, keywords in CATEGORY_KEYWORDS.items():
        for kw in keywords:
            if kw in lower_desc:
                return category, Decimal("0.90")

    return "other", Decimal("0.70")


class BankStatementService:
    @staticmethod
    def get_user_statements(db: Session, user_id: str) -> List[BankStatement]:
        return db.scalars(
            select(BankStatement)
            .where(BankStatement.user_id == user_id)
            .order_by(BankStatement.uploaded_at.desc())
        ).all()

    @staticmethod
    def get_statement_by_id(db: Session, statement_id: str, user_id: str) -> BankStatement:
        statement = db.scalar(
            select(BankStatement).where(
                and_(BankStatement.id == statement_id, BankStatement.user_id == user_id)
            )
        )
        if not statement:
            raise NotFoundException(f"Bank statement {statement_id} not found")
        return statement

    @staticmethod
    def _parse_date(val: Any) -> Optional[str]:
        """Normalize any date representation into ISO YYYY-MM-DD string."""
        if val is None:
            return None
        if isinstance(val, (datetime, date)):
            return val.strftime("%Y-%m-%d")

        val_str = str(val).strip()
        if not val_str:
            return None

        # Check ISO format: YYYY-MM-DD or YYYY/MM/DD
        m_iso = re.search(r"\b(\d{4})[/-](\d{1,2})[/-](\d{1,2})\b", val_str)
        if m_iso:
            try:
                return date(int(m_iso.group(1)), int(m_iso.group(2)), int(m_iso.group(3))).isoformat()
            except ValueError:
                pass

        # Check DD-Mon-YYYY or DD Mon YYYY or DD-Month-YYYY or DD.Mon.YYYY
        m_mon = re.search(r"\b(\d{1,2})[-/\s.]([A-Za-z]{3,9})[-/\s.](\d{2,4})\b", val_str)
        if m_mon:
            d = int(m_mon.group(1))
            mon_str = m_mon.group(2)[:3].lower()
            y_str = m_mon.group(3)
            y = int(y_str) if len(y_str) == 4 else (2000 + int(y_str) if int(y_str) < 70 else 1900 + int(y_str))
            if mon_str in MONTH_NAMES:
                try:
                    return date(y, MONTH_NAMES[mon_str], d).isoformat()
                except ValueError:
                    pass

        # Check DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY or DD/MM/YY
        m_dmy = re.search(r"\b(\d{1,2})[-/. ](\d{1,2})[-/. ](\d{2,4})\b", val_str)
        if m_dmy:
            d, m = int(m_dmy.group(1)), int(m_dmy.group(2))
            y_str = m_dmy.group(3)
            y = int(y_str) if len(y_str) == 4 else (2000 + int(y_str) if int(y_str) < 70 else 1900 + int(y_str))
            try:
                return date(y, m, d).isoformat()
            except ValueError:
                pass

        return None

    @staticmethod
    def _clean_amount_and_flag(val: Any) -> Tuple[Optional[Decimal], Optional[str]]:
        """
        Cleans numbers, parses Indian numbering commas (e.g. 1,25,000.50),
        and detects Cr / Dr flags or negative amounts.
        """
        if val is None:
            return None, None
        val_str = str(val).strip()
        if not val_str or val_str in ("-", "--", "NIL", "NA", "null", "None", "."):
            return None, None

        flag = None
        # Check for trailing or embedded Cr/Dr flags or (Cr)/(Dr)
        if re.search(r"(?:\b|\()(?:cr|credit)\b", val_str, re.IGNORECASE):
            flag = "credit"
        elif re.search(r"(?:\b|\()(?:dr|debit)\b", val_str, re.IGNORECASE):
            flag = "debit"

        # Explicit plus/minus flags or negative numbers in parentheses like (1,250.00)
        if val_str.startswith("+") and not flag:
            flag = "credit"
        is_negative = val_str.startswith("-") or (val_str.startswith("(") and val_str.endswith(")"))
        if is_negative and not flag:
            flag = "debit"

        # Remove currency symbols (₹, INR, Rs., $), commas, spaces
        cleaned = re.sub(r"[^\d.-]", "", val_str)
        if not cleaned or cleaned in ("-", "."):
            return None, flag

        try:
            num = abs(Decimal(cleaned))
            if Decimal("0.01") <= num <= Decimal("100000000"):
                return num, flag
            return None, flag
        except Exception:
            return None, flag

    @staticmethod
    def _detect_type_from_text(text: str) -> str:
        """Determines credit vs debit from textual context."""
        lower = text.lower().strip()
        # Credit indicators
        if re.search(r"\b(cr|credit|salary|deposit|inward|refund|interest credit|interest cr|dividend|cashback|reversal|received|by transfer|by clg|by clearing|by neft|by imps|by rtgs|by upi)\b", lower) or lower.startswith("by "):
            if not re.search(r"\b(credit card payment|credit card bill|credit card)\b", lower):
                return "credit"
        # Debit indicators
        if re.search(r"\b(dr|debit|withdrawal|outward|payment|paid|purchase|fee|charges|to transfer|to clg|to clearing|to debit|to upi|to neft)\b", lower) or lower.startswith("to "):
            return "debit"
        return "debit"

    @staticmethod
    def _extract_transactions_from_rows(rows: List[List[Any]], source: str = "tabular") -> List[dict]:
        """
        Unified tabular parser for CSV, XLSX, and XLS grids.
        Detects header columns for date, description, debit, credit, and balance.
        """
        results = []
        if not rows or len(rows) < 2:
            return results

        # 1. Identify header row
        header_idx = -1
        date_idx = -1
        desc_idx = -1
        cr_idx = -1
        dr_idx = -1
        amount_idx = -1
        type_idx = -1
        bal_idx = -1

        for r_i, r in enumerate(rows[:30]):
            if not r:
                continue
            row_str = [str(c or "").strip().lower() for c in r]
            d_i = next((i for i, c in enumerate(row_str) if any(k in c for k in ("date", "txn date", "tran date", "value date", "posting date"))), -1)
            de_i = next((i for i, c in enumerate(row_str) if any(k in c for k in ("narration", "description", "particular", "details", "remarks"))), -1)
            cr_i = next((i for i, c in enumerate(row_str) if any(k in c for k in ("credit", "deposit", "cr amt", "cr amount", "cr."))), -1)
            dr_i = next((i for i, c in enumerate(row_str) if any(k in c for k in ("debit", "withdrawal", "dr amt", "dr amount", "dr."))), -1)
            am_i = next((i for i, c in enumerate(row_str) if any(k in c for k in ("amount", "txn amount", "tran amount")) and i not in (cr_i, dr_i)), -1)
            b_i = next((i for i, c in enumerate(row_str) if any(k in c for k in ("balance", "bal", "closing balance", "running balance"))), -1)
            t_i = next((i for i, c in enumerate(row_str) if c in ("type", "dr/cr", "cr/dr", "txn type")), -1)

            if d_i != -1 and (de_i != -1 or cr_i != -1 or dr_i != -1 or am_i != -1):
                header_idx = r_i
                date_idx, desc_idx, cr_idx, dr_idx, amount_idx, type_idx, bal_idx = d_i, de_i, cr_i, dr_i, am_i, t_i, b_i
                break

        start_row = header_idx + 1 if header_idx != -1 else 0

        for r in rows[start_row:]:
            if not r or all(c is None or str(c).strip() == "" for c in r):
                continue

            row_strings = [str(c).strip() for c in r if c is not None and str(c).strip()]
            raw_line = " | ".join(row_strings)
            lower_line = raw_line.lower()

            # Skip header repeats or footer summaries
            if any(lower_line.startswith(prefix) for prefix in ("total", "grand total", "opening balance", "closing balance", "sub total")):
                continue

            # Extract date
            formatted_date = None
            if date_idx != -1 and date_idx < len(r):
                formatted_date = BankStatementService._parse_date(r[date_idx])
            if not formatted_date:
                for c in r:
                    d = BankStatementService._parse_date(c)
                    if d:
                        formatted_date = d
                        break
            if not formatted_date:
                continue

            # Extract Amount and Type
            tx_amount = None
            tx_type = "debit"

            if cr_idx != -1 and dr_idx != -1:
                cr_val, _ = BankStatementService._clean_amount_and_flag(r[cr_idx] if cr_idx < len(r) else None)
                dr_val, _ = BankStatementService._clean_amount_and_flag(r[dr_idx] if dr_idx < len(r) else None)
                if cr_val and cr_val > Decimal("0"):
                    tx_amount = cr_val
                    tx_type = "credit"
                elif dr_val and dr_val > Decimal("0"):
                    tx_amount = dr_val
                    tx_type = "debit"
            elif amount_idx != -1 and amount_idx < len(r):
                r_list = list(r)
                raw_amt_str = str(r_list[amount_idx] or "").strip()
                active_type_idx = type_idx
                # Check if subsequent columns are numeric fragments due to unquoted commas in CSV
                curr_idx = amount_idx + 1
                while curr_idx < len(r_list):
                    val = str(r_list[curr_idx] or "").strip()
                    if re.match(r"^\d{2,3}(?:\.\d+)?(?:\s*(?:cr|dr|credit|debit))?$", val, re.IGNORECASE):
                        raw_amt_str = f"{raw_amt_str},{val}"
                        curr_idx += 1
                    else:
                        break
                if curr_idx > amount_idx + 1 and active_type_idx != -1:
                    active_type_idx = curr_idx

                amt_val, flag = BankStatementService._clean_amount_and_flag(raw_amt_str)
                tx_amount = amt_val
                if active_type_idx != -1 and active_type_idx < len(r_list):
                    t_str = str(r_list[active_type_idx]).strip().lower()
                    if "cr" in t_str or "credit" in t_str or "deposit" in t_str:
                        tx_type = "credit"
                    else:
                        tx_type = "debit"
                elif flag:
                    tx_type = flag
                else:
                    tx_type = BankStatementService._detect_type_from_text(raw_line)

            # Fallback amount search if still not found
            if tx_amount is None or tx_amount <= Decimal("0"):
                for idx, c in enumerate(r):
                    if idx in (date_idx, bal_idx):
                        continue
                    amt_val, flag = BankStatementService._clean_amount_and_flag(c)
                    if amt_val:
                        tx_amount = amt_val
                        tx_type = flag or BankStatementService._detect_type_from_text(raw_line)
                        break

            if tx_amount is None or tx_amount <= Decimal("0"):
                continue

            # Extract Balance if available
            balance_val = None
            if bal_idx != -1 and bal_idx < len(r):
                b_amt, _ = BankStatementService._clean_amount_and_flag(r[bal_idx])
                if b_amt:
                    balance_val = b_amt

            # Extract Description
            clean_desc = "Bank Transaction"
            if desc_idx != -1 and desc_idx < len(r) and r[desc_idx] is not None:
                desc_str = str(r[desc_idx]).strip()
                if len(desc_str) >= 2:
                    clean_desc = desc_str
            else:
                candidates = [
                    str(c).strip() for idx, c in enumerate(r)
                    if idx not in (date_idx, amount_idx, cr_idx, dr_idx, bal_idx)
                    and c is not None and len(str(c).strip()) >= 3
                ]
                if candidates:
                    clean_desc = candidates[0]

            # Format raw description with balance
            formatted_raw = f"[Balance: {balance_val}] {raw_line}" if balance_val is not None else raw_line
            confidence = Decimal("0.65") if source == "pdf_ocr" else Decimal("0.95")

            results.append({
                "date": formatted_date,
                "description": clean_desc[:120],
                "raw_description": formatted_raw[:250],
                "amount": tx_amount,
                "type": tx_type,
                "balance": balance_val,
                "confidence_score": confidence,
                "source": source
            })

            if len(results) >= 200:
                break

        return results

    @staticmethod
    def _extract_transactions_from_xlsx(content: bytes) -> Tuple[List[dict], str]:
        """Parses .xlsx files across all worksheets using openpyxl."""
        if not openpyxl:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Excel (.xlsx) parsing engine not installed."
            )
        try:
            wb = openpyxl.load_workbook(io.BytesIO(content), data_only=True)
        except Exception as e:
            logger.error(f"Failed to read XLSX workbook: {e}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or corrupted Excel (.xlsx) statement."
            )

        all_txs = []
        text_corpus = []

        for sheet in wb.worksheets:
            text_corpus.append(sheet.title)
            rows = list(sheet.iter_rows(values_only=True))
            if not rows:
                continue
            sheet_txs = BankStatementService._extract_transactions_from_rows(rows, source="xlsx")
            all_txs.extend(sheet_txs)
            for r in rows[:10]:
                for cell in r:
                    if cell is not None and isinstance(cell, str):
                        text_corpus.append(cell)

        return all_txs, " ".join(text_corpus)

    @staticmethod
    def _extract_transactions_from_xls(content: bytes) -> Tuple[List[dict], str]:
        """Parses .xls files across all sheets using xlrd."""
        if not xlrd:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Excel (.xls) parsing engine not installed."
            )
        try:
            wb = xlrd.open_workbook(file_contents=content)
        except Exception as e:
            logger.error(f"Failed to read XLS workbook: {e}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or corrupted Excel (.xls) statement."
            )

        all_txs = []
        text_corpus = []

        for sheet_idx in range(wb.nsheets):
            sheet = wb.sheet_by_index(sheet_idx)
            text_corpus.append(sheet.name)
            rows = []
            for r in range(sheet.nrows):
                row_data = []
                for c in range(sheet.ncols):
                    c_type = sheet.cell_type(r, c)
                    c_val = sheet.cell_value(r, c)
                    if c_type == xlrd.XL_CELL_DATE:
                        try:
                            dt = xlrd.xldate_as_datetime(c_val, wb.datemode)
                            row_data.append(dt.date())
                        except Exception:
                            row_data.append(c_val)
                    else:
                        row_data.append(c_val)
                rows.append(row_data)

            sheet_txs = BankStatementService._extract_transactions_from_rows(rows, source="xls")
            all_txs.extend(sheet_txs)
            for r in rows[:10]:
                for cell in r:
                    if cell is not None and isinstance(cell, str):
                        text_corpus.append(cell)

        return all_txs, " ".join(text_corpus)

    @staticmethod
    def _extract_transactions_from_csv(text: str) -> List[dict]:
        """Parses CSV text via unified tabular parser."""
        lines = [l for l in text.splitlines() if l.strip()]
        if not lines:
            return []
        try:
            reader = csv.reader(lines)
            rows = [[col.strip() for col in row] for row in reader if row]
        except Exception:
            return []
        return BankStatementService._extract_transactions_from_rows(rows, source="csv")

    @staticmethod
    def _extract_transactions_from_layout_table(layout_text: str) -> List[dict]:
        """
        Parses text extracted with extraction_mode='layout' by identifying
        the table column header positions and slicing subsequent rows.
        """
        results = []
        lines = [l for l in layout_text.splitlines() if l.strip()]
        if not lines:
            return results

        col_patterns = {
            "date": r"(?:txn\s*date|tran\s*date|value\s*date|\bdate\b)",
            "narration": r"(?:narration|description|particulars|details|remarks)",
            "chq_ref": r"(?:chq(?:\s*no|\.?)?|ref(?:\s*no|\.?)?|cheque(?:\s*no|\.?)?)",
            "withdrawal": r"(?:withdrawal(?:\s*amt|\.?)?|debit(?:\s*amt|\.?)?|\bdr\b|\bdr\.)",
            "deposit": r"(?:deposit(?:\s*amt|\.?)?|credit(?:\s*amt|\.?)?|\bcr\b|\bcr\.)",
            "amount": r"(?:txn\s*amount|amount(?:\s*\(inr\))?)",
            "balance": r"(?:closing\s*balance|balance(?:\s*\(inr\))?|\bbal\b)"
        }

        header_line_idx = -1
        col_indices = {}

        for idx, line in enumerate(lines[:35]):
            found = {}
            for col_name, pattern in col_patterns.items():
                m = re.search(pattern, line, re.IGNORECASE)
                if m:
                    found[col_name] = m.start()

            has_date = "date" in found
            has_desc = "narration" in found
            has_amt = any(k in found for k in ("withdrawal", "deposit", "amount", "balance"))

            if has_date and (has_desc or has_amt):
                header_line_idx = idx
                col_indices = found
                break

        if header_line_idx == -1 or not col_indices:
            return results

        sorted_cols = sorted(col_indices.items(), key=lambda x: x[1])

        DATE_FIND_REGEX = re.compile(
            r"(?:\b|^)(\d{1,2}[-/.](?:\d{1,2}|[A-Za-z]{3,9})[-/.]\d{2,4}|\d{4}[-/.](?:\d{1,2}|[A-Za-z]{3,9})[-/.]\d{1,2}|\d{1,2}\s+[A-Za-z]{3,9}\s+\d{2,4})"
        )

        current_entry = None

        for line in lines[header_line_idx + 1:]:
            lower = line.lower().strip()
            if any(lower.startswith(prefix) for prefix in ("total", "grand total", "opening balance", "closing balance", "page ")):
                if current_entry and current_entry.get("amount"):
                    results.append(current_entry)
                    current_entry = None
                continue

            row_slices = {}
            for c_i, (c_name, c_start) in enumerate(sorted_cols):
                c_end = sorted_cols[c_i + 1][1] if c_i + 1 < len(sorted_cols) else len(line)
                row_slices[c_name] = line[c_start:c_end].strip() if c_start < len(line) else ""

            date_cell = row_slices.get("date", "")
            date_match = DATE_FIND_REGEX.search(date_cell) if date_cell else None
            if not date_match and len(line) >= 8:
                date_match = DATE_FIND_REGEX.match(line.strip())

            if date_match:
                if current_entry and current_entry.get("amount"):
                    results.append(current_entry)
                    current_entry = None

                formatted_date = BankStatementService._parse_date(date_match.group(1))
                if not formatted_date:
                    continue

                tx_amount = None
                tx_type = "debit"
                balance_val = None

                dr_cell = row_slices.get("withdrawal", "")
                cr_cell = row_slices.get("deposit", "")
                amt_cell = row_slices.get("amount", "")
                bal_cell = row_slices.get("balance", "")

                dr_amt, dr_flag = BankStatementService._clean_amount_and_flag(dr_cell) if dr_cell else (None, None)
                cr_amt, cr_flag = BankStatementService._clean_amount_and_flag(cr_cell) if cr_cell else (None, None)

                if cr_amt and cr_amt > Decimal("0"):
                    tx_amount = cr_amt
                    tx_type = "credit"
                elif dr_amt and dr_amt > Decimal("0"):
                    tx_amount = dr_amt
                    tx_type = "debit"
                elif amt_cell:
                    gen_amt, gen_flag = BankStatementService._clean_amount_and_flag(amt_cell)
                    if gen_amt:
                        tx_amount = gen_amt
                        tx_type = gen_flag or BankStatementService._detect_type_from_text(line)

                if bal_cell:
                    b_amt, _ = BankStatementService._clean_amount_and_flag(bal_cell)
                    if b_amt:
                        balance_val = b_amt

                desc_text = row_slices.get("narration", "")
                if not desc_text:
                    desc_text = line.strip()
                    desc_text = DATE_FIND_REGEX.sub(" ", desc_text)
                    for val in (dr_amt, cr_amt, balance_val):
                        if val:
                            desc_text = desc_text.replace(str(val), " ")
                    desc_text = re.sub(r"\s+", " ", desc_text).strip()

                current_entry = {
                    "date": formatted_date,
                    "description": (desc_text or "Bank Transaction")[:120],
                    "raw_description": line.strip()[:250],
                    "amount": tx_amount,
                    "type": tx_type,
                    "balance": balance_val,
                    "confidence_score": Decimal("0.95"),
                    "source": "pdf_digital"
                }
            elif current_entry:
                cont_narration = row_slices.get("narration", "").strip() or line.strip()
                if not current_entry.get("amount"):
                    dr_cell = row_slices.get("withdrawal", "")
                    cr_cell = row_slices.get("deposit", "")
                    amt_cell = row_slices.get("amount", "")
                    dr_amt, _ = BankStatementService._clean_amount_and_flag(dr_cell) if dr_cell else (None, None)
                    cr_amt, _ = BankStatementService._clean_amount_and_flag(cr_cell) if cr_cell else (None, None)
                    if cr_amt:
                        current_entry["amount"] = cr_amt
                        current_entry["type"] = "credit"
                    elif dr_amt:
                        current_entry["amount"] = dr_amt
                        current_entry["type"] = "debit"
                    elif amt_cell:
                        gen_amt, gen_flag = BankStatementService._clean_amount_and_flag(amt_cell)
                        if gen_amt:
                            current_entry["amount"] = gen_amt
                            current_entry["type"] = gen_flag or BankStatementService._detect_type_from_text(line)

                if not current_entry.get("balance"):
                    bal_cell = row_slices.get("balance", "")
                    if bal_cell:
                        b_amt, _ = BankStatementService._clean_amount_and_flag(bal_cell)
                        if b_amt:
                            current_entry["balance"] = b_amt

                clean_cont = re.sub(r"[^\w\s-]", " ", cont_narration).strip()
                if clean_cont and len(clean_cont) >= 2 and not any(clean_cont.lower().startswith(p) for p in ("total", "page ")):
                    current_entry["description"] = f"{current_entry['description']} {cont_narration}"[:120].strip()
                    current_entry["raw_description"] = f"{current_entry['raw_description']} | {line.strip()}"[:250]

        if current_entry and current_entry.get("amount"):
            results.append(current_entry)

        return results

    @staticmethod
    def _extract_transactions_from_blocks(text: str, source: str = "pdf_digital") -> List[dict]:
        """
        Assembles multi-line transaction blocks starting from any recognized date pattern.
        Identifies monetary amounts, balances, types, and cleans multi-line narrations.
        """
        results = []
        lines = [l.strip() for l in text.splitlines() if l.strip()]
        if not lines:
            return results

        DATE_FIND_REGEX = re.compile(
            r"(?:\b|^)(\d{1,2}[-/.](?:\d{1,2}|[A-Za-z]{3,9})[-/.](?:\d{4}|\d{2})|\d{4}[-/.](?:\d{1,2}|[A-Za-z]{3,9})[-/.]\d{1,2}|\d{1,2}\s+[A-Za-z]{3,9}\s+(?:\d{4}|\d{2}))"
        )
        DATE_START_REGEX = re.compile(
            r"^\s*(?:(?:\d{1,4}\s*[)\]|:-]\s*|\d{1,4}\.\s+|\b(?:txn|sl\s*no|sr\s*no|no)\b[:.\s-]*\d*\s*))?(\d{1,2}[-/.](?:\d{1,2}|[A-Za-z]{3,9})[-/.](?:\d{4}|\d{2})|\d{4}[-/.](?:\d{1,2}|[A-Za-z]{3,9})[-/.]\d{1,2}|\d{1,2}\s+[A-Za-z]{3,9}\s+(?:\d{4}|\d{2}))\b",
            re.IGNORECASE
        )
        AMT_TOKEN_PAT = re.compile(
            r"(?:(?:INR|Rs\.?|₹|\$)\s*)?[+-]?(?:\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})|\d+\.\d{1,2}|\d{1,3}(?:,\d{2,3})+)(?:\s*(?:\((?:Cr|Dr|Credit|Debit)\)|Cr|Dr|Credit|Debit|\bCR\b|\bDR\b))?",
            re.IGNORECASE
        )

        blocks = []
        curr = []

        for l in lines:
            m = DATE_START_REGEX.match(l)
            if m:
                if curr:
                    blocks.append(curr)
                curr = [l]
            elif curr:
                lower = l.lower()
                if any(lower.startswith(p) for p in ("total", "grand total", "opening balance", "closing balance", "sub total", "page ")):
                    blocks.append(curr)
                    curr = []
                else:
                    curr.append(l)

        if curr:
            blocks.append(curr)

        for b in blocks:
            first_line = b[0]
            d_match = DATE_FIND_REGEX.search(first_line)
            if not d_match:
                continue

            formatted_date = BankStatementService._parse_date(d_match.group(1))
            if not formatted_date:
                continue

            combined_text = " ".join(b)
            text_without_dates = DATE_FIND_REGEX.sub(" ", combined_text)

            amt_matches = [
                m.group(0).strip() for m in AMT_TOKEN_PAT.finditer(text_without_dates)
                if m.group(0).strip() and any(c.isdigit() for c in m.group(0))
            ]

            valid_amounts = []
            explicit_flags = []
            for amt_str in amt_matches:
                cleaned, flag = BankStatementService._clean_amount_and_flag(amt_str)
                if cleaned and cleaned > Decimal("0"):
                    valid_amounts.append(cleaned)
                    explicit_flags.append(flag)

            if not valid_amounts:
                continue

            tx_amount = valid_amounts[0]
            tx_flag = explicit_flags[0] if explicit_flags else None
            balance_val = valid_amounts[1] if len(valid_amounts) > 1 else None

            if tx_flag:
                tx_type = tx_flag
            elif len(explicit_flags) > 1 and explicit_flags[1]:
                tx_type = BankStatementService._detect_type_from_text(combined_text)
            else:
                tx_type = BankStatementService._detect_type_from_text(combined_text)

            clean_desc = combined_text
            clean_desc = DATE_FIND_REGEX.sub(" ", clean_desc)
            # Sort tokens by length descending to prevent sub-string replacement issues
            for tok in sorted(amt_matches, key=len, reverse=True):
                clean_desc = clean_desc.replace(tok, " ")
            clean_desc = re.sub(r"\s+", " ", clean_desc).strip()
            clean_desc = re.sub(r"^[|\-–—/:,;.\s]+|[|\-–—/:,;.\s]+$", "", clean_desc).strip()

            if len(clean_desc) < 2:
                clean_desc = "Bank Transaction"

            raw_desc = f"[Balance: {balance_val}] {combined_text}" if balance_val is not None else combined_text
            confidence = Decimal("0.65") if source == "pdf_ocr" else Decimal("0.95")

            results.append({
                "date": formatted_date,
                "description": clean_desc[:120],
                "raw_description": raw_desc[:250],
                "amount": tx_amount,
                "type": tx_type,
                "balance": balance_val,
                "confidence_score": confidence,
                "source": source
            })

            if len(results) >= 200:
                break

        return results

    @staticmethod
    def _extract_transactions_from_text(text: str, source: str = "text") -> List[dict]:
        """Line and block text parser for digital PDFs, OCR output and unstructured text."""
        return BankStatementService._extract_transactions_from_blocks(text, source=source)

    @staticmethod
    def _extract_transactions_from_pdf(content: bytes) -> Tuple[List[dict], str, bool]:
        """
        Extracts transactions from PDF via a multi-strategy pipeline:
        1. Layout table column parser with multi-line narration assembly.
        2. Multi-line transaction block parser.
        3. Tabular whitespace column grid parser.
        4. OCR fallback for genuine scanned image-only PDFs.
        Returns: (parsed_items, text_corpus, is_scanned_pdf)
        """
        if not pypdf:
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="PDF parsing engine not installed."
            )
        try:
            pdf_reader = pypdf.PdfReader(io.BytesIO(content))
        except Exception as e:
            logger.error(f"Failed to read PDF file: {e}")
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid or unreadable PDF document."
            )

        layout_text = ""
        plain_text = ""
        for page in pdf_reader.pages:
            try:
                lt = page.extract_text(extraction_mode="layout") or ""
                layout_text += lt + "\n"
            except Exception:
                pass
            try:
                pt = page.extract_text(extraction_mode="plain") or ""
                plain_text += pt + "\n"
            except Exception:
                pass

        text_corpus = (layout_text + "\n" + plain_text).strip()
        has_digital_text = len(text_corpus) >= 30 and bool(re.search(r"\d{2,4}", text_corpus))

        if has_digital_text:
            # Strategy 1: Multi-line transaction block parser on layout text
            if layout_text.strip():
                items = BankStatementService._extract_transactions_from_blocks(layout_text, source="pdf_digital")
                if items:
                    return items, text_corpus, False

            # Strategy 2: Multi-line transaction block parser on plain text
            if plain_text.strip():
                items = BankStatementService._extract_transactions_from_blocks(plain_text, source="pdf_digital")
                if items:
                    return items, text_corpus, False

            # Strategy 3: Tabular whitespace column grid parser
            lines = [l for l in (layout_text or plain_text).splitlines() if l.strip()]
            split_rows = [re.split(r"\s{2,}|\t", l.strip()) for l in lines]
            if split_rows:
                items = BankStatementService._extract_transactions_from_rows(split_rows, source="pdf_digital")
                if items:
                    return items, text_corpus, False

            # Strategy 4: Layout-based column table parser
            if layout_text.strip():
                items = BankStatementService._extract_transactions_from_layout_table(layout_text)
                if items:
                    return items, text_corpus, False

            # Digital text exists but unsupported format/layout
            return [], text_corpus, False

        # If digital text does NOT exist (< 30 characters), check for scanned image-only PDF
        total_images = sum(len(page.images) for page in pdf_reader.pages)
        if total_images > 0:
            logger.info(f"Scanned image-only PDF detected ({total_images} images across {len(pdf_reader.pages)} pages).")
            tesseract_ready = is_tesseract_available()
            if not tesseract_ready:
                logger.warning("OCR required but Tesseract OCR binary not found.")
                return [], text_corpus, True

            ocr_text_parts = []
            try:
                for page in pdf_reader.pages:
                    for img_obj in page.images:
                        pil_img = img_obj.image
                        if pil_img.mode != "L":
                            pil_img = pil_img.convert("L")
                        if PIL:
                            enhancer = PIL.ImageEnhance.Contrast(pil_img)
                            pil_img = enhancer.enhance(1.8)

                        text = pytesseract.image_to_string(pil_img)
                        if text:
                            ocr_text_parts.append(text)
            except Exception as ocr_err:
                logger.error(f"OCR execution failed: {ocr_err}")
                return [], text_corpus, True

            full_ocr_text = "\n".join(ocr_text_parts)
            ocr_items = BankStatementService._extract_transactions_from_blocks(full_ocr_text, source="pdf_ocr")
            for item in ocr_items:
                item["confidence_score"] = Decimal("0.65")
                if not item["raw_description"].startswith("[OCR Review]"):
                    item["raw_description"] = f"[OCR Review] {item['raw_description']}"
            return ocr_items, full_ocr_text, True

        return [], text_corpus, False

    @staticmethod
    async def process_and_save_statement(
        db: Session,
        user_id: str,
        file: UploadFile,
        bank_name: Optional[str] = None
    ) -> BankStatement:
        content = await file.read()
        file_size = len(content)
        filename = file.filename or "statement.pdf"

        # 1. Size Validation
        if file_size == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty."
            )
        if file_size > 20 * 1024 * 1024:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="File size exceeds maximum allowed limit of 20MB."
            )

        # 2. File Type & Extension Validation
        lower_name = filename.lower()
        ext = os.path.splitext(lower_name)[1]
        valid_extensions = [".pdf", ".csv", ".xlsx", ".xls"]
        if ext not in valid_extensions:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Unsupported file format. Please upload a PDF, CSV, or Excel (.xlsx, .xls) bank statement."
            )

        # 3. Magic Byte & Content Structure Validation
        parsed_items: list[dict] = []
        extracted_text = ""
        is_scanned = False

        if ext == ".pdf":
            if not content.startswith(b"%PDF"):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid PDF file structure or corrupted document."
                )
            parsed_items, extracted_text, is_scanned = BankStatementService._extract_transactions_from_pdf(content)

        elif ext == ".xlsx":
            if not content.startswith(b"PK\x03\x04"):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid Excel (.xlsx) file structure or corrupted document."
                )
            parsed_items, extracted_text = BankStatementService._extract_transactions_from_xlsx(content)

        elif ext == ".xls":
            if not content.startswith(b"\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1"):
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid Excel (.xls) file structure or corrupted document."
                )
            parsed_items, extracted_text = BankStatementService._extract_transactions_from_xls(content)

        elif ext == ".csv":
            if b"\x00" in content[:1024]:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail="Invalid CSV file format: binary characters detected."
                )
            try:
                extracted_text = content.decode("utf-8-sig")
            except UnicodeDecodeError:
                try:
                    extracted_text = content.decode("latin-1")
                except Exception:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="Invalid text encoding in CSV statement."
                    )
            parsed_items = BankStatementService._extract_transactions_from_csv(extracted_text)
            if not parsed_items:
                parsed_items = BankStatementService._extract_transactions_from_text(extracted_text, source="csv")

        # 4. Safe Disk Storage
        os.makedirs("uploads", exist_ok=True)
        safe_filename = "".join(c for c in os.path.basename(filename) if c.isalnum() or c in "._- ")
        unique_disk_name = f"{uuid.uuid4().hex[:12]}_{safe_filename.replace(' ', '_')}"
        file_disk_path = os.path.join("uploads", unique_disk_name)
        try:
            with open(file_disk_path, "wb") as f:
                f.write(content)
        except Exception as e:
            logger.warning(f"Failed to persist statement file to disk: {e}")

        # 5. Detect Bank Name
        detected_bank = bank_name
        if not detected_bank:
            lower_text = extracted_text.lower()
            if "hdfc" in lower_text:
                detected_bank = "HDFC Bank"
            elif "icici" in lower_text:
                detected_bank = "ICICI Bank"
            elif "state bank of india" in lower_text or "sbi" in lower_text:
                detected_bank = "State Bank of India"
            elif "axis" in lower_text:
                detected_bank = "Axis Bank"
            elif "kotak" in lower_text:
                detected_bank = "Kotak Mahindra Bank"
            elif "bank of baroda" in lower_text or "bob" in lower_text:
                detected_bank = "Bank of Baroda"
            elif "punjab national bank" in lower_text or "pnb" in lower_text:
                detected_bank = "Punjab National Bank"
            else:
                detected_bank = "Standard Bank Statement"

        # 6. Determine Error Message and Status
        error_msg = None
        statement_status = "parsed"
        if not parsed_items:
            if is_scanned:
                statement_status = "failed"
                if not is_tesseract_available():
                    error_msg = "Scanned image-only PDF detected. OCR requires Tesseract OCR engine (tesseract.exe) installed and configured on the system. Please upload a digital PDF, CSV, or Excel statement."
                else:
                    error_msg = "Scanned image-only PDF detected, but no clear transaction records could be recognized by OCR. Please verify scan resolution or upload a digital file."
            else:
                statement_status = "unsupported_format"
                error_msg = "No transaction entries could be detected from this statement layout. Please verify the statement contains transaction tables or try uploading in Excel (.xlsx/.xls) or CSV format."

        # 7. Create Statement Record
        statement = BankStatement(
            id=str(uuid.uuid4()),
            user_id=user_id,
            filename=filename,
            file_path=file_disk_path,
            bank_name=detected_bank,
            account_number_masked="XXXX-XXXX-XXXX",
            status=statement_status,
            file_size_bytes=file_size,
            total_transactions_found=len(parsed_items),
            duplicate_count=0,
            confidence_average=Decimal("0.95") if parsed_items else Decimal("0.00"),
            error_message=error_msg
        )
        db.add(statement)
        db.flush()

        # 8. Duplicate Detection against existing user transactions
        existing_txs = db.scalars(
            select(Transaction).where(Transaction.user_id == user_id)
        ).all()

        total_confidence = Decimal("0")
        duplicate_count = 0

        for item in parsed_items:
            is_dup = False
            matched_id = None
            item_date_str = str(item["date"])[:10]
            item_amt = Decimal(str(item["amount"]))
            expected_tx_type = "income" if item["type"] == "credit" else "expense"

            for ex in existing_txs:
                ex_date_str = ex.date.strftime("%Y-%m-%d") if hasattr(ex.date, "strftime") else str(ex.date)[:10]
                ex_amt = Decimal(str(ex.amount))
                if ex_date_str == item_date_str and ex_amt == item_amt and (ex.type == expected_tx_type or ex.type == item["type"]):
                    is_dup = True
                    matched_id = ex.id
                    break

            if is_dup:
                duplicate_count += 1

            cat, _ = guess_category(item["description"], item["type"])
            # Extraction confidence reflects document parsing fidelity (0.95 digital, 0.60/0.65 OCR)
            final_conf = Decimal(str(item.get("confidence_score", "0.95")))
            total_confidence += final_conf

            p_tx = ParsedBankTransaction(
                id=str(uuid.uuid4()),
                statement_id=statement.id,
                user_id=user_id,
                date=item["date"],
                description=item["description"],
                raw_description=item["raw_description"],
                amount=item_amt,
                type=item["type"],
                suggested_category=cat,
                confidence_score=final_conf,
                is_duplicate=is_dup,
                matched_transaction_id=matched_id,
                selected_for_import=not is_dup,
                is_imported=False,
            )
            db.add(p_tx)

        if parsed_items:
            statement.duplicate_count = duplicate_count
            statement.confidence_average = Decimal(str(round(float(total_confidence) / len(parsed_items), 2)))
        else:
            statement.confidence_average = Decimal("0.00")

        db.commit()
        db.refresh(statement)
        return statement

    @staticmethod
    def import_parsed_transactions(
        db: Session,
        user_id: str,
        payload: ImportTransactionsRequest
    ) -> int:
        statement = BankStatementService.get_statement_by_id(db, payload.statement_id, user_id)
        imported_count = 0

        try:
            for item in payload.transactions:
                if not item.selected_for_import:
                    continue

                parsed_tx = db.scalar(
                    select(ParsedBankTransaction).where(
                        and_(
                            ParsedBankTransaction.id == item.id,
                            ParsedBankTransaction.statement_id == statement.id,
                            ParsedBankTransaction.user_id == user_id,
                        )
                    )
                )
                if not parsed_tx:
                    continue

                # Repeated import prevention: skip if already imported
                if parsed_tx.is_imported:
                    continue

                tx_date = datetime.now(timezone.utc)
                if item.date:
                    try:
                        if len(item.date) == 10:
                            tx_date = datetime.strptime(item.date, "%Y-%m-%d").replace(tzinfo=timezone.utc)
                        else:
                            tx_date = datetime.fromisoformat(item.date)
                            if tx_date.tzinfo is None:
                                tx_date = tx_date.replace(tzinfo=timezone.utc)
                    except Exception:
                        pass

                # Map credit -> income, debit -> expense
                if item.type == "credit":
                    tx_type = "income"
                elif item.type == "debit":
                    tx_type = "expense"
                else:
                    tx_type = item.type if item.type in ("income", "expense", "lent", "borrowed", "settlement") else "expense"

                item_amount = Decimal(str(item.amount))
                if item_amount <= Decimal("0"):
                    continue

                new_tx = Transaction(
                    id=str(uuid.uuid4()),
                    user_id=user_id,
                    title=item.description.strip(),
                    amount=item_amount,
                    type=tx_type,
                    category=item.suggested_category or ("salary" if tx_type == "income" else "other"),
                    payment_method="bank_transfer",
                    date=tx_date,
                    notes=f"Imported from {statement.filename}",
                    tags=["statement_import", statement.bank_name or "bank"],
                    bank_statement_id=statement.id,
                    is_verified=True,
                )
                db.add(new_tx)
                parsed_tx.is_imported = True
                imported_count += 1

            if imported_count > 0:
                statement.status = "imported"

            db.commit()
            return imported_count
        except Exception as e:
            db.rollback()
            logger.error(f"Failed to import transactions: {e}")
            raise

    @staticmethod
    def delete_statement(db: Session, statement_id: str, user_id: str) -> bool:
        statement = BankStatementService.get_statement_by_id(db, statement_id, user_id)
        parsed_txs = db.scalars(
            select(ParsedBankTransaction).where(ParsedBankTransaction.statement_id == statement_id)
        ).all()
        for p in parsed_txs:
            db.delete(p)
        db.delete(statement)
        db.commit()
        return True
