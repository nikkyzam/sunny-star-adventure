/**
 * shots-tv.mjs — the game as an Xbox's browser meets it (tv.ts), as far as a computer can stand in for one: the
 * browser says it is an Xbox, and handing a painted canvas to the graphics chip gives black, as it did on a real
 * one. The ground, faces and signs must be there all the same, "back" must not leave the page, and the memory
 * the pictures take is added up. BASE=1: just measure (for comparing). Pictures: 99-tv-*.png. DIST=dist-x.
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../", import.meta.url)), DIST = join(ROOT, process.env.DIST ?? "dist"), BASE = process.env.BASE === "1";
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer(async (req, res) => {
  try {
    let raw = req.url.split("?")[0]; if (raw === "/") raw = "/index.html";
    const file = resolve(DIST, "." + decodeURIComponent(raw));
    if (!file.startsWith(DIST + sep)) { res.writeHead(403).end(); return; }
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" }).end(await readFile(file));
  } catch { if (!res.headersSent) res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
let fails = 0; const errors = [];
const check = (ok, what, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}${info ? " — " + info : ""}`); if (!ok) fails++; };
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; Xbox; Xbox Series X) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36 Edg/143.0.0.0";
const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1.5, ...(BASE ? {} : { userAgent: UA }) });
await ctx.addInitScript((xbox) => {
  const P = WebGL2RenderingContext.prototype, tex = new Map(), rb = new Map(), bound = { t: null, r: null };
  window.__vram = () => ({ textures: [...tex.values()].reduce((a, b) => a + b, 0) / 1048576, buffers: [...rb.values()].reduce((a, b) => a + b, 0) / 1048576 });
  const w = (f, g) => { const real = P[f]; P[f] = function (...a) { g.call(this, a); return real.apply(this, a); }; };
  let unit = 0; const units = new Map();
  w("activeTexture", ([u]) => { unit = u; });
  w("bindTexture", ([, t]) => { units.set(unit, t); });
  w("deleteTexture", ([t]) => tex.delete(t));
  const bytes = (f) => (f === 0x881a ? 8 : f === 0x8814 ? 16 : f === 0x8229 ? 1 : 4);
  w("texStorage2D", ([, lv, f, x, y]) => { tex.set(units.get(unit), x * y * bytes(f) * (lv > 1 ? 1.33 : 1)); });
  w("bindRenderbuffer", ([, r]) => { bound.r = r; });
  w("deleteRenderbuffer", ([r]) => rb.delete(r));
  w("renderbufferStorage", ([, , x, y]) => rb.set(bound.r, x * y * 4));
  w("renderbufferStorageMultisample", ([, n, , x, y]) => rb.set(bound.r, x * y * 4 * n));
  if (!xbox) return;
  // the fault: a canvas arrives as nothing
  for (const f of ["texImage2D", "texSubImage2D"]) { const real = P[f]; P[f] = function (...a) { return real.apply(this, a.map((v) => (v instanceof HTMLCanvasElement ? new ImageData(v.width, v.height) : v))); }; }
}, !BASE);
const page = await ctx.newPage();
page.on("pageerror", (e) => errors.push(String(e.stack || e)));
await page.goto(url + "?level=9&time=day&season=none&story=0", { waitUntil: "load" });
await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 90000 });
await page.waitForTimeout(1200);
if (!BASE) await page.screenshot({ path: join(ROOT, "verification-shots/99-tv-title.png") });
await page.click("[data-action=play]");
await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
await page.waitForTimeout(9000);
if (BASE && process.env.UHD) { await page.waitForTimeout(100); }
const cdp = await ctx.newCDPSession(page);
await cdp.send("HeapProfiler.collectGarbage");
const heap = async () => (await cdp.send("Performance.enable"), (await cdp.send("Performance.getMetrics")).metrics.find((m) => m.name === "JSHeapUsedSize").value / 1048576);
const mem = await page.evaluate(() => { const v = window.__vram(), c = document.getElementById("game-canvas"); return { ...v, w: c.width, h: c.height, gfx: window.__gameDebug().gfx, geo: performance.memory?.usedJSHeapSize }; });
console.log(`memory: textures ${mem.textures.toFixed(0)} MB, screen ${mem.w}×${mem.h} (about ${((mem.w * mem.h * 4 * 10) / 1048576).toFixed(0)} MB with smoothing), extra buffers ${mem.buffers.toFixed(0)} MB, scripts ${(await heap()).toFixed(0)} MB, ${JSON.stringify(mem.gfx)}`);
if (!BASE) {
  await page.screenshot({ path: join(ROOT, "verification-shots/99-tv-play.png") });
  const ground = await page.evaluate(() => { const c = document.createElement("canvas"); c.width = 64; c.height = 36; const x = c.getContext("2d"); x.drawImage(document.getElementById("game-canvas"), 0, 0, 64, 36); const d = x.getImageData(0, 18, 64, 18).data; let black = 0; for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] < 40) black++; return black / (64 * 18); });
  check(ground < 0.05, "the ground is there, not black", `${Math.round(ground * 100)}% black`);
  check(mem.w * mem.h <= 1920 * 1080 && mem.gfx.tier === "simple", "it stays light on a console", `${mem.w}×${mem.h}`);
  check(await page.evaluate(() => !document.body.classList.contains("touch") && getComputedStyle(document.getElementById("xbox-help")).display === "block"), "no touch buttons, and it says how to use the controller");
  await page.goBack({ waitUntil: "commit" }).catch(() => {});
  await page.waitForTimeout(600);
  const st = await page.evaluate(() => window.__gameDebug?.().state ?? "gone").catch(() => "gone");
  check(st === "paused", "back pauses the game instead of leaving it", st);
  await page.evaluate(() => document.querySelector("[data-action=resume]").click());
  await page.keyboard.press("KeyW"); await page.waitForTimeout(400);
  await page.goBack({ waitUntil: "commit" }).catch(() => {}); await page.waitForTimeout(500);
  check(await page.evaluate(() => window.__gameDebug?.().state).catch(() => "gone") === "paused", "and again the next time");
  // a sudden stop is told on the next title screen, a proper goodbye isn't
  await page.reload({ waitUntil: "load" }); await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 60000 });
  check(await page.$("#blackbox") === null, "nothing is said after leaving properly");
  await ctx.addInitScript(() => { if (!sessionStorage.t) { sessionStorage.t = 1; localStorage.setItem("game.blackbox", JSON.stringify({ s: 74, at: "Adventure Island, simple", mb: 81, bye: false })); } });
  await page.reload({ waitUntil: "load" }); await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 60000 });
  const box = await page.textContent("#blackbox").catch(() => "");
  check(/74 s/.test(box ?? ""), "a sudden stop is told the next time", box ?? "");
}
check(errors.length === 0, "no page errors", errors.slice(0, 2).join(" | "));
await browser.close(); server.close();
console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
