from fastapi import APIRouter

from app.api.v1 import admin, audit, auth, bulk_upload, companies, compliance, einvoice, gst_returns, invoices, itc, ocr, operations, payments, reports

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(admin.router)
api_router.include_router(companies.router)
api_router.include_router(invoices.router)
api_router.include_router(gst_returns.router)
api_router.include_router(itc.router)
api_router.include_router(payments.router)
api_router.include_router(einvoice.router)
api_router.include_router(ocr.router)
api_router.include_router(bulk_upload.router)
api_router.include_router(compliance.router)
api_router.include_router(reports.router)
api_router.include_router(audit.router)
api_router.include_router(operations.router)
from app.api.v1 import accounts
api_router.include_router(accounts.router)

from app.api.v1 import business
api_router.include_router(business.router)

from app.api.v1 import books
api_router.include_router(books.router)

from app.api.v1 import insights
api_router.include_router(insights.router)

from fastapi import Depends
from app.core.deps import get_current_user
from app.public_updates import updates

api_router.add_api_route(
    "/public-updates", updates, methods=["GET"],
    dependencies=[Depends(get_current_user)], tags=["Notifications"],
)
