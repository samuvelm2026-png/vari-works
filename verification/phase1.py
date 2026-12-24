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

day=datetime.date.today().isoformat()
customer=post("/business/records/customers",name="Green Tea",tags="Priority",state="33")["id"]
vendor=post("/business/records/vendors",name="Blue Traders",tags="Local",state="33")["id"]
project=post("/business/records/projects",name="Kitchen",contact=customer,budget=500,deadline=day)["id"]
post("/business/records/branding",name="Tax invoice",layout="Compact",accent="Teal",note_label="Delivery",note_value="Gate 3")
def issue(side="sales",kind="issue"):
    sale=side=="sales"
    return post("/business/documents",kind=kind,invoice=dict(direction=side,party_name="Green Tea" if sale else "Blue Traders",party_state_code="33",invoice_date=day,line_items=[dict(description="Tea",quantity=2,hsn_sac="0902",unit="NOS",rate=100 if sale else 50,gst_rate=18)]),details=dict(due=day,contact=customer if sale else vendor))["id"]
inv=issue()
issue("purchase")
quote=issue(kind="quotes")
post("/business/records/"+quote+"/Sent")
post("/business/settle/"+inv,id=str(uuid.uuid4()),kind="Payment",method="Cash",posted=day,amount=36,reference="TX-36")
from openpyxl import load_workbook
from io import BytesIO
from pathlib import Path
import zipfile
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

        def export(kind):
            with page.expect_download(timeout=15000) as dl: click(kind)
            f=Path(dl.value.path())
            if kind=="Excel":
                rows=list(load_workbook(f.open("rb")).active.values)
                assert len(rows)>1
                return rows
            if kind=="PDF":assert f.read_bytes()[:4]==b"%PDF"
            if kind=="CSV":assert "Green Tea" in f.read_text()
        visit("")
        wait("Invoice comparison")
        page.get_by_label("Comparison period").click()
        click("Quarter")
        page.get_by_label("Comparison period").click()
        click("Year")
        page.get_by_label("Comparison period").click()
        click("Month")
        page.locator('a[href*="side=sales"]').first.click()
        wait("Green Tea")
        assert "Blue Traders" not in page.locator("main").inner_text()
        export("PDF")
        assert export("Excel")[1][4:6]==(236,200)
        export("CSV")
        print("PASS drilldown & exports")
        for tab,value in [("Customers","Priority"),("Vendors","Blue Traders"),("Quotes","Sent"),("Payments","TX-36"),("GST checks","Supplier reference missing")]:
            page.locator("main nav").get_by_text(tab,exact=True).first.click()
            page.locator("td").filter(has_text=value).first.wait_for()
            if tab=="Vendors":
                wait("Compare vendor rates by item")
                page.get_by_text("Compare vendor rates by item").click()
                page.get_by_label("Compare product").select_option(index=1)
                wait("50")
            print("PASS",tab)
        page.get_by_role("searchbox").last.fill("NoSuchCustomer")
        wait("No matching records.")
        click("Clear filters")
        wait("Supplier reference missing")
        visit("invoices/"+inv)
        page.get_by_text("Gate 3",exact=False).last.wait_for()
        visit("items")
        click("View")
        wait("Download QR")
        assert page.get_by_alt_text("Product QR").evaluate("(img)=>img.complete && img.naturalWidth>0")
        click("Edit")
        page.get_by_label("Category",exact=False).first.fill("Stationery")
        click("Save item")
        page.locator("td").filter(has_text="Stationery").first.wait_for()
        visit("customers")
        click("Edit")
        page.get_by_label("Tags",exact=False).first.fill("Distributor")
        click("Save customer")
        page.locator("td").filter(has_text="Distributor").first.wait_for()
        visit("branding")
        click("Edit design")
        page.get_by_label("Invoice accent",exact=False).first.select_option("Slate")
        page.get_by_label("Custom value",exact=False).first.fill("Gate 5")
        click("Save design")
        page.get_by_text("Save design",exact=True).wait_for(state="hidden")
        visit("invoices/"+inv)
        page.get_by_text("Gate 5",exact=False).last.wait_for()
        with page.expect_download(timeout=25000) as bill:
            click("Download PDF")
        assert Path(bill.value.path()).read_bytes()[:4]==b"%PDF"
        print("PASS invoice PDF")
        visit("projects")
        click("New task")
        field("project").select_option(project)
        field("name").fill("Review invoices")
        field("staff").fill("Sam")
        field("due").fill(day)
        click("Save task")
        wait("Edit task")
        click("Edit task")
        field("progress").select_option("In progress")
        click("Save task")
        wait("In progress")
        click("Notifications")
        page.get_by_text("Review invoices · Sam",exact=False).first.wait_for()
        click("Mark all read")
        page.get_by_text("0 unread",exact=False).first.wait_for()
        visit("itc")
        page.locator('input[type=file]').first.set_input_files(dict(name="itc.csv",mimeType="text/csv",buffer=f"supplier_gstin,invoice_number,invoice_date,cgst,sgst,igst\n33ABCDE1234F1Z5,S-01,{day},9,9,0\n".encode()))
        click("Import and compare")
        wait("missing_in_books")
        wait("missing_reference")
        assert len(export("Excel"))==3
        visit("audit")
        field("term").fill("itc.statement_imported")
        click("Apply filters")
        page.wait_for_timeout(500)
        wait("itc.statement_imported")
        assert len(export("Excel"))==2
        print("PASS Phase 1",errors)
        assert not errors
    except:
        print(page.locator("body").inner_text()[-700:])
        raise
