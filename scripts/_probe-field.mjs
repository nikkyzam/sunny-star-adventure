import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve } from "node:path";
const DIST = "/Users/havefaith/IdeaProjects/3D kids game/app/dist-next";
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer(async (req, res) => { try { let raw = req.url.split("?")[0]; if (raw === "/") raw = "/index.html"; const d = await readFile(resolve(DIST, "." + decodeURIComponent(raw))); res.writeHead(200, { "content-type": MIME[extname(raw)] || "application/octet-stream" }).end(d); } catch { if (!res.headersSent) res.writeHead(404).end(); } });
await new Promise((r) => server.listen(0, r));
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
const page = await browser.newPage();
await page.goto(`http://127.0.0.1:${server.address().port}/?level=9&time=day&season=none`, { waitUntil: "load" });
await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
await page.click("[data-action=play]");
await page.waitForFunction(() => window.__gameDebug().state === "playing");
await page.waitForTimeout(2500);
const out = await page.evaluate(() => {
  const d = window.__gameDebug();
  const rows = [];
  for (let z = -60; z <= 40; z += 4) { let r = ""; for (let x = -76; x <= 60; x += 4) { const y = d.groundAt(x, z); r += y === null ? " . " : (y < -0.5 ? " ~ " : String(Math.round(y * 10)).padStart(3)); } rows.push(String(z).padStart(4) + ":" + r); }
  return { me: [d.px, d.py, d.pz].map((v) => +v.toFixed(1)), rows };
});
console.log(JSON.stringify(out.me)); console.log("x from -76 step 4; value = height x10; ~ sea; . nothing"); console.log(out.rows.join("\n"));
await browser.close(); server.close(); process.exit(0);
console.log(JSON.stringify(out));
await browser.close(); server.close();
