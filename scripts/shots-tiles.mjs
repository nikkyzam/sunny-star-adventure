/**
 * shots-tiles.mjs — "Put the words in order" (versetiles.ts): a new place opened with a made-up controller only,
 * and again with taps on a phone. A wrong word costs nothing, and a built verse is not recorded as known by
 * heart. Pictures: 99-tiles-*.png. DIST=dist-x for another build.
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = fileURLToPath(new URL("../", import.meta.url)), DIST = join(ROOT, process.env.DIST ?? "dist");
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
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
let fails = 0; const errors = [];
const check = (ok, what, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}${info ? " — " + info : ""}`); if (!ok) fails++; };
const A = 0, UP = 12, DOWN = 13, DL = 14, DR = 15;

for (const phone of [false, true]) {
  const who = phone ? "phone" : "controller";
  const ctx = await browser.newContext(phone ? { viewport: { width: 390, height: 740 }, hasTouch: true, isMobile: true } : { viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript((on) => {
    window.__down = [];
    if (on) navigator.getGamepads = () => [{ index: 0, id: "Test pad", mapping: "standard", connected: true, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, b) => ({ pressed: window.__down.includes(b), touched: false, value: 0 })) }];
  }, !phone);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${server.address().port}/?level=9&time=day&season=none&story=0`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 90000 });
  const tap = async (b) => { await page.evaluate((k) => { window.__down = [k]; }, b); await page.waitForTimeout(80); await page.evaluate(() => { window.__down = []; }); await page.waitForTimeout(80); };
  /** Press a button: a tap, or the ring walked over to it with the cross and pressed. */
  const press = async (find) => {
    if (phone) { await page.evaluate((f) => { document.querySelectorAll("[data-t]").forEach((e) => e.removeAttribute("data-t")); (0, eval)(f)().setAttribute("data-t", ""); }, find); await page.tap("[data-t]"); return true; }
    for (let i = 0; i < 30; i++) {
      const way = await page.evaluate((f) => {
        const e = (0, eval)(f)(), at = document.querySelector(".pad-focus"); if (!e) return "gone"; if (e === at) return "there"; if (!at) return null;
        const a = at.getBoundingClientRect(), b = e.getBoundingClientRect(), dy = (b.top + b.bottom - a.top - a.bottom) / 2, dx = (b.left + b.right - a.left - a.right) / 2;
        return Math.abs(dy) > 24 ? (dy > 0 ? "down" : "up") : dx > 0 ? "right" : "left";
      }, find);
      if (way === "gone") return true; // (the press before this one did count)
      if (way === "there") { await tap(A); return true; }
      if (way) await tap({ down: DOWN, up: UP, left: DL, right: DR }[way]); else await page.waitForTimeout(80);
    }
    return false;
  };
  const act = (a) => `() => [...document.querySelectorAll('[data-action="${a}"]')].find((e) => e.offsetWidth)`;
  const word = (w, right) => `() => [...document.querySelectorAll(".word-tile")].find((e) => !e.disabled && (e.textContent.toLowerCase().replace(/[^a-z]/g, "") === ${JSON.stringify(w.toLowerCase().replace(/[^a-z]/g, ""))}) === ${right})`;
  await press(act("play"));
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(1200);
  const st = await page.evaluate(() => window.__gameDebug().station);
  if (!st) { check(false, `${who}: the travel gate is found`); continue; }
  await page.evaluate(([x, z, y]) => window.__gameDebug().warp(x, z, y), [st.x, st.z + 7, 2]);
  await page.waitForTimeout(700);
  await page.evaluate(([x, z, y]) => window.__gameDebug().warp(x, z, y), [st.x, st.z, 2]);
  await page.waitForFunction(() => document.getElementById("ov-travel").style.display !== "none", null, { timeout: 8000 });
  const before = await page.textContent("#hud-level");
  check(await press(`() => [...document.querySelectorAll("#travel-list button")].find((b) => /🔒|verse/i.test(b.textContent))`), `${who}: a closed place can be chosen`);
  await page.waitForFunction(() => document.getElementById("ov-verse").style.display !== "none", null, { timeout: 5000 });
  const verse = (await page.textContent("#verse-text")).trim().split(/\s+/);
  await press(act("verse-tiles"));
  await page.waitForTimeout(200);
  await press(word(verse[0], false));
  check((await page.textContent("#verse-said")) === "…", `${who}: a wrong word costs nothing`);
  let ok = true;
  for (const [i, w] of verse.entries()) {
    if (i === 2) await page.screenshot({ path: join(ROOT, `verification-shots/99-tiles-${who}.png`) });
    // (a quick press can fall between two frames on a busy computer: a child would press again)
    for (let go = 0; go < 4; go++) {
      const said = () => page.evaluate(() => document.querySelectorAll(".word-tile:disabled").length + document.getElementById("verse-said").textContent);
      const was = await said();
      ok = (await press(word(w, true))) && ok;
      await page.waitForTimeout(160);
      if (i === verse.length - 1 || await said() !== was) break;
    }
  }
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 10000 }).catch(() => {});
  const after = await page.evaluate(() => { const d = window.__gameDebug(); return { level: document.getElementById("hud-level").textContent, state: d.state, heart: localStorage.getItem("game.memorized") }; });
  check(ok && after.state === "playing" && after.level !== before, `${who}: the finished verse (${verse.length} words) opens the new place`, `level ${before} → ${after.level}`);
  check(!after.heart || after.heart === "[]", `${who}: it is not recorded as known by heart`, String(after.heart));
  await ctx.close();
}
check(errors.length === 0, "no page errors", errors.slice(0, 2).join(" | "));
await browser.close(); server.close();
console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
