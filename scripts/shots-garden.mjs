/**
 * shots-garden.mjs — My Little Garden on Adventure Island (src/game/garden.ts):
 *  - four raised beds by the house near the start; plant a seed in one,
 *  - water it (it grows halfway to the next stage), and it sprouts within a minute,
 *  - it grows in real time (the test moves the garden's clock on): little plant, bud, then in bloom,
 *  - picking it gives coins and a verse, and the kind goes in the garden book,
 *  - coming back later: "your garden grew while you were away", and the title screen says so,
 *  - pictures of every kind in bloom, and the stages.
 * Pictures: 99-garden-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-garden-${name}.png`);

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

async function game(ctx, profile) {
  await ctx.addInitScript((p) => { localStorage.setItem("game.profile", JSON.stringify(p)); }, profile);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=none`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(2000);
  return page;
}


const G = (page) => page.evaluate(() => { const d = window.__gameDebug(); return { garden: d.garden(), bank: d.bank, toast: d.toasts[d.toasts.length - 1] ?? "" }; });
const gardenCam = (page, ax, az, ay, dist = 4.2, h = 2.6) => page.evaluate(([ax, az, ay, dist, h]) => {
  window.__filmCam = (c) => { c.fov = 42; c.position.set(ax + dist * 0.8, ay + h, az + dist * 0.6); c.lookAt(ax, ay + 0.25, az); };
}, [ax, az, ay, dist, h]);
const hour = 3600_000;

try {
  const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
  const page = await game(ctx, { skin: 1, body: 0, clothes: 0, hair: 1 });
  let g = await G(page);
  check(!!g.garden && g.garden.beds.length === 4 && g.garden.beds.every((b) => b.kind === null), "the garden has four empty beds", JSON.stringify(g.garden?.centre));
  const [cx, cy, cz] = g.garden.centre;
  const bed = g.garden.beds[1].at; // the north-east bed
  await page.evaluate(([x, z, y]) => window.__gameDebug().warp(x + 0.62, z, y + 0.5), [bed[0], bed[2], bed[1]]);
  await page.waitForTimeout(700);
  await gardenCam(page, cx, cz, cy);
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot("empty") });
  check(/Plant a seed/.test(await page.evaluate(() => document.body.innerText)), "next to an empty bed: Plant a seed");
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(400);
  g = await G(page);
  const b1 = g.garden.beds[1];
  check(b1.kind === 0 && b1.stage === 0 && /planted a sunflower seed/.test(g.toast), "planting: a sunflower seed goes in", g.toast);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(400);
  g = await G(page);
  check(/Splish, splash/.test(g.toast) && g.garden.beds[1].nextIn <= 31_000 && !g.garden.beds[1].canWater, "watering: it'll sprout in half the time, once a stage", `${g.toast} · ${g.garden.beds[1].nextIn} ms`);
  // ... and a little later it sprouts (the clock moves on 31 s)
  await page.evaluate(() => window.__gameDebug().gardenSkip(31_000));
  await page.waitForTimeout(1600);
  g = await G(page);
  check(g.garden.beds[1].stage === 1 && /sprouted/.test(g.toast), "a minute later: a sprout, and a message", g.toast);
  await page.screenshot({ path: shot("sprout") });

  // plant the other three beds (tulips, strawberries, roses, the kinds not grown yet)
  for (const i of [0, 2, 3]) {
    const at = g.garden.beds[i].at;
    await page.evaluate(([x, z, y]) => window.__gameDebug().warp(x + (x < 0 ? 0 : 0) + 0.62, z, y + 0.5), [at[0], at[2], at[1]]);
    await page.waitForTimeout(500);
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(300);
  }
  g = await G(page);
  check(g.garden.beds.map((b) => b.kind).join(",") === "1,0,2,3", "each bed gets a kind not grown yet", g.garden.beds.map((b) => b.kind).join(","));
  // the stages, by moving the clock on
  await page.evaluate(() => window.__gameDebug().gardenSkip(12 * 60_000));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: shot("little") });
  await page.evaluate(() => window.__gameDebug().gardenSkip(40 * 60_000));
  await page.waitForTimeout(1500);
  g = await G(page);
  check(g.garden.beds[1].stage === 3, "about an hour on: buds", g.garden.beds.map((b) => b.stage).join(","));
  await page.screenshot({ path: shot("buds") });
  await page.evaluate((ms) => window.__gameDebug().gardenSkip(ms), 3 * hour);
  await page.waitForTimeout(1500);
  g = await G(page);
  check(g.garden.beds.every((b) => b.stage === 4), "a few hours on: everything is in bloom", g.garden.beds.map((b) => b.stage).join(","));
  await page.screenshot({ path: shot("bloom") });
  await gardenCam(page, cx, cz, cy, 2.6, 1.4);
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot("bloom-close") });

  // pick the sunflower
  const bank0 = g.bank;
  await page.evaluate(([x, z, y]) => window.__gameDebug().warp(x + 0.62, z, y + 0.5), [bed[0], bed[2], bed[1]]);
  await page.waitForTimeout(600);
  check(/Pick the sunflower/.test(await page.evaluate(() => document.body.innerText)), "in bloom: Pick the sunflower");
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(400);
  g = await G(page);
  check(g.bank === bank0 + 10 && g.garden.beds[1].kind === null && g.garden.kinds === 1 && /garden book: 1 of 6/.test(g.toast), "picking: +10 coins, the bed is free, 1 of 6 in the garden book", g.toast);
  check(/\(Matthew|\(Ecclesiastes|\(Song|\(Genesis/.test(g.toast), "a garden verse");
  check(errors.length === 0, "no page errors (so far)", errors.join("\n").slice(0, 300));
  await ctx.close();

  // ---- coming back later: the garden grew while they were away
  const ctx2 = await browser.newContext({ viewport: { width: 900, height: 600 } });
  await ctx2.addInitScript(() => {
    const now = Date.now();
    localStorage.setItem("game.garden", JSON.stringify({
      beds: [{ k: 4, p: now - 5 * 3600_000, b: 0, w: 3 }, { k: 5, p: now - 5 * 3600_000, b: 0, w: 3 }, { k: 1, p: now - 5 * 3600_000, b: 0, w: 3 }, { k: 2, p: now - 5 * 3600_000, b: 0, w: 3 }],
      grown: [1, 1, 1, 1, 0, 0], seen: [1, 1, 0, 0],
    }));
  });
  const t = await ctx2.newPage();
  t.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await t.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=none`, { waitUntil: "load" });
  await t.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await t.waitForTimeout(2500);
  const line = (await t.textContent("#title-garden")) ?? "";
  check(/4 things are ready to pick/.test(line) && await t.isVisible("#title-garden"), "the title screen says what's waiting in the garden", line);
  await t.click("[data-action=play]");
  await t.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await t.waitForFunction(() => window.__gameDebug().toasts.some((x) => /Welcome back! 4 things are ready to pick/.test(x)), null, { timeout: 15000 }).catch(() => {});
  const toasts = await t.evaluate(() => window.__gameDebug().toasts);
  check(toasts.some((x) => /Welcome back! 4 things are ready to pick/.test(x)), "playing: a welcome back about the garden", toasts.slice(-2).join(" | "));
  // the last two kinds: daisies and a pumpkin, close up
  const g2 = await G(t);
  const [x2, y2, z2] = g2.garden.centre;
  await t.evaluate(([x, z, y]) => window.__gameDebug().warp(x + 3.2, z, y + 0.5), [x2, z2, y2]);
  await t.waitForTimeout(1500);
  for (const [i, name] of [[0, "daisies"], [1, "pumpkin"], [2, "tulips"], [3, "strawberries"]]) {
    const at = g2.garden.beds[i].at;
    await t.evaluate(([x, y, z]) => {
      window.__filmCam = (c) => { c.fov = 38; c.position.set(x + 1.3, y + 0.9, z + 0.9); c.lookAt(x, y + 0.15, z); };
    }, at);
    await t.waitForTimeout(400);
    await t.screenshot({ path: shot(name) });
  }
  // pick them both: 3, then... the pumpkin makes 6? (grown: 4 kinds, plus daisies and pumpkin = 6)
  const b0 = (await G(t)).bank;
  for (const i of [0, 1]) {
    const at = g2.garden.beds[i].at;
    await t.evaluate(([x, z, y]) => window.__gameDebug().warp(x + 0.62, z, y + 0.5), [at[0], at[2], at[1]]);
    await t.waitForTimeout(500);
    await t.keyboard.press("KeyE");
    await t.waitForTimeout(400);
  }
  const g3 = await G(t);
  check(g3.garden.kinds === 6 && g3.bank - b0 >= 45 && g3.bank - b0 <= 48, "growing all six kinds: +10, +10 and a +25 bonus", `${g3.garden.kinds} kinds, ${b0} → ${g3.bank}`);
  await t.waitForTimeout(7000);
  const last = await t.evaluate(() => window.__gameDebug().toasts.slice(-1)[0]);
  check(/every kind/.test(last), "and a message for growing every kind", last);
  await ctx2.close();
  check(errors.length === 0, "no page errors", errors.join("\n").slice(0, 400));
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `SHOTS-GARDEN: ${fails} FAILED` : "SHOTS-GARDEN OK");
process.exit(fails ? 1 : 0);
