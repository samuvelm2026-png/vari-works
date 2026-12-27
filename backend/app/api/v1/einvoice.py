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



from pydantic import BaseModel, Field
from app.core.deps import get_current_user
from app.models.company import Company
from app.models.user import User
from app.services.portal_response import match_qr
from app.services.audit_service import record_audit_event

ACTIVE = (InvoiceStatus.PENDING, InvoiceStatus.FINALIZED)

class PortalResult(BaseModel):
    qr: str | None = Field(default=None, min_length=1, max_length=2800)
    ewb: str | None = Field(default=None, pattern=r"^[1-9][0-9]{11}$")
    invoice_number: str
    confirmed: bool

def summary(record):
    return dict(irn=record.irn, ewb=record.ewb_number, source=record.irp_status) if record else {}

@router.get("/workspace")
async def workspace(company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    rows = await db.execute(select(Invoice, EInvoiceRecord)
        .outerjoin(EInvoiceRecord, Invoice.id == EInvoiceRecord.invoice_id)
        .where(Invoice.company_id == company_id, Invoice.direction == InvoiceDirection.SALES,
               Invoice.status.in_(ACTIVE)).order_by(Invoice.invoice_date.desc(), Invoice.invoice_number.desc()))
    return [dict(id=i.id, number=i.invoice_number, party=i.party_name, gstin=i.party_gstin,
                 date=i.invoice_date, amount=i.grand_total, **summary(r)) for i,r in rows]

@router.post("/{invoice_id}/portal")
async def save_portal_result(invoice_id: UUID, body: PortalResult,
        company_id: UUID = Depends(get_current_active_company_id),
        user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    bill = await db.scalar(select(Invoice).where(Invoice.company_id==company_id,
        Invoice.id==invoice_id, Invoice.direction==InvoiceDirection.SALES,
        Invoice.status.in_(ACTIVE)).with_for_update())
    if not bill:
        raise HTTPException(404, "Active sales invoice not found")
    if not body.confirmed or body.invoice_number!=bill.invoice_number or not (body.qr or body.ewb):
        raise HTTPException(422, "Check the official result and invoice number first.")
    record = await db.scalar(select(EInvoiceRecord).where(EInvoiceRecord.invoice_id==invoice_id))
    if not record:
        record = EInvoiceRecord(invoice_id=invoice_id, irp_status="portal_import")
        db.add(record)
    if record.is_cancelled:
        raise HTTPException(409, "This record is cancelled.")
    if body.qr:
        company = await db.get(Company,company_id)
        try:
            irn = match_qr(body.qr,bill,company.gstin)
        except ValueError as exc:
            raise HTTPException(422,str(exc)) from exc
        if record.irn and record.irn.lower()!=irn:
            raise HTTPException(409,"A different IRN is already recorded.")
        record.irn, record.signed_qr_code = irn, body.qr
    if body.ewb:
        if record.ewb_number and record.ewb_number!=body.ewb:
            raise HTTPException(409,"A different e-way bill is already linked.")
        await db.scalar(select(Company).where(Company.id==company_id).with_for_update())
        duplicate = await db.scalar(select(EInvoiceRecord.id).join(Invoice).where(
            Invoice.company_id==company_id, Invoice.id!=invoice_id, EInvoiceRecord.ewb_number==body.ewb))
        if duplicate:
            raise HTTPException(409,"E-way bill already linked to another invoice.")
        record.ewb_number = body.ewb
    await record_audit_event(db, company_id=company_id, user_id=user.id,
        action="invoice.portal_import",entity_type="invoice",entity_id=str(invoice_id),
        metadata={"qr":bool(body.qr),"ewb":bool(body.ewb)})
    await db.flush()
    result = summary(record)
    await db.commit()
    return result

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
