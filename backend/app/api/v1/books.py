import csv, io, zipfile, base64
from datetime import date, datetime
from decimal import Decimal as D
from uuid import UUID
from typing import Literal
from fastapi import APIRouter, UploadFile, HTTPException
from pydantic import BaseModel, Field, ConfigDict
from barcode import Code128
from barcode.writer import SVGWriter
from openpyxl import load_workbook
from app.api.v1.business import DB, CID, USER, query, check, read, audit
from app.services.books import (
    guard,
    inventory_snapshot,
    emit,
    history,
    lots,
    move,
    money,
    ledger,
    chart,
    reports,
    bankbook,
    matches,
    GROUPS,
)

router = APIRouter(prefix="/books", tags=["Books"])


class Form(BaseModel):
    model_config = ConfigDict(
        str_strip_whitespace=True, str_max_length=150, extra="forbid"
    )
    day: date
    reference: str = ""


class Lot(Form):
    item: UUID
    warehouse: str = Field(min_length=1)
    batch: str = Field(min_length=1)
    expiry: date | None = None
    minimum: D = Field(ge=0, max_digits=12, decimal_places=3)
    qty: D = Field(ge=0, max_digits=12, decimal_places=3)
    cost: D = Field(ge=0, max_digits=12, decimal_places=2)


class Movement(Form):
    lot: UUID
    target: UUID | None = None
    reason: Literal[
        "Stock in", "Stock out", "Damage", "Sales return", "Purchase return", "Transfer"
    ]
    qty: D = Field(gt=0, max_digits=12, decimal_places=3)
    cost: D = Field(default=0, ge=0, max_digits=12, decimal_places=2)


async def done(db, c, u, key, kind, **info):
    await audit(db, c, u, "books", key, kind, info)
    await db.commit()
    return dict(id=key, **info)


class InventoryLot(BaseModel):
    id: UUID
    item: UUID
    name: str
    sku: str | None = None
    unit: str
    warehouse: str
    batch: str
    expiry: date | None = None
    minimum: D
    qty: D
    value: D
    status: Literal["Expired", "Reorder", "Expires soon", "In stock"]


class StockEntry(BaseModel):
    day: date
    lot: UUID
    reason: str
    qty: D
    value: D
    reference: str | None = None


class InventoryView(BaseModel):
    lots: list[InventoryLot]
    moves: list[StockEntry]
    closed: date | None
    stock_value: D
    reorder_count: int
    expired_count: int


@router.get("/inventory", response_model=InventoryView)
async def inventory(c=CID, db=DB):
    """Current stock, movement history and period lock for the active company."""
    from datetime import timezone, timedelta
    today = datetime.now(timezone(timedelta(hours=5, minutes=30))).date()
    return inventory_snapshot(await history(db, c, inventory=True), today)


@router.get("/stock")
async def stock(c=CID, db=DB):
    return list(lots(await history(db, c, True)).values())


@router.post("/lots")
async def add_lot(p: Lot, c=CID, db=DB, u=USER):
    await guard(db, c, p.day)
    d = (await read(db, c, p.item, "items"))["data"]
    check(
        d["type"] == "Goods" and p.day <= date.today(),
        "Select goods and a valid opening date",
    )
    check(not p.expiry or p.expiry >= p.day, "Expiry precedes opening")
    for l in await stock(c, db):
        if l["item"] == str(p.item) and l["batch"].casefold() == p.batch.casefold():
            check(
                l["warehouse"].casefold() != p.warehouse.casefold(),
                "Batch already exists here",
            )
            check(
                l["expiry"] == (str(p.expiry) if p.expiry else None),
                "Batch expiry differs",
            )
    key = await emit(
        db,
        c,
        p.day,
        "lot",
        name=d["name"],
        unit=d["unit"],
        sku=d.get("sku", ""),
        hsn=d["hsn_sac"],
        **p.model_dump(exclude={"day", "qty", "cost"}),
    )
    if p.qty:
        await move(
            db,
            c,
            p.day,
            dict(id=key, qty=0, value=0, last=str(p.day)),
            p.qty,
            "Opening",
            money(p.qty * p.cost),
            reference=p.reference,
        )
    return await done(db, c, u, key, "lot")


@router.get("/barcode/{i}")
async def barcode(i: UUID, c=CID, db=DB):
    l = lots(await history(db, c, True)).get(str(i))
    check(l, "Batch unavailable")
    code = l["sku"] or str(i)[:12]
    check(
        code.isascii() and code.isprintable() and len(code) <= 50,
        "Use a short ASCII SKU",
    )
    return {
        "image": "data:image/svg+xml;base64,"
        + base64.b64encode(Code128(code, writer=SVGWriter()).render()).decode()
    }


@router.post("/move")
async def movement(p: Movement, c=CID, db=DB, u=USER):
    await guard(db, c, p.day)
    state = lots(await history(db, c, True))
    l = state.get(str(p.lot))
    check(l and p.reference, "Select a lot and provide a reason or reference")
    incoming = p.reason in ("Stock in", "Sales return")
    transfer = p.reason == "Transfer"
    key = await move(
        db,
        c,
        p.day,
        l,
        p.qty if incoming else -p.qty,
        "Transfer out" if transfer else p.reason,
        money(p.qty * p.cost) if incoming else None,
        reference=p.reference,
    )
    if transfer:
        other = state.get(str(p.target))
        check(
            other
            and other["item"] == l["item"]
            and other["batch"].casefold() == l["batch"].casefold()
            and other != l,
            "Select the same item and batch in a different warehouse",
        )
        await move(
            db,
            c,
            p.day,
            other,
            p.qty,
            "Transfer in",
            money(l["value"] * p.qty / l["qty"]),
            reference=p.reference,
        )
    return await done(db, c, u, key, "stock")


class Account(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    group: str


@router.post("/accounts")
async def add_account(p: Account, c=CID, db=DB, u=USER):
    await guard(db, c)
    name = p.name.strip()
    check(
        name
        and name.casefold() != "all"
        and p.group in GROUPS
        and name.casefold() not in {x.casefold() for x in chart(await history(db, c))},
        "Invalid or duplicate account",
    )
    return await done(
        db,
        c,
        u,
        await emit(db, c, date.today(), "account", name=name, group=p.group),
        "account",
    )


def asset_register(events):
    assets = {}
    for e in events:
        if e["kind"] != "journal":
            continue
        key = e["reference"].casefold()
        if e["dr"] == "Fixed assets":
            assets[key] = dict(
                name=e["reference"],
                day=e["day"],
                cost=D(e["amount"]),
                remaining=D(e["amount"]),
            )
        if e["cr"] == "Accumulated depreciation":
            assets[key]["remaining"] -= D(e["amount"])
    return assets


class Journal(Form):
    mode: Literal["Journal", "Opening", "Contra", "Asset", "Depreciation"]
    dr: str
    cr: str
    amount: D = Field(gt=0, max_digits=14, decimal_places=2)
    token: UUID


@router.post("/journal")
async def journal(p: Journal, c=CID, u=USER, db=DB):
    await guard(db, c, p.day)
    ev = await history(db, c)
    ac = chart(ev)
    check(
        p.reference
        and p.day <= date.today()
        and p.dr in ac
        and p.cr in ac
        and p.dr != p.cr,
        "Provide a reference, valid date and different accounts",
    )
    check(not any(e.get("token") == str(p.token) for e in ev), "Already posted")
    check("Inventory" not in (p.dr, p.cr), "Use stock movements for Inventory")
    if p.mode == "Contra":
        check({p.dr, p.cr} == {"Cash", "Bank"}, "Use cash and bank")
    if p.mode == "Opening":
        check(
            all(ac[a] not in ("Income", "Expense") for a in [p.dr, p.cr]),
            "Use balance sheet accounts",
        )
    if p.mode == "Asset":
        check(
            p.dr == "Fixed assets" and p.cr in ("Cash", "Bank", "Payables"),
            "Check asset accounts",
        )
    if p.mode == "Depreciation":
        check(
            (p.dr, p.cr) == ("Depreciation", "Accumulated depreciation"),
            "Check depreciation accounts",
        )
    if {"Fixed assets", "Accumulated depreciation"} & {p.dr, p.cr}:
        check(
            p.dr != "Accumulated depreciation"
            and (p.cr != "Accumulated depreciation" or p.mode == "Depreciation"),
            "Use depreciation mode",
        )
        check(p.cr != "Fixed assets", "Use the asset register for fixed assets")
        records = asset_register(ev)
        if p.dr == "Fixed assets":
            check(
                p.mode in ("Asset", "Opening")
                and p.reference.casefold() not in records,
                "Use Asset or Opening with a unique asset reference",
            )
        else:
            asset = records.get(p.reference.casefold())
            check(
                asset
                and asset["day"] <= p.day.isoformat()
                and p.amount <= asset["remaining"],
                "Choose an existing asset and check available carrying value",
            )
    key = await emit(db, c, p.day, "journal", **p.model_dump(exclude={"day"}))
    return await done(db, c, u, key, "journal")


@router.post("/close")
async def close(p: Form, c=CID, db=DB, u=USER):
    await guard(db, c, p.day)
    check(
        (p.day.month, p.day.day) == (3, 31)
        and p.day < date.today()
        and p.reference == "CLOSE",
        "Type CLOSE and choose a past 31 March",
    )
    check(
        await query(
            db,
            "SELECT 1 FROM company_memberships WHERE company_id=:c AND user_id=:u AND role='owner'",
            c=c,
            u=u.id,
        ),
        "Owner only",
        403,
    )
    return await done(db, c, u, await emit(db, c, p.day, "close"), "close")


@router.get("")
async def summary(start: date = date.min, end: date | None = None, c=CID, db=DB):
    end = end or date.today()
    check(start <= end, "Invalid period")
    await guard(db, c)
    ev = await history(db, c)
    ac = chart(ev)
    entries = await ledger(db, c, ev)
    return dict(
        accounts=ac,
        register=list(asset_register(ev).values()),
        closed=max((e["day"] for e in ev if e["kind"] == "close"), default=None),
        lots=list(lots(ev).values()),
        moves=[e for e in ev if e["kind"] == "move"],
        statement=[e for e in ev if e["kind"] == "bank"],
        bank=bankbook(entries),
        links=matches(ev),
        **reports(entries, ac, str(start), str(end)),
    )


def parse_statement(raw, xlsx):
    check(0 < len(raw) <= 2_000_000, "Maximum statement size is 2 MB")
    if xlsx:
        with zipfile.ZipFile(io.BytesIO(raw)) as z:
            check(
                sum(x.file_size for x in z.infolist()) < 12_000_000,
                "Workbook too large",
            )
        wb = load_workbook(
            io.BytesIO(raw), read_only=True, data_only=True, keep_links=False
        )
        sheet = wb.active
        check(
            (sheet.max_column or 0) <= 30 and (sheet.max_row or 0) <= 2001,
            "Use at most 2000 rows and 30 columns",
        )
        source = sheet.iter_rows(values_only=True, max_col=30)
    else:
        source = csv.reader(io.StringIO(raw.decode("utf-8-sig")))
    headers = [str(h or "").strip().lower() for h in next(source)]
    check(
        {"date", "reference"} <= set(headers)
        and ("amount" in headers or {"debit", "credit"} <= set(headers)),
        "Expected Date,Reference,Amount or Date,Reference,Debit,Credit",
    )
    results = []
    for n, row in enumerate(source, 2):
        check(n <= 2001, "Maximum 2000 rows")
        if not any(row):
            continue
        d = dict(zip(headers, row))
        day = d["date"]
        if isinstance(day, datetime):
            day = day.date()
        if not isinstance(day, date):
            day = date.fromisoformat(str(day).strip())
        ref = str(d["reference"] or "").strip()
        check(
            len(ref) <= 150 and day <= date.today(),
            f"Invalid date or reference in row {n}",
        )

        def num(k):
            v = D(str(d[k] or 0).replace(",", ""))
            check(
                v.is_finite() and abs(v) < 10**12 and money(v) == v,
                f"Invalid amount in row {n}",
            )
            return v

        if "amount" in headers:
            amount = num("amount")
        else:
            dr, cr = num("debit"), num("credit")
            check(min(dr, cr) == 0, "Use one positive debit or credit")
            amount = cr - dr
        check(amount, f"Missing amount in row {n}")
        results.append((str(day), ref, amount))
    check(results, "No transactions")
    return results


def identity(day, ref, n):
    return (day, ref.strip().casefold(), D(n))


@router.post("/statement")
async def statement(file: UploadFile, c=CID, db=DB, u=USER):
    try:
        records = parse_statement(
            await file.read(2000001), file.filename.lower().endswith(".xlsx")
        )
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(
            422, "Invalid CSV or XLSX. Use YYYY-MM-DD dates and numeric amounts."
        )
    await guard(db, c)
    ev = await history(db, c)
    known = {
        identity(e["day"], e["reference"], e["amount"])
        for e in ev
        if e["kind"] == "bank"
    }
    count = 0
    for day, ref, n in records:
        key = identity(day, ref, n)
        if key in known:
            continue
        known.add(key)
        await emit(db, c, day, "bank", reference=ref, amount=n)
        count += 1
    return await done(
        db, c, u, c, "import", imported=count, duplicates=len(records) - count
    )


class Match(BaseModel):
    mode: Literal["auto", "manual", "undo"]
    bank: str = ""
    entry: str = ""


@router.post("/match")
async def match(p: Match, c=CID, u=USER, db=DB):
    await guard(db, c)
    ev = await history(db, c)
    links = matches(ev)
    count = 0
    if p.mode == "undo":
        check(p.bank in links, "No match")
        await emit(db, c, date.today(), "undo", bank=p.bank)
        count = 1
    else:
        taken = set(links.values())
        available = {
            k: v for k, v in bankbook(await ledger(db, c, ev)).items() if k not in taken
        }
        by_key = {}
        for k, e in available.items():
            by_key.setdefault(
                identity(e["day"], e["reference"], e["signed"]), []
            ).append(k)
        pending = {
            e["id"]: e for e in ev if e["kind"] == "bank" and e["id"] not in links
        }
        if p.mode == "manual":
            check(
                p.bank in pending
                and p.entry in available
                and available[p.entry]["signed"] == D(pending[p.bank]["amount"]),
                "Choose unmatched records with the same signed amount",
            )
            await emit(db, c, date.today(), "match", bank=p.bank, entry=p.entry)
            count = 1
        else:
            for k, e in pending.items():
                ids = by_key.get(identity(e["day"], e["reference"], e["amount"]), [])
                if len(ids) == 1 and e["reference"]:
                    await emit(db, c, date.today(), "match", bank=k, entry=ids[0])
                    count += 1
    return await done(db, c, u, c, p.mode, changed=count)


@router.get("/overview")
async def overview(c=CID, db=DB):
    await guard(db, c)
    ev = await history(db, c)
    data = await ledger(db, c, ev)
    now = date.today()
    fy = date(now.year - int(now.month < 4), 4, 1)
    r = reports(data, chart(ev), str(fy), str(now))
    items = lots(ev).values()
    return dict(
        net=r["profit"],
        stock=r["balances"]["Inventory"],
        low=sum(l["qty"] <= D(l["minimum"]) for l in items),
        pending=sum(e["kind"] == "bank" for e in ev) - len(matches(ev)),
    )
