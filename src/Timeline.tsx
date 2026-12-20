import { useRef } from "react";
import {
  CirclePlus,
  Diamond,
  Eye,
  EyeOff,
  Film,
  Lock,
  Pause,
  Play,
  Repeat2,
  SkipBack,
  StepBack,
  StepForward,
  Unlock,
} from "lucide-react";
import {
  clamp,
  keyAt,
  resizeDuration,
  type Layer,
  type Project,
} from "./model";
import { NumberBox } from "./controls";
export const tracks = ["#9e85ff", "#36cbb6", "#62a6fc", "#f3ad59", "#e485bd"];
export function drag(fn: (e: PointerEvent) => void, end?: () => void) {
  const finish = () => {
    window.removeEventListener("pointermove", fn);
    window.removeEventListener("pointerup", finish);
    window.removeEventListener("pointercancel", finish);
    end?.();
  };
  window.addEventListener("pointermove", fn);
  window.addEventListener("pointerup", finish);
  window.addEventListener("pointercancel", finish);
}
export type Edit = (p: Project, group?: string) => void;
export function Timeline({
  p,
  edit,
  sel,
  select,
  time,
  seek,
  playing,
  play,
  loop,
  setLoop,
  add,
}: {
  p: Project;
  edit: Edit;
  sel: string;
  select: (id: string) => void;
  time: number;
  seek: (t: number) => void;
  playing: boolean;
  play: () => void;
  loop: boolean;
  setLoop: () => void;
  add: () => void;
}) {
  const ruler = useRef<HTMLDivElement>(null);
  const { duration: d, fps } = p;
  const snap = (t: number) => clamp(Math.round(t * fps) / fps, 0, d);
  function scrub(e: React.PointerEvent) {
    const rect = ruler.current!.getBoundingClientRect();
    const apply = (x: number) => seek(snap(((x - rect.left) / rect.width) * d));
    apply(e.clientX);
    drag((ev) => apply(ev.clientX));
  }
  const patch = (l: Layer, v: Partial<Layer>, g?: string) =>
    edit(
      {
        ...p,
        layers: p.layers.map((o) => (l.id === o.id ? { ...o, ...v } : o)),
      },
      g,
    );
  const divisions = Math.min(10, Math.ceil(d));
  const selected = p.layers.find((l) => l.id === sel);
  return (
    <section className="timeline">
      <header>
        <b>
          <Film /> Timeline
        </b>
        <div className="row transport">
          <button title="Start" onClick={() => seek(0)}>
            <SkipBack />
          </button>
          <button
            title="Previous frame"
            onClick={() => seek(snap(time - 1 / fps))}
          >
            <StepBack />
          </button>
          <button
            className="play"
            title={playing ? "Pause" : "Play"}
            onClick={play}
          >
            {playing ? (
              <Pause fill="currentColor" />
            ) : (
              <Play fill="currentColor" />
            )}
          </button>
          <button title="Next frame" onClick={() => seek(snap(time + 1 / fps))}>
            <StepForward />
          </button>
          <button
            className={loop ? "highlight" : ""}
            title="Loop"
            onClick={setLoop}
          >
            <Repeat2 />
          </button>
          <code>
            {String(Math.floor(time / 60)).padStart(2, "0")}:
            {String(Math.floor(time) % 60).padStart(2, "0")}.
            {String(Math.floor((time % 1) * 100)).padStart(2, "0")}
          </code>
        </div>
        <div className="row">
          <NumberBox
            name="s"
            min={1}
            max={120}
            value={d}
            change={(v) => {
              seek(Math.min(v, time));
              edit(resizeDuration(p, v), "duration");
            }}
          />
          <NumberBox
            name="fps"
            min={1}
            max={60}
            value={fps}
            change={(v) => edit({ ...p, fps: v }, "fps")}
          />
        </div>
      </header>
      <div className="tracks scroll">
        <div className="track ruler">
          <div className="trackname">
            <span>LAYERS</span>
            <button title="New paint layer" onClick={add}>
              <CirclePlus />
            </button>
            <button
              title="Add position key"
              disabled={!selected || selected.locked}
              onClick={() =>
                selected && patch(selected, { keys: keyAt(selected, time) })
              }
            >
              <Diamond />
            </button>
          </div>
          <div
            className="lane ticks"
            ref={ruler}
            onPointerDown={scrub}
            style={{ backgroundSize: 100 / divisions / 4 + "% 5px" }}
          >
            {Array.from({ length: divisions }, (_, i) => (
              <small key={i} style={{ left: (i * 100) / divisions + "%" }}>
                {+((i * d) / divisions).toFixed(1)}s
              </small>
            ))}
            <div className="needle" style={{ left: (time / d) * 100 + "%" }} />
          </div>
        </div>
        {p.layers.map((l, i) => {
          function shift(
            e: React.PointerEvent,
            type: "start" | "end" | "clip" | "key",
            index = 0,
          ) {
            e.stopPropagation();
            select(l.id);
            if (type === "key") seek(l.keys[index].at);
            if (l.locked) return;
            const from = e.clientX,
              width = ruler.current!.clientWidth;
            const g = crypto.randomUUID();
            drag((ev) => {
              const dt = ((ev.clientX - from) / width) * d;
              if (type === "key") {
                const old = l.keys[index],
                  at = snap(old.at + dt);
                patch(
                  l,
                  {
                    keys: keyAt(
                      { ...l, keys: l.keys.filter((k) => k !== old) },
                      at,
                      old,
                    ),
                  },
                  g,
                );
                seek(at);
              } else if (type === "start")
                patch(
                  l,
                  {
                    start: Math.max(
                      0,
                      Math.min(l.end - 1 / fps, snap(l.start + dt)),
                    ),
                  },
                  g,
                );
              else if (type === "end")
                patch(
                  l,
                  {
                    end: Math.min(
                      d,
                      Math.max(l.start + 1 / fps, snap(l.end + dt)),
                    ),
                  },
                  g,
                );
              else {
                const shift = clamp(
                  snap(l.start + dt) - l.start,
                  -l.start,
                  d - l.end,
                );
                patch(
                  l,
                  {
                    start: l.start + shift,
                    end: l.end + shift,
                    keys: l.keys.map((k) => ({
                      ...k,
                      at: clamp(k.at + shift, 0, d),
                    })),
                  },
                  g,
                );
              }
            });
          }
          return (
            <div
              key={l.id}
              className={"track " + (l.id === sel ? "chosen" : "")}
              style={
                { "--track": tracks[i % tracks.length] } as React.CSSProperties
              }
            >
              <div className="trackname" onClick={() => select(l.id)}>
                <i />
                <span>{l.name}</span>
                <button
                  title="Visibility"
                  onClick={() => patch(l, { visible: !l.visible })}
                >
                  {l.visible ? <Eye /> : <EyeOff />}
                </button>
                <button
                  title="Lock"
                  onClick={() => patch(l, { locked: !l.locked })}
                >
                  {l.locked ? <Lock /> : <Unlock />}
                </button>
              </div>
              <div
                className="lane"
                onPointerDown={scrub}
                style={{ backgroundSize: 100 / divisions + "% 100%" }}
              >
                <div
                  className="clip"
                  style={{
                    left: (l.start / d) * 100 + "%",
                    width: ((l.end - l.start) / d) * 100 + "%",
                    opacity: l.visible ? 1 : 0.35,
                  }}
                  onPointerDown={(e) => shift(e, "clip")}
                >
                  <i onPointerDown={(e) => shift(e, "start")} />
                  <i onPointerDown={(e) => shift(e, "end")} />
                </div>
                {l.keys.map((k, j) => (
                  <button
                    className="key"
                    title="Drag to retime · double-click to remove"
                    key={j}
                    style={{ left: (k.at / d) * 100 + "%" }}
                    onPointerDown={(e) => shift(e, "key", j)}
                    onDoubleClick={() =>
                      !l.locked &&
                      patch(l, { keys: l.keys.filter((a) => a !== k) })
                    }
                  />
                ))}
                <div
                  className="needle"
                  style={{ left: (time / d) * 100 + "%" }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
