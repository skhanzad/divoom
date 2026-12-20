"""Opt-in tests for services installed on the development machine. No device writes."""

import asyncio
import json
import os
import secrets
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import aiohttp

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "backend"))
import vault
from events import Events
from sources import Sources, validate


async def run():
    # Use a process-local test key. Never replace user credentials or settings.
    key = secrets.token_urlsafe(24)
    vault.read = lambda k: key if k == "events" else ""
    async with aiohttp.ClientSession() as session:
        sources = Sources(session)
        sources.configure(
            validate(
                {
                    "latitude": 52.52,
                    "longitude": 13.41,
                    "repo": "tauri-apps/tauri",
                    "spotify": True,
                    "gpu": True,
                }
            )
        )
        events = Events(sources)
        await events.start()
        try:
            env = {**os.environ, "PIXEL_STUDIO_KEY": key}

            async def script(*args):
                proc = await asyncio.create_subprocess_exec(
                    *args, env=env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT
                )
                out, _ = await asyncio.wait_for(proc.communicate(), 90)
                if proc.returncode:
                    raise RuntimeError(out.decode(errors="replace")[-1200:])

            await script(
                sys.executable,
                "examples/agent_hook.py",
                json.dumps({"hook_event_name": "PreToolUse", "tool_name": "Test"}),
            )
            assert sources.snapshot()["values"]["agent.status"] == "working"
            await script(
                sys.executable, "examples/pixel_event.py", "custom.job", "done=9"
            )
            assert sources.snapshot()["values"]["custom.job.done"] == 9
            print("Agent and Python event clients passed.")
            blender = shutil.which("blender") or next(
                iter(
                    sorted(
                        Path(os.environ["ProgramFiles"]).glob(
                            "Blender Foundation/Blender */blender.exe"
                        ),
                        reverse=True,
                    )
                ),
                None,
            )
            if blender:
                with tempfile.TemporaryDirectory() as temp:
                    setup = "import bpy; s=bpy.context.scene; s.render.engine='BLENDER_WORKBENCH'; s.render.resolution_x=32; s.render.resolution_y=32; s.render.resolution_percentage=100"
                    await script(
                        str(blender),
                        "-b",
                        "--factory-startup",
                        "--python-exit-code",
                        "1",
                        "--python",
                        "examples/blender_progress.py",
                        "--python-expr",
                        setup,
                        "-o",
                        str(Path(temp) / "frame"),
                        "-s",
                        "1",
                        "-e",
                        "2",
                        "-a",
                    )
                    assert sources.snapshot()["values"]["blender.progress"] == 100
                    assert sources.snapshot()["values"]["blender.frame"] == 2
                    print("Blender animation hook passed.")
            for _ in range(25):
                if "Connecting" not in sources.state.values():
                    break
                await asyncio.sleep(0.5)
            print(sources.state)
            assert all(v == "Live" for v in sources.state.values())
        finally:
            sources.stop()
            await events.stop()


if __name__ == "__main__":
    asyncio.run(run())
