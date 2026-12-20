import asyncio
import json

import pytest
from research import (
    Research,
    hot,
    models,
    news,
    profile_id,
    recent,
    scholar,
    valid_link,
)


def test_profile_url_is_not_retained():
    assert (
        profile_id(
            "https://scholar.google.ca/citations?user=Author_12345&hl=en&authuser=5"
        )
        == "Author_12345"
    )
    with pytest.raises(ValueError):
        profile_id("https://other.example/citations?user=Author_12345")


def test_scholar_uses_all_time_fields_and_years():
    cells = "".join(
        f'<td class="gsc_rsb_std">{n}</td>'
        for n in ["1,923", "455", "34", "9", "67", "13"]
    )
    data = scholar(
        f'<div id="gsc_prf_in">Example Author</div><table id="gsc_rsb_st"><tr>{cells}</tr></table><span class="gsc_g_t">2025</span><span class="gsc_g_al">77</span>'
    )
    assert (data["citations"], data["h"], data["i10"]) == (1923, 34, 67)
    assert data["graph"] == [{"year": 2025, "count": 77}]
    with pytest.raises(ValueError):
        scholar("<html>Sign in</html>")


def test_recent_and_ranked_papers():
    html = """<dl id='articles'><h3>Fri, 18 Dec 2026 (first 50)</h3>
    <dt><a href='/abs/2612.12345'>paper</a></dt><dd><div class='list-title'>Title: Paper name</div>
    <div class='list-authors'><a>One</a><a>Two</a></div></dd></dl>"""
    row = recent(html, "cs.LG")[0]
    assert (
        row["title"] == "Paper name"
        and row["date"] == "2026-12-18"
        and row["by"] == "One, Two"
    )
    items = [
        {"paper": {"id": "2612.1234" + str(i), "upvotes": votes, "title": "A"}}
        for i, votes in enumerate((7, 21, 12))
    ]
    assert [r["votes"] for r in hot(json.dumps(items + items))] == [21, 12, 7]


def test_news_and_model_links():
    raw = """<rss><channel><item><title>A &amp; B</title><pubDate>Mon, 01 Jun 2026 12:00:00 +0000</pubDate>
    <link>https://openai.com/news/item</link><description>&lt;b&gt;Story&lt;/b&gt;</description></item></channel></rss>"""
    assert news(raw, "OpenAI")[0]["summary"] == "Story"
    assert not news(raw, "MIT News")
    assert (
        models('[{"id":"lab/model","likes":13},{"id":"../invalid/url"}]')[0]["likes"]
        == 13
    )


@pytest.mark.parametrize(
    "url",
    [
        "file:///tmp/document",
        "https://arxiv.org.example/",
        "https://arxiv.org@other.example/",
        "https://arxiv.org/abc\\xyz",
        "http://openai.com/",
    ],
)
def test_link_scope(url):
    assert not valid_link(url)


async def test_cache_restart_cooldowns_and_profile_isolation(tmp_path, monkeypatch):
    desk = Research(None, tmp_path)

    async def feed(key, url):
        if key == "scholar":
            return {"name": "Author", "citations": 11, "h": 2, "i10": 1, "graph": []}
        raise RuntimeError("Not available")

    monkeypatch.setattr(desk, "fetch", feed)
    desk.save(dict(enabled=True, profile="Author_12345", category="cs.CL"))
    await asyncio.gather(*desk.tasks.values())
    assert desk.fields()["scholar.citations"] == 11
    desk.schedule(manual=True)
    assert not desk.running
    restored = Research(None, tmp_path)
    assert restored.fields()["scholar.h"] == 2

    async def unavailable(*args):
        raise TimeoutError()

    monkeypatch.setattr(restored, "fetch", unavailable)
    await restored.refresh("scholar", restored.url("scholar"))
    assert restored.snapshot()["status"]["scholar"]["error"]
    assert restored.snapshot()["scholar"]["citations"] == 11
    restored.save(dict(enabled=False, profile="SecondAuthor"))
    assert restored.snapshot()["scholar"] is None
    assert not restored.running


def test_corrupt_cache(tmp_path):
    desk = Research(None, tmp_path)
    desk.cache_path.write_text(
        json.dumps({"models": {"time": 123, "url": desk.url("models"), "data": [None]}})
    )
    assert Research(None, tmp_path).snapshot()["models"] == []
