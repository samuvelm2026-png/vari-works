from datetime import date
from typing import Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select, text

from app.api.v1.admin import require_admin
from app.api.v1.itc import compare_statement
from app.api.v1.reports import reports_summary, export_report_csv
from app.core.database import get_db
from app.core.deps import get_current_user
from app.models.company import Company, CompanyMembership
from app.models.deadline import ComplianceDeadline
from app.models.invoice import Invoice
from app.models.user import User
from app.services.compliance_service import gstr1_due_date, gstr3b_due_date
from app.services.platform_ops import FEATURES, audit, rows

router = APIRouter(tags=["platform operations"])
DB = Depends(get_db)
ADMIN = Depends(require_admin)
USER = Depends(get_current_user)
Feature = Literal["ocr", "reports", "bulk-upload", "einvoice"]
Role = Literal["owner", "accountant", "staff", "viewer", "remove"]
Form = Literal["GSTR-1", "GSTR-3B"]


def period_value(period: str = Query(pattern=r"^[0-9]{4}-(0[1-9]|1[0-2])$")):
    if not 2000 <= int(period[:4]) <= 2099:
        raise HTTPException(422, "Choose a year between 2000 and 2099")
    return period


def operator(user=USER):
    if not (user.is_admin or user.is_support):
        raise HTTPException(403, "Support or platform administrator required")
    return user


async def member(x_company_id: UUID = Header(alias="X-Company-Id"), actor=USER, db=DB):
    result = await db.scalar(
        select(CompanyMembership)
        .join(Company)
        .where(
            CompanyMembership.company_id == x_company_id,
            CompanyMembership.user_id == actor.id,
            Company.is_active,
        )
    )
    if not result:
        raise HTTPException(403, "Active company membership required")
    return result


async def company_or_404(db, cid, lock=False):
    company = await db.get(Company, cid, with_for_update=lock)
    if not company:
        raise HTTPException(404, "Company not found")
    return company


class Toggle(BaseModel):
    enabled: bool


@router.get("/admin/companies")
async def companies(actor=ADMIN, db=DB):
    companies = await rows(
        db,
        "SELECT id,legal_name AS name,gstin,is_active FROM companies ORDER BY legal_name",
    )
    members = await rows(
        db,
        """SELECT m.company_id,m.user_id,m.role,u.email,u.full_name FROM company_memberships m
        JOIN users u ON u.id=m.user_id ORDER BY u.email""",
    )
    flags = await rows(db, "SELECT * FROM company_features")
    directory = {
        c.id: {**c, "members": [], "features": dict.fromkeys(FEATURES, True)}
        for c in companies
    }
    for m in members:
        directory[m.company_id]["members"].append(dict(m))
    for f in flags:
        directory[f.company_id]["features"][f.feature] = f.enabled
    return list(directory.values())


@router.patch("/admin/companies/{cid}/features/{feature}")
async def feature(cid: UUID, feature: Feature, body: Toggle, actor=ADMIN, db=DB):
    company = await company_or_404(db, cid, True)
    await db.execute(
        text("""INSERT INTO company_features VALUES (:cid,:feature,:enabled)
        ON CONFLICT(company_id,feature) DO UPDATE SET enabled=excluded.enabled"""),
        dict(cid=cid, feature=feature, enabled=body.enabled),
    )
    await audit(
        db, actor, "Feature access", company.legal_name, f"{feature}: {body.enabled}"
    )
    await db.commit()
    return {"enabled": body.enabled}


@router.patch("/admin/customers/{uid}/support-role")
async def support_role(uid: UUID, body: Toggle, actor=ADMIN, db=DB):
    user = await db.get(User, uid, with_for_update=True)
    if not user or user.is_superuser:
        raise HTTPException(404, "Customer not found")
    user.is_support = body.enabled
    await audit(
        db, actor, "Support role", user.email, "Granted" if body.enabled else "Revoked"
    )
    await db.commit()
    return {"enabled": body.enabled}


class MemberChange(BaseModel):
    email: str
    role: Role


@router.post("/admin/companies/{cid}/membership-requests")
async def request_change(cid: UUID, body: MemberChange, actor=ADMIN, db=DB):
    company = await company_or_404(db, cid, True)
    user = await db.scalar(select(User).where(User.email == body.email.strip()))
    if not user:
        raise HTTPException(404, "Registered customer not found")
    old = await db.scalar(
        select(CompanyMembership.role).where(
            CompanyMembership.company_id == cid, CompanyMembership.user_id == user.id
        )
    )
    if old == body.role or (not old and body.role == "remove"):
        raise HTTPException(409, "No membership change requested")
    entry = await rows(
        db,
        """INSERT INTO membership_requests(company_id,target,before_role,requested_role,requested_by)
        VALUES(:cid,:uid,:old,:role,:actor) ON CONFLICT DO NOTHING RETURNING id""",
        cid=cid,
        uid=user.id,
        old=old or "none",
        role=body.role,
        actor=actor.id,
    )
    if not entry:
        raise HTTPException(409, "An approval is already pending for this member")
    await audit(
        db,
        actor,
        "Membership requested",
        company.legal_name,
        f"{user.email}: {old or 'none'} → {body.role}",
    )
    await db.commit()
    return {"id": entry[0].id}


@router.post("/workspace/approvals/{rid}")
async def decide(rid: int, body: Toggle, membership=Depends(member), actor=USER, db=DB):
    if membership.role != "owner":
        raise HTTPException(403, "Company owner required")
    cid = membership.company_id
    company = await company_or_404(db, cid, True)
    owner = await db.scalar(
        select(CompanyMembership.id).where(
            CompanyMembership.company_id == cid,
            CompanyMembership.user_id == actor.id,
            CompanyMembership.role == "owner",
        )
    )
    if not owner:
        raise HTTPException(403, "Company owner required")
    req = await rows(
        db,
        "SELECT * FROM membership_requests WHERE id=:id AND company_id=:cid AND status='Pending' FOR UPDATE",
        id=rid,
        cid=cid,
    )
    if not req:
        raise HTTPException(404, "Pending request not found")
    r = req[0]
    if body.enabled:
        m = await db.scalar(
            select(CompanyMembership).where(
                CompanyMembership.company_id == cid,
                CompanyMembership.user_id == r.target,
            )
        )
        if (m.role if m else "none") != r.before_role:
            raise HTTPException(
                409, "Membership has changed. Reject this request and request again."
            )
        owners = await rows(
            db,
            "SELECT user_id FROM company_memberships WHERE company_id=:cid AND role='owner'",
            cid=cid,
        )
        if r.before_role == "owner" and len(owners) <= 1:
            raise HTTPException(409, "Add another owner before changing the last owner")
        if r.requested_role == "remove":
            await db.delete(m)
        elif m:
            m.role = r.requested_role
        else:
            db.add(
                CompanyMembership(
                    company_id=cid, user_id=r.target, role=r.requested_role
                )
            )
    status = "Approved" if body.enabled else "Rejected"
    await db.execute(
        text("UPDATE membership_requests SET status=:status WHERE id=:id"),
        dict(status=status, id=rid),
    )
    target = await db.get(User, r.target)
    await audit(
        db,
        actor,
        "Membership " + status.lower(),
        company.legal_name,
        f"{target.email}: {r.before_role} → {r.requested_role}",
    )
    await db.commit()
    return {"status": status}


@router.get("/admin/activity")
async def activity(actor=ADMIN, db=DB):
    return await rows(db, "SELECT * FROM platform_events ORDER BY id DESC")


@router.get("/admin/failures")
async def failures(actor=Depends(operator), db=DB):
    return await rows(
        db,
        """SELECT j.*, c.legal_name AS company,
        (SELECT status FROM processing_jobs WHERE retry_of=j.id) AS retry_status
        FROM processing_jobs j JOIN companies c ON j.company_id=c.id WHERE j.status='Failed' ORDER BY j.id DESC""",
    )


@router.post("/admin/failures/{jid}/retry")
async def retry_report(jid: int, actor=ADMIN, db=DB):
    records = await rows(
        db, "SELECT * FROM processing_jobs WHERE id=:id FOR UPDATE", id=jid
    )
    if (
        not records
        or records[0].status != "Failed"
        or records[0].operation not in ("reports/summary", "reports/export.csv")
    ):
        raise HTTPException(409, "Only failed read-only reports support retry")
    job = records[0]
    company = await company_or_404(db, job.company_id, True)
    flags = await rows(
        db,
        "SELECT enabled FROM company_features WHERE company_id=:cid AND feature='reports'",
        cid=company.id,
    )
    if not company.is_active or (flags and not flags[0].enabled):
        raise HTTPException(409, "Company or reporting is disabled")
    if await rows(db, "SELECT id FROM processing_jobs WHERE retry_of=:id", id=jid):
        raise HTTPException(409, "This job already has a retry")
    status, detail = "Succeeded", "Report regenerated"
    try:
        async with db.begin_nested():
            if job.operation == "reports/summary":
                await reports_summary(company.id, db)
            else:
                await export_report_csv(company.id, db)
    except Exception:
        status, detail = "Failed", "Report generation failed again"
    await db.execute(
        text("""INSERT INTO processing_jobs(company_id,operation,status,detail,retry_of)
        VALUES (:cid,:op,:status,:detail,:id)"""),
        dict(cid=company.id, op=job.operation, status=status, detail=detail, id=jid),
    )
    await audit(db, actor, "Report retry", company.legal_name, f"Job {jid}: {status}")
    await db.commit()
    return {"status": status}


@router.get("/admin/usage")
async def usage(period=Depends(period_value), actor=ADMIN, db=DB):
    return await rows(
        db,
        """WITH bounds AS (SELECT CAST(:start AS timestamptz) AS start),
        invoices_by AS (SELECT company_id,count(*) AS invoices FROM invoices,bounds
           WHERE created_at>=start AND created_at<start+interval '1 month' GROUP BY company_id),
        jobs AS (SELECT company_id,count(*) FILTER (WHERE operation='ocr/extract') AS scans,
           count(*) FILTER (WHERE operation='bulk-upload/import') AS uploads,
           count(*) FILTER (WHERE operation LIKE 'reports/%') AS reports,
           count(*) FILTER (WHERE status='Failed') AS failures, count(*) AS events FROM processing_jobs,bounds
           WHERE at>=start AND at<start+interval '1 month' GROUP BY company_id)
        SELECT c.id,c.legal_name AS company,coalesce(i.invoices,0) AS invoices,coalesce(j.scans,0) AS scans,
           coalesce(j.uploads,0) AS uploads,coalesce(j.reports,0) AS reports,coalesce(j.failures,0) AS failures,
           (i.company_id IS NOT NULL OR j.company_id IS NOT NULL) AS active FROM companies c
           LEFT JOIN invoices_by i ON i.company_id=c.id LEFT JOIN jobs j ON j.company_id=c.id ORDER BY c.legal_name""",
        start=date.fromisoformat(period + "-01"),
    )


@router.get("/admin/compliance")
async def compliance(period=Depends(period_value), actor=ADMIN, db=DB):
    companies = await rows(
        db, "SELECT id,legal_name FROM companies WHERE is_active ORDER BY legal_name"
    )
    deadlines = await rows(
        db,
        "SELECT * FROM compliance_deadlines WHERE period=:period ORDER BY updated_at",
        period=period,
    )
    saved = {(d.company_id, d.return_type): d for d in deadlines}
    result = []
    for c in companies:
        recon = await compare_statement(period, c.id, db)
        pending = (
            sum(x["status"] != "matched" for x in recon["results"])
            if recon["imported"]
            else None
        )
        for form, due in [
            ("GSTR-1", gstr1_due_date(period)),
            ("GSTR-3B", gstr3b_due_date(period)),
        ]:
            record = saved.get((c.id, form))
            result.append(
                dict(
                    company_id=c.id,
                    company=c.legal_name,
                    form=form,
                    due=record.due_date if record else due.isoformat(),
                    status=record.status if record else "Unconfirmed",
                    reconciliation=pending,
                )
            )
    return result


@router.post("/admin/compliance/{cid}/remind")
async def remind(
    cid: UUID, form: Form, period=Depends(period_value), actor=ADMIN, db=DB
):
    company = await company_or_404(db, cid)
    sent = await rows(
        db,
        """INSERT INTO compliance_reminders(company_id,recipient,period,form)
        SELECT m.company_id,m.user_id,:period,:form FROM company_memberships m JOIN users u ON u.id=m.user_id
        WHERE m.company_id=:cid AND m.role IN ('owner','accountant') AND u.is_active
        ON CONFLICT DO NOTHING RETURNING id""",
        period=period,
        form=form,
        cid=cid,
    )
    await audit(
        db,
        actor,
        "In-app reminder",
        company.legal_name,
        f"{period} {form}: {len(sent)} new recipients",
    )
    await db.commit()
    return {"message": f"{len(sent)} new in-app reminders delivered"}


class TicketCreate(BaseModel):
    subject: str = Field(min_length=1, max_length=160)
    description: str = Field(min_length=1, max_length=4000)
    reference: str = Field(default="", max_length=160)
    invoice_id: UUID | None = None


@router.post("/workspace/tickets")
async def create_ticket(
    body: TicketCreate, membership=Depends(member), actor=USER, db=DB
):
    cid = membership.company_id
    if body.invoice_id:
        invoice = await db.get(Invoice, body.invoice_id)
        if (
            not invoice
            or invoice.company_id != cid
            or membership.role not in ("owner", "accountant")
        ):
            raise HTTPException(
                403, "An owner or accountant can share an invoice from this company"
            )
    result = await rows(
        db,
        """INSERT INTO support_tickets(company_id,customer_id,subject,description,reference,invoice_id,consent_until)
        VALUES(:cid,:uid,:subject,:description,:reference,:invoice_id,CASE WHEN CAST(:invoice_id AS uuid) IS NULL
        THEN NULL ELSE now()+interval '24 hours' END) RETURNING id""",
        cid=cid,
        uid=actor.id,
        **body.model_dump(),
    )
    await db.commit()
    return {"id": result[0].id}


@router.get("/workspace/inbox")
async def inbox(membership=Depends(member), actor=USER, db=DB):
    p = dict(cid=membership.company_id, uid=actor.id)
    tickets = await rows(
        db,
        """SELECT id,subject,status,description,resolution,reference,at,consent_until
        FROM support_tickets WHERE company_id=:cid AND customer_id=:uid ORDER BY id DESC""",
        **p,
    )
    reminders = await rows(
        db,
        """SELECT * FROM compliance_reminders WHERE company_id=:cid AND recipient=:uid ORDER BY id DESC""",
        **p,
    )
    approvals = (
        await rows(
            db,
            """SELECT r.id,u.email,r.before_role,r.requested_role FROM membership_requests r JOIN users u ON u.id=r.target
        WHERE r.company_id=:cid AND r.status='Pending' ORDER BY r.id""",
            cid=p["cid"],
        )
        if membership.role == "owner"
        else []
    )
    return dict(
        read_keys=list((await db.scalars(text("SELECT notice_key FROM notification_reads WHERE company_id=:cid AND user_id=:uid"), p)).all()),
        tickets=tickets, reminders=reminders, approvals=approvals, role=membership.role
    )


@router.get("/admin/tickets")
async def tickets(customer_id: UUID | None = None, actor=Depends(operator), db=DB):
    return await rows(
        db,
        """SELECT t.*,c.legal_name AS company,u.email,a.email AS assigned_email FROM support_tickets t
        JOIN companies c ON c.id=t.company_id JOIN users u ON u.id=t.customer_id LEFT JOIN users a ON a.id=t.assignee
        WHERE (CAST(:uid AS uuid) IS NULL OR t.customer_id=:uid) ORDER BY t.id DESC""",
        uid=customer_id,
    )


@router.get("/admin/agents")
async def agents(actor=Depends(operator), db=DB):
    users = (
        await db.scalars(
            select(User).where(User.is_active, User.is_superuser | User.is_support)
        )
    ).all()
    return [{"id": u.id, "email": u.email} for u in users if u.is_support or u.is_admin]


class TicketUpdate(BaseModel):
    version: int = Field(ge=1)
    status: Literal["Open", "In progress", "Resolved"]
    assignee: UUID | None = None
    internal_note: str = Field(max_length=4000)
    resolution: str = Field(max_length=4000)


@router.patch("/admin/tickets/{tid}")
async def update_ticket(tid: int, body: TicketUpdate, actor=Depends(operator), db=DB):
    if body.assignee:
        agent = await db.get(User, body.assignee)
        if not agent or not agent.is_active or not (agent.is_admin or agent.is_support):
            raise HTTPException(422, "Choose an active support agent")
    if body.status == "Resolved" and not body.resolution.strip():
        raise HTTPException(422, "Enter a resolution for the customer")
    rec = await rows(
        db,
        """UPDATE support_tickets SET status=:status,assignee=:assignee,internal_note=:internal_note,
        resolution=:resolution,version=version+1 WHERE id=:id AND version=:version RETURNING id""",
        id=tid,
        **body.model_dump(),
    )
    if not rec:
        raise HTTPException(409, "Ticket changed. Refresh the page before editing again.")
    await audit(db, actor, "Ticket updated", f"Ticket {tid}", body.status)
    await db.commit()
    return {"id": tid}


@router.get("/admin/tickets/{tid}/invoice")
async def shared_invoice(tid: int, actor=Depends(operator), db=DB):
    rec = await rows(
        db,
        """SELECT i.invoice_number,i.invoice_date,i.grand_total,i.status FROM support_tickets t
        JOIN invoices i ON i.id=t.invoice_id AND i.company_id=t.company_id
        JOIN company_memberships m ON m.company_id=t.company_id AND m.user_id=t.customer_id
        JOIN users u ON u.id=t.customer_id AND u.is_active JOIN companies c ON c.id=t.company_id AND c.is_active
        WHERE t.id=:id AND t.consent_until>now() AND t.status!='Resolved' AND m.role IN ('owner','accountant')""",
        id=tid,
    )
    if not rec:
        raise HTTPException(403, "No current invoice consent on this ticket")
    await audit(
        db, actor, "Shared invoice read", f"Ticket {tid}", rec[0].invoice_number
    )
    await db.commit()
    return rec[0]


@router.post("/workspace/tickets/{tid}/revoke")
async def revoke_consent(tid: int, membership=Depends(member), actor=USER, db=DB):
    found = await rows(
        db,
        """UPDATE support_tickets SET consent_until=NULL WHERE id=:id AND
        company_id=:cid AND customer_id=:uid RETURNING id""",
        id=tid,
        cid=membership.company_id,
        uid=actor.id,
    )
    if not found:
        raise HTTPException(404, "Ticket not found")
    await db.commit()
    return {"id": tid}


@router.post("/workspace/filing-status")
async def filing(
    form: Form,
    status: Literal["Preparing", "Ready", "Filed"],
    period=Depends(period_value),
    membership=Depends(member),
    actor=USER,
    db=DB,
):
    if membership.role not in ("owner", "accountant"):
        raise HTTPException(403, "Company owner or accountant required")
    company = await company_or_404(db, membership.company_id, True)
    entry = await db.scalar(
        select(ComplianceDeadline)
        .where(
            ComplianceDeadline.company_id == company.id,
            ComplianceDeadline.period == period,
            ComplianceDeadline.return_type == form,
        )
        .order_by(ComplianceDeadline.updated_at.desc())
    )
    if not entry:
        due = gstr1_due_date(period) if form == "GSTR-1" else gstr3b_due_date(period)
        entry = ComplianceDeadline(
            company_id=company.id,
            period=period,
            return_type=form,
            due_date=due.isoformat(),
        )
        db.add(entry)
    entry.status = status
    entry.filed_at = date.today().isoformat() if status == "Filed" else None
    await audit(
        db,
        actor,
        "Filing status reported",
        company.legal_name,
        f"{period} {form}: {status}",
    )
    await db.commit()
    return {"status": status}


class ReadNotices(BaseModel):
    keys: list[str] = Field(min_length=1, max_length=500)


@router.post("/workspace/notifications/read")
async def mark_read(payload: ReadNotices, membership=Depends(member), actor=USER, db=DB):
    keys = set(payload.keys)
    if any(not key.strip() or len(key) > 180 or "\x00" in key for key in keys):
        raise HTTPException(422, "Invalid notification key")
    await db.execute(
        text("""INSERT INTO notification_reads (user_id, company_id, notice_key)
                VALUES (:uid, :cid, :key) ON CONFLICT DO NOTHING"""),
        [dict(uid=actor.id, cid=membership.company_id, key=key) for key in sorted(keys)],
    )
    await db.commit()
    return {"read": sorted(keys)}
