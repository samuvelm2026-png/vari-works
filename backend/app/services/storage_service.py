"""
File storage abstraction. Bucket name and region come from settings
(env-configured) instead of the original build's hard-coded
`inaiba-storage` bucket. Set STORAGE_BACKEND=local for development
without AWS credentials.
"""
import os
import uuid
from pathlib import Path

import boto3

from app.core.config import settings


def _s3_client():
    return boto3.client(
        "s3",
        region_name=settings.S3_REGION,
        aws_access_key_id=settings.AWS_ACCESS_KEY_ID or None,
        aws_secret_access_key=settings.AWS_SECRET_ACCESS_KEY or None,
    )


async def upload_bill_image(file_bytes: bytes, filename: str, content_type: str) -> str:
    key = f"bills/{uuid.uuid4()}-{filename}"

    if settings.STORAGE_BACKEND == "s3":
        client = _s3_client()
        client.put_object(Bucket=settings.S3_BUCKET_NAME, Key=key, Body=file_bytes, ContentType=content_type)
        return f"https://{settings.S3_BUCKET_NAME}.s3.{settings.S3_REGION}.amazonaws.com/{key}"

    # local fallback for dev
    local_dir = Path(settings.LOCAL_STORAGE_PATH) / "bills"
    local_dir.mkdir(parents=True, exist_ok=True)
    local_path = local_dir / f"{uuid.uuid4()}-{filename}"
    local_path.write_bytes(file_bytes)
    return f"/static/{local_path.relative_to(settings.LOCAL_STORAGE_PATH)}"
