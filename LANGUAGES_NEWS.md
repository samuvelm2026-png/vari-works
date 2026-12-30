# VariWorks • Languages & news

Use the Smart Layouts project's existing Docker Compose project name, backend/.env and uploads. Back up existing data first. Merge the source files into the same folder, keeping local configuration. Run from vari-works with Docker running.

    docker compose up -d --build api web

Open http://localhost:5173 and sign in. This update needs no new migrations, API keys or paid services.

* The globe beside the bell selects English or one of 22 Indian languages. Search by native name, English name or code. The dictionary in frontend/src/locale/catalog.js covers common navigation, dashboard and notification labels. Missing labels stay in English. Full forms, documents and news articles are not translated. Review terminology with native speakers before release. Fonts depend on the device.
* Bell → Workspace shows the existing inbox. Govt & finance lists GST portal news and RBI notices and press releases. Filter by tax or banking, open a story, then check the official source. PDF previews appear only for direct official PDF links in feed content and may be blocked by the publisher.
* Language, popup preference, dismissed update and read history are per user in local browser storage. Later hides the current popup without marking it read. Only the latest fresh item from the last seven days can pop up. No system push while the app is closed.
* Signed-in clients poll GET /api/v1/public-updates every 15 minutes while mounted. Allow outbound HTTPS to www.gst.gov.in and www.rbi.org.in from the API. Cache is per process. Failure retains last results in memory with a warning. Check source availability after deployment. These three feeds do not cover all government announcements.
* Checks performed separately include live feed retrieval, parser and cache tests, Vite build and Chromium with simulated workspace responses and fetched feed data. Docker and production sign-in were not exercised.
