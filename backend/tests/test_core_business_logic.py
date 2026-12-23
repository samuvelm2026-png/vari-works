from decimal import Decimal

import pytest

from app.services.financial_year import financial_year_for_date
from app.services.gst_calculator import GSTCalculationError, LineItemInput, calculate_invoice
from app.services.gstin_validator import extract_state_code, validate_gstin_structure
from datetime import date


class TestGSTCalculator:
    def test_intra_state_splits_cgst_sgst_evenly(self):
        items = [LineItemInput(quantity=Decimal("10"), rate=Decimal("500"), discount_percent=Decimal("0"), gst_rate=Decimal("18"))]
        result = calculate_invoice(items, supply_type="intra_state")
        assert result.total_cgst == Decimal("450.00")
        assert result.total_sgst == Decimal("450.00")
        assert result.total_igst == Decimal("0")
        assert result.grand_total == Decimal("5900")

    def test_inter_state_uses_igst_only(self):
        items = [LineItemInput(quantity=Decimal("10"), rate=Decimal("500"), discount_percent=Decimal("0"), gst_rate=Decimal("18"))]
        result = calculate_invoice(items, supply_type="inter_state")
        assert result.total_igst == Decimal("900.00")
        assert result.total_cgst == Decimal("0")
        assert result.total_sgst == Decimal("0")

    def test_export_with_lut_is_zero_rated(self):
        items = [LineItemInput(quantity=Decimal("10"), rate=Decimal("500"), discount_percent=Decimal("0"), gst_rate=Decimal("18"))]
        result = calculate_invoice(items, supply_type="export", is_zero_rated_export=True)
        assert result.total_cgst == result.total_sgst == result.total_igst == Decimal("0")
        assert result.grand_total == Decimal("5000")

    def test_export_without_lut_charges_igst(self):
        items = [LineItemInput(quantity=Decimal("10"), rate=Decimal("500"), discount_percent=Decimal("0"), gst_rate=Decimal("18"))]
        result = calculate_invoice(items, supply_type="export", is_zero_rated_export=False)
        assert result.total_igst == Decimal("900.00")

    def test_discount_applied_before_tax(self):
        items = [LineItemInput(quantity=Decimal("10"), rate=Decimal("500"), discount_percent=Decimal("10"), gst_rate=Decimal("18"))]
        result = calculate_invoice(items, supply_type="inter_state")
        assert result.subtotal_taxable_value == Decimal("4500.00")
        assert result.total_igst == Decimal("810.00")

    def test_rejects_unsupported_gst_rate(self):
        items = [LineItemInput(quantity=Decimal("1"), rate=Decimal("100"), discount_percent=Decimal("0"), gst_rate=Decimal("15"))]
        with pytest.raises(GSTCalculationError):
            calculate_invoice(items, supply_type="intra_state")

    def test_rejects_zero_quantity(self):
        items = [LineItemInput(quantity=Decimal("0"), rate=Decimal("100"), discount_percent=Decimal("0"), gst_rate=Decimal("18"))]
        with pytest.raises(GSTCalculationError):
            calculate_invoice(items, supply_type="intra_state")

    def test_rejects_empty_line_items(self):
        with pytest.raises(GSTCalculationError):
            calculate_invoice([], supply_type="intra_state")

    def test_multiple_line_items_aggregate_correctly(self):
        items = [
            LineItemInput(quantity=Decimal("2"), rate=Decimal("1000"), discount_percent=Decimal("0"), gst_rate=Decimal("12")),
            LineItemInput(quantity=Decimal("1"), rate=Decimal("500"), discount_percent=Decimal("0"), gst_rate=Decimal("5")),
        ]
        result = calculate_invoice(items, supply_type="intra_state")
        assert result.subtotal_taxable_value == Decimal("2500.00")
        assert len(result.line_results) == 2


class TestGSTINValidator:
    def test_valid_gstin_structure(self):
        assert validate_gstin_structure("27AAAAA0000A1Z5") is True

    def test_invalid_gstin_wrong_length(self):
        assert validate_gstin_structure("27AAAAA0000A1Z") is False

    def test_invalid_gstin_bad_pattern(self):
        assert validate_gstin_structure("ZZAAAAA0000A1Z5") is False

    def test_extracts_correct_state_code(self):
        assert extract_state_code("27AAAAA0000A1Z5") == "27"
        assert extract_state_code("33AAAAA0000A1Z5") == "33"


class TestFinancialYear:
    def test_april_starts_new_fy(self):
        assert financial_year_for_date(date(2026, 4, 1)) == "2026-27"

    def test_march_is_previous_fy(self):
        assert financial_year_for_date(date(2026, 3, 31)) == "2025-26"

    def test_mid_year(self):
        assert financial_year_for_date(date(2026, 8, 10)) == "2026-27"
