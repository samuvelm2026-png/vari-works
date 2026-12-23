"""
Standard GSTR-1/3B due-date rules and deadline risk classification.
Real calculation, kept separate from notification delivery (see
notification_service.py) so the calendar works even before an
email/SMS provider is configured.
"""
from datetime import date, timedelta

# Standard monthly due dates (day-of-month, for the period being filed)
GSTR1_DUE_DAY = 11
GSTR3B_DUE_DAY = 20
GSTR9_DUE_MONTH_DAY = (12, 31)  # 31 December following the financial year


def _add_month(d: date) -> date:
    if d.month == 12:
        return d.replace(year=d.year + 1, month=1)
    return d.replace(month=d.month + 1)


def gstr1_due_date(period: str) -> date:
    year, month = map(int, period.split("-"))
    period_date = date(year, month, 1)
    due_month_date = _add_month(period_date)
    return due_month_date.replace(day=GSTR1_DUE_DAY)


def gstr3b_due_date(period: str) -> date:
    year, month = map(int, period.split("-"))
    period_date = date(year, month, 1)
    due_month_date = _add_month(period_date)
    return due_month_date.replace(day=GSTR3B_DUE_DAY)


def gstr9_due_date(financial_year: str) -> date:
    end_year = 2000 + int(financial_year.split("-")[1])
    return date(end_year, *GSTR9_DUE_MONTH_DAY)


def classify_deadline_risk(due: date, today: date | None = None) -> str:
    today = today or date.today()
    days_left = (due - today).days
    if days_left < 0:
        return "overdue"
    if days_left <= 2:
        return "high"
    if days_left <= 7:
        return "medium"
    return "normal"


def estimate_late_fee(days_late: int, return_type: str, has_tax_liability: bool) -> int:
    """Standard GST late fee: Rs 50/day (Rs 25 CGST + Rs 25 SGST) with
    liability, Rs 20/day (Rs 10 + Rs 10) nil return, capped per current
    GST rules. This is a standard-rate estimate, not a portal-verified figure."""
    if days_late <= 0:
        return 0
    per_day = 50 if has_tax_liability else 20
    cap = 5000 if has_tax_liability else 500
    return min(days_late * per_day, cap)
