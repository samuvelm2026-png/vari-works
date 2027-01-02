"""Run against a disposable, migrated local database and a matching frontend."""
import os,datetime,secrets
from playwright.sync_api import sync_playwright
assert os.environ.get("VW_EMPTY_TEST_DB")=="yes"
pw=sync_playwright().start()
br=pw.chromium.launch(executable_path=os.getenv("VW_CHROMIUM"),args=['--no-proxy-server','--disable-gpu'])
p=br.new_page(viewport={'width':1440,'height':900},has_touch=True)
p.set_default_timeout(6000)
errors=[]
p.on("pageerror",lambda e:errors.append(str(e)))
p.on('response',lambda r:print('HTTP',r.status,r.url) if r.status>=400 else None)
api="http://127.0.0.1:8000/api/v1"
base="http://127.0.0.1:5180"
headers={}
def call(path,body=None):
 r=p.request.fetch(api+path,method='GET' if body is None else 'POST',data=body,headers=headers)
 assert r.ok,(path,r.status,r.text()[:200])
 return r.json()
auth=dict(email="demo"+secrets.token_hex(4)+"@example.com",password=secrets.token_urlsafe(16))
call('/auth/register',dict(**auth,full_name='Sam Kumar',phone_number='9000000000'))
headers['Authorization']='Bearer '+call('/auth/login',auth)['access_token']
headers['X-Company-Id']=call('/companies',dict(legal_name="Test Studio",gstin="33ABCDE1234F1Z5",pan="ABCDE1234F",city="Chennai"))['id']
cust=call('/business/records/customers',dict(name='Buyer',state='33'))['id']
day=datetime.date.today().isoformat()
for n in [1,2]:
 call('/business/records/projects',dict(name='Project '+str(n),contact=cust,budget=100,deadline=day))
vendor=call('/business/records/vendors',dict(name='Paper Supplies',state='33'))['id']
doc=dict(direction='purchase',invoice_date=day,party_name='Paper Supplies',party_state_code='33',line_items=[dict(description="Printing",hsn_sac="998314",quantity=1,unit="NOS",rate=100,gst_rate=18,discount_percent=0)])
call('/business/documents',dict(invoice=doc,details=dict(contact=vendor),kind='orders'))
def label(name):return p.get_by_text(name,exact=True).first
def click(name):label(name).click()
def go(path):p.locator('a[href="'+path+'"]:visible').first.click()
def sign():
 p.fill('#vl-email',auth['email']);p.fill('#vl-password',auth['password']);p.click('.vl-submit');p.wait_for_selector('.dash-kpis article')
try:
 p.goto(base+'/login');p.wait_for_selector('.centeredIntro')
 p.evaluate('document.fonts.ready')
 assert p.get_by_text('Create account',exact=True).count()==1 and not p.locator('a[href="/admin/login"]').count()
 for sel in ['.centeredIntro h1','.centeredIntro p']:
  assert p.locator(sel).evaluate('e=>e.offsetHeight<parseFloat(getComputedStyle(e).lineHeight)*1.1 && e.scrollWidth<=e.clientWidth')
 for width in [390,360,768,1440]:
  p.set_viewport_size(dict(width=width,height=900))
  assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),width
  assert p.locator('.signLink').is_visible()
 t=p.evaluate('performance.timeOrigin')
 go('/signin');sign()
 assert p.locator('.dash-kpis article').count()==8 and not p.locator('.dash-kpis a').count()
 print('PASS landing, sign in, eight static metrics')
 p.wait_for_selector('.alertBell sup')
 p.click('.alertBell');click('Unread only');click('Mark as read');p.wait_for_function("document.querySelector('.alertBell sup')?.innerText==='1'")
 click('Mark all as read');p.wait_for_selector('.alertBell sup',state='detached')
 p.click('[aria-label="Close panel"]')
 assert len(call('/workspace/inbox')['read_keys'])==2
 print('PASS read one, read all, database receipts')
 click('Accounts');click('Billing');click('Accounts')
 go('/vendors');label('Paper Supplies').wait_for();go('/orders');click('View')
 label('Printing').wait_for();click('Close details');p.go_back();label('Paper Supplies').wait_for()
 print('PASS purchase order view and Back')
 go('/orders');click('New purchase order');p.wait_for_url('**/invoices/new')
 p.get_by_text('Saved vendor',exact=False).first.wait_for()
 p.go_back();label('New purchase order').wait_for();go('/vendors');label('Paper Supplies').wait_for()
 print('PASS new purchase order editor and Back')
 click('New vendor')
 assert not p.locator('.list-panel').count()
 p.locator('.vw-form input').first.fill('New Supplier')
 p.locator('.vw-form select').nth(1).select_option('33')
 click('Save vendor');label('New Supplier').wait_for()
 assert any(r['data'].get('name')=='New Supplier' for r in call('/business')['records'])
 print('PASS vendor creation')
 cdp=p.context.new_cdp_session(p)
 p.locator('main').evaluate('e=>e.scrollTop=0')
 with p.expect_response(lambda r:r.url.endswith('/business') and r.request.method=='GET'):
  for i in range(18):
   cdp.send('Input.dispatchTouchEvent',{'type':'touchStart' if not i else 'touchMove','touchPoints':[{'x':786,'y':445+i*11}]})
   p.wait_for_timeout(22)
  label('Release to refresh').wait_for()
  cdp.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
 label('New Supplier').wait_for()
 print('PASS touch refresh')
 p.click('.topJump');p.wait_for_selector('.jumpBox input');p.keyboard.press('Escape')
 p.wait_for_selector('.jumpBox',state='detached');p.keyboard.press('Control+k')
 p.fill('.jumpBox input','Settings');p.keyboard.press('Enter');p.wait_for_selector('[name=city]')
 assert p.input_value('[name=phone_number]').startswith('+91')
 p.fill('[name=city]','Coimbatore');p.fill('[name=phone_number]','9000000001');click('Save changes');label('Profile saved').wait_for()
 profile=call('/auth/me')
 assert profile['phone_number']=='+919000000001' and profile['location']=='Coimbatore'
 assert call('/companies')[0]['city']=='Chennai'
 click('Preferences');click('Dark mode');assert not label('Reset preferences').count()
 assert p.evaluate('performance.timeOrigin')==t
 p.reload();p.wait_for_selector('[data-theme=dark]');click('Light mode');click('General')
 assert p.input_value('[name=city]')=='Coimbatore'
 p.click('.alertBell');label('0 unread').wait_for();p.click('[aria-label="Close panel"]')
 assert not p.locator('.alertBell sup').count()
 print('PASS settings, themes, server persistence, keyboard, SPA')
 def partial(route):
  res=route.fetch()
  data=res.json()
  data['records'].append(dict(kind='orders',data=None,id='missing'))
  route.fulfill(response=res,json=data)
 p.route('**/api/v1/business',partial)
 go('/orders');p.get_by_text('Some records have incomplete data',exact=False).first.wait_for()
 click('View');label('Printing').wait_for()
 p.unroute('**/api/v1/business',partial)
 p.go_back();p.wait_for_url('**/settings**')
 print('PASS injected malformed order alongside real order')
 for width in [390,768,1440]:
  p.set_viewport_size(dict(width=width,height=900))
  p.wait_for_timeout(360)
  assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
  assert p.locator('.alertBell').is_visible()
 print('PASS mobile/tablet/desktop shell')
 t=p.evaluate('performance.timeOrigin')
 paths='customers items quotes proformas invoices collections recurring challans vendors orders expenses projects time analytics messages branding portal insights companies inventory accounts bank-reconciliation financials gst-returns itc payments einvoice ocr bulk-upload support compliance reports audit settings'.split()
 for path in paths:
  p.evaluate("url=>{history.pushState({idx:1},'',url);dispatchEvent(new PopStateEvent('popstate'))}",'/'+path)
  p.wait_for_timeout(380)
  content=p.locator('main').inner_text().strip()
  assert content and 'This page could not load' not in content and p.evaluate('performance.timeOrigin')==t,(path,content[:100])
  print('PASS',path)
 assert not errors,errors
except Exception:
 print('FAILED',p.url,errors,p.locator('body').inner_text()[:1000])
 raise
finally:
 br.close();pw.stop()
