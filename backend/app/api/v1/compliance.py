from datetime import date
from uuid import UUID

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_active_company_id
from app.services.compliance_service import classify_deadline_risk, estimate_late_fee, gstr1_due_date, gstr3b_due_date

router = APIRouter(prefix="/compliance", tags=["compliance"])


@router.get("/calendar")
async def get_compliance_calendar(company_id: UUID = Depends(get_current_active_company_id), db: AsyncSession = Depends(get_db)):
    today = date.today()
    current_period = f"{today.year}-{today.month:02d}"

    gstr1_due = gstr1_due_date(current_period)
    gstr3b_due = gstr3b_due_date(current_period)

    return {
        "deadlines": [
            {"return_type": "GSTR-1", "period": current_period, "due_date": gstr1_due.isoformat(), "risk": classify_deadline_risk(gstr1_due)},
            {"return_type": "GSTR-3B", "period": current_period, "due_date": gstr3b_due.isoformat(), "risk": classify_deadline_risk(gstr3b_due)},
        ],
    }


@router.get("/late-fee")
async def calculate_late_fee(return_type: str, days_late: int, has_tax_liability: bool = True):
    return {
        "return_type": return_type,
        "days_late": days_late,
        "estimated_late_fee": estimate_late_fee(days_late, return_type, has_tax_liability),
        "note": "Standard-rate estimate; not a GST-portal-verified figure.",
    }
