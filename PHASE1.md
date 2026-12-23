# VariWorks | Phase 1 update
23 December 2026 · Full source, based on VariWorks_Books

## Upgrade from Books

Keep a recoverable backup of your source folder, database and uploads. Unzip into a separate folder and review any local changes. Merge the contents of vari-works into your existing project directory, keeping your .env files, uploads, Git history and Compose project name. Use a test copy first. No new database revision is required on top of 20261223_books. The API image needs a rebuild for the QR library. From the folder containing docker-compose.yml run

```powershell
docker compose up -d --build
docker compose logs --tail 60 api
```

Open http://localhost:5173, sign in and select a company. Do not delete your database volume. For a first installation follow START_HERE.md. A standalone frontend deployment cannot use these features without the updated backend. No new external provider credentials are needed.

## Review guide

| # | Open | Try this |
|---|---|---|
| 1 | Dashboard → Invoice comparison | Click a sales or purchase bar to see the matching invoices. |
| 2 | Dashboard → Month, Quarter, Year or dates | Presets compare full calendar periods, including January–December for Year. Custom ranges compare the preceding equal number of days. Amounts include tax and exclude cancelled invoices and drafts. |
| 3 | Business insights, Financial reports, ITC or Audit | Download PDF, Excel or CSV. Empty reports disable downloads. Audit exports cover one page. PDF uses rendered text. Excel supports 20,000 data rows. |
| 4 | Customers → Edit → Tags | Save a tag, then search it in Business insights → Customers. Expand the invoice count. Unlinked invoices remain separate. |
| 5 | Business insights → Vendors | Compare gross purchases and open balances. Expand Compare vendor rates by item. Select an item to see taxable value per unit within the date range across vendors. Free-text matches use description and unit. |
| 6 | Items & services → Edit / View | Save a category. View and download the product QR. It encodes the SKU or the item ID when the SKU is blank. |
| 7 | Business insights → Quotes | Conversion is the percentage of visible quotes marked Invoiced. It measures conversion history, including any later cancellation of the resulting invoice. |
| 8 | Business insights → Payments | Filter by posting date, direction, kind or method. Cash impact uses positive receipts and negative outflows. A credit without a refund has zero cash impact. |
| 9 | Invoice design | Select a layout and accent, add a custom label and value, then save. Check an invoice and download its PDF. Design settings apply to reprints too. |
| 10 | Notification bell | Review overdue and next-seven-day entries. Read state is local to the browser session, company and user. Reopen to refresh. No push or email service was added. |
| 11 | Projects | Set the project deadline, add a task, assign a staff name and due date, edit progress and export. Staff text does not grant account access. |
| 12 | Business insights | Search across columns and combine relevant date, status, method and direction filters. Clear filters to restore the list. Invoice and party balances are current, not historical snapshots. |
| 13 | Business insights → GST checks | Review missing supplier details, GSTIN structure, state discrepancies, duplicate purchase references, mixed taxes and total differences. Flags are for local review only. No data is corrected or filed automatically. |
| 14 | ITC reconciliation | Choose a month, load a saved comparison or import normalized CSV. Import replaces that month's statement. Review exceptions and export. Tax differences are books minus statement per tax head for uniquely paired rows. |
| 15 | Audit log | Filter by UTC dates, user ID prefix and action or entity. Each page holds up to 100 events. |

## Testing boundaries

Run tests on disposable databases only. Never use customer records. See BOOKS_UPDATE.md for local test configuration. The two browser scripts each need their own empty migrated database. They use API sign-in and local Chromium against the Vite production preview and FastAPI. Run node verification/analysis.mjs for date and calculation checks. The scripts do not sign in to third-party products or submit live filings and payments. These are sample tests, not certification of all workflows or statutory correctness.

## Results of the final rerun

- PostgreSQL 16 and pytest with integration tests enabled — 40 passed, 111 warnings. The warnings include dependency deprecations.
- Javascript report calculations — 12 assertions passed. Vite production build passed.
- verification/phase1.py — passed. Includes a ₹236 sale with ₹36 collected and ₹200 open in Excel, report downloads, invoice PDF, tags, category, QR, vendor price, task status, notification, ITC and audit checks.
- verification/browser_smoke.py — passed. Includes stock, barcode, journal, bank import and matching, report selectors and dashboard. The extra 26 page checks only verify that pages render nonempty content.
- Docker Compose itself, production data, paid providers, every possible click path, mobile browsers and load tests were outside the executed checks.
