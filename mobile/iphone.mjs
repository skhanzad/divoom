// Scriptable on iOS. This file is bundled by scripts/iphone.mjs.
import { tile } from "../src/pixelResearch.ts";
import { slots } from "../src/research.ts";
import { refresh } from "./feeds.mjs";
import { devices, discovery, driver, match, publish } from "./transport.mjs";

const KEY = "studio.pixel.timesgate.ios.1";
const fm = FileManager.local();
const path = fm.joinPath(fm.libraryDirectory(), "pixel-studio-v1.json");
const interactive =
  config.runsInApp && !config.runsWithSiri && args.shortcutParameter !== "sync";
const colors = new Map();
function jpeg(report, slot) {
  if (!report[slot]) return null;
  const c = new DrawContext();
  c.size = new Size(128, 128);
  c.opaque = true;
  c.respectScreenScale = false;
  let color = "";
  const surface = {
    set fillStyle(v) {
      if (v === color) return;
      if (!colors.has(v)) colors.set(v, new Color(v));
      c.setFillColor(colors.get(v));
      color = v;
    },
    fillRect(x, y, w, h) {
      c.fillRect(new Rect(x, y, w, h));
    },
  };
  tile(surface, slot, report, report[slot], 0, 0);
  return Data.fromJPEG(c.getImage()).toBase64String();
}
async function get(url) {
  const request = new Request(url);
  request.timeoutInterval = 6;
  const text = await request.loadString();
  if (request.response.statusCode !== 200) throw Error("Feed unavailable");
  return text;
}
async function post(url, body) {
  const request = new Request(url);
  request.timeoutInterval = 4;
  request.method = "POST";
  request.onRedirect = () => null;
  request.headers = { "Content-Type": "application/json; charset=UTF-8" };
  request.body = JSON.stringify(body);
  const result = await request.loadJSON();
  if (request.response.statusCode !== 200) throw Error("Device unavailable");
  return result;
}
function alertBox(title, message, actions, cancel = true) {
  const a = new Alert();
  a.title = title;
  a.message = message;
  for (const label of actions) a.addAction(label);
  if (cancel) a.addCancelAction("Cancel");
  return a;
}
async function pair(list) {
  const choice = await alertBox(
    "Choose Times Gate",
    "Pair only on trusted home Wi-Fi. Divoom uses unencrypted local HTTP.",
    list.map((d) => d.ip + " · " + d.revision),
  ).presentAlert();
  if (choice < 0) return;
  const a = alertBox(
    "Research Desk",
    "Use the LocalToken in Divoom device settings. Pairing starts live updates on all five displays.",
    ["Pair & update"],
  );
  a.addSecureTextField("LocalToken", "");
  a.addTextField("Public Scholar ID", PROFILE_DEFAULT);
  if ((await a.presentAlert()) < 0) return;
  const token = a.textFieldValue(0).trim(),
    profile = a.textFieldValue(1).trim();
  if (
    !/^\d{1,10}$/.test(token) ||
    +token < 1 ||
    +token > 2147483647 ||
    !/^[\w-]{6,32}$/.test(profile)
  )
    return;
  return { token, profile, device: list[choice], category: CATEGORY_DEFAULT };
}
async function update() {
  let prefs = Keychain.contains(KEY) ? JSON.parse(Keychain.get(KEY)) : null;
  let force = false;
  if (interactive && prefs) {
    const action = await alertBox(
      "Research Desk",
      "On trusted home Wi-Fi, update changed cards or restore all five after switching faces.",
      ["Update changes", "Restore all five", "Pair again", "Forget pairing"],
    ).presentAlert();
    if (action < 0) return "";
    if (action === 3) {
      Keychain.remove(KEY);
      if (fm.fileExists(path)) fm.remove(path);
      return "Pairing removed";
    }
    if (action === 2) prefs = null;
    force = action === 1;
  }
  const pairing = !prefs;
  if (pairing && !interactive) return "Pair in Scriptable first";
  let list;
  try {
    list = devices(JSON.parse(await get(discovery)));
  } catch {
    return "Discovery unavailable. Try home Wi-Fi again later.";
  }
  if (!list.length)
    return "No Times Gate found. Check home Wi-Fi and Divoom discovery.";
  if (!prefs) prefs = await pair(list);
  if (!prefs) return "Pairing cancelled or invalid input";
  const device = match(list, prefs.device);
  if (!device)
    return "Paired display not found. If its IP changed, pair again at home.";
  const gate = driver(device, prefs.token, post);
  try {
    await gate.ping();
  } catch {
    return "Connection failed. Check Local Network permission and LocalToken.";
  }
  let state = { feeds: {}, sent: [] };
  if (pairing) {
    Keychain.set(KEY, JSON.stringify(prefs));
    if (fm.fileExists(path)) fm.remove(path);
  } else if (fm.fileExists(path)) {
    try {
      state = JSON.parse(fm.readString(path));
    } catch {}
  }
  const save = () => fm.writeString(path, JSON.stringify(state));
  const report = await refresh(prefs, state.feeds, get, save);
  const frames = slots.map((slot) => jpeg(report, slot));
  const n = await publish(gate, state, frames, save, force);
  const missing = slots.filter((slot) => !report[slot]);
  const cached = slots.filter(
    (slot) =>
      report.status[slot === "news" ? report.news?.source : slot]?.error,
  );
  return (
    (n ? n + " updated" : "No changes") +
    " · " +
    frames.filter(Boolean).length +
    "/5 cards" +
    (missing.length ? "\nUnavailable · " + missing.join(", ") : "") +
    (cached.length ? "\nCached · " + cached.join(", ") : "")
  );
}
let message;
try {
  message = await update();
} catch {
  message = "Update incomplete. Open Scriptable on home Wi-Fi and retry.";
}
if (config.runsInWidget) {
  const w = new ListWidget();
  w.backgroundColor = new Color("#0a1027");
  const title = w.addText("PIXEL STUDIO");
  title.font = Font.boldMonospacedSystemFont(12);
  title.textColor = new Color("#51efc0");
  w.addSpacer(8);
  const info = w.addText(message);
  info.font = Font.mediumSystemFont(13);
  info.textColor = Color.white();
  w.addSpacer(6);
  w.addDate(new Date()).applyTimeStyle();
  w.refreshAfterDate = new Date(Date.now() + 1800000);
  Script.setWidget(w);
} else if (interactive && message) {
  await alertBox("Pixel Studio", message, ["Done"], false).presentAlert();
} else Script.setShortcutOutput(message);
Script.complete();
