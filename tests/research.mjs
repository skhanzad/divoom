// Exercise the renderer with actual cached feeds without making any device writes.
import { chromium } from "playwright";
import { createServer } from "vite";
import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const cached = JSON.parse(
  execFileSync(
    ".venv/Scripts/python.exe",
    [
      "-c",
      `import sys,json,os
from pathlib import Path
sys.path.insert(0,'backend')
from research import Research
print(json.dumps(Research(None,Path(os.environ['LOCALAPPDATA'])/'Pixel Studio').snapshot()))`,
    ],
    { encoding: "utf8", maxBuffer: 5e6 },
  ),
);
assert(
  cached.hot.length,
  "Open Research and refresh the public feeds before running this test.",
);
mkdirSync(".local", { recursive: true });
const server = await createServer({
  server: { host: "127.0.0.1", port: 5194 },
});
await server.listen();
const browser = await chromium.launch({
  channel: process.env.PIXEL_BROWSER || "chrome",
});
try {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript((report) => {
    window.isTauri = true;
    window.transfers = [];
    window.feed = report;
    window.__TAURI_INTERNALS__ = {
      invoke: async (cmd, { op, args } = {}) => {
        if (cmd === "research_launch") return false;
        if (op === "frame") {
          window.transfers.push(args);
          return args.screens;
        }
        if (op === "research") return structuredClone(window.feed);
        if (op === "status")
          return {
            gate: { online: true, sent: window.transfers.length },
            researchVersion: window.feed.version,
            config: {},
            values: {},
            sources: {},
          };
        throw Error("Unexpected RPC");
      },
    };
  }, cached);
  page.setDefaultTimeout(5000);
  await page.clock.install();
  await page.goto("http://127.0.0.1:5194");
  const button = (name) =>
    page.getByRole("button", { name, exact: true }).first();
  await button("Research").click();
  await page.locator(".articleRow").first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  await button("Pause").click();
  for (const [width, height] of [
    [1440, 900],
    [1060, 700],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await page.screenshot({ path: ".local/research" + width + ".png" });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
  }
  const png = await page
    .locator(".desk canvas[hidden]")
    .evaluate((c) => c.toDataURL());
  writeFileSync(
    ".local/research.png",
    Buffer.from(png.split(",")[1], "base64"),
  );
  await button("Pin to 02").click();
  await page.getByTitle("Save for later").click();
  await button("Next items").click();
  await button("Saved 1").click();
  assert.equal(await page.locator(".articleRow").count(), 1);
  await page.getByTitle("View Google Scholar").click();
  await page.locator(".impact").waitFor();
  await button("Feed settings").click();
  await page.getByLabel("arXiv category").waitFor();
  await button("Cancel").click();
  await button("Studio").click();
  await page.locator(".artboard").waitFor();
  await button("Research").click();
  await page.locator(".articleRow").first().waitFor();
  assert.equal(await page.getByTitle("Unpin screen").count(), 1);
  await button("Go live").click();
  assert.equal(await page.getByLabel("Device updates").inputValue(), "0");
  await page.waitForFunction(() => window.transfers.length === 1);
  const uploads = () => page.evaluate(() => window.transfers.length);
  const preview = () =>
    page
      .locator(".lcd canvas")
      .nth(1)
      .evaluate((c) => c.toDataURL());
  const initial = await preview();
  await page.clock.runFor(2000);
  assert.notEqual(
    await preview(),
    initial,
    "Desktop animation should still play",
  );
  await page.clock.runFor(19000);
  assert.equal(
    await uploads(),
    1,
    "Decorations and preview rotation must not cause uploads",
  );
  await page.evaluate(() => {
    window.feed.version++;
  });
  await page.clock.runFor(2000);
  assert.equal(await uploads(), 1, "Unchanged feed check");
  await page.evaluate(() => {
    window.feed.hot[0].votes = 7325;
    window.feed.version++;
  });
  await page.clock.runFor(2000);
  assert.equal(await uploads(), 2, "A changed vote count should send once");
  await button("Next items").click();
  await page.clock.runFor(1500);
  assert.equal(await uploads(), 3, "Manual advance should send once");
  await page.getByLabel("Device updates").selectOption("60");
  await page.clock.runFor(58000);
  assert.equal(await uploads(), 3);
  await page.clock.runFor(3500);
  assert.equal(
    await uploads(),
    4,
    "Slow rotation should advance after a minute",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Research desk preview, reading list, pins and mode switch passed.",
  );
} finally {
  await browser.close();
  await server.close();
}
