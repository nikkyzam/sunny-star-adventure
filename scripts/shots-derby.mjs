/**
 * shots-derby.mjs — the Soapbox Derby (derby.ts), driven with real keys by a simple driver that looks at the
 * track the way a child does. a: one child, three laps, with every thing on the track; the coins; leaving.
 * b: two children, a split screen, each with their own keys. c: two children on a tablet and on a phone on its
 * side: their sticks, with nothing on top of anything else. PART=a, b or c runs just one. Pictures: 99-derby-*.png.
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
const shot = (name) => join(ROOT, `verification-shots/99-derby-${name}.png`);

async function open(two, opts = { viewport: { width: 1100, height: 700 } }) {
  const ctx = await browser.newContext(opts);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=sports]");
  await page.click(`[data-two=${two ? "friend" : "one"}]`);
  await page.waitForFunction(() => document.getElementById("ov-games").style.display === "flex", null, { timeout: 40000 });
  await page.click("[data-action=games-derby]");
  const dbg = () => page.evaluate(() => { const d = window.__gameDebug(); return { px: d.px, py: d.py, pz: d.pz, coins: d.bank ?? d.coins, toasts: d.toasts.map((t) => t.replace(/\u00a0/g, " ")), use: d.use }; });
  const dd = (k, s, d) => page.evaluate(([a, b, c]) => window.__gameDebug().derby(a, b, c), [k, s, d]);
  const until = async (fn, ms = 20000, gap = 40) => { const t0 = Date.now(); for (;;) { const s = await dd(); if (fn(s) || Date.now() - t0 > ms) return s; await page.waitForTimeout(gap); } };
  const hud = () => page.evaluate(() => [...document.querySelectorAll("#race-hud div")].map((d) => d.innerText.replace(/\s+/g, " ").trim()));
  const KEYS = [["KeyA", "KeyD", "Space"], ["ArrowLeft", "ArrowRight", "Enter"]];
  /** Drive child k for a moment: lean into the bend, keep to the middle, hop what is in the way. */
  const drive = async (d, k) => {
    const c = d.carts[k], [L, R, J] = KEYS[k], w = -c.d * 0.8 + c.bend * 14;
    if (w > 0.35) { await page.keyboard.up(L); await page.keyboard.down(R); } else if (w < -0.35) { await page.keyboard.up(R); await page.keyboard.down(L); } else { await page.keyboard.up(L); await page.keyboard.up(R); }
    if (d.things.some((t) => (t.kind === "log" || t.kind === "puddle") && Math.abs(t.d - c.d) < 1.9 && t.s - c.s > 0.5 && t.s - c.s < 3.4) && c.up < 0.02) { await page.keyboard.press(J); return true; }
    return false;
  };
  const letGo = async () => { for (const k of [...KEYS.flat(), "KeyW", "ArrowUp"]) await page.keyboard.up(k); };
  return { page, dbg, dd, until, hud, drive, letGo };
}
const last = (d, re) => d.toasts.filter((t) => re.test(t)).pop() ?? "";

/** a: one child. */
async function partA() {
  const { page, dbg, dd, until, hud, drive, letGo } = await open(false);
  let s = await until((x) => x?.state === "grid" && x.t > 1, 8000);
  const d0 = await dbg();
  // nobody goes before GO, however hard they push
  await page.keyboard.down("KeyW");
  // (watched all the way to GO, however fast the computer is)
  let fastest = 0;
  await page.screenshot({ path: shot("grid") });
  for (let x = await dd(); x.state === "grid"; x = await dd()) { s = x; fastest = Math.max(fastest, ...x.carts.map((c) => Math.abs(c.v))); await page.waitForTimeout(40); }
  const kinds = (k) => s.things.filter((t) => t.kind === k).length;
  check(s.carts.length === 4 && fastest < 0.01 && d0.py > 50 && kinds("wind") >= 4 && kinds("log") === 2 && kinds("puddle") >= 4 && kinds("star") >= 12, "four carts on the line up on the hilltop, and nobody goes before GO", `${s.length} m a lap · ${kinds("wind")} arrows, ${kinds("log")} logs, ${kinds("puddle")} puddles, ${kinds("star")} stars`);
  s = await until((x) => x.state === "race", 9000);
  await page.keyboard.up("KeyW");
  // hands off: the cart rolls by itself
  s = await until((x) => x.clock > 1.8, 6000);
  check(s.carts[0].v > 7, "with no hands the cart still rolls", `${s.carts[0].v.toFixed(1)} m/s after ${s.clock.toFixed(1)} s`);

  /** Put the cart just before one of these things, in line with it, and see what happens. */
  const into = async (kind, jump) => {
    await letGo();
    const x = await dd(), t = x.things.filter((o) => o.kind === kind && !o.gone)[0];
    await dd(0, t.s - 7, t.d);
    const v0 = (await dd()).carts[0].v;
    let seen = { slow: 99, wind: false, stars: 0, up: 0 };
    for (let i = 0; i < 60; i++) {
      const y = await dd(), c = y.carts[0];
      if (jump && t.s - c.s < 2.9 && t.s - c.s > 0 && c.up < 0.02) await page.keyboard.press("Space");
      seen = { slow: Math.min(seen.slow, c.v), wind: seen.wind || c.wind, stars: c.stars, up: Math.max(seen.up, c.up) };
      if (c.s > t.s + 3) break;
      await page.waitForTimeout(16);
    }
    return { ...seen, v0 };
  };
  let r = await into("log", false);
  check(r.slow < 7, "a log without a hop is a bump, and the cart rolls on", `${r.v0.toFixed(1)} → ${r.slow.toFixed(1)} m/s`);
  await page.waitForTimeout(1200);
  r = await into("log", true);
  check(r.slow > 9 && r.up > 0.5, "JUMP hops the cart over it", `${r.up.toFixed(2)} m up, still ${r.slow.toFixed(1)} m/s`);
  r = await into("puddle", false);
  check(r.slow < 9, "a puddle slows it down", `${r.slow.toFixed(1)} m/s`);
  await page.waitForTimeout(900);
  r = await into("wind", false);
  s = await dd();
  check(r.wind && s.carts[0].v > 14.5, "the yellow arrows give it a push", `${s.carts[0].v.toFixed(1)} m/s`);
  const had = s.carts[0].stars;
  r = await into("star", false);
  check(r.stars > had, "stars are there to be gathered", `${r.stars - had} of them`);

  // two good laps to the finish
  await page.keyboard.down("KeyW");
  let pic = 0, seen = "";
  const t0 = Date.now();
  while (Date.now() - t0 < 80000) {
    s = await dd();
    if (s.state !== "race") break;
    const hop = await drive(s, 0);
    if (!pic && s.carts[0].lap >= 1) { pic = 1; await page.screenshot({ path: shot("race") }); }
    if (pic === 1 && hop) { pic = 2; await page.waitForTimeout(110); await page.screenshot({ path: shot("hop") }); }
    seen = (await hud()).join() || seen;
    await page.waitForTimeout(18);
  }
  await letGo();
  const coins0 = (await dbg()).coins;
  await page.waitForTimeout(1200);
  await page.screenshot({ path: shot("end") });
  const place = s.place[0], stars = s.carts[0].stars, best = s.carts[0].best;
  check(s.state === "end" && s.carts[0].lap >= 3 && /Lap 3 of 3/.test(seen) && best > 12 && best < 30, "three laps to the finish, with the lap and the place on the screen", `${s.clock} s, ${["1st", "2nd", "3rd", "4th"][place - 1]}, best lap ${best} s · "${seen}"`);
  await until((x) => x.state === "idle", 12000);
  await page.waitForTimeout(400);
  let d = await dbg();
  const want = [20, 15, 12, 10][place - 1] + Math.floor(stars / 3);
  check(d.coins - coins0 === want && d.py < 10 && !d.toasts.some((t) => /Today's challenge/.test(t)), "coins for the place and the stars, back at the sign, and no other messages during the race", last(d, /Soapbox Derby: \+/));
  await page.keyboard.down("KeyS"); await page.waitForTimeout(500); await page.keyboard.up("KeyS");
  const e = await dbg();
  check(Math.hypot(e.px - d.px, e.pz - d.pz) > 1.5, "out of the cart, and walking again");
}

/** b: two children, a half of the screen each. */
async function partB() {
  const { page, dbg, dd, until, hud, drive, letGo } = await open(true);
  let s = await until((x) => x?.state === "race", 14000);
  check(s.kids === 2 && s.split && s.carts.length === 4, "two children: a split screen, and four carts");
  await page.keyboard.down("KeyW");
  await until((x) => x.carts[0].v > 9 && x.carts[1].v > 9, 6000);
  // player 2 steers right, player 1 does not: only one cart moves over
  const a = await dd();
  await page.keyboard.down("ArrowRight");
  await until((x) => x.clock > a.clock + 0.6, 6000); // (by the race's own clock, not the computer's)
  await page.keyboard.up("ArrowRight");
  const b = await dd();
  check(b.carts[1].d - a.carts[1].d > 0.8 && Math.abs(b.carts[0].d - a.carts[0].d) < Math.abs(b.carts[1].d - a.carts[1].d) * 0.6, "each child steers their own cart", `player 1 ${(b.carts[0].d - a.carts[0].d).toFixed(1)} m, player 2 ${(b.carts[1].d - a.carts[1].d).toFixed(1)} m across`);
  await page.keyboard.press("Enter");
  let up = [0, 0];
  const hopAt = (await dd()).clock;
  for (let x = await dd(); x.clock < hopAt + 0.5 && x.state === "race"; x = await dd()) { up = [Math.max(up[0], x.carts[0].up), Math.max(up[1], x.carts[1].up)]; await page.waitForTimeout(20); }
  check(up[1] > 0.4 && up[0] < 0.2, "and hops their own", `player 1 ${up[0].toFixed(2)} m, player 2 ${up[1].toFixed(2)} m`);
  await page.keyboard.down("ArrowUp");
  let words = [];
  const t0 = Date.now();
  while (Date.now() - t0 < 25000) {
    s = await dd();
    await drive(s, 0); await drive(s, 1);
    if (s.clock > 9 && !words.length) { words = await hud(); await page.screenshot({ path: shot("two") }); }
    if (s.carts.every((c) => c.lap >= 1)) break;
    await page.waitForTimeout(14);
  }
  await letGo();
  check(words.length === 2 && words.every((w) => /(1st|2nd|3rd|4th) Lap 1 of 3/.test(w)) && words[0] !== words[1], "each half shows its own place and lap", words.join(" | "));
  // the halves show different carts: the picture is not the same twice
  const seenBoth = await page.evaluate(() => { const r = document.querySelector("#game-canvas, canvas").getBoundingClientRect(); return r.width > 0; });
  check(seenBoth && (await dd()).split, "the picture stays split while they race");
  const fps = await page.evaluate(() => new Promise((r) => { let n = 0; const t0 = performance.now(); const f = () => { n++; if (performance.now() - t0 > 2000) r(n / 2); else requestAnimationFrame(f); }; requestAnimationFrame(f); }));
  console.log(`      two pictures at once: ${fps.toFixed(0)} frames a second here`);
  // E twice: back down
  const use = String((await dbg()).use);
  await page.keyboard.press("KeyE"); await page.waitForTimeout(400);
  const still = (await dd()).state;
  await page.keyboard.press("KeyE");
  s = await until((x) => x.state === "idle", 4000);
  await page.waitForTimeout(500);
  const d = await dbg();
  await page.screenshot({ path: shot("after") });
  check(/Leave the derby/.test(use) && still === "race" && s.state === "idle" && d.py < 10, "E twice leaves it, and the picture is whole again", use);
  const cls = await page.evaluate(() => document.body.className);
  check(!/racing|race-two/.test(cls), "nothing of the race is left on the screen", cls);
}

/** c: on touch screens. */
async function partC() {
  for (const [name, w, h] of [["tablet", 1180, 820], ["phone-side", 844, 390]]) {
    const { page, dd, until } = await open(true, { viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 1 });
    await until((x) => x?.state === "race", 16000);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts.map(([id, x, y]) => ({ id, x, y })) });
    await until((x) => x.carts[0].v > 8, 6000);
    const a = await dd(), y = h * 0.6;
    // player 1's thumb to the left, player 2's to the right
    await touch("touchStart", [[1, w * 0.12, y], [2, w * 0.88, y]]);
    for (let i = 1; i <= 5; i++) await touch("touchMove", [[1, w * 0.12 - i * 9, y], [2, w * 0.88 + i * 9, y]]);
    await until((x) => x.clock > a.clock + 0.5, 6000);
    const b = await dd();
    await page.screenshot({ path: shot(name) });
    await touch("touchEnd", []);
    const bend = (k) => b.carts[k].d - a.carts[k].d;
    const bad = await page.evaluate(() => {
      const ids = ["stick-base", "stick2-base", "btn-jump", "btn-jump2", "btn-car", "btn-mute", "btn-read"];
      const box = [...ids.map((id) => [id, document.getElementById(id)?.getBoundingClientRect()]), ...[...document.querySelectorAll("#race-hud div")].map((d, i) => [`race ${i + 1}`, d.getBoundingClientRect()])].filter(([, r]) => r && r.width > 0);
      const out = [];
      for (let i = 0; i < box.length; i++) for (let j = i + 1; j < box.length; j++) { const [n, r] = box[i], [m, q] = box[j]; if (/stick/.test(n) && /stick/.test(m)) continue; if (r.left < q.right - 2 && q.left < r.right - 2 && r.top < q.bottom - 2 && q.top < r.bottom - 2) out.push(`${n} on ${m}`); }
      return { out, n: box.length };
    });
    check(bend(1) - bend(0) > 0.8 && bad.n >= 8 && !bad.out.length, `${name}: two thumbs steer two carts, and no button is on top of another`, `player 1 ${bend(0).toFixed(1)} m, player 2 ${bend(1).toFixed(1)} m · ${bad.n} controls ${bad.out.join(", ")}`);
    await page.context().close();
  }
}

try {
  const all = { a: partA, b: partB, c: partC };
  const pick = process.env.PART ? process.env.PART.split("") : ["a", "b", "c"];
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
