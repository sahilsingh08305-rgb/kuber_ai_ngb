"""Run image_to_boxes on crops."""
import pytesseract
from PIL import Image

pytesseract.pytesseract.tesseract_cmd = r"C:\Program Files\Tesseract-OCR\tesseract.exe"

c_gpay = Image.open(r"C:\Users\sahil\Kuber-AI\backend\scripts\gpay_amount_crop.png")
boxes = pytesseract.image_to_boxes(c_gpay)
print("=== Google Pay Character Boxes ===")
for b in boxes.splitlines():
    print(" ", b)

c_phonepe = Image.open(r"C:\Users\sahil\Kuber-AI\backend\scripts\phonepe_amount_crop.png")
boxes_p = pytesseract.image_to_boxes(c_phonepe)
print("\n=== PhonePe Character Boxes ===")
for b in boxes_p.splitlines():
    print(" ", b)

