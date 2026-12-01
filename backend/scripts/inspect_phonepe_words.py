"""Inspect PhonePe image bounding boxes and actual text."""
import os
from PIL import Image
import pytesseract

pytesseract.pytesseract.tesseract_cmd = r"C:\Program Files\Tesseract-OCR\tesseract.exe"

img_path = r"backend/tests/fixtures/payment_receipts/phonepe/WhatsApp Image 2026-11-12 at 7.53.06 PM.jpeg"
img = Image.open(img_path)

data = pytesseract.image_to_data(img, output_type=pytesseract.Output.DICT)
print("PhonePe OCR Words & Bounding Boxes:")
for i in range(len(data['text'])):
    w = data['text'][i].strip()
    if w:
        print(f"word={w:25} conf={data['conf'][i]:3} top={data['top'][i]:4} left={data['left'][i]:4} w={data['width'][i]:4} h={data['height'][i]:4}")

