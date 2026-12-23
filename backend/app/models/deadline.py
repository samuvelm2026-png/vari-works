import uuid
from typing import Optional

from sqlalchemy import ForeignKey, String
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import Mapped, mapped_column

from app.core.database import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class ComplianceDeadline(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "compliance_deadlines"

    company_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)
    return_type: Mapped[str] = mapped_column(String(20), nullable=False)  # GSTR-1, GSTR-3B, GSTR-9, GSTR-4
    period: Mapped[str] = mapped_column(String(10), nullable=False)  # e.g. "2026-07"
    due_date: Mapped[str] = mapped_column(String(10), nullable=False)
    status: Mapped[str] = mapped_column(String(20), default="upcoming", nullable=False)  # upcoming | filed | overdue
    filed_at: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    reminder_sent: Mapped[bool] = mapped_column(default=False, nullable=False)
