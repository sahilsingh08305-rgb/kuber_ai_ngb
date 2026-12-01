from PIL import Image

def ascii_char(path, label):
    im = Image.open(path).convert("L")
    w, h = im.size
    print(f"\n--- {label} ({w}x{h}) ---")
    for y in range(0, h, 2):
        line = ""
        for x in range(0, w):
            p = im.getpixel((x, y))
            line += " " if p > 128 else "#"
        print(line)

ascii_char(r"C:\Users\sahil\Kuber-AI\backend\scripts\gpay_first_char.png", "Google Pay First Char")
ascii_char(r"C:\Users\sahil\Kuber-AI\backend\scripts\phonepe_first_char.png", "PhonePe First Char")

