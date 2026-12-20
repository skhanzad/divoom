const clean = (s) =>
  String(s ?? "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
    .replace(
      /&(amp|quot|apos|lt|gt|nbsp);/g,
      (_, x) =>
        ({ amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " })[x],
    )
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 600);
function numbers(html, cls) {
  const re = new RegExp(
    'class=["\\x27]' + cls + '["\\x27][^>]*>\\s*([\\d,]+)\\s*<',
    "g",
  );
  return Array.from(html.matchAll(re), (m) => Number(m[1].replace(/,/g, "")));
}
export function scholar(html) {
  const cells = numbers(html, "gsc_rsb_std"),
    years = numbers(html, "gsc_g_t"),
    bars = numbers(html, "gsc_g_al");
  if (cells.length < 6) throw Error("Profile unavailable");
  return {
    citations: cells[0],
    h: cells[2],
    i10: cells[4],
    graph: years
      .slice(0, bars.length)
      .map((year, i) => ({ year, count: bars[i] }))
      .slice(-12),
  };
}
export function recent(html, category) {
  const date =
    html.match(/<h3[^>]*>[^<]*?(\d{1,2} [A-Za-z]{3} \d{4})/i)?.[1] || "";
  const raw = html.match(
    /<div[^>]*class=["']list-title\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i,
  );
  const title = clean(raw?.[1]).replace(/^Title:\s*/, "");
  if (!title) throw Error("No paper");
  return { date, title, source: category };
}
export function hot(text) {
  const papers = JSON.parse(text)
    .map((row) => row.paper)
    .filter((p) => p?.title && /^\d{4}\.\d{4,5}$/.test(p.id));
  const p = papers.sort(
    (a, b) =>
      (b.upvotes || 0) - (a.upvotes || 0) ||
      String(b.publishedAt).localeCompare(String(a.publishedAt)),
  )[0];
  if (!p) throw Error("No paper");
  return { title: clean(p.title), votes: p.upvotes || 0 };
}
export function model(text) {
  const m = JSON.parse(text).find(
    (v) => !v.private && /^[\w.-]+\/[\w.-]+$/.test(v.id),
  );
  if (!m) throw Error("No model");
  return {
    title: m.id.split("/")[1],
    likes: m.likes || 0,
    downloads: m.downloads || 0,
  };
}
export function news(text, source) {
  const items = Array.from(
    text.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi),
    (m) => {
      const date = clean(
        m[1].match(/<pubDate[^>]*>([\s\S]*?)<\/pubDate>/i)?.[1],
      );
      const title = clean(m[1].match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
      return { title, source, date };
    },
  ).filter((x) => x.title && Number.isFinite(Date.parse(x.date)));
  if (!items.length) throw Error("No news");
  return items.sort(newest)[0];
}
const newest = (a, b) => Date.parse(b.date) - Date.parse(a.date);
const newsFeeds = {
  OpenAI: "https://openai.com/news/rss.xml",
  DeepMind: "https://deepmind.google/blog/rss.xml",
  "MIT News": "https://news.mit.edu/rss/topic/artificial-intelligence2",
  "HF Blog": "https://huggingface.co/blog/feed.xml",
};
export function sources(profile, category) {
  return [
    [
      "scholar",
      360,
      "https://scholar.google.ca/citations?user=" +
        encodeURIComponent(profile) +
        "&hl=en",
      scholar,
    ],
    [
      "arxiv",
      60,
      "https://arxiv.org/list/" + category + "/recent?show=50",
      (s) => recent(s, category),
    ],
    ["hot", 30, "https://huggingface.co/api/daily_papers?limit=80", hot],
    [
      "models",
      30,
      "https://huggingface.co/api/models?sort=trendingScore&limit=24",
      model,
    ],
    ...Object.entries(newsFeeds).map(([name, url]) => [
      name,
      30,
      url,
      (s) => news(s, name),
    ]),
  ];
}
export async function refresh(prefs, cache, get, save) {
  const jobs = sources(prefs.profile, prefs.category);
  const now = Date.now();
  async function worker() {
    while (jobs.length) {
      const [key, minutes, url, parse] = jobs.shift();
      const last = cache[key] || {};
      if (now < last.next) continue;
      try {
        cache[key] = {
          item: parse(await get(url)),
          time: now / 1000,
          next: now + minutes * 60000,
        };
      } catch {
        cache[key] = {
          ...last,
          error: true,
          next: now + Math.min(30, minutes) * 60000,
        };
      }
      save();
    }
  }
  await Promise.all([worker(), worker(), worker()]);
  const items = Object.keys(newsFeeds)
    .map((k) => cache[k]?.item)
    .filter(Boolean)
    .sort(newest);
  return {
    config: { enabled: true },
    status: cache,
    scholar: cache.scholar?.item,
    hot: cache.hot?.item,
    models: cache.models?.item,
    arxiv: cache.arxiv?.item,
    news: items[0],
  };
}
