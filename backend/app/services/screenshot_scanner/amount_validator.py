import re
from decimal import Decimal, InvalidOperation
from typing import Optional, Dict, Any, List, Tuple
from PIL import Image
from app.services.screenshot_scanner.image_processor import is_rupee_symbol_glyph

_CURRENCY_MARKER = r"(?:₹|¥|Rs\.?|INR|र\.?)"
_NUM_PATTERN = r"[0-9]+(?:,[0-9]{3})*(?:\.[0-9]{1,2})?"


def is_exclusion(raw: str) -> bool:
    """Return True if the raw numeric string should be excluded."""
    if "%" in raw:
        return True
    digits_only = re.sub(r"[,.\s]", "", raw)
    n = len(digits_only)
    # UTR (12 digits), mobile / account (10 digits)
    if n in (10, 12) and "." not in raw:
        return True
    # Standalone 4-digit year (1990-2040)
    if n == 4 and "." not in raw and "," not in raw:
        try:
            val = int(digits_only)
            if 1990 <= val <= 2040:
                return True
        except ValueError:
            pass
    return False


def to_decimal(raw: str) -> Optional[Decimal]:
    """Clean commas/spaces and try to parse as Decimal."""
    clean = raw.replace(",", "").strip()
    try:
        val = Decimal(clean)
        if Decimal("0.01") <= val <= Decimal("50000000.00"):
            return val
    except (InvalidOperation, ValueError):
        pass
    return None


def normalize_words_text(raw_text: str) -> str:
    """Fix OCR word concatenations commonly seen on Indian UPI receipts."""
    norm = re.sub(
        r"(hundred|thousand|lakh|crore|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|zero)"
        r"(and|rupees?|paise|only)",
        r"\1 \2",
        raw_text,
        flags=re.IGNORECASE
    )
    norm = re.sub(r"(and|rupees?|paise)(only)", r"\1 \2", norm, flags=re.IGNORECASE)
    return norm


def parse_indian_number_words(word_text: Optional[str]) -> Optional[int]:
    if not word_text:
        return None
    _ONES = {
        "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4,
        "five": 5, "six": 6, "seven": 7, "eight": 8, "nine": 9,
        "ten": 10, "eleven": 11, "twelve": 12, "thirteen": 13,
        "fourteen": 14, "fifteen": 15, "sixteen": 16, "seventeen": 17,
        "eighteen": 18, "nineteen": 19,
    }
    _TENS = {
        "twenty": 20, "thirty": 30, "forty": 40, "fifty": 50,
        "sixty": 60, "seventy": 70, "eighty": 80, "ninety": 90,
    }
    tokens = re.sub(r"[^a-z\s]", "", word_text.lower()).split()
    if not any(t in _ONES or t in _TENS or t in ("hundred", "thousand", "lakh", "crore") for t in tokens):
        return None
    result_val, current = 0, 0
    for tok in tokens:
        if tok in _ONES:
            current += _ONES[tok]
        elif tok in _TENS:
            current += _TENS[tok]
        elif tok == "hundred":
            current = current * 100 if current else 100
        elif tok == "thousand":
            result_val += current * 1000
            current = 0
        elif tok == "lakh":
            result_val += current * 100_000
            current = 0
        elif tok == "crore":
            result_val += current * 10_000_000
            current = 0
    return result_val + current


def extract_words_amount(full_text: str) -> Optional[Decimal]:
    """Extracts amount in words from full receipt text (Format A, B, or C)."""
    lo = normalize_words_text(full_text).lower()

    # Format A: "... Rupees [and N Paise] [Only]"
    pat_suffix_rupees = re.compile(
        r"((?:[a-z]+\s+){1,20})"
        r"(?:rupees?)\s*"
        r"(?:and\s+((?:[a-z]+\s+){1,5})"
        r"paise\s*)?"
        r"(?:only\b)?",
        re.IGNORECASE,
    )
    # Format B: "... and N Paise Only" (without explicit Rupees)
    pat_paise_only = re.compile(
        r"((?:[a-z]+\s+){1,20}?)"
        r"and\s+"
        r"((?:[a-z]+\s+){1,5})"
        r"paise\s*"
        r"(?:only\b)?",
        re.IGNORECASE,
    )
    # Format C: "Rupees ... [and N Paise] Only" (Paytm / BHIM standard prefix)
    pat_prefix_rupees = re.compile(
        r"(?<![a-z])(?:rupees?)\s+"
        r"((?:[a-z]+\s+){1,20}?)"
        r"(?:and\s+((?:[a-z]+\s+){1,5})paise\s*)?"
        r"(?:only\b)",
        re.IGNORECASE,
    )

    def _try_pattern(pat: re.Pattern) -> Optional[Decimal]:
        for m in pat.finditer(lo):
            rupees_words = m.group(1) or ""
            paise_words = m.group(2) if m.lastindex and m.lastindex >= 2 else ""
            rupees_val = parse_indian_number_words(rupees_words)
            paise_val = parse_indian_number_words(paise_words) or 0
            if rupees_val is not None and rupees_val > 0:
                total = Decimal(str(rupees_val)) + Decimal(str(paise_val)) / 100
                if Decimal("0.01") <= total <= Decimal("50000000.00"):
                    return total
        return None

    res = _try_pattern(pat_suffix_rupees)
    if res is not None:
        return res
    res = _try_pattern(pat_prefix_rupees)
    if res is not None:
        return res
    return _try_pattern(pat_paise_only)


def verify_and_correct_rupee_prefix(
    raw_number_str: str,
    full_image: Optional[Image.Image],
    char_boxes: Optional[List[Dict[str, Any]]],
    word_box: Optional[Dict[str, int]] = None
) -> Tuple[str, bool]:
    """
    Given an OCR number string like '294.56' or '2144.65', checks if the
    first character's bounding box corresponds to an actual Indian Rupee Symbol
    using morphological glyph analysis.

    Returns:
        (corrected_raw_str, was_corrected)
        If verified as ₹: returns ('94.56', True)
        If verified as digit '2' or cannot verify: returns ('294.56', False)
    """
    if not full_image or not char_boxes:
        return raw_number_str, False

    # Check if raw_number_str starts with '2', '7', or '8' and has at least 2 remaining characters
    if not (len(raw_number_str) >= 3 and raw_number_str[0] in ("2", "7", "8")):
        return raw_number_str, False

    lead_char = raw_number_str[0]
    matched_box = None

    if word_box:
        # Match char box closest to word_box's top-left
        w_left = word_box.get("left", 0)
        w_top = word_box.get("top", 0)
        best_dist = 999999
        for b in char_boxes:
            if b["char"] == lead_char:
                dist = abs(b["left"] - w_left) + abs(b["top"] - w_top)
                if dist < best_dist and dist < 100:
                    best_dist = dist
                    matched_box = b
    else:
        # If no word_box provided, find char_box matching lead_char
        for b in char_boxes:
            if b["char"] == lead_char:
                matched_box = b
                break

    if not matched_box:
        return raw_number_str, False

    # Crop the character with small padding
    pad = 2
    x1 = max(0, matched_box["left"] - pad)
    y1 = max(0, matched_box["top"] - pad)
    x2 = min(full_image.width, matched_box["right"] + pad)
    y2 = min(full_image.height, matched_box["bottom"] + pad)

    if x2 - x1 < 5 or y2 - y1 < 5:
        return raw_number_str, False

    char_crop = full_image.crop((x1, y1, x2, y2))
    is_rupee, is_digit_2 = is_rupee_symbol_glyph(char_crop)

    if is_rupee and not is_digit_2:
        # Verified as Rupee symbol!
        return raw_number_str[1:], True

    return raw_number_str, False
