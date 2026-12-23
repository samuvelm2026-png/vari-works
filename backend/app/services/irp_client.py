"""
IRP/NIC integration point for e-invoice (IRN) and e-way bill (EWB)
generation -- disabled until credentials are configured. Raises rather
than returning a fabricated IRN/EWB number.
"""
from app.core.config import settings


class IRPNotConfiguredError(RuntimeError):
    pass


def _require_enabled():
    if not settings.IRP_NIC_ENABLED:
        raise IRPNotConfiguredError(
            "IRP/NIC integration is not enabled. Set IRP_NIC_ENABLED=true and provide "
            "IRP_NIC_BASE_URL/USERNAME/PASSWORD/GSTIN before calling this."
        )


async def generate_irn(invoice_payload: dict) -> dict:
    _require_enabled()
    raise NotImplementedError("Implement real IRN generation against the NIC IRP API (auth, sign, submit, poll status)")


async def cancel_irn(irn: str, reason: str) -> dict:
    _require_enabled()
    raise NotImplementedError("Implement real IRN cancellation against the NIC IRP API")


async def generate_ewb(irn: str, transport_details: dict) -> dict:
    _require_enabled()
    raise NotImplementedError("Implement real e-way bill generation against the NIC EWB API")
