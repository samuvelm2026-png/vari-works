from uuid import UUID

from fastapi import APIRouter, Depends, Query
from datetime import date, datetime, time, timezone
from sqlalchemy import select,cast,String,or_
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_active_company_id
from app.models.audit import AuditLog

router = APIRouter(prefix="/audit", tags=["audit"])


@router.get("/logs")
async def list_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    offset:int=Query(default=0,ge=0),
    from_day:date|None=None,to_day:date|None=None,actor:str="",term:str="",
    company_id: UUID = Depends(get_current_active_company_id),
    db: AsyncSession = Depends(get_db),
):
    stmt=select(AuditLog).where(AuditLog.company_id==company_id)
    if from_day:stmt=stmt.where(AuditLog.created_at>=datetime.combine(from_day,time.min,timezone.utc))
    if to_day:stmt=stmt.where(AuditLog.created_at<=datetime.combine(to_day,time.max,timezone.utc))
    if actor:stmt=stmt.where(cast(AuditLog.user_id,String).startswith(actor.strip().lower(),autoescape=True))
    if term:stmt=stmt.where(or_(*(x.icontains(term.strip(),autoescape=True) for x in (AuditLog.action,AuditLog.entity_type,AuditLog.entity_id))))
    result=await db.execute(stmt.order_by(AuditLog.created_at.desc(),AuditLog.id.desc()).offset(offset).limit(limit))
    logs = result.scalars().all()
    return [
        {
            "id": str(l.id), "created_at": l.created_at.isoformat(), "action": l.action,
            "entity_type": l.entity_type, "entity_id": l.entity_id, "user_id": str(l.user_id) if l.user_id else None,
        }
        for l in logs
    ]
