import {
  useRef,
  useState,
  useEffect,
  useLayoutEffect,
  useCallback,
} from "react";
import { desktop, initial, rpc, type Status } from "./bridge";
import { clamp, type Project } from "./model";
import { render } from "./render";
import { screens } from "./controls";

// A single producer owns both preview canvases. A slow device can only
// delay the next sample, never create a backlog of obsolete frames.
export function useOutput(
  p: Project,
  time: number,
  say: (message: string) => void,
  research = false,
) {
  const [status, update] = useState(initial),
    [engine, online] = useState(false);
  const [live, broadcast] = useState(false),
    [mask, setMask] = useState(() =>
      screens.filter(
        (i) => localStorage.getItem("screens")?.includes(String(i)) ?? true,
      ),
    ),
    [hz, setHz] = useState(() =>
      clamp(Number(localStorage.getItem("hz")) || 4, 1, 20),
    );
  useEffect(() => {
    localStorage.setItem("hz", String(hz));
    localStorage.setItem("screens", mask.join(","));
  }, [hz, mask]);
  const canvas = useRef<HTMLCanvasElement>(null),
    preview = useRef<HTMLCanvasElement>(null);
  const refresh = useCallback(async () => {
    if (!desktop) return;
    try {
      const s = await rpc<Status>("status");
      online(true);
      update(s);
    } catch {
      online(false);
    }
  }, []);
  useEffect(() => {
    refresh();
    const id = setInterval(refresh, 800);
    return () => clearInterval(id);
  }, [refresh]);
  function mirror() {
    const ctx = preview.current!.getContext("2d")!;
    screens.forEach((i) =>
      ctx.drawImage(
        canvas.current!,
        128 * i,
        0,
        128,
        128,
        142 * i,
        0,
        128,
        128,
      ),
    );
  }
  const painting = useRef(false);
  const generation = useRef(0);
  const mark = useCallback(() => {
    generation.current++;
  }, []);
  useLayoutEffect(() => {
    if (!research && !painting.current) {
      render(canvas.current!, p, time, status.values);
      mirror();
      generation.current++;
    }
  }, [p, time, status.values, research]);
  const png = () => canvas.current!.toDataURL().split(",")[1];
  async function send(force = true) {
    return rpc<number[]>("frame", { png: png(), screens: mask, force });
  }
  const busy = useRef(false);
  useEffect(() => {
    if (!live || !engine || !status.gate.online || !mask.length) return;
    let previous = "";
    let delivered = -1;
    const id = setInterval(async () => {
      if (
        busy.current ||
        painting.current ||
        !generation.current ||
        delivered === generation.current
      )
        return;
      const sampling = generation.current;
      const data = png();
      if (previous === data) {
        delivered = sampling;
        return;
      }
      busy.current = true;
      try {
        await rpc("frame", { png: data, screens: mask });
        previous = data;
        delivered = sampling;
      } catch (e) {
        say(String(e));
        await refresh();
      } finally {
        busy.current = false;
      }
    }, 1000 / hz);
    return () => clearInterval(id);
  }, [engine, status.gate.online, mask, live, hz, refresh]);

  return {
    mark,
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
  };
}
