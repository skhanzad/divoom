"""Read a JSON hook event from stdin or argv. Publish lifecycle metadata only."""

import json
import sys

from pixel_event import publish


def summarize(event):
    kind = str(
        event.get("hook_event_name")
        or event.get("type")
        or event.get("event")
        or "unknown"
    )
    states = {
        "UserPromptSubmit": "working",
        "PreToolUse": "working",
        "PostToolUse": "working",
        "Stop": "complete",
        "agent-turn-complete": "complete",
        "SessionEnd": "idle",
        "PostToolUseFailure": "error",
        "Notification": "attention",
    }
    return {
        "status": states.get(kind, kind)[:64],
        "event": kind[:64],
        "tool": str(event.get("tool_name", ""))[:64],
    }


if __name__ == "__main__":
    try:
        event = json.loads(sys.argv[1]) if len(sys.argv) > 1 else json.load(sys.stdin)
        publish("agent", summarize(event))
    except (ValueError, OSError, RuntimeError, AttributeError) as exc:
        print("Pixel Studio hook skipped", type(exc).__name__, file=sys.stderr)
