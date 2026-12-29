# Proforma invoices

Run the full-stack build with your existing backend/.env and database. Rebuild the frontend and API with docker compose up --build -d. The API runs the existing migrations. This feature reuses the company business records and settlement tables.

1. Select a company. Under Sales, open Proforma Invoices and choose New proforma. Alternatively, select Create proforma on an accepted quote. Linked quotes retain their customer, lines and tax treatment.
2. Choose a saved customer, add lines, validity date, terms and an optional advance percentage. Save the draft. A separate PI number is assigned per company and Indian financial year.
3. Review or edit the draft. Download PDF saves a copy locally. Send to customer emails a text summary using the configured SMTP service. To share a PDF, attach the download manually. Use Mark sent for documents shared outside VariWorks. This locks the draft.
4. Record advance is for money already received. Enter the actual receipt date, amount, method and a unique transaction or receipt reference. This does not charge the customer. Check the entry before saving. There is no pre-conversion refund or void action in this version.
5. Choose Convert to tax invoice, review the invoice date and payment due date, then Save invoice. The proforma validity date is informational. Confirm the terms with the customer before converting an expired estimate. A linked quotation must be invoiced through its proforma.
6. The preliminary document does not issue a tax invoice or change inventory. An advance is booked to Cash or Bank against Customer advances. On conversion the advance is applied to Receivables once. Future payments use the standard invoice workflow. This does not automate tax filings or separate advance receipt vouchers.

Example: 2 x INR 40,000 plus 18% estimated GST = INR 94,400. A 25% advance is INR 23,600. Remaining balance on conversion is INR 70,800.

For development, use a fresh isolated PostgreSQL test database with migrations applied, and run VW_EMPTY_TEST_DB=yes python -m pytest tests/test_proformas.py from backend. Do not use customer data for integration tests.
