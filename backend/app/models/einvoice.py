import uuid
from typing import Optional

from sqlalchemy import Boolean, ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class EInvoiceRecord(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """
    User-confirmed portal imports have irp_status="portal_import".
    These are not provider acknowledgements or signature verification.
    """
    __tablename__ = "einvoice_records"

    invoice_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("invoices.id", ondelete="CASCADE"), nullable=False, unique=True)

    irn: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    irn_generated_at: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    signed_qr_code: Mapped[Optional[str]] = mapped_column(String, nullable=True)
    ewb_number: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    ewb_generated_at: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)

    irp_status: Mapped[str] = mapped_column(String(20), default="not_submitted", nullable=False)
    # not_submitted | submitted | acknowledged | rejected | cancelled
    is_cancelled: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    error_detail: Mapped[Optional[str]] = mapped_column(String, nullable=True)
