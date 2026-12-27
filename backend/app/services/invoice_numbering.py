"""
Sequential, financial-year-scoped invoice numbering.

The original prototype had this utility but let the invoice screen accept
a manually typed number instead. Here, invoice_number is never accepted
from the client at all (see schemas/invoice.py) -- it is always generated
server-side by `next_invoice_number`, inside the same DB transaction that
creates the invoice, using a SELECT ... FOR UPDATE-style row lock via the
sequence table to prevent race conditions between concurrent requests.
"""
import uuid
from datetime import date
from sqlalchemy.dialects.postgresql import insert

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import Base
from app.services.financial_year import current_financial_year, financial_year_for_date
from sqlalchemy.orm import Mapped, mapped_column
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy import ForeignKey, String, Integer, UniqueConstraint


class InvoiceNumberSequence(Base):
    """One row per (company, financial_year, direction); `last_number` is
    incremented atomically under a row lock to guarantee no gaps/dupes."""
    __tablename__ = "invoice_number_sequences"
    __table_args__ = (UniqueConstraint("company_id", "financial_year", "direction", name="uq_seq_company_fy_direction"),)

    id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), primary_key=True, default=uuid.uuid4)
    company_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False)
    financial_year: Mapped[str] = mapped_column(String(9), nullable=False)
    direction: Mapped[str] = mapped_column(String(10), nullable=False)  # sales | purchase
    last_number: Mapped[int] = mapped_column(Integer, default=0, nullable=False)


async def next_invoice_number(db: AsyncSession, company_id: uuid.UUID, direction: str, prefix: str = "INV", invoice_date: date | None = None) -> tuple[str, str]:
    """Returns (invoice_number, financial_year). Must be called inside the
    same transaction as the Invoice insert and committed together."""
    fy = financial_year_for_date(invoice_date) if invoice_date else current_financial_year()
    await db.execute(insert(InvoiceNumberSequence).values(company_id=company_id, financial_year=fy, direction=direction, last_number=0).on_conflict_do_nothing(constraint="uq_seq_company_fy_direction"))

    result = await db.execute(
        select(InvoiceNumberSequence)
        .where(
            InvoiceNumberSequence.company_id == company_id,
            InvoiceNumberSequence.financial_year == fy,
            InvoiceNumberSequence.direction == direction,
        )
        .with_for_update()
    )
    seq = result.scalar_one_or_none()

    if seq is None:
        seq = InvoiceNumberSequence(company_id=company_id, financial_year=fy, direction=direction, last_number=0)
        db.add(seq)
        await db.flush()

    seq.last_number += 1
    await db.flush()

    label = fy[2:] if direction == "sales" else fy
    number = f"{prefix if direction == 'sales' else 'PUR'}/{label}/{seq.last_number:05d}"
    return number, fy
