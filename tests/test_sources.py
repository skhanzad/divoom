import asyncio
import datetime as dt
import secrets

import aiohttp
import pytest
import vault
from aiohttp.test_utils import unused_port
from events import Events
from main import Studio
from sources import Sources, agenda, validate


async def test_events(monkeypatch):
    secret = secrets.token_urlsafe()
    monkeypatch.setattr(vault, "read", lambda key: secret)
    sources = Sources(None)
    events = Events(sources)
    port = unused_port()
    await events.start(port)
    base = f"http://127.0.0.1:{port}"
    auth = {"Authorization": "Bearer " + secret}
    msg = {"source": "agent", "values": {"status": "working", "percent": 38}}
    try:
        async with aiohttp.ClientSession() as client:
            assert (await client.post(base + "/events", json=msg)).status == 401
            assert (
                await client.post(
                    base + "/events",
                    json=msg,
                    headers={**auth, "Origin": "https://example.org"},
                )
            ).status == 401
            assert (
                await client.post(base + "/events", json=msg, headers=auth)
            ).status == 200
            assert sources.snapshot()["values"]["agent.percent"] == 38
            assert (
                await client.post(
                    base + "/events", json={**msg, "source": "system"}, headers=auth
                )
            ).status == 400
            async with client.ws_connect(base + "/ws", headers=auth) as ws:
                await ws.send_json({"source": "blender", "values": {"progress": 70}})
                assert (await ws.receive_json())["ok"]
                assert sources.snapshot()["values"]["blender.progress"] == 70
                sources.expiry["blender"] = 0
                assert "blender.progress" not in sources.snapshot()["values"]
    finally:
        await events.stop()


def test_calendar(tmp_path):
    path = tmp_path / "events.ics"
    stamp = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(minutes=10)).strftime(
        "%Y%m%dT%H%M%SZ"
    )
    path.write_text(f"""BEGIN:VCALENDAR
VERSION:2.0
BEGIN:VEVENT
UID:meeting
DTSTART:{stamp}
DURATION:PT1H
SUMMARY:Planning
RRULE:FREQ=DAILY;COUNT=2
END:VEVENT
END:VCALENDAR""")
    event = agenda(path)
    assert event["title"] == "Planning" and 9 <= event["minutes"] <= 10


@pytest.mark.parametrize(
    "options",
    [
        {"latitude": "nan", "longitude": 0},
        {"latitude": 200},
        {"repo": "bad/path/extra"},
    ],
)
def test_input_validation(options):
    with pytest.raises(ValueError):
        validate(options)


async def test_private_settings(tmp_path, monkeypatch):
    credentials = {}
    monkeypatch.setattr(vault, "read", lambda key: credentials.get(key, ""))
    monkeypatch.setattr(vault, "write", credentials.__setitem__)
    token = secrets.token_urlsafe()
    studio = Studio(None, tmp_path)
    await studio.handle(
        "settings", {"config": {"gpu": False, "token": token}, "github": token}
    )
    await asyncio.sleep(0.08)
    state = await studio.handle("status", {})
    assert "system.cpu" in state["values"]
    assert state["hasGit"]
    assert token not in str(state) and token not in studio.path.read_text()
    studio.sources.stop()


def test_current_user_vault():
    name = "self-test/" + secrets.token_hex(8)
    secret = secrets.token_urlsafe()
    try:
        vault.write(name, secret)
        assert vault.read(name) == secret
    finally:
        vault.write(name, "")
    assert not vault.read(name)
