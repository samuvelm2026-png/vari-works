"""Run once from the trusted local Docker terminal. Never exposed by the API."""
import os
import psycopg2
from sqlalchemy.engine import make_url

url = make_url(os.environ['DATABASE_URL_SYNC'])
if url.database != 'vari_works' or os.getenv('APP_ENV') == 'production':
    raise SystemExit('Expected the original local VariWorks database.')

with psycopg2.connect(url.set(drivername='postgresql').render_as_string(hide_password=False)) as db:
    with db.cursor() as q:
        q.execute('LOCK TABLE company_memberships IN SHARE ROW EXCLUSIVE MODE')
        q.execute("SELECT u.id FROM users u WHERE lower(u.email)=%s AND u.is_active AND EXISTS (SELECT 1 FROM company_memberships m JOIN companies c ON c.id=m.company_id WHERE m.user_id=u.id AND lower(c.legal_name)='testing' AND c.is_active AND m.role='owner') FOR UPDATE",
                  ('s73394911@gmail.com',))
        people = q.fetchall()
        if len(people) != 1:
            raise SystemExit('Expected one active testing login. No access granted.')
        q.execute("""SELECT c.id FROM companies c
            JOIN company_memberships m ON c.id=m.company_id
            JOIN users u ON u.id=m.user_id
            WHERE lower(u.email)=%s AND u.is_active AND m.role='owner'
            AND c.legal_name=%s AND c.is_active AND c.gstin IN ('33ABCDE1234F1Z5','33ABCDE1234F2Z3')
            FOR UPDATE""", ('studio@example.com','Nila Design Studio'))
        companies = q.fetchall()
        if len(companies) != 1:
            raise SystemExit('Nila demo not found. Start the old demo and run Setup-Switch.cmd again.')
        pair = (people[0][0],companies[0][0])
        q.execute('SELECT role FROM company_memberships WHERE user_id=%s AND company_id=%s',pair)
        roles=q.fetchall()
        if not roles:
            q.execute("""INSERT INTO company_memberships (id,user_id,company_id,role)
                VALUES (gen_random_uuid(),%s,%s,'accountant')""",pair)
        elif roles not in ([('accountant',)], [('owner',)]):
            raise SystemExit('Existing access differs. No permission changed.')
print('Nila Design Studio is available from the testing profile.')
