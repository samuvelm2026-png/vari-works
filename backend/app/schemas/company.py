from typing import Optional
from uuid import UUID

from pydantic import BaseModel, Field, field_validator, model_validator

from app.services.gstin_validator import GSTINValidationError, extract_state_code, require_valid_gstin, STATE_CODE_MAP


class CompanyCreate(BaseModel):
    legal_name: str
    trade_name: Optional[str] = None
    gstin: str
    pan: str
    state_code: Optional[str] = None
    address_line1: Optional[str] = None
    address_line2: Optional[str] = None
    city: Optional[str] = None
    pincode: Optional[str] = None
    default_industry: Optional[str] = Field(default=None, max_length=50)

    @field_validator("gstin")
    @classmethod
    def validate_gstin(cls, v: str) -> str:
        try:
            return require_valid_gstin(v)
        except GSTINValidationError as e:
            raise ValueError(str(e))

    @model_validator(mode="after")
    def validate_state(self):
        code = extract_state_code(self.gstin)
        if code not in STATE_CODE_MAP or (self.state_code is not None and self.state_code != code):
            raise ValueError("State must match a recognized GSTIN state code")
        self.state_code = code
        return self


class CompanyUpdate(BaseModel):
    legal_name: Optional[str] = None
    trade_name: Optional[str] = None
    address_line1: Optional[str] = None
    address_line2: Optional[str] = None
    city: Optional[str] = None
    pincode: Optional[str] = None
    default_industry: Optional[str] = Field(default=None, max_length=50)
    is_active: Optional[bool] = None


class CompanyResponse(BaseModel):
    local_source: Optional[str] = None
    id: UUID
    legal_name: str
    trade_name: Optional[str]
    gstin: str
    pan: str
    state_code: str
    city: Optional[str]
    pincode: Optional[str] = None
    address_line1: Optional[str] = None
    address_line2: Optional[str] = None
    default_industry: Optional[str]
    is_active: bool

    model_config = {"from_attributes": True}
