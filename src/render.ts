import { parseGIF, decompressFrames } from "gifuct-js";
import { sprite, surface } from "./art";
import { clamp, layer, resolve, type Data, type Project } from "./model";

const pictures = new Map<string, HTMLImageElement>();
export function picture(url: string) {
  let img = pictures.get(url);
  if (!img) {
    img = new Image();
    img.src = url;
    pictures.set(url, img);
    if (pictures.size > 500) pictures.delete(pictures.keys().next().value!);
  }
  return img;
}
export async function preload(p: Project) {
  const urls = new Set(p.layers.flatMap((l) => l.frames));
  for (const url of urls) {
    const img = picture(url);
    await img.decode();
    if (img.width > 640 || img.height > 128) throw Error("Oversized sprite");
  }
}
export function render(
  canvas: HTMLCanvasElement,
  p: Project,
  t: number,
  data: Data,
  stroke?: { id: string; canvas: HTMLCanvasElement },
) {
  const ctx = canvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = p.background;
  ctx.fillRect(0, 0, 640, 128);
  for (const item of [...p.layers].reverse()) {
    const o = resolve(item, t, data);
    if (!o.visible || o.opacity <= 0) continue;
    const tick = Math.floor((t - o.start) * o.speed + 1e-6);
    ctx.save();
    ctx.globalAlpha = o.opacity / 100;
    if (o.asset === "text") {
      ctx.fillStyle = o.color;
      ctx.textBaseline = "top";
      ctx.font = "bold " + o.h + 'px "IBM Plex Mono", monospace';
      ctx.fillText(o.text, o.x, o.y, o.w);
    } else {
      const src =
        stroke?.id === o.id
          ? stroke.canvas
          : o.frames.length
            ? picture(o.frames[tick % o.frames.length])
            : sprite(o.asset, tick);
      if (src instanceof HTMLImageElement && !src.naturalWidth) {
        ctx.restore();
        continue;
      }
      if (o.color !== "#ffffff") {
        const tmp = surface(src.width, src.height);
        tmp.drawImage(src, 0, 0);
        tmp.globalCompositeOperation = "source-atop";
        tmp.fillStyle = o.color;
        tmp.globalAlpha = 0.72;
        tmp.fillRect(0, 0, src.width, src.height);
        ctx.drawImage(tmp.canvas, o.x, o.y, o.w, o.h);
      } else ctx.drawImage(src, o.x, o.y, o.w, o.h);
    }
    ctx.restore();
  }
}
export async function importSprites(
  files: File[],
  duration: number,
  x = 320,
  y = 64,
) {
  if (!files.length || files.length > 200 || files.some((f) => f.size > 16e6))
    throw Error("Choose up to 200 images under 16 MB each.");
  const frames: string[] = [];
  let w = 0,
    h = 0,
    speed = 6;
  const capture = (img: HTMLCanvasElement | ImageBitmap) => {
    if (!w) {
      const scale = Math.min(1, 640 / img.width, 128 / img.height);
      w = Math.max(1, Math.round(img.width * scale));
      h = Math.max(1, Math.round(img.height * scale));
    }
    const c = surface(w, h);
    c.drawImage(img, 0, 0, w, h);
    frames.push(c.canvas.toDataURL());
  };
  for (const f of files) {
    if (f.type === "image/gif") {
      const gif = parseGIF(await f.arrayBuffer());
      if (
        gif.lsd.width * gif.lsd.height * gif.frames.length > 16e6 ||
        gif.frames.length > 201
      )
        throw Error("Reduce GIF dimensions or frame count.");
      const c = surface(gif.lsd.width, gif.lsd.height);
      const frameset = decompressFrames(gif, true);
      for (const frame of frameset) {
        const { width, height, left, top } = frame.dims;
        const prev =
          frame.disposalType === 3
            ? c.getImageData(0, 0, c.canvas.width, c.canvas.height)
            : null;
        const piece = surface(width, height);
        piece.putImageData(
          new ImageData(new Uint8ClampedArray(frame.patch), width, height),
          0,
          0,
        );
        c.drawImage(piece.canvas, left, top);
        capture(c.canvas);
        if (frame.disposalType === 2) c.clearRect(left, top, width, height);
        else if (prev) c.putImageData(prev, 0, 0);
      }
      speed = clamp(Math.round(1000 / (frameset[0]?.delay || 100)), 1, 60);
    } else {
      if (!["image/png", "image/jpeg", "image/webp"].includes(f.type))
        throw Error("Choose PNG, GIF, JPEG or WebP.");
      const img = await createImageBitmap(f);
      capture(img);
      img.close();
    }
  }
  if (frames.length > 200 || !frames.length)
    throw Error("Expected 1–200 frames.");
  await Promise.all(frames.map((url) => picture(url).decode()));
  return {
    ...layer(
      "image",
      files[0].name.split(".")[0],
      Math.round(x - w / 2),
      Math.round(y - h / 2),
      w,
      h,
      duration,
    ),
    frames,
    speed,
  };
}
export function stroke(
  c: CanvasRenderingContext2D,
  a: number[],
  b: number[],
  width: number,
  color: string,
) {
  const steps = Math.max(1, Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
  c.fillStyle = color || "#000";
  c.globalCompositeOperation = color ? "source-over" : "destination-out";
  for (let i = 0; i <= steps; i++) {
    const coord = (k: number) =>
      Math.round(a[k] + ((b[k] - a[k]) * i) / steps) - Math.floor(width / 2);
    c.fillRect(coord(0), coord(1), width, width);
  }
}
