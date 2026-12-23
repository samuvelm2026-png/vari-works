# VARI Works — Full Stack

Start with [START_HERE.md](START_HERE.md) for this release, local email testing and production hosting.

GST invoicing and compliance app: FastAPI + PostgreSQL backend, React + Vite frontend.

```
vari-works/
  backend/     FastAPI app (see backend/README.md for backend-only details)
  frontend/    React + Vite app (see frontend/README.md for frontend-only details)
  docker-compose.yml
  setup.sh
```

## Option A — Docker (recommended, fastest)

Requires Docker and Docker Compose.

```bash
./setup.sh              # generates backend/.env and frontend/.env
docker compose up --build
```

This starts three containers:
- `db` — Postgres 16 on `localhost:5432`
- `api` — FastAPI on `localhost:8000` (runs `alembic upgrade head` automatically on boot)
- `web` — Vite dev server on `localhost:5173`

Open **http://localhost:5173**, register an account, log in, and go to
**Companies → + Add company**.

API docs (Swagger UI): **http://localhost:8000/api/docs**

To stop: `docker compose down` (add `-v` to also wipe the Postgres volume).

## Option B — Run natively (no Docker)

### 1. Database

Install Postgres locally, then:

```bash
createuser vari_user --pwprompt   # password: vari_password
createdb vari_works -O vari_user
```

(Or use any Postgres instance — just update the URLs in `backend/.env` to match.)

### 2. Backend

```bash
cd backend
python3 -m venv venv
source venv/bin/activate        # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env            # edit JWT_SECRET_KEY, DB URLs if needed
alembic upgrade head            # creates all tables (migration is already generated)
uvicorn app.main:app --reload
```

Backend now runs at `http://localhost:8000`.

### 3. Frontend

In a second terminal:

```bash
cd frontend
cp .env.example .env            # VITE_API_BASE_URL=http://localhost:8000/api/v1
npm install
npm run dev
```

Frontend now runs at `http://localhost:5173`.

## Known fix already applied

`requirements.txt` pins `bcrypt==4.0.1` alongside `passlib==1.7.4`. Without
this pin, `pip install` grabs `bcrypt>=4.1`, which is incompatible with
`passlib` 1.7.4's internal self-test and makes **every** registration/login
fail with `password cannot be longer than 72 bytes`. Don't upgrade `bcrypt`
independently unless you also upgrade `passlib` (or switch off it) and
re-verify signup/login.

## Testing the "add company" flow

1. Register a user at `/register`, then you'll be logged in automatically.
2. Go to **Companies** in the sidebar → **+ Add company**.
3. Fill in:
   - Legal name — any text
   - GSTIN — 15 chars, format `NNAAAAANNNNAZN` (first 2 digits = state code, must
     be a valid code; the backend validates format and checksum-style pattern)
   - PAN — 10 chars, format `AAAAANNNNA`
   - City / Pincode / Industry — optional
4. Submit. On success the form closes and the company appears in the table
   with its `state_code` derived from the GSTIN.
5. Test **Select** (sets the active company used by all other company-scoped
   pages), **Edit** (GSTIN/PAN are locked after creation), and **Deactivate**
   (soft delete — company stays in the list with an "Inactive" badge).

A quick way to sanity-check the API directly, bypassing the UI:

```bash
# Register
curl -X POST http://localhost:8000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"email":"test@vari.works","password":"TestPass123!","full_name":"Test User","phone_number":"9876543210"}'

# Login (grab access_token from the response)
curl -X POST http://localhost:8000/api/v1/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"test@vari.works","password":"TestPass123!"}'

# Create a company
curl -X POST http://localhost:8000/api/v1/companies \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer <access_token>" \
  -d '{"legal_name":"Acme Traders Pvt Ltd","trade_name":"Acme Traders","gstin":"29ABCDE1234F1Z5","pan":"ABCDE1234F","city":"Bengaluru","pincode":"560001","default_industry":"trading_retail"}'
```

This exact sequence has been verified to work end-to-end against the
included backend.

## Customer admin

Open the separate admin portal at http://localhost:5173/admin/login after
starting the project. The registered customer application uses /login.
See [Admin setup](ADMIN_SETUP.md) for Windows instructions.

The upgraded admin portal includes company membership approvals, processing failures,
compliance reminders, an activity log, support tickets, per-company feature access,
and monthly usage. Setup and role-specific workflows are in ADMIN_SETUP.md.
