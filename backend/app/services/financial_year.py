"""Indian financial year runs 1 April to 31 March."""
from datetime import date


def financial_year_for_date(d: date) -> str:
    """Returns e.g. '2026-27' for any date between 2026-04-01 and 2027-03-31."""
    if d.month >= 4:
        start_year = d.year
    else:
        start_year = d.year - 1
    end_year_short = str(start_year + 1)[-2:]
    return f"{start_year}-{end_year_short}"


def current_financial_year() -> str:
    return financial_year_for_date(date.today())


def financial_year_bounds(fy: str) -> tuple[date, date]:
    """'2026-27' -> (2026-04-01, 2027-03-31)"""
    start_year = int(fy.split("-")[0])
    return date(start_year, 4, 1), date(start_year + 1, 3, 31)
