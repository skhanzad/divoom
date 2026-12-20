import { describe, it, expect } from "vitest";
import {
  defaultRule,
  matches,
  starter,
  resizeDuration,
  position,
  resolve,
  keyAt,
  move,
  ProjectSchema,
} from "./model";
describe("composition", () => {
  it("interpolates position and replaces keys", () => {
    const ship = starter().layers[0];
    expect(position(ship, 1)).toEqual({ x: 229, y: 32 });
    const next = move(ship, 2, { x: 8, y: 14 });
    expect(next.keys).toHaveLength(5);
    expect(position(next, 2)).toEqual({ x: 8, y: 14 });
    expect(keyAt(next, 3)).toHaveLength(6);
  });
  it("preserves relative key and clip times", () => {
    const p = resizeDuration(starter(), 4);
    expect(p.layers[0].keys.map((k) => k.at)).toEqual([0, 1, 2, 3, 4]);
    expect(p.layers.every((l) => l.end === 4)).toBe(true);
    expect(ProjectSchema.parse(p)).toEqual(p);
  });
  it("applies ordered rules without altering the base object", () => {
    const ship = starter().layers[0];
    ship.rules = [
      defaultRule(),
      { ...defaultRule(), property: "x", value: "$value" },
      { ...defaultRule(), property: "text", value: "$value%" },
      { ...defaultRule(), property: "color", value: "#ff00ff" },
    ];
    expect(resolve(ship, 0, {}).behavior).toBe("Float");
    expect(resolve(ship, 0, { "system.cpu": 90 })).toMatchObject({
      behavior: "Pulse",
      x: 90,
      text: "90%",
      color: "#ff00ff",
    });
    expect(ship.behavior).toBe("Float");
    expect(matches({ ...defaultRule(), enabled: false }, 99)).toBe(false);
  });
  it("clips visibility and numeric rule results", () => {
    const item = starter().layers[0];
    item.rules = [
      { ...defaultRule(), property: "speed", value: "$value" },
      { ...defaultRule(), property: "visible", value: "true" },
    ];
    expect(resolve(item, 10, { "system.cpu": 450 })).toMatchObject({
      visible: false,
      speed: 100,
    });
  });
});
