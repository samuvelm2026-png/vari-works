# VariWorks | Portal-assisted E-Invoice and E-Way Bill

## Update locally
Back up your database, uploads and project. Merge the contents of vari-works into the existing project root. Preserve the original .env files, Compose project name, .git and data volumes. No new database migration or npm dependency is required for this update. Run from the existing folder with Docker Desktop running.

    docker compose up -d --build api web
    docker compose ps

Open http://localhost:5173/einvoice and refresh. For fresh installations follow START_HERE.md.

## Operator checklist
1. Select your test company. Use an active domestic sales invoice or create a new one. In Filing & automation choose E-Invoice / E-Way Bill. You can also open this tool from an active sales invoice.
2. Choose Create E-Invoice for regular B2B or the combined option if road transport details go with that request. For standalone goods movements where permitted choose Create E-Way Bill. This is not a legal eligibility check. Confirm applicability with your accountant.
3. Check GSTINs, HSN or SAC, rate, units, date, addresses, towns and PIN codes. Road mode needs vehicle and distance. This version covers regular domestic supplies with identical billing and shipping locations, normal road vehicles, no cess or special tax treatment. Export, SEZ, reverse charge, mixed goods/service transport, alternate addresses and other transport modes require separate handling. Input corrections in the form apply only to that download.
4. Review JSON and download. The IRP format is a v1.1 array. EWB standalone uses a v1.0.0621 billLists envelope. Validate against the current official utility before any real use. Do not upload dummy records to production. Do not re-register an existing IRN. For an existing IRN use the originating portal's e-way facility.
5. The authorised operator submits on the portal. There is no direct government API submission in this update. Confirm live status, number and QR authenticity on the official service. No live portal acceptance test has been performed.
6. Select a single response JSON with SignedQRCode, or manually enter the issued 12-digit EWB number. Confirm before saving. Owner/accountant access is required. QR fields are matched to the invoice, but the digital signature is not verified here. The EWB number is user-reported. Keep the original response and check before saving as conflicting references cannot be overwritten from this screen.
7. Open the linked invoice and check the imported details, QR and PDF. Scan the printed QR with the official verifier before distribution. Keep the original. Local cancellation does not cancel a government record. Portal expiry, status changes and cancellations do not sync automatically.

## Numbering
New sales numbers use INV/26-27/00001 instead of INV/2026-27/00001 to stay within the 16-character limit. The financial year field and counter are unchanged. Existing numbers are preserved. Confirm the series with your accountant before issuing real invoices. Do not silently truncate or duplicate historical invoices.

## Local verification
Run node verification/portal.mjs from the root and python -m unittest tests.test_portal_match from backend. Also test in a disposable local database. Check empty company, sale with and without buyer GSTIN, duplicate EWB, invalid response, blocked cross-company access, view-only user and persistence after refresh. Browser and database integration tests have not been performed here.
