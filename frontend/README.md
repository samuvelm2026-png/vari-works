**Start with [SWITCH.md](SWITCH.md) and Setup-Switch.cmd for account and company switching.**

# VARI Works Frontend

React + Vite + Tailwind frontend for the VARI Works GST backend. Covers every module the backend exposes: auth, companies, invoices, GST returns, ITC reconciliation, payments/challan, e-invoice/e-way bill, OCR bill scanner, bulk upload, compliance calendar, reports, and audit log.

## Quick start

```bash
npm install
cp .env.example .env    # point VITE_API_BASE_URL at your running backend
npm run dev              # http://localhost:5173
```

Requires the [VARI Works backend](../vari-works-backend) running (default `http://localhost:8000/api/v1`).

## Project layout

```
src/
  api/            # one thin client module per backend router (client.js handles
                   # JWT attach, X-Company-Id attach, silent refresh, 401 handling)
  context/        # AuthContext (user/session), CompanyContext (active tenant)
  components/     # Layout (sidebar + company switcher), ProtectedRoute, ui/Primitives
  pages/          # one folder per module, mirroring the backend's routers
```

## How auth + multi-tenancy work here

- JWT access/refresh tokens are stored in `localStorage` and attached automatically by `api/client.js`.
- Every company-scoped request also sends `X-Company-Id`, matching the backend's tenant-isolation dependency. `CompanyContext` tracks the active company and exposes a switcher in the top bar (for users who belong to more than one company).
- A 401 triggers one silent refresh attempt; if that also fails, tokens are cleared and the user is sent to `/login`.

## Notes on the "stub" backend integrations

The GSTR-2B sync, IRN/e-way bill generation, and CPIN generation buttons call real endpoints, but the backend intentionally returns HTTP 501 for these until GSTN/IRP credentials are configured server-side (see the backend's `services/gstn_client.py` / `irp_client.py`). The UI surfaces that 501 message directly to the user instead of pretending the action succeeded — you'll see this as an inline message under the relevant button rather than a fake success state.

## Build

```bash
npm run build   # outputs to dist/
npm run preview # serve the production build locally
```
