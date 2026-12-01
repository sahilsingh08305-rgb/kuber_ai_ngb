import pytesseract
from PIL import Image

pytesseract.pytesseract.tesseract_cmd = r"C:\Program Files\Tesseract-OCR\tesseract.exe"

c1 = Image.open(r"C:\Users\sahil\Kuber-AI\backend\scripts\gpay_amount_crop.png")
c2 = Image.open(r"C:\Users\sahil\Kuber-AI\backend\scripts\gpay_payment_of_crop.png")

for psm in [6, 7, 8, 10, 11, 13]:
    t1 = pytesseract.image_to_string(c1, config=f"--oem 3 --psm {psm}").strip()
    t2 = pytesseract.image_to_string(c2, config=f"--oem 3 --psm {psm}").strip()
    print(f"PSM {psm}: crop1='{t1}' | crop2='{t2}'")

