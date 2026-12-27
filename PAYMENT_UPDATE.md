# VariWorks payments • 28 December 2026

This release includes the E-Invoice / E-Way Bill changes. Read E_INVOICE_UPDATE.md before issuing new invoice numbers. Back up the database and uploads. Merge the project into the same Compose folder, preserving .git, .env files, uploaded documents and volumes. Do not run down -v. No new migration or dependency is required for this payment update.

    docker compose up -d --build api web
    docker compose ps

Use the owner account to set the correct business UPI ID and the bank-assigned merchant category code if applicable in Invoice design. Verify the receiving name and test the installed apps on an approved device. Use HTTPS on a real device. A phone cannot open your computer's localhost address.

## Rehearsal
1. Issue an INR sale for 236 in an isolated test company. Open the dashboard action, invoice list, contact statement, Payments & credits or Business reports. Click Collect. Never approve a real payment in a dry run.
2. Enter 36. Check the UPI QR with a second device without authorising. On Android Chrome, test the Google Pay and PhonePe buttons, including a missing-app case. On iOS test Google Pay and the generic UPI action. Browser and bank restrictions can prevent launch. Use another device to scan or copy the UPI ID.
3. Cancelling or returning must not create a receipt. In a test company record a simulated confirmed UPI receipt of 36 with a unique reference. Refresh. The next request should be for 200. A repeated UPI payment reference on that bill is blocked. After settlement the payment control disappears. The PDF QR is a snapshot and previously shared links are not automatically revoked.
4. Check the verified customer portal and shared invoice URL using the linked customer's account. For a purchase, independently verify and enter the supplier's UPI ID and tick confirmation. The supplier ID is not stored. Never pay the collecting company's ID for a purchase.
5. On an eligible export sale, an owner may attach a PayPal hosted link for the exact outstanding balance. Supported format is https://www.paypal.com/ncp/payment/ followed by the link ID. Currency, merchant ownership and amount must be checked on PayPal. No exchange-rate calculation or payment confirmation API is included. Verify the INR equivalent with your accountant before posting. After settlement changes, replace the link for the new amount and disable old links separately in PayPal.
6. Credits, refunds, expense entries and recorded transaction history do not trigger a transfer. GST payments open the official portal. Draft estimates are not transmitted.

## Verification
Run node verification/payment-links.mjs, node verification/portal.mjs, node verification/analysis.mjs and node verification/trend.mjs. To reproduce the static component checks inside frontend after npm ci, run

    npx esbuild check-render.jsx --bundle --platform=node --outfile=payment-test.cjs --loader:.css=empty --loader:.png=dataurl --jsx=automatic --define:import.meta.env={}
    node payment-test.cjs

The frontend production build, URL checks, static rendering checks, Python compilation and QR matching unit test passed. Real device redirects, live money movement, database integration, printed QR scanning, government submission and PayPal checkout remain unverified. No live transactions were attempted.
