# VariWorks • Nila Design Studio

This is a local edition of VariWorks-Dashboard-Icons. It uses the existing billing, accounting and reporting APIs with a separate PostgreSQL database. No MCP service, model, API subscription or cloud credentials are required.

## Start on Windows

1. Extract the ZIP to a fresh folder. Keep the existing installation and its data separate.
2. Open Docker Desktop in Linux container mode. If another application uses ports 5174 or 8011, stop that instance first.
3. Open PowerShell in the extracted `vari-works` directory containing `compose.demo.yml`. No .env is needed for this command.

```powershell
docker compose -f compose.demo.yml up --build -d
docker compose -f compose.demo.yml ps
```

On first use the build downloads dependencies. Wait for the API to be healthy and web to be running. Open [Sign in](http://localhost:5174/signin) in a private window. Check the [API health endpoint](http://127.0.0.1:8011/health) if needed. The local customer details are prefilled. Click **Sign in**. The [landing page](http://localhost:5174/login) is also available.

| Local role | Email | Password |
| --- | --- | --- |
| Customer | studio@example.com | NilaDemo#27 |
| [Admin](http://localhost:5174/admin/login) | admin@example.com | NilaAdmin#27 |

Use a different browser profile for Admin, or sign out before changing roles. Use dummy data only. The credentials are public examples. Keep the project on localhost and never deploy this Compose file or its credentials. Use the normal setup for real accounts. A server restart rotates the demo signing key, so sign in again if needed.

## Reproduce the video

- The customer opens at the end of the payment example. The ₹1,000 receipt for Thendral Foods has already been posted. Check ₹86,730 sales, ₹39,010 received and ₹47,720 outstanding across 8 sales and 2 purchase invoices. An additional ₹1,000 payment on an open sales invoice changes these to ₹40,010 and ₹46,720.
- Check 4 customers, 3 vendors, 7 items, 3 projects, 12 hours, ₹5,000 expenses and ₹24,900 stock. Purchase orders include a draft and an ordered document. Open Financial reports to compare the ledger with collections.
- Open Client messages and choose Kurinji Books. The customer portal uses the verified sample identity. Support ticket 1 is in progress.
- In Bulk Upload validate `demo/Nila-Sales.csv` and `demo/invalid.csv`. Expect four valid rows and four invalid rows respectively. Skip import to retain the opening totals. Try `demo/Metro-Papers.png` in Bill Scanner. These replay files use the original video date.
- The admin failure log contains an intentional invalid CSV example. Bank reconciliation has one unmatched deposit. ITC has two bills missing supplier GSTIN. Load the saved comparison to view these examples. These are sample review cases.
- Dates in the database use the current and previous months at first start, India time. Month and financial-year filters can change report totals. Select the original period when returning later.
- No live tax filing, bank transfer, OTP delivery or real invoice registration is performed.

## Stop and resume

```powershell
docker compose -f compose.demo.yml down
docker compose -f compose.demo.yml up -d
```

The separate named volumes retain demo edits. The initializer skips a completed database. If startup stops halfway, inspect the logs first.

```powershell
docker compose -f compose.demo.yml logs --tail=80 api
```

To try a fresh copy without removing the earlier volumes, stop the demo and run the following with a new project name. Keep the same project name for subsequent commands on that copy.

```powershell
docker compose -p nila-second -f compose.demo.yml up --build -d
```
