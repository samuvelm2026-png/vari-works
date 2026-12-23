"""Run daily from cron. One due occurrence per schedule per invocation."""

import asyncio, logging
from datetime import date
from app.core.database import AsyncSessionLocal
from app.models.user import User
from app.api.v1.business import query, run_schedule, dispatch


async def main():
    async with AsyncSessionLocal() as db:
        jobs = await query(
            db,
            """SELECT b.id,b.company_id,(SELECT m.user_id FROM company_memberships m JOIN users u ON u.id=m.user_id WHERE m.company_id=b.company_id AND m.role='owner' AND u.is_active LIMIT 1) AS owner FROM business_records b JOIN companies c ON c.id=b.company_id WHERE c.is_active AND b.kind='recurring' AND b.state='Active' AND b.data->>'next'<=:day""",
            day=date.today().isoformat(),
        )
        for job in jobs:
            try:
                if job["owner"]:
                    await run_schedule(
                        db,
                        job["company_id"],
                        await db.get(User, job["owner"]),
                        job["id"],
                    )
            except Exception:
                await db.rollback()
                logging.exception("Could not generate schedule %s", job["id"])

        reminders = await query(
            db,
            """SELECT i.id,i.company_id,(SELECT m.user_id FROM company_memberships m JOIN users u ON u.id=m.user_id WHERE m.company_id=i.company_id AND m.role='owner' AND u.is_active LIMIT 1) AS owner FROM invoices i JOIN companies c ON c.id=i.company_id WHERE c.is_active AND i.status!='CANCELLED' AND i.payment_status IN ('unpaid','partial') AND i.billing->>'auto_remind'='true' AND i.billing->>'due'<:day AND i.billing->>'reminded' IS NULL""",
            day=date.today().isoformat(),
        )
        for job in reminders:
            try:
                if job["owner"]:
                    await dispatch(
                        db,
                        job["company_id"],
                        await db.get(User, job["owner"]),
                        job["id"],
                        True,
                        True,
                    )
            except Exception:
                await db.rollback()
                logging.exception("Reminder failed for %s", job["id"])


if __name__ == "__main__":
    asyncio.run(main())
