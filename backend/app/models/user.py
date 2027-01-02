from typing import Optional

from sqlalchemy import Boolean, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.mixins import TimestampMixin, UUIDPrimaryKeyMixin


ADMIN_EMAIL = "samuvelm2026@gmail.com"


class User(Base, UUIDPrimaryKeyMixin, TimestampMixin):
    __tablename__ = "users"

    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    hashed_password: Mapped[str] = mapped_column(String(255), nullable=False)
    full_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    phone_number: Mapped[Optional[str]] = mapped_column(String(20), nullable=True)
    location: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)

    is_active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    is_email_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_support: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_superuser: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)

    @property
    def is_admin(self) -> bool:
        return self.is_superuser and self.email.lower() == ADMIN_EMAIL

    session_version: Mapped[int] = mapped_column(default=0, nullable=False)
    google_subject: Mapped[Optional[str]] = mapped_column(String, unique=True, nullable=True)

    def accepts_session(self, claims: dict) -> bool:
        return (claims.get("sv", 0) == self.session_version and
                (not (self.is_admin or self.is_support) or claims.get("admin_revision") == self.updated_at.isoformat()))

    memberships = relationship("CompanyMembership", back_populates="user", cascade="all, delete-orphan")
