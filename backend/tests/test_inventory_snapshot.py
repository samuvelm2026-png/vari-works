from datetime import date, timedelta
from decimal import Decimal
from app.services.books import inventory_snapshot


def test_boundary_status_and_independent_counts():
    today = date(2026, 12, 28)
    events = [dict(kind="close", day="2026-11-30")]
    for i, days in enumerate([-1, 0, 30, 31]):
        events.append(dict(kind="lot", id=i, day="2026-11-01", minimum="1",
                           expiry=str(today + timedelta(days=days))))
        events.append(dict(kind="move", id=i+10, lot=i, day="2026-11-02",
                           qty="1" if i == 0 else "2", value="0.10"))
    result = inventory_snapshot(events, today)
    assert [x["status"] for x in result["lots"]] == [
        "Expired", "Expires soon", "Expires soon", "In stock"
    ]
    assert result["stock_value"] == Decimal("0.40")
    assert result["reorder_count"] == result["expired_count"] == 1
    assert result["closed"] == "2026-11-30"


def test_empty_inventory():
    assert inventory_snapshot([], date.today()) == dict(
        lots=[], moves=[], closed=None, stock_value=0, expired_count=0, reorder_count=0
    )
