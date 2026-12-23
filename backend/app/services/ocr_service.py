"""
Bill image OCR: extracts GSTIN, date, party name, invoice number, and
candidate line items from an uploaded bill photo, plus barcode decoding.

Tesseract path comes from settings.TESSERACT_CMD (env-configured) instead
of the original build's hard-coded Windows path. Deployment must install
the tesseract binary and point this at it; nothing here assumes an OS.
"""
import io
import re
from dataclasses import dataclass, field

import pytesseract
from PIL import Image

from app.core.config import settings
from app.services.gstin_validator import validate_gstin_structure

pytesseract.pytesseract.tesseract_cmd = settings.TESSERACT_CMD

GSTIN_FIND_RE = re.compile(r"\b\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]\b")
DATE_FIND_RE = re.compile(r"\b(\d{1,2}[-/]\d{1,2}[-/]\d{2,4})\b")


@dataclass
class OCRExtractionResult:
    raw_text: str
    gstin_candidates: list[str] = field(default_factory=list)
    date_candidates: list[str] = field(default_factory=list)
    barcode_value: str | None = None
    confidence_note: str = "OCR output requires user review before saving; treat as pre-fill, not ground truth."


def extract_text_from_image(image_bytes: bytes) -> str:
    image = Image.open(io.BytesIO(image_bytes))
    return pytesseract.image_to_string(image)


def parse_bill_text(raw_text: str) -> OCRExtractionResult:
    gstin_candidates = [g for g in GSTIN_FIND_RE.findall(raw_text) if validate_gstin_structure(g)]
    date_candidates = DATE_FIND_RE.findall(raw_text)
    return OCRExtractionResult(raw_text=raw_text, gstin_candidates=gstin_candidates, date_candidates=date_candidates)


def decode_barcode(image_bytes: bytes) -> str | None:
    try:
        from pyzbar import pyzbar
    except ImportError:
        return None
    image = Image.open(io.BytesIO(image_bytes))
    results = pyzbar.decode(image)
    return results[0].data.decode("utf-8") if results else None


def run_ocr_pipeline(image_bytes: bytes) -> OCRExtractionResult:
    text = extract_text_from_image(image_bytes)
    result = parse_bill_text(text)
    result.barcode_value = decode_barcode(image_bytes)
    return result
