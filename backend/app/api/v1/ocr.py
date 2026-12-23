from io import BytesIO
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from fastapi.concurrency import run_in_threadpool
from PIL import Image, UnidentifiedImageError
from sqlalchemy import text

from app.core.database import get_db
from app.core.deps import get_current_active_company_id
from app.services.ocr_service import run_ocr_pipeline
from app.services.platform_ops import ProcessingRoute

router = APIRouter(route_class=ProcessingRoute, prefix="/ocr", tags=["ocr"])
COMPANY = Depends(get_current_active_company_id)
MAX_BYTES = 10 * 1024 * 1024


@router.post("/extract")
async def extract_bill_data(
    file: UploadFile = File(...), company_id: UUID = COMPANY, db=Depends(get_db)
):
    if file.content_type not in ("image/jpeg", "image/jpg", "image/png"):
        raise HTTPException(400, "Only PNG/JPG images are supported")
    data = await file.read(MAX_BYTES + 1)
    if len(data) > MAX_BYTES:
        raise HTTPException(413, "File exceeds 10 MB")
    try:
        with Image.open(BytesIO(data)) as image:
            mime = {"PNG": "image/png", "JPEG": "image/jpeg"}.get(image.format)
            if not mime or image.width * image.height > 24_000_000:
                raise HTTPException(422, "Use a PNG or JPEG under 24 megapixels")
            image.verify()
        result = await run_in_threadpool(run_ocr_pipeline, data)
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, ValueError):
        raise HTTPException(422, "Could not read the bill image")
    bid = uuid4()
    filename = (file.filename or "bill").replace("\\", "/").split("/")[-1][:200]
    await db.execute(
        text("""INSERT INTO private_bills(id,company_id,filename,mime,content)
        VALUES(:id,:cid,:name,:mime,:data)"""),
        dict(id=bid, cid=company_id, name=filename, mime=mime, data=data),
    )
    await db.commit()
    return {"bill_id": bid, "bill_image_url": f"/ocr/bills/{bid}", **vars(result)}


@router.get("/bills")
async def bills(company_id: UUID = COMPANY, db=Depends(get_db)):
    return (
        (
            await db.execute(
                text("""SELECT id,filename,created_at FROM private_bills
        WHERE company_id=:cid ORDER BY created_at DESC LIMIT 100"""),
                dict(cid=company_id),
            )
        )
        .mappings()
        .all()
    )


@router.get("/bills/{bid}")
async def original(bid: UUID, company_id: UUID = COMPANY, db=Depends(get_db)):
    row = (
        await db.execute(
            text(
                "SELECT mime,content FROM private_bills WHERE id=:id AND company_id=:cid"
            ),
            dict(id=bid, cid=company_id),
        )
    ).first()
    if not row:
        raise HTTPException(404, "Bill not found")
    ext = "png" if row.mime == "image/png" else "jpg"
    return Response(
        bytes(row.content),
        media_type=row.mime,
        headers={
            "Content-Disposition": f'attachment; filename="bill-{bid}.{ext}"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )
