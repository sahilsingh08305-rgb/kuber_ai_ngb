import io
import os
from typing import Optional, Tuple
from PIL import Image, ImageOps, ImageFilter, ImageEnhance
from app.core.exceptions import FinancialValidationException

MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB limit
ALLOWED_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
ALLOWED_MIME_TYPES = {
    "image/png",
    "image/jpeg",
    "image/jpg",
    "image/pjpeg",
    "image/webp"
}


def validate_image_file(file_bytes: bytes, filename: str, content_type: Optional[str] = None) -> str:
    """
    Thoroughly validate image file size, extension, MIME type, magic bytes, and Pillow decoding.
    Returns the detected image format (PNG, JPEG, or WEBP).
    """
    if not file_bytes or len(file_bytes) == 0:
        raise FinancialValidationException("Uploaded file is empty (0 bytes).")

    if len(file_bytes) > MAX_FILE_SIZE_BYTES:
        raise FinancialValidationException(
            f"File size ({round(len(file_bytes) / (1024 * 1024), 2)} MB) exceeds maximum allowed limit of 5 MB."
        )

    ext = os.path.splitext(filename.lower())[1]
    if ext not in ALLOWED_EXTENSIONS:
        raise FinancialValidationException(
            f"Unsupported file extension '{ext}'. Allowed formats are PNG, JPG/JPEG, and WEBP."
        )

    if content_type and content_type.lower() not in ALLOWED_MIME_TYPES:
        raise FinancialValidationException(
            f"Invalid MIME type '{content_type}'. Must be a valid image (PNG, JPEG, or WEBP)."
        )

    is_png = file_bytes.startswith(b"\x89PNG\r\n\x1a\n")
    is_jpeg = file_bytes.startswith(b"\xff\xd8\xff")
    is_webp = len(file_bytes) >= 12 and file_bytes[:4] == b"RIFF" and file_bytes[8:12] == b"WEBP"

    if not (is_png or is_jpeg or is_webp):
        raise FinancialValidationException(
            "File signature mismatch. The file content does not match a valid PNG, JPEG, or WEBP image header."
        )

    try:
        with Image.open(io.BytesIO(file_bytes)) as pil_img:
            pil_img.verify()
            img_format = (pil_img.format or "UNKNOWN").upper()
    except Exception as e:
        raise FinancialValidationException(f"Corrupted or invalid image file could not be decoded: {str(e)}")

    return img_format


def load_and_preprocess_image(file_bytes: bytes) -> Image.Image:
    """
    Loads image from bytes, transposes EXIF orientation, converts to RGB,
    and upscales small images to ensure reliable OCR resolution.
    """
    raw_img = Image.open(io.BytesIO(file_bytes))
    img = ImageOps.exif_transpose(raw_img)
    if img.mode != "RGB":
        img = img.convert("RGB")

    w, h = img.size
    if w < 1000 or h < 1000:
        scale = max(1000 / w, 1000 / h)
        new_w, new_h = int(w * scale), int(h * scale)
        img = img.resize((new_w, new_h), Image.LANCZOS)

    return img


def is_dark_theme(img: Image.Image) -> bool:
    """Returns True if the image has predominantly dark background luminance."""
    gray = img.convert("L")
    w, h = gray.size
    try:
        data = gray.get_flattened_data() if hasattr(gray, "get_flattened_data") else gray.getdata()
        mean_lum = sum(data) / (w * h)
    except Exception:
        mean_lum = 200
    return mean_lum < 110


def prepare_ocr_variant(img: Image.Image, variant_type: str) -> Image.Image:
    """
    Prepares preprocessed image variant for OCR.
    - 'autocontrast_gray': standard grayscale with autocontrast
    - 'inverted_contrast': for dark mode cards
    - 'sharpened_contrast': for light mode cards with fine text
    """
    gray = img.convert("L")
    if variant_type == "autocontrast_gray":
        return ImageOps.autocontrast(gray)
    elif variant_type == "inverted_contrast":
        inv = ImageOps.invert(gray)
        return ImageEnhance.Contrast(inv).enhance(1.8)
    elif variant_type == "sharpened_contrast":
        sharp = gray.filter(ImageFilter.SHARPEN)
        return ImageEnhance.Contrast(sharp).enhance(1.8)
    return gray


def crop_amount_card_region(img: Image.Image) -> Image.Image:
    """
    Crops the upper-middle vertical band (10% to 62% height)
    where Indian UPI receipt amount cards typically reside.
    """
    w, h = img.size
    box = (0, int(h * 0.10), w, int(h * 0.62))
    crop = img.crop(box)
    return crop.resize((crop.width * 2, crop.height * 2), Image.LANCZOS)


def is_rupee_symbol_glyph(char_img: Image.Image) -> Tuple[bool, bool]:
    """
    Morphological analysis of a character image to distinguish the
    Indian Rupee Symbol ('₹') from the digit '2'.

    Structural distinction:
    - Rupee Symbol '₹':
        1. Top horizontal bar (high row fill > 0.6)
        2. Middle horizontal parallel crossbar (mid row fill > 0.48)
        3. NO horizontal base bar at the bottom (bottom row mean fill < 0.50)
    - Digit '2':
        1. Curved top (no full horizontal bar across the width)
        2. NO middle crossbar (mid row fill < 0.45)
        3. Prominent horizontal base line at the bottom (bottom max fill > 0.65)

    Returns (is_rupee, is_digit_2).
    """
    im = char_img.convert("L")
    w, h = im.size
    if w < 5 or h < 5:
        return False, False

    borders = [im.getpixel((0, y)) for y in range(h)] + [im.getpixel((w - 1, y)) for y in range(h)]
    mean_border = sum(borders) / len(borders)
    is_light_bg = mean_border > 128

    grid = []
    for y in range(h):
        row = []
        for x in range(w):
            val = im.getpixel((x, y))
            is_text = (val < 128) if is_light_bg else (val > 128)
            row.append(1 if is_text else 0)
        grid.append(row)

    row_sums = [sum(r) for r in grid]
    non_empty_y = [y for y, s in enumerate(row_sums) if s > 0]
    if not non_empty_y:
        return False, False
    min_y, max_y = non_empty_y[0], non_empty_y[-1]

    col_sums = [sum(grid[y][x] for y in range(min_y, max_y + 1)) for x in range(w)]
    non_empty_x = [x for x, s in enumerate(col_sums) if s > 0]
    if not non_empty_x:
        return False, False
    min_x, max_x = non_empty_x[0], non_empty_x[-1]

    trimmed_h = max_y - min_y + 1
    trimmed_w = max_x - min_x + 1
    if trimmed_h < 5 or trimmed_w < 5:
        return False, False

    row_fills = []
    for y in range(min_y, max_y + 1):
        row_txt = [grid[y][x] for x in range(min_x, max_x + 1)]
        row_fills.append(sum(row_txt) / trimmed_w)

    bottom_start = int(trimmed_h * 0.85)
    bottom_rows = row_fills[bottom_start:]
    bottom_max_fill = max(bottom_rows) if bottom_rows else 0
    bottom_mean_fill = sum(bottom_rows) / len(bottom_rows) if bottom_rows else 0

    mid_start = int(trimmed_h * 0.28)
    mid_end = int(trimmed_h * 0.58)
    mid_rows = row_fills[mid_start:mid_end]
    mid_max_fill = max(mid_rows) if mid_rows else 0

    top_end = int(trimmed_h * 0.25)
    top_rows = row_fills[:top_end]
    top_max_fill = max(top_rows) if top_rows else 0

    is_rupee = (mid_max_fill > 0.46) and (bottom_mean_fill < 0.50)
    is_digit_2 = (bottom_max_fill > 0.65) and (mid_max_fill < 0.45)

    return is_rupee, is_digit_2

