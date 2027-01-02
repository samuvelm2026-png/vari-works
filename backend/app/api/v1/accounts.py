from pathlib import Path
import hmac
from fastapi import Response
import secrets

from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException
from fastapi.concurrency import run_in_threadpool
from google.auth.transport.requests import Request
from google.oauth2.id_token import verify_oauth2_token
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from app.api.v1.auth import issue_tokens
from app.core.config import settings
from app.core.database import get_db
from app.core.security import hash_password, verify_password
from app.models.user import ADMIN_EMAIL, User
from app.services.account_mail import digest, enabled, queue_link, deliver_code

router = APIRouter(prefix="/auth", tags=["accounts"])
DB = Depends(get_db)


class Address(BaseModel):
    email: EmailStr


class Link(BaseModel):
    token: str = Field(min_length=32, max_length=128)


class Reset(Link):
    password: str = Field(min_length=8, max_length=72)


class GoogleLogin(BaseModel):
    credential: str = Field(max_length=16384)
    password: str | None = Field(default=None, max_length=128)


@router.get("/options")
def options():
    return {"local_demo": settings.APP_ENV == "local-switch" and Path("/tmp/variworks-fresh").exists(), "mail": enabled(), "google_client_id": settings.GOOGLE_CLIENT_ID}


async def request_link(body, purpose, db, background):
    if not enabled():
        raise HTTPException(503, "Account email delivery is not configured")
    user = await db.scalar(select(User).where(User.email == body.email, User.is_active))
    if user and (purpose == "reset" or not user.is_email_verified):
        await queue_link(db, user, purpose, background)
        await db.commit()
    return {"message": "If this address is eligible, check your inbox for a link."}


class VerifyCode(Address):
    code: str = Field(pattern=r"^[0-9]{6}$")


def code_digest(uid, code):
    payload = f"variworks:reset:{uid}:{code}".encode()
    return hmac.digest(settings.JWT_SECRET_KEY.encode(), payload, "sha256").hex()


@router.post("/forgot-password")
async def forgot(body: Address, background: BackgroundTasks, db=DB):
    if not enabled():
        raise HTTPException(503, "Email delivery is not configured. Ask your administrator to enable SMTP and try again.")
    user = await db.scalar(select(User).where(User.email == body.email, User.is_active))
    if user:
        code = f"{secrets.randbelow(1_000_000):06d}"
        issued = await db.scalar(text("""
            INSERT INTO account_links(user_id,purpose,digest,expires_at,code_attempts)
            VALUES(:uid,'reset',:digest,now()+interval '10 minutes',0)
            ON CONFLICT(user_id,purpose) DO UPDATE SET
              digest=excluded.digest, issued_at=now(), expires_at=excluded.expires_at,
              code_attempts=0
            WHERE account_links.issued_at <= now()-interval '60 seconds'
            RETURNING user_id
        """), dict(uid=user.id, digest=code_digest(user.id, code)))
        await db.commit()
        if issued:
            background.add_task(deliver_code, user.email, code)
    return {"message": "If this account is active, check your email for a six-digit code."}


@router.post("/verify-reset-code")
async def verify_reset_code(body: VerifyCode, response: Response, db=DB):
    response.headers["Cache-Control"] = "no-store"
    row = (await db.execute(text("""
        SELECT a.user_id, a.digest FROM account_links a
        JOIN users u ON u.id=a.user_id
        WHERE u.email=:email AND u.is_active AND a.purpose='reset'
          AND a.expires_at>now() AND a.code_attempts<5
        FOR UPDATE OF a
    """), dict(email=str(body.email)))).first()
    invalid = HTTPException(400, "Invalid or expired code. Check the latest email or request a new code.")
    if not row:
        raise invalid
    if not secrets.compare_digest(row.digest, code_digest(row.user_id, body.code)):
        await db.execute(text("""
            UPDATE account_links SET code_attempts=code_attempts+1
            WHERE user_id=:uid AND purpose='reset'
        """), dict(uid=row.user_id))
        await db.commit()
        raise invalid
    # Exchange the code once. The browser holds this short-lived token in memory.
    token = secrets.token_urlsafe(40)
    await db.execute(text("""
        UPDATE account_links SET digest=:digest, code_attempts=NULL,
            expires_at=now()+interval '10 minutes'
        WHERE user_id=:uid AND purpose='reset'
    """), dict(uid=row.user_id, digest=digest(token)))
    await db.commit()
    return {"token": token}


@router.post("/resend-verification")
async def resend(body: Address, background: BackgroundTasks, db=DB):
    return await request_link(body, "verify", db, background)


async def consume(db, token, purpose):
    uid = await db.scalar(
        text("""DELETE FROM account_links WHERE digest=:digest AND purpose=:purpose
        AND code_attempts IS NULL AND expires_at>now() RETURNING user_id"""),
        dict(digest=digest(token), purpose=purpose),
    )
    user = await db.get(User, uid, with_for_update=True) if uid else None
    if not user or not user.is_active:
        raise HTTPException(400, "Link expired or already used. Request a new link.")
    return user


@router.post("/reset-password")
async def reset(body: Reset, db=DB):
    if len(body.password.encode()) > 72:
        raise HTTPException(422, "Password exceeds 72 bytes")
    user = await consume(db, body.token, "reset")
    user.hashed_password = hash_password(body.password)
    user.session_version += 1
    await db.commit()
    return {"message": "Password updated. Sign in again."}


@router.post("/verify-email")
async def verify(body: Link, db=DB):
    user = await consume(db, body.token, "verify")
    user.is_email_verified = True
    await db.commit()
    return {"message": "Email verified."}


@router.post("/google")
async def google_login(body: GoogleLogin, db=DB):
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(503, "Google sign-in is not configured")
    try:
        claims = await run_in_threadpool(
            verify_oauth2_token, body.credential, Request(), settings.GOOGLE_CLIENT_ID
        )
    except ValueError:
        raise HTTPException(401, "Invalid Google sign-in")
    except Exception:
        raise HTTPException(503, "Google verification service unavailable")
    subject, email = claims.get("sub"), claims.get("email")
    if (
        not subject
        or not email
        or claims.get("email_verified") is not True
        or email.lower() == ADMIN_EMAIL
    ):
        raise HTTPException(403, "Verified customer Google account required")
    user = await db.scalar(select(User).where(User.google_subject == subject))
    if not user:
        user = await db.scalar(
            select(User).where(User.email == email).with_for_update()
        )
        if user:
            if (
                not user.is_active
                or user.is_superuser
                or user.is_support
                or user.google_subject
            ):
                raise HTTPException(403, "Account linking unavailable")
            if not body.password:
                raise HTTPException(
                    409, "Confirm your existing VariWork password to link Google"
                )
            if not verify_password(body.password, user.hashed_password):
                raise HTTPException(401, "Incorrect VariWork password")
        else:
            if not (email.lower().endswith("@gmail.com") or claims.get("hd")):
                raise HTTPException(
                    403,
                    "Register with a VariWork password first, then link this Google account",
                )
            user = User(
                email=email,
                full_name=str(claims.get("name") or "")[:255],
                hashed_password=hash_password(secrets.token_urlsafe(40)),
            )
            db.add(user)
        user.google_subject = subject
        user.is_email_verified = True
    if user.is_superuser or user.is_support or user.is_active is False:
        raise HTTPException(403, "Use the designated sign-in for this account")
    try:
        await db.commit()
    except IntegrityError:
        await db.rollback()
        raise HTTPException(409, "Account changed. Sign in again.")
    await db.refresh(user)
    return issue_tokens(user)
