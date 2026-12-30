import asyncio
import json

import pytest

from app import public_updates as news


def test_gst():
    row = dict(title="Advisory", id=8, date="30/12/2026",
               content='<script>hidden</script><a href="https://www.gst.gov.in/a.pdf">Read</a>')
    items = news.parse("GSTN", json.dumps({"data": [row, row, {}, dict(row, id=9, IsExternal="Y", linkURl="https://example.com/")]}))
    assert len(items) == 1
    assert items[0]["url"].endswith("/read/8")
    assert items[0]["excerpt"] == "Read"
    assert items[0]["pdf"].endswith("/a.pdf")


def test_rbi():
    raw = b'<rss><channel><item><title>Rate</title><pubDate>Wed, 30 Dec 2026 09:00:00 GMT</pubDate><link>http://rbi.org.in/a</link></item></channel></rss>'
    assert news.parse("RBI", raw)[0]["url"] == "https://rbi.org.in/a"
    with pytest.raises(ValueError):
        news.parse("RBI", raw.replace(b"rbi.org.in", b"rbi.org.in.invalid"))


def test_partial_outage(monkeypatch):
    calls = []
    async def stub(source):
        calls.append(source)
        if source != "RBI":
            raise TimeoutError
        return [dict(id="rate", date="2026-12-30")]
    monkeypatch.setattr(news, "fetch", stub)
    monkeypatch.setattr(news, "_cache", {"GSTN": (0, [dict(id="old", date="2026-12-29")], "earlier", False)})
    result = asyncio.run(news.updates())
    assert [i["id"] for i in result["items"]] == ["rate", "old"]
    assert sum(f["failed"] for f in result["feeds"]) == 2
    assert asyncio.run(news.updates()) == result
    assert len(calls) == 3
