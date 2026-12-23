"""
Central application configuration.

Everything that used to be a hard-coded value in the original prototype
(API base URL, S3 bucket name, Tesseract path, allowed origins, DB URL)
is pulled from the environment here instead. Nothing below should ever
be hand-edited per-deployment -- change the .env file instead.
"""
from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # --- App ---
    APP_NAME: str = "VARI Works"
    APP_ENV: str = "development"
    DEBUG: bool = False
    API_V1_PREFIX: str = "/api/v1"
    ALLOWED_ORIGINS: str = "http://localhost:5173"

    # --- Database ---
    DATABASE_URL: str
    DATABASE_URL_SYNC: str

    # --- Auth ---
    JWT_SECRET_KEY: str
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # --- Storage ---
    STORAGE_BACKEND: str = "local"
    S3_BUCKET_NAME: str = ""
    S3_REGION: str = "ap-south-1"
    AWS_ACCESS_KEY_ID: str = ""
    AWS_SECRET_ACCESS_KEY: str = ""
    LOCAL_STORAGE_PATH: str = "./uploads"

    # --- OCR ---
    TESSERACT_CMD: str = "/usr/bin/tesseract"

    # --- Notifications ---
    FRONTEND_ORIGIN: str = "http://localhost:5173"
    GOOGLE_CLIENT_ID: str = ""
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = ""
    SMTP_TLS: str = "starttls"
    EMAIL_PROVIDER: str = "none"
    SMS_PROVIDER: str = "none"

    # --- Statutory integrations ---
    GSTN_GSP_ENABLED: bool = False
    GSTN_GSP_BASE_URL: str = ""
    GSTN_GSP_CLIENT_ID: str = ""
    GSTN_GSP_CLIENT_SECRET: str = ""

    IRP_NIC_ENABLED: bool = False
    IRP_NIC_BASE_URL: str = ""
    IRP_NIC_USERNAME: str = ""
    IRP_NIC_PASSWORD: str = ""
    IRP_NIC_GSTIN: str = ""

    @property
    def allowed_origins_list(self) -> List[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
