import os
import shutil
from typing import List, Dict, Any, Optional, Tuple
from dataclasses import dataclass
from PIL import Image

from app.core.config import settings
from app.core.logging import logger

try:
    import pytesseract
except ImportError:
    pytesseract = None

_WINDOWS_TESSERACT_PATHS: List[str] = [
    r"C:\Program Files\Tesseract-OCR\tesseract.exe",
    r"C:\Program Files (x86)\Tesseract-OCR\tesseract.exe",
]


def _configure_tesseract_cmd() -> None:
    if not pytesseract:
        logger.warning("[Tesseract] pytesseract package not installed — OCR unavailable.")
        return

    current_cmd = pytesseract.pytesseract.tesseract_cmd
    if os.path.isabs(current_cmd) and os.path.isfile(current_cmd):
        logger.info(f"[Tesseract] Using pre-configured binary: {current_cmd!r}")
        return

    if shutil.which(current_cmd):
        resolved = shutil.which(current_cmd)
        logger.info(f"[Tesseract] Binary found on PATH: {resolved!r}")
        return

    for path in _WINDOWS_TESSERACT_PATHS:
        if os.path.isfile(path):
            pytesseract.pytesseract.tesseract_cmd = path
            logger.info(f"[Tesseract] Configured from Windows install path: {path!r}")
            return

    user_local = os.path.join(
        os.path.expanduser("~"),
        "AppData", "Local", "Programs", "Tesseract-OCR", "tesseract.exe",
    )
    if os.path.isfile(user_local):
        pytesseract.pytesseract.tesseract_cmd = user_local
        logger.info(f"[Tesseract] Configured from user-local install path: {user_local!r}")
        return

    logger.warning(
        "[Tesseract] Binary not found on PATH or in known Windows locations. "
        "OCR will be unavailable unless GEMINI_API_KEY is configured."
    )


_configure_tesseract_cmd()


def is_tesseract_available() -> bool:
    if not pytesseract:
        return False
    try:
        cmd = pytesseract.pytesseract.tesseract_cmd
        if os.path.isabs(cmd):
            return os.path.isfile(cmd)
        return shutil.which(cmd) is not None
    except Exception:
        return False


@dataclass
class OcrWord:
    text: str
    conf: int
    left: int
    top: int
    width: int
    height: int
    line_num: int
    block_num: int


@dataclass
class OcrResult:
    raw_text: str
    lines: List[str]
    words: List[OcrWord]
    engine: str = "tesseract"
    char_boxes: Optional[List[Dict[str, Any]]] = None


def run_tesseract_ocr(img: Image.Image, psm: int = 3) -> OcrResult:
    """
    Runs Tesseract on PIL Image, extracting both plain text and word-level
    bounding boxes and confidence scores.
    """
    if not is_tesseract_available() or not pytesseract:
        return OcrResult(raw_text="", lines=[], words=[], engine="unavailable")

    config = f"--oem 3 --psm {psm}"
    try:
        data = pytesseract.image_to_data(img, lang="eng", config=config, output_type=pytesseract.Output.DICT)
    except Exception as e:
        logger.warning(f"[OCR] image_to_data failed: {e}")
        return OcrResult(raw_text="", lines=[], words=[], engine="tesseract_error")

    words: List[OcrWord] = []
    lines: List[str] = []
    curr_line_num = -1
    curr_line_words: List[str] = []

    for i in range(len(data.get("text", []))):
        w_text = data["text"][i].strip()
        conf = int(data["conf"][i]) if data["conf"][i] != "-1" else 0
        line_num = data["line_num"][i]
        block_num = data["block_num"][i]

        if line_num != curr_line_num:
            if curr_line_words:
                lines.append(" ".join(curr_line_words))
                curr_line_words = []
            curr_line_num = line_num

        if w_text:
            curr_line_words.append(w_text)
            words.append(OcrWord(
                text=w_text,
                conf=conf,
                left=data["left"][i],
                top=data["top"][i],
                width=data["width"][i],
                height=data["height"][i],
                line_num=line_num,
                block_num=block_num
            ))

    if curr_line_words:
        lines.append(" ".join(curr_line_words))

    raw_text = "\n".join(lines)

    # Optional character boxes for glyph inspection
    char_boxes = None
    try:
        boxes_raw = pytesseract.image_to_boxes(img, lang="eng", config=config)
        char_boxes = []
        im_h = img.height
        for b in boxes_raw.splitlines():
            parts = b.split()
            if len(parts) >= 6:
                c = parts[0]
                bx1, by1, bx2, by2 = int(parts[1]), int(parts[2]), int(parts[3]), int(parts[4])
                # Convert tesseract bottom-up y coordinates to standard top-down
                char_boxes.append({
                    "char": c,
                    "left": bx1,
                    "top": im_h - by2,
                    "right": bx2,
                    "bottom": im_h - by1,
                    "width": bx2 - bx1,
                    "height": by2 - by1
                })
    except Exception:
        pass

    return OcrResult(
        raw_text=raw_text,
        lines=lines,
        words=words,
        engine="tesseract",
        char_boxes=char_boxes
    )

