/**
 * shots-trail.mjs — the Star Trail (startrail.ts), the board game on the hill. a: one player, a whole game
 * with real key presses: every kind of tile, a party game in the middle, the star at the top, the coins,
 * leaving half way. b: two players on one keyboard. PART=a or b runs just one. Pictures: 99-trail-*.png.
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
const shot = (name) => join(ROOT, `verification-shots/99-trail-${name}.png`);

async function open(two) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=sports]");
  await page.click(`[data-two=${two ? "friend" : "one"}]`);
  await page.waitForFunction(() => document.getElementById("ov-games").style.display === "flex", null, { timeout: 40000 }); // (the list of games opens by itself)
  await page.click("[data-action=games-close]");
  await page.waitForTimeout(1000);
  const dbg = () => page.evaluate(() => { const d = window.__gameDebug(); return { px: d.px, py: d.py, pz: d.pz, qx: d.p2x, qy: d.p2y, qz: d.p2z, coins: d.bank ?? d.coins, toasts: d.toasts.map((t) => t.replace(/\u00a0/g, " ")), state: d.state, use: d.use }; });
  const tr = (c, a, b) => page.evaluate(([x, y, z]) => window.__gameDebug().trail(x, y, z), [c, a, b]);
  const sp = (a) => page.evaluate((l) => window.__gameDebug().sports(l), a);
  const until = async (fn, ms = 20000, gap = 50) => { const t0 = Date.now(); for (;;) { const s = await tr(); if (fn(s) || Date.now() - t0 > ms) return s; await page.waitForTimeout(gap); } };
  const begin = async () => {
    const s = await sp();
    await page.evaluate(([x, z]) => window.__gameDebug().warp(x + 1, z, 3), [s.sign[0], s.sign[2]]);
    await page.waitForFunction(() => /Party games/.test(String(window.__gameDebug().use)), null, { timeout: 8000 });
    await page.keyboard.press("KeyE");
    await page.click("[data-action=games-trail]");
    return until((x) => x.state === "intro", 5000);
  };
  const big = () => page.evaluate(() => { const b = document.getElementById("seek-count"); return b?.classList.contains("show") ? `${document.getElementById("seek-big").textContent}|${document.getElementById("seek-small").textContent}` : ""; });
  return { page, dbg, tr, sp, until, begin, big };
}
const last = (d, re) => d.toasts.filter((t) => re.test(t)).pop() ?? "";

/** a: one player. */
async function partA() {
  const { page, dbg, tr, sp, until, begin, big } = await open(false);
  let s = await begin();
  await page.waitForTimeout(900);
  await page.screenshot({ path: shot("hill") });
  let d = await dbg();
  const kinds = (k) => s.tiles.filter((t) => t === k).length;
  check(s.tiles.length === 31 && kinds("game") === 4 && kinds("kind") === 3 && kinds("star") === 5 && kinds("puddle") === 3 && s.at.length === 4 && s.at.every((t) => t === 0) && d.py > 50, "the Star Trail: thirty tiles up a hill in the clouds, and four players at the bottom", `${kinds("game")} party games, ${kinds("star")} stars`);
  // your turn: it waits for you, and nothing else moves you
  s = await until((x) => x.state === "turn" && x.now === 0, 9000);
  const words = await big();
  await page.keyboard.down("KeyW"); await page.waitForTimeout(900); await page.keyboard.up("KeyW");
  s = await tr();
  check(/Your turn!\|Press JUMP/.test(words) && s.state === "turn" && s.at[0] === 0, "on your turn it says what to press, and waits", words);
  await page.screenshot({ path: shot("turn") });
  // a throw of four on a plain tile
  for (let i = 1; i < 30; i++) await tr("set", i, "plain");
  await tr("ask", 4);
  await page.keyboard.press("Space");
  await page.waitForTimeout(1050);
  await page.screenshot({ path: shot("die") });
  s = await until((x) => x.at[0] === 4 && x.state !== "move", 9000);
  await page.waitForTimeout(400);
  d = await dbg();
  check(s.at[0] === 4 && Math.hypot(d.px - s.spots[4][0], d.pz - s.spots[4][2]) < 0.9 && Math.abs(d.py - s.spots[4][1]) < 0.4, "throw a four, hop four tiles", `tile ${s.at[0]}`);
  // the athletes take their turns by themselves, and quickly
  const t0 = Date.now();
  s = await until((x) => x.state === "turn" && x.now === 0, 30000);
  check(s.at.slice(1).every((t) => t >= 1 && t <= 6), "then the three athletes throw and hop, one after another", `tiles ${s.at.slice(1).join(", ")} in ${((Date.now() - t0) / 1000).toFixed(0)} s`);

  /** Make the tile `by` ahead this kind, throw that number, and wait until it has all settled. */
  const throwTo = async (by, what) => {
    s = await until((x) => x.state === "turn" && x.now === 0, 40000);
    const from = s.at.slice();
    for (let i = 1; i < 30; i++) if (s.tiles[i] !== "plain") await tr("set", i, "plain");
    await tr("set", from[0] + by, what);
    await tr("ask", by);
    await page.keyboard.press("Space");
    await until((x) => x.state === "tile" || x.state === "away" || x.state === "end", 12000);
    return from;
  };
  // each kind of tile
  let from = await throwTo(1, "star");
  s = await until((x) => x.state !== "tile", 5000);
  check(s.stars[0] === 1 && s.at[0] === from[0] + 1, "a star tile: a star to keep");
  from = await throwTo(1, "kind");
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot("kindness") });
  s = await until((x) => x.state === "turn", 12000);
  d = await dbg();
  const lowest = Math.min(...from.slice(1)), helped = s.at.findIndex((t, i) => i > 0 && from[i] === lowest && t >= lowest + 2);
  check(s.at[0] === from[0] + 3 && helped > 0 && d.toasts.some((t) => /Kindness! You and .* both go ahead two\. .*Galatians 6:2/.test(t)), "kindness: you and whoever is farthest behind both go ahead two", last(d, /Kindness/));
  from = await throwTo(2, "rainbow");
  s = await until((x) => x.state === "turn", 12000);
  check(s.at[0] === from[0] + 6, "a rainbow lifts you four more", `${from[0]} → ${s.at[0]}`);
  from = await throwTo(1, "puddle");
  s = await until((x) => x.state === "turn", 12000);
  check(s.at[0] === from[0] - 1, "a puddle: hop back two, no more", `${from[0]} → ${s.at[0]}`);
  from = await throwTo(1, "again");
  s = await until((x) => x.state === "turn", 9000);
  check(s.now === 0 && s.at[0] === from[0] + 1, "🎲: another throw, straight away");

  // a party game in the middle: down to the field, and back up
  from = await throwTo(1, "game");
  await page.waitForTimeout(500);
  const news = await big();
  s = await until((x) => x.state === "away", 6000);
  let g = await sp();
  d = await dbg();
  check(/Party game!/.test(news) && g.state !== "idle" && g.plan.length === 1 && d.py < 10, "a party game tile: everybody goes down to the field and plays", `${g.plan[0]} · ${news}`);
  await page.waitForTimeout(2500);
  await page.screenshot({ path: shot("away") });
  // (just wait for it to finish: the child stands about, and still gets on)
  s = await until((x) => x.state !== "away", 90000, 200);
  await page.waitForTimeout(500);
  await page.screenshot({ path: shot("prize") });
  d = await dbg();
  const before = from.slice(); before[0] += 1;
  s = await until((x) => x.state === "turn" || x.state === "end", 15000);
  const gained = last(d, /^🎉 .*\+3/);
  check(d.py > 50 && gained !== "" && (await sp()).state === "idle", "afterwards, back on the hill: the better the place, the more tiles on", gained);

  // to the top
  for (let i = 0; i < 12 && s.state !== "end"; i++) {
    s = await until((x) => (x.state === "turn" && x.now === 0) || x.state === "end", 40000);
    if (s.state === "end") break;
    for (let k = 1; k < 30; k++) if (s.tiles[k] !== "plain") await tr("set", k, "plain");
    await tr("ask", 6);
    await page.keyboard.press("Space");
    await page.waitForTimeout(400);
  }
  const coins0 = (await dbg()).coins;
  s = await until((x) => x.state === "end", 40000);
  await page.waitForTimeout(1300);
  await page.screenshot({ path: shot("top") });
  check(s.state === "end" && Math.max(...s.at) === 30 && s.lamps >= 4, "somebody reaches the great star, and the lamps along the way are lit", `tiles ${s.at.join(", ")} · ${s.lamps} lamps`);
  s = await until((x) => x.state === "idle", 15000);
  await page.waitForTimeout(500);
  d = await dbg();
  g = await sp();
  const want = [20, 15, 12, 10][s.places[0] - 1] + s.stars[0] * 2;
  check(d.coins - coins0 === want && Math.hypot(d.px - g.sign[0], d.pz - g.sign[2]) < 4 && d.py < 10, "coins for the place and the stars, and back beside the sign", `+${d.coins - coins0}: ${last(d, /The Star Trail: \+/)}`);
  await page.keyboard.down("KeyW"); await page.waitForTimeout(500); await page.keyboard.up("KeyW");
  const e = await dbg();
  check(Math.hypot(e.px - d.px, e.pz - d.pz) > 1.5, "and the child can walk about again");

  // leaving half way: asked once, sure twice
  await begin();
  await until((x) => x.state === "turn", 9000);
  await page.waitForTimeout(300);
  const use = String((await dbg()).use);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(400);
  const still = (await tr()).state;
  await page.keyboard.press("KeyE");
  s = await until((x) => x.state === "idle", 4000);
  d = await dbg();
  check(/Leave the trail/.test(use) && still !== "idle" && s.state === "idle" && d.py < 10, "E twice leaves it half way", use);
}

/** b: two players on one keyboard. */
async function partB() {
  const { page, dbg, tr, sp, until, begin, big } = await open(true);
  let s = await begin();
  check(s.kids === 2 && s.at.length === 4, "two children and two athletes");
  for (let i = 1; i < 30; i++) await tr("set", i, "plain");
  s = await until((x) => x.state === "turn" && x.now === 0, 9000);
  // player 2's key does not throw player 1's die: it is a hop to cheer
  await page.keyboard.press("Enter");
  let up = 0;
  const y0 = (await dbg()).qy;
  for (let i = 0; i < 12; i++) { up = Math.max(up, (await dbg()).qy - y0); await page.waitForTimeout(25); }
  s = await tr();
  check(s.state === "turn" && up > 0.2, "the other child's JUMP is a hop to cheer, not a throw", `${up.toFixed(2)} m`);
  await tr("ask", 3);
  await page.keyboard.press("Space");
  s = await until((x) => x.state === "turn" && x.now === 1, 12000);
  await page.waitForTimeout(500);
  const words = await big();
  await page.screenshot({ path: shot("two") });
  await tr("ask", 3);
  await page.keyboard.press("Enter");
  s = await until((x) => x.at[1] === 3 && x.state !== "move", 9000);
  await page.waitForTimeout(500);
  const d = await dbg();
  check(/Player 2, your turn!/.test(words) && s.at[0] === 3 && s.at[1] === 3 && Math.hypot(d.px - d.qx, d.pz - d.qz) > 0.4, "they take turns, and stand side by side on the same tile", `${words} · ${Math.hypot(d.px - d.qx, d.pz - d.qz).toFixed(2)} m apart`);
  // a party game for two from up here
  s = await until((x) => x.state === "turn" && x.now === 0, 30000);
  await tr("set", s.at[0] + 1, "game");
  await tr("ask", 1);
  await page.keyboard.press("Space");
  await until((x) => x.state === "away", 12000);
  const g = await sp();
  check(g.kids === 2 && g.field.length === 2, "a party game takes the same four down", g.field.join(", "));
  // walking away from the field ends the whole thing, kindly
  await page.evaluate(() => window.__gameDebug().warp(0, 12, 3));
  s = await until((x) => x.state === "idle", 6000);
  await page.waitForTimeout(400);
  check(s.state === "idle" && (await sp()).state === "idle" && (await big()) === "", "wandering off from the party game ends the Star Trail, with no fuss");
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
