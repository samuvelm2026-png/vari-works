from app.services.tax_utilization import estimate_utilization
from decimal import Decimal

def test_no_cross_credit():
    r=estimate_utilization({'igst':0,'cgst':20000,'sgst':20000},{'igst':0,'cgst':0,'sgst':40000})
    assert r['cash']['cgst']==Decimal(20000)
    assert r['cash']['sgst']==0

def test_igst_first():
    r=estimate_utilization({'igst':10,'cgst':20,'sgst':30},{'igst':40,'cgst':0,'sgst':0})
    assert r['cash']['igst']==0 and r['cash']['sgst']==20
