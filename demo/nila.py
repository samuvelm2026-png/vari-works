"""Seed only the isolated local demo database, once, before serving traffic."""
import datetime
import io
import uuid

import psycopg2
from fastapi.testclient import TestClient
from PIL import Image, ImageDraw, ImageFont
from sqlalchemy.engine import make_url

from app.core.config import settings
from app.core.security import hash_password
from app.main import app
from app.models.user import ADMIN_EMAIL


def seed(c, db):
    def put(u, **data):
        r = c.post(u, json=data)
        r.raise_for_status()
        return r.json()

    def rec(k, **data):
        return put('business/records/' + k, **data)['id']

    today = datetime.datetime.now(datetime.timezone(datetime.timedelta(hours=5, minutes=30))).date()
    d = today.isoformat()
    period = d[:7]
    last = today.replace(day=1) - datetime.timedelta(days=1)
    following = (today.replace(day=28) + datetime.timedelta(days=4)).replace(day=1)
    due = (today + datetime.timedelta(days=15)).isoformat()
    a = dict(email='studio@example.com', password='NilaDemo#27')
    put('auth/register', **a, full_name='Kavin Kumar', phone_number='9000000000')
    with db.cursor() as q:
        q.execute("UPDATE users SET is_email_verified=true WHERE email=%s", (a['email'],))
        q.execute("INSERT INTO users (id,email,hashed_password,is_active,is_email_verified,is_support,is_superuser,session_version,created_at,updated_at) VALUES (%s,%s,%s,true,true,false,true,0,now(),now())",
                  (str(uuid.uuid4()), ADMIN_EMAIL, hash_password('NilaAdmin#27')))
    db.commit()
    token = put('auth/login', **a)['access_token']
    c.headers['Authorization'] = 'Bearer ' + token
    co = put('companies', legal_name='Nila Design Studio', gstin='33ABCDE1234F1Z5', pan='ABCDE1234F', city='Chennai')['id']
    c.headers['X-Company-Id'] = co
    clients = ['Kurinji Books', 'Marina Crafts', 'Thendral Foods', 'Lotus Textiles']
    vendors = ['Metro Papers', 'Kaveri Supplies', 'Delta Prints']
    ids = [rec('customers' if j < 4 else 'vendors', name=name, email=a['email'] if not j else f'office{j}@example.com', portal=j == 0, state='33', terms=15, address='Chennai', phone='900000002' + str(j)) for j, name in enumerate(clients + vendors)]
    for i, (name, rate) in enumerate([('Brand identity', 15000), ('Catalogue design', 7500), ('Social campaign', 9500), ('Print layout', 3000), ('Art paper', 250), ('Print cartridge', 1800), ('Packing box', 60)]):
        item = rec('items', name=name, sku='ND-10' + str(i), type='Goods' if i >= 4 else 'Services', unit='NOS', hsn_sac='4802' if i >= 4 else '998314', rate=rate, gst_rate=18)
        if i >= 4:
            put('books/lots', item=item, warehouse='Chennai', batch='WH-0' + str(i), qty=[120, 4, 60][i - 4], cost=[150, 1200, 35][i - 4], minimum=10, day=last.replace(day=2).isoformat())
    for i, name in enumerate(['Book fair catalogue', 'Crafts storefront', 'Harvest campaign']):
        key = rec('projects', name=name, contact=ids[i], budget=[65000, 48000, 34000][i], deadline=(today + datetime.timedelta(days=27)).isoformat(), staff='Kavin')
        work = dict(day=d, contact=ids[i], project=key, billable=True)
        rec('time', **work, name=['Illustration', 'Packaging mockups', 'Art direction'][i], staff=['Meera', 'Kavin', 'Anu'][i], hours=[5, 4, 3][i], rate=900)
        rec('expenses', **work, name=['Courier', 'Product shoot', 'Paper samples'][i], amount=[650, 3200, 1150][i], tax=0, category=['Delivery', 'Photography', 'Materials'][i], method='Cash')
    rec('branding', name='Nila Studio', layout='Classic', paper='A4', footer='Thank you for choosing Nila Design Studio.')

    def doc(kind, j, rate, day=d, **extra):
        inv = dict(party_name=(clients + vendors)[j], invoice_date=day, party_state_code='33', direction='purchase' if j >= 4 else 'sales', line_items=[dict(description='Paper supplies' if j >= 4 else 'Catalogue design', hsn_sac='4802' if j >= 4 else '998314', quantity=1, unit='NOS', rate=rate, gst_rate=18, discount_percent=0)])
        if j >= 4:
            inv['supplier_invoice_number'] = 'PUR-' + str(rate)
        return put('business/documents', invoice=inv, kind=kind, details=dict(contact=ids[j], reference='ND-' + str(rate), due=last.replace(day=26).isoformat() if day < d else due), **extra)['id']
    for kind, j, rate, states in [('quotes', 0, 12500, ['Sent']), ('quotes', 1, 9000, []), ('proformas', 2, 18000, []), ('orders', 4, 8300, ['Ordered']), ('orders', 5, 4500, []), ('challans', 0, 7200, ['Dispatched']), ('drafts', 1, 6500, [])]:
        k = doc(kind, j, rate)
        for st in states:
            put('business/records/' + str(k) + '/' + st)
    for i, (j, price, paid) in enumerate([(0, 12000, 14160), (1, 6000, 0), (2, 8000, 6000), (3, 12500, 4000), (0, 15000, 5000), (1, 7500, 8850), (2, 9500, 0), (3, 3000, 0), (4, 4200, 0), (5, 2500, 2950)]):
        day = last.replace(day=4 + i * 5).isoformat() if i < 4 else d
        k = doc('issue', j, price, day)
        if paid:
            put('business/settle/' + str(k), id=str(uuid.uuid4()), posted=day, amount=paid, kind='Payment', method='Bank transfer', reference='NEFT-0' + str(i))
        if i == 6:
            put('business/settle/' + str(k), id=str(uuid.uuid4()), posted=d, amount=1000, kind='Payment', method='Cash', reference='NILA-CASH')
        if i == 4:
            rec('recurring', name='Monthly catalogue', invoice=k, start=following.isoformat(), end=(following + datetime.timedelta(days=330)).isoformat(), frequency='Monthly')
            put('business/portal/' + ids[0] + '/' + ids[0] + '/Message', message='Please share the revised print schedule.')
            put('business/reply', contact=ids[0], name='The print run is planned for next week.')
    put('books/accounts', name='Bank charges', group='Expense')
    put('books/journal', day=d, token=str(uuid.uuid4()), mode='Journal', dr='Bank charges', cr='Bank', amount=100, reference='BANK-FEE')

    def file(u, n, b, m='text/csv'):
        r = c.post(u, files={'file': (n, b, m)})
        r.raise_for_status()
        return r.json()
    file('books/statement', 'nila.csv', f'Date,Reference,Amount\n{d},NEFT-04,5000\n{d},BANK-FEE,-100\n{d},Deposit-17,1700\n')
    if put('books/match', mode='auto')['changed'] != 2:
        raise ValueError('Bank match')
    file('itc/manual-statement/' + period, 'itc.csv', f'supplier_gstin,invoice_number,invoice_date,cgst,sgst,igst\n33ABCDE9876F1Z5,PUR-4200,{d},378,378,0\n')
    put('payments/challan/' + period)
    put('workspace/tickets', subject='Invoice print layout', description='Can we use our A4 letterhead for our invoices?')
    im = Image.new('RGB', (950, 610), 'white')
    draw = ImageDraw.Draw(im)
    for i, s in enumerate(['METRO PAPERS', 'Invoice No: MP-108', today.strftime('Date: %d/%m/%Y'), 'Art paper      4200.00', 'CGST             378.00', 'SGST             378.00', 'Grand Total     4956.00']):
        draw.text((65, 40 + 75 * i), s, 'black', font=ImageFont.load_default(size=34))
    buf = io.BytesIO()
    im.save(buf, format='PNG')
    file('ocr/extract', 'Metro-Papers.png', buf.getvalue(), 'image/png')
    csv = 'direction,invoice_date,party_name,party_gstin,description,hsn_sac,quantity,unit,rate,discount_percent,gst_rate\n' + ''.join((f'sales,{d},{nm},,Poster layout,998314,1,NOS,1500,0,18\n' for nm in clients))
    if not file('bulk-upload/validate', 'Nila-Sales.csv', csv)['is_clean']:
        raise ValueError('CSV validation')
    if file('bulk-upload/validate', 'invalid.csv', csv.replace('1500', 'invalid'))['valid_row_count']:
        raise ValueError('Expected invalid rows')
    book = c.get("business").raise_for_status().json()
    sales = {x["id"]: float(x["grand_total"]) for x in book["invoices"] if x["direction"] == "sales"}
    received = sum(float(x["amount"]) for x in book["ledger"] if x["invoice_id"] in sales)
    if (len(book["invoices"]), len(sales), sum(sales.values()), received) != (10, 8, 86730, 39010):
        raise ValueError("Unexpected demo balances")
    c.headers.pop("X-Company-Id")
    token = put("auth/admin-login", email=ADMIN_EMAIL, password="NilaAdmin#27")["access_token"]
    c.headers["Authorization"] = "Bearer " + token
    ticket, = c.get("admin/tickets").raise_for_status().json()
    c.patch("admin/tickets/" + str(ticket["id"]), json={
        "version": ticket["version"], "status": "In progress",
        "internal_note": "Reviewing the A4 preview", "resolution": ""
    }).raise_for_status()


def main():
    url = make_url(settings.DATABASE_URL_SYNC)
    if (settings.APP_ENV != "nila-demo" or ADMIN_EMAIL != "admin@example.com"
            or url.database != "nila_demo" or url.username != "nila"
            or url.set(drivername="postgresql+asyncpg") != make_url(settings.DATABASE_URL)
            or settings.EMAIL_PROVIDER != "none" or settings.STORAGE_BACKEND != "local"):
        raise SystemExit("Only the isolated Nila demo is supported.")
    with psycopg2.connect(url.set(drivername="postgresql").render_as_string(hide_password=False)) as db:
        with db.cursor() as q:
            q.execute("SELECT pg_advisory_lock(172744)")
            q.execute("SELECT to_regclass('public.nila_demo_ready')")
            if q.fetchone()[0]:
                print("Existing demo preserved.")
                return
            q.execute("SELECT EXISTS (SELECT 1 FROM users)")
            if q.fetchone()[0]:
                raise SystemExit("Nonempty database. See DEMO.md for isolated recovery.")
            db.commit()
            with TestClient(app, base_url="http://testserver/api/v1/") as c:
                seed(c, db)
            q.execute("CREATE TABLE nila_demo_ready (completed_at timestamptz DEFAULT now())")
            q.execute("INSERT INTO nila_demo_ready DEFAULT VALUES")
    print("Nila Design Studio ready.")


if __name__ == "__main__":
    main()
