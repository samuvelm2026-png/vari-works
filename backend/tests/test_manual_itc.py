from types import SimpleNamespace
from decimal import Decimal
import pytest
from app.services.manual_itc import parse_statement, compare
HEADER=b'supplier_gstin,invoice_number,invoice_date,cgst,sgst,igst\n'
ROW=b'33ABCDE1234F1Z5,A1,2026-11-01,9,9,0\n'
def test_match_and_mismatch():
    rows=parse_statement(HEADER+ROW)
    p=SimpleNamespace(party_gstin='33ABCDE1234F1Z5',supplier_invoice_number='A1',invoice_date='2026-11-01',invoice_number='P1',cgst_amount=Decimal(9),sgst_amount=Decimal(9),igst_amount=Decimal(0))
    assert compare([p],rows)[0]['status']=='matched'
    p.cgst_amount=Decimal(8)
    assert compare([p],rows)[0]['status']=='tax_mismatch'
    assert compare([p,p],rows)[0]['status']=='duplicate_local'
    assert compare([],rows)[0]['status']=='missing_in_books'
def test_invalid():
    for raw in [HEADER+ROW+ROW, HEADER+ROW.replace(b',9,9,0',b',NaN,9,0'),HEADER]:
        with pytest.raises(ValueError): parse_statement(raw)
