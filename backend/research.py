"""Public metadata for the five research displays. No logins, cookies or browser automation."""

import asyncio
import json
import os
import re
import time
from datetime import timezone
from email.utils import parsedate_to_datetime
from html import unescape
from pathlib import Path
from urllib.parse import parse_qs, urlsplit

import aiohttp
from bs4 import BeautifulSoup
from defusedxml.ElementTree import fromstring

CATEGORIES = (
    "cs.AI",
    "cs.LG",
    "cs.CL",
    "cs.CV",
    "cs.RO",
    "cs.IR",
    "cs.HC",
    "cs.MA",
    "stat.ML",
    "eess.AS",
)
NEWS = {
    "OpenAI": ("openai.com", "https://openai.com/news/rss.xml"),
    "DeepMind": ("deepmind.google", "https://deepmind.google/blog/rss.xml"),
    "MIT News": (
        "news.mit.edu",
        "https://news.mit.edu/rss/topic/artificial-intelligence2",
    ),
    "HF Blog": ("huggingface.co", "https://huggingface.co/blog/feed.xml"),
}
HOSTS = {host for host, _ in NEWS.values()} | {
    "arxiv.org",
    "scholar.google.ca",
    "scholar.google.com",
}
AGENT = "PixelStudio/1.1 (local research display)"
PAPER_ID = re.compile(r"\d{4}\.\d{4,5}(?:v\d+)?")
INTERVAL = {
    "scholar": 21600,
    "arxiv": 3600,
    "hot": 1800,
    "models": 1800,
    **dict.fromkeys(NEWS, 1800),
}


def profile_id(value):
    value = value.strip()
    if not value:
        return ""
    if "://" in value:
        link = urlsplit(value)
        if (
            link.hostname not in {"scholar.google.ca", "scholar.google.com"}
            or link.path != "/citations"
        ):
            raise ValueError("Paste a public Google Scholar profile URL or user ID.")
        value = parse_qs(link.query).get("user", [""])[0]
    if not re.fullmatch(r"[A-Za-z0-9_-]{8,32}", value):
        raise ValueError("Check the Google Scholar user ID.")
    return value


def valid_link(url):
    if not isinstance(url, str) or len(url) > 1024 or re.search(r'[\x00-\x20\\"]', url):
        return False
    try:
        link = urlsplit(url)
        return (
            link.scheme == "https"
            and link.netloc in HOSTS
            and link.path.startswith("/")
        )
    except ValueError:
        return False


def clean(value, limit=240):
    return " ".join(unescape(str(value or "")).split())[:limit]


def as_int(value):
    return max(0, int(value or 0))


def scholar(html):
    soup = BeautifulSoup(html, "html.parser")
    name = soup.select_one("#gsc_prf_in")
    cells = soup.select("#gsc_rsb_st .gsc_rsb_std")
    if not name or len(cells) < 6:
        raise ValueError("Profile unavailable. Check public visibility or try later.")

    def number(node):
        return int(node.get_text(strip=True).replace(",", ""))

    years = [number(n) for n in soup.select(".gsc_g_t")]
    counts = [number(n) for n in soup.select(".gsc_g_al")]
    graph = (
        [{"year": year, "count": n} for year, n in zip(years, counts)]
        if len(years) == len(counts)
        else []
    )
    return dict(
        name=clean(name.get_text()),
        citations=number(cells[0]),
        h=number(cells[2]),
        i10=number(cells[4]),
        graph=graph[-12:],
    )


def paper_record(pid, title, authors, date, source, summary="", **fields):
    return dict(
        title=clean(title, 600),
        url=f"https://arxiv.org/abs/{pid}",
        source=source,
        date=date,
        by=clean(authors, 8192),
        summary=clean(summary, 2600),
        **fields,
    )


def recent(html, category):
    soup = BeautifulSoup(html, "html.parser")
    result = []
    date = ""
    for node in soup.select("#articles h3, #articles dt"):
        if node.name == "h3":
            match = re.search(r"\d{1,2} [A-Za-z]{3} \d{4}", node.get_text())
            if match:
                date = (
                    parsedate_to_datetime(match[0] + " 00:00:00 +0000")
                    .date()
                    .isoformat()
                )
            continue
        link = node.select_one('a[href^="/abs/"]')
        dd = node.find_next_sibling("dd")
        if not link or not dd:
            continue
        pid = link["href"][5:]
        title = dd.select_one(".list-title")
        if not PAPER_ID.fullmatch(pid) or not title:
            continue
        authors = ", ".join(
            a.get_text(strip=True) for a in dd.select(".list-authors a")
        )
        result.append(
            paper_record(
                pid,
                title.get_text(" ", strip=True).removeprefix("Title:"),
                authors,
                date,
                category,
            )
        )
    return result[:50]


def hot(raw):
    result = {}
    for row in json.loads(raw):
        p = row.get("paper") or {}
        pid = p.get("id") or ""
        if not PAPER_ID.fullmatch(pid) or not p.get("title"):
            continue
        by = ", ".join(a["name"] for a in p.get("authors", []) if a.get("name"))
        result[pid] = paper_record(
            pid,
            p["title"],
            by,
            (p.get("publishedAt") or "")[:10],
            "HF Daily Papers",
            p.get("summary"),
            votes=as_int(p.get("upvotes")),
            stars=as_int(p.get("githubStars")),
        )
    return sorted(result.values(), key=lambda a: (a["votes"], a["date"]), reverse=True)


def models(raw):
    result = []
    for m in json.loads(raw):
        repo = m.get("id", "")
        if not re.fullmatch(r"[\w.-]+/[\w.-]+", repo, re.ASCII) or m.get("private"):
            continue
        owner, title = repo.split("/")
        result.append(
            dict(
                title=title,
                by=owner,
                source="Hugging Face",
                url="https://huggingface.co/" + repo,
                date=(m.get("createdAt") or "")[:10],
                summary=clean(m.get("pipeline_tag")).replace("-", " "),
                likes=as_int(m.get("likes")),
                downloads=as_int(m.get("downloads")),
                score=as_int(m.get("trendingScore")),
            )
        )
    return result


def news(raw, source):
    items = []
    for node in fromstring(raw).findall("./channel/item")[:30]:
        url = clean(node.findtext("link"), 1024)
        title = clean(node.findtext("title"))
        if (
            not title
            or not valid_link(url)
            or urlsplit(url).hostname != NEWS[source][0]
        ):
            continue
        try:
            date = (
                parsedate_to_datetime(node.findtext("pubDate", ""))
                .astimezone(timezone.utc)
                .isoformat()
            )
        except (ValueError, TypeError, OverflowError):
            continue
        text = re.sub(r"<[^>]*>", " ", node.findtext("description", "")[:3000])
        items.append(
            dict(
                title=title,
                url=url,
                source=source,
                date=date,
                by=source,
                summary=clean(text, 680),
            )
        )
    return items


def write_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=True), "utf-8")
    tmp.replace(path)


def read_json(path):
    try:
        obj = json.loads(path.read_text("utf-8"))
        return obj if isinstance(obj, dict) else {}
    except (OSError, ValueError):
        return {}


class Research:
    def __init__(self, session, folder: Path):
        self.session = session
        self.path = folder / "research.json"
        self.cache_path = folder / "research-cache.json"
        self.config = dict(profile="", category="cs.AI", enabled=False)
        try:
            self.config = self.validate(read_json(self.path))
        except ValueError:
            pass
        self.cache = {
            k: v
            for k, v in read_json(self.cache_path).items()
            if k in INTERVAL
            and isinstance(v, dict)
            and v.get("url") == self.url(k)
            and self.valid_cached_data(k, v.get("data"))
            and isinstance(v.get("time"), int)
        }
        self.errors = {}
        self.running = set()
        self.attempts = {}
        self.tasks = {}
        self.version = 1
        self.disk_error = False

    @staticmethod
    def valid_cached_data(key, record):
        if key == "scholar":
            return (
                isinstance(record, dict)
                and isinstance(record.get("name"), str)
                and all(type(record.get(k)) is int for k in ("citations", "h", "i10"))
                and isinstance(record.get("graph"), list)
                and all(
                    isinstance(d, dict)
                    and type(d.get("year")) is int
                    and type(d.get("count")) is int
                    for d in record["graph"]
                )
            )
        return (
            isinstance(record, list)
            and bool(record)
            and all(
                isinstance(row, dict)
                and valid_link(row.get("url"))
                and all(
                    isinstance(row.get(k), str)
                    for k in ("title", "date", "source", "summary", "by")
                )
                for row in record
            )
        )

    def validate(self, cfg):
        category = cfg.get("category", "cs.AI")
        if category not in CATEGORIES:
            raise ValueError("Choose a supported arXiv category.")
        return dict(
            profile=profile_id(str(cfg.get("profile", ""))),
            category=category,
            enabled=bool(cfg.get("enabled", False)),
        )

    def url(self, key):
        if key == "scholar":
            return (
                "https://scholar.google.ca/citations?user="
                + self.config["profile"]
                + "&hl=en"
                if self.config["profile"]
                else ""
            )
        if key == "arxiv":
            return (
                "https://arxiv.org/list/" + self.config["category"] + "/recent?show=50"
            )
        if key == "hot":
            return "https://huggingface.co/api/daily_papers?limit=80"
        if key == "models":
            return "https://huggingface.co/api/models?sort=trendingScore&limit=24"
        return NEWS[key][1]

    def save(self, cfg):
        new = self.validate(cfg)
        write_json(self.path, new)
        self.config = new
        for key in list(self.cache):
            if self.cache[key]["url"] != self.url(key):
                self.cache.pop(key)
        self.persist()
        self.errors = {
            key: problem for key, problem in self.errors.items() if key in self.cache
        }
        self.version += 1
        self.schedule()

    def persist(self):
        try:
            write_json(self.cache_path, self.cache)
            self.disk_error = False
        except OSError:
            self.disk_error = True

    def schedule(self, manual=False):
        if not self.config["enabled"]:
            return
        for key, interval in INTERVAL.items():
            url = self.url(key)
            if not url or key in self.running:
                continue
            now = time.time()
            last = self.cache.get(key, {}).get("time", 0)
            wait = 1800 if key == "scholar" else 60
            previous, attempt = self.attempts.get(key, ("", 0))
            cooldown = (wait if manual else max(300, wait)) if url == previous else 15
            if now - attempt < cooldown:
                continue
            if now - last < (wait if manual else interval):
                continue
            self.running.add(key)
            self.attempts[key] = (url, now)
            self.tasks[key] = asyncio.create_task(self.refresh(key, url))
            self.version += 1

    async def monitor(self):
        while True:
            self.schedule()
            await asyncio.sleep(15)

    async def fetch(self, key, url):
        async with self.session.get(
            url,
            headers={"User-Agent": AGENT, "Accept-Language": "en"},
            allow_redirects=False,
            timeout=aiohttp.ClientTimeout(total=18),
        ) as response:
            if response.status != 200:
                raise RuntimeError(f"HTTP {response.status}")
            buf = bytearray()
            async for chunk in response.content.iter_chunked(65536):
                buf.extend(chunk)
                if len(buf) > 5_000_000:
                    raise ValueError("Oversized feed")
        raw = buf.decode("utf-8", errors="replace")
        if key == "scholar":
            return await asyncio.to_thread(scholar, raw)
        if key == "arxiv":
            return await asyncio.to_thread(recent, raw, self.config["category"])
        if key in NEWS:
            return await asyncio.to_thread(news, raw, key)
        return await asyncio.to_thread(hot if key == "hot" else models, raw)

    async def refresh(self, key, url):
        try:
            data = await self.fetch(key, url)
            if not data:
                raise ValueError("No entries")
            if url != self.url(key) or not self.config["enabled"]:
                return
            old = self.cache.get(key, {}).get("data")
            if key == "scholar" and old:
                data["change"] = data["citations"] - old["citations"]
            self.cache[key] = dict(time=int(time.time()), url=url, data=data)
            self.errors.pop(key, None)
            self.persist()
        except Exception as exc:
            if url == self.url(key):
                self.errors[key] = (
                    str(exc) if type(exc) is RuntimeError else "Feed unavailable"
                )
        finally:
            self.running.discard(key)
            self.version += 1

    def stop(self):
        for task in self.tasks.values():
            task.cancel()

    def data(self, key, default=None):
        return self.cache.get(key, {}).get("data", default)

    def fields(self):
        fields = {}
        for name, key in (
            ("scholar", "scholar"),
            ("arxiv", "arxiv"),
            ("papers", "hot"),
            ("models", "models"),
        ):
            data = self.data(key)
            if data:
                row = data if key == "scholar" else data[0]
                fields.update(
                    {
                        name + "." + k: v
                        for k, v in row.items()
                        if k not in ("summary", "graph", "url", "by")
                    }
                )
        stories = self.stories()
        if stories:
            fields["news.title"] = stories[0]["title"]
            fields["news.source"] = stories[0]["source"]
        return fields

    def stories(self):
        rows = {r["url"]: r for key in NEWS for r in self.data(key, [])}
        return sorted(rows.values(), key=lambda x: x["date"], reverse=True)

    def snapshot(self):
        return dict(
            version=self.version,
            config=self.config,
            scholar=self.data("scholar"),
            arxiv=self.data("arxiv", []),
            hot=self.data("hot", []),
            models=self.data("models", []),
            news=self.stories(),
            categories=CATEGORIES,
            status={
                k: dict(
                    time=self.cache.get(k, {}).get("time", 0),
                    error=self.errors.get(k, ""),
                    running=k in self.running,
                )
                for k in INTERVAL
                if self.url(k)
            },
            diskError=self.disk_error,
        )


def open_source(url):
    if not valid_link(url):
        raise ValueError("Unrecognized source")
    os.startfile(url)
