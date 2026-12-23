"""Normalized CSV comparison, not statutory eligibility or official GSTN sync."""
import csv
import io
from datetime import date
from decimal import Decimal, InvalidOperation
from collections import Counter

HEADS = ('cgst', 'sgst', 'igst')
FIELDS = ('supplier_gstin', 'invoice_number', 'invoice_date', *HEADS)

def parse_statement(raw):
    reader = csv.DictReader(io.StringIO(raw.decode('utf-8-sig')))
    if not reader.fieldnames or set(reader.fieldnames) != set(FIELDS) or len(reader.fieldnames) != len(FIELDS):
        raise ValueError('CSV columns must be: ' + ','.join(FIELDS))
    rows = []
    keys = set()
    for row in reader:
        if len(rows) >= 10000 or None in row or any(v is None for v in row.values()):
            raise ValueError('Invalid row or more than 10000 rows')
        gstin = row['supplier_gstin'].strip().upper()
        number = row['invoice_number'].strip().upper()
        day = date.fromisoformat(row['invoice_date']).isoformat()
        if len(gstin) != 15 or not gstin.isalnum() or not number or len(number)>50:
            raise ValueError('Invalid GSTIN or invoice reference')
        key = (gstin, number, day)
        if key in keys: raise ValueError('Duplicate statement invoice')
        keys.add(key)
        item = dict(zip(FIELDS[:3], key))
        for head in HEADS:
            try:
                value = Decimal(row[head])
                if not value.is_finite() or value < 0 or value > Decimal('999999999999.99') or value != value.quantize(Decimal('.01')):
                    raise ValueError('Invalid tax amount')
            except InvalidOperation as exc: raise ValueError('Invalid tax amount') from exc
            item[head] = str(value)
        rows.append(item)
    if not rows: raise ValueError('Statement is empty')
    return rows

def compare(purchases, rows):
    def key(p): return ((p.party_gstin or '').strip().upper(), (p.supplier_invoice_number or '').strip().upper(), p.invoice_date)
    lookup = {(r['supplier_gstin'], r['invoice_number'], r['invoice_date']): r for r in rows}
    counts = Counter(key(p) for p in purchases)
    results = []
    seen = set()
    for p in purchases:
        k = key(p); r = lookup.get(k)
        if r: seen.add(k)
        status = 'missing_reference' if not all(k) else 'duplicate_local' if counts[k]>1 else 'missing_in_statement' if not r else 'matched' if all(Decimal(r[h]) == Decimal(getattr(p,h+'_amount')) for h in HEADS) else 'tax_mismatch'
        delta = [str(Decimal(getattr(p,h+'_amount'))-Decimal(r[h])) for h in HEADS] if r and status in ("tax_mismatch","matched") else None
        results.append({'delta':delta,'invoice_number':p.invoice_number,'supplier_invoice_number':k[1], 'supplier_gstin':k[0], 'invoice_date':k[2], 'status':status})
    for k in lookup.keys()-seen:
        results.append({'invoice_number':'', 'supplier_invoice_number':k[1], 'supplier_gstin':k[0], 'invoice_date':k[2], 'status':'missing_in_books'})
    return results
