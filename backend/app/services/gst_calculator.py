"""
GST calculation engine.

This is the single place tax math happens. Every invoice create/update
route calls into here rather than computing totals inline or trusting a
client-submitted total. Rules:

- intra-state supply  -> CGST + SGST, split evenly from the GST rate
- inter-state supply   -> IGST at the full GST rate
- export supply w/ LUT -> zero-rated (0 GST), regardless of the item's
  nominal gst_rate -- this fixes the original build's bug where EXPORT
  was reachable in calculation code but not selectable in the UI
- rounding is applied once, at the invoice level, not per line
"""
from dataclasses import dataclass, field
from decimal import ROUND_HALF_UP, Decimal

ALLOWED_GST_RATES = {Decimal("0"), Decimal("5"), Decimal("12"), Decimal("18"), Decimal("28")}


def _d(value) -> Decimal:
    return value if isinstance(value, Decimal) else Decimal(str(value))


@dataclass
class LineItemInput:
    quantity: Decimal
    rate: Decimal
    discount_percent: Decimal
    gst_rate: Decimal


@dataclass
class LineItemResult:
    taxable_value: Decimal
    cgst_amount: Decimal
    sgst_amount: Decimal
    igst_amount: Decimal
    line_total: Decimal


@dataclass
class InvoiceCalculationResult:
    line_results: list[LineItemResult] = field(default_factory=list)
    subtotal_taxable_value: Decimal = Decimal("0")
    total_cgst: Decimal = Decimal("0")
    total_sgst: Decimal = Decimal("0")
    total_igst: Decimal = Decimal("0")
    round_off: Decimal = Decimal("0")
    grand_total: Decimal = Decimal("0")


class GSTCalculationError(ValueError):
    pass


def _round2(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def calculate_line_item(item: LineItemInput, supply_type: str, is_zero_rated_export: bool) -> LineItemResult:
    if item.gst_rate not in ALLOWED_GST_RATES:
        raise GSTCalculationError(f"Unsupported GST rate: {item.gst_rate}. Allowed: {sorted(ALLOWED_GST_RATES)}")
    if item.quantity <= 0:
        raise GSTCalculationError("Quantity must be greater than zero")
    if item.rate < 0:
        raise GSTCalculationError("Rate cannot be negative")
    if not (0 <= item.discount_percent <= 100):
        raise GSTCalculationError("Discount percent must be between 0 and 100")

    gross = item.quantity * item.rate
    discount_amount = gross * (item.discount_percent / Decimal("100"))
    taxable_value = _round2(gross - discount_amount)

    effective_rate = Decimal("0") if is_zero_rated_export else item.gst_rate

    cgst = sgst = igst = Decimal("0")
    if supply_type == "intra_state":
        half_rate = effective_rate / Decimal("2")
        cgst = _round2(taxable_value * half_rate / Decimal("100"))
        sgst = _round2(taxable_value * half_rate / Decimal("100"))
    elif supply_type == "inter_state":
        igst = _round2(taxable_value * effective_rate / Decimal("100"))
    elif supply_type == "export":
        # zero-rated under LUT; if not under LUT, treat like inter-state (IGST payable then claimed as refund)
        if not is_zero_rated_export:
            igst = _round2(taxable_value * effective_rate / Decimal("100"))
    else:
        raise GSTCalculationError(f"Unknown supply_type: {supply_type}")

    line_total = _round2(taxable_value + cgst + sgst + igst)
    return LineItemResult(taxable_value=taxable_value, cgst_amount=cgst, sgst_amount=sgst, igst_amount=igst, line_total=line_total)


def calculate_invoice(
    line_items: list[LineItemInput],
    supply_type: str,
    is_zero_rated_export: bool = False,
) -> InvoiceCalculationResult:
    if not line_items:
        raise GSTCalculationError("Invoice must have at least one line item")

    result = InvoiceCalculationResult()
    for item in line_items:
        line_result = calculate_line_item(item, supply_type, is_zero_rated_export)
        result.line_results.append(line_result)
        result.subtotal_taxable_value += line_result.taxable_value
        result.total_cgst += line_result.cgst_amount
        result.total_sgst += line_result.sgst_amount
        result.total_igst += line_result.igst_amount

    raw_total = result.subtotal_taxable_value + result.total_cgst + result.total_sgst + result.total_igst
    rounded_total = raw_total.quantize(Decimal("1"), rounding=ROUND_HALF_UP)
    result.round_off = _round2(rounded_total - raw_total)
    result.grand_total = rounded_total

    return result


def determine_supply_type(company_state_code: str, party_state_code: str | None, is_export: bool) -> str:
    if is_export:
        return "export"
    if party_state_code is None:
        raise GSTCalculationError("party_state_code is required for domestic supply")
    return "intra_state" if company_state_code == party_state_code else "inter_state"
