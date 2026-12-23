import os

if os.getenv("VW_EMPTY_TEST_DB") != "yes":
    raise SystemExit("Only run with an empty disposable local test database")
from playwright.sync_api import sync_playwright
import requests, uuid, datetime

url = "http://localhost:8000/api/v1"
s = requests.Session()


def post(endpoint, **d):
    r = s.post(url + endpoint, json=d)
    assert r.ok, r.text[:250]
    return r.json()


auth = dict(email="vw@example.com", password=str(uuid.uuid4()))
post("/auth/register", **auth)
token = post("/auth/login", **auth)["access_token"]
s.headers["Authorization"] = "Bearer " + token
cid = post(
    "/companies", legal_name="Sunny Trading", gstin="33ABCDE1234F1Z5", pan="ABCDE1234F"
)["id"]
s.headers["X-Company-Id"] = cid
item = post(
    "/business/records/items",
    name="Pen",
    type="Goods",
    sku="Pen-1",
    rate=100,
    unit="NOS",
    hsn_sac="9608",
    gst_rate=18,
)["id"]
with sync_playwright() as p:
    b = p.chromium.launch(
        executable_path=os.getenv("CHROMIUM_PATH"),
        args=["--no-sandbox", "--disable-dev-shm-usage", "--disable-gpu"],
    )
    page = b.new_page(viewport=dict(width=1366, height=840))
    page.add_init_script(
        f"localStorage.setItem('vari_access_token','{token}');localStorage.setItem('vari_active_company_id','{cid}')"
    )
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda e: print(e.text[:150]) if e.type == "error" else None)
    page.set_default_timeout(5500)

    def field(name):
        return page.locator('[name="' + name + '"]').first

    def click(name):
        page.get_by_role("button", name=name, exact=True).first.click()

    def wait(name):
        page.get_by_text(name, exact=True).last.wait_for()

    def visit(path):
        page.goto("http://localhost:5173/" + path)
        page.wait_for_timeout(850)
        print(path, page.locator("body").inner_text()[-150:])

    try:
        visit("inventory")
        field("item").select_option(item)
        field("batch").fill("AA")
        field("qty").fill("10")
        field("cost").fill("20")
        click("Add batch")
        wait("Barcode")
        click("Barcode")
        wait("Download SVG")
        visit("invoices/new")
        page.get_by_label("Insert saved item").select_option(item)
        page.get_by_text("Stock location", exact=False).first.wait_for()
        visit("accounts")
        wait("Fixed asset register")
        field("dr").select_option("Bank")
        field("cr").select_option("Capital")
        field("amount").fill("250")
        field("reference").fill("TX1")
        click("Post journal")
        wait("Saved successfully")
        visit("bank-reconciliation")
        field("file").set_input_files(
            dict(
                name="bank.csv",
                mimeType="text/csv",
                buffer=f"Date,Reference,Amount\n{datetime.date.today()},TX1,250\n".encode(),
            )
        )
        click("Import")
        wait("1 imported · 0 duplicates skipped")
        click("Match by date, amount and reference")
        wait("Undo")
        visit("financials")
        for label in [
            "Profit & loss",
            "Balance sheet",
            "General ledger",
            "Cash flow",
            "Cash book",
            "Bank book",
            "Payables",
            "Receivables",
            "Trial balance",
        ]:
            page.locator("fieldset select").first.select_option(label=label)
            page.get_by_role("heading", name=label, exact=True).wait_for()
        visit("")
        wait("Stock value")
        for link in [
            "customers",
            "items",
            "quotes",
            "invoices",
            "drafts",
            "collections",
            "recurring",
            "challans",
            "vendors",
            "orders",
            "expenses",
            "projects",
            "time",
            "analytics",
            "messages",
            "branding",
            "companies",
            "gst-returns",
            "itc",
            "payments",
            "einvoice",
            "ocr",
            "bulk-upload",
            "compliance",
            "reports",
            "audit",
        ]:
            page.goto("http://localhost:5173/" + link)
            page.wait_for_timeout(350)
            assert page.locator("body").inner_text().strip(), link
        assert not errors, errors
        print("PASS UI")
    except:
        print(page.locator("body").inner_text()[-700:])
        raise
