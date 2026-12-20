import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import {
  ArrowUpRight,
  Bookmark,
  Check,
  ChevronRight,
  Copy,
  ExternalLink,
  Flame,
  GraduationCap,
  LibraryBig,
  Newspaper,
  Pause,
  Pin,
  Play,
  RefreshCw,
  Search,
  Settings2,
  SkipForward,
  Sparkles,
  PinOff as Unpin,
  X,
} from "lucide-react";
import { Dialog } from "./controls";
import { rpc, type Status } from "./bridge";
import { tile } from "./pixelResearch";
import {
  accents,
  bibliography,
  compact,
  dateLabel,
  empty,
  feeds,
  format,
  labels,
  listFor,
  openArticle,
  pages,
  readingTime,
  slots,
  sourceLink,
  stale,
  type Choice,
  type Feed,
  type Report,
  type Slot,
  type ResearchConfig,
} from "./research";
import "./research.css";

const icons = {
  scholar: GraduationCap,
  hot: Flame,
  arxiv: LibraryBig,
  news: Newspaper,
  models: Sparkles,
  saved: Bookmark,
};
type Tab = Slot | "saved";
type Pins = Partial<Record<Feed, Choice>>;
type Props = {
  status: Status;
  canvas: RefObject<HTMLCanvasElement | null>;
  mark: () => void;
  say: (s: string) => void;
  mask: number[];
  live: boolean;
};
const read = <T,>(name: string, fallback: T): T => {
  try {
    return (
      JSON.parse(localStorage.getItem("research." + name) ?? "null") ?? fallback
    );
  } catch {
    return fallback;
  }
};
function useLocal<T>(name: string, initial: T) {
  const [v, set] = useState<T>(() => read(name, initial));
  useEffect(() => {
    try {
      localStorage.setItem("research." + name, JSON.stringify(v));
    } catch {
      /* state remains available this session */
    }
  }, [v, name]);
  return [v, set] as const;
}
function ago(time: number) {
  const minutes = Math.max(0, Math.floor((Date.now() / 1000 - time) / 60));
  return !time
    ? "No update"
    : minutes < 1
      ? "Just now"
      : minutes < 60
        ? minutes + "m ago"
        : Math.floor(minutes / 60) + "h ago";
}
function summary({ feed, item }: Choice) {
  switch (feed) {
    case "hot":
      return "+" + format(item.votes ?? 0) + " votes";
    case "models":
      return compact(item.downloads ?? 0) + " downloads";
    case "news":
      return item.source;
    case "arxiv":
      return item.source;
  }
}

export function ResearchDesk({ status, canvas, mark, say, mask, live }: Props) {
  const [report, setReport] = useState<Report>(empty);
  const [paused, pause] = useState(false),
    [config, configure] = useState(false);
  const [tab, choose] = useState<Tab>("hot"),
    [query, search] = useState("");
  const [selection, select] = useState<Choice | null>(null);
  const [seconds, setSeconds] = useLocal("seconds", 16);
  const [deviceSeconds, setDeviceSeconds] = useLocal("deviceSeconds", 0);
  const [deviceStep, setDeviceStep] = useState(0);
  const [pageOffset, turnPage] = useState(0);
  const [keywords, prioritize] = useLocal("keywords", "");
  const [saved, save] = useLocal<Choice[]>("saved", []);
  const [pins, pin] = useLocal<Pins>("pins", {});
  const [tick, setTick] = useState(0);
  const [offset, next] = useState<Partial<Record<Feed, number>>>({});
  const [copied, copy] = useState(false);
  const panels = useRef<(HTMLCanvasElement | null)[]>([]);
  const mounted = useRef(true);
  const sync = useCallback(async (args: object = {}) => {
    const data = await rpc<Report>("research", args);
    if (mounted.current) setReport(data);
    return data;
  }, []);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  useEffect(() => {
    if (
      status.researchVersion !== undefined &&
      report.version !== status.researchVersion
    ) {
      sync().catch((e) => say(String(e)));
    }
  }, [status.researchVersion, sync, say]);
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => setTick((n) => n + 1), 500);
    return () => clearInterval(id);
  }, [paused]);
  // Firmware shows a loading icon on every JPEG replacement. The desktop
  // illustration clock must never drive the physical displays.
  useEffect(() => {
    if (!live || paused || ![60, 300, 900].includes(deviceSeconds)) return;
    const id = setInterval(
      () => setDeviceStep((n) => n + 1),
      deviceSeconds * 1000,
    );
    return () => clearInterval(id);
  }, [live, paused, deviceSeconds]);
  const position = live ? deviceStep : tick / 2;
  const lists = useMemo(
    () =>
      Object.fromEntries(
        feeds.map((f) => [f, listFor(report, f, keywords)]),
      ) as Record<Feed, Report["hot"]>,
    [report, keywords],
  );
  const current = useMemo(() => {
    const out: Partial<Record<Feed, Choice & { page: number }>> = {};
    for (const f of feeds) {
      const rows = lists[f],
        fixed = pins[f];
      let phase = position;
      let index = offset[f] ?? 0;
      if (!fixed && rows.length) {
        const times = rows.map((r) =>
          live ? pages(r.title).length : readingTime(r, seconds),
        );
        phase %= times.reduce((a, b) => a + b, 0);
        while (phase >= times[index % rows.length]) {
          phase -= times[index % rows.length];
          index++;
        }
      }
      const item = fixed
        ? (rows.find((r) => r.url === fixed.item.url) ?? fixed.item)
        : rows[index % rows.length];
      if (!item) continue;
      const count = pages(item.title).length;
      const page = live
        ? (phase + pageOffset) % count
        : fixed
          ? Math.floor(position / 4) % count
          : Math.min(
              count - 1,
              Math.floor((phase / readingTime(item, seconds)) * count),
            );
      out[f] = { feed: f, item, page };
    }
    return out;
  }, [lists, position, pins, seconds, offset, live, pageOffset]);
  useLayoutEffect(() => {
    slots.forEach((slot, i) => {
      const screen = panels.current[i];
      if (!screen) return;
      const selected = slot === "scholar" ? undefined : current[slot];
      const surface = screen.getContext("2d")!;
      // Stagger the tiny illustration movements across the four rotating screens.
      tile(
        surface,
        slot,
        report,
        selected?.item,
        selected?.page ?? 0,
        Math.floor((tick + i) / 4),
      );
    });
  }, [current, tick, report]);
  useLayoutEffect(() => {
    if (!canvas.current) return;
    const ctx = canvas.current.getContext("2d")!;
    const board = document.createElement("canvas");
    board.width = board.height = 128;
    const surface = board.getContext("2d")!;
    slots.forEach((slot, i) => {
      const selected = slot === "scholar" ? undefined : current[slot];
      tile(surface, slot, report, selected?.item, selected?.page ?? 0, 0);
      ctx.drawImage(board, 128 * i, 0);
    });
    if (report.version > 0) mark();
  }, [current, canvas, mark, report]);

  const visible = useMemo(() => {
    const items =
      tab === "scholar"
        ? []
        : tab === "saved"
          ? saved
          : lists[tab].map((item) => ({ feed: tab, item }));
    const q = query.trim().toLowerCase();
    return items.filter(
      ({ item: r }) =>
        !q ||
        [r.title, r.by, r.source, r.summary]
          .join(" ")
          .toLowerCase()
          .includes(q),
    );
  }, [tab, saved, query, lists]);
  const active =
    visible.find(({ item }) => item.url === selection?.item.url) ?? visible[0];
  function changeTab(t: Tab, choice?: Choice) {
    choose(t);
    search("");
    select(choice ?? null);
    copy(false);
  }
  function togglePin(choice: Choice) {
    const f = choice.feed;
    turnPage(0);
    pin({
      ...pins,
      [f]: pins[f]?.item.url === choice.item.url ? undefined : choice,
    });
  }
  function bookmark(choice: Choice) {
    const url = choice.item.url;
    save(
      saved.some((r) => r.item.url === url)
        ? saved.filter((r) => r.item.url !== url)
        : [choice, ...saved].slice(0, 500),
    );
  }
  const open = (url: string) => openArticle(url).catch((e) => say(String(e)));
  const states = Object.values(report.status);
  const working = states.some((r) => r.running);
  const cached = states.some((r) => r.error) || !report.config.enabled;
  const latest = Math.max(...states.map((x) => x.time), 0);
  const s = report.scholar;
  async function refresh() {
    try {
      const result = await sync({ refresh: true });
      if (!Object.values(result.status).some((x) => x.running))
        say(
          "Feeds are up to date or cooling down. See feed settings for timestamps.",
        );
    } catch (e) {
      say(String(e));
    }
  }
  const pinned = active && pins[active.feed]?.item.url === active.item.url;
  const stored = active && saved.some((r) => r.item.url === active.item.url);
  return (
    <div className="desk">
      <canvas hidden ref={canvas} width={640} height={128} />
      <section className="displayBar">
        <div className="row">
          <h1>Research desk</h1>
          <button className="syncLabel" onClick={() => configure(true)}>
            <span className={cached ? "amberDot" : "greenDot"} />
            {!report.config.enabled
              ? "Feeds paused"
              : working
                ? "Updating"
                : cached
                  ? "Some feeds cached"
                  : ago(latest)}
          </button>
          <div className="spacer" />
          <button
            title="Refresh feeds"
            disabled={working || !report.config.enabled}
            onClick={refresh}
          >
            <RefreshCw className={working ? "spin" : ""} />
          </button>
          <button className="soft" onClick={() => configure(true)}>
            <Settings2 />
            Feed settings
          </button>
        </div>
        <div className="console">
          {slots.map((slot, i) => {
            const choice = slot === "scholar" ? undefined : current[slot];
            return (
              <div
                key={slot}
                className={"displaySlot " + (tab === slot ? "focused" : "")}
                style={{ "--accent": accents[slot] } as React.CSSProperties}
              >
                <button
                  className="lcd"
                  title={"View " + labels[slot]}
                  onClick={() => changeTab(slot, choice)}
                >
                  <canvas
                    width={128}
                    height={128}
                    ref={(el) => {
                      panels.current[i] = el;
                    }}
                  />
                </button>
                <div className="row">
                  <button
                    className="lcdLabel"
                    onClick={() => changeTab(slot, choice)}
                  >
                    <code>{mask.includes(i) ? "0" + (i + 1) : "OFF"}</code>
                    {labels[slot]}
                  </button>
                  {choice ? (
                    <button
                      className={pins[choice.feed] ? "isPinned" : ""}
                      title={pins[choice.feed] ? "Unpin screen" : "Pin screen"}
                      onClick={() => togglePin(choice)}
                    >
                      {pins[choice.feed] ? <Unpin /> : <Pin />}
                    </button>
                  ) : (
                    slot === "scholar" && (
                      <button
                        title="Scholar settings"
                        onClick={() => configure(true)}
                      >
                        <Settings2 />
                      </button>
                    )
                  )}
                </div>
              </div>
            );
          })}
        </div>
        <div className="row controlsDesk">
          <span className={live && status.gate.online ? "green" : ""}>
            {live && status.gate.online
              ? "Live on " + mask.length + " displays"
              : live
                ? "Waiting for device"
                : "Device preview"}
          </span>
          {live && status.gate.online && (
            <code>{status.gate.sent} acknowledged</code>
          )}
          <div className="spacer" />
          {live &&
            deviceSeconds === 0 &&
            feeds.some(
              (f) => pages(current[f]?.item.title ?? "").length > 1,
            ) && (
              <button
                title="Advance long titles on the displays"
                onClick={() => turnPage((n) => n + 1)}
              >
                Next page
              </button>
            )}
          <button
            title={paused ? "Resume rotation" : "Pause rotation"}
            onClick={() => pause(!paused)}
          >
            {paused ? <Play /> : <Pause />}
            {paused ? "Resume" : "Pause"}
          </button>
          <button
            title="Next items"
            onClick={() => {
              next(
                Object.fromEntries(
                  feeds.map((f) => [
                    f,
                    1 +
                      lists[f].findIndex(
                        (row) => row.url === current[f]?.item.url,
                      ),
                  ]),
                ),
              );
              setTick(0);
              setDeviceStep(0);
              turnPage(0);
            }}
          >
            <SkipForward />
          </button>
          {live ? (
            <select
              aria-label="Device updates"
              title="Every new card may briefly show the Times Gate loading icon. Feed checks continue in all modes."
              value={deviceSeconds}
              onChange={(e) => {
                setDeviceSeconds(+e.target.value);
                setDeviceStep(0);
                turnPage(0);
              }}
            >
              <option value={0}>On feed change</option>
              {[1, 5, 15].map((m) => (
                <option key={m} value={60 * m}>
                  {m} min per page
                </option>
              ))}
            </select>
          ) : (
            <select
              aria-label="Rotation interval"
              value={seconds}
              onChange={(e) => {
                setSeconds(+e.target.value);
                setTick(0);
              }}
            >
              {[8, 12, 16, 24, 30, 60].map((x) => (
                <option key={x} value={x}>
                  {x}s per item
                </option>
              ))}
            </select>
          )}
        </div>
      </section>
      <section className="reading">
        <div className="feedTabs">
          {([...feeds, "saved"] as const).map((t) => {
            const Icon = icons[t];
            return (
              <button
                className={tab === t ? "selected" : ""}
                key={t}
                onClick={() => changeTab(t)}
              >
                <Icon />
                {t === "saved" ? "Saved" : labels[t]}
                {t === "saved" && saved.length ? " " + saved.length : ""}
              </button>
            );
          })}
          <div className="spacer" />
          <div className="find">
            <Search />
            <input
              aria-label="Search feed"
              placeholder="Search this feed"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                if (tab === "scholar") choose("hot");
              }}
            />
          </div>
        </div>
        {tab === "scholar" ? (
          <div className="impact scroll">
            <div>
              <small>GOOGLE SCHOLAR</small>
              <h2>{s?.name || "Track your citations"}</h2>
              {s ? (
                <>
                  <div className="metrics">
                    {[
                      [s.citations, "Citations"],
                      [s.h, "h-index"],
                      [s.i10, "i10-index"],
                    ].map(([n, label]) => (
                      <div key={label}>
                        <strong>{n}</strong>
                        <small>{label}</small>
                      </div>
                    ))}
                  </div>
                  <small>
                    {ago(report.status.scholar?.time)}
                    {s.change !== undefined
                      ? " · " +
                        (s.change >= 0 ? "+" : "") +
                        s.change +
                        " since previous check"
                      : ""}
                  </small>
                  <button onClick={() => open(sourceLink(report))}>
                    Open profile <ExternalLink />
                  </button>
                </>
              ) : (
                <button className="primary" onClick={() => configure(true)}>
                  Configure Scholar
                </button>
              )}
            </div>
            {s && (
              <div className="history">
                {s.graph.map(({ year, count }) => (
                  <div key={year}>
                    <span>{format(count)}</span>
                    <i
                      style={{
                        height:
                          Math.max(
                            2,
                            (100 * count) /
                              Math.max(1, ...s.graph.map((g) => g.count)),
                          ) + "%",
                      }}
                    />
                    <code>{year}</code>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="feedRows scroll" key={tab + query}>
              {visible.map((choice, i) => {
                const { item: r, feed } = choice;
                const marked = saved.some((a) => a.item.url === r.url);
                return (
                  <div
                    className={
                      "articleRow " +
                      (active?.item.url === r.url ? "readNow" : "")
                    }
                    key={r.url}
                    style={{ "--accent": accents[feed] } as React.CSSProperties}
                  >
                    <button
                      className="articleTitle"
                      onClick={() => {
                        select(choice);
                        copy(false);
                      }}
                    >
                      <code>{String(i + 1).padStart(2, "0")}</code>
                      <div>
                        <b>{r.title}</b>
                        <small>
                          <em>{summary(choice)}</em> · {dateLabel(r.date)}
                          {r.by && r.by !== r.source ? " · " + r.by : ""}
                        </small>
                      </div>
                    </button>
                    <button
                      className={marked ? "highlight" : ""}
                      title={marked ? "Remove bookmark" : "Save article"}
                      onClick={() => bookmark(choice)}
                    >
                      <Bookmark fill={marked ? "currentColor" : "none"} />
                    </button>
                  </div>
                );
              })}
              {!visible.length && (
                <div className="nothing">
                  {query
                    ? "No matches in this feed."
                    : tab === "saved"
                      ? "Use the bookmark icons to build your reading list."
                      : working
                        ? "Fetching the latest entries…"
                        : "No items available."}
                  {tab !== "saved" && !query && (
                    <button onClick={() => configure(true)}>
                      Check feeds
                      <ChevronRight />
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="detail scroll">
              {active && (
                <>
                  <div className="row">
                    <small style={{ color: accents[active.feed] }}>
                      {active.item.source} · {dateLabel(active.item.date)}
                      {stale(report, active.feed, active.item)
                        ? " · Cached"
                        : ""}
                    </small>
                    <button
                      className={pinned ? "highlight" : ""}
                      onClick={() => togglePin(active)}
                    >
                      {pinned ? <Unpin /> : <Pin />}
                      {pinned
                        ? "Unpin"
                        : "Pin to 0" + (slots.indexOf(active.feed) + 1)}
                    </button>
                  </div>
                  <h2>{active.item.title}</h2>
                  {active.item.by !== active.item.source && (
                    <p className="authors">{active.item.by}</p>
                  )}
                  <div className="actions">
                    <button
                      className="primary"
                      onClick={() => open(active.item.url)}
                    >
                      Open{" "}
                      {active.feed === "models"
                        ? "model"
                        : active.feed === "news"
                          ? "article"
                          : "arXiv"}
                      <ArrowUpRight />
                    </button>
                    {active.item.url.startsWith("https://arxiv.org/") && (
                      <button
                        title="Copy BibTeX"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(
                              bibliography(active.item),
                            );
                            copy(true);
                            setTimeout(() => copy(false), 1600);
                          } catch {
                            say("Clipboard unavailable");
                          }
                        }}
                      >
                        {copied ? <Check /> : <Copy />}BibTeX
                      </button>
                    )}
                    <button
                      title={stored ? "Remove saved item" : "Save for later"}
                      onClick={() => bookmark(active)}
                    >
                      <Bookmark fill={stored ? "currentColor" : "none"} />
                    </button>
                  </div>
                  {active.feed === "models" && (
                    <p>
                      {format(active.item.downloads ?? 0)} downloads ·{" "}
                      {format(active.item.likes ?? 0)} likes ·{" "}
                      {active.item.score} trending score
                    </p>
                  )}
                  {active.feed === "hot" && (
                    <p>
                      {active.item.votes} community upvotes
                      {active.item.stars
                        ? " · " + format(active.item.stars) + " GitHub stars"
                        : ""}
                    </p>
                  )}
                  {active.item.summary && <p>{active.item.summary}</p>}
                  {active.feed === "arxiv" && (
                    <p>
                      arXiv {active.item.url.split("/").pop()} ·{" "}
                      <button
                        onClick={() =>
                          open(active.item.url.replace("/abs/", "/pdf/"))
                        }
                      >
                        Read PDF <ExternalLink />
                      </button>
                    </p>
                  )}
                </>
              )}
            </div>
          </>
        )}
      </section>
      {config && (
        <FeedConfig
          {...{ report, keywords }}
          close={() => configure(false)}
          apply={async (cfg, terms) => {
            await sync({ config: cfg });
            prioritize(terms);
            configure(false);
            setTick(0);
            setDeviceStep(0);
            turnPage(0);
            next({});
            if (cfg.category !== report.config.category)
              pin({ ...pins, arxiv: undefined });
          }}
        />
      )}
    </div>
  );
}

function FeedConfig({
  report,
  keywords,
  close,
  apply,
}: {
  report: Report;
  keywords: string;
  close: () => void;
  apply: (cfg: ResearchConfig, terms: string) => Promise<void>;
}) {
  const [cfg, set] = useState(report.config),
    [terms, change] = useState(keywords),
    [error, fail] = useState("");
  return (
    <Dialog title="Research feeds" close={close}>
      <div className="content">
        <label className="toggle">
          <input
            type="checkbox"
            checked={cfg.enabled}
            onChange={(e) => set({ ...cfg, enabled: e.target.checked })}
          />
          Fetch public research feeds
        </label>
        <label>
          Google Scholar profile URL or ID
          <input
            value={cfg.profile}
            onChange={(e) => set({ ...cfg, profile: e.target.value })}
            placeholder="Public author profile"
          />
        </label>
        <small>
          Only the public ID is retained. Scholar refreshes every six hours,
          arXiv hourly and news, papers and models every 30 minutes.
        </small>
        <label>
          arXiv category
          <select
            value={cfg.category}
            onChange={(e) => set({ ...cfg, category: e.target.value })}
          >
            {report.categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </label>
        <label>
          Show these topics or authors first
          <input
            value={terms}
            onChange={(e) => change(e.target.value)}
            placeholder="agents, reasoning, diffusion"
          />
        </label>
        <small>
          Comma-separated matches move to the top. Hot papers are ranked by
          Hugging Face upvotes among the latest 80 Daily Papers entries. Models
          follow Hugging Face’s trending score.
        </small>
        <div className="signals">
          {Object.entries(report.status).map(([k, v]) => (
            <div key={k} className="row">
              <span>{k}</span>
              <small>
                {v.running
                  ? "Updating"
                  : (v.error ? v.error + " · " : "") + ago(v.time)}
              </small>
            </div>
          ))}
        </div>
        <small>
          Pausing keeps the last data on this PC. Bookmarks and screen pins stay
          local. Manual checks are limited to once per minute, or 30 minutes for
          Scholar.
        </small>
        {(error || report.diskError) && (
          <small role="alert">{error || "Cannot write feed cache"}</small>
        )}
        <div className="row">
          <button onClick={close}>
            <X />
            Cancel
          </button>
          <button
            className="primary"
            onClick={() => apply(cfg, terms).catch((e) => fail(String(e)))}
          >
            Apply feeds
          </button>
        </div>
      </div>
    </Dialog>
  );
}
