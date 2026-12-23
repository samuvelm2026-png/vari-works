"""
Real bulk invoice import pipeline: CSV parsing, per-row validation,
in-memory dedupe (by party_name + invoice_date + first-line description),
and a row-level error report. Nothing is persisted until every row in the
batch passes validation (transactional import) -- this replaces the
original build's bulk-upload screen, which had no parser behind it.
"""
import csv
from datetime import date
import io
from dataclasses import dataclass, field
from decimal import Decimal, InvalidOperation

REQUIRED_COLUMNS = [
    "direction", "invoice_date", "party_name", "party_gstin",
    "description", "hsn_sac", "quantity", "unit", "rate", "discount_percent", "gst_rate",
]


@dataclass
class RowError:
    row_number: int
    field: str
    message: str


@dataclass
class BulkUploadResult:
    valid_rows: list[dict] = field(default_factory=list)
    errors: list[RowError] = field(default_factory=list)
    duplicate_row_numbers: list[int] = field(default_factory=list)
    total_rows: int = 0

    @property
    def is_clean(self) -> bool:
        return not self.errors and not self.duplicate_row_numbers


def parse_and_validate_csv(csv_bytes: bytes) -> BulkUploadResult:
    try:
        text = csv_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        return BulkUploadResult(errors=[RowError(0, "file", "Use UTF-8 CSV")])
    reader = csv.DictReader(io.StringIO(text))

    missing_cols = [c for c in REQUIRED_COLUMNS if c not in (reader.fieldnames or [])]
    result = BulkUploadResult()
    if missing_cols:
        result.errors.append(RowError(row_number=0, field="header", message=f"Missing required columns: {', '.join(missing_cols)}"))
        return result

    seen_keys: set[str] = set()
    for i, row in enumerate(reader, start=2):  # row 1 is the header
        result.total_rows += 1
        row_valid = True
        if None in row or any(v is None for v in row.values()):
            result.errors.append(RowError(i, "row", "Incorrect column count"))
            continue
        try:
            date.fromisoformat(row.get("invoice_date", ""))
        except ValueError:
            result.errors.append(RowError(i, "invoice_date", "Use YYYY-MM-DD"))
            row_valid = False

        if row.get("direction") not in ("sales", "purchase"):
            result.errors.append(RowError(i, "direction", "Must be 'sales' or 'purchase'"))
            row_valid = False

        if not row.get("party_name", "").strip():
            result.errors.append(RowError(i, "party_name", "Required"))
            row_valid = False

        gstin = row.get("party_gstin", "").strip()
        if gstin:
            from app.services.gstin_validator import validate_gstin_structure
            if not validate_gstin_structure(gstin):
                result.errors.append(RowError(i, "party_gstin", f"Invalid GSTIN structure: {gstin}"))
                row_valid = False

        for numeric_field in ("quantity", "rate", "discount_percent", "gst_rate"):
            try:
                value = Decimal(row.get(numeric_field, ""))
                if not value.is_finite() or value < 0 or (numeric_field == "quantity" and value == 0) or (numeric_field == "discount_percent" and value > 100):
                    raise InvalidOperation
            except (InvalidOperation, TypeError):
                result.errors.append(RowError(i, numeric_field, "Must be a valid number"))
                row_valid = False

        if row.get("gst_rate", "").strip() not in ("0", "5", "12", "18", "28"):
            result.errors.append(RowError(i, "gst_rate", "Must be one of 0, 5, 12, 18, 28"))
            row_valid = False

        dedupe_key = f"{row.get('party_name','').strip().lower()}|{row.get('invoice_date','').strip()}|{row.get('description','').strip().lower()}"
        if dedupe_key in seen_keys:
            result.duplicate_row_numbers.append(i)
            row_valid = False
        else:
            seen_keys.add(dedupe_key)

        if row_valid:
            result.valid_rows.append(row)

    return result


def csv_template_bytes() -> bytes:
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(REQUIRED_COLUMNS)
    writer.writerow(["sales", "2026-08-01", "Acme Traders", "27AAAAA0000A1Z5", "Widget A", "8471", "10", "NOS", "500.00", "0", "18"])
    return buf.getvalue().encode("utf-8")
