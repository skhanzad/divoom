import { createRoot } from "react-dom/client";
import { invoke } from "@tauri-apps/api/core";
import { ResearchDesk } from "./ResearchDesk";
import { useState, useRef, useEffect } from "react";
import { get, set } from "idb-keyval";
import {
  Activity,
  Telescope,
  Cast,
  ChevronDown,
  Columns3,
  Eraser,
  FilePlus,
  FolderOpen,
  Grid2x2,
  ImageDown,
  Maximize,
  Minus,
  Monitor,
  MousePointer2,
  PanelTop,
  Pencil,
  Pipette,
  Plus,
  Radio,
  Redo2,
  Save,
  Square,
  Type,
  Undo2,
  Wifi,
} from "lucide-react";
import { assets, sprite, surface } from "./art";
import {
  blank,
  clamp,
  layer,
  move,
  position,
  ProjectSchema,
  resolve,
  starter,
  uid,
  type Layer,
  type Project,
} from "./model";
import { importSprites, picture, preload, render, stroke } from "./render";
import { desktop, saveAs } from "./bridge";
import { useOutput } from "./useOutput";
import { Library } from "./Library";
import { Inspector } from "./Inspector";
import { Timeline, drag, type Edit } from "./Timeline";
import { Device, Sources } from "./Settings";
import { screens } from "./controls";
import "@fontsource-variable/inter";
import "@fontsource/ibm-plex-mono/400.css";
import "./style.css";

const tools = [
  ["Select", MousePointer2, "V"],
  ["Pencil", Pencil, "B"],
  ["Eraser", Eraser, "E"],
  ["Eyedropper", Pipette, "I"],
  ["Text", Type, "T"],
] as const;
const storageKey = "pixel-project-v1";
function App({
  start,
  warning,
  launch,
}: {
  start: Project;
  warning: string;
  launch: boolean;
}) {
  const [research, setResearch] = useState(
    launch || localStorage.getItem("workspace") === "research",
  );
  const autoStart = useRef(launch);
  const [p, setProject] = useState(start),
    project = useRef(p);
  const [saved, setSaved] = useState("Saved locally");
  const history = useRef<{
    past: Project[];
    future: Project[];
    group?: string;
    last: number;
  }>({ past: [], future: [], last: 0 });
  const [sel, select] = useState(p.layers[0]?.id ?? "");
  const [tool, pick] = useState("Select"),
    [color, tint] = useState("#ffb45e"),
    [brush, size] = useState(2);
  const [grid, showGrid] = useState(false),
    [split, divide] = useState(true),
    [zoom, magnify] = useState(1);
  const [menu, open] = useState(false),
    [modal, dialog] = useState(""),
    [notice, say] = useState(warning);
  const [time, setTime] = useState(0),
    [playing, run] = useState(false),
    [loop, repeat] = useState(true);
  const {
    status,
    engine,
    live,
    broadcast,
    mask,
    setMask,
    hz,
    setHz,
    canvas,
    preview,
    refresh,
    mirror,
    painting,
    png,
    send,
    mark,
  } = useOutput(p, time, say, research);
  useEffect(() => {
    localStorage.setItem("workspace", research ? "research" : "studio");
  }, [research]);
  useEffect(() => {
    if (autoStart.current && status.gate.online && research) {
      autoStart.current = false;
      setMask(screens);
      broadcast(true);
    }
  }, [status.gate.online, research]);
  const [point, hover] = useState<number[]>([]);
  const files = useRef<HTMLInputElement>(null),
    loadFile = useRef<HTMLInputElement>(null);
  const item = p.layers.find((o) => o.id === sel);
  const visible = item ? resolve(item, time, status.values) : null;
  useEffect(() => {
    if (!notice) return;
    const id = setTimeout(() => say(""), 5000);
    return () => clearTimeout(id);
  }, [notice]);
  const edit: Edit = (next, g) => {
    const h = history.current;
    if (!g || h.group !== g || performance.now() - h.last > 700)
      h.past = [...h.past.slice(-79), project.current];
    h.future = [];
    h.group = g;
    h.last = performance.now();
    project.current = next;
    setProject(next);
  };
  function undo(redo = false) {
    const h = history.current;
    const prev = (redo ? h.future : h.past).pop();
    if (!prev) return;
    (redo ? h.past : h.future).push(p);
    h.group = undefined;
    project.current = prev;
    setProject(prev);
    seek(Math.min(prev.duration, time));
    if (!prev.layers.some((l) => l.id === sel))
      select(prev.layers[0]?.id || "");
  }
  useEffect(() => {
    if (p === start && warning) return;
    setSaved("Saving…");
    const id = setTimeout(
      () =>
        set(storageKey, p)
          .then(() => setSaved("Saved locally"))
          .catch(() => setSaved("Save failed · export a copy")),
      200,
    );
    return () => clearTimeout(id);
  }, [p]);
  function patch(v: Partial<Layer>, group?: string) {
    edit(
      { ...p, layers: p.layers.map((l) => (l === item ? { ...l, ...v } : l)) },
      group,
    );
  }
  function insert(o: Layer) {
    const prev = project.current;
    if (prev.layers.length >= 256) {
      say("Layer limit reached");
      return;
    }
    edit({ ...prev, layers: [o, ...prev.layers] });
    select(o.id);
    pick("Select");
  }
  function add(id: string, x = 320, y = 64) {
    if (id === "paint") {
      insert(layer("paint", "Pixel layer", 0, 0, 640, 128, p.duration));
      pick("Pencil");
      return;
    }
    if (id === "text") {
      insert(layer("text", "Text", x - 52, y - 10, 104, 18, p.duration));
      return;
    }
    const big = sprite(id).width === 640;
    const o = layer(
      id,
      assets.find((a) => a[0] === id)![1],
      big ? 0 : x - 24,
      big ? 0 : y - 20,
      big ? 640 : 48,
      big ? 128 : 40,
      p.duration,
    );
    insert(o);
  }
  function remove() {
    if (!item || item.locked) return;
    edit({ ...p, layers: p.layers.filter((o) => o !== item) });
    select("");
  }
  function duplicate() {
    if (item)
      insert({
        ...item,
        id: uid(),
        name: item.name + " copy",
        x: item.x + 6,
        keys: item.keys.map((k) => ({ ...k, x: k.x + 6 })),
        locked: false,
      });
  }
  function seek(t: number) {
    run(false);
    setTime(t);
  }
  function play() {
    if (!playing && time >= p.duration) setTime(0);
    run(!playing);
  }
  useEffect(() => {
    if (!playing) return;
    const start = performance.now(),
      origin = time;
    let id = 0;
    function tick(now: number) {
      const elapsed = (now - start) / 1000 + origin;
      if (!loop && elapsed >= p.duration) {
        seek(p.duration);
        return;
      }
      setTime(Math.floor((elapsed % p.duration) * p.fps) / p.fps);
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    // WebView2 pauses requestAnimationFrame when minimized. Sample elapsed
    // time in the background too, subject to the OS timer limits.
    const timer = setInterval(
      () => {
        if (document.hidden) {
          cancelAnimationFrame(id);
          tick(performance.now());
        }
      },
      1000 / Math.min(12, p.fps),
    );
    return () => {
      clearInterval(timer);
      cancelAnimationFrame(id);
    };
  }, [playing, p.duration, p.fps, loop]);
  function coords(e: { clientX: number; clientY: number }) {
    const r = canvas.current!.getBoundingClientRect();
    return [
      Math.floor(((e.clientX - r.left) * 640) / r.width),
      Math.floor(((e.clientY - r.top) * 128) / r.height),
    ];
  }
  function down(e: React.PointerEvent) {
    if (e.button !== 0) return;
    e.preventDefault();
    run(false);
    const [x, y] = coords(e);
    if (x < 0 || x >= 640 || y < 0 || y >= 128) return;
    if (tool === "Text") {
      add("text", x, y);
      return;
    }
    if (tool === "Eyedropper") {
      const rgba = canvas
        .current!.getContext("2d")!
        .getImageData(x, y, 1, 1).data;
      tint(
        "#" +
          [...rgba.slice(0, 3)]
            .map((v) => v.toString(16).padStart(2, "0"))
            .join(""),
      );
      pick("Pencil");
      return;
    }
    if (tool === "Pencil" || tool === "Eraser") {
      if (painting.current) return;
      const existing =
        item &&
        (item.asset === "paint" || item.asset === "image") &&
        !item.locked &&
        item.visible
          ? item
          : undefined;
      if (!existing && tool === "Eraser") {
        say("Select an unlocked paint layer to erase.");
        return;
      }
      const o =
        existing ?? layer("paint", "Pixel layer", 0, 0, 640, 128, p.duration);
      const placed = resolve(o, time, status.values);
      if (!placed.visible) {
        say("Move the playhead into the active clip.");
        return;
      }
      const index =
        Math.floor((time - placed.start) * placed.speed + 1e-6) %
        (o.frames.length || 1);
      const source = o.frames.length ? picture(o.frames[index]) : null;
      const c = surface(
        source?.naturalWidth || 640,
        source?.naturalHeight || 128,
      );
      if (source) c.drawImage(source, 0, 0);
      const local = ([a, b]: number[]) => [
        clamp(Math.floor(((a - placed.x) * c.canvas.width) / o.w), -640, 1280),
        clamp(Math.floor(((b - placed.y) * c.canvas.height) / o.h), -128, 256),
      ];
      let prev = local([x, y]);
      const temp = existing ? p : { ...p, layers: [o, ...p.layers] };
      painting.current = true;
      const draw = (next: number[]) => {
        stroke(c, prev, next, brush, tool === "Pencil" ? color : "");
        prev = next;
        render(canvas.current!, temp, time, status.values, {
          id: o.id,
          canvas: c.canvas,
        });
        mirror();
      };
      draw(prev);
      drag(
        (ev) => draw(local(coords(ev))),
        async () => {
          const url = c.canvas.toDataURL();
          try {
            await picture(url).decode();
            const frames = [...o.frames];
            frames[index] = url;
            const painted = { ...o, frames };
            const current = project.current;
            edit({
              ...current,
              layers: existing
                ? current.layers.map((l) => (l.id === o.id ? painted : l))
                : [painted, ...current.layers],
            });
            select(o.id);
          } finally {
            painting.current = false;
          }
        },
      );
      return;
    }
    const hit = p.layers.find((l) => {
      const b = resolve(l, time, status.values);
      if (
        l.locked ||
        !b.visible ||
        x < b.x ||
        x >= b.x + b.w ||
        y < b.y ||
        y >= b.y + b.h
      )
        return false;
      if (l.asset === "paint" && l.frames.length) {
        const c = surface(1, 1);
        c.drawImage(
          picture(
            l.frames[
              Math.floor((time - l.start) * b.speed + 1e-6) % l.frames.length
            ],
          ),
          b.x - x,
          b.y - y,
          b.w,
          b.h,
        );
        return c.getImageData(0, 0, 1, 1).data[3] > 0;
      }
      return true;
    });
    select(hit?.id ?? "");
    if (!hit) return;
    const a = position(hit, time),
      group = uid();
    drag((ev) => {
      const [xx, yy] = coords(ev);
      const next = move(hit, time, {
        x: clamp(a.x + xx - x, -2048, 2048),
        y: clamp(a.y + yy - y, -2048, 2048),
      });
      edit(
        { ...p, layers: p.layers.map((o) => (o === hit ? next : o)) },
        group,
      );
    });
  }
  async function importImages(list: File[], xy = [320, 64]) {
    try {
      insert(await importSprites(list, p.duration, xy[0], xy[1]));
    } catch (e) {
      say(String(e));
    }
  }
  async function exportFile(image = false) {
    open(false);
    try {
      if (await saveAs(image ? png() : JSON.stringify(p), image))
        say(image ? "PNG exported" : "Project saved");
    } catch (e) {
      say(String(e));
    }
  }
  function replace(next: Project) {
    broadcast(false);
    seek(0);
    select(next.layers[0]?.id ?? "");
    edit(next);
    open(false);
    pick("Select");
  }
  async function load(file: File) {
    try {
      if (file.size > 64e6) throw Error();
      const next = ProjectSchema.parse(JSON.parse(await file.text()));
      if (
        next.layers.some(
          (l) =>
            !["image", "paint", "text", ...assets.map((a) => a[0])].includes(
              l.asset,
            ),
        )
      )
        throw Error();
      await preload(next);
      replace(next);
    } catch {
      say("Unable to open this project. Check its format and size.");
    }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.key === "Escape") {
        open(false);
        dialog("");
        pick("Select");
        return;
      }
      if (
        modal ||
        research ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      const k = e.key.toUpperCase();
      if (e.ctrlKey || e.metaKey) {
        if (!["S", "Z", "Y", "D", "O"].includes(k)) return;
        e.preventDefault();
        if (k === "S") exportFile();
        else if (k === "D") duplicate();
        else if (k === "O") loadFile.current?.click();
        else undo(k === "Y" || e.shiftKey);
      } else if (k === " ") {
        e.preventDefault();
        play();
      } else if (k === "DELETE") remove();
      else if (k.startsWith("ARROW") && item && !item.locked) {
        e.preventDefault();
        const xy = position(item, time),
          m = e.shiftKey ? 10 : 1;
        patch(
          move(item, time, {
            x: xy.x + (k === "ARROWLEFT" ? -m : k === "ARROWRIGHT" ? m : 0),
            y: xy.y + (k === "ARROWUP" ? -m : k === "ARROWDOWN" ? m : 0),
          }),
          "nudge",
        );
      } else {
        const t = tools.find((a) => a[2] === k);
        if (t) pick(t[0]);
      }
    }
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });
  const connected = status.gate.online && engine;
  return (
    <main
      onPointerDown={(e) => {
        if (!(e.target as Element).closest(".project")) open(false);
      }}
    >
      <header className="top">
        <div className="brand">
          <img src={new URL("../mark.svg", import.meta.url).href} />
          Pixel Studio
        </div>
        {!research && (
          <>
            <div className="project">
              <input
                aria-label="Project name"
                value={p.name}
                onChange={(e) => edit({ ...p, name: e.target.value }, "name")}
                style={{
                  width: Math.min(170, Math.max(64, p.name.length * 7.9 + 14)),
                }}
              />
              <button title="Project menu" onClick={() => open(!menu)}>
                <ChevronDown />
              </button>
              {menu && (
                <div className="menu">
                  <button onClick={() => replace(blank())}>
                    <FilePlus />
                    New project
                  </button>
                  <button
                    onClick={() => {
                      loadFile.current?.click();
                      open(false);
                    }}
                  >
                    <FolderOpen />
                    Open project
                  </button>
                  <button onClick={() => exportFile()}>
                    <Save />
                    Save a copy
                  </button>
                  <button onClick={() => exportFile(true)}>
                    <ImageDown />
                    Export PNG
                  </button>
                  <button onClick={() => replace(starter())}>
                    <PanelTop />
                    Open starter scene
                  </button>
                </div>
              )}
            </div>
            <div className="sep" />
            <button
              title="Undo · Ctrl Z"
              disabled={!history.current.past.length}
              onClick={() => undo()}
            >
              <Undo2 />
            </button>
            <button
              title="Redo · Ctrl Y"
              disabled={!history.current.future.length}
              onClick={() => undo(true)}
            >
              <Redo2 />
            </button>
            <button title="Save a copy · Ctrl S" onClick={() => exportFile()}>
              <Save />
            </button>
          </>
        )}
        {research && (
          <div className="modeName">
            <Telescope /> Research
          </div>
        )}
        <div className="spacer" />
        <button
          className="switchDesk"
          onClick={() => {
            autoStart.current = false;
            run(false);
            broadcast(false);
            setResearch(!research);
            open(false);
            hover([]);
          }}
        >
          {research ? (
            <>
              <PanelTop /> Studio
            </>
          ) : (
            <>
              <Telescope /> Research
            </>
          )}
        </button>
        <button onClick={() => dialog("sources")}>
          <Activity />
          Data sources
        </button>
        <button className="device" onClick={() => dialog("device")}>
          <span className={connected ? "greenDot" : "amberDot"} />
          Times Gate
          <ChevronDown />
        </button>
        <button
          className="primary"
          onClick={() => {
            if (live) broadcast(false);
            else if (!connected || !mask.length) dialog("device");
            else broadcast(true);
          }}
        >
          {live ? <Square /> : <Cast />}
          {live ? "Stop live" : "Go live"}
        </button>
      </header>
      {research ? (
        <ResearchDesk {...{ status, canvas, mark, say, mask, live }} />
      ) : (
        <>
          <Library
            {...{ p, edit, select, sel, add }}
            upload={() => files.current?.click()}
          />
          <section className="middle">
            <div className="toolbar">
              {tools.map(([id, Icon, shortcut]) => (
                <button
                  key={id}
                  title={id + " · " + shortcut}
                  aria-label={id}
                  className={tool === id ? "active" : ""}
                  onClick={() => pick(id)}
                >
                  <Icon />
                </button>
              ))}
              <div className="sep" />
              <input
                aria-label="Brush color"
                type="color"
                value={color}
                onChange={(e) => tint(e.target.value)}
              />
              {["Pencil", "Eraser"].includes(tool) && (
                <select
                  aria-label="Brush size"
                  value={brush}
                  onChange={(e) => size(+e.target.value)}
                >
                  {[1, 2, 3, 4, 6, 8, 12, 16].map((n) => (
                    <option key={n} value={n}>
                      {n} px
                    </option>
                  ))}
                </select>
              )}
              <div className="spacer" />
              <button
                title="Grid"
                className={grid ? "active" : ""}
                onClick={() => showGrid(!grid)}
              >
                <Grid2x2 />
              </button>
              <button
                title="Screen guides"
                className={split ? "active" : ""}
                onClick={() => divide(!split)}
              >
                <Columns3 />
              </button>
              <div className="sep" />
              <button
                title="Zoom out"
                disabled={zoom === 1}
                onClick={() => magnify(Math.max(1, zoom / 2))}
              >
                <Minus />
              </button>
              <button title="Fit canvas" onClick={() => magnify(1)}>
                <code>{zoom * 100}%</code>
              </button>
              <button
                title="Zoom in"
                disabled={zoom >= 8}
                onClick={() => magnify(zoom * 2)}
              >
                <Plus />
              </button>
              <button title="Fit to workspace" onClick={() => magnify(1)}>
                <Maximize />
              </button>
            </div>
            <div className="stage scroll">
              <div className="pan" style={{ width: zoom * 100 + "%" }}>
                <div
                  className="artboard"
                  style={{
                    cursor: tool === "Select" ? "default" : "crosshair",
                  }}
                  onPointerDown={down}
                  onPointerMove={(e) => hover(coords(e))}
                  onPointerLeave={() => hover([])}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    const id = e.dataTransfer.getData("asset");
                    const [x, y] = coords(e);
                    if (id) add(id, x, y);
                    else if (e.dataTransfer.files.length)
                      importImages([...e.dataTransfer.files], [x, y]);
                  }}
                >
                  <canvas ref={canvas} width={640} height={128} />
                  {split &&
                    screens.map((i) => (
                      <div
                        className="guide"
                        key={i}
                        style={{ left: i * 20 + "%" }}
                      >
                        <span>0{i + 1}</span>
                      </div>
                    ))}
                  {grid && (
                    <div
                      className="grid"
                      style={{
                        backgroundSize:
                          zoom >= 4 ? "0.15625% 0.78125%" : "1.25% 6.25%",
                      }}
                    />
                  )}
                  {tool === "Select" &&
                    visible?.visible &&
                    !visible.locked &&
                    !playing && (
                      <div
                        className="bounds"
                        style={{
                          left: visible.x / 6.4 + "%",
                          top: visible.y / 1.28 + "%",
                          width: visible.w / 6.4 + "%",
                          height: visible.h / 1.28 + "%",
                        }}
                      >
                        <i />
                        <i />
                        <i />
                        <i />
                      </div>
                    )}
                </div>
              </div>
            </div>
            <div className="preview">
              <div className="row">
                <b>
                  <Monitor />
                  Device preview
                </b>
                <button onClick={() => dialog("device")}>
                  <span className={connected ? "greenDot" : "amberDot"} />
                  {live && connected
                    ? "Live output"
                    : connected
                      ? "Connected"
                      : "Simulation"}
                  <ChevronDown />
                </button>
              </div>
              <div className="hardware">
                <canvas ref={preview} width={696} height={128} />
              </div>
            </div>
            <Timeline
              {...{ p, edit, sel, select, time, seek, playing, play, loop }}
              setLoop={() => repeat(!loop)}
              add={() => add("paint")}
            />
          </section>
          <Inspector
            {...{ item, time, remove, duplicate, seek }}
            patch={(v) =>
              patch(
                v,
                v.frames || v.keys || v.rules
                  ? undefined
                  : sel + Object.keys(v).join(),
              )
            }
            data={status.values}
            bg={p.background}
            background={(background) => edit({ ...p, background }, "bg")}
          />
        </>
      )}
      <footer>
        <span>
          <span className={engine ? "greenDot" : "amberDot"} />
          {engine
            ? "Engine online"
            : desktop
              ? "Engine unavailable"
              : "Browser preview"}
        </span>
        <span>
          <PanelTop /> 640 × 128 px
        </span>
        <span>5 displays</span>
        <span>{point.length ? "X " + point[0] + "  Y " + point[1] : ""}</span>
        <div className="spacer" />
        <span>{research ? "Research desk" : saved}</span>
        <span>
          <Wifi />
          {connected
            ? status.gate.host + " · " + status.gate.revision
            : "Offline"}
        </span>
        <span>
          <Radio />
          {hz} Hz
        </span>
      </footer>
      <input
        hidden
        type="file"
        multiple
        ref={files}
        accept="image/png,image/webp,image/jpeg,image/gif"
        onChange={(e) => {
          if (e.target.files?.length) importImages([...e.target.files]);
          e.target.value = "";
        }}
      />
      <input
        hidden
        type="file"
        ref={loadFile}
        accept=".pixel,.json"
        onChange={(e) => {
          if (e.target.files?.length) load(e.target.files[0]);
          e.target.value = "";
        }}
      />
      {notice && (
        <div className="toast" onClick={() => say("")}>
          {notice}
        </div>
      )}
      {modal === "device" && (
        <Device
          {...{ status, refresh, mask, setMask, hz, setHz, send }}
          close={() => dialog("")}
          stop={() => broadcast(false)}
        />
      )}
      {modal === "sources" && (
        <Sources {...{ status, refresh }} close={() => dialog("")} />
      )}
    </main>
  );
}
async function init() {
  let start = starter(),
    warning = "";
  try {
    const saved = await get(storageKey);
    if (saved) {
      const next = ProjectSchema.parse(saved);
      await preload(next);
      start = next;
    }
  } catch {
    warning = "Could not load the last local project. Opening starter scene.";
  }
  const launch =
    desktop && (await invoke<boolean>("research_launch").catch(() => false));
  createRoot(document.getElementById("root")!).render(
    <App {...{ start, warning, launch }} />,
  );
}
init();
