/**
 * shots-polish.mjs — sell-ready polish:
 *  - the game can be installed (manifest + icons) and keeps an offline copy: opened again with no
 *    internet, it still starts and plays,
 *  - the graphics button (Auto → Ultra HD → Best → Simple) changes the drawing and is remembered,
 *  - the kids have child proportions with their feet on the ground, and no skin shows at the waist,
 *  - sound stops while the game is hidden (another tab, the home screen) and comes back after.
 * Pictures: 99-polish-*.png. DIST=dist-x to test another build.
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DIST = join(ROOT, process.env.DIST ?? "dist");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer(async (req, res) => {
  try {
    let raw = req.url.split("?")[0];
    if (raw === "/") raw = "/index.html";
    const file = resolve(DIST, "." + decodeURIComponent(raw));
    if (file !== DIST && !file.startsWith(DIST + sep)) { res.writeHead(403).end(); return; }
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" }).end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
const errors = [];
let fails = 0;
const check = (ok, what, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}${info ? " — " + info : ""}`); if (!ok) fails++; };
const shot = (name) => join(ROOT, `verification-shots/99-polish-${name}.png`);
try {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
  // a girl in trousers with a natural skin tone (the dress-up screen also has a fun green)
  await ctx.addInitScript(() => { if (!localStorage.getItem("game.profile")) localStorage.setItem("game.profile", JSON.stringify({ skin: 1, body: 0, clothes: 0, hair: 1 })); });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  const url = `http://127.0.0.1:${port}/?level=9&time=day&season=none`;
  const start = async () => {
    await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
    await page.click("[data-action=play]");
    await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  };
  await page.goto(url, { waitUntil: "load" });

  // ---- installable
  const man = await page.evaluate(async () => {
    const href = document.querySelector('link[rel="manifest"]')?.getAttribute("href");
    if (!href) return null;
    const m = await (await fetch(href)).json();
    const icons = await Promise.all(m.icons.map(async (i) => (await fetch(i.src)).ok));
    return { name: m.name, display: m.display, icons: m.icons.length, iconsOk: icons.every(Boolean), apple: !!document.querySelector('link[rel="apple-touch-icon"]') };
  });
  check(man && man.name === "Shine Like Stars" && man.iconsOk && man.icons >= 3 && man.apple, "the game has an app manifest and icons", JSON.stringify(man));
  const sw = await page.evaluate(async () => {
    if (!("serviceWorker" in navigator)) return "no sw support";
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 20000))]);
    if (!reg) return "never ready";
    const keys = await caches.keys();
    const c = await caches.open(keys.find((k) => k.startsWith("sls-")));
    return { active: !!reg.active, cached: (await c.keys()).length };
  });
  check(sw && sw.active && sw.cached >= 8, "the offline helper is running and has saved the game", JSON.stringify(sw));
  await start();
  await page.waitForTimeout(4000);

  // ---- kids: child proportions, feet on the ground (standing still)
  let d = await page.evaluate(() => window.__gameDebug());
  // (these are the ankles, which sit about 0.1 m up when the sole is on the ground)
  check(d.feet.length === 3 && Math.min(d.feet[0], d.feet[1]) > 0.05 && Math.min(d.feet[0], d.feet[1]) < 0.13, "standing still, the kid's feet are on the ground", JSON.stringify(d.feet));
  const [px, py, pz] = [d.px, d.py, d.pz];
  const picture = async (name, from, at, wait = 300) => {
    await page.evaluate(([f, a]) => { window.__filmCam = (c) => { c.position.set(f[0], f[1], f[2]); c.lookAt(a[0], a[1], a[2]); }; document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "hidden")); }, [from, at]);
    await page.waitForTimeout(wait);
    await page.screenshot({ path: shot(name) });
    await page.evaluate(() => { window.__filmCam = undefined; document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "")); });
  };
  const f = d.facing;
  await picture("kid-front", [px + Math.sin(f) * 2.6, py + 1.0, pz + Math.cos(f) * 2.6], [px, py + 0.75, pz]);
  await picture("kid-side", [px + Math.cos(f) * 2.6, py + 1.0, pz - Math.sin(f) * 2.6], [px, py + 0.75, pz]);
  await picture("kid-back", [px - Math.sin(f) * 1.2, py + 1.0, pz - Math.cos(f) * 1.2], [px, py + 0.85, pz]);
  // and a boy in a T-shirt and shorts
  const boy = await browser.newPage({ viewport: { width: 900, height: 600 } });
  boy.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await boy.addInitScript(() => localStorage.setItem("game.profile", JSON.stringify({ skin: 3, body: 1, clothes: 2, hair: 2 })));
  await boy.goto(url, { waitUntil: "load" });
  await boy.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await boy.click("[data-action=play]");
  await boy.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await boy.waitForTimeout(3000);
  {
    const b = await boy.evaluate(() => window.__gameDebug());
    await boy.evaluate(([f, a]) => { window.__filmCam = (c) => { c.position.set(f[0], f[1], f[2]); c.lookAt(a[0], a[1], a[2]); }; }, [[b.px + Math.sin(b.facing) * 2.6, b.py + 1.0, b.pz + Math.cos(b.facing) * 2.6], [b.px, b.py + 0.75, b.pz]]);
    await boy.waitForTimeout(300);
    await boy.screenshot({ path: shot("boy-front") });
    await boy.close();
  }
  // walking on flat grass (west from the goat pen): each step comes down on the ground
  await page.evaluate(() => window.__gameDebug().warp(-14, -18, 1.5));
  await page.waitForTimeout(1500);
  await page.keyboard.down("KeyA");
  let low = 9;
  // (as far as the flat grass goes, and no farther, however slow the computer is)
  for (let i = 0; i < 40; i++) { await page.waitForTimeout(60); d = await page.evaluate(() => window.__gameDebug()); if (d.px < -20.5) break; low = Math.min(low, d.feet[0], d.feet[1]); }
  await page.keyboard.up("KeyA");
  check(low > 0.03 && low < 0.11, "walking, each step comes down on the ground", `lowest foot ${low}`);

  // ---- sound goes quiet while the game is out of sight
  const hide = (h) => page.evaluate((hh) => {
    Object.defineProperty(document, "hidden", { configurable: true, get: () => hh });
    Object.defineProperty(document, "visibilityState", { configurable: true, get: () => (hh ? "hidden" : "visible") });
    document.dispatchEvent(new Event("visibilitychange"));
  }, h);
  const soundOn = (await page.evaluate(() => window.__gameDebug().soundOff)) === false;
  await hide(true);
  await page.waitForTimeout(300);
  const offHidden = await page.evaluate(() => window.__gameDebug().soundOff);
  await hide(false);
  await page.waitForTimeout(300);
  const backOn = (await page.evaluate(() => window.__gameDebug().soundOff)) === false;
  check(soundOn && offHidden && backOn, "sound stops while the game is hidden and comes back after", `${soundOn} ${offHidden} ${backOn}`);

  // ---- graphics setting
  await page.keyboard.press("Escape");
  await page.waitForTimeout(400);
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  const label = () => page.textContent("#btn-gfx");
  const g0 = await label();
  check(/Auto/.test(g0), "the graphics button starts on Auto", g0);
  await page.click("[data-action=gfx]");
  const gu = await label();
  d = await page.evaluate(() => window.__gameDebug());
  check(/Ultra HD/.test(gu) && d.gfx.tier === "uhd" && d.gfx.ratio >= 1.5 && d.gfx.shadow === 4096, "tap: Ultra HD (more dots than the screen, finer shadows)", `${gu} ${JSON.stringify(d.gfx)}`);
  await page.click("[data-action=gfx]");
  check(/Best/.test(await label()), "tap: Best", await label());
  await page.click("[data-action=gfx]");
  const gs = await label();
  d = await page.evaluate(() => window.__gameDebug());
  check(/Simple/.test(gs) && d.gfx.simple && d.gfx.shadow === 1024 && d.gfx.ratio <= 1, "tap again: Simple (lighter drawing)", `${gs} ${JSON.stringify(d.gfx)}`);
  await page.reload({ waitUntil: "load" });
  await start();
  await page.waitForTimeout(1500);
  d = await page.evaluate(() => window.__gameDebug());
  check(d.gfx.pref === "simple" && d.gfx.simple, "Simple is remembered next time", JSON.stringify(d.gfx));
  await page.screenshot({ path: shot("simple") });
  // back to Auto for the rest
  await page.keyboard.press("Escape");
  await page.reload({ waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=gfx]");
  check(/Auto/.test(await label()), "and back round to Auto", await label());

  // ---- offline: no internet, open it again
  await ctx.setOffline(true);
  await page.reload({ waitUntil: "load" });
  let offlineOk = true;
  try { await start(); } catch { offlineOk = false; }
  check(offlineOk, "with no internet, the game still opens and plays");
  if (offlineOk) { await page.waitForTimeout(2500); await page.screenshot({ path: shot("offline") }); }
  await ctx.setOffline(false);
} finally { await browser.close(); server.close(); }
check(errors.length === 0, "no page errors", errors.join("\n"));
process.exit(fails ? 1 : 0);
