import enum
import uuid
from typing import Optional

from sqlalchemy import Boolean, Enum, ForeignKey, Numeric, String, Text
from sqlalchemy.dialects.postgresql import JSONB, UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


class InvoiceDirection(str, enum.Enum):
    SALES = "sales"
    PURCHASE = "purchase"


class SupplyType(str, enum.Enum):
    INTRA_STATE = "intra_state"
    INTER_STATE = "inter_state"
    EXPORT = "export"


class InvoiceStatus(str, enum.Enum):
    DRAFT = "draft"
    PENDING = "pending"
    FINALIZED = "finalized"
    CANCELLED = "cancelled"


class IndustryMode(str, enum.Enum):
    TRADING_RETAIL = "trading_retail"
    MANUFACTURING = "manufacturing"
    SERVICES = "services"
    TRANSPORT_LOGISTICS = "transport_logistics"
    CONSTRUCTION = "construction"
    HEALTHCARE = "healthcare"
    RESTAURANT = "restaurant"
    ECOMMERCE = "ecommerce"


class Invoice(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "invoices"

    company_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("companies.id", ondelete="CASCADE"), nullable=False, index=True)

    invoice_number: Mapped[str] = mapped_column(String(50), nullable=False, index=True)
    financial_year: Mapped[str] = mapped_column(String(9), nullable=False)  # e.g. "2026-27"
    direction: Mapped[InvoiceDirection] = mapped_column(Enum(InvoiceDirection), nullable=False)
    supply_type: Mapped[SupplyType] = mapped_column(Enum(SupplyType), nullable=False)
    status: Mapped[InvoiceStatus] = mapped_column(Enum(InvoiceStatus), default=InvoiceStatus.DRAFT, nullable=False)
    industry_mode: Mapped[Optional[IndustryMode]] = mapped_column(Enum(IndustryMode), nullable=True)

    invoice_date: Mapped[str] = mapped_column(String(10), nullable=False)  # ISO date

    supplier_invoice_number: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)

    # counterparty
    party_name: Mapped[str] = mapped_column(String(255), nullable=False)
    party_gstin: Mapped[Optional[str]] = mapped_column(String(15), nullable=True)
    party_address: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    party_state_code: Mapped[Optional[str]] = mapped_column(String(2), nullable=True)
    is_lut_export: Mapped[bool] = mapped_column(Boolean, default=False)  # zero-rated export under LUT

    # totals (computed and persisted by the GST calculation service, never client-trusted)
    taxable_value: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    cgst_amount: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    sgst_amount: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    igst_amount: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    round_off: Mapped[float] = mapped_column(Numeric(6, 2), default=0)
    grand_total: Mapped[float] = mapped_column(Numeric(14, 2), default=0)

    # sector-specific structured payload -- kept as JSONB rather than dozens
    # of nullable columns, validated per-industry in schemas/invoice.py
    industry_details: Mapped[Optional[dict]] = mapped_column(JSONB, nullable=True)

    bill_image_url: Mapped[Optional[str]] = mapped_column(String(1024), nullable=True)  # OCR source image, if any
    billing: Mapped[dict] = mapped_column(JSONB, default=dict, nullable=False)
    payment_status: Mapped[str] = mapped_column(String(20), default="unpaid", nullable=False)  # unpaid | partial | paid
    notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    company = relationship("Company", back_populates="invoices")
    line_items = relationship("InvoiceLineItem", back_populates="invoice", cascade="all, delete-orphan")


class InvoiceLineItem(Base, UUIDPrimaryKeyMixin):
    item_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True))
    stock_id: Mapped[Optional[uuid.UUID]] = mapped_column(UUID(as_uuid=True))
    __tablename__ = "invoice_line_items"

    invoice_id: Mapped[uuid.UUID] = mapped_column(UUID(as_uuid=True), ForeignKey("invoices.id", ondelete="CASCADE"), nullable=False)

    description: Mapped[str] = mapped_column(String(255), nullable=False)
    hsn_sac: Mapped[str] = mapped_column(String(8), nullable=False)
    item_type: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)  # goods | service | raw_material | finished_goods
    quantity: Mapped[float] = mapped_column(Numeric(12, 3), default=1)
    unit: Mapped[str] = mapped_column(String(10), default="NOS")
    rate: Mapped[float] = mapped_column(Numeric(14, 2), nullable=False)
    discount_percent: Mapped[float] = mapped_column(Numeric(5, 2), default=0)
    gst_rate: Mapped[float] = mapped_column(Numeric(4, 2), nullable=False)  # 0, 5, 12, 18, 28

    # computed line totals, persisted for audit/history even if rates change later
    taxable_value: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    cgst_amount: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    sgst_amount: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    igst_amount: Mapped[float] = mapped_column(Numeric(14, 2), default=0)
    line_total: Mapped[float] = mapped_column(Numeric(14, 2), default=0)

    invoice = relationship("Invoice", back_populates="line_items")
