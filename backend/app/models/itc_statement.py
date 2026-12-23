from sqlalchemy import ForeignKey, String, UniqueConstraint
from sqlalchemy.dialects.postgresql import UUID, JSONB
from sqlalchemy.orm import Mapped, mapped_column
from app.core.database import Base
from app.models.mixins import UUIDPrimaryKeyMixin, TimestampMixin
import uuid
class ITCStatement(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = 'itc_statements'
    __table_args__ = (UniqueConstraint('company_id','period',name='uq_itc_company_period'),)
    company_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey('companies.id', ondelete='CASCADE'), nullable=False)
    period: Mapped[str] = mapped_column(String(7), nullable=False)
    rows: Mapped[list] = mapped_column(JSONB, nullable=False)
