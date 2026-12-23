# Invoice fixes

- InvoiceCreate now sends separate party_state_code and optional GSTIN, validates inputs, and resets LUT on leaving export mode.
- Backend schema normalizes GSTIN, derives state for registered parties, rejects mismatched/unknown state and invalid LUT. Existing calculator rejects missing domestic state.
- Creation and duplication preserve state; detail response exposes state/address. Cancellation reloads line items explicitly.
- Invoice pages handle action errors; shared ErrorBanner renders validation objects as text.
- Existing database migration already includes party_state_code. No migration added.

## Apply safely
Copy modified source files into your existing project (retain your .env, uploads, Git history and database). See changed files below. From existing project root: `docker compose up -d --build api web`, then `docker compose logs -f api`. Do not remove volumes. For a fresh checkout, configure backend/.env from .env.example first. Docker service names are api, web, db.

## Verification
26 Python tests passed in the sandbox, including 10 new schema/calculator cases. Python app compilation passed. Schema tests mock engine initialization; no live database or HTTP integration was tested. Frontend build was not run (dependencies unavailable). Run `npm ci` and `npm run build` in frontend locally. Test invoice creation, details, listing, duplication and cancellation in the running application.

Example: Tamil Nadu company, B2C customer state 33, blank GSTIN, 2 laptops at 45000 each, 18% rate: taxable 90000, CGST 8100, SGST 8100, total 106200. State 29: IGST 16200 instead. These are ordinary supply examples, not a complete statutory place-of-supply implementation. GSTIN validation is structural, not live GSTN verification. Bulk CSV B2C without GSTIN remains unsupported by the existing CSV format; this patch focuses on interactive invoice creation.

## Changed files
- backend/app/schemas/invoice.py
- backend/app/api/v1/invoices.py
- backend/tests/test_invoice_state.py
- frontend/src/pages/invoices/InvoiceCreate.jsx
- frontend/src/pages/invoices/InvoiceDetail.jsx
- frontend/src/pages/invoices/InvoiceList.jsx
- frontend/src/components/ui/Primitives.jsx
