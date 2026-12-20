"""Run this saved file in Blender's Text Editor after opening the scene."""

import importlib.util
from pathlib import Path

import bpy

spec = importlib.util.spec_from_file_location(
    "pixel_event", Path(__file__).with_name("pixel_event.py")
)
client = importlib.util.module_from_spec(spec)
spec.loader.exec_module(client)
progress = 0
last_frame = 0


def report(scene, status):
    global progress, last_frame
    # Blender can restore the original playhead before render_complete.
    if status in ("starting", "rendering"):
        last_frame = scene.frame_current
    step = max(1, scene.frame_step)
    count = 1 + max(0, scene.frame_end - scene.frame_start) // step
    if status == "starting":
        progress = 0
    elif status == "rendering":
        progress = min(
            100,
            round(
                100
                * (1 + max(0, scene.frame_current - scene.frame_start) // step)
                / count
            ),
        )
    elif status == "complete":
        progress = 100
    try:
        client.publish(
            "blender",
            dict(status=status, progress=progress, frame=last_frame, total=count),
            ttl=3600,
        )
    except (RuntimeError, OSError) as exc:
        print("Pixel Studio unavailable", type(exc).__name__)


def handler(status):
    def callback(scene, *args):
        report(scene, status)

    callback.pixel_studio = True
    return callback


def register():
    hooks = bpy.app.handlers
    for hook, status in [
        (hooks.render_init, "starting"),
        (hooks.render_write, "rendering"),
        (hooks.render_complete, "complete"),
        (hooks.render_cancel, "cancelled"),
    ]:
        for old in list(hook):
            if getattr(old, "pixel_studio", False):
                hook.remove(old)
        hook.append(handler(status))


register()
