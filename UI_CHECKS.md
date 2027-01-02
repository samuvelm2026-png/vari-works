# VariWorks UI update • 31 December 2026

Based on VariWorks-Languages-News.zip. The frontend, navigation test and workspace test changed. No database migration, tax calculation, chart logic or backend source change.

## Run
Keep the existing project folder, Docker Compose project name, local environment files and uploads. Back up before merging. In the vari-works folder with the existing backend and database running, use docker compose up -d --build web. Open http://localhost:5173.

## Verification
The test environment used Linux with a temporary PostgreSQL database, FastAPI and a Vite production build. All data for the checks was disposable. No live payments, filing or outbound email verification.

- 47 backend tests passed. The analysis, trend, payment link and portal JavaScript checks passed.
- Tested Chromium, Firefox and WebKit with 41 search destinations including shortcuts. Checked the search close button hit target, keyboard dismissal and dashboard at 1366×768, 1440×900, 1280×620, 1024×650, 390×844 and 320×640 CSS pixels. The desktop dashboard fits at these tested widths using sample data. Smaller screens allow vertical scrolling.
- Chromium checks included sidebar selection, undo, saving, collapse and expand, language selection, notification toggle, eight KPI links, four snapshot links, both deadline links, 14 non-empty CSV downloads and 14 create or edit action openings. Opening a form alone does not verify every save or validation path.
- Tested graph date filters and three export formats, inventory, journal and bank matching flows, settings, client messages, UPI link copying, recording a test receipt, portal access with a verified test account, and invoice PDF dimensions for A4, A5, Letter, Legal, 58 mm and 80 mm.
- Tested public account screens and the forgot password link. Invalid or missing verification tokens were not replaced with real email tokens.

## Limits
Browser engines on Linux are not native Windows or macOS tests. Device scale, browser zoom, fonts, long translations and user data can affect wrapping. No exhaustive testing of privileged admin actions, every button, all edge cases, third-party integrations or production systems. For regression checks run the scripts in verification against isolated fresh local test databases, one per script. Never enable VW_EMPTY_TEST_DB against real data.
