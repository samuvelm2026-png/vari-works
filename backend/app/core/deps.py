"""
Reusable request-scoped dependencies.

`get_current_user` is the mandatory auth gate: every route that touches
business data must depend on it (directly or via `get_current_company_id`).
There is no "default user" fallback here on purpose -- the prototype's
default-user fallback is exactly what let invoice/company endpoints leak
across tenants. Every query below always filters by the authenticated
user's company.
"""
from typing import Optional
from uuid import UUID

from fastapi import Depends, Header, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings as app_settings
from app.core.database import get_db
from app.core.security import decode_token
from app.models.user import User

from app.services.platform_ops import FEATURES, rows

bearer_scheme = HTTPBearer(auto_error=True)


async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    db: AsyncSession = Depends(get_db),
) -> User:
    unauthorized = HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Could not validate credentials")
    try:
        payload = decode_token(credentials.credentials)
        if payload.get("type") != "access":
            raise unauthorized
        user_id = payload.get("sub")
        if user_id is None:
            raise unauthorized
    except (JWTError, ValueError, TypeError):
        raise unauthorized

    result = await db.execute(select(User).where(User.id == UUID(user_id), User.is_active.is_(True)))
    user = result.scalar_one_or_none()
    if user is None or not user.accepts_session(payload):
        raise unauthorized
    return user


async def get_current_active_company_id(
    request: Request,
    x_company_id: Optional[str] = Header(default=None, alias="X-Company-Id"),
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UUID:
    """
    Resolves which company the request operates on, and enforces that the
    authenticated user actually belongs to it. Pass company id via the
    `X-Company-Id` header for users who manage multiple companies (e.g.
    Chartered Accountants). Every downstream service call is filtered by
    this value -- there is no code path that returns cross-tenant rows.
    """
    from app.models.company import Company, CompanyMembership  # local import avoids circular import

    if x_company_id is None:
        raise HTTPException(status_code=400, detail="X-Company-Id header is required")

    try:
        company_uuid = UUID(x_company_id)
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid X-Company-Id")

    result = await db.execute(
        select(CompanyMembership).join(Company, Company.id == CompanyMembership.company_id).where(
            Company.is_active.is_(True),
            CompanyMembership.company_id == company_uuid,
            CompanyMembership.user_id == current_user.id,
        )
    )
    membership = result.scalar_one_or_none()
    if membership is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not a member of this company")

    if request.method not in ("GET", "HEAD", "OPTIONS") and membership.role not in ("owner", "accountant"):
        raise HTTPException(status_code=403, detail="Write access requires owner or accountant role")
    module = request.url.path.removeprefix(app_settings.API_V1_PREFIX + "/").split("/")[0]
    if module in FEATURES:
        settings = await rows(db, "SELECT enabled FROM company_features WHERE company_id=:cid AND feature=:module", cid=company_uuid, module=module)
        if settings and not settings[0]["enabled"]:
            raise HTTPException(403, f"{module} is disabled for this company")
        request.state.processing_company = company_uuid
    return company_uuid
