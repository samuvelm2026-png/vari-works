import os, uuid
from datetime import date
import pytest
from fastapi.testclient import TestClient
if os.getenv("VW_EMPTY_TEST_DB")=="yes":
    from app.main import app


@pytest.mark.skipif(
    os.getenv("VW_EMPTY_TEST_DB") != "yes",
    reason="Requires an isolated migrated test database",
)
def test_business():
    with TestClient(app) as c:

        def call(path, data=None, error=False):
            res = c.request(
                "GET" if data is None else "POST", "/api/v1" + path, json=data
            )
            assert 400 <= res.status_code < 500 if error else res.is_success, (
                path,
                res.status_code,
                res.text[:350],
            )
            return res.json()

        auth = dict(email="test@example.com", password=str(uuid.uuid4()))
        call("/auth/register", auth)
        c.headers["Authorization"] = (
            "Bearer " + call("/auth/login", auth)["access_token"]
        )
        company = call(
            "/companies",
            dict(legal_name="Test", gstin="33ABCDE1234F1Z5", pan="ABCDE1234F"),
        )
        c.headers["X-Company-Id"] = company["id"]
        assert call("/business")["role"] == "owner"
        saved = c.patch("/api/v1/auth/profile", json=dict(full_name="Sam", phone_number="+919000000000", location=" Coimbatore "))
        assert saved.json()["location"] == "Coimbatore"
        assert call("/auth/me")["phone_number"] == "+919000000000"
        for _ in range(2):
            call("/workspace/notifications/read", {"keys": ["demo-one", "demo-one"]})
        assert call("/workspace/inbox")["read_keys"] == ["demo-one"]
        call("/workspace/notifications/read", {"keys": [""]}, error=True)
        customer = call(
            "/business/records/customers",
            dict(name="Buyer", state="33", portal=True, email=auth["email"]),
        )["id"]
        day = date.today().isoformat()
        p = dict(
            direction="sales",
            invoice_date=day,
            party_name="Buyer",
            party_state_code="33",
            line_items=[
                dict(
                    description="Design",
                    hsn_sac="998314",
                    quantity=1,
                    unit="NOS",
                    rate=100,
                    gst_rate=18,
                    discount_percent=0,
                )
            ],
        )
        body = dict(invoice=p, details=dict(contact=customer), kind="quotes")
        i = call("/business/documents", body)["id"]
        for s in ("Sent", "Accepted"):
            call("/business/records/" + i + "/" + s, {})
        body.update(kind="issue", source=i)
        inv = call("/business/documents", body)["id"]
        call("/business/documents", body, True)

        def pay(n, k="Payment", fail=False):
            call(
                "/business/settle/" + inv,
                dict(
                    kind=k,
                    method="Cash",
                    amount=n,
                    posted=day,
                    reference="test",
                    id=str(uuid.uuid4()),
                ),
                fail,
            )

        pay(50)
        pay(70, fail=True)
        pay(68)
        pay(10, "Refund")
        pay(10, "Credit")
        assert len(call("/business")["ledger"]) == 4
        schedule = call(
            "/business/records/recurring",
            dict(name="Renew", invoice=inv, start=day, end=day, frequency="Once"),
        )["id"]
        call("/business/run/" + schedule, {})
        assert len(call("/business")["invoices"]) == 2
        assert c.get("/api/v1/business/portal").status_code == 403
        assert c.patch("/api/v1/auth/profile",json={"full_name":" ","phone_number":"1"}).status_code==422
        assert c.patch("/api/v1/auth/profile",json={"full_name":"Test User","phone_number":"1234567890"}).is_success
        assert call("/auth/me")["phone_number"]=="1234567890"
        design=dict(name="Invoice",layout="Compact",paper="80mm",upi="sample@bank")
        call("/business/records/branding",dict(design,paper="Unknown"),error=True)
        call("/business/records/branding",dict(design,upi="bad&am=45"),error=True)
        design_id=call("/business/records/branding",design)["id"]
        import psycopg2

        with psycopg2.connect(
            os.environ["DATABASE_URL_SYNC"].replace("postgresql+psycopg2", "postgresql")
        ) as conn:
            with conn.cursor() as cur:
                cur.execute(
                    "UPDATE users SET is_email_verified=true WHERE email=%s",
                    (auth["email"],),
                )
        account = call("/business/portal")[0]
        assert account["brand"]["paper"]=="80mm" and account["brand"]["upi"]=="sample@bank"
        assert len(account["invoices"]) == 2 and len(account["ledger"]) == 4
        call(f"/business/portal/{customer}/{inv}/Viewed", {})
        call(
            f"/business/portal/{customer}/{customer}/Message", dict(message="Thank you")
        )
        call("/business/reply", dict(contact=customer, name="Welcome"))
        assert (
            len(
                [
                    r
                    for r in call("/business/portal")[0]["docs"]
                    if r["kind"] == "messages"
                ]
            )
            == 2
        )
        assert c.delete("/api/v1/business/records/" + customer).status_code == 409
        c.headers["X-Company-Id"] = str(uuid.uuid4())
        call("/business", error=True)
        c.headers["X-Company-Id"] = company["id"]
        assert float(call("/business/item-sales")[0]["qty"]) == 2
        item = call(
            "/business/records/items",
            dict(
                name="Design",
                type="Services",
                unit="NOS",
                hsn_sac="998314",
                rate=100,
                gst_rate=18,
            ),
        )
        project = call(
            "/business/records/projects",
            dict(name="Web", contact=customer, budget=2000),
        )["id"]
        work = dict(
            name="Hosting", day=day, contact=customer, project=project, billable=True
        )
        entry = call(
            "/business/records/time", dict(**work, hours=2, rate=100, staff="Developer")
        )["id"]
        call(f"/business/portal/{customer}/{entry}/Approved", {})
        expense = call(
            "/business/records/expenses",
            dict(
                **work,
                amount=5,
                tax=1,
                category="Fees",
                method="Cash",
                receipt="data:image/png;base64,AAAA",
            ),
        )["id"]
        assert call("/business/receipts/" + expense)["image"].endswith("AAAA")
        assert c.delete("/api/v1/business/records/" + project).status_code == 409
        call("/business/records/branding?id="+design_id, dict(name="Tax invoice", layout="Compact"))
        vendor = call("/business/records/vendors", dict(name="Buyer", state="33"))["id"]
        for kind, states in [
            ("orders", ["Ordered", "Received"]),
            ("challans", ["Dispatched", "Delivered"]),
            ("drafts", []),
        ]:
            document = dict(
                invoice=dict(p, direction="purchase" if kind == "orders" else "sales"),
                details=dict(contact=vendor if kind == "orders" else customer),
                kind=kind,
            )
            rec = call("/business/documents", document)["id"]
            for state in states:
                call("/business/records/" + rec + "/" + state, {})
            call("/business/documents", dict(document, kind="issue", source=rec))
        assert len(call("/invoices?direction=purchase")) == 1
        assert len(call("/invoices?direction=sales")) == 4
        from unittest.mock import patch
        from app.services import account_mail

        with patch.object(account_mail, "enabled", return_value=True), patch.object(
            account_mail, "send_message", return_value=True
        ) as smtp:
            quote = call(
                "/business/documents",
                dict(invoice=p, kind="quotes", details=dict(contact=customer)),
            )["id"]
            call("/business/quote-email/" + quote, {})
            call(f"/business/portal/{customer}/{quote}/Accepted", {})
            ii = call(
                "/business/documents",
                dict(
                    invoice=p,
                    kind="issue",
                    source=quote,
                    details=dict(contact=customer, due=day, auto_remind=True),
                ),
            )["id"]
            call("/business/send/" + ii, {})
            call("/business/send/" + ii + "?reminder=true", {})
            assert smtp.call_count == 3
        c.headers.pop("Authorization")
        call("/business", error=True)
