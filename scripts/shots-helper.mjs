/**
 * shots-helper.mjs — the Helper Star (helperstar.ts): player 2 as a little flying star. a: with keys: it flies,
 * stays near, makes clouds to stand on, gathers coins, can't be hurt or lost, and is a child again in the party
 * games. b: on a tablet, with fingers. PART=a or b runs just one. Pictures: 99-helper-*.png. DIST=dist-x.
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
    const data = await readFile(file);
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" }).end(data);
  } catch { if (!res.headersSent) res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/?time=day&season=none&story=0`;
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
const errors = [];
let fails = 0;
const check = (ok, what, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}${info ? " — " + info : ""}`); if (!ok) fails++; };
const shot = (name) => join(ROOT, `verification-shots/99-helper-${name}.png`);

async function open(opts, level = 9) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`${url}&level=${level}`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  const tap = (sel) => (opts.hasTouch ? page.tap(sel) : page.click(sel));
  await tap("[data-action=play2]");
  await tap("[data-two=helper]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(900);
  const dbg = () => page.evaluate(() => { const d = window.__gameDebug(); return { px: d.px, py: d.py, pz: d.pz, hearts: d.hearts, coins: d.bank ?? d.coins, players: d.players, toasts: d.toasts, star: d.helper() }; });
  const warp = (x, z, y = 3) => page.evaluate(([a, b, c]) => window.__gameDebug().warp(a, b, c), [x, z, y]);
  const until = async (fn, ms = 8000) => { const t0 = Date.now(); for (;;) { const d = await dbg(); if (fn(d) || Date.now() - t0 > ms) return d; await page.waitForTimeout(40); } };
  return { ctx, page, dbg, warp, until };
}
const apart = (d) => Math.hypot(d.star.at[0] - d.px, d.star.at[2] - d.pz);

/** a: with keys. */
async function partA() {
  const { page, dbg, warp, until } = await open({ viewport: { width: 1100, height: 700 } });
  let d = await dbg();
  check(d.players === 2 && d.star?.shown && apart(d) < 3 && d.star.at[1] > d.py + 0.8 && d.toasts.some((t) => /Helper Star flies beside you/.test(t)), "2 Players with a Helper Star: it floats beside player 1", d.toasts.find((t) => /Helper Star/.test(t)));
  // it flies by itself, and never far
  const a = d;
  await page.keyboard.down("ArrowUp");
  d = await until((x) => Math.hypot(x.star.at[0] - a.star.at[0], x.star.at[2] - a.star.at[2]) > 2, 3000);
  const moved = Math.hypot(d.star.at[0] - a.star.at[0], d.star.at[2] - a.star.at[2]), stayed = Math.hypot(d.px - a.px, d.pz - a.pz);
  await page.waitForTimeout(1500);
  d = await dbg();
  await page.keyboard.up("ArrowUp");
  check(moved > 2 && stayed < 0.3 && apart(d) < 8, "the arrow keys fly it, and it stays within reach", `flew ${moved.toFixed(1)} m; at most ${apart(d).toFixed(1)} m away; player 1 stood still`);
  // a cloud: a step up
  await page.keyboard.press("Enter");
  d = await until((x) => x.star.clouds.length === 1 && x.star.clouds[0].left < 7.4);
  const c = d.star.clouds[0];
  await page.screenshot({ path: shot("cloud") });
  check(!!c && c.top > d.py + 0.5 && c.top < d.py + 2.2, "Enter makes a little cloud, a hop high", `${(c.top - d.py).toFixed(2)} m up`);
  await warp(c.x, c.z, c.top + 0.8);
  d = await until((x) => Math.abs(x.py - c.top) < 0.08, 2500);
  check(Math.abs(d.py - c.top) < 0.12, "player 1 can stand on it", `${d.py.toFixed(2)} on ${c.top}`);
  // it does not melt from under anybody, and does when they step off
  await page.waitForTimeout(7600);
  const held = (await dbg()).py;
  await warp(c.x + 4, c.z, 3);
  d = await until((x) => x.star.clouds.length === 0, 6000);
  check(Math.abs(held - c.top) < 0.15 && d.star.clouds.length === 0, "it never melts while somebody is standing on it, and melts away after", `still ${held.toFixed(2)} after 8 s`);
  // three at a time
  for (let i = 0; i < 5; i++) { await page.keyboard.press("Enter"); await page.waitForTimeout(140); }
  d = await dbg();
  check(d.star.clouds.length === 3 && d.star.made >= 6, "three clouds at a time", `${d.star.made} made`);
  // over the sea: a bridge, at player 1's feet; and the star can't fall in
  const hearts = d.hearts;
  let feet = 0, bridge = null;
  // (from the end of the dock, and from the beach: out over the water whichever way it is)
  for (const [x, z] of [[9.4, 17.5], [20.6, 9.0], [3, 16]]) {
    if (bridge) break;
    await warp(x, z, 1.4);
    await page.waitForTimeout(600);
    for (const key of ["ArrowRight", "ArrowDown", "ArrowLeft", "ArrowUp"]) {
      await page.keyboard.down(key);
      await until((q) => apart(q) > 3.9, 2500);
      await page.keyboard.press("Enter");
      const n = (await dbg()).star.made;
      await page.waitForTimeout(250);
      await page.keyboard.up(key);
      d = await dbg();
      feet = d.py;
      const last = d.star.clouds[d.star.clouds.length - 1];
      if (n && last && last.top < feet + 0.2) { bridge = last; break; }
    }
  }
  await page.screenshot({ path: shot("bridge") });
  check(!!bridge && d.star.at[1] > feet && d.hearts === hearts, "over the water the cloud is a bridge, level with player 1's feet; the star never falls in", bridge ? `${(bridge.top - feet).toFixed(2)} m` : `no bridge near ${d.px.toFixed(0)}, ${d.pz.toFixed(0)}`);
  // in the party games it is a child again, and afterwards a star
  const s = await page.evaluate(() => window.__gameDebug().sports());
  await warp(s.sign[0] + 1, s.sign[2]);
  await page.waitForTimeout(600);
  await page.evaluate(() => window.__gameDebug().sports("dash"));
  d = await until((x) => !x.star.shown, 4000);
  const lanes = await page.evaluate(() => { const g = window.__gameDebug(); return { kids: g.sports().kids, z: Math.abs(g.p2z - g.sports().laneZ[2]) }; });
  await page.waitForTimeout(500);
  await page.screenshot({ path: shot("party") });
  await warp(0, 12);
  d = await until((x) => x.star.shown, 6000);
  check(lanes.kids === 2 && lanes.z < 0.5 && d.star.shown && apart(d) < 3, "in a party game player 2 is a child like any other; afterwards the star is back");
}

/** b: on a tablet. */
async function partB() {
  const { ctx, page, dbg } = await open({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
  const words = await page.evaluate(() => document.getElementById("btn-jump2").textContent);
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
  const a = await dbg();
  await touch("touchStart", [[1, 1020, 560]]);
  for (let i = 1; i <= 5; i++) await touch("touchMove", [[1, 1020 + i * 11, 560]]);
  await page.waitForTimeout(700);
  await touch("touchEnd", []);
  const b = await dbg();
  await page.tap("#btn-jump2");
  await page.waitForTimeout(500);
  const c = await dbg();
  await page.screenshot({ path: shot("tablet") });
  check(/CLOUD/.test(words) && Math.hypot(b.star.at[0] - a.star.at[0], b.star.at[2] - a.star.at[2]) > 1.5 && Math.hypot(b.px - a.px, b.pz - a.pz) < 0.3 && c.star.made === 1, "on a tablet the orange side flies the star, and its button makes a cloud", `${words} · flew ${Math.hypot(b.star.at[0] - a.star.at[0], b.star.at[2] - a.star.at[2]).toFixed(1)} m`);
}

try {
  const all = { a: partA, b: partB };
  const pick = process.env.PART ? process.env.PART.split("") : ["a", "b"];
  await Promise.all(pick.map((k) => all[k]().catch((e) => { console.log(`FAIL  part ${k} crashed — ` + (e.stack || e)); fails++; })));
  check(errors.length === 0, "no page errors", errors.slice(0, 2).join(" | "));
} catch (e) {
  console.log("FAIL  the test crashed — " + (e.stack || e));
  fails++;
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
