import { useState } from "react";
import {
  ChevronDown,
  Copy,
  Diamond,
  Lock,
  Plus,
  SlidersHorizontal,
  Trash2,
  Unlock,
  Workflow,
  X,
} from "lucide-react";
import { NumberBox } from "./controls";
import {
  defaultRule,
  keyAt,
  matches,
  move,
  position,
  resolve,
  properties,
  type Layer,
  type Data,
  type Rule,
} from "./model";
import { sprite } from "./art";
const behaviors = ["Still", "Float", "Blink", "Bounce", "Pulse", "Scroll"];
export function Inspector({
  item: l,
  patch,
  remove,
  duplicate,
  time,
  data,
  bg,
  background,
  seek,
}: {
  seek: (t: number) => void;
  item?: Layer;
  patch: (v: Partial<Layer>) => void;
  remove: () => void;
  duplicate: () => void;
  time: number;
  data: Data;
  bg: string;
  background: (s: string) => void;
}) {
  const [tab, set] = useState("Properties");
  const [fold, toggle] = useState(false);
  const [closed, collapse] = useState(false);
  const xy = l && position(l, time);
  const has = l?.keys.some((k) => Math.abs(k.at - time) < 0.0001);
  return (
    <aside className="inspector">
      <div className="tabs">
        {["Properties", "Rules"].map((name, i) => (
          <button
            key={name}
            className={tab === name ? "on" : ""}
            onClick={() => set(name)}
          >
            {i ? <Workflow /> : <SlidersHorizontal />}
            {name}
            {i && l?.rules.length ? <em>{l.rules.length}</em> : null}
          </button>
        ))}
      </div>
      <div className="scroll">
        {!l || !xy ? (
          <div className="block">
            <b>Canvas</b>
            <p>640 × 128 px · 5 displays</p>
            <label className="row">
              Background
              <input
                type="color"
                value={bg}
                onChange={(e) => background(e.target.value)}
              />
            </label>
            <small>
              Select an object to edit its properties and data rules.
            </small>
          </div>
        ) : (
          <>
            <div className="selection">
              <div className="thumb">
                {l.asset === "text" ? (
                  "T"
                ) : (
                  <img src={l.frames[0] || sprite(l.asset).toDataURL()} />
                )}
              </div>
              <input
                aria-label="Layer name"
                value={l.name}
                onChange={(e) => patch({ name: e.target.value })}
              />
              <button
                title="Lock layer"
                onClick={() => patch({ locked: !l.locked })}
              >
                {l.locked ? <Lock /> : <Unlock />}
              </button>
            </div>
            {tab === "Rules" ? (
              <RuleList
                item={l}
                data={data}
                change={(rules) => patch({ rules })}
              />
            ) : (
              <fieldset disabled={l.locked}>
                <div className="block">
                  <div className="row">
                    <button className="heading" onClick={() => toggle(!fold)}>
                      <ChevronDown className={fold ? "fold" : ""} />
                      Transform
                    </button>
                    <button
                      title={has ? "Remove position key" : "Key position"}
                      className={has ? "highlight" : ""}
                      onClick={() =>
                        patch({
                          keys: has
                            ? l.keys.filter(
                                (k) => Math.abs(k.at - time) > 0.0001,
                              )
                            : keyAt(l, time),
                        })
                      }
                    >
                      <Diamond fill={has ? "currentColor" : "none"} />
                    </button>
                  </div>
                  {!fold && (
                    <div className="form2">
                      {(["x", "y", "w", "h"] as const).map((k) => (
                        <NumberBox
                          key={k}
                          name={k.toUpperCase()}
                          min={k === "w" || k === "h" ? 1 : -2048}
                          value={k === "x" || k === "y" ? xy[k] : l[k]}
                          change={(n) =>
                            patch(
                              k === "x" || k === "y"
                                ? move(l, time, { ...xy, [k]: n })
                                : { [k]: n },
                            )
                          }
                        />
                      ))}
                    </div>
                  )}
                </div>
                <div className="block">
                  <b>Appearance</b>
                  {l.asset === "text" && (
                    <input
                      aria-label="Text"
                      value={l.text}
                      onChange={(e) => patch({ text: e.target.value })}
                    />
                  )}
                  <div className="row">
                    <span>Opacity</span>
                    <output>{l.opacity}%</output>
                  </div>
                  <input
                    aria-label="Opacity"
                    type="range"
                    value={l.opacity}
                    onChange={(e) => patch({ opacity: +e.target.value })}
                  />
                  <label className="row">
                    {l.asset === "text" ? "Color" : "Tint"}
                    <div className="swatch">
                      <input
                        type="color"
                        value={l.color}
                        onChange={(e) => patch({ color: e.target.value })}
                      />
                      {l.color.toUpperCase()}
                    </div>
                    <button
                      title="Reset color"
                      onClick={() => patch({ color: "#ffffff" })}
                    >
                      <X />
                    </button>
                  </label>
                </div>
                <div className="block">
                  <button className="heading" onClick={() => collapse(!closed)}>
                    <ChevronDown className={closed ? "fold" : ""} />
                    Animation
                  </button>
                  {!closed && (
                    <>
                      <label className="row">
                        Behavior
                        <select
                          value={l.behavior}
                          onChange={(e) =>
                            patch({
                              behavior: e.target.value as Layer["behavior"],
                            })
                          }
                        >
                          {behaviors.map((b) => (
                            <option key={b}>{b}</option>
                          ))}
                        </select>
                      </label>
                      <div className="row">
                        <span>Speed</span>
                        <output>{l.speed} fps</output>
                      </div>
                      <input
                        type="range"
                        aria-label="Animation speed"
                        min="0"
                        max="30"
                        value={l.speed}
                        onChange={(e) => patch({ speed: +e.target.value })}
                      />
                      {l.frames.length > 0 && (
                        <Frames
                          layer={l}
                          time={time}
                          speed={resolve(l, time, data).speed}
                          seek={seek}
                          patch={patch}
                        />
                      )}
                    </>
                  )}
                </div>
                <div className="block">
                  <div className="row">
                    <b>Data rules</b>
                    <button
                      title="Add rule"
                      onClick={() => {
                        set("Rules");
                        patch({ rules: [...l.rules, defaultRule()] });
                      }}
                    >
                      <Plus />
                    </button>
                  </div>
                  <button className="soft wide" onClick={() => set("Rules")}>
                    <Workflow />
                    {l.rules.length
                      ? l.rules.length + " rules"
                      : "Bind live data"}
                  </button>
                </div>
                <div className="row block">
                  <button onClick={duplicate}>
                    <Copy /> Duplicate
                  </button>
                  <button title="Delete layer" onClick={remove}>
                    <Trash2 />
                  </button>
                </div>
              </fieldset>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
function Frames({
  layer: l,
  time,
  seek,
  speed,
  patch,
}: {
  layer: Layer;
  time: number;
  seek: (t: number) => void;
  speed: number;
  patch: (v: Partial<Layer>) => void;
}) {
  const index =
    Math.floor(Math.max(0, time - l.start) * speed + 1e-6) % l.frames.length;
  const at = (i: number) => l.start + i / (speed || 1);
  const disabled = (i: number) => (!speed && i > 0) || at(i) > l.end;
  function copy() {
    const frames = [...l.frames];
    frames.splice(index + 1, 0, frames[index]);
    patch({ frames });
    seek(at(index + 1));
  }
  function remove() {
    const frames = l.frames.filter((_, j) => index !== j);
    patch({ frames });
    seek(at(Math.max(index - 1, 0)));
  }
  return (
    <>
      <div className="row">
        Frame {index + 1} of {l.frames.length}
        <button
          title="Duplicate frame"
          disabled={l.frames.length >= 200 || disabled(index + 1)}
          onClick={copy}
        >
          <Copy />
        </button>
        <button
          title="Remove frame"
          disabled={l.frames.length === 1}
          onClick={remove}
        >
          <Trash2 />
        </button>
      </div>
      <div className="frames scroll">
        {l.frames.map((url, i) => (
          <button
            key={i}
            className={index === i ? "active" : "soft"}
            title={"Frame " + (i + 1)}
            disabled={disabled(i)}
            onClick={() => seek(at(i))}
          >
            <img src={url} />
          </button>
        ))}
      </div>
      <small>
        Choose a frame and use the pencil or eraser. Extend the clip to reach
        later frames.
      </small>
    </>
  );
}
function RuleList({
  item,
  data,
  change,
}: {
  item: Layer;
  data: Data;
  change: (a: Rule[]) => void;
}) {
  const fields = new Set([
    ...Object.keys(data),
    "system.cpu",
    "scholar.citations",
    "scholar.h",
    "scholar.i10",
    "scholar.change",
    "papers.title",
    "papers.votes",
    "arxiv.title",
    "news.title",
    "models.title",
    "models.likes",
    "models.downloads",
    "system.ram",
    "gpu.percent",
    "weather.temp",
    "spotify.playing",
    "spotify.title",
    "github.stars",
    "calendar.minutes",
    "blender.progress",
    "agent.status",
    "custom.value",
  ]);
  return (
    <div className="block">
      <small>
        Rules run in order. Use $value for the live reading. When a condition is
        false the underlying property is unchanged.
      </small>
      <datalist id="fields">
        {[...fields].map((k) => (
          <option key={k}>{k}</option>
        ))}
      </datalist>
      {item.rules.map((r, i) => {
        const update = (v: Partial<Rule>) =>
          change(item.rules.map((a, j) => (i === j ? { ...a, ...v } : a)));
        const val = data[r.field];
        return (
          <section className="rule" key={i}>
            <div className="row">
              <label className="toggle">
                <input
                  type="checkbox"
                  checked={r.enabled}
                  onChange={(e) => update({ enabled: e.target.checked })}
                />{" "}
                Rule {i + 1}
              </label>
              <button
                title="Remove rule"
                onClick={() => change(item.rules.filter((_, j) => i !== j))}
              >
                <Trash2 />
              </button>
            </div>
            <label>
              When
              <input
                list="fields"
                value={r.field}
                onChange={(e) => update({ field: e.target.value })}
              />
            </label>
            <div className="form2">
              <select
                aria-label="Condition"
                value={r.op}
                onChange={(e) => update({ op: e.target.value as Rule["op"] })}
              >
                {[">", "<", ">=", "<=", "=", "!=", "always"].map((op) => (
                  <option key={op}>{op}</option>
                ))}
              </select>
              <input
                aria-label="Threshold"
                disabled={r.op === "always"}
                value={r.compare}
                onChange={(e) => update({ compare: e.target.value })}
              />
            </div>
            <small className={matches(r, val) ? "green" : ""}>
              {val === undefined
                ? "Waiting for data"
                : (matches(r, val) ? "Matched · " : "Current · ") + String(val)}
            </small>
            <label>
              Set
              <select
                value={r.property}
                onChange={(e) => {
                  const p = e.target.value as Rule["property"];
                  update({
                    property: p,
                    value: ["behavior", "visible", "color"].includes(p)
                      ? String(item[p])
                      : "$value",
                  });
                }}
              >
                {properties.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            {r.property === "behavior" || r.property === "visible" ? (
              <select
                aria-label="Rule value"
                value={r.value}
                onChange={(e) => update({ value: e.target.value })}
              >
                {(r.property === "visible" ? ["true", "false"] : behaviors)
                  .concat("$value")
                  .map((v) => (
                    <option key={v}>{v}</option>
                  ))}
              </select>
            ) : (
              <div className="row">
                {r.property === "color" && (
                  <input
                    type="color"
                    value={r.value}
                    onChange={(e) => update({ value: e.target.value })}
                  />
                )}
                <input
                  aria-label="Rule value"
                  value={r.value}
                  onChange={(e) => update({ value: e.target.value })}
                />
              </div>
            )}
          </section>
        );
      })}
      <button
        disabled={item.locked}
        className="soft wide"
        onClick={() => change([...item.rules, defaultRule()])}
      >
        <Plus /> Add rule
      </button>
    </div>
  );
}
