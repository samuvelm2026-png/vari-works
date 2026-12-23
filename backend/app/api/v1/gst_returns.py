import re
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Path
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_active_company_id
from app.services.return_aggregator import build_gstr1_summary, build_gstr3b_summary, build_gstr9_summary

router = APIRouter(prefix="/gst-returns", tags=["gst-returns"])

PERIOD_RE = re.compile(r"^\d{4}-\d{2}$")
FY_RE = re.compile(r"^\d{4}-\d{2}$")


@router.get("/gstr1/{period}")
async def get_gstr1(period: str = Path(...), company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    if not PERIOD_RE.match(period):
        raise HTTPException(status_code=400, detail="period must be in YYYY-MM format")
    return await build_gstr1_summary(db, company_id, period)


@router.get("/gstr3b/{period}")
async def get_gstr3b(period: str = Path(...), company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    if not PERIOD_RE.match(period):
        raise HTTPException(status_code=400, detail="period must be in YYYY-MM format")
    return await build_gstr3b_summary(db, company_id, period)


@router.get("/gstr9/{financial_year}")
async def get_gstr9(financial_year: str = Path(...), company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    if not FY_RE.match(financial_year):
        raise HTTPException(status_code=400, detail="financial_year must be in YYYY-YY format, e.g. 2026-27")
    return await build_gstr9_summary(db, company_id, financial_year)


@router.get("/gstr4/{financial_year}")
async def get_gstr4(financial_year: str, company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    if not FY_RE.fullmatch(financial_year) or (int(financial_year[:4])+1)%100 != int(financial_year[-2:]):
        raise HTTPException(422,"Use a consecutive financial year, for example 2026-27")
    from sqlalchemy import func, select
    from app.models.invoice import Invoice, InvoiceStatus
    result = await db.execute(select(Invoice.direction, func.count(Invoice.id), func.sum(Invoice.taxable_value),
        func.sum(Invoice.grand_total)).where(Invoice.company_id==company_id, Invoice.financial_year==financial_year,
        Invoice.status.in_([InvoiceStatus.PENDING,InvoiceStatus.FINALIZED])).group_by(Invoice.direction))
    return {"return_type":"GSTR-4 preparation worksheet","financial_year":financial_year,"is_filing_ready":False,
        "registers":[{"direction":direction.value,"invoice_count":count,"taxable_value":str(value),"gross_value":str(total)}
                     for direction,count,value,total in result],
        "review":"Local invoice registers only. Review scheme eligibility, adjustments and payments separately before filing."}
