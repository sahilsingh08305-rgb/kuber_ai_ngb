"""Inspect PhonePe crop and Paytm crops."""
from PIL import Image

def ascii_print(path, label, threshold=128):
    im = Image.open(path).convert("L")
    w, h = im.size
    print(f"\n{'='*20} {label} ({w}x{h}) {'='*20}")
    step_x = max(1, w // 80)
    step_y = max(1, h // 30)
    for y in range(0, h, step_y):
        line = ""
        for x in range(0, w, step_x):
            p = im.getpixel((x, y))
            line += " " if p > threshold else "#"
        if "#" in line:
            print(line)

ascii_print(r"C:\Users\sahil\Kuber-AI\backend\scripts\phonepe_amount_crop.png", "PhonePe Amount Crop")
ascii_print(r"C:\Users\sahil\Kuber-AI\backend\scripts\paytm1_crop.png", "Paytm 1 Crop")
ascii_print(r"C:\Users\sahil\Kuber-AI\backend\scripts\paytm2_crop.png", "Paytm 2 Crop")

