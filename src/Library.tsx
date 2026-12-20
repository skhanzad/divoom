import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Boxes,
  Eye,
  EyeOff,
  ImagePlus,
  Layers,
  Lock,
  Plus,
  Search,
  Unlock,
} from "lucide-react";
import { assets, sprite } from "./art";
import type { Project } from "./model";
import { tracks, type Edit } from "./Timeline";
export function Library({
  p,
  edit,
  sel,
  select,
  add,
  upload,
}: {
  p: Project;
  edit: Edit;
  sel: string;
  select: (s: string) => void;
  add: (id: string) => void;
  upload: () => void;
}) {
  const [layers, show] = useState(false),
    [q, search] = useState("");
  const [category, set] = useState("All assets");
  const list = assets.filter(
    ([, name], i) =>
      name.toLowerCase().includes(q.toLowerCase()) &&
      (category === "All assets" ||
        (category === "Sprites" ? i < 10 : i >= 10)),
  );
  function reorder(i: number, j: number) {
    const next = [...p.layers];
    next.splice(j, 0, ...next.splice(i, 1));
    edit({ ...p, layers: next });
  }
  return (
    <aside className="library">
      <div className="tabs">
        <button className={!layers ? "on" : ""} onClick={() => show(false)}>
          <Boxes />
          Assets
        </button>
        <button className={layers ? "on" : ""} onClick={() => show(true)}>
          <Layers />
          Layers
        </button>
      </div>
      {layers ? (
        <>
          <div className="scroll layerList">
            {p.layers.map((l, i) => {
              function update(key: "visible" | "locked") {
                edit({
                  ...p,
                  layers: p.layers.map((a) =>
                    a === l ? { ...a, [key]: !a[key] } : a,
                  ),
                });
              }
              return (
                <div
                  key={l.id}
                  draggable
                  onDragStart={(e) =>
                    e.dataTransfer.setData("layer", String(i))
                  }
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    const from = e.dataTransfer.getData("layer");
                    if (from) reorder(+from, i);
                  }}
                  onClick={() => select(l.id)}
                  className={"layerRow " + (sel === l.id ? "active" : "")}
                >
                  <div className="row">
                    <i style={{ background: tracks[i % tracks.length] }} />
                    <b>{l.name}</b>
                  </div>
                  <div className="row">
                    <button
                      title="Move up"
                      disabled={i === 0}
                      onClick={() => reorder(i, i - 1)}
                    >
                      <ArrowUp />
                    </button>
                    <button
                      title="Move down"
                      disabled={i === p.layers.length - 1}
                      onClick={() => reorder(i, i + 1)}
                    >
                      <ArrowDown />
                    </button>
                    <button
                      title="Show or hide"
                      onClick={() => update("visible")}
                    >
                      {l.visible ? <Eye /> : <EyeOff />}
                    </button>
                    <button
                      title="Lock or unlock"
                      onClick={() => update("locked")}
                    >
                      {l.locked ? <Lock /> : <Unlock />}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
          <div className="bottom">
            <button className="soft wide" onClick={() => add("paint")}>
              <Plus /> New paint layer
            </button>
          </div>
        </>
      ) : (
        <>
          <div className="search">
            <Search />
            <input
              aria-label="Search assets"
              placeholder="Search assets"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <div className="row category">
            <select
              aria-label="Asset category"
              value={category}
              onChange={(e) => set(e.target.value)}
            >
              <option>All assets</option>
              <option>Sprites</option>
              <option>Scenery</option>
            </select>
            <small>{list.length}</small>
          </div>
          <div className="scroll cards">
            {list.map(([id, name]) => (
              <button
                key={id}
                draggable
                onDragStart={(e) => e.dataTransfer.setData("asset", id)}
                onClick={() => add(id)}
                title={"Add " + name}
              >
                <div>
                  <img
                    className={sprite(id).width === 640 ? "scene" : ""}
                    src={sprite(id).toDataURL()}
                    draggable={false}
                  />
                </div>
                <span>{name}</span>
              </button>
            ))}
            {!list.length && <small>No matching assets</small>}
          </div>
          <div className="bottom">
            <button className="soft wide" onClick={upload}>
              <ImagePlus /> Import sprites
            </button>
          </div>
        </>
      )}
    </aside>
  );
}
