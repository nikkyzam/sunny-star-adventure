/**
 * shots-pad.mjs — game controllers (gamepad.ts), with made-up ones: the browser is told that one or two
 * controllers are there and what their sticks and buttons are doing. (No real controller is involved.)
 * a: menus, walking, jumping, gliding, looking, Sports Day for two, pausing, a controller that goes to
 * sleep, the grown-ups' question. b: Baby Play. PART=a or b runs just one. Pictures: 99-pad-*.png.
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
const base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
const errors = [];
let fails = 0;
const check = (ok, what, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}${info ? " — " + info : ""}`); if (!ok) fails++; };
const shot = (name) => join(ROOT, `verification-shots/99-pad-${name}.png`);
const A = 0, RIGHT = 1, LEFT = 2, TOP = 3, START = 9, UP = 12, DOWN = 13, DL = 14, DR = 15;

async function open(path) {
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 700 } });
  await ctx.addInitScript(() => {
    window.__pads = [];
    navigator.getGamepads = () => [0, 1, 2, 3].map((i) => {
      const p = window.__pads[i];
      return p ? { index: i, id: "Test pad", mapping: "standard", connected: true, axes: p.axes, buttons: Array.from({ length: 17 }, (_, b) => ({ pressed: p.down.includes(b), touched: false, value: p.down.includes(b) ? 1 : 0 })) } : null;
    });
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(base + path, { waitUntil: "load" });
  const pad = (i, down = [], axes = [0, 0, 0, 0]) => page.evaluate(([k, d, a]) => { window.__pads[k] = d === null ? null : { down: d, axes: a }; }, [i, down, axes]);
  const tap = async (i, b) => { await pad(i, [b]); await page.waitForTimeout(90); await pad(i); await page.waitForTimeout(90); };
  const ring = () => page.evaluate(() => { const e = document.querySelector(".pad-focus"); return e ? e.dataset.action || e.dataset.two || e.id || e.textContent : null; });
  return { page, pad, tap, ring };
}

async function partA() {
  const { page, pad, tap, ring } = await open("?time=day&season=none&story=0");
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  const dbg = () => page.evaluate(() => { const d = window.__gameDebug(); return { px: d.px, py: d.py, pz: d.pz, qx: d.p2x, qy: d.p2y, qz: d.p2z, yaw: d.camYaw, state: d.state, use: d.use }; });
  const sp = (arg) => page.evaluate((l) => window.__gameDebug().sports(l), arg);
  const shown = (id) => page.evaluate((i) => document.getElementById(i).style.display !== "none", id);
  // ── the title screen ──
  check(await ring() === null, "no controller, no ring");
  await tap(0, A); // (the press that wakes it)
  await page.waitForTimeout(400);
  const hello = await page.evaluate(() => { const h = document.getElementById("pad-hint"); return h.classList.contains("show") ? h.textContent : ""; });
  check(/Controller ready/.test(hello) && (await dbg()).state === "title" && await ring() === "play", "the press that wakes a controller says hello, starts nothing, and the ring is on Play", hello);
  await page.screenshot({ path: shot("title") });
  // every button on the title screen can be reached
  const all = await page.evaluate(() => [...document.querySelectorAll("#ov-title button, #ov-title a[href], #ov-title summary")].filter((e) => e.offsetWidth && e.target !== "_blank").map((e) => e.dataset.action || e.id || e.textContent));
  // (from each button try the four ways; when all have been tried, walk to the nearest one with ways left)
  const ways = [UP, DOWN, DL, DR], edges = new Map();
  let where = await ring();
  const met = new Set([where]);
  const go = async (w) => { await pad(0, [w]); await page.waitForTimeout(26); await pad(0); await page.waitForTimeout(26); const to = await ring(); edges.get(where)[w] = to; met.add(where = to); };
  for (let i = 0; i < 400; i++) {
    if (!edges.has(where)) edges.set(where, {});
    const next = (k) => ways.find((w) => !((edges.get(k) ?? {})[w]));
    let w = next(where);
    if (w === undefined) {
      const seen = new Set([where]), queue = [[where, null]];
      while (queue.length && w === undefined) {
        const [k, first] = queue.shift();
        if (next(k) !== undefined) { w = first; break; }
        for (const v of ways) { const to = edges.get(k)[v]; if (!seen.has(to)) { seen.add(to); queue.push([to, first ?? v]); } }
      }
      if (w === undefined || w === null) break; // (everywhere has been)
    }
    await go(w);
  }
  const missed = [...new Set(all)].filter((k) => !met.has(k));
  check(!missed.length, "the cross reaches every button on the title screen", missed.length ? `missed ${missed.join(", ")}` : `${met.size} buttons`);
  // the grown-ups' question can't be answered with a controller
  await page.evaluate(() => document.querySelector("[data-action=teach]").click());
  await page.waitForTimeout(200);
  const okay = await ring();
  for (let i = 0; i < 4; i++) await tap(0, A);
  check(okay === "gate-ok" && await shown("ov-gate") && !(await shown("ov-teach")), "a controller can't get past the grown-ups' question", `pressed ${okay} four times`);
  await tap(0, RIGHT);
  await page.waitForTimeout(200);
  check(await shown("ov-title"), "the right button goes back");

  // ── Sports Day for two, a controller each ──
  await tap(1, A);
  await page.evaluate(() => document.querySelector("[data-action=sports]").click());
  await page.waitForTimeout(250);
  const first = await ring(), words = await page.evaluate(() => document.getElementById("two-sub").textContent);
  await tap(0, DR);
  const second = await ring();
  await page.screenshot({ path: shot("card") });
  check(first === "one" && second === "friend" && /One controller each/.test(words), "on a card the ring moves from choice to choice", `${first} → ${second} · ${words}`);
  await tap(0, A);
  await page.waitForFunction(() => document.getElementById("ov-games").style.display === "flex", null, { timeout: 30000 }); // (the list of games opens by itself)
  await tap(0, RIGHT);
  await page.waitForTimeout(500);
  let a = await dbg();
  await pad(0, [], [0, -1, 0, 0]); await pad(1, [], [0, 1, 0, 0]);
  await page.waitForTimeout(600);
  let b = await dbg();
  await pad(0); await pad(1);
  check(b.px < a.px - 1 && b.qx > a.qx + 1, "each stick walks its own child", `player 1 ${(b.px - a.px).toFixed(1)} m, player 2 ${(b.qx - a.qx).toFixed(1)} m`);
  await page.waitForTimeout(500);
  a = await dbg();
  await pad(1, [A]);
  let up1 = 0, up2 = 0;
  for (let i = 0; i < 14; i++) { const q = await dbg(); up1 = Math.max(up1, q.py - a.py); up2 = Math.max(up2, q.qy - a.qy); await page.waitForTimeout(25); }
  await pad(1);
  check(up2 > 0.6 && up1 < 0.3, "the second controller's bottom button makes player 2 jump", `player 1 ${up1.toFixed(2)} m, player 2 ${up2.toFixed(2)} m`);
  a = await dbg();
  await pad(0, [], [0, 0, 1, 0]); await page.waitForTimeout(400); await pad(0);
  b = await dbg();
  check(b.yaw < a.yaw - 0.3, "the right stick looks round (right is right)", `${(b.yaw - a.yaw).toFixed(2)}`);
  // back to the field, and start at the sign with the left button
  const sign = (await sp()).sign;
  await page.evaluate(([x, z]) => window.__gameDebug().warp(x + 1, z, 3), [sign[0], sign[2]]);
  await page.waitForTimeout(700);
  await tap(0, LEFT);
  await page.waitForTimeout(300);
  const onList = await ring();
  await tap(0, DOWN);
  for (let i = 0; i < 4 && !/Dash/.test(await ring()); i++) await tap(0, DL);
  const picked = await ring();
  await tap(0, A);
  await page.waitForTimeout(300);
  let s = await sp();
  check(onList === "games-mix" && s.state === "ready" && s.plan.join() === "dash" && s.kids === 2, "the left button uses the sign, and the ring picks a game from the list", `${onList} → ${picked}`);
  for (let i = 0; i < 200 && (s = await sp()).state === "ready"; i++) await page.waitForTimeout(50);
  await pad(0, [], [0, -1, 0, 0]); await pad(1, [], [0, -1, 0, 0]);
  await page.waitForTimeout(700);
  await page.screenshot({ path: shot("race") });
  const t0 = Date.now();
  while (Date.now() - t0 < 30000 && (s = await sp()).state === "dash") {
    if (s.game === "statues") { const go = s.signal === "go" ? [0, -1, 0, 0] : [0, 0, 0, 0]; await pad(0, [], go); await pad(1, [], go); }
    await page.waitForTimeout(40);
  }
  await pad(0); await pad(1);
  check(s.places.length === 1 && s.places2.length === 1, "two controllers run a whole race", `${s.plan[0]}: ${s.places[0]} and ${s.places2[0]}`);

  // ── pause, carry on, and a controller that goes to sleep ──
  await tap(0, START);
  await page.waitForTimeout(200);
  const paused = (await dbg()).state, on = await ring();
  await tap(0, A);
  await page.waitForTimeout(200);
  check(paused === "paused" && (await dbg()).state === "playing", "start pauses, and the bottom button on the ring carries on", `ring on ${on}`);
  await page.waitForTimeout(200);
  await pad(1, null);
  await page.waitForTimeout(300);
  const bye = await page.evaluate(() => document.getElementById("pad-hint").textContent);
  check((await dbg()).state === "paused" && /gone to sleep/.test(bye), "a controller that switches off pauses the game, with a word of help", bye);
}

/** b: Baby Play: a controller in a small hand. */
async function partB() {
  const { page, tap } = await open("#/baby");
  await page.click("[data-action=baby-start]");
  await page.waitForFunction(() => window.__babyDebug?.().touches !== undefined, null, { timeout: 60000 });
  await page.waitForTimeout(800);
  const d = () => page.evaluate(() => window.__babyDebug());
  await tap(0, A);
  const a = await d();
  for (const b of [A, TOP, LEFT, UP, 6, 7]) await tap(0, b);
  const e = await d();
  check(e.touches - a.touches === 6, "Baby Play: every button on a controller does something", `${e.touches - a.touches} of 6`);
}

try {
  const all = { a: partA, b: partB };
  const pick = process.env.PART ? [process.env.PART] : ["a", "b"];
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
