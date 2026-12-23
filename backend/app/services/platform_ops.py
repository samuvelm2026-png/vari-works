import json
import logging
from fastapi import HTTPException, Request
from fastapi.routing import APIRoute
from sqlalchemy import text

from app.core.database import AsyncSessionLocal

logger = logging.getLogger(__name__)

FEATURES = ("ocr", "bulk-upload", "reports", "einvoice")
TRACKED = {
    "ocr/extract",
    "bulk-upload/validate",
    "bulk-upload/import",
    "reports/summary",
    "reports/export.csv",
}


async def rows(db, sql, **params):
    return (await db.execute(text(sql), params)).mappings().all()


async def audit(db, actor, action, target, detail):
    await db.execute(
        text("""INSERT INTO platform_events(actor,action,target,detail)
        VALUES (:actor,:action,:target,:detail)"""),
        dict(actor=actor.email, action=action, target=target, detail=detail),
    )


class ProcessingRoute(APIRoute):
    def get_route_handler(self):
        handler = super().get_route_handler()

        async def tracked(request: Request):
            operation = "/".join(request.url.path.rstrip("/").split("/")[-2:])
            status, detail, errors = "Succeeded", "", []
            try:
                response = await handler(request)
                if operation == "bulk-upload/validate":
                    result = json.loads(response.body)
                    if not result["is_clean"]:
                        status, detail = "Failed", "CSV validation failed"
                        errors = csv_errors(result)
                return response
            except HTTPException as exc:
                status = "Failed"
                if isinstance(exc.detail, dict):
                    detail = str(exc.detail.get("message", "Invalid upload"))
                    errors = csv_errors(exc.detail)
                else:
                    detail = str(exc.detail)[:500]
                raise
            except Exception:
                status, detail = (
                    "Failed",
                    "Processing failed. Check the server log for this request.",
                )
                raise
            finally:
                cid = getattr(request.state, "processing_company", None)
                if cid and operation in TRACKED:
                    try:
                        async with AsyncSessionLocal.begin() as log:
                            await log.execute(
                                text(
                                    """INSERT INTO processing_jobs(company_id,operation,status,detail,errors)
                                VALUES (:cid,:op,:status,:detail,CAST(:errors AS jsonb))"""
                                ),
                                dict(
                                    cid=cid,
                                    op=operation,
                                    status=status,
                                    detail=detail,
                                    errors=json.dumps(errors),
                                ),
                            )
                    except Exception:
                        logger.exception(
                            "Could not record processing result for %s", operation
                        )

        return tracked


def csv_errors(result):
    return [
        *result.get("errors", []),
        *[
            {"row": n, "field": "row", "message": "Duplicate row"}
            for n in result.get("duplicate_row_numbers", [])
        ],
    ]
