"""
Aggregates stored invoice data into GSTR-1 / GSTR-3B / GSTR-9 summaries.

Everything here is real local computation over persisted invoices. What
it explicitly does NOT do is produce a GSTN-portal-ready filing payload --
that requires validating against GSTN's published JSON schema per return
type and submitting through an authorized GSP, which lives in
services/gstn_client.py as a disabled-by-default stub (see GSTN_GSP_ENABLED).
Treat the output of this module as a filing *summary*, not a filing.
"""
from collections import defaultdict
from decimal import Decimal
from uuid import UUID

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.models.invoice import Invoice, InvoiceDirection, InvoiceStatus, SupplyType


def _classify_b2b_b2c(invoice: Invoice) -> str:
    if invoice.supply_type == SupplyType.EXPORT:
        return "export"
    if invoice.party_gstin:
        return "b2b"
    threshold = Decimal("100000") if invoice.invoice_date >= "2024-08-01" else Decimal("250000")
    return "b2c_large" if invoice.supply_type == SupplyType.INTER_STATE and invoice.grand_total > threshold else "b2c_small"


async def build_gstr1_summary(db: AsyncSession, company_id: UUID, period: str) -> dict:
    """period format: 'YYYY-MM'"""
    result = await db.execute(
        select(Invoice).where(
            Invoice.company_id == company_id,
            Invoice.direction == InvoiceDirection.SALES,
            Invoice.status.in_([InvoiceStatus.PENDING, InvoiceStatus.FINALIZED]),
            Invoice.invoice_date.like(f"{period}%"),
        )
    )
    invoices = result.scalars().all()

    buckets: dict[str, list[Invoice]] = defaultdict(list)
    for inv in invoices:
        buckets[_classify_b2b_b2c(inv)].append(inv)

    def _totals(items: list[Invoice]) -> dict:
        return {
            "count": len(items),
            "taxable_value": str(sum((i.taxable_value for i in items), Decimal("0"))),
            "cgst": str(sum((i.cgst_amount for i in items), Decimal("0"))),
            "sgst": str(sum((i.sgst_amount for i in items), Decimal("0"))),
            "igst": str(sum((i.igst_amount for i in items), Decimal("0"))),
        }

    return {
        "period": period,
        "return_type": "GSTR-1",
        "is_filing_ready": False,  # honest flag -- flip only once schema-validated + GSP-submitted
        "sections": {
            "b2b": _totals(buckets["b2b"]),
            "b2c_large": _totals(buckets["b2c_large"]),
            "b2c_small": _totals(buckets["b2c_small"]),
            "export": _totals(buckets["export"]),
        },
        "invoices": [
            {"invoice_number": i.invoice_number, "invoice_date": i.invoice_date, "party_gstin": i.party_gstin, "grand_total": str(i.grand_total)}
            for i in invoices
        ],
    }


async def build_gstr3b_summary(db: AsyncSession, company_id: UUID, period: str) -> dict:
    sales_result = await db.execute(
        select(Invoice).where(
            Invoice.company_id == company_id, Invoice.direction == InvoiceDirection.SALES,
            Invoice.status.in_([InvoiceStatus.PENDING, InvoiceStatus.FINALIZED]), Invoice.invoice_date.like(f"{period}%"),
        )
    )
    purchase_result = await db.execute(
        select(Invoice).where(
            Invoice.company_id == company_id, Invoice.direction == InvoiceDirection.PURCHASE,
            Invoice.status.in_([InvoiceStatus.PENDING, InvoiceStatus.FINALIZED]), Invoice.invoice_date.like(f"{period}%"),
        )
    )
    sales = sales_result.scalars().all()
    purchases = purchase_result.scalars().all()

    output_tax = sum((i.cgst_amount + i.sgst_amount + i.igst_amount for i in sales), Decimal("0"))
    potential_itc = sum((i.cgst_amount + i.sgst_amount + i.igst_amount for i in purchases), Decimal("0"))
    eligible_itc = Decimal("0")  # No verified credit source yet
    net_payable = max(output_tax - eligible_itc, Decimal("0"))
    balance_itc = max(eligible_itc - output_tax, Decimal("0"))

    return {
        "period": period,
        "return_type": "GSTR-3B",
        "outward_taxable_supplies": str(sum((i.taxable_value for i in sales), Decimal("0"))),
        "output_tax": str(output_tax),
        "eligible_itc": str(eligible_itc),
        "potential_itc": str(potential_itc),
        "is_filing_ready": False,
        "warning": "Unverified ITC excluded; not a final tax liability",
        "net_tax_payable": str(net_payable),
        "balance_itc_carried_forward": str(balance_itc),
        "sales_invoice_count": len(sales),
        "purchase_invoice_count": len(purchases),
    }


async def build_gstr9_summary(db: AsyncSession, company_id: UUID, financial_year: str) -> dict:
    start, end = financial_year.split("-")
    year_prefix_months = [f"{start}-{m:02d}" for m in range(4, 13)] + [f"20{end}-{m:02d}" for m in range(1, 4)]

    sales_result = await db.execute(
        select(Invoice).where(
            Invoice.company_id == company_id, Invoice.direction == InvoiceDirection.SALES,
            Invoice.status.in_([InvoiceStatus.PENDING, InvoiceStatus.FINALIZED]), Invoice.financial_year == financial_year,
        )
    )
    purchase_result = await db.execute(
        select(Invoice).where(
            Invoice.company_id == company_id, Invoice.direction == InvoiceDirection.PURCHASE,
            Invoice.status.in_([InvoiceStatus.PENDING, InvoiceStatus.FINALIZED]), Invoice.financial_year == financial_year,
        )
    )
    sales = sales_result.scalars().all()
    purchases = purchase_result.scalars().all()

    annual_turnover = sum((i.taxable_value for i in sales), Decimal("0"))
    tax_paid = sum((i.cgst_amount + i.sgst_amount + i.igst_amount for i in sales), Decimal("0"))
    itc_claimed = sum((i.cgst_amount + i.sgst_amount + i.igst_amount for i in purchases), Decimal("0"))

    return {
        "financial_year": financial_year,
        "return_type": "GSTR-9",
        "annual_turnover": str(annual_turnover),
        "total_tax_paid": "0",
        "output_tax": str(tax_paid),
        "payment_status": "not_verified",
        "total_itc_claimed": "0",
        "potential_itc": str(itc_claimed),
        "is_filing_ready": False,
        "net_tax": str(tax_paid),
        "sales_invoice_count": len(sales),
        "purchase_invoice_count": len(purchases),
    }
