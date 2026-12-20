import { invoke, isTauri } from "@tauri-apps/api/core";
import type { Data } from "./model";
export type Target = { host: string; revision: number };
export type Config = {
  latitude: string;
  longitude: string;
  repo: string;
  calendar: string;
  gpu: boolean;
  spotify: boolean;
  events: boolean;
  discovery: boolean;
};
export type Status = {
  researchVersion?: number;
  gate: Target & {
    online: boolean;
    error: string;
    retry: number;
    sent: number;
    brightness: number | null;
  };
  events: boolean;
  discovered: Target[];
  discoveryError: string;
  warning: string;
  values: Data;
  sources: Record<string, string>;
  config: Config;
  hasGit: boolean;
};
export const initial: Status = {
  gate: {
    host: "",
    revision: 0,
    online: false,
    error: "",
    retry: 0,
    sent: 0,
    brightness: null,
  },
  discovered: [],
  events: false,
  discoveryError: "",
  warning: "",
  values: {},
  sources: {},
  config: {
    latitude: "",
    longitude: "",
    repo: "",
    calendar: "",
    gpu: true,
    spotify: false,
    events: false,
    discovery: true,
  },
  hasGit: false,
};
export const desktop = isTauri();
export async function rpc<T = unknown>(
  op: string,
  args: object = {},
): Promise<T> {
  if (!desktop)
    throw Error("Open the desktop app to connect to the local engine.");
  return invoke<T>("rpc", { op, args });
}
export async function saveAs(content: string, png = false) {
  if (desktop) return invoke<boolean>("save_as", { content, png });
  const link = document.createElement("a");
  link.download = "Pixel Studio." + (png ? "png" : "pixel");
  link.href = png
    ? "data:image/png;base64," + content
    : URL.createObjectURL(new Blob([content]));
  link.click();
  if (!png) setTimeout(() => URL.revokeObjectURL(link.href), 2000);
  return true;
}
