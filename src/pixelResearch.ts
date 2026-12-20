import {
  accents,
  compact,
  format,
  pages,
  stale,
  dateLabel,
  type Slot,
  type Report,
  type Article,
} from "./research";

// Five columns of seven bits per character, rasterized at integer scale.
const letters: Record<string, string> = {
  A: "7e1111117e",
  B: "7f49494936",
  C: "3e41414122",
  D: "7f4141221c",
  E: "7f49494941",
  F: "7f09090901",
  G: "3e41495172",
  H: "7f0808087f",
  I: "00417f4100",
  J: "2040413f01",
  K: "7f08142241",
  L: "7f40404040",
  M: "7f020c027f",
  N: "7f0408107f",
  O: "3e4141413e",
  P: "7f09090906",
  Q: "3e4151215e",
  R: "7f09192946",
  S: "2649494932",
  T: "01017f0101",
  U: "3f4040403f",
  V: "1f2040201f",
  W: "7f2018207f",
  X: "6314081463",
  Y: "0304780403",
  Z: "6151494543",
  "0": "3e4549513e",
  "1": "00427f4000",
  "2": "6249515146",
  "3": "2241494936",
  "4": "1814127f10",
  "5": "2745454539",
  "6": "3e49494932",
  "7": "0161110907",
  "8": "3649494936",
  "9": "264949493e",
  " ": "0000000000",
  ".": "0060600000",
  ",": "0080600000",
  "!": "00005f0000",
  "?": "0201590906",
  "-": "0808080808",
  "/": "2010080402",
  ":": "0000360000",
  "+": "08083e0808",
  "(": "001c224100",
  ")": "0041221c00",
  "=": "1414141414",
  "'": "0000030000",
  '"': "0003000300",
  "&": "3649552250",
  "%": "6313086463",
  "#": "147f147f14",
  _: "4040404040",
  "[": "007f414100",
  "]": "0041417f00",
  ">": "0041221408",
  "<": "0814224100",
  "|": "00007f0000",
  "*": "14083e0814",
  "@": "3e415d551e",
  "~": "0804081008",
  $: "244a7f2a12",
};
const glyphs = Object.fromEntries(
  Object.entries(letters).map(([l, hex]) => [
    l,
    hex.match(/../g)!.map((x) => parseInt(x, 16)),
  ]),
);
const art = {
  scholar: [
    "     WWW     ",
    "   WWAABWW   ",
    " WWAAAABBBWW ",
    "WAAAAAABBBBBW",
    "  WBBBBDDDW Y",
    "  AAABBBBDD Y",
    "  AAAAAABBD Y",
    "    AABBD   Y",
  ],
  hot: [
    "         Y     ",
    "        YY     ",
    "       YWY     ",
    "    O  YWWY    ",
    "   OY YWWWY O  ",
    "  OWYYWWWWYOY  ",
    " OYWWWWWWWWYYO ",
    " OYWWYYYYWWWYO ",
    "OYWWYYWWYYWWYO ",
    "OYWYYWWWWYYWYO ",
    "OYYWWWWWWWYYYO ",
    " OYWWWWWWWWYO  ",
    "  OYYWWWWWYO   ",
    "    OOYYYOO    ",
  ],
  arxiv: [
    "          WWW  ",
    "        WWAAW  ",
    "       WAAABW  ",
    "      WACCCBW  ",
    "    WWACWWCBW  ",
    "   WAAACCCBW   ",
    "  WAAAAAABBW   ",
    " WBBBAAABBW    ",
    "WBBBBAABBW     ",
    "    BBABW      ",
    "   Y  BBW      ",
    "  YW  BBW      ",
    " YW   BW       ",
    "Y     W        ",
  ],
  news: [
    "     W    YY   ",
    "    WAW  Y  Y  ",
    "   WABW Y WW Y ",
    "  WABBW  WW  Y ",
    " WABBBW  Y  Y  ",
    "WAAABBWO  YY   ",
    "WAAAAABWO      ",
    " WAAAABBW      ",
    "  WBBBBBW      ",
    "   WWWWW       ",
    "    AB         ",
    "   AABB        ",
    "  ABBBDD       ",
    " WWWWWWWW      ",
  ],
  models: [
    "       Y       ",
    "       A       ",
    "   WWWWWWWWW   ",
    "  WAAAAAAAABW  ",
    "  WBBBBBBBBBW  ",
    " AWDDDDDDDDDBA ",
    " AWDDCCDDDCCDA ",
    " BBDDCCDDDCCDB ",
    " BBDDDDDDDDDDB ",
    "  ABBBAAAAABB  ",
    "    AABBBBA    ",
    "  WWAAAAAAABB  ",
    "  ABBBAAAABBB  ",
    "  DBBA    BBD  ",
  ],
};
const palette: Record<Slot, string[]> = {
  scholar: ["#0b3842", "#146b6b", "#209b87"],
  hot: ["#461f46", "#9b3655", "#f35a49"],
  arxiv: ["#1a3264", "#275797", "#329ada"],
  news: ["#492844", "#995148", "#dd8c50"],
  models: ["#31205a", "#62379f", "#8b62e8"],
};
const headings = {
  scholar: "CITATIONS",
  hot: "HOT PAPER",
  arxiv: "NEW ARXIV",
  news: "AI NEWS",
  models: "MODEL RADAR",
};
const WHITE = "#fff9f0";
const ink = "#090d20";
const normal = (s: string) =>
  s
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—‐]/g, "-")
    .replace(/×/g, "X")
    .toUpperCase();
type Context = CanvasRenderingContext2D;
function paint(c: Context) {
  function rect(x: number, y: number, w: number, h: number, color: string) {
    c.fillStyle = color;
    c.fillRect(Math.floor(x), Math.floor(y), w, h);
  }
  function text(
    s: string,
    x: number,
    y: number,
    color = WHITE,
    scale = 1,
    center = false,
  ) {
    const value = normal(s);
    if (center) x -= Math.floor(((6 * value.length - 1) * scale) / 2);
    for (const char of value) {
      const glyph = glyphs[char] ?? glyphs["?"];
      glyph.forEach((bits, i) => {
        for (let j = 0; j < 7; j++)
          if (bits & (1 << j))
            rect(x + i * scale, y + j * scale, scale, scale, color);
      });
      x += scale * 6;
    }
  }
  return { rect, text };
}
function sky(c: Context, slot: Slot, frame: number) {
  const { rect, text } = paint(c),
    [night, mid, light] = palette[slot],
    color = accents[slot];
  rect(0, 0, 128, 128, ink);
  for (let i = 0; i < 4; i++)
    rect(0, i * 11, 128, 11, [night, night, mid, light][i]);
  for (let i = 0; i < 48; i++) {
    const x = (i * 37) % 128,
      y = (i * i * 3 + i * 7) % 31;
    rect(x, y, 1, 1, i % 7 === 0 ? WHITE : light);
    if (i % 14 === 1) {
      rect(x - 1, y, 3, 1, color);
      rect(x, y - 1, 1, 3, color);
    }
  }
  for (let x = 0; x < 128; x++) {
    const h = Math.floor(
      8 + 6 * Math.sin(x / 11) + 3 * Math.sin(x / 4) + 2 * Math.sin(x / 1.9),
    );
    rect(x, 45 - h, 1, h, mid);
    rect(x, 45 - h, 1, 1, color);
    const n = Math.floor(
      8 + 4 * Math.sin(x / 7 + 3) + 3 * Math.cos(x / 4 + 0.3),
    );
    rect(x, 46 - n, 1, n, night);
    const b = Math.floor(5 + 3 * Math.sin(x / 10 + 2) + Math.cos(x / 3));
    rect(x, 47 - b, 1, b, ink);
  }
  const colors: Record<string, string> = {
    A: color,
    B: light,
    C: "#65faff",
    D: night,
    Y: "#ffcc50",
    W: WHITE,
    O: "#ff6146",
  };
  const map = art[slot];
  const offset = slot === "scholar" ? 10 : 5;
  const bob =
    slot === "models"
      ? (frame % 3) - 1
      : slot === "arxiv"
        ? Math.round(Math.sin(frame * 0.7))
        : 0;
  map.forEach((line, y) =>
    [...line].forEach((char, x) => {
      if (char !== " ")
        rect(91 + x * 2, offset + 2 * y + bob, 2, 2, colors[char]);
    }),
  );
  if (slot === "news" && frame % 2 === 0) rect(112, 9, 4, 4, "#fff6a7");
  if (slot === "hot") rect(105, 4 - (frame % 3), 2, 3, "#ffe569");
  if (slot === "arxiv")
    rect(87 - (frame % 5), 34 + (frame % 5), 4, 2, "#ffe898");
  rect(4, 7, headings[slot].length * 6 + 9, 14, ink);
  text(headings[slot], 9, 11, color);
}
function badge(c: Context, message: string, color: string) {
  const { rect, text } = paint(c);
  rect(5, 106, 118, 17, paletteColor(color));
  text(message.slice(0, 19), 64, 111, color, 1, true);
}
function paletteColor(c: string) {
  return c + "20";
}

export function tile(
  c: Context,
  slot: Slot,
  report: Report,
  row: Article | undefined,
  page: number,
  frame: number,
) {
  const { rect, text } = paint(c),
    color = accents[slot],
    profile = report.scholar;
  sky(c, slot, frame);
  if (stale(report, slot, row)) {
    rect(5, 24, 43, 11, ink);
    text("CACHED", 9, 26, "#ffcb67");
  }
  if (slot === "scholar" && profile) {
    const count = format(profile.citations);
    const scale = Math.max(
      1,
      Math.min(5, Math.floor(115 / (6 * count.length))),
    );
    text(count, 64, 45 + Math.floor((35 - scale * 7) / 2), color, scale, true);
    const bars = profile.graph.slice(-8);
    if (bars.length) {
      const max = Math.max(1, ...bars.map((b) => b.count)),
        w = Math.floor(65 / bars.length);
      bars.forEach(({ count }, i) => {
        const h = count ? Math.max(2, Math.round((20 * count) / max)) : 0,
          x = 6 + i * w;
        rect(x, 103 - h, w - 3, h, i === bars.length - 1 ? color : "#247f79");
        if (h) rect(x, 103 - h, w - 3, 1, WHITE);
      });
      const last = bars[bars.length - 1];
      text(String(last.year), 80, 83, "#a1c6cf");
      text(format(last.count).slice(0, 7), 80, 94, color);
    }
    badge(c, "H " + profile.h + "  |  I10 " + profile.i10, color);
    return;
  }
  if (!row) {
    const status = report.status[slot];
    const label =
      slot === "scholar" && !report.config.profile
        ? "ADD PROFILE"
        : status?.running
          ? "SYNCING"
          : "NO DATA";
    text(label, 64, 60, color, label.length <= 9 ? 2 : 1, true);
    text(
      slot === "scholar" ? "GOOGLE SCHOLAR" : "CHECK FEEDS",
      64,
      87,
      "#acb3d2",
      1,
      true,
    );
    return;
  }
  const lines = pages(normal(row.title));
  if (slot === "models" && lines.length === 1 && lines[0].length <= 3) {
    const modelLines = pages(normal(row.title.replaceAll("-", " ")))[0];
    if (modelLines.length <= 3) {
      modelLines.forEach((line, i) =>
        text(line, 64, 49 + i * 10, i ? WHITE : color, 1, true),
      );
      text(compact(row.downloads ?? 0) + " DL", 64, 85, WHITE, 2, true);
      badge(c, compact(row.likes ?? 0) + " LIKES", color);
      return;
    }
  }
  const active = lines[page % lines.length];
  const offset = 48 + Math.floor((5 - active.length) * 5);
  active.forEach((line, i) =>
    text(line, 64, offset + i * 10, i === 0 ? color : WHITE, 1, true),
  );
  if (lines.length > 1) {
    const step = Math.floor(72 / lines.length);
    lines.forEach((_, i) =>
      rect(
        28 + i * step,
        101,
        Math.max(1, step - 3),
        2,
        i === page % lines.length ? color : "#303954",
      ),
    );
  }
  const label =
    slot === "hot"
      ? "+" + compact(row.votes ?? 0) + " HF VOTES"
      : slot === "arxiv"
        ? row.source + " | " + dateLabel(row.date)
        : slot === "news"
          ? row.source + " " + dateLabel(row.date)
          : compact(row.likes ?? 0) + " LIKES";
  badge(c, label, color);
}
