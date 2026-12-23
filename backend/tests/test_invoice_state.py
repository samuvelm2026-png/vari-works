from decimal import Decimal
import os
from unittest.mock import patch

import pytest
from pydantic import ValidationError

# Schema tests do not need a running database or an installed DB driver.
with patch.dict(os.environ, {'DATABASE_URL': 'postgresql+asyncpg://test:test@localhost/test', 'DATABASE_URL_SYNC': 'postgresql://test:test@localhost/test', 'JWT_SECRET_KEY': 'test'}):
    with patch('sqlalchemy.ext.asyncio.create_async_engine'):
        from app.schemas.invoice import InvoiceCreate
from app.services.gst_calculator import determine_supply_type, calculate_invoice, LineItemInput, GSTCalculationError


def payload(**kwargs):
    data = dict(direction='sales', invoice_date='2026-11-24', party_name='Test', line_items=[dict(description='Laptop', hsn_sac='84713010', quantity=2, rate=45000, gst_rate=18)])
    return InvoiceCreate(**(data | kwargs))


@pytest.mark.parametrize('code,expected', [('33','intra_state'), ('29','inter_state')])
def test_b2c(code, expected):
    invoice = payload(party_state_code=code, party_gstin=' ')
    assert invoice.party_gstin is None
    supply = determine_supply_type('33', invoice.party_state_code, invoice.is_export)
    assert supply == expected
    result = calculate_invoice([LineItemInput(Decimal(2), Decimal(45000), Decimal(0), Decimal(18))], supply)
    assert result.grand_total == Decimal(106200)
    assert result.total_igst == (Decimal(16200) if code == '29' else 0)
    assert result.total_cgst == (Decimal(8100) if code == '33' else 0)


def test_b2b_derived():
    assert payload(party_gstin=' 33aaaaa0000a1z5 ').party_state_code == '33'


@pytest.mark.parametrize('kwargs', [dict(party_gstin='33'), dict(party_state_code='99'), dict(party_gstin='33AAAAA0000A1Z5', party_state_code='29'), dict(is_lut_export=True), dict(line_items=[])])
def test_invalid(kwargs):
    with pytest.raises(ValidationError):
        payload(**kwargs)


def test_missing_state():
    with pytest.raises(GSTCalculationError):
        determine_supply_type('33', payload().party_state_code, False)


def test_export():
    invoice = payload(is_export=True, is_lut_export=True)
    assert determine_supply_type('33', invoice.party_state_code, invoice.is_export) == 'export'


def test_custom_industry_and_unit():
    invoice = payload(industry_details={'custom_industry':' Drone services '})
    assert invoice.industry_mode is None
    assert invoice.industry_details['custom_industry'] == 'Drone services'
    with pytest.raises(ValidationError):
        payload(industry_details={'custom_industry':' '})
    with pytest.raises(ValidationError):
        payload(industry_details={'custom_industry':'x'*51})
    from app.schemas.invoice import LineItemCreate
    assert LineItemCreate(description='Service', hsn_sac='9983', quantity=1, rate=100, gst_rate=18, unit='SESSION').unit == 'SESSION'
