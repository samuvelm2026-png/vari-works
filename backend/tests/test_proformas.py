"""Run against an isolated migrated PostgreSQL database only."""
from datetime import date
from decimal import Decimal
import os
import uuid
import pytest
from fastapi.testclient import TestClient


@pytest.mark.skipif(os.getenv("VW_EMPTY_TEST_DB") != "yes", reason="Requires isolated test DB")
def test_proforma():
    from app.main import app

    with TestClient(app) as client:
        def request(path, payload=None, status=None):
            result = client.request("GET" if payload is None else "POST",
                                    "/api/v1/" + path, json=payload)
            if status:
                assert result.status_code == status, result.text
            else:
                assert result.is_success, result.text
            return result.json()

        auth = dict(email="proforma@example.org", password=str(uuid.uuid4()))
        request("auth/register", auth)
        client.headers["Authorization"] = "Bearer " + request("auth/login", auth)["access_token"]
        company = request("companies", dict(legal_name="PI Test", gstin="33ABCDE9876F1Z5", pan="ABCDE9876F"))
        client.headers["X-Company-Id"] = company["id"]
        contact = request("business/records/customers", dict(name="Buyer", state="33"))["id"]
        day = date.today().isoformat()
        doc = dict(details=dict(contact=contact), invoice=dict(
            party_name="Buyer", party_state_code="33", direction="sales", invoice_date=day,
            line_items=[dict(description="Laptop", hsn_sac="8471", quantity=2, rate=40000, gst_rate=18)]))

        def save(kind, status=None, **fields):
            return request("business/documents", dict(doc, kind=kind, **fields), status)

        quote = save("quotes")["id"]
        save("proformas", 409, source=quote)
        for action in ["Sent", "Accepted"]:
            request(f"business/records/{quote}/{action}", {})
        pi = save("proformas", source=quote, advance_percent=25)["id"]
        save("proformas", 409, source=quote)
        save("issue", 409, source=quote)
        save("issue", 409, source=pi)
        draft = request("business")["records"][0]["data"]
        assert Decimal(draft["total"]) == 94400 and Decimal(draft["requested"]) == 23600
        save("proformas", id=pi, advance_percent=25)
        assert request("business")["records"][0]["data"]["number"] == draft["number"]
        request(f"business/records/{pi}/Sent", {})
        url = f"business/proformas/{pi}/advance"
        data = dict(amount=23600, method="UPI", reference="TX-001", posted=day)
        request(url, data)
        request(url, data, 409)
        request(url, dict(data, reference="TX-002", amount=90000), 422)
        assert not request("business")["invoices"]
        before = request("books")
        assert before["profit"] == 0 and before["liabilities"] == 23600
        save("issue", source=pi)
        save("issue", 409, source=pi)
        request(url, data, 409)
        workspace = request("business")
        assert len(workspace["ledger"]) == len(workspace["invoices"]) == 1
        assert workspace["invoices"][0]["payment_status"] == "partial"
        balances = request("books")["balances"]
        assert balances["Bank"] == 23600 and balances["Receivables"] == 70800
        assert balances["Customer advances"] == 0
        standalone = save("proformas")["id"]
        request(f"business/records/{standalone}/Sent", {})
        save("issue", source=standalone)
        assert len(request("business")["ledger"]) == 1
