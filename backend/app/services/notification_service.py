"""
Notification delivery -- disabled/no-op until EMAIL_PROVIDER / SMS_PROVIDER
are configured. This is the wiring point for a real scheduler (e.g. an
APScheduler/Celery job that walks upcoming ComplianceDeadline rows and
calls send_email/send_sms daily). Kept separate from compliance_service.py
so deadline math and delivery can be tested independently.
"""
import logging

from app.core.config import settings

logger = logging.getLogger("notifications")


class NotificationNotConfiguredError(RuntimeError):
    pass


async def send_email(to: str, subject: str, body: str) -> None:
    if settings.EMAIL_PROVIDER == "none":
        logger.info("EMAIL_PROVIDER not configured -- skipping email to %s: %s", to, subject)
        raise NotificationNotConfiguredError("EMAIL_PROVIDER is not configured")
    raise NotImplementedError(f"Implement send_email for provider={settings.EMAIL_PROVIDER}")


async def send_sms(to: str, message: str) -> None:
    if settings.SMS_PROVIDER == "none":
        logger.info("SMS_PROVIDER not configured -- skipping SMS to %s", to)
        raise NotificationNotConfiguredError("SMS_PROVIDER is not configured")
    raise NotImplementedError(f"Implement send_sms for provider={settings.SMS_PROVIDER}")
