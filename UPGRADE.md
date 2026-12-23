# VariWorks • Billing workspace

This release upgrades the React client, FastAPI service and PostgreSQL schema together. Use it first with a test copy of your data. No customer data, access tokens or .env files are supplied.

## Windows local upgrade

1. Back up your current folder, database and uploads. Keep the existing Compose project name and database volume. From your original project directory with the database running, the default development configuration supports this backup.

```powershell
docker compose exec -T db pg_dump -U vari_user -d vari_works -Fc -f /tmp/vari-before.dump
docker compose cp db:/tmp/vari-before.dump ../vari-before.dump
```

2. Extract the ZIP to a temporary location. Copy the contents inside vari-works into the existing project folder. Retain backend/.env, frontend/.env, backend/uploads, Git history and site-specific deployment settings. Do not nest a second vari-works folder. Never run docker compose down -v during this upgrade.
3. Open PowerShell at the folder containing docker-compose.yml. On a fresh install only, run setup.ps1 or setup.sh first to create local environment files. Existing installations should keep their original secrets.

```powershell
docker compose up -d --build
docker compose ps
docker compose logs --tail 50 api
docker compose exec api alembic current
```

4. Confirm migration 20261222_billing. Visit http://localhost:5173 and hard refresh. The API applies migrations on startup. For a separate deployment, migrate with alembic upgrade head from backend before serving requests. Deploy both services. A static frontend alone cannot save records. Use HTTPS and set the deployed API URL, allowed origins and FRONTEND_ORIGIN. The local Compose defaults are for development only.
5. If you need to roll back, restore the application, matching database backup and uploads together. Downgrading the migration removes the new billing records.

## First walkthrough

- Sign in → Companies → create or select an active business.
- Sales → Customers → New customer. Enter a name and state. Verify the address before enabling the portal.
- Items & services → New item → set unit, HSN or SAC, rate and tax.
- Quotes → New quote → saved customer → Insert saved item → Save quote. Mark Sent shares it in the portal. Email quote sends a sign-in link via SMTP. Record the decision or let the customer accept. Convert to invoice → review the issue date and terms → Save invoice.
- Open the invoice to record a payment. Confirm the amount. Try a partial payment followed by the balance. Download PDF, print the receipt and check Payments & credits and Business reports.
- Customer access uses a separate registered account with the same verified email at /portal. Sharing gives that account access to linked sales invoices, non-draft quotes, linked timesheets and messages. Disabling portal access revokes visibility. Changing the email and re-enabling shares linked history with the new address. Existing invoices without a contact ID are not matched by name.

## Coverage of the supplied reference

The reference lists A through R and discusses purchasing separately. These are capability groups, not individually certified acceptance tests. Two purchase workflows are listed separately below.

| Area | Available in this build | Limits or setup |
|---|---|---|
| A Dashboard | Six-month sales, expenses, net receipts, balances, ageing, shortcuts, recent activity | Current company. Cards span all dates. |
| B Customers | Contact and tax details, payment days, addresses, search, protected deletion, statement, unpaid filter, portal access | INR. Verify emails before sharing. |
| C Items | Goods and services, SKU, unit, HSN/SAC, rates, GST, invoice insertion | No inventory ledger. |
| D Quotes | Draft and edit, preview, print, portal, email link, accept, decline, expiry checks, conversion | Mark Sent alone sends no email. |
| E Invoices | Manual or linked, valid drafts, due date, references, project, discount, shipping as a tax line, terms, A4 PDF, print, duplicate, cancel, list filters and CSV | Drafts require complete valid lines. Issued records are not edited in place. Review tax treatment and rates. |
| F Payments | Partial and full payments, reference, method, balance, receipt, ledger export | Records transactions only. No funds move. |
| G Credits | Reason, invoice-level credit, refund and combined credit refund | Commercial adjustments only. No statutory GST credit note, return amendment or unused credit pool. |
| H Expenses | Category, merchant, before-tax amount, tax, date, receipt and rebilling | JPEG/PNG only. Review rate and GST before conversion. |
| I Recurring | Once, weekly, monthly, quarterly, yearly, pause, resume, stop, run due | Copies a saved sale. No automatic debit. |
| J Projects and time | Customer, staff label, budget, timer, weekly view, billable work, approval, conversion | Timer needs the form open. One entry per conversion. |
| K Delivery challans | Draft, dispatch, delivery, print and conversion | Internal tracking, no government registration. |
| L GST | Existing calculators, return summaries, ITC and review JSON | No new live filing, government schema certification, IRN or e-way credentials. Commercial adjustments do not flow into GST. |
| M Customer portal | View invoices, download, quote decisions, time approval, reviews and messages | Verified login and contact opt-in required. No online checkout. |
| N Reports | Customer, project, item, expenses, unbilled value, ageing, CSV | Management reports only. Sales by item groups descriptions, codes and units. |
| O Automation | Due invoice generation, manual and optional overdue email | Requires daily job. No custom workflow designer. |
| P Design | Heading, optional business image, three layouts, terms and footer | Original product logo and palette retained. Current design applies to reprints. Portal uses standard layout. |
| Q Access | Existing company memberships and administration. Workspace writes restricted to owner/accountant. | Members with read access can see company records. No new custom role editor. |
| R Integrations | SMTP links, manual WhatsApp sharing, existing configured services | No live gateway, WhatsApp Business automation or new third-party connectors. |
| 19 Vendors | Vendor records, purchase entry and statements | Use a saved vendor for orders. |
| 20 Purchase orders | Draft, order, receive and convert to purchase invoice | No stock receiving or supplier payment transfer. |

## Operations

Set EMAIL_PROVIDER=smtp, SMTP_HOST, SMTP_PORT, SMTP_FROM, TLS and credentials in backend configuration. Set FRONTEND_ORIGIN to the public frontend. Use a test mailbox first. For recurring invoices and opt-in overdue reminders, configure your scheduler to run the following daily in the project directory. Use one scheduler.

```sh
docker compose exec -T api python -m app.scheduled_billing
```

Each run generates at most one due invoice per schedule. A missed period may need another run. A reminder requires an opted-in invoice, enabled contact, due date in the past, outstanding balance and working email. Review logs and delivery failures. The job is not automatically installed. No external provider credentials are embedded.

## Verification and release limits

Tested with a fresh local PostgreSQL database, FastAPI and Vite. The integration test is opt-in and writes test users, so use only an empty, disposable migrated database. From backend run VW_EMPTY_TEST_DB=yes python -m pytest -q on Linux. Run npm ci and npm run build from frontend. Test results and remaining checks are in CHECKS.md.

Run staging acceptance with your accountant and own anonymised examples before live use. Check migration against a restored copy, financial rounding, exports, alternate roles, retention rules, mail delivery, backup recovery and production load. Large company histories currently load as a single workspace. Protect database backups as they contain contact details and receipts.
