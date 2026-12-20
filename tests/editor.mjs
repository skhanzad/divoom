import { chromium } from "playwright";
import { createServer } from "vite";
import assert from "node:assert/strict";
import { mkdirSync } from "node:fs";
mkdirSync(".local", { recursive: true });
const server = await createServer({
  server: { host: "127.0.0.1", port: 5191 },
});
await server.listen();
const browser = await chromium.launch({
  channel: process.env.PIXEL_BROWSER || "chrome",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    acceptDownloads: true,
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  page.on("console", (msg) => {
    if (msg.type() === "error") console.log(msg.text());
  });
  page.setDefaultTimeout(5000);
  await page.goto("http://127.0.0.1:5191");
  const click = async (name) =>
    page.getByRole("button", { name, exact: true }).first().click();
  await page.locator(".artboard").waitFor();
  await page.evaluate(() => document.fonts.ready);
  for (const [width, height] of [
    [1440, 900],
    [1060, 700],
    [1920, 1080],
  ]) {
    await page.setViewportSize({ width, height });
    await page.screenshot({ path: ".local/layout" + width + ".png" });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  await click("Ghost");
  const name = page.getByLabel("Layer name");
  assert.equal(await name.inputValue(), "Ghost");
  await page.keyboard.press("Control+z");
  assert.equal(await page.locator(".track").count(), 6);
  await page.keyboard.press("Control+y");
  await click("Pencil");
  const box = await page.locator(".artboard").boundingBox();
  await page.mouse.move(box.x + 20, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 45, box.y + 52);
  await page.mouse.up();
  await page.waitForFunction(
    () =>
      document.querySelector('[aria-label="Layer name"]').value ===
      "Pixel layer",
  );
  await click("Duplicate frame");
  assert.equal(await page.locator(".frames button").count(), 2);
  await click("Frame 1");
  await click("Remove frame");
  assert.equal(await page.locator(".frames button").count(), 1);
  await click("Bind live data");
  await click("Add rule");
  assert.equal(await page.getByLabel("Condition").inputValue(), ">");
  await click("Play");
  await page.waitForTimeout(400);
  await click("Pause");
  await click("Times Gate");
  await page.screenshot({ path: ".local/panel.png" });
  await click("Close");
  await click("Project menu");
  const download = page.waitForEvent("download");
  await click("Save a copy");
  const project = await download;
  await project.saveAs(".local/test.pixel");
  await click("Project menu");
  await click("New project");
  assert.equal(await page.locator(".track").count(), 1);
  await page
    .locator('input[accept=".pixel,.json"]')
    .setInputFiles(".local/test.pixel");
  await page.waitForFunction(
    () => document.querySelectorAll(".track").length === 8,
  );
  await page.waitForTimeout(350);
  await page.reload();
  await page.locator(".artboard").waitFor();
  assert.equal(await page.locator(".track").count(), 8);
  assert.deepEqual(errors, []);
  console.log("Editor smoke test passed.");
} finally {
  await browser.close();
  await server.close();
}
