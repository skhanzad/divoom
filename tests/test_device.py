import asyncio
import base64
import io
import secrets

import aiohttp
import pytest
import vault
from aiohttp import web
from aiohttp.test_utils import TestServer
from device import (
    Gate,
    GateError,
    Rejected,
    candidates,
    check_reply,
    decode,
    diagnostic,
    host_address,
)
from PIL import Image


@pytest.mark.parametrize(
    "value",
    [
        "8.8.8.8",
        "localhost",
        "127.0.0.1",
        "https://10.0.0.1",
        "169.254.169.254",
        "172.32.0.1",
    ],
)
def test_private_only(value):
    with pytest.raises(GateError):
        host_address(value)


def test_discovery():
    good = {"DevicePrivateIP": "10.0.0.3", "Hardware": "402", "DeviceName": "Gate"}
    assert candidates(
        {
            "DeviceList": [
                good,
                good,
                {**good, "Hardware": 96},
                {},
                {**good, "DevicePrivateIP": "127.0.0.1"},
            ]
        }
    ) == [{"host": "10.0.0.3", "revision": 402}]


@pytest.mark.parametrize(
    "data",
    [
        {},
        {"error_code": "0"},
        {"ReturnCode": False},
        {"ReturnCode": 0, "error_code": 1},
        [],
    ],
)
def test_require_explicit_success(data):
    with pytest.raises(GateError):
        check_reply(data)


@pytest.mark.parametrize("rev", [400, 402])
async def test_wire_protocol(rev, monkeypatch):
    secret = str(secrets.randbelow(100000000) + 1)
    store = {}
    monkeypatch.setattr(vault, "read", lambda name: store.get(name, ""))
    monkeypatch.setattr(vault, "write", store.__setitem__)
    sent = []
    seen = []
    reject_batch = False
    code = "error_code" if rev == 400 else "ReturnCode"

    async def receive(request):
        payload = await request.json()
        seen.append(payload)
        assert payload.pop("LocalToken") == int(secret)
        if rev == 402:
            assert payload.pop("ReturnCode") == 0
        else:
            assert "ReturnCode" not in payload
        cmd = payload["Command"]
        if cmd.startswith("Channel/"):
            assert cmd == (
                "Channel/GetAllConf" if rev == 400 else "Channel/GetClockInfo"
            )
            if rev == 402:
                assert payload["LcdIndex"] == payload["LcdIndependence"] == 0
            return web.json_response({code: 0, "Brightness": 70, "LocalToken": secret})
        if cmd == "Draw/GetHttpGifId":
            return web.json_response({code: 0, "PicId": 51 + len(sent)})
        if cmd == "Draw/CommandList":
            assert rev == 400
            if reject_batch:
                return web.json_response({code: 1})
            sent.extend(payload["CommandList"])
        else:
            sent.append(payload)
        return web.json_response({code: 0})

    app = web.Application()
    app.router.add_post("/post" if rev == 400 else "/divoom_api", receive)
    async with TestServer(app) as server, aiohttp.ClientSession() as client:

        class RedirectToFixture:
            def post(self, url, **kwargs):
                assert url == "http://192.168.42.11:" + (
                    "80/post" if rev == 400 else "9000/divoom_api"
                )
                assert not kwargs["allow_redirects"]
                return client.post(server.make_url("/" + url.split("/")[-1]), **kwargs)

        gate = Gate(RedirectToFixture())
        status = await gate.connect("192.168.42.11", rev, secret)
        assert "LocalToken" not in status and "token" not in status
        assert status["brightness"] == 70
        assert store["gate/192.168.42.11"] == secret
        strip = diagnostic()
        indices = list(range(5))
        assert await gate.display(strip, indices) == indices
        assert len(seen) == (3 if rev == 400 else 7)
        assert len(sent) == 5
        for i, cmd in enumerate(sent):
            assert cmd["Command"] == "Draw/SendHttpGif"
            assert cmd["LcdArray"] == [int(i == j) for j in indices]
            assert "LocalToken" not in cmd
            assert cmd["PicID"] == 52 + i
            assert (cmd["PicNum"], cmd["PicWidth"], cmd["PicOffset"]) == (1, 128, 0)
            image = Image.open(io.BytesIO(base64.b64decode(cmd["PicData"])))
            assert image.format == "JPEG" and image.size == (128, 128)
            assert (
                max(
                    abs(a - b)
                    for a, b in zip(
                        image.getpixel((14, 14)), strip.getpixel((128 * i + 14, 14))
                    )
                )
                < 8
            )
        assert not await gate.display(strip, indices)
        strip.putpixel((500, 32), (0, 0, 0))
        assert not await gate.display(strip, [0, 1, 2, 4])
        assert await gate.display(strip, indices) == [3]
        assert len(sent) == 6
        reject_batch = True
        assert await gate.display(strip, [0, 4], True) == [0, 4]
        assert len(sent) == 8
        prior = len(seen)
        assert (
            await gate.display(diagnostic(), indices, force=True, individual=True)
            == indices
        )
        assert len(seen) == prior + 5
        await gate.disconnect(True)
        assert not gate.online and not store["gate/192.168.42.11"]


async def test_reconnect_and_dirty_cache(monkeypatch):
    gate = Gate(None)
    gate.host = "192.168.1.9"
    gate.revision = 400
    gate.token = secrets.randbelow(10000000) + 1
    gate.online = True
    gate.cache = {1: b"old"}

    async def fail(cmd):
        raise GateError("offline")

    monkeypatch.setattr(gate, "post", fail)
    with pytest.raises(GateError):
        await gate.display(diagnostic(), [1])
    assert not gate.online and not gate.cache

    async def recover(cmd):
        return {"Brightness": 0}

    monkeypatch.setattr(gate, "post", recover)
    gate.retry_at = 0
    task = asyncio.create_task(gate.monitor())
    try:
        await asyncio.sleep(1.15)
        assert gate.online and gate.delay == 1
    finally:
        task.cancel()
        await asyncio.gather(task, return_exceptions=True)


async def test_reject_token(monkeypatch):
    monkeypatch.setattr(
        vault, "write", lambda *args: pytest.fail("stored an invalid token")
    )
    gate = Gate(None)

    async def reject(cmd):
        raise Rejected("bad credentials")

    monkeypatch.setattr(gate, "post", reject)
    with pytest.raises(Rejected):
        await gate.connect("10.2.3.4", 400, str(secrets.randbelow(5000) + 1))
    assert not gate.online and not gate.token


@pytest.mark.parametrize("revision", [400, 402])
async def test_detect_manual_profile(monkeypatch, revision):
    gate = Gate(None)
    monkeypatch.setattr(vault, "read", lambda _: str(secrets.randbelow(100000) + 1))

    async def probe(cmd):
        if gate.revision != revision:
            raise GateError("unreachable")
        return {"Brightness": 42}

    monkeypatch.setattr(gate, "post", probe)
    result = await gate.connect("10.0.0.9")
    assert result["revision"] == revision and result["online"]


def test_frame_bounds():
    with pytest.raises(GateError):
        decode("invalid")
    data = io.BytesIO()
    diagnostic().save(data, format="PNG")
    assert decode(base64.b64encode(data.getvalue())).tobytes() == diagnostic().tobytes()
    data = io.BytesIO()
    Image.new("RGB", (128, 128)).save(data, format="PNG")
    with pytest.raises(GateError):
        decode(base64.b64encode(data.getvalue()))
