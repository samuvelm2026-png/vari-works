from datetime import date
from decimal import Decimal
from uuid import UUID

from pydantic import ValidationError
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession
import io

from app.core.database import get_db
from app.core.deps import get_current_active_company_id, get_current_user
from app.models.user import User
from app.schemas.invoice import InvoiceCreate, LineItemCreate
from app.services.bulk_upload_service import csv_template_bytes, parse_and_validate_csv
from app.api.v1.invoices import persist_invoice

from app.services.platform_ops import ProcessingRoute

router = APIRouter(route_class=ProcessingRoute, prefix="/bulk-upload", tags=["bulk-upload"])


@router.get("/template")
async def download_template(company_id: UUID = Depends(get_current_active_company_id)):
    return StreamingResponse(
        io.BytesIO(csv_template_bytes()),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=vari_bulk_invoice_template.csv"},
    )


@router.post("/validate")
async def validate_bulk_upload(file: UploadFile = File(...), company_id: UUID = Depends(get_current_active_company_id)):
    """Dry-run: parses and validates without persisting, returns a full error report."""
    content = await file.read(5 * 1024 * 1024 + 1)
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="CSV exceeds 5 MB")
    result = parse_and_validate_csv(content)
    return {
        "total_rows": result.total_rows,
        "valid_row_count": len(result.valid_rows),
        "errors": [{"row": e.row_number, "field": e.field, "message": e.message} for e in result.errors],
        "duplicate_row_numbers": result.duplicate_row_numbers,
        "is_clean": result.is_clean,
    }


@router.post("/import")
async def import_bulk_upload(
    file: UploadFile = File(...),
    company_id: UUID = Depends(get_current_active_company_id),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    """Transactional import: rejects the whole batch if any row is invalid,
    then creates one invoice per valid row (one line item per row here;
    grouping multiple rows into a single multi-line invoice is a further
    refinement left to the invoice-core hardening phase)."""
    content = await file.read(5 * 1024 * 1024 + 1)
    if len(content) > 5 * 1024 * 1024:
        raise HTTPException(status_code=413, detail="CSV exceeds 5 MB")
    result = parse_and_validate_csv(content)
    if not result.is_clean:
        raise HTTPException(status_code=422, detail={
            "message": "Batch rejected: fix all errors before import",
            "errors": [{"row": e.row_number, "field": e.field, "message": e.message} for e in result.errors],
            "duplicate_row_numbers": result.duplicate_row_numbers,
        })

    created = []
    for row in result.valid_rows:
        try:
            payload = InvoiceCreate(
            direction=row["direction"],
            invoice_date=date.fromisoformat(row["invoice_date"]),
            party_name=row["party_name"],
            party_gstin=row["party_gstin"] or None,
            party_state_code=row.get("party_state_code") or None,
            supplier_invoice_number=row.get("supplier_invoice_number") or None,
            line_items=[LineItemCreate(
                description=row["description"], hsn_sac=row["hsn_sac"],
                quantity=Decimal(row["quantity"]), unit=row["unit"],
                rate=Decimal(row["rate"]), discount_percent=Decimal(row["discount_percent"]),
                gst_rate=Decimal(row["gst_rate"]),
            )],
        )
        except (ValidationError, ValueError) as exc:
            raise HTTPException(status_code=422, detail=f"Invalid invoice row: {exc}") from exc
        invoice = await persist_invoice(payload, company_id=company_id, current_user=current_user, db=db, commit=False)
        created.append(str(invoice.id))

    await db.commit()
    return {"imported_count": len(created), "invoice_ids": created}
