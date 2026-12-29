/**
 * shots-lamp.mjs — Pass the Lamp (partygames.ts), the party game with one team and no losers, played through
 * made-up game controllers. a: one child with three athletes. b: two children, and a child who only stands
 * there. PART=a or b runs just one. Pictures: 99-lamp-*.png. DIST=dist-x for another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-lamp-${name}.png`);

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

/** Play it: whoever has the lamp takes it to the next post, or to a friend when the flame gets small. */
async function play(g, kids, name) {
  const { page, sp, go } = g;
  let pic = 0, least = 99, most = 0, held = new Set(), s;
  const t0 = Date.now();
  while (Date.now() - t0 < 95000) {
    s = await sp();
    if (s.state !== "party" || !s.party) break;
    const p = s.party, d = await g.dbg(), at = (w) => (w === 0 ? [d.px, d.pz] : w < s.kids ? [d.qx, d.qz] : (() => { const r = s.rivals.find((o) => o.name === s.field[w - s.kids]); return [r.at[0], r.at[2]]; })());
    least = Math.min(least, p.flame); most = Math.max(most, p.next); held.add(p.holder);
    for (const k of kids) {
      const me = at(k), n = p.posts[Math.min(7, p.next)].at;
      if (p.holder === k) {
        const far = Math.hypot(n[0] - me[0], n[1] - me[1]) / 6;
        const mates = [0, 1, 2, 3].filter((w) => w !== k).map((w) => at(w)).sort((a, b) => Math.hypot(a[0] - me[0], a[1] - me[1]) - Math.hypot(b[0] - me[0], b[1] - me[1]));
        await go(k, p.flame > far + 0.5 ? n : mates[0]);
      } else { const o = at(p.holder); await go(k, [(o[0] + n[0]) / 2, (o[1] + n[1]) / 2]); }
    }
    if (p.next === 3 && !pic) { pic = 1; await page.screenshot({ path: shot(`${name}-play`) }); }
    if (p.next === 5 && pic === 1) { pic = 2; await g.film([s.center[0] + 3, 9.5, s.center[1] + 13], [s.center[0] - 0.5, 0.6, s.center[1] - 1], 52); await page.waitForTimeout(250); await page.screenshot({ path: shot(name) }); await g.free(); }
    await page.waitForTimeout(60);
  }
  for (const k of [0, 1]) await go(k, null);
  return { s, secs: (Date.now() - t0) / 1000, least, most, held: held.size };
}
async function begin(g) {
  const s = await g.sp();
  await g.warp(s.sign[0] + 1, s.sign[2]);
  await g.page.waitForTimeout(400);
  await g.sp("lamp");
  return g.until((x) => x.state === "party", 12000);
}

async function partA() {
  const g = await open(false);
  let s = await begin(g);
  check(s.party.posts.length === 8 && s.party.posts.every((p) => !p.lit) && s.party.holder === 0, "eight dark lamp posts, and the child has the lamp first");
  const r = await play(g, [0], "one");
  const d = await g.dbg();
  s = await g.until((x) => x.state === "between" || x.state === "podium", 6000);
  check(r.held >= 3 && /All 8 lamps, lit together!.*Matthew 5:16/.test(last(d, /lamps/)), "the whole team lights all eight, passing the lamp on", `${r.secs.toFixed(0)} s, ${r.held} of the four carried it · ${last(d, /lamps/)}`);
  check(s.places.join() === "1" && s.points.every((p) => p === 4), "everybody comes first: one team", `points ${s.points.join(", ")}`);
  await g.until((x) => x.state === "podium", 8000);
  await g.page.waitForTimeout(700);
  await g.page.screenshot({ path: shot("podium") });
  const words = await g.page.evaluate(() => document.getElementById("seek-small").textContent);
  check(words === "Champions together!", "and gold for everybody on the mats", words);
}
async function partB() {
  const g = await open(true);
  await begin(g);
  const r = await play(g, [0, 1], "two");
  const d = await g.dbg();
  check(r.held >= 3 && /All 8 lamps/.test(last(d, /lamps/)), "two children and two athletes light them all", `${r.secs.toFixed(0)} s · ${last(d, /lamps/)}`);
  await g.until((x) => x.state === "idle", 25000);
  // nobody plays: the athletes still come for the lamp, and it ends kindly
  await begin(g);
  let outs = 0, was = false, s;
  const t0 = Date.now();
  while (Date.now() - t0 < 20000) { s = await g.sp(); if (s.state !== "party") break; if (s.party.out && !was) outs++; was = s.party.out; await g.page.waitForTimeout(80); }
  const p = s.party;
  check(p === null || (p.passes >= 2 && p.next >= 1), "two children who only stand there: the athletes come to them, and lamps are still lit", p ? `${p.passes} passes, ${p.next} lit, went out ${outs} times in 20 s` : "all lit");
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
