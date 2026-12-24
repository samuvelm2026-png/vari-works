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


auth = dict(email="" + uuid.uuid4().hex + "@example.com", password=str(uuid.uuid4()))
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
customer=post("/business/records/customers",name="Green Tea",portal=True,email=auth["email"],tags="Priority",state="33")["id"]
vendor=post("/business/records/vendors",name="Blue Traders",tags="Local",state="33")["id"]
project=post("/business/records/projects",name="Kitchen",contact=customer,budget=500,deadline=day)["id"]
post("/business/records/branding",name="Tax invoice",layout="Compact",upi="sample@bank",paper="80mm",accent="Teal",note_label="Delivery",note_value="Gate 3")
def issue(side="sales",kind="issue"):
    sale=side=="sales"
    return post("/business/documents",kind=kind,invoice=dict(direction=side,party_name="Green Tea" if sale else "Blue Traders",party_state_code="33",invoice_date=day,line_items=[dict(description="Tea",quantity=2,hsn_sac="0902",unit="NOS",rate=100 if sale else 50,gst_rate=18)]),details=dict(due=day,contact=customer if sale else vendor))["id"]
inv=issue()
issue("purchase")
quote=issue(kind="quotes")
post("/business/records/"+quote+"/Sent")
post("/business/settle/"+inv,id=str(uuid.uuid4()),kind="Payment",method="Cash",posted=day,amount=36,reference="TX-36")
# Requires Playwright, Chromium, PyMuPDF, requests and psycopg2 in a disposable test environment.
import fitz
assert os.environ["DATABASE_URL_SYNC"].split("@")[-1].split(":")[0] in ("localhost","127.0.0.1")
issue(kind='drafts')
for j in range(3):issue()
with sync_playwright() as p:
 browser=p.chromium.launch(executable_path=os.getenv('CHROMIUM_PATH'),args=['--no-sandbox'])
 page=browser.new_page(viewport=dict(width=1366,height=768))
 page.set_default_timeout(4800)
 page.add_init_script(f"localStorage.setItem('vari_access_token','{token}');localStorage.setItem('vari_active_company_id','{cid}')")
 err=[]
 page.on('pageerror',lambda e:(print('ERR',e),err.append(str(e))))
 def go(path):
  page.goto('http://localhost:5173/'+path)
  page.wait_for_selector('main')
  page.wait_for_timeout(380)
  print(path,page.locator('main').inner_text()[:72])
 def click(s):page.get_by_text(s,exact=True).last.click()
 go('')
 page.locator(".vwGraph").wait_for()
 graph=page.locator(".vwGraph")
 graph.press('End')
 tip=page.get_by_role('tooltip').inner_text()
 print(tip)
 assert '944' in tip and '118' in tip
 graph.press('Home')
 graph.press('Escape')
 for fmt in ['CSV','Excel','PDF']:
  if not page.locator('.vwPicker').is_visible(): page.get_by_label('Export comparison').click()
  with page.expect_download(timeout=15000) as dl: click(fmt)
  path=dl.value.path()
  print(dl.value.suggested_filename,path.stat().st_size)
  if fmt=='CSV':
   print(path.read_text())
   assert '944' in path.read_text() and '118' in path.read_text()
  if fmt=='Excel':
   import zipfile
   xml=zipfile.ZipFile(path).read('xl/worksheets/sheet1.xml')
   assert b'944' in xml and b'118' in xml
  if fmt=='PDF': assert len(fitz.open(stream=path.read_bytes(),filetype='pdf'))==1
 def custom(a,z):
  page.get_by_label('Comparison period').click()
  click('Custom')
  page.locator('.vwPicker input').first.fill(a)
  page.locator('.vwPicker input').last.fill(z)
 custom(day,'2001-01-01')
 assert page.get_by_text('Apply',exact=True).is_disabled()
 page.locator('.vwPicker input').last.fill(day)
 click('Apply')
 assert '944' in page.locator('.vwTotals').inner_text()
 assert graph.get_attribute('aria-valuemax')=='0'
 custom('2001-01-01','2001-01-31')
 click('Apply')
 page.locator('.vwZero').wait_for()
 assert not err
 print('PASS graph')
