"""Inspect the image around the amount in Google Pay"""
import os
from PIL import Image

img_path = r"backend/tests/fixtures/payment_receipts/google_pay/WhatsApp Image 2026-11-13 at 7.46.57 PM.jpeg"
img = Image.open(img_path)

# Crop the amount box: top=330 to 500, left=200 to 750
crop = img.crop((200, 330, 750, 500))
crop.save(r"backend/scripts/gpay_amount_crop.png")
print("Saved gpay_amount_crop.png, size:", crop.size)

# Also crop the line "Payment of ... completed": top=1040 to 1110, left=150 to 800
crop2 = img.crop((150, 1040, 800, 1110))
crop2.save(r"backend/scripts/gpay_payment_of_crop.png")
print("Saved gpay_payment_of_crop.png, size:", crop2.size)

