**Start with [SWITCH.md](SWITCH.md) and Setup-Switch.cmd for account and company switching.**

For Samuvel and Nila on the same login, follow ONE-LOGIN.md first.

# Current release

Read [RELEASE.md](RELEASE.md) for the approved landing page, workspace changes, database migration and test results. The earlier upgrade notes below describe previous versions.

Read [PHASE1.md](PHASE1.md) first for the latest 15 upgrades and test guide.

**23 December update** — Read [BOOKS_UPDATE.md](BOOKS_UPDATE.md) first for the upgrade, checks and known limits.

**Billing upgrade:** Read [UPGRADE.md](UPGRADE.md) first for installation, migration, test coverage and limitations.

# VariWork · setup and deployment

## Start on your Windows laptop

Open the extracted vari-works folder in VS Code. Start Docker Desktop. For an existing local installation keep the same Compose project name, database volume and .env files. Back up your existing database before upgrading.

Run in PowerShell:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\setup.ps1
docker compose -f docker-compose.yml -f compose.mail-demo.yml up -d --build
docker compose exec api python -m app.provision_admin
```

Open **http://localhost:5173/login** for customers and **http://localhost:5173/admin/login** for the designated admin, samuvelm2026@gmail.com. Provisioning asks you to choose a password or confirm your current one. For local administrator recovery use `docker compose exec api python -m app.provision_admin --reset-password`.

With the development mail override, open **http://localhost:8025** on the same computer to see registration and recovery mail. This is a local test inbox. For ordinary development without test mail, use the original docker-compose.yml alone.

## Customer account flows

- Registration sends a verification link when SMTP is configured. Visit the link and select Verify email. For existing accounts, Resend verification email is available in Settings under Sign-in & security. Verification records address ownership; existing password accounts continue to sign in while awaiting verification.
- Forgot password sends a 20-minute one-time link. The verification link is valid for 24 hours. New links replace earlier links of the same kind; repeat requests are throttled. Resetting the password invalidates previous access and refresh tokens.
- The remember-me checkbox selects persistent local storage. Otherwise the login session uses the tab's session storage. Signing out clears both.
- Set GOOGLE_CLIENT_ID on the server using a Google Identity Services Web client. Add the exact frontend origins in the Google Cloud console. For local Docker, set GOOGLE_CLIENT_ID in backend/.env and run `docker compose up -d --force-recreate api`. Use http://localhost:5173 as the local authorized JavaScript origin. For production, register the exact HTTPS frontend origin and use the corresponding Web client ID in deploy/production.env. The sign-in page shows Continue with Google when a client ID is configured. A configured deployment renders the Google Identity Services button. The backend verifies the signed token and uses its subject for identity. Existing password users confirm their password before linking. Administrators and support operators sign in with their VariWork password.
- With real email, set EMAIL_PROVIDER=smtp, FRONTEND_ORIGIN, SMTP_HOST, SMTP_PORT, SMTP_FROM and, if required, SMTP_USER and SMTP_PASSWORD. Use starttls or ssl in production. Verify the sender with the provider and test actual inbox delivery. Provider failures are recorded in API logs; users can request another link.

## Original bill storage

New successful JPEG/PNG scans store the original bytes in PostgreSQL with their company ID. The scanner lists the latest 100 originals. Create a purchase invoice from the scan to keep a download action on the saved invoice. Include the database in backups and size it for scanned images. Previous uploads with no recorded company ownership are not automatically assigned. Preserve any legacy upload directory separately.

## Production option A · single Docker host

Point a real DNS name at your server, allow incoming TCP 80/443, and install Docker Compose. Copy deploy/production.env.example to deploy/production.env. Fill VARI_DOMAIN with the DNS name (no scheme), and give VARI_DB_PASSWORD and VARI_JWT_SECRET separate, randomly generated secrets. URL-safe hex values work for the database connection strings. Generate each separately with `python -c "import secrets; print(secrets.token_hex(32))"`. Keep this environment file private.

```shell
docker compose --env-file deploy/production.env -f compose.production.yml up -d --build
docker compose --env-file deploy/production.env -f compose.production.yml ps
docker compose --env-file deploy/production.env -f compose.production.yml exec api python -m app.provision_admin
```

Caddy serves the static frontend, handles automatic HTTPS with your domain, and proxies /api/* and /health to FastAPI. The database is internal. Alembic migrations run before API startup; PostgreSQL and TLS state use named volumes. This production stack uses a separate database volume from the development stack. To move existing data, restore a verified backup into the target database before the API migration and verify records afterwards.

## Production option B · Vercel frontend with a separately hosted API

Select the frontend directory as the Vercel root. Build with npm run build, output dist. The included vercel.json handles SPA deep links. Set VITE_API_BASE_URL to your HTTPS API URL ending in /api/v1 before building. Host backend/Dockerfile on a Docker-capable API host with persistent PostgreSQL. Set DATABASE_URL (postgresql+asyncpg), DATABASE_URL_SYNC (postgresql+psycopg2), FRONTEND_ORIGIN and ALLOWED_ORIGINS (actual frontend HTTPS origin), APP_ENV=production, DEBUG=false, a strong JWT_SECRET_KEY and the desired mail and Google settings. Run alembic upgrade head before starting the API. For hosts assigning PORT, set the service start command to bind uvicorn to that port.

## Release checks on your own domain

Check /health, refresh /admin/login, register a test customer, verify the email, reset the password, try the previous password and sign in again. Test the actual Google client with an authorized origin. Scan a sample bill, create its purchase invoice, reopen it after an API restart and download the original. Check that a second company's account cannot download it.

## GST scope

The GSTR-4 preparation worksheet aggregates local sales and purchase registers for the selected year. It does not establish scheme eligibility, compute the final composition liability or submit a return. IRN, e-way bill, live GSTR-2B and CPIN still require provider-specific integration, taxpayer authorization and sandbox acceptance. Keep those functions out of live customer workflows until integrated and tested.
