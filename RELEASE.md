# VariWorks workspace update

The landing page is at `/login`. Use the adjacent **Sign in** and **Create account** actions to open `/signin` and `/register`. The large heading and description each stay on one line on desktop. Smaller screens allow wrapping. The separate staff route remains available at `/admin/login`.

## Upgrade

This package contains the full source, including the API and a database migration. Deploy the matching backend and frontend together. Before an upgrade, back up PostgreSQL and retain your current environment files, uploads, database volume and Compose project name. The archive excludes credentials and local data.

- **Docker Compose** — Follow START_HERE.md for your environment. Both supplied Compose configurations run the migrations automatically when the rebuilt API starts.
- **Separate services** — With the existing database configuration in place, run the following in the backend directory before starting the updated API.

```sh
python -m pip install -r requirements.txt
python -m alembic upgrade head
python -m alembic current
```

The expected revision is `20261231_workspace`. The migration adds the optional personal location field and notification receipts. Downgrading this revision removes both. In the frontend directory, set VITE_API_BASE_URL to the deployed API base including /api/v1, run `npm ci` and `npm run build`, and publish dist. Keep SPA rewrites enabled. The bundled Vercel and Caddy configurations support route refreshes.

## Behaviour

- Ctrl+K, Cmd+K and the top search button share the same page picker. Mouse selection of Billing no longer leaves a dark focus ring. Keyboard focus remains visible.
- The eight dashboard metrics display data without links. The row scrolls horizontally on narrow displays. Other workspace pages use a tall content panel. Vendor creation and editing hide the existing list.
- Pull down from the top of a workspace page and release at the prompt to fetch data again. The gesture avoids form controls, modified forms, record editors and file upload forms to protect unsaved changes.
- Profile edits save the phone number with a country code and a personal location. Company details stay separate. A blank personal location falls back to the company city. Dark and light mode are saved per user in the current browser.
- Read receipts are scoped to the signed-in user and active company. Marking notifications read keeps the entries available in the full list. A changed due date produces a new notification.
- A record with missing data triggers a warning on its list. Valid purchase orders remain available. A page-level error boundary keeps navigation available if rendering fails. No database records are removed by these display safeguards.

## Verification

- The production frontend built successfully after a clean npm install from the lockfile. The four Node verification scripts passed.
- On an isolated PostgreSQL 16 database, migration to head, downgrade by one revision and re-upgrade succeeded. All 44 backend tests passed, including billing, purchase order state changes, profile persistence, idempotent notifications, books and proformas. Dependency deprecation warnings remain.
- Chromium used the compiled app with FastAPI and PostgreSQL. The flow covered the desktop hero, narrow screens, password sign-in, dashboard metrics, notification read actions, vendor creation, purchase details and editor, browser Back, pull-to-refresh, search and Ctrl+K, profile changes, theme persistence and navigation. A separate fault-injection step added an order with missing data to a real API response.
- The 34 route checks verify navigation and non-empty rendering without a document reload. They do not cover every action within each page. The unverified test account correctly receives HTTP 403 on the customer portal. The backend tests cover verified access separately.
- No live deployment, production account, third-party sign-in or external email delivery was used. The incomplete-order test reproduces one possible blank-screen cause. The original production data was unavailable.

### Repeating the browser test

Use a fresh disposable local database, a running API on 127.0.0.1 port 8000 and a Vite preview on 127.0.0.1 port 5180. Allow that preview origin on the API and build with VITE_API_BASE_URL set to http://127.0.0.1:8000/api/v1. Install Python Playwright and Chromium, set VW_EMPTY_TEST_DB=yes only for the isolated test environment, then run `python verification/workspace_release.py`. The test creates sample records. VW_CHROMIUM may point to an installed Chromium executable. Run the backend test suite against a separate empty migrated test database using `python -m pytest -q` in backend with the same test flag.
