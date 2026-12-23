"""
GSTN/GSP integration point -- disabled until credentials are configured.

This is intentionally a stub, not a simulation: it raises rather than
returning fake success data. Wire a real GSP (ClearTax, Cygnet, MasterGST,
etc.) or a direct GSTN API integration here, gated by GSTN_GSP_ENABLED.
"""
from app.core.config import settings


class GSTNNotConfiguredError(RuntimeError):
    pass


def _require_enabled():
    if not settings.GSTN_GSP_ENABLED:
        raise GSTNNotConfiguredError(
            "GSTN/GSP integration is not enabled. Set GSTN_GSP_ENABLED=true and provide "
            "GSTN_GSP_BASE_URL/CLIENT_ID/CLIENT_SECRET before calling this."
        )


async def download_gstr2b(gstin: str, period: str) -> dict:
    _require_enabled()
    raise NotImplementedError("Implement GSTR-2B download against the configured GSP/GSTN API")


async def submit_gstr1(gstin: str, period: str, payload: dict) -> dict:
    _require_enabled()
    raise NotImplementedError("Implement schema-validated GSTR-1 submission against the configured GSP/GSTN API")


async def generate_payment_challan(gstin: str, period: str, amount) -> dict:
    _require_enabled()
    raise NotImplementedError("Implement real PMT-06 challan generation (CPIN) against the configured payment gateway")
