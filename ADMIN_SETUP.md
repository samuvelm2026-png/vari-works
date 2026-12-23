# VariWork admin setup

The customer app opens at http://localhost:5173/login. The separate administrator
sign-in opens at http://localhost:5173/admin/login and leads to /admin.

## Run on Windows

1. Start Docker Desktop. Open the extracted vari-works folder in VS Code.
   When updating a previous installation, use the same Docker Compose project
   name and existing database volume to see your registered customers.
   Keep your existing backend/.env and frontend/.env settings.
2. In the PowerShell terminal, run:

   ```powershell
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1
   docker compose up -d --build
   docker compose exec api python -m app.provision_admin
   ```

3. On a fresh database choose and confirm a password. For an existing account,
   enter the current VariWork password. If you own this installation and need a
   new password, press Ctrl+C to exit the current prompt and run this command
   instead. It changes the designated administrator's password and expires prior
   admin sessions:

   ```powershell
   docker compose exec api python -m app.provision_admin --reset-password
   ```

4. Sign in at http://localhost:5173/admin/login with samuvelm2026@gmail.com
   and the VariWork password you selected. Terminal password entry is hidden.

## Customer directory

The three summary cards filter the directory by account status. Search by name,
email, phone or linked company and combine the search with the status filter.
Open View details to see contact information and company-specific roles.
Enable access or Disable access asks for confirmation with the customer's email.
A successful change updates the panel, list and counts. The API checks account
status on authenticated requests. Only the provisioned admin can manage accounts.

## Platform operations upgrade

Use the same Compose project name and existing PostgreSQL volume for an upgrade.
Preserve the existing backend/.env and frontend/.env. Rebuild with
`docker compose up -d --build`. The API applies the new Alembic migration on
startup. Sign in at /admin/login. Previously provisioned administrators can use
their existing password.

| Admin module | Workflow |
|---|---|
| Company directory | Search company name, GSTIN or member email. Request a new membership, a role change or removal. An owner approves it in the company workspace under Support & reminders. |
| Processing failures | Review OCR, CSV validation/import and report errors. Download row details as JSON. Retry read-only report generation. Correct the source and resubmit invalid imports in the company workspace. |
| GST & compliance | Filter by period, company and company-reported filing status. Review differences from uploaded ITC statements. Send in-app reminders to active owners and accountants, once per recipient, form and month. |
| Admin activity log | Search account access decisions, support role grants, owner approvals, feature changes, reminders, report retries and ticket actions by actor, action, target or date. |
| Support tickets | Customers create tickets in Support & reminders. Operators assign tickets, keep an internal note and send a customer-facing update or resolution. Owners and accountants can share a single invoice summary for 24 hours and withdraw consent. |
| Feature access | Control OCR, bulk upload, reports and e-invoice separately for each company. Existing companies start with each module enabled. The API enforces the setting on requests. |
| Usage dashboard | View monthly invoice creation and tracked OCR, import, report and failure counts. Active companies are those with an invoice created or a tracked job that month. |

Grant or revoke the support operator role in Customer admin → View details.
Support operators use /admin/login to access tickets and failure information.
A company owner's normal login handles membership approvals and filing
status updates. Administrators use tickets to view a consented invoice summary.

Processing-job tracking, reminders and platform audit history start with this
upgrade. Invoice counts also include existing invoices. The compliance page uses
the app's monthly calendar estimates and local preparation status. External
GST filing and email/SMS delivery require separate provider integrations.
