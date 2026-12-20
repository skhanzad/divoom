"""Divoom Times Gate LAN transport and acknowledged differential output."""

import asyncio
import base64
import io
import ipaddress
import time

import aiohttp
import vault
from PIL import Image, ImageDraw, ImageFont

ROUTES = {400: "80/post", 402: "9000/divoom_api"}
DISCOVERY = "https://app.divoom-gz.com/Device/ReturnSameLANDevice"
NETWORKS = [
    ipaddress.ip_network(r) for r in ("192.168.0.0/16", "172.16.0.0/12", "10.0.0.0/8")
]


class GateError(Exception):
    pass


class Rejected(GateError):
    pass


def host_address(value):
    try:
        ip = ipaddress.IPv4Address(value)
        if any(ip in net for net in NETWORKS):
            return str(ip)
    except ValueError:
        pass
    raise GateError("Enter a private LAN IPv4 address.")


def candidates(body):
    found = {}
    for row in body.get("DeviceList", []):
        try:
            revision = int(row["Hardware"])
            host = host_address(row["DevicePrivateIP"])
        except (KeyError, TypeError, ValueError, GateError):
            continue
        if revision in ROUTES:
            found[host] = dict(host=host, revision=revision)
    return list(found.values())


async def discover(session):
    try:
        async with session.get(
            DISCOVERY, timeout=aiohttp.ClientTimeout(total=6), allow_redirects=False
        ) as r:
            r.raise_for_status()
            return candidates(await r.json(content_type=None))
    except (aiohttp.ClientError, TimeoutError, ValueError, AttributeError):
        raise GateError(
            "Discovery unavailable. Enter the LAN address manually."
        ) from None


def check_reply(body):
    if not isinstance(body, dict):
        raise GateError("Invalid device response.")
    codes = [body[k] for k in ("error_code", "ReturnCode") if k in body]
    if not codes:
        raise GateError("Missing device status.")
    if any(type(c) is not int or c != 0 for c in codes):
        raise Rejected("Device rejected the command. Check LocalToken and firmware.")
    return body


def diagnostic():
    strip = Image.new("RGB", (640, 128))
    draw = ImageDraw.Draw(strip)
    font = ImageFont.load_default(size=78)
    for i, c in enumerate(["#eb506c", "#e79a29", "#13b58a", "#358be8", "#8a59e6"]):
        x = i * 128
        draw.rectangle((x, 0, x + 127, 127), fill=c)
        draw.rectangle((x + 4, 4, x + 123, 123), outline="white", width=2)
        draw.text((x + 64, 57), str(i + 1), font=font, anchor="mm", fill="white")
        for j in range(5):
            draw.rectangle(
                (x + 32 + j * 14, 105, x + 39 + j * 14, 112),
                fill="white" if j == i else "#282339",
            )
    return strip


def decode(data):
    if len(data) > 1_500_000:
        raise GateError("Frame too large.")
    try:
        with Image.open(
            io.BytesIO(base64.b64decode(data, validate=True)), formats=["PNG"]
        ) as img:
            if img.size != (640, 128):
                raise GateError("Expected a 640 × 128 frame.")
            return img.convert("RGB")
    except (OSError, ValueError, Image.DecompressionBombError):
        raise GateError("Invalid frame.") from None


def jpeg(tile):
    buf = io.BytesIO()
    tile.save(buf, "JPEG", quality=91, subsampling=0)
    return base64.b64encode(buf.getvalue()).decode("ascii")


class Gate:
    def __init__(self, session):
        self.session = session
        self.lock = asyncio.Lock()
        self.host = ""
        self.revision = 0
        self.token = 0
        self.online = False
        self.error = ""
        self.last = 0
        self.retry_at = 0
        self.delay = 1
        self.cache = {}
        self.pic = None
        self.sent = 0
        self.brightness = None
        self.batch = True

    def status(self):
        return dict(
            online=self.online,
            host=self.host,
            revision=self.revision,
            error=self.error,
            sent=self.sent,
            brightness=self.brightness,
            retry=max(0, round(self.retry_at - time.monotonic())),
        )

    async def post(self, cmd):
        url = f"http://{self.host}:{ROUTES[self.revision]}"
        payload = {**cmd, "LocalToken": self.token}
        if self.revision == 402:
            payload["ReturnCode"] = 0
        try:
            async with self.session.post(
                url,
                json=payload,
                headers={"Content-Type": "application/json; charset=UTF-8"},
                timeout=aiohttp.ClientTimeout(total=4),
                allow_redirects=False,
            ) as response:
                if response.status // 100 != 2:
                    raise GateError(f"Device HTTP {response.status}.")
                body = check_reply(await response.json(content_type=None))
                self.last = time.monotonic()
                return body
        except (aiohttp.ClientError, TimeoutError, ValueError):
            raise GateError(
                "No valid reply from Times Gate. Check Wi-Fi and revision."
            ) from None

    def failed(self, error):
        self.online = False
        self.error = str(error)
        self.cache.clear()
        self.pic = None
        self.retry_at = time.monotonic() + self.delay
        self.delay = min(60, self.delay * 2)

    async def ping(self):
        cmd = (
            {"Command": "Channel/GetAllConf"}
            if self.revision == 400
            else {
                "Command": "Channel/GetClockInfo",
                "LcdIndex": 0,
                "LcdIndependence": 0,
            }
        )
        body = await self.post(cmd)
        value = body.get("Brightness")
        if type(value) is not int or not 0 <= value <= 100:
            raise GateError("Times Gate brightness missing from probe.")
        self.brightness = value
        self.online = True
        self.error = ""
        self.delay = 1
        self.retry_at = 0

    async def connect(self, host, revision=0, token=""):
        host = host_address(host)
        if revision not in (0, 400, 402):
            raise GateError("Unsupported revision.")
        secret = token.strip() or vault.read("gate/" + host)
        if (
            not secret.isascii()
            or not secret.isdigit()
            or len(secret) > 10
            or not 1 <= int(secret) <= 2147483647
        ):
            raise GateError("Enter the numeric LocalToken in Divoom settings.")
        async with self.lock:
            self.host = host
            self.token = int(secret)
            self.online = False
            self.cache.clear()
            self.pic = None
            self.batch = True
            self.delay = 1
            for rev in [revision] if revision else [400, 402]:
                self.revision = rev
                try:
                    await self.ping()
                    if token:
                        vault.write("gate/" + host, secret)
                    return self.status()
                except Rejected as exc:
                    self.failed(exc)
                    self.token = 0
                    self.retry_at = 0
                    raise
                except GateError as exc:
                    self.failed(exc)
            if not revision or token:
                self.token = 0
                self.retry_at = 0
            raise GateError(self.error)

    async def disconnect(self, forget=False):
        async with self.lock:
            if forget and self.host:
                vault.write("gate/" + self.host, "")
            self.host = ""
            self.token = self.revision = 0
            self.online = False
            self.error = ""
            self.brightness = None
            self.cache.clear()
            self.retry_at = 0

    async def monitor(self):
        while True:
            await asyncio.sleep(1)
            now = time.monotonic()
            if not self.token or self.lock.locked() or now < self.retry_at:
                continue
            if not self.online or now - self.last >= 12:
                async with self.lock:
                    try:
                        await self.ping()
                    except GateError as exc:
                        self.failed(exc)

    async def sync_counter(self):
        try:
            data = await self.post({"Command": "Draw/GetHttpGifId"})
            self.pic = data.get("PicId", data.get("PicID"))
        except Rejected:
            self.pic = None
        if type(self.pic) is not int or not 0 <= self.pic < 2147483640:
            await self.post({"Command": "Draw/ResetHttpGifId"})
            self.pic = 0

    async def display(self, image, screens, force=False, individual=False):
        if not screens or any(type(i) is not int or i not in range(5) for i in screens):
            raise GateError("Select at least one screen.")
        async with self.lock:
            if not self.online:
                raise GateError("Times Gate is offline.")
            changed = {}
            cmds = []
            try:
                for i in sorted(set(screens)):
                    tile = image.crop((i * 128, 0, (i + 1) * 128, 128))
                    raw = tile.tobytes()
                    if not force and self.cache.get(i) == raw:
                        continue
                    if self.pic is None or self.pic >= 2147483640:
                        await self.sync_counter()
                    self.pic += 1
                    changed[i] = raw
                    cmds.append(
                        dict(
                            Command="Draw/SendHttpGif",
                            LcdArray=[int(j == i) for j in range(5)],
                            PicNum=1,
                            PicWidth=128,
                            PicOffset=0,
                            PicID=self.pic,
                            PicSpeed=1000,
                            PicData=jpeg(tile),
                        )
                    )
                if (
                    self.revision == 400
                    and self.batch
                    and not individual
                    and len(cmds) > 1
                    and sum(len(c["PicData"]) for c in cmds) < 48000
                ):
                    try:
                        await self.post(
                            dict(Command="Draw/CommandList", CommandList=cmds)
                        )
                        self.cache.update(changed)
                        self.sent += len(cmds)
                        return list(changed)
                    except Rejected:
                        self.batch = False
                        await self.sync_counter()
                        for cmd in cmds:
                            self.pic += 1
                            cmd["PicID"] = self.pic
                    except GateError:
                        # Avoid immediately replaying ambiguous writes. Use
                        # smaller requests after the next successful probe.
                        self.batch = False
                        raise
                for i, cmd in zip(changed, cmds):
                    try:
                        await self.post(cmd)
                    except GateError as exc:
                        raise GateError(f"Display {i + 1}: {exc}") from None
                    self.cache[i] = changed[i]
                    self.sent += 1
                return list(changed)
            except GateError as exc:
                self.failed(exc)
                raise
