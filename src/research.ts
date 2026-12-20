import { rpc } from "./bridge";

export const feeds = ["hot", "arxiv", "news", "models"] as const;
export type Feed = (typeof feeds)[number];
export type Slot = "scholar" | Feed;
export const slots: Slot[] = ["scholar", ...feeds];
export const labels = {
  scholar: "Google Scholar",
  hot: "Hot papers",
  arxiv: "New on arXiv",
  news: "AI news",
  models: "Models",
};
export const accents = {
  scholar: "#51efc0",
  hot: "#ff8962",
  arxiv: "#66ccff",
  news: "#ffd46d",
  models: "#c5a1ff",
};
export type Article = {
  title: string;
  source: string;
  date: string;
  by: string;
  url: string;
  summary: string;
  votes?: number;
  stars?: number;
  likes?: number;
  downloads?: number;
  score?: number;
};
export type Scholar = {
  name: string;
  citations: number;
  h: number;
  i10: number;
  change?: number;
  graph: { year: number; count: number }[];
};
export type ResearchConfig = {
  profile: string;
  category: string;
  enabled: boolean;
};
export type FeedStatus = { time: number; error: string; running: boolean };
export type Report = Record<Feed, Article[]> & {
  config: ResearchConfig;
  version: number;
  categories: string[];
  scholar: Scholar | null;
  status: Record<string, FeedStatus>;
  diskError: boolean;
};
export type Choice = { feed: Feed; item: Article };
export const empty: Report = {
  version: 0,
  config: { profile: "", category: "cs.AI", enabled: false },
  categories: ["cs.AI"],
  scholar: null,
  hot: [],
  arxiv: [],
  news: [],
  models: [],
  status: {},
  diskError: false,
};
export const format = (n: number) => n.toLocaleString("en-US");
export const compact = (n: number) =>
  new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);
export function dateLabel(value: string) {
  if (!value) return "";
  const d = Date.parse(value);
  if (!Number.isFinite(d)) return "";
  return new Date(d).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
export function sourceLink(report: Report) {
  return (
    "https://scholar.google.ca/citations?user=" +
    report.config.profile +
    "&hl=en"
  );
}
export async function openArticle(url: string) {
  return rpc("openSource", { url });
}
export function listFor(report: Report, key: Feed, keywords: string) {
  // Move watchlist matches first without discarding the original ranking.
  const words = keywords
    .toLowerCase()
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (!words.length) return report[key];
  const score = (r: Article) =>
    Number(
      words.some((w) =>
        (r.title + " " + r.by + " " + r.summary).toLowerCase().includes(w),
      ),
    );
  return [...report[key]].sort((a, b) => score(b) - score(a));
}
export function stale(report: Report, slot: Slot, item?: Article) {
  const s = report.status[slot === "news" ? (item?.source ?? "") : slot];
  if (!report.config.enabled || s?.error) return true;
  return (
    !!s?.time &&
    Date.now() / 1000 - s.time >
      (slot === "scholar" ? 22500 : slot === "arxiv" ? 4200 : 2400)
  );
}
export function pages(text: string, width = 19, height = 5) {
  const lines: string[] = [];
  let line = "";
  for (let word of text.trim().split(/\s+/)) {
    if (line && (line + " " + word).length > width) {
      lines.push(line);
      line = "";
    }
    while (word.length > width) {
      lines.push(word.slice(0, width));
      word = word.slice(width);
    }
    line = line ? line + " " + word : word;
  }
  if (line) lines.push(line);
  const out: string[][] = [];
  const n = Math.ceil(lines.length / height);
  for (let i = 0; i < n; i++)
    out.push(
      lines.slice(
        Math.ceil((i * lines.length) / n),
        Math.ceil(((i + 1) * lines.length) / n),
      ),
    );
  return out.length ? out : [[]];
}
export function readingTime(item: Article, seconds: number) {
  return Math.max(seconds, 4 * pages(item.title).length);
}
export function bibliography(item: Article) {
  const id = item.url.split("/").pop();
  const escape = (s: string) =>
    s.replace(/[{}]/g, "").replace(/[%&#_$]/g, (c) => "\\" + c);
  return [
    "@misc{arxiv" + id + ",",
    "  title = {" + escape(item.title) + "},",
    ...(item.by
      ? ["  author = {" + escape(item.by.split(", ").join(" and ")) + "},"]
      : []),
    ...(item.date ? ["  year = {" + item.date.slice(0, 4) + "},"] : []),
    "  archivePrefix = {arXiv},",
    "  eprint = {" + id + "},",
    "  url = {" + item.url + "}",
    "}",
  ].join("\n");
}
