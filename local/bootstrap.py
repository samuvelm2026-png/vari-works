"""One-time local initialization. This module is outside the production image."""
import json
import os
from decimal import Decimal
from pathlib import Path
import secrets
import psycopg2
from passlib.hash import bcrypt
from sqlalchemy.engine import make_url

EMAIL = 'studio@example.com'
TABLES = ('users companies company_memberships company_features invoices invoice_line_items '
          'einvoice_records invoice_number_sequences business_records settlements book_events '
          'challans compliance_deadlines itc_statements private_bills processing_jobs '
          'support_tickets compliance_reminders notification_reads audit_logs').split()


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def load(q, data, reuse=False):
    user, = map(json.loads, data['users'])
    company, = map(json.loads, data['companies'])
    member, = map(json.loads, data['company_memberships'])
    uid, cid = user['id'], company['id']
    require(user['email'].lower() == EMAIL and user['is_active'] and not user['is_superuser']
            and not user['is_support'] and company['legal_name']=='Nila Design Studio'
            and member['user_id']==uid and member['company_id']==cid and member['role']=='owner',
            'Unexpected source account.')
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
        if not data[table] or (reuse and table=="users"):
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




def initialize(q):
    q.execute("SELECT pg_advisory_xact_lock(51738000)")
    q.execute("CREATE TABLE IF NOT EXISTS vw_local_setup (name text PRIMARY KEY, fresh boolean NOT NULL)")
    q.execute("CREATE TABLE IF NOT EXISTS vw_local_sources (cid uuid PRIMARY KEY REFERENCES companies(id), label text NOT NULL)")
    q.execute("SELECT fresh FROM vw_local_setup WHERE name='nila-v1'")
    prior = q.fetchone()
    q.execute("SELECT NOT EXISTS (SELECT 1 FROM users) AND NOT EXISTS (SELECT 1 FROM companies)")
    empty = q.fetchone()[0]
    fresh = prior[0] if prior else empty
    source = Path(os.getenv("NILA_SNAPSHOT", "/snapshot/nila.json"))
    legacy = json.loads(source.read_text()) if source.exists() else {}
    sample = json.loads(Path(__file__).with_name("nila.json").read_text())
    sid = json.loads(sample['companies'][0])['id']
    q.execute("""SELECT DISTINCT u.id FROM users u
                 JOIN company_memberships m ON u.id=m.user_id
                 JOIN companies c ON c.id=m.company_id
                 WHERE lower(trim(u.email))=%s AND u.is_active
                 AND lower(trim(c.legal_name))='testing' AND c.is_active
                 AND (m.role='owner' OR c.gstin='33ABXDY1234F1Z5')""",
              ('s73394911@gmail.com',))
    targets = q.fetchall()
    if not empty and len(targets)!=1:
        print("No unique S7 testing membership. Existing data preserved. No import.")
        return fresh
    if empty:
        require(not legacy, "Found Nila but missing original testing database. Restore vari-works_vari_db_data first.")
    q.execute("""SELECT c.id,u.id FROM companies c JOIN company_memberships m ON m.company_id=c.id
            JOIN users u ON u.id=m.user_id WHERE lower(u.email)=%s AND u.is_active
            AND NOT u.is_superuser AND NOT u.is_support AND m.role='owner'
            AND c.legal_name='Nila Design Studio' AND c.is_active""", (EMAIL,))
    known = dict(q.fetchall())
    if sid in known:
        q.execute("INSERT INTO vw_local_sources VALUES (%s,'Sample data') ON CONFLICT DO NOTHING",(sid,))
    q.execute("SELECT cid FROM vw_local_sources WHERE label='Imported from 5174'")
    imported = q.fetchone()
    if imported:
        cid = imported[0]
    elif legacy:
        cid = json.loads(legacy['companies'][0])['id']
    else:
        existing = [key for key in known if key != sid]
        require(len(existing)<=1,'Multiple Nila workspaces. No automatic match.')
        cid = existing[0] if existing else sid
    if cid not in known:
        data = legacy or sample
        require(not imported, "Imported workspace no longer matches. Preserving data.")
        person = json.loads(data['users'][0])
        if known:
            require(set(known)=={sid}, "Conflicting company identity. No import.")
            # Reuse only the known sample principal, never overwrite its login.
            old = person['id']
            for table, rows in data.items():
                data[table] = [raw.replace('"'+old+'"','"'+known[sid]+'"') for raw in rows]
            person = json.loads(data['users'][0])
        person['hashed_password']=bcrypt.hash('NilaDemo#27' if empty else secrets.token_urlsafe(32))
        data['users']=[json.dumps(person)]
        load(q,data,reuse=bool(known))
    label = 'Imported from 5174' if legacy or imported else ('Sample data' if cid==sid else 'Existing local data')
    q.execute("INSERT INTO vw_local_sources VALUES (%s,%s) ON CONFLICT (cid) DO UPDATE SET label=excluded.label",(cid,label))
    if empty:
        q.execute("""INSERT INTO companies (id,legal_name,gstin,pan,state_code,city,is_active)
            VALUES (gen_random_uuid(),'testing','33ABXDY1234F1Z5','ABXDY1234F','33','Chennai',true) RETURNING id""")
        testing=q.fetchone()[0]
        q.execute("""INSERT INTO company_memberships (id,user_id,company_id,role)
            VALUES (gen_random_uuid(),%s,%s,'owner')""",(person['id'],testing))
    else:
        owner=targets[0][0]
        q.execute("""INSERT INTO company_memberships (id,user_id,company_id,role)
            SELECT gen_random_uuid(),%s,%s,'accountant'
            WHERE NOT EXISTS (SELECT 1 FROM company_memberships WHERE user_id=%s AND company_id=%s)""",
            (owner,cid,owner,cid))
    q.execute("INSERT INTO vw_local_setup VALUES ('nila-v1',%s) ON CONFLICT DO NOTHING",(fresh,))
    print("Nila Design Studio:", label)
    return fresh


def main():
    url=make_url(os.environ['DATABASE_URL_SYNC'])
    require(os.environ.get("APP_ENV")=="local-switch" and url.database=="vari_works"
            and url.set(drivername="postgresql+asyncpg")==make_url(os.environ["DATABASE_URL"]),
            "Local Compose database required.")
    with psycopg2.connect(url.set(drivername="postgresql").render_as_string(hide_password=False)) as db:
        with db.cursor() as q:
            fresh=initialize(q)
    print("Fresh local demo ready." if fresh else "Existing installation ready.")
    if fresh:
        Path("/tmp/variworks-fresh").touch()


if __name__ == "__main__":
    main()
