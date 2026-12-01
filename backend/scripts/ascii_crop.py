"""Inspect glyphs in crop1."""
from PIL import Image

c1 = Image.open(r"C:\Users\sahil\Kuber-AI\backend\scripts\gpay_amount_crop.png").convert("L")
# Binarize
w, h = c1.size
for y in range(0, h, 4):
    line = ""
    for x in range(0, w, 4):
        p = c1.getpixel((x, y))
        line += " " if p > 128 else "#"
    if "#" in line:
        print(line)

