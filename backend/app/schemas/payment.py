from decimal import Decimal
from typing import Optional
from uuid import UUID

from pydantic import BaseModel


class ChallanCalculationResponse(BaseModel):
    period: str
    output_liability: Decimal
    itc_offset: Decimal
    net_cash_payable: Decimal


class ChallanResponse(BaseModel):
    id: UUID
    period: str
    output_liability: Decimal
    itc_offset: Decimal
    net_cash_payable: Decimal
    cpin: Optional[str]
    status: str

    model_config = {"from_attributes": True}
