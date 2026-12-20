import { z } from "zod";
const color = z.string().regex(/^#[\da-f]{6}$/i);
const num = z.number().finite().min(-10000).max(10000);
const behavior = z.enum([
  "Still",
  "Float",
  "Pulse",
  "Blink",
  "Bounce",
  "Scroll",
]);
export const properties = [
  "x",
  "y",
  "speed",
  "opacity",
  "visible",
  "color",
  "behavior",
  "text",
] as const;
export const RuleSchema = z.object({
  field: z.string(),
  op: z.enum([">", "<", "=", "!=", ">=", "<=", "always"]),
  compare: z.string(),
  property: z.enum(properties),
  value: z.string(),
  enabled: z.boolean(),
});
export type Rule = z.infer<typeof RuleSchema>;
export const LayerSchema = z.object({
  id: z.string(),
  name: z.string(),
  asset: z.string(),
  x: num,
  y: num,
  w: num.positive(),
  h: num.positive(),
  visible: z.boolean(),
  locked: z.boolean(),
  opacity: num.min(0).max(100),
  speed: num.min(0).max(100),
  color,
  behavior,
  text: z.string(),
  start: num.nonnegative(),
  end: num.positive(),
  frames: z
    .array(z.string().regex(/^data:image\/(png|jpeg|webp);base64,[\w+/=]+$/))
    .max(200),
  keys: z.array(z.object({ at: num, x: num, y: num })),
  rules: z.array(RuleSchema),
});
export const ProjectSchema = z.object({
  version: z.literal(1),
  name: z.string(),
  fps: z.number().int().min(1).max(60),
  duration: num.min(1).max(120),
  layers: z.array(LayerSchema).max(256),
  background: color,
});
export type Layer = z.infer<typeof LayerSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type Data = Record<string, string | number | boolean>;
export type Key = Layer["keys"][number];
export const clamp = (v: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, v));
export const uid = () => crypto.randomUUID();
export const defaultRule = (): Rule => ({
  field: "system.cpu",
  op: ">",
  compare: "70",
  property: "behavior",
  value: "Pulse",
  enabled: true,
});
export function layer(
  asset: string,
  name: string,
  x: number,
  y: number,
  w: number,
  h: number,
  duration: number,
): Layer {
  return {
    id: uid(),
    asset,
    name,
    x,
    y,
    w,
    h,
    visible: true,
    locked: false,
    opacity: 100,
    speed: 6,
    color: "#ffffff",
    behavior: "Still",
    text: "Pixel Studio",
    start: 0,
    end: duration,
    frames: [],
    keys: [],
    rules: [],
  };
}
export function starter(): Project {
  const ship = layer("ship", "Starship", 183, 24, 48, 32, 8);
  ship.behavior = "Float";
  ship.keys = [0, 2, 4, 6, 8].map((at, i) => ({
    at,
    x: [183, 275, 390, 275, 183][i],
    y: [24, 40, 18, 40, 24][i],
  }));
  const sky = layer("sky", "Twilight sky", 0, 0, 640, 128, 8);
  const mountains = layer("ridge", "Alpine peaks", 0, 0, 640, 128, 8);
  const trees = layer("pines", "Pine forest", 0, 0, 640, 128, 8);
  const stars = layer("stars", "Starlight", 0, 0, 640, 128, 8);
  for (const l of [sky, mountains, trees, stars]) l.locked = true;
  return {
    version: 1,
    name: "Neon Horizon",
    fps: 12,
    duration: 8,
    background: "#12132b",
    layers: [ship, trees, mountains, stars, sky],
  };
}
export const blank = (): Project => ({
  version: 1,
  name: "Untitled",
  fps: 12,
  duration: 8,
  background: "#12132b",
  layers: [],
});
export function position(l: Layer, t: number) {
  const keys = l.keys;
  if (!keys.length) return { x: l.x, y: l.y };
  const b = keys.find((k) => k.at >= t) ?? keys[keys.length - 1];
  const a = keys[keys.indexOf(b) - 1] ?? b;
  const f = clamp((t - a.at) / (b.at - a.at || 1), 0, 1);
  return {
    x: Math.round(a.x + f * (b.x - a.x)),
    y: Math.round(a.y + f * (b.y - a.y)),
  };
}
export function keyAt(l: Layer, at: number, xy = position(l, at)) {
  return [
    ...l.keys.filter((k) => Math.abs(k.at - at) > 0.0001),
    { at, x: xy.x, y: xy.y },
  ].sort((a, b) => a.at - b.at);
}
export function move(l: Layer, t: number, xy: { x: number; y: number }) {
  return l.keys.length ? { ...l, keys: keyAt(l, t, xy) } : { ...l, ...xy };
}
export function matches(r: Rule, v: Data[string]) {
  if (!r.enabled || v === undefined) return false;
  switch (r.op) {
    case "always":
      return true;
    case "=":
      return String(v) === r.compare;
    case "!=":
      return String(v) !== r.compare;
    case ">":
      return +v > +r.compare;
    case "<":
      return +v < +r.compare;
    case ">=":
      return +v >= +r.compare;
    case "<=":
      return +v <= +r.compare;
  }
}
export function resolve(l: Layer, t: number, data: Data) {
  const o = { ...l, ...position(l, t) };
  for (const r of l.rules) {
    const v = data[r.field];
    if (!matches(r, v)) continue;
    const value = r.value.replaceAll("$value", () => String(v)),
      p = r.property;
    if (p === "behavior") {
      const b = behavior.safeParse(value);
      if (b.success) o.behavior = b.data;
    } else if (p === "visible")
      o.visible = ["1", "true", "yes", "on"].includes(value.toLowerCase());
    else if (p === "color") {
      if (color.safeParse(value).success) o.color = value;
    } else if (p === "text") o.text = value;
    else if (Number.isFinite(+value))
      o[p] =
        p === "opacity" || p === "speed"
          ? clamp(+value, 0, 100)
          : clamp(Math.round(+value), -10000, 10000);
  }
  const phase = ((t - l.start) * o.speed) / 6;
  switch (o.behavior) {
    case "Float":
      o.y += Math.round(Math.sin(phase * Math.PI) * 4);
      break;
    case "Pulse":
      o.opacity *= 0.65 + 0.35 * Math.cos(phase * Math.PI * 2);
      break;
    case "Blink":
      if (phase % 1 > 0.5) o.visible = false;
      break;
    case "Bounce":
      o.y -= Math.round(12 * Math.abs(Math.sin(phase * Math.PI)));
      break;
    case "Scroll":
      o.x = Math.round(((o.x + o.w + phase * 32) % (640 + o.w)) - o.w);
      break;
  }
  if (t < l.start || t > l.end) o.visible = false;
  return o;
}
export function resizeDuration(p: Project, duration: number) {
  const scale = duration / p.duration;
  return {
    ...p,
    duration,
    layers: p.layers.map((l) => ({
      ...l,
      start: l.start * scale,
      end: l.end * scale,
      keys: l.keys.map((k) => ({ ...k, at: k.at * scale })),
    })),
  };
}
