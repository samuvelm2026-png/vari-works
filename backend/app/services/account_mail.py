import hashlib
import logging
import secrets
import smtplib
import ssl
from email.message import EmailMessage

from sqlalchemy import text

from app.core.config import settings

logger = logging.getLogger(__name__)


def enabled():
    return settings.EMAIL_PROVIDER == "smtp" and bool(
        settings.SMTP_HOST and settings.SMTP_FROM
    )


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def deliver(email, purpose, token):
    reset = purpose == "reset"
    route = "reset-password" if reset else "verify-email"
    link = f"{settings.FRONTEND_ORIGIN.rstrip('/')}/{route}#token={token}"
    message = EmailMessage()
    message["Subject"] = (
        "Reset your VariWork password" if reset else "Verify your VariWork email"
    )
    message["From"], message["To"] = settings.SMTP_FROM, email
    message.set_content(
        f"{message['Subject']} using this one-time link:\n\n{link}\n\nIf you did not request this, ignore this email."
    )
    return send_message(message)


def send_message(message):
    try:
        context = ssl.create_default_context()
        mode = settings.SMTP_TLS
        if mode not in ("starttls", "ssl", "plain") or (
            mode == "plain" and settings.APP_ENV == "production"
        ):
            raise ValueError("Invalid SMTP transport")
        client = (
            smtplib.SMTP_SSL(
                settings.SMTP_HOST, settings.SMTP_PORT, timeout=12, context=context
            )
            if mode == "ssl"
            else smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=12)
        )
        with client:
            if mode == "starttls":
                client.starttls(context=context)
            if settings.SMTP_USER:
                client.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
            client.send_message(message)
            return True
    except Exception as exc:
        logger.error(
            "Account email delivery failed (%s); check SMTP configuration",
            type(exc).__name__,
        )


async def queue_link(db, user, purpose, background):
    if not enabled():
        return
    token = secrets.token_urlsafe(40)
    issued = await db.scalar(
        text(
            """INSERT INTO account_links(user_id,purpose,digest,expires_at)
        VALUES(:uid,:purpose,:digest,now()+ (:minutes * interval '1 minute'))
        ON CONFLICT(user_id,purpose) DO UPDATE SET digest=excluded.digest,issued_at=now(),expires_at=excluded.expires_at
        WHERE account_links.issued_at <= now()-interval '60 seconds' RETURNING user_id"""
        ),
        dict(
            uid=user.id,
            purpose=purpose,
            digest=digest(token),
            minutes=20 if purpose == "reset" else 1440,
        ),
    )
    if issued:
        background.add_task(deliver, user.email, purpose, token)


def deliver_code(email, code):
    message = EmailMessage()
    message["Subject"] = "Your VariWorks password reset code"
    message["From"], message["To"] = settings.SMTP_FROM, email
    message.set_content(
        f"Enter this code on the VariWorks password reset page:\n\n{code}\n\n"
        "It expires in 10 minutes. Only the latest code works. "
        "Do not share it with anyone. If you did not request a reset, ignore this email."
    )
    return send_message(message)
