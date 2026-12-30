"""Public news only. Never forward session, company or billing information."""
import asyncio
import html
import json
import logging
import re
import time
from datetime import datetime, timezone, timedelta
from email.utils import parsedate_to_datetime
from html.parser import HTMLParser
from urllib.parse import urlsplit

import httpx
from defusedxml import ElementTree

FEEDS = {
    "GSTN": "https://www.gst.gov.in/fomessage/newsupdates",
    "RBI": "https://www.rbi.org.in/notifications_rss.xml",
    "RBI Press": "https://www.rbi.org.in/pressreleases_rss.xml",
}
IST = timezone(timedelta(hours=5, minutes=30))
_cache = {}
_locks = {key: asyncio.Lock() for key in FEEDS}
logger = logging.getLogger(__name__)


def official(link, gst):
    host = r"(?:www\.|tutorial\.|static\.)?gst\.gov\.in" if gst else r"(?:www\.|rbidocs\.)?rbi\.org\.in"
    if not isinstance(link, str) or not re.fullmatch(r"https?://" + host + r"/[^\s\\]+", link, re.I):
        return None
    return "https://" + link.split("://", 1)[1]


class Extract(HTMLParser):
    def __init__(self, gst):
        super().__init__()
        self.text = []
        self.gst = gst
        self.pdf = None
        self.hidden = False

    def handle_starttag(self, tag, attrs):
        if tag in ("style", "script"):
            self.hidden = True
        if tag == "a" and not self.pdf:
            url = official(dict(attrs).get("href"), self.gst)
            if url and urlsplit(url).path.lower().endswith(".pdf"):
                self.pdf = url

    def handle_endtag(self, tag):
        if tag in ("style", "script"):
            self.hidden = False

    def handle_data(self, text):
        if not self.hidden:
            self.text.append(text)


def parse(source, raw):
    gst = source == "GSTN"
    if gst:
        rows = json.loads(raw)["data"]
    else:
        rows = [{c.tag: c.text or "" for c in item}
                for item in ElementTree.fromstring(raw).findall("./channel/item")]
    results = {}
    for row in rows[:100]:
        try:
            title = " ".join(html.unescape(row["title"]).split())
            if gst:
                date = datetime.strptime(row["date"], "%d/%m/%Y").replace(tzinfo=IST)
                link = official(row.get("linkURl"), True)
                if not link and row.get("IsExternal") != "Y" and str(row["id"]).isdigit():
                    link = "https://www.gst.gov.in/newsandupdates/read/" + str(row["id"])
            else:
                date = parsedate_to_datetime(row["pubDate"])
                if not date.tzinfo:
                    date = date.replace(tzinfo=IST)
                link = official(row["link"], False)
            if not link or not title:
                continue
            content = Extract(gst)
            content.feed(row.get("content" if gst else "description") or "")
            excerpt = " ".join(" ".join(content.text).split()).replace(title, "", 1).strip()
            pdf = link if urlsplit(link).path.lower().endswith(".pdf") else content.pdf
            results[link] = dict(id=link, source=source, url=link, pdf=pdf,
                title=title[:420], date=date.astimezone(IST).isoformat(),
                excerpt=excerpt[:450] + ("…" if len(excerpt)>450 else ""))
        except (KeyError, ValueError, TypeError, AttributeError, OverflowError):
            continue
    if not results:
        raise ValueError("No valid news items")
    return sorted(results.values(), key=lambda i:i["date"], reverse=True)[:15]


async def fetch(source):
    async with httpx.AsyncClient(timeout=8, follow_redirects=False) as client:
        async with client.stream("GET", FEEDS[source]) as response:
            response.raise_for_status()
            data = bytearray()
            async for chunk in response.aiter_bytes():
                data.extend(chunk)
                if len(data)>2_000_000:
                    raise ValueError("Oversized feed")
    return parse(source, bytes(data))


async def cached(source):
    async with _locks[source]:
        now = time.monotonic()
        expires, items, updated, failed = _cache.get(source, (0, [], None, False))
        if now >= expires:
            try:
                items = await asyncio.wait_for(fetch(source), timeout=12)
                updated = datetime.now(IST).isoformat()
                failed = False
            except Exception as exc:
                logger.warning("News feed unavailable: %s (%s)", source, type(exc).__name__)
                failed = True
            _cache[source] = (now + (180 if failed else 900), items, updated, failed)
        return dict(source=source, updated=updated, failed=failed, items=items)


async def updates():
    feeds = await asyncio.gather(*(cached(name) for name in FEEDS))
    records = {item["id"]:item for feed in feeds for item in feed.pop("items")}
    return {"items":sorted(records.values(), key=lambda x:x["date"], reverse=True), "feeds":feeds}
