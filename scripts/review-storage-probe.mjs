/** Read-only review probe: valid JSON with the wrong saved-data shape must not stop startup. */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

const DIST = resolve("dist");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json" };
const server = createServer(async (req, res) => {
  try {
    let raw = req.url.split("?")[0];
    if (raw === "/") raw = "/index.html";
    const file = resolve(DIST, "." + decodeURIComponent(raw));
    if (file !== DIST && !file.startsWith(DIST + sep)) { res.writeHead(403).end(); return; }
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-gpu-sandbox", "--use-gl=swiftshader"] });
const level = process.env.LEVEL ?? "0";
const storageOnly = process.env.STORAGE_ONLY === "1";
const cases = [
  ["clean baseline", null, null],
  ["scrolls object", "game.scrolls", "{}"],
  ["null daily challenge state", "game.dailyChallenge", "null"],
];
try {
  for (const [name, key, value] of cases) {
    const context = await browser.newContext({ viewport: { width: 800, height: 450 } });
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(String(e)));
    if (key) await page.addInitScript(([k, v]) => localStorage.setItem(k, v), [key, value]);
    await page.goto(`http://127.0.0.1:${server.address().port}/?level=${level}`, { waitUntil: "load" });
    const ready = await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 20000 })
      .then(() => true).catch(() => false);
    console.log(JSON.stringify({ name, ready, errors }));
    if (name === "clean baseline" && ready && !storageOnly) {
      await page.click("[data-action=play]");
      await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 10000 });
      await page.waitForTimeout(400);
      const before = await page.evaluate(() => window.__gameDebug().py);
      await page.keyboard.press("Space");
      let peak = before;
      for (let i = 0; i < 25; i++) {
        await page.waitForTimeout(60);
        peak = Math.max(peak, await page.evaluate(() => window.__gameDebug().py));
      }
      await page.evaluate(() => window.__gameDebug().warp(11, 2, 0.4));
      const bunny = await page.waitForFunction(() => window.__gameDebug().buddies.includes("bunny"), null, { timeout: 5000 })
        .then(() => true).catch(() => false);
      console.log(JSON.stringify({ coreChecks: { jumpRose: peak > before + 0.4, before, peak, bunny } }));
    }
    await context.close();
  }
} finally {
  await browser.close();
  server.close();
}
