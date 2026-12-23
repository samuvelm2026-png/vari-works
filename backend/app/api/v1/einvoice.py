from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_active_company_id
from app.models.einvoice import EInvoiceRecord
from app.models.invoice import Invoice, InvoiceStatus, InvoiceDirection
from app.services.irp_client import IRPNotConfiguredError, generate_ewb, generate_irn

router = APIRouter(prefix="/einvoice", tags=["einvoice"])


@router.get("/eligible")
async def list_eligible_invoices(company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Invoice).where(Invoice.company_id == company_id, Invoice.direction == InvoiceDirection.SALES, Invoice.party_gstin.is_not(None), Invoice.status.in_([InvoiceStatus.PENDING, InvoiceStatus.FINALIZED]))
    )
    invoices = result.scalars().all()
    return [{"id": str(i.id), "invoice_number": i.invoice_number, "party_gstin": i.party_gstin, "grand_total": str(i.grand_total)} for i in invoices]


@router.post("/{invoice_id}/generate-irn")
async def generate_invoice_irn(invoice_id: UUID, company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    invoice = await db.get(Invoice, invoice_id)
    if invoice is None or invoice.company_id != company_id:
        raise HTTPException(status_code=404, detail="Invoice not found")

    if invoice.direction != InvoiceDirection.SALES or invoice.status not in (InvoiceStatus.PENDING, InvoiceStatus.FINALIZED):
        raise HTTPException(status_code=400, detail="Only active sales invoices are supported")
    record = (await db.execute(select(EInvoiceRecord).where(EInvoiceRecord.invoice_id == invoice_id))).scalar_one_or_none()
    if record is None:
        record = EInvoiceRecord(invoice_id=invoice_id)
        db.add(record)

    try:
        result = await generate_irn(invoice_payload={"invoice_number": invoice.invoice_number})
        record.irn = result["irn"]
        record.irp_status = "acknowledged"
    except IRPNotConfiguredError as e:
        raise HTTPException(status_code=501, detail=str(e))
    except NotImplementedError as e:
        raise HTTPException(status_code=501, detail=str(e))

    await db.commit()
    return {"invoice_id": str(invoice_id), "irn": record.irn, "status": record.irp_status}


@router.post("/{invoice_id}/generate-ewb")
async def generate_invoice_ewb(invoice_id: UUID, company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    invoice = await db.get(Invoice, invoice_id)
    if invoice is None or invoice.company_id != company_id:
        raise HTTPException(status_code=404, detail="Invoice not found")

    if invoice.direction != InvoiceDirection.SALES or invoice.status not in (InvoiceStatus.PENDING, InvoiceStatus.FINALIZED):
        raise HTTPException(status_code=400, detail="Only active sales invoices are supported")
    record = (await db.execute(select(EInvoiceRecord).where(EInvoiceRecord.invoice_id == invoice_id))).scalar_one_or_none()
    if record is None or not record.irn:
        raise HTTPException(status_code=400, detail="Generate IRN before requesting an e-way bill")

    try:
        result = await generate_ewb(irn=record.irn, transport_details={})
        record.ewb_number = result["ewb_number"]
    except IRPNotConfiguredError as e:
        raise HTTPException(status_code=501, detail=str(e))
    except NotImplementedError as e:
        raise HTTPException(status_code=501, detail=str(e))

    await db.commit()
    return {"invoice_id": str(invoice_id), "ewb_number": record.ewb_number}
