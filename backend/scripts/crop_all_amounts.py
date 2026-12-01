"""Crop PhonePe amount."""
from PIL import Image

img_path = r"backend/tests/fixtures/payment_receipts/phonepe/WhatsApp Image 2026-11-12 at 7.53.06 PM.jpeg"
img = Image.open(img_path)

c1 = img.crop((550, 200, 750, 260))
c1.save(r"C:\Users\sahil\Kuber-AI\backend\scripts\phonepe_amount_crop.png")

# Also crop Paytm 1 and Paytm 2 amounts
p1 = Image.open(r"backend/tests/fixtures/payment_receipts/paytm/WhatsApp Image 2026-11-12 at 7.26.48 PM.jpeg")
p1_crop = p1.crop((100, 160, 600, 320))
p1_crop.save(r"C:\Users\sahil\Kuber-AI\backend\scripts\paytm1_crop.png")

p2 = Image.open(r"backend/tests/fixtures/payment_receipts/paytm/WhatsApp Image 2026-11-13 at 8.02.19 PM.jpeg")
p2_crop = p2.crop((100, 160, 600, 320))
p2_crop.save(r"C:\Users\sahil\Kuber-AI\backend\scripts\paytm2_crop.png")

print("Cropped all amounts.")

