from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.database import get_db
from app.core.deps import get_current_user
from app.services.platform_ops import audit
from app.models.company import CompanyMembership
from app.models.user import User


def require_admin(user: User = Depends(get_current_user)):
    if not user.is_admin:
        raise HTTPException(status_code=403, detail="Administrator access required")
    return user


router = APIRouter(prefix="/admin", tags=["admin"], dependencies=[Depends(require_admin)])


class AccountStatus(BaseModel):
    is_active: bool
    reason: str = Field(default="Account access updated", min_length=1, max_length=500)


@router.get("/customers")
async def customers(db: AsyncSession = Depends(get_db)):
    query = (select(User).where(User.is_superuser.is_(False))
             .options(selectinload(User.memberships).selectinload(CompanyMembership.company))
             .order_by(User.email))
    users = (await db.scalars(query)).all()
    return [
        {"id": user.id, "name": user.full_name, "email": user.email, "phone": user.phone_number,
         "memberships": [{"company_id": m.company_id, "name": m.company.legal_name, "role": m.role}
                         for m in sorted(user.memberships, key=lambda m: (m.company.legal_name, str(m.company_id)))],
         "is_support": user.is_support, "is_active": user.is_active, "companies": sorted({m.company.legal_name for m in user.memberships})}
        for user in users
    ]


@router.patch("/customers/{customer_id}", status_code=204)
async def change_status(customer_id: UUID, payload: AccountStatus, actor=Depends(require_admin), db: AsyncSession = Depends(get_db)):
    customer = await db.get(User, customer_id, with_for_update=True)
    if customer is None or customer.is_superuser:
        raise HTTPException(status_code=404, detail="Customer not found")
    await audit(db, actor, "Account enabled" if payload.is_active else "Account disabled", customer.email, payload.reason[:500])
    customer.is_active = payload.is_active
    await db.commit()
    return Response(status_code=204)
