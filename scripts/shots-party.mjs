/**
 * shots-party.mjs — the four games in partygames.ts, played for real (through made-up game controllers, so
 * the players steer, hop and slow down as children would), and the list to pick a game from.
 * a: the list, one game on its own, its medal. b: the Sack Race and Egg and Spoon. c: Colour Mats, two
 * players. d: the Lost Sheep, two players. PART=a..d runs just one. Pictures: 99-party-*.png.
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
const shot = (name) => join(ROOT, `verification-shots/99-party-${name}.png`);

async function open(two) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(() => {
    // two made-up controllers, and a little helper that steers each child to wherever __go says
    window.__pads = [{ axes: [0, 0, 0, 0], down: [] }, { axes: [0, 0, 0, 0], down: [] }];
    window.__go = [null, null];
    navigator.getGamepads = () => window.__pads.map((p, i) => ({ index: i, id: "Test pad", mapping: "standard", connected: true, axes: p.axes, buttons: Array.from({ length: 17 }, (_, b) => ({ pressed: p.down.includes(b), touched: false, value: 0 })) }));
    setInterval(() => {
      if (!window.__gameDebug || !(window.__go[0] || window.__go[1])) return;
      const d = window.__gameDebug();
      window.__go.forEach((g, k) => {
        if (!g) return;
        const dx = g[0] - (k ? d.p2x : d.px), dz = g[1] - (k ? d.p2z : d.pz), l = Math.hypot(dx, dz), y = d.camYaw;
        const s = l < 0.25 ? 0 : Math.min(1, 0.45 + l * 0.6);
        window.__pads[k].axes = l < 0.25 ? [0, 0, 0, 0] : [((dx * Math.cos(y) - dz * Math.sin(y)) / l) * s, -((-dx * Math.sin(y) - dz * Math.cos(y)) / l) * s, 0, 0];
      });
    }, 25);
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=sports]");
  await page.click(`[data-two=${two ? "friend" : "one"}]`);
  await page.waitForFunction(() => document.getElementById("ov-games").style.display === "flex", null, { timeout: 40000 }); // (the list of games opens by itself)
  await page.click("[data-action=games-close]");
  await page.waitForTimeout(1200);
  const dbg = () => page.evaluate(() => { const d = window.__gameDebug(); return { px: d.px, py: d.py, pz: d.pz, qx: d.p2x, qz: d.p2z, coins: d.bank ?? d.coins, toasts: d.toasts.map((t) => t.replace(/\u00a0/g, " ")), state: d.state, use: d.use }; });
  const sp = (arg) => page.evaluate((l) => window.__gameDebug().sports(l), arg);
  const until = async (fn, ms = 20000, gap = 60) => { const t0 = Date.now(); for (;;) { const s = await sp(); if (fn(s) || Date.now() - t0 > ms) return s; await page.waitForTimeout(gap); } };
  const go = (k, at) => page.evaluate(([i, a]) => { window.__go[i] = a; if (!a) window.__pads[i].axes = [0, 0, 0, 0]; }, [k, at]);
  const axes = (k, x, y) => page.evaluate(([i, a, b]) => { window.__go[i] = null; window.__pads[i].axes = [a, b, 0, 0]; }, [k, x, y]);
  const down = (k, on) => page.evaluate(([i, o]) => { window.__pads[i].down = o ? [0] : []; }, [k, on]);
  const film = (from, at, fov = 50) => page.evaluate(([f, a, v]) => { window.__filmCam = (c) => { c.fov = v; c.updateProjectionMatrix?.(); c.position.set(f[0], f[1], f[2]); c.lookAt(a[0], a[1], a[2]); }; }, [from, at, fov]);
  const free = () => page.evaluate(() => { window.__filmCam = undefined; });
  const warp = (x, z) => page.evaluate(([a, b]) => window.__gameDebug().warp(a, b, 3), [x, z]);
  return { page, dbg, sp, until, go, axes, down, film, free, warp };
}
/** "… Player 1 (6) · … Player 2 (4) …": the two children's marks. */
const marksOf = (t) => [/Player 1 \((\d+)\)/.exec(t)?.[1], /Player 2 \((\d+)\)/.exec(t)?.[1]];
const last = (d, re) => d.toasts.filter((t) => re.test(t)).pop() ?? "";

/** a: the list of games. */
async function partA() {
  const { page, dbg, sp, until, warp, down, go } = await open(false);
  let s = await sp();
  const toCard = async () => {
    await warp(s.sign[0] + 1, s.sign[2]);
    await page.waitForFunction(() => /Party games/.test(String(window.__gameDebug().use)), null, { timeout: 8000 });
    await page.keyboard.press("KeyE");
    await page.waitForFunction(() => document.getElementById("ov-games").style.display === "flex", null, { timeout: 5000 });
  };
  await toCard();
  const tiles = await page.$$eval("#games-list .game-tile", (l) => l.map((b) => b.innerText.replace(/\s+/g, " ").trim()));
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot("list") });
  check(tiles.length === 10 && (await dbg()).state === "paused", "the sign opens the list: ten games, or three surprises", tiles.join(" · "));
  await page.click("[data-action=games-close]");
  s = await sp();
  check((await dbg()).state === "playing" && s.state === "idle", "\"Not now\" goes back to the field");
  // three surprises: never the same as last time
  const plans = [];
  for (let i = 0; i < 3; i++) {
    await toCard();
    await page.click("[data-action=games-mix]");
    s = await until((x) => x.state !== "idle", 5000);
    plans.push(s.plan);
    await warp(0, 12);
    await until((x) => x.state === "idle", 5000);
  }
  const races = ["dash", "hurdles", "statues", "sack", "egg"];
  check(plans.every((p, i) => new Set(p).size === 3 && races.includes(p[0]) && !races.includes(p[1]) && (i === 0 || p.every((g) => !plans[i - 1].includes(g)))), "three surprises: a race, a game on the field and one more, all new each time", plans.map((p) => p.join("+")).join(" → "));
  // one on its own
  await toCard();
  const coins0 = (await dbg()).coins;
  await page.click("[data-game=sack]");
  s = await until((x) => x.state === "party", 9000);
  check(s.plan.join() === "sack", "picking one plays just that one", s.plan.join());
  for (let i = 0; i < 200 && (await sp()).state === "party"; i++) { await down(0, true); await page.waitForTimeout(45); await down(0, false); await page.waitForTimeout(45); }
  s = await until((x) => x.state === "podium", 15000);
  await until((x) => x.state === "idle", 15000);
  const d = await dbg();
  check(s.places.length === 1 && d.coins - coins0 === 3, "one game, its place, and 3 coins (the big prize is for a whole Sports Day)", `+${d.coins - coins0} · ${last(d, /Sack Race: .*1 Corinthians/)}`);
  await toCard();
  const medal = await page.$eval("[data-game=sack] i", (e) => e.textContent);
  check(medal === ["", "🥇", "🥈", "🥉", "🎗️"][s.places[0]], "the best medal so far shows on its tile", medal);
  // it fits a phone, upright and on its side
  const fits = [];
  for (const [w, h] of [[390, 844], [844, 390], [320, 568]]) {
    await page.setViewportSize({ width: w, height: h });
    await page.waitForTimeout(150);
    fits.push(await page.evaluate(() => { const p = document.querySelector(".games-panel").getBoundingClientRect(); const all = [...document.querySelectorAll(".games-panel button")].map((b) => b.getBoundingClientRect()); return p.left >= 0 && p.right <= innerWidth && all.every((r) => r.top >= 0 && r.bottom <= innerHeight && r.width > 40); }));
    if (w === 390) await page.screenshot({ path: shot("list-phone") });
  }
  check(fits.every(Boolean), "the whole list fits on a phone without scrolling", fits.join(", "));
}

/** b: the two new races, one player. */
async function partB() {
  const { page, dbg, sp, until, axes, down, film, free, warp } = await open(false);
  let s = await sp();
  await warp(s.sign[0] + 1, s.sign[2]);
  await page.waitForTimeout(400);
  await sp("sack,egg,sheep");
  await film([s.startX + 1.5, 2.2, s.laneZ[1] - 5.5], [s.startX - 2.5, 0.8, s.laneZ[1] + 1], 50);
  s = await until((x) => x.state === "party", 9000);
  // pushing the stick does nothing in a sack; every press is a hop
  await axes(0, 0, -1);
  const a = await dbg();
  await page.waitForTimeout(500);
  const b = await dbg();
  check(Math.abs(b.px - a.px) < 0.3, "in a sack, pushing the stick gets you nowhere", `${(a.px - b.px).toFixed(2)} m`);
  await axes(0, 0, 0);
  await down(0, true); await page.waitForTimeout(60); await down(0, false);
  let high = 0;
  for (let i = 0; i < 12; i++) { high = Math.max(high, (await dbg()).py - b.py); if (i === 3) await page.screenshot({ path: shot("sack") }); await page.waitForTimeout(40); }
  const c = await dbg();
  check(b.px - c.px > 1.4 && b.px - c.px < 3.4 && high > 0.3 && high < 0.9, "one press, one hop", `${(b.px - c.px).toFixed(1)} m along, ${high.toFixed(2)} m up`);
  await free();
  for (let i = 0; i < 260 && (await sp()).state === "party"; i++) { await down(0, true); await page.waitForTimeout(40); await down(0, false); await page.waitForTimeout(40); if (i === 9) await page.screenshot({ path: shot("sack-play") }); }
  s = await until((x) => x.state === "between", 15000);
  let d = await dbg();
  const sack = last(d, /Sack Race: /), t = Number(/Your time: ([\d.]+)/.exec(sack)?.[1] ?? 99);
  check(t > 4 && t < 14, "hopping all the way finishes the race", sack);

  // Egg and Spoon: run without a care, and off it goes
  s = await until((x) => x.state === "party" && x.game === "egg", 15000);
  await axes(0, 0, -1);
  let seen = 0;
  for (let i = 0; i < 160; i++) { s = await sp(); seen = Math.max(seen, s.party?.wobble[0] ?? 0); if (seen > 0.7 && seen < 2 && i > 0 && !globalThis.shotEgg) { globalThis.shotEgg = true; const q = await dbg(); await film([q.px + 2.6, 1.9, q.pz + 1.6], [q.px - 0.6, 1.0, q.pz], 45); await page.screenshot({ path: shot("egg") }); await free(); } if (s.party?.drops[0]) break; await page.waitForTimeout(25); }
  const e = await dbg();
  await page.waitForTimeout(500);
  const f = await dbg();
  check(s.party.drops[0] === 1 && Math.abs(f.px - e.px) < 0.4 && f.toasts.some((x) => /egg fell off/.test(x)), "run too long and the egg falls: a stop to pick it up", `after wobbling to ${seen.toFixed(2)}`);
  // then with care: slow down when it is red
  for (let i = 0; i < 700; i++) {
    s = await sp();
    if (s.state !== "party" || !s.party) break;
    const w = s.party.wobble[0];
    if (w > 0.72) await axes(0, 0, 0); else if (w < 0.12) await axes(0, 0, -1);
    if (i === 60) await page.screenshot({ path: shot("egg-play") });
    await page.waitForTimeout(30);
  }
  await axes(0, 0, 0);
  s = await until((x) => x.state === "between", 15000);
  d = await dbg();
  check(s.places.length === 2 && /Your time: [\d.]+/.test(last(d, /Egg and Spoon: /)), "slowing down when it turns red keeps it on the spoon to the finish", last(d, /Egg and Spoon: /));
  await warp(0, 12);
  s = await until((x) => x.state === "idle", 5000);
  await page.waitForTimeout(300);
  const g = await dbg();
  await axes(0, 0, -1); await page.waitForTimeout(600); await axes(0, 0, 0);
  const h = await dbg();
  check(Math.hypot(h.px - g.px, h.pz - g.pz) > 2.4, "back in the world they run as fast as ever", `${Math.hypot(h.px - g.px, h.pz - g.pz).toFixed(1)} m in 0.6 s`);
}

/** c: Colour Mats, two players who listen. */
async function partC() {
  const { page, dbg, sp, until, go, film, free, warp } = await open(true);
  let s = await sp();
  await warp(s.sign[0] + 1, s.sign[2]);
  await page.waitForTimeout(400);
  await sp("mats");
  s = await until((x) => x.state === "party", 9000);
  let round = 0, pics = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    s = await sp();
    if (s.state !== "party" || !s.party) break;
    if (s.party.calling && s.party.round !== round) {
      round = s.party.round;
      const [x, z] = s.party.mat;
      await go(0, [x - 0.4, z]);
      // (player 2 is not listening on the second call)
      await go(1, round === 2 ? [s.center[0], s.center[1] - 1] : [x + 0.4, z + 0.3]);
      if (round === 2) { await page.waitForTimeout(350); await page.screenshot({ path: shot("mats-play") }); }
      if (round === 3) { await film([s.center[0] + 1, 10.5, s.center[1] + 12], [s.center[0] - 0.5, 0, s.center[1] - 1], 50); await page.waitForTimeout(1100); await page.screenshot({ path: shot("mats") }); await free(); pics++; }
    }
    await page.waitForTimeout(40);
  }
  await go(0, null); await go(1, null);
  const d = await dbg();
  const said = last(d, /Colour Mats: /);
  const [p1, p2] = marksOf(said);
  check(round === 6 && Number(p1) >= 6 && Number(p2) >= 5 && Number(p1) + Number(p2) <= 18, "Colour Mats: six calls; being on the mat at the whistle scores, first there scores extra", said);
  check(d.toasts.some((t) => /Run to (RED|YELLOW|GREEN|BLUE|ORANGE|PURPLE)!/.test(t)) && d.toasts.some((t) => /Find the \w+!/.test(t)), "it calls colours first, then pictures", d.toasts.filter((t) => /^(Run to|Find the)/.test(t)).join(" "));
}

/** d: the Lost Sheep, two players. */
async function partD() {
  const { page, dbg, sp, until, go, film, free, warp } = await open(true);
  let s = await sp();
  await warp(s.sign[0] + 1, s.sign[2]);
  await page.waitForTimeout(400);
  await sp("sheep");
  s = await until((x) => x.state === "partyIntro" && x.party, 9000);
  await film([s.center[0] + 2, 12.5, s.center[1] + 14], [s.center[0] - 0.5, 0, s.center[1] - 1], 52);
  await page.waitForTimeout(700);
  await page.screenshot({ path: shot("sheep") });
  await free();
  check(s.party.lambs.length === 7 && s.party.folds.length === 4, "seven lambs on the loose to begin with, and a fold for everyone");
  s = await until((x) => x.state === "party", 9000);
  let most = 0, pic = false;
  const t0 = Date.now();
  while (Date.now() - t0 < 75000) {
    s = await sp();
    if (s.state !== "party" || !s.party) break;
    const d = await dbg();
    const taken = [];
    for (const k of [0, 1]) {
      const me = k ? [d.qx, d.qz] : [d.px, d.pz];
      const mine = s.party.lambs.filter((l) => l.with === k && !l.home).length;
      most = Math.max(most, mine);
      const free = s.party.lambs.filter((l) => l.with < 0 && !taken.includes(l)).sort((a, b) => Math.hypot(a.at[0] - me[0], a.at[1] - me[1]) - Math.hypot(b.at[0] - me[0], b.at[1] - me[1]));
      if (mine >= 2 || (mine && !free.length)) await go(k, s.party.folds[k]);
      else if (free.length) { taken.push(free[0]); await go(k, free[0].at); }
      else await go(k, null);
    }
    if (most >= 2 && !pic) { pic = true; await page.screenshot({ path: shot("sheep-play") }); }
    await page.waitForTimeout(70);
  }
  await go(0, null); await go(1, null);
  const took = (Date.now() - t0) / 1000;
  s = await until((x) => x.state === "between" || x.state === "podium", 8000);
  const d = await dbg(), said = last(d, /Lost Sheep: /);
  const [a, b] = marksOf(said);
  check(most === 2 && Number(a) >= 1 && Number(b) >= 1 && s.party === null && took > 8 && took < 56 && /Luke 15:6/.test(said), "a lamb that is touched follows, two at most, and is counted home in the right fold", `${took.toFixed(0)} s · ${said}`);
  await until((x) => x.state === "podium", 9000);
  await page.waitForTimeout(700);
  await page.screenshot({ path: shot("podium") });
  s = await until((x) => x.state === "idle", 15000);
  check(s.state === "idle" && s.party === null, "everything is put away afterwards");
}

try {
  const all = { a: partA, b: partB, c: partC, d: partD };
  const pick = process.env.PART ? process.env.PART.split("") : ["a", "b", "c", "d"];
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
