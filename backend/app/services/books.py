"""Append-only company events. Call guard before changing a source document."""

import json
from decimal import Decimal as D, ROUND_HALF_UP
from datetime import date
from uuid import uuid4
from sqlalchemy import text
from fastapi import HTTPException


def require(ok, msg):
    if not ok:
        raise HTTPException(409, msg)


def money(n):
    return D(str(n)).quantize(D(".01"), rounding=ROUND_HALF_UP)


async def rows(db, c, sql, **args):
    return (await db.execute(text(sql), dict(c=c, **args))).mappings().all()


async def guard(db, c, day=None):
    await db.execute(text("SELECT id FROM companies WHERE id=:c FOR UPDATE"), dict(c=c))
    if day:
        closed = await db.scalar(
            text(
                "SELECT max(day) FROM book_events WHERE company_id=:c AND kind='close'"
            ),
            dict(c=c),
        )
        require(
            not closed or str(day) > str(closed), "Books locked through " + str(closed)
        )


async def emit(db, c, day, kind, **data):
    i = uuid4()
    await db.execute(
        text(
            "INSERT INTO book_events(id,company_id,day,kind,data) VALUES (:i,:c,:day,:k,CAST(:data AS jsonb))"
        ),
        dict(
            i=i,
            c=c,
            day=date.fromisoformat(str(day)),
            k=kind,
            data=json.dumps(data, default=str),
        ),
    )
    return str(i)


async def history(db, c, stock=False, *, inventory=False):
    return [
        dict(r["data"], day=str(r["day"]), id=str(r["id"]), kind=r["kind"])
        for r in await rows(
            db,
            c,
            "SELECT * FROM book_events WHERE company_id=:c "
            + ("AND kind IN ('lot','move','close')" if inventory else "AND kind IN ('lot','move')" if stock else "")
            + " ORDER BY seq",
        )
    ]


def lots(events):
    result = {}
    for e in events:
        if e["kind"] == "lot":
            result[e["id"]] = dict(e, qty=D(0), value=D(0), last=e["day"])
        if e["kind"] == "move":
            l = result[e["lot"]]
            l.update(
                qty=l["qty"] + D(e["qty"]),
                value=l["value"] + D(e["value"]),
                last=e["day"],
                tail=e["id"],
            )
    return result


async def move(db, c, day, l, qty, reason, value=None, **extra):
    require(
        l and l["last"] <= str(day) <= str(date.today()),
        "Check lot and date. Enter stock movements in chronological order.",
    )
    require(
        qty and qty + l["qty"] >= 0 and qty == qty.quantize(D(".001")),
        "Insufficient stock or invalid quantity (3 decimals max)",
    )
    if reason in ("Sale", "Transfer out"):
        require(not l["expiry"] or l["expiry"] >= str(day), "Expired lot")
    if value is None:
        value = money(l["value"] * qty / l["qty"])
    require(
        value + l["value"] >= 0 and (qty + l["qty"] or not value + l["value"]),
        "Invalid stock value",
    )
    return await emit(
        db, c, day, "move", lot=l["id"], qty=qty, value=value, reason=reason, **extra
    )


async def invoice_move(db, c, inv, line, amount):
    require(line.item_id or not line.stock_id, "Select a saved item")
    if not line.item_id:
        return
    items = await rows(
        db,
        c,
        "SELECT data FROM business_records WHERE company_id=:c AND kind='items' AND id=:id",
        id=line.item_id,
    )
    require(items, "Item unavailable")
    candidates = [
        l
        for l in lots(await history(db, c, True)).values()
        if l["item"] == str(line.item_id)
    ]
    if not candidates and not line.stock_id:
        return
    if line.stock_id:
        candidates = [l for l in candidates if l["id"] == str(line.stock_id)]
    require(len(candidates) == 1, "Select one warehouse and batch for this item")
    l = candidates[0]
    require(
        line.unit == l["unit"] and line.hsn_sac == l["hsn"],
        "Stock unit or HSN differs from saved item",
    )
    sale = inv.direction.value == "sales"
    await move(
        db,
        c,
        inv.invoice_date,
        l,
        -line.quantity if sale else line.quantity,
        "Sale" if sale else "Purchase",
        None if sale else money(amount),
        invoice=inv.id,
        reference=inv.invoice_number,
    )
    return l["id"]


async def reverse(db, c, inv):
    events = await history(db, c, True)
    cancelled = {e["invoice"] for e in events if e.get("reason") == "Cancellation"}
    events = [e for e in events if e.get("invoice") not in cancelled]
    state = lots(events)
    for l in state.values():
        affected = [e for e in events if e.get("lot") == l["id"]]
        first = next(
            (n for n, e in enumerate(affected) if e.get("invoice") == str(inv.id)), None
        )
        if first is None:
            continue
        moves = affected[first:]
        require(
            all(e.get("invoice") == str(inv.id) for e in moves),
            "Later stock activity exists. Reverse later transactions first.",
        )
        await move(
            db,
            c,
            inv.invoice_date,
            l,
            -sum(D(e["qty"]) for e in moves),
            "Cancellation",
            -sum(D(e["value"]) for e in moves),
            invoice=inv.id,
            reference=inv.invoice_number,
        )


GROUPS = {
    "Asset": [
        "Cash",
        "Bank",
        "Receivables",
        "Inventory",
        "Input GST",
        "Fixed assets",
        "Accumulated depreciation",
    ],
    "Liability": ["Customer advances", "Payables", "Output GST", "Card payable"],
    "Equity": ["Capital", "Opening equity"],
    "Income": ["Sales", "Sales credits", "Rounding"],
    "Expense": [
        "Purchases",
        "Cost of goods sold",
        "Expenses",
        "Stock adjustment",
        "Depreciation",
        "Purchase credits",
    ],
}


def chart(events):
    return {
        **{a: g for g, names in GROUPS.items() for a in names},
        **{e["name"]: e["group"] for e in events if e["kind"] == "account"},
    }


def matches(events):
    links = {}
    for e in events:
        if e["kind"] == "match":
            links[e["bank"]] = e["entry"]
        if e["kind"] == "undo":
            links.pop(e["bank"], None)
    return links


async def ledger(db, c, events):
    lines = []
    capitalized = {}

    def pair(day, key, ref, dr, cr, n, source):
        n = money(n)
        if not n:
            return
        if n < 0:
            dr, cr, n = cr, dr, -n
        lines.append(
            dict(
                day=str(day),
                id=str(key),
                reference=ref,
                dr=dr,
                cr=cr,
                amount=n,
                source=source,
            )
        )

    for e in events:
        if e["kind"] == "journal":
            pair(
                e["day"],
                e["id"],
                e["reference"],
                e["dr"],
                e["cr"],
                e["amount"],
                e["mode"],
            )
        if e["kind"] == "move":
            r = e["reason"]
            if r == "Purchase":
                capitalized[e["invoice"]] = capitalized.get(e["invoice"], 0) + D(
                    e["value"]
                )
            elif r not in ("Transfer out", "Transfer in", "Cancellation") and not (
                r == "Sale" and e.get("invoice")
            ):
                pair(
                    e["day"],
                    e["id"],
                    e.get("reference", ""),
                    "Inventory",
                    {
                        "Opening": "Opening equity",
                        "Sales return": "Cost of goods sold",
                        "Purchase return": "Purchases",
                    }.get(r, "Stock adjustment"),
                    e["value"],
                    r,
                )
    costs = {}
    for e in events:
        if e.get("reason") == "Sale":
            costs[e["invoice"]] = costs.get(e["invoice"], 0) - D(e["value"])
    sales = {}
    invoice_dates = {}
    for i in await rows(
        db,
        c,
        "SELECT id,direction,invoice_date,invoice_number,taxable_value,cgst_amount,sgst_amount,igst_amount,grand_total FROM invoices WHERE company_id=:c AND status NOT IN ('CANCELLED','DRAFT')",
    ):
        key = str(i.id)
        sale = sales[key] = i.direction == "SALES"
        invoice_dates[key] = i.invoice_date
        tax = i.cgst_amount + i.sgst_amount + i.igst_amount
        base = i.taxable_value
        tracked = capitalized.get(key, 0)
        for account, n in [
            ("Sales" if sale else "Purchases", base - tracked),
            ("Output GST" if sale else "Input GST", tax),
            ("Rounding", i.grand_total - base - tax),
            ("Inventory", tracked),
        ]:
            pair(
                i.invoice_date,
                key,
                i.invoice_number,
                "Receivables" if sale else account,
                account if sale else "Payables",
                n,
                "Invoice",
            )
        pair(
            i.invoice_date,
            key,
            i.invoice_number,
            "Cost of goods sold",
            "Inventory",
            costs.get(key, 0),
            "Sale cost",
        )
    # Recognize the receipt once, then clear the liability on the invoice date.
    advances = set()
    for pi in await rows(db, c, "SELECT data FROM business_records WHERE company_id=:c AND kind='proformas'"):
        for a in pi.data["advances"]:
            advances.add(a["id"])
            pair(a["posted"], a["id"], a["reference"],
                 "Cash" if a["method"]=="Cash" else "Bank", "Customer advances", a["amount"], "Advance")
    for s in await rows(db, c, "SELECT * FROM settlements WHERE company_id=:c"):
        if str(s.invoice_id) not in sales:
            continue
        if str(s.id) in advances:
            day = invoice_dates[str(s.invoice_id)]
            pair(day, "apply-"+str(s.id), s.reference, "Customer advances", "Receivables", s.amount, "Advance applied")
            continue
        sale = sales[str(s.invoice_id)]
        account = "Cash" if s.method == "Cash" else "Bank"
        if s.kind == "Credit":
            account = "Sales credits" if sale else "Purchase credits"
        other = "Receivables" if sale else "Payables"
        if s.kind == "Credit refund":
            other = "Sales credits" if sale else "Purchase credits"
        pair(
            s.posted,
            s.id,
            s.reference,
            account,
            other,
            s.amount * (1 if sale else -1) * (-1 if "refund" in s.kind.lower() else 1),
            s.kind,
        )
    for x in await rows(
        db,
        c,
        "SELECT id,data FROM business_records WHERE company_id=:c AND kind='expenses'",
    ):
        d = x.data
        pair(
            d["day"],
            x.id,
            d.get("reference") or d["name"],
            "Expenses",
            {"cash": "Cash", "credit card": "Card payable"}.get(
                d["method"].lower(), "Bank"
            ),
            D(str(d["amount"])) + D(str(d["tax"])),
            "Expense",
        )
    return sorted(lines, key=lambda x: x["day"])


def reports(entries, accounts, start, end):
    balances = dict.fromkeys(accounts, D(0))
    opening = balances.copy()
    period = []
    cash = {}
    for e in entries:
        if e["day"] > end:
            continue
        n = e["amount"]
        dr, cr = e["dr"], e["cr"]
        balances[dr] += n
        balances[cr] -= n
        if e["day"] < start:
            opening[dr] += n
            opening[cr] -= n
        else:
            period.append(e)
            diff = n * (int(dr in ("Cash", "Bank")) - int(cr in ("Cash", "Bank")))
            if diff:
                month = e["day"][:7]
                v = cash.setdefault(month, [0, 0])
                v[int(diff < 0)] += abs(diff)

    def total(g, b):
        return sum(v for k, v in b.items() if accounts[k] == g)

    profit = -total("Income", balances) - total("Expense", balances)
    net = profit + total("Income", opening) + total("Expense", opening)
    return dict(
        entries=period,
        balances=balances,
        opening=opening,
        cash=cash,
        profit=net,
        retained=profit,
        assets=total("Asset", balances),
        liabilities=-total("Liability", balances),
        equity=-total("Equity", balances) + profit,
    )


def bankbook(entries):
    return {
        e["id"]: dict(e, signed=e["amount"] if e["dr"] == "Bank" else -e["amount"])
        for e in entries
        if "Bank" in (e["dr"], e["cr"])
    }


def inventory_snapshot(events, today):
    batches = list(lots(events).values())
    reorder = expired = 0
    total = D("0.00")
    for batch in batches:
        total += batch["value"]
        low = batch["qty"] <= D(batch["minimum"])
        days = (date.fromisoformat(batch["expiry"]) - today).days if batch["expiry"] else None
        past = days is not None and days < 0
        reorder += low
        expired += past
        if past:
            batch["status"] = "Expired"
        elif low:
            batch["status"] = "Reorder"
        elif days is not None and days <= 30:
            batch["status"] = "Expires soon"
        else:
            batch["status"] = "In stock"
    return dict(
        lots=batches,
        moves=[e for e in events if e["kind"] == "move"],
        closed=max((e["day"] for e in events if e["kind"] == "close"), default=None),
        stock_value=total, reorder_count=reorder, expired_count=expired,
    )
