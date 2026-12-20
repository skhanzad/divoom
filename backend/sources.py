"""Small async producers, isolated per connector and sampled on independent clocks."""

import asyncio
import datetime as dt
import math
import os
import re
import subprocess
import time
from pathlib import Path

import icalendar
import psutil
import recurring_ical_events
import vault


def gpu_sample():
    tool = Path(os.environ["SystemRoot"]) / "System32" / "nvidia-smi.exe"
    if tool.is_file():
        row = subprocess.check_output(
            [
                str(tool),
                "--query-gpu=utilization.gpu,temperature.gpu,memory.used",
                "--format=csv,noheader,nounits",
            ],
            creationflags=subprocess.CREATE_NO_WINDOW,
            timeout=4,
            text=True,
        ).splitlines()[0]
        usage, temp, used = map(float, row.split(","))
        return {"percent": usage, "temp": temp, "memoryMB": used}
    import win32pdh as pdh

    query = pdh.OpenQuery()
    try:
        engines = pdh.EnumObjectItems(None, None, "GPU Engine", pdh.PERF_DETAIL_WIZARD)[
            1
        ]
        counters = []
        for name in set(engines):
            if "engtype_3D" in name:
                counters.append(
                    pdh.AddCounter(
                        query, rf"\GPU Engine({name})\Utilization Percentage"
                    )
                )
        if not counters:
            raise ValueError()
        pdh.CollectQueryData(query)
        time.sleep(0.35)
        pdh.CollectQueryData(query)
        return {
            "percent": min(
                100,
                round(
                    sum(
                        pdh.GetFormattedCounterValue(c, pdh.PDH_FMT_DOUBLE)[1]
                        for c in counters
                    ),
                    1,
                ),
            )
        }
    finally:
        pdh.CloseQuery(query)


def agenda(path):
    p = Path(path)
    if p.suffix.lower() != ".ics" or p.stat().st_size > 4_000_000:
        raise ValueError()
    now = dt.datetime.now().astimezone()
    items = recurring_ical_events.of(
        icalendar.Calendar.from_ical(p.read_bytes())
    ).between(now, now + dt.timedelta(days=30))

    def start(event):
        value = event.decoded("DTSTART")
        if not isinstance(value, dt.datetime):
            value = dt.datetime.combine(value, dt.time())
        return value.astimezone()

    if not items:
        return {"title": "", "minutes": -1, "active": False}
    event = min(items, key=start)
    return {
        "title": str(event.get("SUMMARY", ""))[:200],
        "minutes": max(0, round((start(event) - now).total_seconds() / 60)),
        "active": start(event) <= now,
        "start": start(event).strftime("%H:%M"),
    }


async def spotify():
    from winrt.windows.media.control import (
        GlobalSystemMediaTransportControlsSessionManager as Manager,
    )
    from winrt.windows.media.control import (
        GlobalSystemMediaTransportControlsSessionPlaybackStatus as State,
    )

    mgr = await Manager.request_async()
    for session in mgr.get_sessions():
        if "spotify" in session.source_app_user_model_id.lower():
            info = await session.try_get_media_properties_async()
            return dict(
                title=info.title,
                artist=info.artist,
                album=info.album_title,
                playing=session.get_playback_info().playback_status == State.PLAYING,
            )
    return dict(title="", artist="", album="", playing=False)


def validate(options):
    config = {
        k: str(options.get(k, "")).strip()
        for k in ("repo", "calendar", "latitude", "longitude")
    }
    if config["repo"] and not re.fullmatch(
        r"[\w.-]+/[\w.-]+", config["repo"], re.ASCII
    ):
        raise ValueError("Use owner/repository for GitHub.")
    if config["latitude"] or config["longitude"]:
        for key, bound in [("latitude", 90), ("longitude", 180)]:
            try:
                x = float(config[key])
                if math.isfinite(x) and abs(x) <= bound:
                    continue
            except ValueError:
                pass
            raise ValueError("Enter valid latitude and longitude.")
    for key in ("spotify", "gpu", "events", "discovery"):
        config[key] = bool(options.get(key, False))
    return config


class Sources:
    def __init__(self, session):
        self.session = session
        self.values = {}
        self.state = {}
        self.tasks = []
        self.expiry = {}

    async def poll(self, name, interval, fetch):
        while True:
            try:
                value = await asyncio.wait_for(fetch(), timeout=12)
                self.values[name] = value
                self.state[name] = "Live"
            except Exception as exc:
                self.values.pop(name, None)
                self.state[name] = f"Unavailable ({type(exc).__name__})"
            await asyncio.sleep(interval)

    def configure(self, cfg):
        self.stop()
        self.state.clear()
        self.values.clear()
        self.expiry.clear()

        def register(name, interval, fetch):
            self.state[name] = "Connecting"
            self.tasks.append(asyncio.create_task(self.poll(name, interval, fetch)))

        async def system():
            ram = psutil.virtual_memory()
            return {
                "cpu": psutil.cpu_percent(),
                "ram": ram.percent,
                "usedGB": round(ram.used / 2**30, 1),
            }

        async def weather():
            async with self.session.get(
                "https://api.open-meteo.com/v1/forecast",
                params={
                    "latitude": cfg["latitude"],
                    "longitude": cfg["longitude"],
                    "current": "temperature_2m,relative_humidity_2m,weather_code,wind_speed_10m",
                },
            ) as r:
                r.raise_for_status()
                data = (await r.json())["current"]
                return dict(
                    temp=data["temperature_2m"],
                    humidity=data["relative_humidity_2m"],
                    code=data["weather_code"],
                    wind=data["wind_speed_10m"],
                )

        async def github():
            key = vault.read("github")
            async with self.session.get(
                "https://api.github.com/repos/" + cfg["repo"],
                allow_redirects=False,
                headers={"Authorization": "Bearer " + key} if key else {},
            ) as r:
                r.raise_for_status()
                data = await r.json()
                return dict(
                    stars=data["stargazers_count"],
                    forks=data["forks_count"],
                    issues=data["open_issues_count"],
                )

        register("system", 1, system)
        if cfg["gpu"]:
            register("gpu", 3, lambda: asyncio.to_thread(gpu_sample))
        if cfg["spotify"]:
            register("spotify", 3, spotify)
        if cfg["repo"]:
            register("github", 120, github)
        if cfg["latitude"]:
            register("weather", 600, weather)
        if cfg["calendar"]:
            register("calendar", 60, lambda: asyncio.to_thread(agenda, cfg["calendar"]))

    def push(self, data):
        if not isinstance(data, dict):
            raise ValueError()
        name = data.get("source")
        fields = data.get("values")
        ttl = data.get("ttl", 300)
        if (
            not isinstance(name, str)
            or not re.fullmatch(
                r"(agent|blender|custom(?:\.[a-zA-Z0-9_-]{1,32})?)", name
            )
            or not isinstance(fields, dict)
            or not 1 <= len(fields) <= 64
            or type(ttl) is not int
            or not 1 <= ttl <= 86400
            or name not in self.expiry
            and len(self.expiry) >= 64
        ):
            raise ValueError()
        for k, v in fields.items():
            if (
                not re.fullmatch(r"[a-zA-Z0-9_-]{1,48}", k)
                or type(v) not in (str, int, float, bool)
                or len(str(v)) > 256
                or type(v) is float
                and not math.isfinite(v)
            ):
                raise ValueError()
        self.values[name] = fields
        self.expiry[name] = time.monotonic() + ttl
        self.state[name] = "Live"

    def snapshot(self):
        for key, deadline in list(self.expiry.items()):
            if deadline < time.monotonic():
                self.values.pop(key, None)
                self.state.pop(key, None)
                self.expiry.pop(key)
        return {
            "values": {
                f"{name}.{k}": v
                for name, row in self.values.items()
                for k, v in row.items()
            },
            "sources": self.state,
        }

    def stop(self):
        for t in self.tasks:
            t.cancel()
        self.tasks.clear()
