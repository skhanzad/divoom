"""Private newline JSON bridge. Only the Tauri parent owns stdin and stdout."""

import asyncio
import json
import os
import secrets
import sys
from pathlib import Path

import aiohttp
import vault
from device import Gate, GateError, decode, diagnostic, discover
from events import Events
from research import Research, open_source
from sources import Sources, validate


class Studio:
    def __init__(self, session, folder):
        self.session = session
        self.path = folder / "settings.json"
        self.gate = Gate(session)
        self.sources = Sources(session)
        self.events = Events(self.sources)
        self.research = Research(session, folder)
        self.discovered = []
        self.discovery_error = ""
        self.lock = asyncio.Lock()
        self.warning = ""
        try:
            saved = json.loads(self.path.read_text("utf-8"))
            self.config = validate(saved["config"])
            self.target = saved.get("target")
        except (OSError, KeyError, TypeError, ValueError):
            self.config = validate(dict(gpu=True, discovery=True))
            self.target = None

    def persist(self):
        self.path.parent.mkdir(parents=True, exist_ok=True)
        tmp = self.path.with_suffix(".tmp")
        tmp.write_text(
            json.dumps(dict(config=self.config, target=self.target)), "utf-8"
        )
        tmp.replace(self.path)

    async def scan(self):
        self.discovery_error = ""
        try:
            self.discovered = await discover(self.session)
            if not self.discovered:
                self.discovery_error = "No Times Gate found. Try a manual IP."
            return self.discovered
        except GateError as exc:
            self.discovery_error = str(exc)
            return []

    async def start(self):
        self.sources.configure(self.config)
        if self.config["events"]:
            try:
                await self.events.start()
            except RuntimeError as exc:
                self.warning = str(exc)
        if self.target:
            try:
                await self.gate.connect(**self.target)
            except (GateError, RuntimeError) as exc:
                self.warning = str(exc)
            except Exception as exc:
                self.warning = (
                    f"Saved connection could not start ({type(exc).__name__})."
                )
        elif self.config["discovery"]:
            await self.scan()

    async def handle(self, op, args):
        match op:
            case "status":
                snapshot = self.sources.snapshot()
                snapshot["values"].update(self.research.fields())
                return dict(
                    gate=self.gate.status(),
                    **snapshot,
                    researchVersion=self.research.version,
                    config=self.config,
                    discovered=self.discovered,
                    discoveryError=self.discovery_error,
                    warning=self.warning,
                    events=bool(self.events.runner),
                    hasGit=bool(vault.read("github")),
                )
            case "research":
                if "config" in args:
                    self.research.save(args["config"])
                if args.get("refresh"):
                    self.research.schedule(manual=True)
                return self.research.snapshot()
            case "openSource":
                open_source(args["url"])
            case "discover":
                return await self.scan()
            case "connect":
                result = await self.gate.connect(**args)
                self.target = dict(host=self.gate.host, revision=self.gate.revision)
                self.persist()
                self.warning = ""
                return result
            case "disconnect":
                await self.gate.disconnect(args.get("forget", False))
                self.target = None
                self.warning = ""
                self.persist()
            case "diagnostic":
                return await self.gate.display(
                    diagnostic(), list(range(5)), force=True, individual=True
                )
            case "frame":
                return await self.gate.display(
                    decode(args["png"]), args["screens"], args.get("force", False)
                )
            case "settings":
                async with self.lock:
                    config = validate(args["config"])
                    if config["events"]:
                        await self.events.start()
                    else:
                        await self.events.stop()
                    if args.get("github") or args.get("forgetGit"):
                        vault.write("github", args.get("github", ""))
                    self.config = config
                    self.persist()
                    self.sources.configure(config)
                    self.warning = ""
            case "eventKey":
                return self.events.key
            case _:
                raise ValueError("Unknown operation.")


async def respond(studio, request):
    reply = {"id": request.get("id")}
    try:
        reply["value"] = await studio.handle(request["op"], request.get("args", {}))
    except (GateError, RuntimeError) as exc:
        reply["error"] = str(exc)
    except ValueError as exc:
        reply["error"] = (
            str(exc)
            if request.get("op") in ("settings", "research")
            else "Invalid request."
        )
    except Exception as exc:
        reply["error"] = f"Engine error ({type(exc).__name__})"
    print(json.dumps(reply, allow_nan=False), flush=True)


async def main():
    folder = Path(os.environ["LOCALAPPDATA"]) / "Pixel Studio"
    async with aiohttp.ClientSession(cookie_jar=aiohttp.DummyCookieJar()) as session:
        studio = Studio(session, folder)
        pending = {
            asyncio.create_task(studio.gate.monitor()),
            asyncio.create_task(studio.research.monitor()),
            asyncio.create_task(studio.start()),
        }
        try:
            while line := await asyncio.to_thread(sys.stdin.buffer.readline):
                try:
                    msg = json.loads(line)
                except ValueError:
                    continue
                task = asyncio.create_task(respond(studio, msg))
                pending.add(task)
                task.add_done_callback(pending.discard)
        finally:
            for task in pending:
                task.cancel()
            studio.sources.stop()
            studio.research.stop()
            await studio.events.stop()
            await asyncio.gather(*pending, return_exceptions=True)


if __name__ == "__main__":
    if sys.argv[1:] == ["--check-vault"]:
        key = "self-test/" + secrets.token_hex(16)
        value = secrets.token_urlsafe(32)
        try:
            vault.write(key, value)
            if vault.read(key) != value:
                raise RuntimeError("Credential Manager round-trip failed")
        finally:
            vault.write(key, "")
        print("Frozen engine credential round-trip passed")
    else:
        asyncio.run(main())
