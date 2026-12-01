"""
Test algorithmic distinction between Indian Rupee symbol glyph '₹' and digit '2'.
"""
from PIL import Image

def analyze_glyph(im: Image.Image, name: str):
    # Convert to grayscale, threshold so text is 1 and background is 0
    im = im.convert("L")
    w, h = im.size
    
    # Auto-detect if background is light (most common in receipts)
    # Check border pixels
    borders = [im.getpixel((0, y)) for y in range(h)] + [im.getpixel((w-1, y)) for y in range(h)]
    mean_border = sum(borders) / len(borders)
    is_light_bg = mean_border > 128
    
    # Text mask: 1 = text pixel, 0 = bg
    grid = []
    for y in range(h):
        row = []
        for x in range(w):
            val = im.getpixel((x, y))
            is_text = (val < 128) if is_light_bg else (val > 128)
            row.append(1 if is_text else 0)
        grid.append(row)
        
    # Trim empty rows / cols
    row_sums = [sum(row) for row in grid]
    non_empty_y = [y for y, s in enumerate(row_sums) if s > 0]
    if not non_empty_y:
        print(f"{name}: EMPTY")
        return False
    min_y, max_y = non_empty_y[0], non_empty_y[-1]
    
    col_sums = [sum(grid[y][x] for y in range(min_y, max_y + 1)) for x in range(w)]
    non_empty_x = [x for x, s in enumerate(col_sums) if s > 0]
    if not non_empty_x:
        print(f"{name}: EMPTY")
        return False
    min_x, max_x = non_empty_x[0], non_empty_x[-1]
    
    trimmed_h = max_y - min_y + 1
    trimmed_w = max_x - min_x + 1
    
    # Calculate row fill percentage (width of text stroke in that row relative to trimmed_w)
    row_fills = []
    for y in range(min_y, max_y + 1):
        row_txt = [grid[y][x] for x in range(min_x, max_x + 1)]
        row_fills.append(sum(row_txt) / trimmed_w)
        
    # Check bottom 15% for horizontal base bar (typical in digit '2')
    bottom_start = int(trimmed_h * 0.85)
    bottom_rows = row_fills[bottom_start:]
    bottom_max_fill = max(bottom_rows) if bottom_rows else 0
    bottom_mean_fill = sum(bottom_rows) / len(bottom_rows) if bottom_rows else 0
    
    # Check middle 30%-55% for horizontal crossbar (typical in '₹')
    mid_start = int(trimmed_h * 0.30)
    mid_end = int(trimmed_h * 0.55)
    mid_rows = row_fills[mid_start:mid_end]
    mid_max_fill = max(mid_rows) if mid_rows else 0
    
    # Top 0-25% bar
    top_end = int(trimmed_h * 0.25)
    top_rows = row_fills[:top_end]
    top_max_fill = max(top_rows) if top_rows else 0
    
    # Rupee has a strong top bar (> 0.6) and a strong mid bar (> 0.5), but NO bottom base bar (< 0.55)
    # Digit '2' has a strong bottom base bar (> 0.65) and NO mid bar across the width (< 0.4)
    is_rupee = (mid_max_fill > 0.48) and (bottom_mean_fill < 0.50)
    is_digit_2 = (bottom_max_fill > 0.65) and (mid_max_fill < 0.45)
    
    print(f"[{name}] w={trimmed_w} h={trimmed_h} | top_max={top_max_fill:.2f} mid_max={mid_max_fill:.2f} bottom_mean={bottom_mean_fill:.2f} bottom_max={bottom_max_fill:.2f}")
    print(f"       -> is_rupee={is_rupee}, is_digit_2={is_digit_2}")
    return is_rupee

# Test on GPay first char
gpay_im = Image.open(r"C:\Users\sahil\Kuber-AI\backend\scripts\gpay_first_char.png")
analyze_glyph(gpay_im, "Google Pay ₹")

# Test on PhonePe first char
phonepe_im = Image.open(r"C:\Users\sahil\Kuber-AI\backend\scripts\phonepe_first_char.png")
analyze_glyph(phonepe_im, "PhonePe ₹")

# Test on actual digit '2' from Google pay ("19 Oct 2026")
# Left=418 top=770 w=88 h=31 -> "2026"
gpay_full = Image.open(r"backend/tests/fixtures/payment_receipts/google_pay/WhatsApp Image 2026-11-13 at 7.46.57 PM.jpeg")
digit_2_gpay = gpay_full.crop((418, 770, 418 + 22, 770 + 30))
analyze_glyph(digit_2_gpay, "Real Digit '2' from GPay")

# Test on actual digit '2' from PhonePe ("23 Feb 2026")
# left=292 top=63 w=28 h=18 -> "23"
phonepe_full = Image.open(r"backend/tests/fixtures/payment_receipts/phonepe/WhatsApp Image 2026-11-12 at 7.53.06 PM.jpeg")
digit_2_phonepe = phonepe_full.crop((292, 63, 292 + 14, 63 + 18))
analyze_glyph(digit_2_phonepe, "Real Digit '2' from PhonePe")

