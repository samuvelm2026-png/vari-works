from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.company import Company, CompanyMembership
from app.models.user import User
from app.schemas.company import CompanyCreate, CompanyResponse, CompanyUpdate
from app.services.gstin_validator import extract_state_code

router = APIRouter(prefix="/companies", tags=["companies"])


async def _get_owned_company(db: AsyncSession, company_id: UUID, user: User, write: bool = False) -> Company:
    result = await db.execute(
        select(Company)
        .join(CompanyMembership, CompanyMembership.company_id == Company.id)
        .where(Company.id == company_id, CompanyMembership.user_id == user.id)
    )
    company = result.scalar_one_or_none()
    if company is not None and write:
        membership = (await db.execute(select(CompanyMembership).where(CompanyMembership.company_id == company_id, CompanyMembership.user_id == user.id))).scalar_one()
        if membership.role != "owner":
            raise HTTPException(status_code=403, detail="Owner permission required")
    if company is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")
    return company


@router.post("", response_model=CompanyResponse, status_code=status.HTTP_201_CREATED)
async def create_company(payload: CompanyCreate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    existing = await db.execute(select(Company).where(Company.gstin == payload.gstin))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(status_code=400, detail="A company with this GSTIN already exists")

    company = Company(
        legal_name=payload.legal_name,
        trade_name=payload.trade_name,
        gstin=payload.gstin,
        pan=payload.pan,
        state_code=extract_state_code(payload.gstin),
        address_line1=payload.address_line1,
        address_line2=payload.address_line2,
        city=payload.city,
        pincode=payload.pincode,
        default_industry=payload.default_industry,
    )
    db.add(company)
    await db.flush()

    db.add(CompanyMembership(company_id=company.id, user_id=current_user.id, role="owner"))
    await db.commit()
    await db.refresh(company)
    return company


@router.get("", response_model=list[CompanyResponse])
async def list_companies(
    search: str | None = Query(default=None, description="Filter by company name or GSTIN"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    stmt = (
        select(Company)
        .join(CompanyMembership, CompanyMembership.company_id == Company.id)
        .where(CompanyMembership.user_id == current_user.id)
    )
    if search:
        pattern = f"%{search}%"
        stmt = stmt.where(or_(Company.legal_name.ilike(pattern), Company.gstin.ilike(pattern)))
    result = await db.execute(stmt)
    companies = result.scalars().all()
    from app.core.config import settings
    if settings.APP_ENV == "local-switch":
        from sqlalchemy import text
        sources = dict((str(cid), label) for cid, label in
                       (await db.execute(text("SELECT cid, label FROM vw_local_sources"))).all())
        for company in companies:
            company.local_source = sources.get(str(company.id))
        companies.sort(key=lambda company: company.local_source is not None)
    return companies


@router.get("/{company_id}", response_model=CompanyResponse)
async def get_company(company_id: UUID, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await _get_owned_company(db, company_id, current_user)


@router.patch("/{company_id}", response_model=CompanyResponse)
async def update_company(company_id: UUID, payload: CompanyUpdate, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    company = await _get_owned_company(db, company_id, current_user, write=True)
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(company, field, value)
    await db.commit()
    await db.refresh(company)
    return company


@router.delete("/{company_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_company(company_id: UUID, current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    company = await _get_owned_company(db, company_id, current_user, write=True)
    # soft delete: deactivate rather than hard-delete, to preserve invoice history/audit trail
    company.is_active = False
    await db.commit()
