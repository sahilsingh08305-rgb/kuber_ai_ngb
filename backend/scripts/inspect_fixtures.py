"""
Analyze reference screenshots using Tesseract.
Sanitize outputs so we don't leak full UTRs, phone numbers, or account numbers.
"""
import os, re
from PIL import Image, ImageOps
import pytesseract

pytesseract.pytesseract.tesseract_cmd = r"C:\Program Files\Tesseract-OCR\tesseract.exe"

fixtures = [
    ("Google Pay", r"backend/tests/fixtures/payment_receipts/google_pay/WhatsApp Image 2026-11-13 at 7.46.57 PM.jpeg"),
    ("Paytm 1", r"backend/tests/fixtures/payment_receipts/paytm/WhatsApp Image 2026-11-12 at 7.26.48 PM.jpeg"),
    ("Paytm 2", r"backend/tests/fixtures/payment_receipts/paytm/WhatsApp Image 2026-11-13 at 8.02.19 PM.jpeg"),
    ("PhonePe", r"backend/tests/fixtures/payment_receipts/phonepe/WhatsApp Image 2026-11-12 at 7.53.06 PM.jpeg"),
]

def sanitize(line: str) -> str:
    # Redact 10-12 digit numbers, phone numbers, UPI VPAs partly
    s = re.sub(r"\b\d{10,16}\b", "[REDACTED_NUM]", line)
    s = re.sub(r"([a-zA-Z0-9.\-_]{2})[a-zA-Z0-9.\-_]+(@[a-zA-Z]+)", r"\1***\2", s)
    return s

for label, path in fixtures:
    print(f"\n{'='*30} {label} {'='*30}")
    print("Path:", path)
    if not os.path.exists(path):
        print("NOT FOUND!")
        continue
    img = Image.open(path)
    print("Size:", img.size, "Mode:", img.mode)

    # Let's test with PSM 3 and PSM 6 and PSM 11
    for psm in [3, 6, 11]:
        print(f"\n--- PSM {psm} ---")
        try:
            txt = pytesseract.image_to_string(img, config=f"--oem 3 --psm {psm}")
            lines = [sanitize(l.strip()) for l in txt.splitlines() if l.strip()]
            for l in lines[:25]:
                print("  ", l)
            if len(lines) > 25:
                print(f"   ... ({len(lines)-25} more lines)")
        except Exception as e:
            print("Error:", e)

