from typing import Optional
from uuid import UUID

from pydantic import BaseModel, EmailStr, Field


class RegisterRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8)
    full_name: Optional[str] = None
    phone_number: Optional[str] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"


class RefreshRequest(BaseModel):
    refresh_token: str


class UserResponse(BaseModel):
    location: Optional[str] = None
    phone_number: Optional[str] = None
    id: UUID
    email: EmailStr
    full_name: Optional[str]
    is_email_verified: bool
    is_admin: bool
    is_support: bool

    model_config = {"from_attributes": True}
