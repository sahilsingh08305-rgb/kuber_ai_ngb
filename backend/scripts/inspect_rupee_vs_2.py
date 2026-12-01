"""
Investigate the difference between the '2' glyph and the '₹' glyph in the crops.
"""
from PIL import Image
import numpy as np

c_gpay = Image.open(r"C:\Users\sahil\Kuber-AI\backend\scripts\gpay_amount_crop.png").convert("L")
c_phonepe = Image.open(r"C:\Users\sahil\Kuber-AI\backend\scripts\phonepe_amount_crop.png").convert("L")

# Look at the first character of Google pay (left: 74 to 121, top: 49 to 116)
first_char_gpay = c_gpay.crop((74, 49, 121, 116))
first_char_gpay.save(r"C:\Users\sahil\Kuber-AI\backend\scripts\gpay_first_char.png")

# Look at the first character of PhonePe (left: 36 to 53, top: 24 to 49)
first_char_phonepe = c_phonepe.crop((36, 11, 55, 36))
first_char_phonepe.save(r"C:\Users\sahil\Kuber-AI\backend\scripts\phonepe_first_char.png")

print("Saved first_char crops.")

