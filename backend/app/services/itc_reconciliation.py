"""
ITC reconciliation against locally stored purchase invoices.

Real logic: missing-GSTIN flags and high-ITC-vs-liability warnings.
NOT real yet: matching against GSTR-2B. That requires a GSTN-authenticated
download of the 2B statement (services/gstn_client.py, disabled until
GSTN_GSP_ENABLED=true + credentials are set) followed by invoice-level
matching with a tolerance rule. Until then `gstr2b_matched` stays False
and `match_status` stays "not_synced" -- never a fabricated "matched".
"""
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.invoice import Invoice, InvoiceDirection, InvoiceStatus

HIGH_ITC_WARNING_THRESHOLD = Decimal("1.5")  # ITC > 1.5x sales tax liability triggers a warning


async def build_itc_reconciliation(db: AsyncSession, company_id: UUID, period: str) -> dict:
    purchase_result = await db.execute(
        select(Invoice).where(
            Invoice.company_id == company_id, Invoice.direction == InvoiceDirection.PURCHASE,
            Invoice.status.in_([InvoiceStatus.PENDING, InvoiceStatus.FINALIZED]), Invoice.invoice_date.like(f"{period}%"),
        )
    )
    sales_result = await db.execute(
        select(Invoice).where(
            Invoice.company_id == company_id, Invoice.direction == InvoiceDirection.SALES,
            Invoice.status.in_([InvoiceStatus.PENDING, InvoiceStatus.FINALIZED]), Invoice.invoice_date.like(f"{period}%"),
        )
    )
    purchases = purchase_result.scalars().all()
    sales = sales_result.scalars().all()

    total_itc = sum((p.cgst_amount + p.sgst_amount + p.igst_amount for p in purchases), Decimal("0"))
    total_output_tax = sum((s.cgst_amount + s.sgst_amount + s.igst_amount for s in sales), Decimal("0"))

    missing_gstin = [
        {"invoice_id": str(p.id), "invoice_number": p.invoice_number, "party_name": p.party_name}
        for p in purchases if not p.party_gstin
    ]

    high_itc_warning = total_output_tax > 0 and total_itc > total_output_tax * HIGH_ITC_WARNING_THRESHOLD

    return {
        "period": period,
        "total_purchase_invoices": len(purchases),
        "total_itc_claimed_locally": str(total_itc),
        "total_output_tax": str(total_output_tax),
        "missing_supplier_gstin": missing_gstin,
        "missing_supplier_gstin_count": len(missing_gstin),
        "high_itc_warning": high_itc_warning,
        "gstr2b_matched": False,
        "match_status": "not_synced",  # not_synced | synced | partially_matched | fully_matched
        "mismatch_count": None,  # populated only once real 2B sync exists
    }
