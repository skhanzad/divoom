import json
import secrets

import vault
from aiohttp import WSMsgType, web


class Events:
    def __init__(self, sources):
        self.sources = sources
        self.runner = None
        self.clients = set()
        self.key = ""

    def authenticate(self, request):
        if request.headers.get("Origin") or not secrets.compare_digest(
            request.headers.get("Authorization", "").encode(),
            ("Bearer " + self.key).encode(),
        ):
            raise web.HTTPUnauthorized()

    async def receive(self, request):
        self.authenticate(request)
        try:
            self.sources.push(await request.json())
        except (ValueError, TypeError, RecursionError):
            raise web.HTTPBadRequest() from None
        return web.json_response({"ok": True})

    async def stream(self, request):
        self.authenticate(request)
        ws = web.WebSocketResponse(max_msg_size=32768, heartbeat=30)
        await ws.prepare(request)
        self.clients.add(ws)
        try:
            async for msg in ws:
                if msg.type == WSMsgType.TEXT:
                    try:
                        self.sources.push(json.loads(msg.data))
                        await ws.send_json({"ok": True})
                    except (ValueError, TypeError, RecursionError):
                        await ws.send_json({"ok": False})
        finally:
            self.clients.discard(ws)
        return ws

    async def start(self, port=47831):
        if self.runner:
            return
        self.key = vault.read("events")
        if not self.key:
            self.key = secrets.token_urlsafe(32)
            vault.write("events", self.key)
        app = web.Application(client_max_size=32768)
        app.router.add_post("/events", self.receive)
        app.router.add_get("/ws", self.stream)
        self.runner = web.AppRunner(app, access_log=None)
        await self.runner.setup()
        try:
            await web.TCPSite(self.runner, "127.0.0.1", port).start()
        except OSError:
            await self.stop()
            raise RuntimeError("Event port already in use.") from None

    async def stop(self):
        if self.runner:
            for ws in list(self.clients):
                await ws.close()
            await self.runner.cleanup()
            self.runner = None
            self.key = ""
