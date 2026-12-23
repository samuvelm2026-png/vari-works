# VariWorks | Inventory, reconciliation and financial reports

23 December 2026 · Full source update for the Auto Sidebar build

## Upgrade an existing local installation

1. Back up the source folder, PostgreSQL database and uploaded documents. Check that the backup can be restored. Use a test copy first.
2. Extract the archive separately. Merge the contents of vari-works into your existing project root. Keep the same Docker Compose project name and directory, local .env files and backend/uploads. Preserve any local edits using a diff. Do not delete the database volume.
3. From the directory containing docker-compose.yml run the following commands.

```powershell
docker compose up -d --build
docker compose logs --tail 60 api
docker compose exec api alembic current
```

The API startup applies migration 20261223_books. It adds a company event table and two nullable invoice-line identifiers. Expect 20261223_books (head). Resolve any migration error before continuing. Open http://localhost:5173 and sign in. Choose a company. The Accounting section contains all four new pages. The frontend alone cannot store accounting entries. See START_HERE.md for first installation.

## Walkthrough with an empty test company

| Step | Action | Expected result |
| --- | --- | --- |
| 1 | Sales → Items & services. Save Pen as Goods with SKU P1, unit NOS, HSN 9608, rate 100 and sample GST 18%. | Pen appears in the saved item selector. |
| 2 | Accounting → Inventory → New batch. Select Pen, Main warehouse, batch A, quantity 10, cost 40 and minimum 2. Use today's date. | 10 units and ₹400 stock. Barcode opens an SVG. |
| 3 | Invoices → new invoice. Choose Purchase and a test vendor, insert the saved Pen, 2 units at ₹100 before tax, no discount. Issue it. | 12 units and ₹600 stock. Average cost ₹50. |
| 4 | Issue a sales invoice to a sample buyer for 2 of the same saved Pens at ₹100 each before tax. | 10 units worth ₹500. Receivables ₹236 and profit ₹100. |
| 5 | Payments & credits. Record ₹236 against the sale by bank transfer with reference TX1. | Receivables clear. Bank increases by ₹236. |
| 6 | Bank reconciliation. Change the date in verification/bank.csv to the payment date. Import it and match. Import again. | One match. Reimport skips the duplicate. Undo releases the pair for manual matching. |
| 7 | Inventory → Damage. Record one Pen from Main / A with a reference. | 9 units, ₹450 stock and ₹50 net profit. |
| 8 | Financial reports. Review Trial balance, Balance sheet, Profit & loss, Cash flow, General ledger, Cash book, Bank book, Receivables and Payables. | Equal debits and credits. Assets equal liabilities plus equity. CSV export is available. |

The example uses artificial data for software checks. Choose the applicable tax treatment with your accountant.

## Posting rules and limits

- Only linked saved goods with a batch update stock automatically. Free text, old rows and imports without item links do not. Set accurate cutover quantities. Existing invoices contribute to the books. Avoid duplicating their opening balances. Untracked purchases go to Purchases.
- Use chronological dates per lot. The moving average is per warehouse and batch. For transfers, create a zero-quantity destination with the same batch and expiry first. Later active movements can block cancellation. A settlement history also blocks cancellation. Transfers leave total value unchanged.
- Returns are physical stock adjustments. Enter original cost for sales returns. Record commercial credits or refunds separately. The system does not validate returned quantities against original invoices or split tax on credits automatically. Review tax adjustments before using reports.
- One bank ledger per company. Use CSV or XLSX, first sheet, at most 2 MB and 2,000 data rows. Date, Reference, Amount or Date, Reference, Debit, Credit. Positive amounts are deposits. Supply unique references for repeated identical transactions. Date, normalized reference and signed amount identify duplicates. Ambiguous book candidates require manual review. No split, combined or multi-bank matching. Matching never posts income twice.
- Cash settlements post to Cash. Other settlement methods are treated as Bank. Expenses include tax in the expense amount. Cash and Credit card expenses use Cash and Card payable respectively. Other expense methods use Bank. Review gateway clearing, card liabilities, input tax eligibility and opening balances with an accountant.
- Accounts & journals supports paired postings, opening balances, cash/bank transfers, asset acquisition and manual depreciation by asset reference. No automatic depreciation schedule or asset disposal. Closing is an irreversible owner lock through a past March 31. Earnings carry forward in the balance sheet. The close operation does not post reset journals. Cash flow shows monthly movement, not a classified statutory statement.
- Dashboard profit uses April to date. Select the same period in Financial reports to compare. Reports are for internal review. The journal derives entries from source records on read. High-volume load testing and a production audit are still required.
- No live gateway collection, bank feed, GST submission, IRN or e-way bill issuance was connected. Existing provider placeholders remain. These require provider setup, integration and separate end-to-end validation.

## Verification on 23 December 2026

- Fresh local PostgreSQL 16 with the migration chain through 20261223_books. The baseline had 33 passing tests. The upgraded suite passed 35 tests (111 warnings, including dependency deprecations). The two new test functions contain multiple scenario assertions in backend/tests/test_books.py.
- Checks cover batch creation, barcode response, insufficient quantity, stock valuation, purchase and sale, transfers, damage, returns, cancellation order, settlement, duplicate CSV, Excel parsing, ambiguous references, manual match and undo, journal entries, fixed asset carrying value, expense, year lock and company isolation. The financial checks use sample amounts, not real customer data.
- Vite production build passed with a chunk-size warning. Chromium against the built frontend and local FastAPI passed the inventory form, barcode display, invoice batch selector, journal submission, statement upload and auto-match, dashboard and nine report selectors. Another 26 URLs received a basic nonempty-page check only. Sign-in for this test used the API. UI checks do not validate every action, exported file or amount.
- Docker Compose itself, the user's database upgrade, provider credentials, concurrent load, mobile devices and actual tax filing were not tested. No production sign-off is implied.

For repeat tests use an isolated empty migrated database, never a live database. Set DATABASE_URL, DATABASE_URL_SYNC, JWT_SECRET_KEY, STORAGE_BACKEND=local and VW_EMPTY_TEST_DB=yes in the test environment. Run python -m pytest -q from backend. For the separate browser test, use a second fresh local installation, enable the same test flag, install Python Playwright and Chromium, and run python verification/browser_smoke.py from the project root. The test creates disposable records.
