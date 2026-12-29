"""Company billing workspace. Documents are kept outside the GST register until issued."""

from app.services import books
from app.services.financial_year import financial_year_for_date
from datetime import date, timedelta, datetime, timezone
from uuid import UUID, uuid4
from decimal import Decimal
from typing import Literal
from calendar import monthrange
import json
from fastapi import Body, APIRouter, Depends, HTTPException
from fastapi.encoders import jsonable_encoder
from pydantic import (
    BaseModel,
    Field,
    EmailStr,
    TypeAdapter,
    ValidationError,
    ConfigDict,
)
from sqlalchemy import select, text
from sqlalchemy.orm import selectinload
from sqlalchemy.exc import IntegrityError
from app.core.database import get_db
from app.core.deps import get_current_active_company_id, get_current_user
from app.models.company import Company, CompanyMembership
from app.models.invoice import Invoice, InvoiceStatus, InvoiceDirection
from app.schemas.invoice import InvoiceCreate, InvoiceResponse, InvoiceListItem
from app.services.audit_service import record_audit_event
from app.services.gst_calculator import (
    calculate_invoice,
    LineItemInput,
    determine_supply_type,
    GSTCalculationError,
    ALLOWED_GST_RATES,
)
from app.services.gstin_validator import (
    require_valid_gstin,
    GSTINValidationError,
    STATE_CODE_MAP,
)
from app.api.v1.invoices import persist_invoice

router = APIRouter(prefix="/business", tags=["Business"])
DB = Depends(get_db)
CID = Depends(get_current_active_company_id)
USER = Depends(get_current_user)


def check(ok, msg="Invalid operation", code=422):
    if not ok:
        raise HTTPException(code, msg)


async def query(db, sql, **params):
    return [dict(r) for r in (await db.execute(text(sql), params)).mappings()]


async def audit(db, c, u, k, i, a, meta=None):
    await record_audit_event(
        db,
        company_id=c,
        user_id=u.id,
        action=k + "." + a,
        entity_type=k,
        entity_id=str(i),
        metadata=meta,
    )


async def read(db, c, i, k=None, lock=True):
    rows = await query(
        db,
        "SELECT * FROM business_records WHERE company_id=:c AND id=:i"
        + (" FOR UPDATE" if lock else ""),
        c=c,
        i=i,
    )
    check(rows and (not k or rows[0]["kind"] == k), "Record not found", 404)
    return rows[0]


async def write(db, c, u, k, data, state, i=None, action="saved"):
    args = dict(c=c, i=i or uuid4(), k=k, d=json.dumps(jsonable_encoder(data)), s=state)
    try:
        if i:
            await db.execute(
                text(
                    "UPDATE business_records SET state=:s,data=cast(:d as jsonb),updated_at=now() WHERE id=:i AND company_id=:c AND kind=:k"
                ),
                args,
            )
        else:
            await db.execute(
                text(
                    "INSERT INTO business_records(id,company_id,kind,data,state) VALUES(:i,:c,:k,cast(:d as jsonb),:s)"
                ),
                args,
            )
    except IntegrityError:
        raise HTTPException(409, "This code or setting already exists.")
    await audit(db, c, u, k, args["i"], action, {"state": state})
    return args["i"]


class Form(BaseModel):
    model_config = ConfigDict(
        extra="forbid", str_strip_whitespace=True, str_max_length=1500
    )
    name: str = Field(min_length=1, max_length=160)


class Contact(Form):
    tags: str = Field(default="",max_length=150)
    type: Literal["Business", "Individual"] = "Business"
    company: str = ""
    email: str = ""
    phone: str = ""
    gstin: str = ""
    pan: str = ""
    state: str
    address: str = ""
    shipping: str = ""
    terms: int = Field(ge=0, le=3650, default=30)
    currency: Literal["INR"] = "INR"
    portal: bool = False


class Item(Form):
    category: str = Field(default="",max_length=80)
    sku: str = ""
    type: Literal["Goods", "Services"]
    description: str = ""
    unit: str = Field(min_length=1, max_length=10)
    hsn_sac: str = Field(pattern=r"^\d{4,8}$")
    rate: Decimal = Field(ge=0, max_digits=12, decimal_places=2)
    gst_rate: Decimal


class Project(Form):
    deadline: date | None = None
    contact: UUID
    budget: Decimal = Field(ge=0)
    staff: str = ""
    description: str = ""


class Task(Form):
    project: UUID
    staff: str = Field(min_length=1,max_length=100)
    due: date
    progress: Literal["Pending","In progress","Completed"]

class Entry(Form):
    contact: UUID | None = None
    project: UUID | None = None
    day: date
    billable: bool = False
    description: str = ""


class Expense(Entry):
    category: str = Field(min_length=1)
    amount: Decimal = Field(gt=0, decimal_places=2, max_digits=12)
    tax: Decimal = Field(ge=0, decimal_places=2)
    method: str
    reference: str = ""
    receipt: str = Field(default="", max_length=1500000)


class Time(Entry):
    hours: Decimal = Field(gt=0, le=24, decimal_places=3)
    rate: Decimal = Field(ge=0, decimal_places=2, max_digits=10)
    staff: str = Field(min_length=1)


class Brand(Form):
    paper: Literal["A4","A5","Letter","Legal","80mm","58mm"] = "A4"
    upi: str = Field(default="", max_length=100, pattern=r"^([a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9][a-zA-Z0-9.-]{1,34})?$")
    mcc: str = Field(default="", pattern=r"^([0-9]{4})?$")
    accent: Literal["Plum","Slate","Teal"] = "Plum"
    note_label: str = Field(default="",max_length=48)
    note_value: str = Field(default="",max_length=160)
    footer: str = ""
    terms: str = ""
    layout: Literal["Classic", "Compact", "Serif"]
    logo: str = Field(default="", max_length=700000)


class Schedule(Form):
    invoice: UUID
    start: date
    end: date
    frequency: Literal["Once", "Weekly", "Monthly", "Quarterly", "Yearly"]


forms = {
    "tasks": Task,
    "customers": Contact,
    "vendors": Contact,
    "items": Item,
    "projects": Project,
    "expenses": Expense,
    "time": Time,
    "branding": Brand,
    "recurring": Schedule,
}


async def getbill(db, c, i, lock=False):
    stmt = (
        select(Invoice)
        .where(Invoice.company_id == c, Invoice.id == i)
        .options(selectinload(Invoice.line_items))
    )
    inv = await db.scalar(stmt.with_for_update() if lock else stmt)
    check(inv is not None, "Invoice not found", 404)
    return inv


@router.get("")
async def workspace(c=CID, u=USER, db=DB):
    role = await db.scalar(
        select(CompanyMembership.role).where(
            CompanyMembership.company_id == c, CompanyMembership.user_id == u.id
        )
    )
    records = await query(
        db,
        """SELECT id,kind,state,created_at,data-'receipt' AS data,coalesce(data->>'receipt','')<>'' AS has_receipt FROM business_records WHERE company_id=:c ORDER BY created_at DESC""",
        c=c,
    )
    bills = (
        await db.scalars(
            select(Invoice)
            .where(Invoice.company_id == c)
            .order_by(Invoice.invoice_date.desc())
        )
    ).all()
    transactions = await query(
        db,
        "SELECT * FROM settlements WHERE company_id=:c ORDER BY created_at DESC",
        c=c,
    )
    return dict(
        role=role,
        records=records,
        invoices=[InvoiceListItem.model_validate(b) for b in bills],
        ledger=transactions,
    )


@router.post("/records/{kind}")
async def save(kind: str, data: dict, id: UUID | None = None, c=CID, u=USER, db=DB):
    check(kind in forms)
    await books.guard(db,c)
    old = await read(db, c, id, kind) if id else None
    if old:
        check(old["state"] == "Active" and kind != "recurring", "This record is locked")
    try:
        obj = forms[kind].model_validate(data)
        if isinstance(obj,Task):
            await read(db,c,obj.project,"projects")
        if isinstance(obj, Contact):
            check(obj.state in STATE_CODE_MAP, "Select a state")
            if obj.email:
                obj.email = str(
                    TypeAdapter(EmailStr).validate_python(obj.email)
                ).lower()
            check(
                not obj.portal or (kind == "customers" and obj.email),
                "Portal access requires a customer email",
            )
            if old and old["data"].get("portal") and obj.email != old["data"]["email"]:
                raise HTTPException(
                    409, "Disable portal access before changing the email"
                )
            if obj.gstin:
                obj.gstin = require_valid_gstin(obj.gstin.upper(), field_name="GSTIN")
                check(obj.gstin[:2] == obj.state, "State and GSTIN do not match")
    except (ValidationError, GSTINValidationError) as e:
        raise HTTPException(422, str(e)[:300])
    if kind=="expenses":
        await books.guard(db,c,obj.day)
        if old:
            await books.guard(db,c,old["data"]["day"])
            check(str(id) not in books.matches(await books.history(db,c)).values(),"Undo bank match first")
    if old and kind=="items" and any(l["item"]==str(id) for l in books.lots(await books.history(db,c,True)).values()):
        check(all(old["data"].get(k)==getattr(obj,k) for k in ("name","unit","type","sku","hsn_sac")),"Tracked stock identity cannot be changed")
    if old and kind == "expenses" and "receipt" not in data:
        obj.receipt = old["data"].get("receipt", "")
    if isinstance(obj, Item):
        check(obj.gst_rate in ALLOWED_GST_RATES, "Unsupported GST rate")
    if isinstance(obj, Brand) and any(getattr(obj, key) != (old["data"].get(key, "") if old else "") for key in ("upi", "mcc")):
        role = await db.scalar(select(CompanyMembership.role).where(
            CompanyMembership.company_id == c, CompanyMembership.user_id == u.id))
        check(role == "owner", "Only the owner can change UPI payment settings", 403)
    if isinstance(obj, (Expense, Brand)):
        import re

        image = getattr(obj, "receipt", "") or getattr(obj, "logo", "")
        check(
            not image
            or re.fullmatch(r"data:image/(jpeg|png);base64,[a-zA-Z0-9+/=]+", image),
            "Use a small PNG or JPEG",
        )
    if isinstance(obj, (Project, Entry)):
        if obj.contact:
            await read(db, c, obj.contact, "customers")
        if isinstance(obj, Entry) and obj.project:
            project = await read(db, c, obj.project, "projects")
            check(
                str(obj.contact) == project["data"]["contact"],
                "Select the project customer",
            )
        if isinstance(obj, Entry) and obj.billable:
            check(obj.contact, "Choose a customer for billable work")
    if isinstance(obj, Schedule):
        b = await getbill(db, c, obj.invoice)
        check(
            b.direction.value == "sales"
            and b.status != InvoiceStatus.CANCELLED
            and obj.start <= obj.end,
            "Use an active sales invoice and a valid date range",
        )
    payload = obj.model_dump(mode="json")
    if kind == "recurring":
        payload["next"] = payload["start"]
    i = await write(db, c, u, kind, payload, "Active", id)
    await db.commit()
    return {"id": i}


@router.delete("/records/{i}")
async def remove(i: UUID, c=CID, u=USER, db=DB):
    await books.guard(db,c)
    check(not any(l["item"]==str(i) for l in books.lots(await books.history(db,c,True)).values()),"Item has stock history")
    r = await read(db, c, i)
    check(
        r["kind"] in ["customers", "vendors", "items", "projects", "drafts","tasks"]
        and r["state"] in ("Active", "Draft"),
        "Cannot remove this record",
    )
    linked = await db.scalar(
        text(
            """SELECT EXISTS (SELECT FROM business_records WHERE company_id=:c AND (data->>'contact'=:key OR data->>'project'=:key OR data->'details'->>'contact'=:key OR data->'details'->>'project'=:key OR data->'details'->'items' ? :key)) OR EXISTS (SELECT FROM invoices WHERE company_id=:c AND (billing->>'contact'=:key OR billing->>'project'=:key OR billing->'items' ? :key))"""
        ),
        {"c": c, "key": str(i)},
    )
    check(not linked, "This entry has linked transactions", 409)
    await db.execute(
        text("DELETE FROM business_records WHERE id=:i AND company_id=:c"),
        {"i": i, "c": c},
    )
    await audit(db, c, u, r["kind"], i, "removed")
    await db.commit()
    return {"ok": True}


class Details(BaseModel):
    contact: UUID | None = None
    due: date | None = None
    reference: str = Field(default="", max_length=100)
    terms: str = Field(default="", max_length=2000)
    items: list[UUID] = Field(default_factory=list, max_length=500)
    project: UUID | None = None
    auto_remind: bool = False


class Document(BaseModel):
    advance_percent: Decimal = Field(default=Decimal(0), ge=0, le=100, decimal_places=2)
    kind: Literal["drafts", "proformas", "quotes", "orders", "challans", "issue"]
    invoice: InvoiceCreate
    details: Details
    id: UUID | None = None
    source: UUID | None = None


@router.post("/documents")
async def document(form: Document, c=CID, u=USER, db=DB):
    await books.guard(db,c)
    p = form.invoice
    k = form.kind
    d = form.details.model_dump(mode="json")
    check(
        p.party_name.strip() and all(x.description.strip() for x in p.line_items),
        "Provide party and item descriptions",
    )
    if d["due"]:
        check(form.details.due >= p.invoice_date, "Due date precedes document date")
    if form.details.contact:
        r = await read(
            db,
            c,
            form.details.contact,
            "customers" if p.direction.value == "sales" else "vendors",
        )
        check(
            r["data"]["name"] == p.party_name
            and (p.party_gstin or "") == r["data"]["gstin"],
            "Contact details changed. Reselect the contact.",
        )
    if form.details.auto_remind:
        check(
            form.details.due
            and form.details.contact
            and r["data"].get("portal")
            and p.direction.value == "sales"
            and k == "issue",
            "Automatic reminders require a due date and a portal-enabled sales customer",
        )
        check(
            account_mail.enabled(), "Configure SMTP before enabling automatic reminders"
        )
    if form.details.project:
        pr = await read(db, c, form.details.project, "projects")
        check(pr["data"]["contact"] == d["contact"], "Project customer mismatch")
    for item in set(form.details.items):
        await read(db, c, item, "items")
    if k in ("quotes", "proformas", "challans", "orders"):
        check(
            d["contact"] and ((p.direction.value == "purchase") == (k == "orders")),
            "Select a matching saved customer or vendor",
        )
    if form.id:
        old = await read(db, c, form.id, k)
        check(old["state"] == "Draft", "Only drafts can be edited")
    extra = {}
    quote = None
    if k == "proformas":
        fy = financial_year_for_date(p.invoice_date)
        if form.id:
            previous = old["data"]
            check(not form.source, "Cannot replace the source quotation")
            check(previous["number"].startswith(f"PI/{fy}/"), "Keep the original financial year")
            number = previous["number"]
            quote_id = previous.get("quote_id")
        else:
            # The company lock serializes allocation. Proformas are never deleted.
            count = await db.scalar(text(
                "SELECT count(*) FROM business_records WHERE company_id=:c AND kind='proformas' AND data->>'number' LIKE :prefix"
            ), {"c": c, "prefix": f"PI/{fy}/%"})
            number = f"PI/{fy}/{count+1:05d}"
            quote_id = form.source
        if quote_id:
            quote = await read(db,c,UUID(str(quote_id)),"quotes")
            q = quote["data"]
            check(quote["state"]=="Accepted" and q.get("proforma_id")==(
                str(form.id) if form.id else None), "Quotation unavailable or already converted",409)
            original = InvoiceCreate.model_validate(q["invoice"])
            check(q["details"]["contact"]==d["contact"] and original.line_items==p.line_items
                  and original.party_state_code==p.party_state_code and original.is_export==p.is_export
                  and original.is_lut_export==p.is_lut_export, "Keep the accepted quotation customer, lines and tax treatment")
        extra = dict(number=number, quote_id=str(quote_id) if quote_id else None,
                     advance_percent=str(form.advance_percent), advances=[])
    if k == "issue":
        check(not form.id)
        source = await read(db, c, form.source) if form.source else None
        if source:
            sk = source["kind"]
            check(
                source["state"]
                in {
                    "quotes": ["Accepted"],
                    "proformas": ["Sent"],
                    "orders": ["Received"],
                    "challans": ["Delivered"],
                    "drafts": ["Draft"],
                    "time": ["Approved"],
                    "expenses": ["Active"],
                }.get(sk, []),
                "Already invoiced or awaiting approval",
                409,
            )
            sd = source["data"]
            if sk=="quotes":
                check(not sd.get("proforma_id"),"Convert the linked proforma instead",409)
            if sk=="proformas":
                check(p.invoice_date.isoformat()>=sd["invoice"]["invoice_date"], "Invoice cannot precede proforma")
                check(all(a["posted"]<=p.invoice_date.isoformat() for a in sd["advances"]), "Invoice cannot precede advance")
                d["proforma_number"]=sd["number"]
            if sk in ("time", "expenses"):
                check(
                    sd["billable"]
                    and sd["contact"] == d["contact"]
                    and p.direction.value == "sales",
                    "Billable customer mismatch",
                )
            else:
                check(
                    sd["details"]["contact"] == d["contact"]
                    and sd["invoice"]["direction"] == p.direction.value,
                    "Document customer mismatch",
                )
                if sk != "drafts":
                    original = InvoiceCreate.model_validate(sd["invoice"])
                    check(
                        p.line_items == original.line_items
                        and p.party_state_code == original.party_state_code
                        and p.is_export == original.is_export
                        and p.is_lut_export == original.is_lut_export,
                        "Lines or tax treatment changed. Create a revised document.",
                    )
            d["source"] = str(form.source)
        inv = await persist_invoice(p, c, u, db, commit=False)
        inv.billing = d
        if source and sk=="proformas":
            check(inv.grand_total==Decimal(sd["total"]), "Total changed. Check the tax settings.")
            paid=Decimal(0)
            for a in sd["advances"]:
                await db.execute(text("""
                    INSERT INTO settlements(id,company_id,invoice_id,kind,amount,method,reference,posted)
                    VALUES (:id,:c,:i,'Payment',:amount,:method,:ref,:day)
                """),dict(id=UUID(a["id"]),c=c,i=inv.id,amount=Decimal(a["amount"]),
                          method=a["method"],ref=a["reference"],day=date.fromisoformat(a["posted"])))
                paid+=Decimal(a["amount"])
            if paid:
                inv.payment_status="paid" if paid==inv.grand_total else "partial"
            if sd["quote_id"]:
                qid=UUID(sd["quote_id"])
                qr=await read(db,c,qid,"quotes")
                await write(db,c,u,"quotes",{**qr["data"],"invoice_id":str(inv.id)},"Invoiced",qid,"converted")
        if source:
            await write(
                db,
                c,
                u,
                sk,
                {**sd, "invoice_id": str(inv.id)},
                "Invoiced",
                form.source,
                "converted",
            )
        i = inv.id
    else:
        company = await db.get(Company, c)
        try:
            calc = calculate_invoice(
                [
                    LineItemInput(x.quantity, x.rate, x.discount_percent, x.gst_rate)
                    for x in p.line_items
                ],
                determine_supply_type(
                    company.state_code, p.party_state_code, p.is_export
                ),
                p.is_lut_export,
            )
        except GSTCalculationError as e:
            raise HTTPException(422, str(e))
        if k=="proformas":
            check(calc.grand_total>0,"Proforma amount must be positive")
            extra.update(cgst=str(calc.total_cgst),sgst=str(calc.total_sgst),igst=str(calc.total_igst),
                         rounding=str(calc.round_off), amounts=[str(x.taxable_value) for x in calc.line_results],
                         requested=str(books.money(calc.grand_total*form.advance_percent/100)))
        i = await write(
            db,
            c,
            u,
            k,
            dict(
                **extra,
                invoice=p.model_dump(mode="json"),
                details=d,
                total=str(calc.grand_total),
                taxable=str(calc.subtotal_taxable_value),
            ),
            "Draft",
            form.id,
        )
        if quote and not form.id:
            await write(db,c,u,"quotes",{**q,"proforma_id":str(i)},"Accepted",quote["id"],"proforma linked")
    await db.commit()
    return {"id": i}


transitions = {
    "proformas": {"Draft":["Sent"]},
    "quotes": {"Draft": ["Sent"], "Sent": ["Accepted", "Declined", "Expired"]},
    "orders": {"Draft": ["Ordered"], "Ordered": ["Received"]},
    "challans": {"Draft": ["Dispatched"], "Dispatched": ["Delivered"]},
    "time": {"Active": ["Approved", "Rejected"]},
    "recurring": {"Active": ["Paused", "Stopped"], "Paused": ["Active", "Stopped"]},
}


async def change(db, c, u, r, state):
    check(
        state in transitions.get(r["kind"], {}).get(r["state"], []),
        "Status has changed. Refresh and retry.",
        409,
    )
    if r["kind"] == "quotes" and state == "Accepted":
        due = r["data"]["details"]["due"]
        check(not due or due >= date.today().isoformat(), "This quote has expired")
    await write(db, c, u, r["kind"], r["data"], state, r["id"], "status")
    await db.commit()
    return {"state": state}


@router.post("/records/{i}/{state}")
async def transition(i: UUID, state: str, c=CID, u=USER, db=DB):
    return await change(db, c, u, await read(db, c, i), state)


class PayPalLink(BaseModel):
    url: str = Field(max_length=160, pattern=r"^(https://(www\.)?paypal\.com/ncp/payment/[A-Za-z0-9_-]{6,80})?$")
    balance: Decimal = Field(gt=0, decimal_places=2, max_digits=14)


@router.post("/paypal/{i}")
async def paypal_link(i: UUID, p: PayPalLink, c=CID, u=USER, db=DB):
    role = await db.scalar(select(CompanyMembership.role).where(
        CompanyMembership.company_id == c, CompanyMembership.user_id == u.id))
    check(role == "owner", "Only the owner can change a PayPal link", 403)
    inv = await getbill(db, c, i, True)
    check(inv.direction.value == "sales" and inv.supply_type.value == "export"
          and inv.status in (InvoiceStatus.PENDING, InvoiceStatus.FINALIZED),
          "Use an active export sales invoice")
    applied = await db.scalar(text("""
        SELECT COALESCE(SUM(CASE WHEN kind IN ('Payment','Credit') THEN amount
          WHEN kind='Refund' THEN -amount ELSE 0 END),0) FROM settlements
        WHERE company_id=:c AND invoice_id=:i"""), {"c":c,"i":i})
    check(inv.grand_total - applied == p.balance, "Balance changed. Refresh the invoice first.", 409)
    meta = dict(inv.billing or {})
    if p.url:
        meta["paypal_url"] = p.url
    else:
        meta.pop("paypal_url", None)
    inv.billing = meta
    await audit(db,c,u,"invoice",i,"paypal_link_saved" if p.url else "paypal_link_removed")
    await db.commit()
    return {"ok":True}


class Payment(BaseModel):
    id: UUID
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    kind: Literal["Payment", "Credit", "Refund", "Credit refund"]
    method: Literal[
        "UPI",
        "Bank transfer",
        "Cash",
        "Credit card",
        "Debit card",
        "Net banking",
        "Cheque",
        "Gateway",
        "PayPal",
    ]
    reference: str = Field(default="", max_length=200)
    posted: date


@router.post("/settle/{i}")
async def settle(i: UUID, p: Payment, c=CID, u=USER, db=DB):
    await books.guard(db,c,p.posted)
    inv = await getbill(db, c, i, True)
    check(inv.status not in (InvoiceStatus.DRAFT,InvoiceStatus.CANCELLED), "Draft and cancelled invoices cannot be settled")
    check(
        date.fromisoformat(inv.invoice_date) <= p.posted <= date.today(),
        "Use a date between the invoice date and today",
    )
    check(p.kind == "Payment" or p.reference.strip(), "A reason is required")
    if p.method == "PayPal":
        check(inv.supply_type.value=="export" and inv.direction.value=="sales" and p.kind!="Credit",
              "Use PayPal only for international sales payments or refunds")
        check(p.reference.strip(), "Enter the PayPal transaction ID")
    if p.method in ("UPI","PayPal") and p.kind=="Payment" and p.reference.strip():
        prior = await db.scalar(text("""
            SELECT id FROM settlements WHERE company_id=:c AND invoice_id=:i
            AND kind='Payment' AND method=:method
            AND lower(trim(reference))=lower(trim(:ref)) LIMIT 1"""),
            {"i":i,"c":c,"method":p.method,"ref":p.reference})
        check(not prior,"This payment reference has already been recorded for this invoice.",409)
    rows = await query(
        db,
        "SELECT kind,amount FROM settlements WHERE invoice_id=:i AND company_id=:c",
        i=i,
        c=c,
    )
    paid = sum(
        r["amount"] * (1 if r["kind"] == "Payment" else -1)
        for r in rows
        if r["kind"] != "Credit"
    )
    credit = sum(r["amount"] for r in rows if r["kind"] in ("Credit", "Credit refund"))
    if p.kind in ("Refund", "Credit refund"):
        check(p.amount <= paid, "Refund exceeds net payments")
        paid -= p.amount
    else:
        check(
            p.amount <= inv.grand_total - paid - credit,
            "Amount exceeds outstanding balance",
        )
        if p.kind == "Payment":
            paid += p.amount
    if p.kind in ("Credit", "Credit refund"):
        credit += p.amount
    try:
        await db.execute(
            text(
                "INSERT INTO settlements(id,company_id,invoice_id,kind,amount,method,reference,posted) VALUES(:id,:c,:i,:kind,:amount,:method,:reference,:posted)"
            ),
            dict(c=c, i=i, **p.model_dump()),
        )
    except IntegrityError:
        raise HTTPException(409, "Payment already submitted")
    if "paypal_url" in (inv.billing or {}):
        inv.billing = {k:v for k,v in inv.billing.items() if k!="paypal_url"}
    balance = inv.grand_total - paid - credit
    inv.payment_status = (
        ("settled" if credit else "paid")
        if not balance
        else ("partial" if paid or credit else "unpaid")
    )
    await audit(
        db,
        c,
        u,
        "invoice",
        i,
        p.kind.lower().replace(" ", "_"),
        {"amount": str(p.amount), "entry": str(p.id)},
    )
    await db.commit()
    return {"balance": str(balance)}


from app.services import account_mail
from app.core.config import settings
from email.message import EmailMessage
from starlette.concurrency import run_in_threadpool


async def send_notice(recipient, subject, body):
    check(account_mail.enabled(), "Set up SMTP before sending email.", 503)
    msg = EmailMessage()
    msg["To"] = recipient
    msg["From"] = settings.SMTP_FROM
    msg["Subject"] = subject
    msg.set_content(body)
    check(
        await run_in_threadpool(account_mail.send_message, msg),
        "Delivery failed. Check SMTP settings.",
        502,
    )


@router.post("/send/{i}")
async def send_invoice(i: UUID, reminder: bool = False, c=CID, u=USER, db=DB):
    return await dispatch(db, c, u, i, reminder)


async def dispatch(db, c, u, i, reminder, automatic=False):
    b = await getbill(db, c, i, True)
    check(
        b.status != InvoiceStatus.CANCELLED
        and b.billing.get("contact")
        and b.direction.value == "sales",
        "Use an active sales invoice linked to a customer",
    )
    contact = (await read(db, c, UUID(b.billing["contact"]), "customers", False))[
        "data"
    ]
    check(
        contact.get("portal") and contact.get("email"),
        "Enable customer portal access first",
    )
    if automatic:
        check(
            b.billing.get("auto_remind")
            and b.billing.get("due")
            and b.billing["due"] < date.today().isoformat()
            and not b.billing.get("reminded"),
            "Reminder not due",
        )
    if reminder:
        check(b.payment_status not in ("paid", "settled"), "Already settled")
    company = await db.get(Company, c)
    await send_notice(
        contact["email"],
        ("Reminder for " if reminder else "") + "Invoice " + b.invoice_number,
        f"{company.legal_name}\nInvoice total INR {b.grand_total}\nSign in with your verified email to view the invoice and current balance:\n{settings.FRONTEND_ORIGIN.rstrip('/')}/portal?invoice={b.id}",
    )
    b.billing = {
        **b.billing,
        "sent": date.today().isoformat(),
        **({"reminded": date.today().isoformat()} if reminder else {}),
    }
    await audit(db, c, u, "invoice", i, "reminded" if reminder else "sent")
    await db.commit()
    return {"ok": True}


async def links(db, u):
    check(u.is_email_verified, "Verify your email to access customer documents.", 403)
    return await query(
        db,
        """SELECT b.id,b.company_id,c.legal_name,c.gstin,c.city FROM business_records b JOIN companies c ON c.id=b.company_id WHERE c.is_active AND b.kind='customers' AND b.data->>'portal'='true' AND lower(b.data->>'email')=:email""",
        email=u.email.lower(),
    )


@router.get("/portal")
async def portal(u=USER, db=DB):
    result = []
    for a in await links(db, u):
        c = a["company_id"]
        key = str(a["id"])
        docs = await query(
            db,
            """SELECT id,kind,state,data FROM business_records WHERE company_id=:c AND
  ((kind='quotes' AND state!='Draft' AND data->'details'->>'contact'=:key) OR (kind in ('time','messages') AND data->>'contact'=:key)) ORDER BY created_at DESC""",
            c=c,
            key=key,
        )
        for doc in docs:
            data = doc["data"]
            if doc["kind"] == "quotes":
                data["invoice"].pop("bill_id", None)
                data["details"].pop("items", None)
            if doc["kind"] == "time":
                doc["data"] = {k: data[k] for k in ("name", "hours", "day", "billable")}
        bills = (
            await db.scalars(
                select(Invoice)
                .options(selectinload(Invoice.line_items))
                .where(
                    Invoice.company_id == c,
                    Invoice.billing["contact"].astext == key,
                    Invoice.status != InvoiceStatus.DRAFT,
                    Invoice.direction == InvoiceDirection.SALES,
                )
            )
        ).all()
        ledger = await query(
            db,
            """SELECT s.id,s.invoice_id,s.posted,s.method,s.kind,s.amount FROM settlements s JOIN invoices i ON i.id=s.invoice_id WHERE i.company_id=:c AND i.direction='SALES' AND i.billing->>'contact'=:key""",
            c=c,
            key=key,
        )
        result.append(
            dict(
                **a,
                brand=await db.scalar(text("SELECT data FROM business_records WHERE company_id=:c AND kind='branding' AND state='Active' ORDER BY created_at DESC LIMIT 1"), {"c":c}),
                docs=docs,
                invoices=[
                    InvoiceResponse.model_validate(b).model_dump(
                        exclude={"bill_image_url"}
                    )
                    for b in bills
                ],
                ledger=ledger,
            )
        )
    return result


@router.post("/portal/{contact}/{i}/{action}")
async def portal_action(
    contact: UUID,
    i: UUID,
    action: Literal["Accepted", "Declined", "Approved", "Viewed", "Message", "Review"],
    message: str = Body("", embed=True),
    u=USER,
    db=DB,
):
    a = next((x for x in await links(db, u) if x["id"] == contact), None)
    check(a, "Portal access denied", 403)
    c = a["company_id"]
    if action in ("Message", "Review"):
        check(
            message.strip() and len(message) <= 1000,
            "Enter a message of up to 1000 characters",
        )
        await write(
            db,
            c,
            u,
            "messages",
            dict(contact=str(contact), name=message, author="Customer"),
            action,
        )
    elif action == "Viewed":
        b = await getbill(db, c, i, True)
        check(
            b.billing.get("contact") == str(contact) and b.direction.value == "sales",
            "Access denied",
            403,
        )
        if not b.billing.get("viewed"):
            b.billing = {**b.billing, "viewed": date.today().isoformat()}
            await audit(db, c, u, "invoice", i, "viewed")
    else:
        r = await read(db, c, i, "time" if action == "Approved" else "quotes")
        check(
            r["data"].get("details", r["data"]).get("contact") == str(contact),
            "Access denied",
            403,
        )
        return await change(db, c, u, r, action)
    await db.commit()
    return {"ok": True}


class Message(Form):
    contact: UUID


@router.post("/reply")
async def reply(msg: Message, c=CID, u=USER, db=DB):
    await read(db, c, msg.contact, "customers")
    await write(
        db,
        c,
        u,
        "messages",
        dict(contact=str(msg.contact), name=msg.name, author="Business"),
        "Message",
    )
    await db.commit()
    return {"ok": True}


def advance(day, frequency, anchor):
    if frequency == "Weekly":
        return day + timedelta(days=7)
    if frequency == "Once":
        return None
    month = day.month - 1 + {"Monthly": 1, "Quarterly": 3, "Yearly": 12}[frequency]
    year = day.year + month // 12
    month = month % 12 + 1
    return date(year, month, min(anchor.day, monthrange(year, month)[1]))


async def run_schedule(db, c, u, i):
    r = await read(db, c, i, "recurring")
    d = r["data"]
    check(d["next"], "Already completed", 409)
    day = date.fromisoformat(d["next"])
    check(r["state"] == "Active" and day <= date.today(), "Not due yet", 409)
    b = await getbill(db, c, UUID(d["invoice"]))
    check(b.status != InvoiceStatus.CANCELLED, "Original invoice cancelled")
    params = InvoiceResponse.model_validate(b).model_dump()
    params.update(invoice_date=day, is_export=b.supply_type.value == "export")
    inv = await persist_invoice(
        InvoiceCreate.model_validate(params), c, u, db, commit=False
    )
    meta = {
        k: v
        for k, v in b.billing.items()
        if k in ("contact", "terms", "items", "project")
    }
    if b.billing.get("due"):
        meta["due"] = (
            day
            + (
                date.fromisoformat(b.billing["due"])
                - date.fromisoformat(b.invoice_date)
            )
        ).isoformat()
    inv.billing = {**meta, "schedule": str(i)}
    nxt = advance(day, d["frequency"], date.fromisoformat(d["start"]))
    if nxt and nxt <= date.fromisoformat(d["end"]):
        d["next"] = nxt.isoformat()
    else:
        d["next"] = ""
    d["last"] = str(inv.id)
    await write(
        db, c, u, "recurring", d, "Active" if d["next"] else "Completed", i, "generated"
    )
    await db.commit()
    return {"id": inv.id}


@router.post("/run/{i}")
async def generate(i: UUID, c=CID, u=USER, db=DB):
    return await run_schedule(db, c, u, i)


@router.get("/receipts/{i}")
async def receipt(i: UUID, c=CID, db=DB):
    r = await read(db, c, i, "expenses", False)
    return {"image": r["data"].get("receipt", "")}


@router.get("/item-sales")
async def item_sales(c=CID, db=DB):
    return await query(
        db,
        """SELECT l.description,l.hsn_sac,l.unit,sum(l.quantity) AS qty,sum(l.taxable_value) AS taxable,sum(l.line_total) AS total
    FROM invoice_line_items l JOIN invoices i ON i.id=l.invoice_id
    WHERE i.company_id=:c AND i.direction='SALES' AND i.status!='CANCELLED'
    GROUP BY l.description,l.hsn_sac,l.unit ORDER BY total DESC""",
        c=c,
    )


@router.post("/quote-email/{i}")
async def mail_quote(i: UUID, c=CID, u=USER, db=DB):
    q = await read(db, c, i, "quotes")
    check(q["state"] in ("Draft", "Sent"), "Quote already closed")
    contact = (
        await read(db, c, UUID(q["data"]["details"]["contact"]), "customers", False)
    )["data"]
    check(
        contact["portal"] and contact["email"],
        "Enable portal access for the customer first",
    )
    company = await db.get(Company, c)
    await send_notice(
        contact["email"],
        "Quote from " + company.legal_name,
        f"Review quote {str(i)[:8]} for INR {q['data']['total']} using your verified email at {settings.FRONTEND_ORIGIN.rstrip('/')}/portal",
    )
    await write(db, c, u, "quotes", q["data"], "Sent", i, "emailed")
    await db.commit()
    return {"ok": True}


class Advance(BaseModel):
    amount: Decimal = Field(gt=0, max_digits=14, decimal_places=2)
    posted: date
    method: Literal["UPI", "Bank transfer", "Cash", "Cheque", "Credit card", "Debit card"]
    reference: str = Field(min_length=1, max_length=150)


@router.post("/proformas/{i}/advance")
async def proforma_advance(i: UUID, body: Advance, c=CID, u=USER, db=DB):
    await books.guard(db, c, body.posted)
    row = await read(db, c, i, "proformas")
    check(row["state"] == "Sent", "Only sent, unconverted proformas accept advances", 409)
    data = row["data"]
    check(date.fromisoformat(data["invoice"]["invoice_date"]) <= body.posted <= date.today(),
          "Use a date between the proforma date and today")
    ref = body.reference.strip()
    check(ref, "Enter a transaction or receipt reference")
    entries = data["advances"]
    check(not any(a["reference"].casefold() == ref.casefold() for a in entries),
          "This advance reference was already recorded", 409)
    received = sum(Decimal(a["amount"]) for a in entries)
    check(received + body.amount <= Decimal(data["total"]), "Advance exceeds the remaining amount")
    entries.append({**body.model_dump(mode="json"), "id": str(uuid4()), "reference": ref})
    await write(db, c, u, "proformas", data, "Sent", i, "advance recorded")
    await db.commit()
    return {"received": str(received + body.amount)}


@router.post("/proformas/{i}/send")
async def email_proforma(i: UUID, c=CID, u=USER, db=DB):
    await books.guard(db, c)
    row = await read(db, c, i, "proformas")
    check(row["state"] in ("Draft", "Sent"), "Already invoiced", 409)
    data = row["data"]
    details, doc = data["details"], data["invoice"]
    contact = await read(db, c, UUID(details["contact"]), "customers")
    recipient = contact["data"].get("email")
    check(recipient, "Add an email address to this customer first")
    company = await db.get(Company, c)
    lines = [
        company.legal_name, f"Proforma {data['number']} • {doc['invoice_date']}",
        "Preliminary estimate. Not a tax invoice.", doc["party_name"],
        "Valid until: " + (details["due"] or "Not specified"), "",
    ]
    for item, amount in zip(doc["line_items"], data["amounts"]):
        lines.append(f"{item['description']} | {item['quantity']} x INR {item['rate']} | "
                     f"Discount {item['discount_percent']}% | GST {item['gst_rate']}% | Taxable INR {amount}")
    received = sum(Decimal(a["amount"]) for a in data["advances"])
    lines.extend([f"{k.upper()}: INR {data[k]}" for k in ("taxable","cgst","sgst","igst","rounding","total")])
    lines.extend([f"Requested advance: INR {data['requested']}", f"Received: INR {received}", details["terms"]])
    await send_notice(recipient, "Proforma Invoice " + data["number"], "\n".join(lines))
    await write(db,c,u,"proformas",data,"Sent",i,"emailed")
    await db.commit()
    return {"message": "Proforma emailed"}
