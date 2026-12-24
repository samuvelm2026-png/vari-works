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
 def check(title,mini=False):
  page.wait_for_function('t=>document.querySelector(".vw-page-name")?.textContent===t',arg=title)
  page.wait_for_timeout(370)
  assert page.locator('.vw-dock').get_attribute('data-mini')==str(mini).lower()
  assert not page.locator('main h1:visible').count()
  gear=page.get_by_role('link',name='Settings',exact=True)
  box=gear.bounding_box()
  assert box and box['y']+box['height']>=page.viewport_size['height']-2
  print(title,mini,box)
 def jump(label):
  q=page.get_by_role('combobox',name='Search pages')
  q.fill(label)
  q.press('Enter')
 check('Dashboard')
 nav=page.locator('#workspace-navigation')
 nav.get_by_role('button',name='Sales',exact=True).click()
 for title in ['Customers','Items & services']:
  nav.get_by_role('link',name=title,exact=True).click()
  check(title)
 jump('Business reports')
 check('Business reports')
 page.get_by_role('link',name='New invoice').first.wait_for()
 page.get_by_label('Collapse sidebar').click()
 check('Business reports',True)
 jump('Sales')
 page.locator('.rail-links:popover-open a[href="/customers"]').click()
 check('Customers',True)
 page.get_by_role('link',name='Settings',exact=True).click()
 check('Settings',True)
 page.get_by_label('Expand sidebar').click()
 check('Settings')
 nav.get_by_role('link',name='Dashboard').click()
 check('Dashboard')
 page.set_viewport_size(dict(width=390,height=844))
 page.get_by_label('Open navigation').click()
 nav.get_by_role('link',name='Settings',exact=True).click()
 page.locator('.settingsPage').wait_for()
 assert page.locator('.vw-page-name').inner_text()=='Settings'
 assert nav.get_attribute('aria-hidden')=='false'
 page.get_by_label('Close navigation').click()
 assert nav.get_attribute('aria-hidden')=='true'
 assert not err
 print('PASS navigation')
