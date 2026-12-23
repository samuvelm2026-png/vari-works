import re
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_active_company_id
from app.models.invoice import Invoice, InvoiceDirection, InvoiceStatus
from app.models.payment import Challan
from app.models.company import Company
from app.schemas.payment import ChallanCalculationResponse, ChallanResponse
from app.services.gstn_client import GSTNNotConfiguredError, generate_payment_challan

router = APIRouter(prefix="/payments", tags=["payments"])
PERIOD_RE = re.compile(r"^\d{4}-\d{2}$")


@router.get("/liability/{period}", response_model=ChallanCalculationResponse)
async def calculate_liability(period: str, company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    if not PERIOD_RE.match(period):
        raise HTTPException(status_code=400, detail="period must be in YYYY-MM format")

    sales = (await db.execute(select(Invoice).where(
        Invoice.company_id == company_id, Invoice.direction == InvoiceDirection.SALES,
        Invoice.status.in_([InvoiceStatus.PENDING, InvoiceStatus.FINALIZED]), Invoice.invoice_date.like(f"{period}%"),
    ))).scalars().all()
    purchases = (await db.execute(select(Invoice).where(
        Invoice.company_id == company_id, Invoice.direction == InvoiceDirection.PURCHASE,
        Invoice.status.in_([InvoiceStatus.PENDING, InvoiceStatus.FINALIZED]), Invoice.invoice_date.like(f"{period}%"),
    ))).scalars().all()

    output_liability = sum((s.cgst_amount + s.sgst_amount + s.igst_amount for s in sales), Decimal("0"))
    itc_offset = Decimal("0")  # Never offset unverified purchase tax
    net_cash_payable = max(output_liability - itc_offset, Decimal("0"))

    return ChallanCalculationResponse(period=period, output_liability=output_liability, itc_offset=itc_offset, net_cash_payable=net_cash_payable)


@router.post("/challan/{period}", response_model=ChallanResponse, status_code=201)
async def create_challan(period: str, company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    """Persists the liability calculation as a draft challan. CPIN generation
    requires the real GSTN payment gateway -- see services/gstn_client.py.
    No random CPIN is ever generated here."""
    calc = await calculate_liability(period, company_id, db)

    challan = Challan(
        company_id=company_id, period=period,
        output_liability=calc.output_liability, itc_offset=calc.itc_offset,
        net_cash_payable=calc.net_cash_payable, status="draft",
    )
    db.add(challan)
    await db.commit()
    await db.refresh(challan)
    return challan


@router.post("/challan/{challan_id}/generate-cpin", response_model=ChallanResponse)
async def generate_cpin(challan_id: UUID, company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    challan = await db.get(Challan, challan_id)
    if challan is None or challan.company_id != company_id:
        raise HTTPException(status_code=404, detail="Challan not found")

    try:
        result = await generate_payment_challan(gstin=(await db.get(Company, company_id)).gstin, period=challan.period, amount=challan.net_cash_payable)
        challan.cpin = result["cpin"]
        challan.status = "generated"
    except GSTNNotConfiguredError as e:
        raise HTTPException(status_code=501, detail=str(e))
    except NotImplementedError as e:
        raise HTTPException(status_code=501, detail=str(e))

    await db.commit()
    await db.refresh(challan)
    return challan

from pydantic import BaseModel, Field
from app.services.tax_utilization import estimate_utilization
class TaxHeads(BaseModel):
    igst: Decimal = Field(ge=0,max_digits=14,decimal_places=2)
    cgst: Decimal = Field(ge=0,max_digits=14,decimal_places=2)
    sgst: Decimal = Field(ge=0,max_digits=14,decimal_places=2)
class UtilizationInput(BaseModel):
    liability: TaxHeads
    eligible_credit: TaxHeads
@router.post('/estimate-utilization')
async def utilization_preview(payload: UtilizationInput, company_id: UUID = Depends(get_current_active_company_id)):
    return {'estimate':estimate_utilization(payload.liability.model_dump(),payload.eligible_credit.model_dump()),'warning':'Illustrative only; user-entered eligible credit, excludes RCM, ledger balances and statutory restrictions. Not used for challans or returns.'}
