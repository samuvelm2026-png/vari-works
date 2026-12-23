import csv
from decimal import Decimal
import io
from collections import defaultdict
from uuid import UUID

from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_active_company_id
from app.models.invoice import Invoice, InvoiceDirection, InvoiceStatus

from app.services.platform_ops import ProcessingRoute

router = APIRouter(route_class=ProcessingRoute, prefix="/reports", tags=["reports"])


async def _fetch_invoices(db: AsyncSession, company_id: UUID):
    result = await db.execute(select(Invoice).where(Invoice.company_id == company_id, Invoice.status.in_([InvoiceStatus.PENDING, InvoiceStatus.FINALIZED])))
    return result.scalars().all()


@router.get("/summary")
async def reports_summary(company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    invoices = await _fetch_invoices(db, company_id)

    monthly = defaultdict(lambda: {"sales": Decimal("0"), "purchases": Decimal("0")})
    tax_split = {"cgst": Decimal("0"), "sgst": Decimal("0"), "igst": Decimal("0")}

    input_tax = {k: Decimal("0") for k in tax_split}
    for inv in invoices:
        month_key = inv.invoice_date[:7]
        if inv.direction == InvoiceDirection.SALES:
            monthly[month_key]["sales"] += inv.grand_total
        else:
            monthly[month_key]["purchases"] += inv.grand_total
        target = tax_split if inv.direction == InvoiceDirection.SALES else input_tax
        target["cgst"] += inv.cgst_amount
        target["sgst"] += inv.sgst_amount
        target["igst"] += inv.igst_amount

    return {
        "monthly_sales_vs_purchases": [{"month": k, **v} for k, v in sorted(monthly.items())],
        "tax_distribution": tax_split,
        "input_tax_distribution": input_tax,
        "total_invoices": len(invoices),
    }


@router.get("/export.csv")
async def export_report_csv(company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    """Real export handler -- the original build's export button had no
    handler connected. Streams a CSV of every non-draft invoice."""
    invoices = await _fetch_invoices(db, company_id)

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["invoice_number", "direction", "invoice_date", "party_name", "party_gstin", "taxable_value", "cgst", "sgst", "igst", "grand_total", "status"])
    for inv in invoices:
        writer.writerow([
            inv.invoice_number, inv.direction.value, inv.invoice_date, inv.party_name, inv.party_gstin or "",
            inv.taxable_value, inv.cgst_amount, inv.sgst_amount, inv.igst_amount, inv.grand_total, inv.status.value,
        ])
    buf.seek(0)

    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=vari_works_report.csv"},
    )
