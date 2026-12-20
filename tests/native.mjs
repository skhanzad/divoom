// Test only the freshly built app, using a private, temporary WebView profile.
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, readdirSync, mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { setTimeout as pause } from "node:timers/promises";
import assert from "node:assert/strict";

mkdirSync(".local", { recursive: true });
const dir = mkdtempSync(resolve(".local/native-"));
const app = spawn(resolve("src-tauri/target/release/pixel-studio.exe"), [], {
  windowsHide: true,
  env: {
    ...process.env,
    WEBVIEW2_USER_DATA_FOLDER: dir,
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: "--remote-debugging-port=0",
  },
});
let browser;
try {
  let file;
  for (let i = 0; i < 100 && !file; i++) {
    await pause(150);
    file = readdirSync(dir, { recursive: true }).find((p) =>
      p.endsWith("DevToolsActivePort"),
    );
    if (app.exitCode !== null)
      throw Error(
        "Close other instances before running the native smoke test.",
      );
  }
  assert(file, "WebView did not start");
  const [port, path] = readFileSync(join(dir, file), "utf8")
    .trim()
    .split(/\r?\n/);
  browser = await chromium.connectOverCDP("ws://127.0.0.1:" + port + path, {
    timeout: 10000,
  });
  const ctx = browser.contexts()[0];
  const page =
    ctx.pages()[0] ?? (await ctx.waitForEvent("page", { timeout: 6000 }));
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => console.error(e.message));
  await page.getByText("Engine online", { exact: true }).waitFor();
  if (process.env.PIXEL_TEST_GATE === "1") {
    await page.locator("header.top .device .greenDot").waitFor();
  }
  await page.getByText("Data sources", { exact: true }).first().click();
  await page.getByText("system.cpu", { exact: true }).waitFor();
  await page.getByTitle("Close", { exact: true }).click();
  await page.getByRole("button", { name: "Times Gate" }).click();
  await page.getByRole("button", { name: "Discover" }).click();
  await page.getByRole("status").filter({ hasText: "found" }).waitFor();
  await page.getByTitle("Close", { exact: true }).click();
  await page.getByRole("button", { name: "Research", exact: true }).click();
  assert.equal(await page.locator(".lcd canvas").count(), 5);
  await page.getByRole("button", { name: "Feed settings" }).click();
  await page.getByLabel("arXiv category").waitFor();
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  if (process.env.PIXEL_TEST_FEEDS === "1") {
    await page.locator(".articleRow").first().waitFor();
    await page.getByTitle("View Google Scholar").click();
    await page.locator(".metrics").waitFor();
    await page
      .getByRole("button", { name: "Hot papers", exact: true })
      .first()
      .click();
    await page.screenshot({ path: ".local/native-research.png" });
  }
  console.log(
    "Native UI, Python bridge, system connector and discovery passed.",
  );
} finally {
  await browser?.close();
  if (app.exitCode === null) app.kill();
}
