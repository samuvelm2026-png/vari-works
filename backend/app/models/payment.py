import uuid
from typing import Optional

from sqlalchemy import ForeignKey, Numeric, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class Challan(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    """
    PMT-06 challan record. `cpin`, `bank_reference` and `status` stay NULL
    until the real GSTN payment-gateway integration is wired in (see
    services/gstn_client.py) -- there is no synthetic/random CPIN generated
    anywhere in this backend.
    """
    __tablename__ = "challans"

    company_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    period: Mapped[str] = mapped_column(String(10), nullable=False)

    output_liability: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False)
    itc_offset: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False)
    net_cash_payable: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False)

    cpin: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    bank_reference: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="draft", nullable=False)  # draft | generated | paid | failed
