from datetime import date
from decimal import Decimal
from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator

from app.models.invoice import IndustryMode, InvoiceDirection, InvoiceStatus, SupplyType


class LineItemCreate(BaseModel):
    item_id: UUID | None = None
    stock_id: UUID | None = None
    description: str = Field(min_length=1,max_length=255)
    hsn_sac: str = Field(min_length=4, max_length=8)
    item_type: Optional[str] = None
    quantity: Decimal = Field(gt=0)
    unit: str = Field(default="NOS", min_length=1, max_length=10)
    rate: Decimal = Field(ge=0)
    discount_percent: Decimal = Field(default=Decimal("0"), ge=0, le=100)
    gst_rate: Decimal


class LineItemResponse(LineItemCreate):
    id: UUID
    taxable_value: Decimal
    cgst_amount: Decimal
    sgst_amount: Decimal
    igst_amount: Decimal
    line_total: Decimal

    model_config = {"from_attributes": True}


class InvoiceCreate(BaseModel):
    bill_id: Optional[UUID] = None
    # NOTE: invoice_number is intentionally NOT accepted here -- it is
    # always server-generated (see services/invoice_numbering.py). This
    # closes the gap where the original build let it be typed manually.
    direction: InvoiceDirection
    invoice_date: date
    supplier_invoice_number: Optional[str] = Field(default=None, max_length=50)
    party_name: str = Field(min_length=1,max_length=255)
    party_gstin: Optional[str] = None
    party_address: Optional[str] = None
    party_state_code: Optional[str] = Field(default=None, pattern=r"^[0-9]{2}$")
    is_export: bool = False
    is_lut_export: bool = False
    industry_mode: Optional[IndustryMode] = None
    industry_details: Optional[dict] = None
    line_items: list[LineItemCreate] = Field(min_length=1)
    notes: Optional[str] = None

    @field_validator("party_gstin")
    @classmethod
    def validate_party_gstin(cls, v: Optional[str]) -> Optional[str]:
        if v is None or not v.strip():
            return None
        v = v.strip().upper()
        from app.services.gstin_validator import GSTINValidationError, require_valid_gstin
        try:
            return require_valid_gstin(v, field_name="party_gstin")
        except GSTINValidationError as e:
            raise ValueError(str(e))


    @model_validator(mode="after")
    def validate_supply_details(self):
        if self.industry_details and "custom_industry" in self.industry_details:
            name = self.industry_details["custom_industry"]
            if not isinstance(name, str) or not 1 <= len(name.strip()) <= 50:
                raise ValueError("Custom industry must contain 1–50 characters")
            self.industry_details["custom_industry"] = name.strip()
        from app.services.gstin_validator import STATE_CODE_MAP
        if self.is_lut_export and not self.is_export:
            raise ValueError("LUT is applicable only to export supplies")
        if self.party_gstin:
            code = self.party_gstin[:2]
            if self.party_state_code and self.party_state_code != code:
                raise ValueError("Party state code does not match GSTIN")
            self.party_state_code = code
        if self.party_state_code and self.party_state_code not in STATE_CODE_MAP:
            raise ValueError("Unknown party state code")
        return self


class InvoiceUpdateStatus(BaseModel):
    status: InvoiceStatus


class InvoiceResponse(BaseModel):
    portal: dict | None = None
    id: UUID
    company_id: UUID
    invoice_number: str
    financial_year: str
    direction: InvoiceDirection
    supply_type: SupplyType
    status: InvoiceStatus
    industry_mode: Optional[IndustryMode]
    industry_details: Optional[dict] = None
    invoice_date: str
    supplier_invoice_number: Optional[str] = Field(default=None, max_length=50)
    party_name: str
    party_gstin: Optional[str]
    party_state_code: Optional[str] = None
    party_address: Optional[str] = None
    is_lut_export: bool
    taxable_value: Decimal
    cgst_amount: Decimal
    sgst_amount: Decimal
    igst_amount: Decimal
    round_off: Decimal
    grand_total: Decimal
    payment_status: str
    billing: dict = Field(default_factory=dict)
    notes: Optional[str] = None
    bill_image_url: Optional[str]
    line_items: list[LineItemResponse]

    model_config = {"from_attributes": True}


class InvoiceListItem(BaseModel):
    supply_type: SupplyType
    party_gstin: Optional[str] = None
    party_state_code: Optional[str] = None
    cgst_amount: Decimal = Decimal(0)
    sgst_amount: Decimal = Decimal(0)
    igst_amount: Decimal = Decimal(0)
    taxable_value: Decimal = Decimal(0)
    round_off: Decimal = Decimal(0)
    id: UUID
    invoice_number: str
    direction: InvoiceDirection
    status: InvoiceStatus
    invoice_date: str
    supplier_invoice_number: Optional[str] = Field(default=None, max_length=50)
    party_name: str
    grand_total: Decimal
    payment_status: str
    billing: dict = Field(default_factory=dict)
    notes: Optional[str] = None

    model_config = {"from_attributes": True}
