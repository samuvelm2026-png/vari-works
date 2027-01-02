**Start with [SWITCH.md](SWITCH.md) and Setup-Switch.cmd for account and company switching.**

<<<<<<< HEAD
# VARI Works Backend

FastAPI + PostgreSQL backend for GST invoicing, return preparation and
compliance operations. Built from scratch against the documented feature
set, closing the specific gaps identified in the product review (tenant
isolation, hard-coded config, unenforced validation, simulated statutory
integrations).

## Stack

- **API**: FastAPI (async), Pydantic v2
- **DB**: PostgreSQL via SQLAlchemy 2.0 (async) + Alembic migrations
- **Auth**: self-contained JWT (access + refresh), bcrypt password hashing
- **Storage**: S3 or local filesystem (env-switchable)
- **OCR**: Tesseract + Pillow + pyzbar

## Quick start

```bash
cp .env.example .env          # edit values, especially JWT_SECRET_KEY
docker compose up --build     # starts Postgres + the API on :8000
alembic upgrade head          # run inside the api container, or locally against DATABASE_URL_SYNC
```

Without Docker:

```bash
python -m venv venv && source venv/bin/activate
pip install -r requirements.txt
createdb vari_works           # or use your own Postgres instance
alembic revision --autogenerate -m "init" && alembic upgrade head
uvicorn app.main:app --reload
```

API docs: `http://localhost:8000/api/docs` (disabled automatically when `APP_ENV=production`).

## Run tests

```bash
pytest tests/ -v
```

`tests/test_core_business_logic.py` covers the GST calculation engine,
GSTIN validation, and financial-year logic -- the parts of the system
that must be numerically correct.

## Project layout

```
app/
  core/       # config, db session, JWT/password security, auth+tenant deps
  models/     # SQLAlchemy models (one tenant-scoped Postgres schema)
  schemas/    # Pydantic request/response models
  services/   # business logic: GST calc, GSTIN validation, return
              # aggregation, OCR, bulk upload, compliance dates, and the
              # external-integration stubs (gstn_client, irp_client,
              # notification_service)
  api/v1/     # routers, one per module, aggregated in router.py
alembic/      # DB migrations
tests/        # pytest suite
```

## What's real vs. what's a wiring point

Every module is implemented and routable. The difference from a finished
production system is **external statutory integrations**, which this
backend deliberately does not fake:

| Area | Status | Where |
|---|---|---|
| Auth, tenant isolation, CORS | Real | `core/deps.py`, `main.py` |
| GST calculation (CGST/SGST/IGST, export/LUT) | Real | `services/gst_calculator.py` |
| Invoice numbering, GSTIN/HSN validation | Real, enforced | `services/invoice_numbering.py`, `gstin_validator.py` |
| GSTR-1/3B/9 local aggregation | Real | `services/return_aggregator.py` |
| Bulk upload (CSV parse, validate, dedupe, transactional import) | Real | `services/bulk_upload_service.py` |
| OCR + barcode extraction | Real (needs Tesseract installed + `TESSERACT_CMD` set) | `services/ocr_service.py` |
| Reports CSV export | Real | `api/v1/reports.py` |
| Audit log | Real, append-only | `models/audit.py`, `services/audit_service.py` |
| GSTR-2B sync, GSTN filing submission | Stub -- raises 501 until `GSTN_GSP_ENABLED=true` + credentials | `services/gstn_client.py` |
| E-invoice IRN / e-way bill EWB | Stub -- raises 501 until `IRP_NIC_ENABLED=true` + credentials | `services/irp_client.py` |
| Email/SMS notifications | Stub -- raises until a provider is set | `services/notification_service.py` |
| PMT-06 CPIN | Stub -- no random/fake CPIN is ever generated | `services/gstn_client.py::generate_payment_challan` |

None of the stubs return fabricated success data -- they raise
`NotImplementedError` (surfaced as HTTP 501) so a frontend integrating
against this API gets an honest "not available yet" instead of a fake
green checkmark.

## Mapping to the implementation roadmap

This build covers:
- **Phase 1 (security/env)** -- done: auth on every route, tenant-filtered
  queries via `CompanyMembership`, env-driven config, no wildcard CORS, no
  raw exception leakage.
- **Phase 2 (invoice core)** -- done: enforced GSTIN/HSN format validation,
  server-generated sequential invoice numbers, cancel/duplicate flows,
  company edit/delete.
- **Phase 3 (bulk + reconciliation)** -- done: real CSV bulk import with
  validation/dedupe; ITC reconciliation logic is real, GSTR-2B sync is an
  explicit stub pending GSTN credentials.
- **Phase 4 (statutory integrations)** -- intentionally left as wiring
  points (`gstn_client.py`, `irp_client.py`), since these require actual
  GSTN/GSP or NIC/IRP account credentials and schema certification that
  only you can obtain.
- **Phase 5 (notifications/audit)** -- audit trail is real and append-only;
  notification delivery is a stub pending an email/SMS provider choice.
- **Phase 6 (QA)** -- `tests/test_core_business_logic.py` covers tax
  calculation correctness; extend with API-level tests (auth boundaries,
  tenant isolation) as the next increment.

## Still to add (next increments, not yet built)

- Alembic initial migration (generate with `alembic revision --autogenerate`
  once you've confirmed the schema against a running Postgres instance)
- Credit/debit note flows (schema supports `status`; endpoints not yet added)
- Customer/vendor master tables (currently party info is denormalized onto
  each invoice, which is fine for MVP but worth normalizing later)
- API-level integration tests (auth boundary tests, tenant-isolation tests)
- Rate limiting / request throttling middleware
- Structured logging / observability (currently stdlib `logging` only)
=======
# vari-works-backend
>>>>>>> origin/main
