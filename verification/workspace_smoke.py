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
 for w,h in [(1366,768),(1280,620),(390,844)]:
  page.set_viewport_size(dict(width=w,height=h));page.wait_for_timeout(300)
  print(w,page.locator('main').evaluate('x=>[x.clientHeight,x.scrollHeight,x.clientWidth,x.scrollWidth]'))
  assert page.locator('main').evaluate('x=>x.scrollWidth===x.clientWidth && (innerWidth<1000 || x.scrollHeight===x.clientHeight)')
 page.set_viewport_size(dict(width=1366,height=768))
 click('Expenses vs purchases');click('Invoice comparison');page.get_by_label('Comparison period').click();click('Quarter');page.get_by_label('Export comparison').click();click('CSV')
 q=page.get_by_role('combobox',name='Search pages')
 q.fill("a")
 assert page.locator('#jump-0').inner_text().startswith("Accounting")
 q.press('Enter')
 page.locator('button[aria-expanded=true]',has_text='Accounting').first.wait_for()
 for ch in ['a','p','c','purchase orders']:
  q.fill(ch);print(page.locator('#pages').inner_text()[:65])
 q.press('Enter');page.wait_for_url('**/orders')
 for path in ['settings','settings?tab=1','settings?tab=2','settings?tab=3','customers','collections','analytics','messages','portal','drafts','branding']:
  go(path)
  if path=='customers':
   with page.expect_download() as d:click('Export all CSV')
   assert auth['email'] in d.value.path().read_text()
   with page.expect_download() as d:click('Export filtered CSV')
   assert 'Green Tea' in d.value.path().read_text()
  if path in ('collections','analytics'):
   assert page.locator('.vw-metrics a').evaluate_all('a=>a.length===8 && new Set(a.map(x=>x.offsetTop)).size===1')
  if path=='drafts':
   assert 'tab=drafts' in page.url
   page.get_by_text('New draft',exact=True).wait_for()
  if path=='settings':page.locator('[name=full_name]').fill('Sample Owner');click('Save changes');page.get_by_text('Profile saved').wait_for()
  if path=='messages':page.locator('textarea').first.fill('Test message');click('Reply');page.get_by_text('Test message',exact=False).wait_for()
  if path=="branding":click("Edit design");page.locator('select').first.wait_for()
 go('invoices/'+inv+'?record=1')
 print(page.locator('main').inner_text()[:360])
 page.locator('.vw-settlement summary').first.click()
 assert 'am=200.00' in page.locator('a[href^="upi:"]').first.get_attribute('href')
 for size in ['58mm','80mm','A5','Letter','Legal','A4']:
  page.get_by_label('Paper size').select_option(size)
  with page.expect_download(timeout=10000) as download:click('Download PDF')
  pdf=fitz.open(stream=download.value.path().read_bytes(),filetype='pdf')
  assert abs(pdf[0].rect.width-{'58mm':164.41,'80mm':226.77,'A5':419.53,'A4':595.28,'Letter':612,'Legal':612}[size])<0.1
  print(size,len(pdf),pdf[0].rect)
 page.on('dialog',lambda d:d.accept())
 page.locator('[name=amount]').fill('50')
 click('Record payment')
 page.get_by_text('Entry recorded').wait_for()
 page.wait_for_timeout(400)
 assert '150.00' in page.locator('.vw-settlement').inner_text()
 import psycopg2
 with psycopg2.connect(os.environ["DATABASE_URL_SYNC"].replace("postgresql+psycopg2","postgresql")) as conn:
  with conn.cursor() as cur:cur.execute("UPDATE users SET is_email_verified=true WHERE email=%s",(auth["email"],))
 go("portal")
 assert "Test message" in page.locator("main").inner_text()
 page.get_by_text("View invoice",exact=True).first.click()
 page.locator(".invoice-sheet").wait_for()
 assert page.locator(".invoice-sheet").get_attribute("data-paper")=="80mm"
 assert page.locator("a[href^='upi:']").count()==1
 assert not err
 print('done',err)
