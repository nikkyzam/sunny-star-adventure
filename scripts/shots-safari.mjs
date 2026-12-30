/**
 * shots-safari.mjs — the game in Safari's engine (WebKit): as a Mac, an iPad and an iPhone. It starts, draws,
 * the kid walks (keys or a thumb on the glass) and jumps, Sports Day and Baby Play open, nothing goes wrong.
 * (The same engine as Safari, not a real device: sound, battery and speed still need trying on one.)
 * Pictures: 99-safari-*.png. DIST=dist-x for another build.
 * ENGINE=firefox plays it in Firefox instead (a computer and a tablet; pictures 99-firefox-*.png). If the
 * Firefox on this Mac belongs to another version of Playwright, PLAYWRIGHT=/path/to/its/playwright-core.
 */
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const pw = createRequire(import.meta.url)(process.env.PLAYWRIGHT ?? "playwright");
const ENGINE = process.env.ENGINE === "firefox" ? "firefox" : "webkit";
const LABEL = ENGINE === "firefox" ? "firefox" : "safari";
const devices = pw.devices;
const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DIST = join(ROOT, process.env.DIST ?? "dist");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".jpg": "image/jpeg", ".png": "image/png", ".svg": "image/svg+xml", ".webmanifest": "application/manifest+json" };
const server = createServer(async (req, res) => {
  try {
    let raw = req.url.split("?")[0];
    if (raw === "/") raw = "/index.html";
    const file = resolve(DIST, "." + decodeURIComponent(raw));
    if (file !== DIST && !file.startsWith(DIST + sep)) { res.writeHead(403).end(); return; }
    const data = await readFile(file);
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" }).end(data);
  } catch { if (!res.headersSent) res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/`;
let fails = 0;
const check = (ok, what, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}${info ? " — " + info : ""}`); if (!ok) fails++; };
const shot = (name) => join(ROOT, `verification-shots/99-${LABEL}-${name}.png`);
const browser = await pw[ENGINE].launch();

/** A thumb on the glass: down, along, held, up (WebKit has no test touch-drag, so the page's own events are sent). */
const thumb = (page, x0, y0, x1, y1, ms) => page.evaluate(async ([x0, y0, x1, y1, ms]) => {
  const at = document.elementFromPoint(x0, y0) ?? document.body;
  const send = (type, x, y) => at.dispatchEvent(new PointerEvent(type, { pointerId: 7, pointerType: "touch", isPrimary: true, clientX: x, clientY: y, bubbles: true, cancelable: true, buttons: type === "pointerup" ? 0 : 1 }));
  send("pointerdown", x0, y0);
  for (let i = 1; i <= 6; i++) { send("pointermove", x0 + ((x1 - x0) * i) / 6, y0 + ((y1 - y0) * i) / 6); await new Promise((r) => setTimeout(r, 16)); }
  await new Promise((r) => setTimeout(r, ms));
  send("pointerup", x1, y1);
}, [x0, y0, x1, y1, ms]);

async function on(name, options, touch) {
  const errors = [];
  const ctx = await browser.newContext(options);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  // (Firefox writes an "error" when a page is left while music is still being unpacked: that is the test leaving)
  page.on("console", (m) => { if (m.type() === "error" && !m.text().includes("Navigated away from page")) errors.push(m.text()); });
  const press = (sel) => (touch ? page.tap(sel) : page.click(sel));
  const t0 = Date.now();
  await page.goto(url + "?time=day&season=none&story=0", { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 90000 });
  await page.waitForTimeout(1200);
  await page.screenshot({ path: shot(name + "-title") });
  const fits = await page.evaluate(() => { const b = document.querySelector("[data-action=play]").getBoundingClientRect(); return b.top >= 0 && b.bottom <= innerHeight && b.left >= 0 && b.right <= innerWidth; });
  check(fits, `${name}: starts, and Play is on the screen`, `${((Date.now() - t0) / 1000).toFixed(1)} s`);
  await press("[data-action=sports]");
  await press("[data-two=one]");
  await page.waitForFunction(() => document.getElementById("ov-games").style.display === "flex", null, { timeout: 45000 }); // (the list of games opens by itself)
  await press("[data-action=games-close]");
  await page.waitForTimeout(3000);
  const pos = () => page.evaluate(() => { const d = window.__gameDebug(); return { x: d.px, y: d.py, z: d.pz, gfx: d.gfx, sports: d.sports()?.state }; });
  const a = await pos();
  if (touch) { const v = page.viewportSize(); await thumb(page, v.width * 0.2, v.height * 0.75, v.width * 0.2, v.height * 0.75 + 70, 900); }
  else { await page.keyboard.down("KeyS"); await page.waitForTimeout(900); await page.keyboard.up("KeyS"); }
  const b = await pos();
  const far = Math.hypot(b.x - a.x, b.z - a.z);
  check(far > 1.2 && a.sports === "idle", `${name}: the kid walks${touch ? " with a thumb on the glass" : " with the keys"}`, `${far.toFixed(1)} m on the Sports Field`);
  let peak = b.y;
  if (touch) await page.evaluate(() => document.getElementById("btn-jump").dispatchEvent(new PointerEvent("pointerdown", { pointerId: 9, pointerType: "touch", bubbles: true, cancelable: true })));
  else await page.keyboard.press("Space");
  for (let i = 0; i < 12; i++) { await page.waitForTimeout(50); peak = Math.max(peak, (await pos()).y); }
  check(peak > b.y + 0.6, `${name}: and jumps`, `${(peak - b.y).toFixed(1)} m up`);
  await page.waitForTimeout(700);
  await page.screenshot({ path: shot(name + "-play") });
  // is it a real picture (many colours), not a blank canvas?
  const colours = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 64; c.height = 36; const x = c.getContext("2d"); x.drawImage(document.getElementById("game-canvas"), 0, 0, 64, 36); const d = x.getImageData(0, 0, 64, 36).data; const s = new Set(); for (let i = 0; i < d.length; i += 4) s.add(`${d[i] >> 4},${d[i + 1] >> 4},${d[i + 2] >> 4}`); return s.size; });
  check(colours > 25, `${name}: the world is drawn`, `${colours} colours, graphics ${b.gfx.tier} at ${b.gfx.ratio}x`);
  // Baby Play
  await page.goto(url + "?babyscene=1#/baby", { waitUntil: "load" });
  await page.waitForSelector("[data-action=baby-start]");
  await press("[data-action=baby-start]");
  await page.waitForFunction(() => window.__babyDebug().scene === "animals", null, { timeout: 10000 });
  await page.waitForTimeout(900);
  const bush = (await page.evaluate(() => window.__babyDebug())).bushes[0];
  if (touch) await page.touchscreen.tap(bush.x, bush.y); else await page.mouse.click(bush.x, bush.y);
  await page.waitForTimeout(500);
  check((await page.evaluate(() => window.__babyDebug())).peeks === 1, `${name}: Baby Play answers a touch`);
  check(errors.length === 0, `${name}: no errors`, errors.slice(0, 2).join(" | ").slice(0, 300));
  await ctx.close();
}
const { isMobile: _no, defaultBrowserType: _nor, userAgent: _this, ...slab } = devices["iPad (gen 7) landscape"]; // (Firefox has no phone mode: a touch screen of that size)
const runs = ENGINE === "firefox" ? [["computer", { viewport: { width: 1280, height: 720 } }, false], ["tablet", { ...slab }, true]]
  : [["mac", { viewport: { width: 1280, height: 720 } }, false], ["ipad", { ...devices["iPad (gen 7) landscape"] }, true], ["iphone", { ...devices["iPhone 13"] }, true]];
for (const [n, o, t] of runs) { if (process.env.ONLY && process.env.ONLY !== n) continue; await on(n, o, t).catch((e) => { check(false, `${n}: crashed`, String(e).slice(0, 300)); }); }
await browser.close();
server.close();
console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
