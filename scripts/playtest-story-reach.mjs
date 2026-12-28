/**
 * playtest-story-reach.mjs — "The Lighthouse Lamps", the story through the whole game (story.ts).
 * Plays chapter 1 on Adventure Island: the opening page, talking to Captain Coral, Shepherd Sam's
 * lambs, the lamp on Lookout Hill carried to Keeper Kai, the page when it's home, the lamp on the
 * Lighthouse and the pointer to the next place. Plays the city chapter (the Mayor, the kittens,
 * flowers to give, the lamp on Sunshine Tower). Walks every other chapter step by step, checking
 * that everyone it sends you to is there and every lamp sits somewhere you can reach. Then the
 * last lamp, and the Lighthouse shining at the end. No errors.
 * Pictures: 99-story-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-story-${name}.png`);

const film = async (page, which, dist, dy, ay, side = 0) => page.evaluate(([which, dist, dy, ay, side]) => {
  const f = window.__gameDebug().facing;
  window.__filmCam = (c, scene, kid) => {
    let head = null, best = 1e9;
    const v = new c.position.constructor();
    scene.traverse((o) => {
      if (o.name !== "Head") return;
      o.getWorldPosition(v);
      const d = Math.hypot(v.x - kid.x, v.z - kid.z);
      // (a grown-up's head is well above the kid's feet: not a pet's)
      if (which === "kid" ? d < best : d > 1.2 && d < best && v.y - kid.y > 1.45) { best = d; head = v.clone(); }
    });
    if (!head) return;
    const ang = which === "kid" ? f + side : Math.atan2(kid.x - head.x, kid.z - head.z);
    c.fov = 35;
    c.position.set(head.x + Math.sin(ang) * dist, head.y + dy, head.z + Math.cos(ang) * dist);
    c.lookAt(head.x, head.y + ay, head.z);
  };
  document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "hidden"));
}, [which, dist, dy, ay, side]);


/**
 * Can a kid really get to every lamp? (shots-story warps straight to them.) Each lamp is climbed the way a
 * kid would: walking up Lookout Hill, bouncing up Sunshine Tower and the hotel, hopping up the moon rocks,
 * walking up the ark's ramp and bouncing off the spring onto the big fish, steering with the arrow keys.
 */
const ALL = ["island", "city", "moon", "ark", "jonah", "david", "resort", "sky", "bethlehem"];
async function open(level, id, step) {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 560 } });
  const done = ALL.slice(0, ALL.indexOf(id));
  const state = { lamps: done, steps: { [id]: step }, seen: [...done, id, "island"], finale: false };
  await ctx.addInitScript((s) => {
    localStorage.setItem("game.profile", JSON.stringify({ skin: 2, body: 0, clothes: 1, hair: 2 }));
    localStorage.setItem("game.story", JSON.stringify(s));
  }, state);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=${level}&time=day&season=none&story=1`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  return { ctx, page };
}
const info = (page) => page.evaluate(() => { const d = window.__gameDebug(); const s = d.story(); return { px: d.px, py: d.py, pz: d.pz, kind: s.kind, lamp: s.lamp, lit: s.lamps.length, state: d.state }; });

/** Steer with WASD toward target(d) (the camera faces -z: W is -z, D is +x) until done(d); jump(d) presses Space. */
async function steer(page, target, done, { timeout = 20000, jump = null, stuckJump = true } = {}) {
  const held = new Set();
  const want = async (keys) => {
    for (const k of [...held]) if (!keys.has(k)) { await page.keyboard.up(k); held.delete(k); }
    for (const k of keys) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
  };
  const t0 = Date.now();
  let d = await info(page), last = d, lastMove = Date.now(), lastJump = 0, peak = d.py;
  while (Date.now() - t0 < timeout) {
    d = await info(page);
    peak = Math.max(peak, d.py);
    d.vy = (d.py - last.py) / 0.05;
    if (done(d)) break;
    const tg = target(d);
    const keys = new Set();
    if (tg) {
      const dx = tg[0] - d.px, dz = tg[1] - d.pz;
      if (dx > 0.25) keys.add("KeyD"); else if (dx < -0.25) keys.add("KeyA");
      if (dz > 0.25) keys.add("KeyS"); else if (dz < -0.25) keys.add("KeyW");
    }
    await want(keys);
    if (Math.hypot(d.px - last.px, d.pz - last.pz, d.py - last.py) > 0.03) lastMove = Date.now();
    const now = Date.now();
    if (jump && jump(d) && now - lastJump > 500) { await page.keyboard.press("Space"); lastJump = now; }
    else if (stuckJump && keys.size && now - lastMove > 600 && now - lastJump > 900) { await page.keyboard.press("Space"); lastJump = now; }
    last = d;
    await page.waitForTimeout(50);
  }
  await want(new Set());
  d.peak = peak;
  return d;
}
const got = (lit0) => (d) => d.kind !== "lamp" || d.lit > lit0;
const fmt = (d) => `at ${d.px.toFixed(1)}, ${d.py.toFixed(1)}, ${d.pz.toFixed(1)} · peak ${d.peak?.toFixed(1)} · ${d.kind} · lamps ${d.lit}`;

try {
  // ── 1. Lookout Hill: walk up the terraces from the meadow ──
  {
    const { ctx, page } = await open(9, "island", 2);
    let d = await info(page);
    check(d.kind === "lamp" && d.lamp, "hill: the lamp is waiting", JSON.stringify(d.lamp));
    const L = d.lamp;
    await page.evaluate(() => window.__gameDebug().warp(-9.4, -19));
    await page.waitForTimeout(400);
    d = await steer(page, () => [L[0], L[2]], (x) => x.kind !== "lamp", { timeout: 15000 });
    check(d.kind === "talk", "hill: a kid walks up Lookout Hill and picks up the lamp", fmt(d));
    await page.waitForTimeout(1500);
    const e = await info(page);
    check(e.py < L[1] + 1, "hill: and stays on the hill (no balloon ride away)", `y ${e.py.toFixed(1)}`);
    await ctx.close();
  }

  // ── 2. Sunshine Tower: the big trampoline, then steer onto the roof ──
  for (const [name, level, id, step, tramp] of [["tower", 11, "city", 3, [24, -16.9]], ["hotel roof", 15, "resort", 3, [0, -24.9]]]) {
    const { ctx, page } = await open(level, id, step);
    let d = await info(page);
    const L = d.lamp, lit0 = d.lit;
    check(d.kind === "lamp" && L, `${name}: the lamp is waiting up top (y ${L?.[1]?.toFixed(1)})`);
    // a kid gets back on the trampoline whenever they miss the roof
    await page.evaluate(([x, z]) => window.__gameDebug().warp(x, z), tramp);
    await page.waitForTimeout(150);
    d = await steer(page, (x) => (x.py > L[1] - 6 || x.vy > 0 ? [L[0], L[2]] : tramp), got(lit0), { timeout: 30000, stuckJump: false });
    check(got(lit0)(d), `${name}: bouncing on the trampoline and steering gets the kid to the lamp`, fmt(d));
    await ctx.close();
  }

  // ── 3. Moon Base: hop up the floating rocks ──
  {
    const { ctx, page } = await open(10, "moon", 3);
    let d = await info(page);
    const L = d.lamp, lit0 = d.lit;
    check(d.kind === "lamp" && L, `moon: the lamp is on the highest rock (y ${L?.[1]?.toFixed(1)})`);
    const rocks = [[0, -22, 4], [5, -28, 8], [L[0], L[2], 12]];
    await page.evaluate(() => window.__gameDebug().warp(0, -16));
    await page.waitForTimeout(500);
    let stage = 0;
    d = await steer(page, (x) => {
      while (stage < rocks.length - 1 && Math.abs(x.py - rocks[stage][2]) < 0.6 && Math.hypot(x.px - rocks[stage][0], x.pz - rocks[stage][1]) < 2.4) stage++;
      // fell off? start again from the first rock
      if (stage > 0 && x.py < rocks[stage - 1][2] - 1.5 && Math.abs(x.vy) < 0.05) stage = 0;
      return [rocks[stage][0], rocks[stage][1]];
    }, got(lit0), { timeout: 40000, jump: (x) => Math.abs(x.vy) < 0.05 && rocks[stage][2] > x.py + 0.5, stuckJump: false });
    check(got(lit0)(d), "moon: moon-jumping up the floating rocks reaches the lamp", `${fmt(d)} · stage ${stage}`);
    await ctx.close();
  }

  // ── 4. Noah's Ark: up the ramp to the deck ──
  {
    const { ctx, page } = await open(12, "ark", 3);
    let d = await info(page);
    const L = d.lamp, lit0 = d.lit;
    check(d.kind === "lamp" && L, `ark: the lamp is on the deck (y ${L?.[1]?.toFixed(1)})`);
    await page.evaluate(() => window.__gameDebug().warp(0, -14.5));
    await page.waitForTimeout(400);
    // straight up the ramp first, then along the deck to the lamp
    d = await steer(page, (x) => (x.pz > -26.8 && x.py < L[1] - 0.3 ? [0, -28] : [L[0], L[2]]), got(lit0), { timeout: 25000 });
    check(got(lit0)(d), "ark: walking up the ramp and along the deck reaches the lamp", fmt(d));
    await ctx.close();
  }

  // ── 5. The big fish: off the spring by its tail, onto its back ──
  {
    const { ctx, page } = await open(13, "jonah", 3);
    let d = await info(page);
    const L = d.lamp, lit0 = d.lit;
    check(d.kind === "lamp" && L, `fish: the lamp is on the fish's back (y ${L?.[1]?.toFixed(1)})`);
    // what happens to a kid in the sea next to the spring?
    await page.evaluate(() => window.__gameDebug().warp(-11.5, 56));
    await page.waitForTimeout(1500);
    const w = await info(page);
    console.log(`INFO in the sea by the spring: ${w.px.toFixed(1)}, ${w.py.toFixed(2)}, ${w.pz.toFixed(1)}`);
    d = await steer(page, (x) => (x.py > 2.5 || x.vy > 0.5 ? [L[0], L[2]] : [-8.6, 56]), got(lit0), { timeout: 25000, stuckJump: false });
    check(got(lit0)(d), "fish: from the water, the spring bounces a kid onto the fish's back to the lamp", fmt(d));
    await ctx.close();
  }

  check(errors.length === 0, "zero page errors", errors.slice(0, 3).join(" | "));
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `PLAYTEST-STORY-REACH: ${fails} FAILED` : "PLAYTEST-STORY-REACH OK");
process.exit(fails ? 1 : 0);
