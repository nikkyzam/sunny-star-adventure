/**
 * shots-shore.mjs — the rock pool (lift three rocks: a crab, a starfish, a sea snail; the crabs on
 * the sand run sideways and dig in) and the campfire (toast marshmallows: eat three golden ones).
 * Pictures: 99-shore-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-shore-${name}.png`);
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=9&time=${process.env.TIME ?? "day"}&season=none`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  const hideToasts = () => page.evaluate(() => document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "hidden")));
  const showToasts = () => page.evaluate(() => document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "")));
  const dbg = () => page.evaluate(() => window.__gameDebug());
  const film = (from, at) => page.evaluate(([f, a]) => { window.__filmCam = (c) => { c.position.set(f[0], f[1], f[2]); c.lookAt(a[0], a[1], a[2]); }; }, [from, at]);
  const unfilm = () => page.evaluate(() => { window.__filmCam = undefined; });
  const warp = (x, z, y) => page.evaluate(([a, b, c]) => window.__gameDebug().warp(a, b, c), [x, z, y]);
  const picture = async (name, from, at, wait = 400) => { await film(from, at); await hideToasts(); await page.waitForTimeout(wait); await page.screenshot({ path: shot(name) }); await unfilm(); await showToasts(); };
  let d = await dbg();
  const RP = d.play.rockPool[0], CF = d.play.campfire[0];
  check(!!RP && !!CF, "there's a rock pool and a campfire");

  // ---- the rock pool
  const [cx, cy, cz] = RP.centre;
  await warp(cx - 6, cz + 5, cy + 1.5);
  await page.waitForTimeout(800);
  await picture("pool", [cx - 3.2, cy + 2.6, cz + 3.4], [cx, cy, cz], 600);
  // run at a crab: it dashes off sideways and digs in
  d = await dbg();
  const crab = d.play.rockPool[0].crabs.find((c) => !c.hidden);
  await warp(crab.x + 0.8, crab.z + 0.4, cy + 1.5);
  let dug = false;
  for (let i = 0; i < 20 && !dug; i++) { await page.waitForTimeout(150); d = await dbg(); dug = d.play.rockPool[0].crabs.some((c) => c.hidden); }
  check(dug, "a crab you run at scuttles off and digs into the sand");
  const c0 = d.coins;
  for (let i = 0; i < 3; i++) {
    const [px, py, pz] = RP.peeks[i];
    // stand on the pool side of the rock, so the lifted rock doesn't hide what's under it
    const ox = (px - cx), oz = (pz - cz), ol = Math.hypot(ox, oz);
    await warp(px - ox / ol * 0.7, pz - oz / ol * 0.7, py + 1.5);
    await page.waitForTimeout(600);
    d = await dbg();
    check(d.use === "Peek under the rock", `rock ${i + 1}: you can peek under it`, `offered "${d.use}"`);
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(700);
    d = await dbg();
    check(d.play.rockPool[0].up[i] && d.play.rockPool[0].found.includes(RP.under[i]), `under rock ${i + 1} there's a ${RP.under[i]}`);
    await picture(`find-${RP.under[i]}`, [px + (px - cx) * 0.2 - oz / ol * 0.9, py + 0.75, pz + (pz - cz) * 0.2 + ox / ol * 0.9], [px, py + 0.05, pz], 200);
  }
  d = await dbg();
  check(d.play.rockPool[0].done && d.coins - c0 >= 10, "all three found: +10 coins", `coins ${c0} → ${d.coins}`);

  // ---- the campfire
  const [fx, fy, fz] = CF.centre;
  await warp(fx, fz + 1.5, fy + 1.5);
  await page.waitForTimeout(700);
  d = await dbg();
  check(d.use === "Toast a marshmallow", "by the fire you can toast a marshmallow", `offered "${d.use}"`);
  const c1 = d.coins;
  // one left too long: it catches fire
  await page.keyboard.press("KeyE");
  for (let i = 0; i < 60; i++) { await page.waitForTimeout(250); d = await dbg(); if (d.play.campfire[0].onFire) break; }
  check(d.play.campfire[0].onFire && d.use === "Blow it out!", "left too long, it catches fire", `t ${d.play.campfire[0].t.toFixed(1)}, offered "${d.use}"`);
  await picture("on-fire", [fx + 1.6, fy + 1.6, fz + 2.6], [fx, fy + 0.7, fz + 0.8]);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(400);
  d = await dbg();
  check(d.use === "Eat your marshmallow" && d.play.campfire[0].grade === "burnt", "blown out, it's burnt", `${d.use}, ${d.play.campfire[0].grade}`);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(1500);
  // three golden ones
  for (let n = 1; n <= 3; n++) {
    d = await dbg();
    await page.keyboard.press("KeyE");
    for (let i = 0; i < 40; i++) { await page.waitForTimeout(200); d = await dbg(); if (d.play.campfire[0].t > 3.6) break; }
    check(d.play.campfire[0].grade === "golden", `marshmallow ${n} is golden`, `${d.play.campfire[0].t.toFixed(1)} s`);
    if (n === 1) {
      await picture("toast", [fx - 1.4, fy + 1.3, fz + 2.6], [fx, fy + 0.75, fz + 0.9]);
    }
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(1500);
  }
  d = await dbg();
  check(d.play.campfire[0].done && d.play.campfire[0].golden === 3 && d.coins - c1 >= 10, "three golden marshmallows: +10 coins", `coins ${c1} → ${d.coins}`);
  await picture("fire", [fx + 3.2, fy + 1.8, fz + 3.6], [fx, fy + 0.5, fz]);

  // ---- people up close (cloth, skin, hair)
  // (the kid's facing the fire, so look back from the fire's side)
  d = await dbg();
  await picture("kid", [d.px + 0.6, d.py + 1.35, d.pz - 1.3], [d.px, d.py + 1.0, d.pz]);
} finally { await browser.close(); server.close(); }
check(errors.length === 0, "no page errors", errors.join("\n"));
process.exit(fails ? 1 : 0);
