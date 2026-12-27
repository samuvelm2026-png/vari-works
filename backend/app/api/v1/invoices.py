from app.services import books
from decimal import Decimal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.deps import get_current_active_company_id, get_current_user
from app.models.company import Company
from app.models.invoice import Invoice, InvoiceLineItem, InvoiceStatus, SupplyType, InvoiceDirection
from app.models.user import User
from app.schemas.invoice import InvoiceCreate, InvoiceListItem, InvoiceResponse
from app.services.audit_service import record_audit_event
from app.services.gst_calculator import GSTCalculationError, LineItemInput, calculate_invoice, determine_supply_type
from app.services.invoice_numbering import next_invoice_number

router = APIRouter(prefix="/invoices", tags=["invoices"])


@router.post("", response_model=InvoiceResponse, status_code=status.HTTP_201_CREATED)
async def create_invoice(
    payload: InvoiceCreate,
    company_id: UUID = Depends(get_current_active_company_id),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    return await persist_invoice(payload, company_id, current_user, db)


async def persist_invoice(payload, company_id, current_user, db, *, commit=True):
    await books.guard(db, company_id, payload.invoice_date)
    company = await db.get(Company, company_id)
    if company is None or not company.is_active:
        raise HTTPException(status_code=404, detail="Company not found")

    if payload.bill_id and not await db.scalar(text("SELECT id FROM private_bills WHERE id=:bid AND company_id=:cid"),
        {"bid":payload.bill_id,"cid":company_id}):
        raise HTTPException(404,"Bill not found")
    party_state_code = payload.party_state_code
    try:
        supply_type = determine_supply_type(company.state_code, party_state_code, payload.is_export)
        calc_inputs = [
            LineItemInput(
                quantity=li.quantity, rate=li.rate,
                discount_percent=li.discount_percent, gst_rate=li.gst_rate,
            )
            for li in payload.line_items
        ]
        calc = calculate_invoice(calc_inputs, supply_type=supply_type, is_zero_rated_export=payload.is_lut_export)
    except GSTCalculationError as e:
        raise HTTPException(status_code=422, detail=str(e))

    invoice_number, fy = await next_invoice_number(db, company_id, payload.direction.value, invoice_date=payload.invoice_date)

    invoice = Invoice(
        company_id=company_id,
        invoice_number=invoice_number,
        financial_year=fy,
        bill_image_url=f"/ocr/bills/{payload.bill_id}" if payload.bill_id else None,
        direction=payload.direction,
        supply_type=SupplyType(supply_type),
        status=InvoiceStatus.PENDING,
        industry_mode=payload.industry_mode,
        invoice_date=payload.invoice_date.isoformat(),
        supplier_invoice_number=payload.supplier_invoice_number,
        party_name=payload.party_name,
        party_gstin=payload.party_gstin,
        party_address=payload.party_address,
        party_state_code=party_state_code,
        is_lut_export=payload.is_lut_export,
        taxable_value=calc.subtotal_taxable_value,
        cgst_amount=calc.total_cgst,
        sgst_amount=calc.total_sgst,
        igst_amount=calc.total_igst,
        round_off=calc.round_off,
        grand_total=calc.grand_total,
        industry_details=payload.industry_details,
        notes=payload.notes,
    )
    db.add(invoice)
    await db.flush()

    for li, line_result in zip(payload.line_items, calc.line_results):
        stock = await books.invoice_move(db, company_id, invoice, li, line_result.taxable_value)
        db.add(InvoiceLineItem(
            item_id=li.item_id, stock_id=stock,
            invoice_id=invoice.id,
            description=li.description, hsn_sac=li.hsn_sac, item_type=li.item_type,
            quantity=li.quantity, unit=li.unit, rate=li.rate,
            discount_percent=li.discount_percent, gst_rate=li.gst_rate,
            taxable_value=line_result.taxable_value, cgst_amount=line_result.cgst_amount,
            sgst_amount=line_result.sgst_amount, igst_amount=line_result.igst_amount,
            line_total=line_result.line_total,
        ))

    await record_audit_event(db, company_id=company_id, user_id=current_user.id, action="invoice.created", entity_type="invoice", entity_id=str(invoice.id))
    if commit:
        await db.commit()
    else:
        await db.flush()

    result = await db.execute(select(Invoice).options(selectinload(Invoice.line_items)).where(Invoice.id == invoice.id))
    return result.scalar_one()


@router.get("", response_model=list[InvoiceListItem])
async def list_invoices(
    search: str | None = Query(default=None),
    direction: InvoiceDirection | None = Query(default=None),
    status_filter: InvoiceStatus | None = Query(default=None, alias="status"),
    company_id: UUID = Depends(get_current_active_company_id),
    db: AsyncSession = Depends(get_db),
):
    stmt = select(Invoice).where(Invoice.company_id == company_id)
    if search:
        term = search.strip().removeprefix("#")
        pattern = f"%{term}%"
        stmt = stmt.where(Invoice.invoice_number.ilike(pattern) | Invoice.party_name.ilike(pattern) | Invoice.party_gstin.ilike(pattern))
    if direction:
        stmt = stmt.where(Invoice.direction == direction)
    if status_filter:
        stmt = stmt.where(Invoice.status == status_filter)
    stmt = stmt.order_by(Invoice.invoice_date.desc())

    result = await db.execute(stmt)
    return result.scalars().all()


@router.get("/{invoice_id}", response_model=InvoiceResponse)
async def get_invoice(invoice_id: UUID, company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    result = await db.execute(
        select(Invoice).options(selectinload(Invoice.line_items)).where(Invoice.id == invoice_id, Invoice.company_id == company_id)
    )
    invoice = result.scalar_one_or_none()
    if invoice is None:
        raise HTTPException(status_code=404, detail="Invoice not found")
    from app.models.einvoice import EInvoiceRecord
    link = await db.scalar(select(EInvoiceRecord).where(EInvoiceRecord.invoice_id==invoice_id))
    if link and not link.is_cancelled and invoice.status in (InvoiceStatus.PENDING, InvoiceStatus.FINALIZED):
        invoice.portal = dict(irn=link.irn, ewb=link.ewb_number, qr=link.signed_qr_code)
    return invoice


@router.post("/{invoice_id}/cancel", response_model=InvoiceResponse)
async def cancel_invoice(
    invoice_id: UUID,
    company_id: UUID = Depends(get_current_active_company_id),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    await books.guard(db, company_id)
    result = await db.execute(
        select(Invoice).with_for_update().options(selectinload(Invoice.line_items)).where(Invoice.id == invoice_id, Invoice.company_id == company_id)
    )
    invoice = result.scalar_one_or_none()
    if invoice is None:
        raise HTTPException(status_code=404, detail="Invoice not found")
    if invoice.status == InvoiceStatus.CANCELLED:
        raise HTTPException(status_code=400, detail="Invoice is already cancelled")

    if invoice.payment_status != "unpaid" or await db.scalar(text("SELECT 1 FROM settlements WHERE invoice_id=:id LIMIT 1"), {"id":invoice.id}):
        raise HTTPException(409,"Invoices with settlement history cannot be cancelled.")
    await books.guard(db, company_id, invoice.invoice_date)
    await books.reverse(db, company_id, invoice)
    invoice.status = InvoiceStatus.CANCELLED
    await record_audit_event(db, company_id=company_id, user_id=current_user.id, action="invoice.cancelled", entity_type="invoice", entity_id=str(invoice.id))
    await db.commit()
    result = await db.execute(select(Invoice).options(selectinload(Invoice.line_items)).where(Invoice.id == invoice_id, Invoice.company_id == company_id))
    return result.scalar_one()


@router.post("/{invoice_id}/duplicate", response_model=InvoiceResponse, status_code=status.HTTP_201_CREATED)
async def duplicate_invoice(
    invoice_id: UUID,
    company_id: UUID = Depends(get_current_active_company_id),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    result = await db.execute(
        select(Invoice).options(selectinload(Invoice.line_items)).where(Invoice.id == invoice_id, Invoice.company_id == company_id)
    )
    source = result.scalar_one_or_none()
    if source is None:
        raise HTTPException(status_code=404, detail="Invoice not found")

    payload = InvoiceCreate(
        direction=source.direction,
        invoice_date=__import__("datetime").date.today(),
        party_name=source.party_name,
        party_gstin=source.party_gstin,
        party_address=source.party_address,
        party_state_code=source.party_state_code,
        is_export=(source.supply_type == SupplyType.EXPORT),
        is_lut_export=source.is_lut_export,
        industry_mode=source.industry_mode,
        industry_details=source.industry_details,
        line_items=[
            {
                "item_id": li.item_id, "stock_id": li.stock_id,
                "description": li.description, "hsn_sac": li.hsn_sac, "item_type": li.item_type,
                "quantity": li.quantity, "unit": li.unit, "rate": li.rate,
                "discount_percent": li.discount_percent, "gst_rate": li.gst_rate,
            }
            for li in source.line_items
        ],
        notes=f"Duplicated from {source.invoice_number}",
    )
    return await create_invoice(payload, company_id=company_id, current_user=current_user, db=db)
