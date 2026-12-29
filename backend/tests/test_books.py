import os, uuid
from datetime import date
import pytest
from fastapi.testclient import TestClient

if os.getenv("VW_EMPTY_TEST_DB") == "yes":
    from app.main import app


@pytest.mark.skipif(
    os.getenv("VW_EMPTY_TEST_DB") != "yes",
    reason="Requires an isolated migrated test database",
)
def test_books():
    with TestClient(app) as c:
        from app.core.database import engine

        engine.sync_engine.dispose(close=False)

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

        auth = dict(email="books@example.com", password=str(uuid.uuid4()))
        call("/auth/register", auth)
        c.headers["Authorization"] = (
            "Bearer " + call("/auth/login", auth)["access_token"]
        )
        company = call(
            "/companies",
            dict(legal_name="Test", gstin="33ABCDE1234F2Z5", pan="ABCDE1234F"),
        )
        c.headers["X-Company-Id"] = company["id"]
        day = date.today().isoformat()
        item = call(
            "/business/records/items",
            dict(
                name="Pen",
                type="Goods",
                sku="P1",
                rate=100,
                unit="NOS",
                hsn_sac="9608",
                gst_rate=18,
            ),
        )["id"]
        lot = dict(
            item=item, warehouse="Main", batch="A", qty=10, cost=40, minimum=2, day=day
        )
        key = call("/books/lots", lot)["id"]
        assert call("/books/barcode/" + key)["image"].startswith("data:image")
        call("/books/lots", lot, True)
        other = call("/books/lots", dict(lot, warehouse="East", qty=0))["id"]

        snapshot = call("/books/inventory")
        assert snapshot["stock_value"] == "400.00"
        assert snapshot["reorder_count"] == 1
        assert [l["status"] for l in snapshot["lots"]] == ["In stock", "Reorder"]
        assert snapshot["moves"][0]["lot"] == key
        assert "bank" not in snapshot

        def post(q, side="sales", fail=False):
            line = dict(
                description="Pen",
                item_id=item,
                stock_id=key,
                quantity=q,
                rate=100,
                unit="NOS",
                hsn_sac="9608",
                gst_rate=18,
            )
            return call(
                "/business/documents",
                dict(
                    kind="issue",
                    details=dict(items=[item]),
                    invoice=dict(
                        direction=side,
                        party_name="Buyer",
                        party_state_code="33",
                        invoice_date=day,
                        line_items=[line],
                    ),
                ),
                fail,
            ).get("id")

        post(11, fail=True)
        old = post(1)
        call("/invoices/" + old + "/cancel", {})
        assert call("/books")["lots"][0]["qty"] == 10
        post(2, "purchase")
        inv = post(2)
        b = call("/books")
        assert (
            b["balances"]["Inventory"] == 500
            and b["profit"] == 100
            and b["balances"]["Receivables"] == 236
        )
        call(
            "/business/settle/" + inv,
            dict(
                id=str(uuid.uuid4()),
                posted=day,
                amount=236,
                kind="Payment",
                method="UPI",
                reference="REF-1",
            ),
        )
        mv = dict(
            day=day,
            lot=key,
            qty=2,
            reason="Transfer",
            target=other,
            reference="Dispatch",
        )
        call("/books/move", mv)
        call("/books/move", dict(mv, reason="Damage", qty=1))
        b = call("/books")
        assert (
            b["balances"]["Inventory"] == 450
            and b["profit"] == 50
            and b["assets"] == b["liabilities"] + b["equity"]
        )
        assert b["lots"][1]["qty"] == 2 and not sum(b["balances"].values())
        for count in [2, 0]:
            result = c.post(
                "/api/v1/books/statement",
                files={
                    "file": (
                        "bank.csv",
                        f"Date,Reference,Amount\n{day},ref-1,236\n{day},fee,-10\n",
                    )
                },
            )
            assert result.json()["imported"] == count
        assert call("/books/match", dict(mode="auto"))["changed"] == 1
        b = call("/books")
        key2 = next(iter(b["links"]))
        call("/books/match", dict(mode="undo", bank=key2))
        call("/books/match", dict(mode="manual", bank=key2, entry=b["links"][key2]))
        call("/books/accounts", dict(name="Fees", group="Expense"))

        def journal(mode, dr, cr, n, fail=False, when=day):
            return call(
                "/books/journal",
                dict(
                    day=when,
                    token=str(uuid.uuid4()),
                    mode=mode,
                    dr=dr,
                    cr=cr,
                    amount=n,
                    reference="fee",
                ),
                fail,
            )

        journal("Journal", "Fees", "Bank", 10)
        assert call("/books/match", dict(mode="auto"))["changed"] == 1
        journal("Asset", "Fixed assets", "Bank", 100)
        journal("Depreciation", "Depreciation", "Accumulated depreciation", 110, True)
        journal("Depreciation", "Depreciation", "Accumulated depreciation", 10)
        journal("Contra", "Cash", "Bank", 20)
        assert call("/books")["register"][0]["remaining"] == 90
        assert call("/books")["profit"] == 30
        call("/books/close", dict(day="2024-03-31", reference="CLOSE"))
        journal("Opening", "Cash", "Capital", 100, True, "2024-01-01")
        call("/books/move", dict(mv, reason="Stock in", qty=2, cost=50))
        call("/books/move", dict(mv, reason="Stock out", qty=2))
        call("/books/move", dict(mv, reason="Sales return", qty=1, cost=50))
        call("/books/move", dict(mv, reason="Purchase return", qty=1))
        assert call("/books/overview")["stock"] == 450
        assert call("/books?end=2024-03-31")["assets"] == 0
        exp = dict(
            name="Stationery",
            category="Office",
            amount=5,
            tax=1,
            day=day,
            method="Cash",
        )
        call("/business/records/expenses", exp)
        assert call("/books")["profit"] == 24
        for n in range(2):
            journal("Journal", "Fees", "Bank", 2)
        r = c.post(
            "/api/v1/books/statement",
            files={"file": ("bank.csv", f"Date,Reference,Amount\n{day},fee,-2\n")},
        )
        assert r.json()["imported"] == 1
        assert call("/books/match", dict(mode="auto"))["changed"] == 0
        b = call("/books")
        assert b["assets"] == b["liabilities"] + b["equity"]
        assert b["balances"]["Inventory"] == sum(l["value"] for l in b["lots"])
        before = b["balances"]
        temp = post(1)
        second = post(1)
        call("/invoices/" + temp + "/cancel", {}, True)
        call("/invoices/" + second + "/cancel", {})
        call("/invoices/" + temp + "/cancel", {})
        assert call("/books")["balances"] == before
        foreign = call(
            "/companies",
            dict(legal_name="Other", gstin="33ABCDE1234F3Z5", pan="ABCDE1234F"),
        )
        c.headers["X-Company-Id"] = foreign["id"]
        assert not call("/books")["lots"]
        call("/books/move", mv, True)
        call("/books/lots", lot, True)
        c.portal.call(engine.dispose)


def test_excel():
    from openpyxl import Workbook
    import io
    from app.api.v1.books import parse_statement

    w = Workbook()
    w.active.append(["Date", "Reference", "Debit", "Credit"])
    w.active.append([date.today(), "bank fee", 12, None])
    f = io.BytesIO()
    w.save(f)
    assert parse_statement(f.getvalue(), True)[0][2] == -12
