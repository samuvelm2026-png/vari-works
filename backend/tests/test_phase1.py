from decimal import Decimal
from io import BytesIO
from types import SimpleNamespace
from datetime import date
import uuid
import pytest
from pydantic import ValidationError
from openpyxl import load_workbook
from app.api.v1.insights import Export, excel
from app.api.v1.business import Task,Brand,Contact,Item
from app.services.manual_itc import compare
from fastapi import HTTPException

@pytest.mark.asyncio
async def test_safe_export():
    response=await excel(Export(columns=["Party","₹"],rows=[["=1+1",123.45],["தமிழ்",0]]),c=uuid.uuid4())
    sheet=load_workbook(BytesIO(response.body)).active
    assert sheet["A2"].data_type=="s"
    assert sheet["B2"].value==123.45
    assert sheet["A3"].value=="தமிழ்"

@pytest.mark.asyncio
async def test_reject_short_row():
    with pytest.raises(HTTPException):
        await excel(Export(columns=["A","B"],rows=[["x"]]),c=uuid.uuid4())

def test_task_status():
    data=dict(name="Packaging",project=uuid.uuid4(),staff="Sam",due=date.today())
    for status in ["Pending","In progress","Completed"]:
        assert Task(**data,progress=status).progress==status
    with pytest.raises(ValidationError):
        Task(**data,progress="Paid")

def test_previous_defaults():
    assert Brand(name="Invoice",layout="Classic").accent=="Plum"
    assert Contact(name="Customer",state="33").tags==""
    assert Item(name="Pen",unit="NOS",type="Goods",hsn_sac="9608",gst_rate=18,rate=1).category==""

def test_mismatch_tax_deltas():
    d="2026-12-01"
    party="33ABCDE1234F1Z5"
    bill=SimpleNamespace(invoice_number="P1",supplier_invoice_number="X",party_gstin=party,invoice_date=d,cgst_amount=Decimal("7.25"),sgst_amount=Decimal("10.5"),igst_amount=Decimal("0"))
    rows=[dict(invoice_number="X",supplier_gstin=party,invoice_date=d,cgst="9",sgst="9",igst="0")]
    assert compare([bill],rows)[0]["delta"]==["-1.75","1.5","0"]
    assert compare([bill,bill],rows)[0]["delta"] is None
