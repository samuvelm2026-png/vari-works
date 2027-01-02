from fastapi import BackgroundTasks, APIRouter, Depends, HTTPException, status
from jose import JWTError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.deps import get_current_user
from app.core.security import create_access_token, create_refresh_token, decode_token, hash_password, verify_password
from app.models.user import ADMIN_EMAIL, User
from app.schemas.auth import LoginRequest, RefreshRequest, RegisterRequest, TokenResponse, UserResponse

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(payload: RegisterRequest, background: BackgroundTasks, db: AsyncSession = Depends(get_db)):
    if payload.email.lower() == ADMIN_EMAIL:
        raise HTTPException(status_code=400, detail="This email is reserved for the administrator")
    existing = await db.execute(select(User).where(User.email == payload.email))
    if existing.scalar_one_or_none() is not None:
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        email=payload.email,
        hashed_password=hash_password(payload.password),
        full_name=payload.full_name,
        phone_number=payload.phone_number,
    )
    db.add(user)
    await db.flush()
    from app.services.account_mail import queue_link
    await queue_link(db, user, "verify", background)
    await db.commit()
    await db.refresh(user)
    return user


@router.post("/login", response_model=TokenResponse)
async def login(payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    return await authenticate(payload, db, admin_only=False)


@router.post("/admin-login", response_model=TokenResponse)
async def admin_login(payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    return await authenticate(payload, db, admin_only=True)


async def authenticate(payload, db, admin_only):
    result = await db.execute(select(User).where(User.email == payload.email))
    user = result.scalar_one_or_none()
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Incorrect email or password")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is disabled")

    if admin_only and not (user.is_admin or user.is_support):
        raise HTTPException(status_code=403, detail="Administrator access required")
    return issue_tokens(user)


def issue_tokens(user):
    revision = user.updated_at.isoformat() if user.is_admin or user.is_support else None
    return TokenResponse(access_token=create_access_token(str(user.id), admin_revision=revision, session_version=user.session_version),
                         refresh_token=create_refresh_token(str(user.id), admin_revision=revision, session_version=user.session_version))


@router.post("/refresh", response_model=TokenResponse)
async def refresh(payload: RefreshRequest, db: AsyncSession = Depends(get_db)):
    try:
        claims = decode_token(payload.refresh_token)
        if claims.get("type") != "refresh":
            raise ValueError("wrong token type")
    except (JWTError, ValueError):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")

    user_id = claims["sub"]
    result = await db.execute(select(User).where(User.id == user_id))
    user = result.scalar_one_or_none()
    if user is None or not user.is_active or not user.accepts_session(claims):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")

    return issue_tokens(user)


@router.get("/me", response_model=UserResponse)
async def me(current_user: User = Depends(get_current_user)):
    return current_user

from pydantic import BaseModel, Field

class ProfileEdit(BaseModel):
    location: str | None = Field(default=None, max_length=100)
    full_name: str = Field(min_length=1, max_length=100)
    phone_number: str = Field(default="", max_length=20, pattern=r"^[0-9 +()-]*$")

@router.patch("/profile", response_model=UserResponse)
async def edit_profile(payload: ProfileEdit, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    if user.is_admin or user.is_support:
        raise HTTPException(403, "Use staff account management")
    if not payload.full_name.strip():
        raise HTTPException(422, "Name is required")
    user.full_name = payload.full_name.strip()
    user.phone_number = payload.phone_number.strip() or None
    if "location" in payload.model_fields_set:
        user.location = (payload.location or "").strip() or None
    await db.commit()
    await db.refresh(user)
    return user
