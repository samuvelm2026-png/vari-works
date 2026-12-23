import re
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Path
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models.company import Company
from app.core.deps import get_current_active_company_id
from app.services.gstn_client import GSTNNotConfiguredError, download_gstr2b
from app.services.itc_reconciliation import build_itc_reconciliation

router = APIRouter(prefix="/itc", tags=["itc"])
PERIOD_RE = re.compile(r"^\d{4}-\d{2}$")


@router.get("/reconciliation/{period}")
async def get_itc_reconciliation(period: str = Path(...), company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    if not PERIOD_RE.match(period):
        raise HTTPException(status_code=400, detail="period must be in YYYY-MM format")
    return await build_itc_reconciliation(db, company_id, period)


@router.post("/sync-gstr2b/{period}")
async def sync_gstr2b(period: str, company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    """Real sync endpoint -- returns 501 honestly until GSTN_GSP is configured,
    instead of the original build's simulated success message."""
    try:
        await download_gstr2b(gstin=(await db.get(Company, company_id)).gstin, period=period)
    except GSTNNotConfiguredError as e:
        raise HTTPException(status_code=501, detail=str(e))
    except NotImplementedError as e:
        raise HTTPException(status_code=501, detail=str(e))

from fastapi import UploadFile, File
from sqlalchemy import select, func
from sqlalchemy.dialects.postgresql import insert
from app.models.itc_statement import ITCStatement
from app.services.manual_itc import parse_statement, compare
from app.models.invoice import Invoice, InvoiceDirection, InvoiceStatus
from app.core.deps import get_current_user
from app.services.audit_service import record_audit_event
from uuid import uuid4

@router.post('/manual-statement/{period}')
async def upload_statement(period: str, file: UploadFile = File(...), company_id: UUID = Depends(get_current_active_company_id), user=Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if not re.fullmatch(r'\d{4}-(0[1-9]|1[0-2])',period):
        raise HTTPException(400,'Invalid period')
    raw = await file.read(2_000_001)
    if len(raw)>2_000_000: raise HTTPException(413,'CSV exceeds 2 MB')
    try: rows = parse_statement(raw)
    except (ValueError, UnicodeError) as exc: raise HTTPException(422,str(exc)) from exc
    stmt = insert(ITCStatement).values(id=uuid4(),company_id=company_id,period=period,rows=rows)
    await db.execute(stmt.on_conflict_do_update(constraint='uq_itc_company_period',set_={'rows':rows,'updated_at':func.now()}))
    await record_audit_event(db,company_id=company_id,user_id=user.id,action='itc.statement_imported',entity_type='itc_statement',metadata={'period':period,'rows':len(rows)})
    await db.commit()
    return {'imported':len(rows),'source':'manual_csv'}

@router.get('/manual-statement/{period}')
async def compare_statement(period: str, company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    if not re.fullmatch(r"\d{4}-(0[1-9]|1[0-2])", period):
        raise HTTPException(400, "Invalid period")
    statement = (await db.execute(select(ITCStatement).where(ITCStatement.company_id==company_id,ITCStatement.period==period))).scalar_one_or_none()
    if statement is None: return {'imported':False,'results':[]}
    purchases = (await db.execute(select(Invoice).where(Invoice.company_id==company_id,Invoice.direction==InvoiceDirection.PURCHASE,Invoice.status.in_([InvoiceStatus.PENDING,InvoiceStatus.FINALIZED]),Invoice.invoice_date.like(period+'%')))).scalars().all()
    return {'imported':True,'results':compare(purchases,statement.rows),'warning':'Manual comparison only; matching does not establish ITC eligibility.'}
