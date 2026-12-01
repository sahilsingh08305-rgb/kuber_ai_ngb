"""Inspect character/word boxes and confidence of the amount glyphs."""
from PIL import Image
import pytesseract

pytesseract.pytesseract.tesseract_cmd = r"C:\Program Files\Tesseract-OCR\tesseract.exe"

# 1. Google pay crop
c_gpay = Image.open(r"C:\Users\sahil\Kuber-AI\backend\scripts\gpay_amount_crop.png")
d_gpay = pytesseract.image_to_data(c_gpay, output_type=pytesseract.Output.DICT)
print("=== Google Pay Crop image_to_data ===")
for i in range(len(d_gpay['text'])):
    t = d_gpay['text'][i].strip()
    if t:
        print(f"txt='{t}' conf={d_gpay['conf'][i]} l={d_gpay['left'][i]} t={d_gpay['top'][i]} w={d_gpay['width'][i]} h={d_gpay['height'][i]}")

# 2. PhonePe crop
c_phonepe = Image.open(r"C:\Users\sahil\Kuber-AI\backend\scripts\phonepe_amount_crop.png")
d_phonepe = pytesseract.image_to_data(c_phonepe, output_type=pytesseract.Output.DICT)
print("\n=== PhonePe Crop image_to_data ===")
for i in range(len(d_phonepe['text'])):
    t = d_phonepe['text'][i].strip()
    if t:
        print(f"txt='{t}' conf={d_phonepe['conf'][i]} l={d_phonepe['left'][i]} t={d_phonepe['top'][i]} w={d_phonepe['width'][i]} h={d_phonepe['height'][i]}")

