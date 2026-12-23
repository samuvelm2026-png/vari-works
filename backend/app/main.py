import logging

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.v1.router import api_router
from app.core.config import settings

logging.basicConfig(level=logging.INFO if not settings.DEBUG else logging.DEBUG)
logger = logging.getLogger("vari_works")

app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    description="GST invoicing, return preparation and compliance operations backend.",
    docs_url="/api/docs" if settings.APP_ENV != "production" else None,
    redoc_url=None,
)

# CORS: explicit allow-list from settings, never a wildcard "*"
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    """Never leak raw exception details/tracebacks to the client -- this was
    an explicit gap in the original build. Log the full detail server-side,
    return a generic message to the caller."""
    logger.exception("Unhandled exception on %s %s", request.method, request.url.path)
    if settings.DEBUG:
        # still not the raw exception object -- just its string form, dev-only
        return JSONResponse(status_code=500, content={"detail": f"Internal error: {exc}"})
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


@app.get("/health")
async def health_check():
    return {"status": "ok", "app": settings.APP_NAME, "env": settings.APP_ENV}


app.include_router(api_router, prefix=settings.API_V1_PREFIX)
