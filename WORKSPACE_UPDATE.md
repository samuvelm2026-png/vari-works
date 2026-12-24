# VariWorks workspace update • 24 December 2026

This release includes the Graph Update. The sidebar starts expanded on desktop. Use the panel button to switch between the full menu and icons. Navigating between pages keeps the selected width. On mobile, close the drawer with its arrow or Escape. Settings stays at the bottom left. The top bar shows the current page once.

For an existing Graph Update installation only the frontend changed. Keep local environment files and run `docker compose up -d --build --no-deps web` in the existing project. The instructions below also cover upgrading older installations.

## Update an existing local installation

1. Back up the source, database and uploaded documents. Extract to a new folder. Review and merge changes into the current project, keeping local .env files, uploads, Git history, database volume and Compose project name. Keep your local edits.
2. In the existing folder containing docker-compose.yml run the commands below. The second command refreshes only the web container's anonymous dependency volume for the new QR component. No new schema revision is required over 20261223_books.

```powershell
docker compose up -d --build api
docker compose up -d --build --no-deps --renew-anon-volumes web
docker compose ps
```

3. Visit http://localhost:5173 and refresh. For a new installation see START_HERE.md. The full app needs FastAPI and PostgreSQL. Keep the database volume intact.

## Quick checks

- Use Ctrl K or the search field. Type A to expand Accounting, P to find payments or purchases, or type a page name. Use arrow keys, Enter and Escape.
- Dashboard shows eight company totals. The chart period changes only the comparison. Gross invoices include tax. Pick Month, Quarter, Year or Custom. Hover, tap or use arrow keys for daily cumulative amounts. Click Sales or Purchases above the graph for current invoices, or the change below for previous invoices. Custom compares the same number of days immediately before the start date. Presets compare calendar periods. Export the comparison as CSV, Excel or PDF. Switch to Expenses vs purchases for its own period. Longer lists scroll inside the dashboard on desktop. Narrow screens stack sections.
- Settings → General saves your name and phone for regular accounts. Job title and display preferences stay in this browser. Company details and invoice logo use Companies and Invoice design. Sign-in & security links to verification and password recovery. Plan & usage shows available company counts. No subscription checkout is connected.
- Customers → Export all CSV includes all customer records for the selected company. Export filtered CSV respects the current search. Use View → New invoice to preselect a customer. New invoice in the header starts a blank invoice.
- Invoices → Drafts keeps existing drafts and editing. Old draft links redirect here.
- Client messages → choose a customer. First save the correct email and enable portal access in Customers → Edit. Verify the address with the customer before sharing. A verified account with that email can see the linked sales invoices, quotes, messages and shared work. Messages stay in the portal. The customer can reply or review. If no documents appear, check the invoice uses the saved customer record.
- Customer portal → Send verification link → enter your sign-in email → open the link and verify → return and refresh access. Outbound verification needs working SMTP. For local testing refer to compose.mail-demo.yml. The owner and customer have separate roles.
- Invoice design → New or Edit → choose layout, paper, accent, logo and notes. Save. For an individual invoice, override the paper beside Download PDF. Use 58 mm or 80 mm for a receipt. For direct printing select matching paper in the printer driver. Test long orders and your own printer before issuing customer documents.

## Collect or record money

1. A company owner can optionally set the business UPI ID in Invoice design. Verify the recipient separately before use. Remove the ID to disable this option.
2. Open an unpaid sales invoice and expand Collect via UPI. The customer can also open the shared invoice under Customer portal and choose Pay via UPI. The QR and app link contain the outstanding amount. Check the name, ID and amount before paying. No gateway or automatic settlement is enabled.
3. Check the actual bank transaction before recording it. Go to Payments & credits → Record receipt for sales or Record paid for a purchase. Enter the actual amount, method, date and reference and confirm once. For example a ₹236 invoice less ₹36 already paid leaves ₹200. Recording another ₹50 leaves ₹150. Open the invoice to print the receipt.
4. A purchase entry records a supplier payment made separately. Credits and refunds are accounting records. No funds are moved by these forms. GST challan and government payment services still need a live provider.

## Verification notes

Tested with a disposable PostgreSQL 16 database, Alembic, FastAPI, Vite and headless Chromium. Backend suite passed 40 tests with deprecation warnings. The analysis script passed 12 assertions. The Phase 1 browser suite and workspace browser checks ran with sample records. These checks covered dashboard navigation, customer CSV, settings, eight-card rows, drafts, portal access, PDF page sizes and a partial payment. The browser tests used a disposable account and simulated verified email in the test database. Real email delivery, bank transfers, live GST services, physical printers, Docker startup and deployment were not tested.

For developers only, verification/workspace_smoke.py requires its own empty, migrated local test database, matching local API and frontend, VW_EMPTY_TEST_DB=yes, DATABASE_URL_SYNC for that test database, Playwright Chromium, PyMuPDF, requests and psycopg2. Keep it separate from other test runs because sample GSTINs repeat. The script creates test records and changes verification state for its generated account. Never run it against real data.
