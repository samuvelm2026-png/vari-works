"""One-shot account copy between the two local VariWorks Docker installations."""
import base64
import json
import os
import sys
import zlib
from decimal import Decimal

import psycopg2
from sqlalchemy.engine import make_url

EMAIL = 'studio@example.com'
TABLES = ('users companies company_memberships company_features invoices invoice_line_items '
          'einvoice_records invoice_number_sequences business_records settlements book_events '
          'challans compliance_deadlines itc_statements private_bills processing_jobs '
          'support_tickets compliance_reminders notification_reads audit_logs').split()


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def export(q):
    q.execute("SELECT 1 FROM nila_demo_ready")
    require(q.fetchone(), 'Incomplete demo.')
    q.execute("""SELECT u.id,c.id FROM users u JOIN company_memberships m ON u.id=m.user_id
        JOIN companies c ON c.id=m.company_id WHERE lower(u.email)=%s AND u.is_active
        AND NOT u.is_superuser AND NOT u.is_support AND m.role='owner'
        AND c.legal_name='Nila Design Studio' AND c.is_active""", (EMAIL,))
    owner, = q.fetchall()
    uid, cid = owner
    data = {}
    for table in TABLES:
        clause, arg = 'company_id=%s', cid
        if table == 'users':
            clause, arg = 'id=%s', uid
        elif table == 'companies':
            clause = 'id=%s'
        elif table in ('invoice_line_items', 'einvoice_records'):
            clause = 'invoice_id IN (SELECT id FROM invoices WHERE company_id=%s)'
        order = {'book_events':' ORDER BY seq','processing_jobs':' ORDER BY id'}.get(table,'')
        q.execute(f"SELECT row_to_json(t)::text FROM {table} t WHERE {clause}{order}", (arg,))
        data[table] = [r[0] for r in q]
    print(base64.b64encode(zlib.compress(json.dumps(data).encode())).decode())


def load(q):
    data = json.loads(zlib.decompress(base64.b64decode(sys.stdin.read().strip(), validate=True)))
    user, = map(json.loads, data['users'])
    company, = map(json.loads, data['companies'])
    member, = map(json.loads, data['company_memberships'])
    uid, cid = user['id'], company['id']
    require(user['email'].lower() == EMAIL and user['is_active'] and not user['is_superuser']
            and not user['is_support'] and company['legal_name']=='Nila Design Studio'
            and member['user_id']==uid and member['company_id']==cid and member['role']=='owner',
            'Unexpected source account.')
    q.execute("SELECT pg_advisory_xact_lock(51738000)")
    q.execute("SELECT 1 FROM users u JOIN company_memberships m ON u.id=m.user_id JOIN companies c ON c.id=m.company_id WHERE lower(u.email)='s73394911@gmail.com' AND u.is_active AND lower(c.legal_name)='testing' AND c.is_active AND m.role='owner'")
    require(q.fetchone(), 'testing account missing. Check the original database.')
    q.execute("SELECT id FROM users WHERE lower(email)=%s", (EMAIL,))
    found = q.fetchall()
    if found:
        q.execute("SELECT 1 FROM company_memberships WHERE user_id=%s AND company_id=%s AND role='owner'", (uid,cid))
        require(found==[(uid,)] and q.fetchone(), 'Email already belongs to another account. No data overwritten.')
        print('Nila already connected. Existing edits preserved.')
        return
    q.execute('SELECT 1 FROM companies WHERE gstin=%s', (company['gstin'],))
    if q.fetchone():
        require(company['gstin']=='33ABCDE1234F1Z5','GSTIN conflict. Nothing copied.')
        company['gstin']='33ABCDE1234F2Z3'
        data['companies']=[json.dumps(company)]
        print('Duplicate sample GSTIN. Using a separate demo GSTIN for Nila.')
    user['google_subject'] = None
    user['session_version'] += 1
    data['users']=[json.dumps(user)]
    inv = {json.loads(x)['id'] for x in data['invoices']}
    jobs = {}
    for table in TABLES:
        if not data[table]:
            continue
        q.execute("""SELECT column_name FROM information_schema.columns
          WHERE table_schema='public' AND table_name=%s AND
          coalesce(column_default,'') NOT LIKE 'nextval%%' ORDER BY ordinal_position""", (table,))
        cols = [x[0] for x in q]
        require(cols, 'Unsupported database schema.')
        fields = ','.join('"' + x.replace('"','""') + '"' for x in cols)
        for raw in data[table]:
            row = json.loads(raw, parse_float=Decimal)
            require(all(k in row for k in cols), 'Schema mismatch in '+table)
            require(row.get('company_id',cid)==cid and row.get('invoice_id') in inv|{None},
                    'Unexpected company or invoice.')
            for key in ('user_id','customer_id','recipient'):
                require(row.get(key) in (None,uid), 'Multiple owners or contacts. No changes made.')
            if table=='processing_jobs' and row['retry_of'] is not None:
                q.execute("SELECT jsonb_set(%s::jsonb,'{retry_of}',to_jsonb(%s::bigint))::text",
                          (raw,jobs[row['retry_of']]))
                raw=q.fetchone()[0]
            if table=='support_tickets':
                row['assignee']=None
                raw=json.dumps(row)
            suffix = ' RETURNING id' if table=='processing_jobs' else ''
            q.execute(f'INSERT INTO {table} ({fields}) SELECT {fields} FROM json_populate_record(NULL::{table},%s){suffix}',(raw,))
            if suffix:
                jobs[row['id']] = q.fetchone()[0]
    print('Nila copied with',len(inv),'invoices. Sign in at http://localhost:5173/signin')


if __name__=='__main__':
    mode=sys.argv[1]
    url=make_url(os.environ['DATABASE_URL_SYNC'])
    require(os.getenv('APP_ENV')!='production' and mode in ('export','load'), 'Local use only.')
    require(url.database==('nila_demo' if mode=='export' else 'vari_works'), 'Unexpected database.')
    with psycopg2.connect(url.set(drivername='postgresql').render_as_string(hide_password=False)) as db:
        db.set_session(isolation_level='REPEATABLE READ' if mode=='export' else 'READ COMMITTED',readonly=mode=='export')
        with db.cursor() as q:
            (export if mode=='export' else load)(q)
