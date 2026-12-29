# VariWorks system architecture

This release extends the Inventory Sidebar project. Deploy the API before the UI. No new database migration is needed on a database already at 20261223_books.

## Request flow

React pages call frontend/src/api/client.js using VITE_API_BASE_URL (default http://localhost:8000/api/v1). FastAPI mounts the versioned routers in app/api/v1/router.py. Company requests carry a bearer access token and X-Company-Id. The active company dependency checks membership before the inventory handler queries PostgreSQL using an async SQLAlchemy session.

| UI area | API paths relative to /api/v1 | Responsibility |
|---|---|---|
| Sign-in and company picker | /auth/login, /auth/refresh, /companies | Session and workspace selection |
| Goods and billing | /business, /business/records/items, /business/documents, /invoices | Item master, documents and invoice register |
| Inventory | GET /books/inventory, GET /books/barcode/{i} | Batches, alerts, movements and labels |
| Stock changes | POST /books/lots, POST /books/move | Opening quantities, adjustments, returns and transfers |
| Accounts and financials | GET /books, POST /books/journal, POST /books/close | Ledger, reporting periods and locks |
| Reconciliation | POST /books/statement, POST /books/match | Import bank data and match entries |
| Compliance | /gst-returns, /itc, /einvoice, /compliance | Preparation and review workflows |
| Operations | /admin/customers, /workspace/tickets, /audit/logs | Administration, support and audit history |

See backend/openapi.json for the full list of 97 paths, parameters and schemas. Development Swagger UI is at http://localhost:8000/api/docs.

## Inventory consistency

The new read uses one ordered company query over lot, move and close events. It avoids constructing the ledger or returning bank statements. The service reconstructs quantities and values by batch using decimals. Decimal fields in the new response are JSON strings. The screen filters locally by name, warehouse, batch or barcode. Other books tabs still use the full summary.

Expired means before today in India. Reorder includes quantities equal to the minimum. A batch can count toward both metrics. The displayed status prioritizes expired, then reorder, then expiry within 30 days inclusive. Stock value includes expired stock until a movement removes it. Refresh after midnight to update status.

Writes lock the company row and check the closed period. A successful lot or movement request commits events and audit information together. React reloads the snapshot after success. The read still scales with total company stock history. For high volumes, measure query and payload size before introducing snapshots and paginated movements.

## Verification and rollout

Follow START_HERE.md for local setup. Configure the database and JWT secret using backend/.env.example. Run python -m alembic upgrade head in backend. For integration tests use only a fresh disposable PostgreSQL database with both database URLs pointing to it. Run VW_EMPTY_TEST_DB=yes python -m pytest -q in backend. Run npm ci and npm run build in frontend.

For a browser smoke test, select a company, create a goods item and open a batch with 10 units at ₹40. Expect ₹400. Create an empty batch in another warehouse and transfer 2 units. Verify 8 and 2 units, unchanged total value, and matching movement rows. Switch companies and check that the first company's records disappear.

No live filing, payment provider, production deployment or browser session was verified in this release.
