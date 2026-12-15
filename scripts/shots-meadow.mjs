/**
 * shots-meadow.mjs — the butterfly meadow (catch one of each color gently, a second of a color won't go in,
 * let them all go: +10), paper boats on the duck pond (fold, blow to the flag: +10) and fireflies at dusk.
 * Pictures: 99-meadow-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-meadow-${name}.png`);
const open = async (time) => {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=9&time=${time}&season=none`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  return page;
};
try {
  const page = await open("day");
  const hideToasts = () => page.evaluate(() => document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "hidden")));
  const showToasts = () => page.evaluate(() => document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "")));
  const dbg = () => page.evaluate(() => window.__gameDebug());
  const film = (from, at) => page.evaluate(([f, a]) => { window.__filmCam = (c) => { c.position.set(f[0], f[1], f[2]); c.lookAt(a[0], a[1], a[2]); }; }, [from, at]);
  const unfilm = () => page.evaluate(() => { window.__filmCam = undefined; });
  const warp = (x, z, y) => page.evaluate(([a, b, c]) => window.__gameDebug().warp(a, b, c), [x, z, y]);
  const picture = async (name, from, at, wait = 400) => { await film(from, at); await hideToasts(); await page.waitForTimeout(wait); await page.screenshot({ path: shot(name) }); await unfilm(); await showToasts(); };
  let d = await dbg();
  const BM = d.play.meadow[0], PB = d.play.boats[0];
  check(!!BM && !!PB, "there's a butterfly meadow and paper boats");
  check(d.play.fireflies === 0, "no fireflies in the daytime");

  // ---- butterflies
  const [mx, my, mz] = BM.centre;
  await warp(mx + 1, mz + 5.5, my + 1.5);
  await page.waitForTimeout(800);
  await picture("meadow", [mx + 2.5, my + 1.8, mz + 4.8], [mx - 0.5, my + 0.3, mz], 600);
  const c0 = d.coins;
  let dupTried = false, closeShot = false;
  for (let tries = 0; tries < 60; tries++) {
    d = await dbg();
    const m = d.play.meadow[0];
    if (m.inJar.length >= 3) break;
    // a resting butterfly: of a new color (or, once, one we already have)
    const want = m.flies.findIndex((f) => f.state === "rest" && (!m.inJar.includes(f.kind) || (!dupTried && m.inJar.length > 0)));
    if (want < 0) { await page.waitForTimeout(500); continue; }
    const f = m.flies[want];
    await warp(f.at[0] + 0.6, f.at[2] + 0.6, my + 1.5);
    await page.waitForTimeout(350);
    d = await dbg();
    if (!/^Catch the \w+ butterfly gently$/.test(d.use)) continue; // it flew off
    if (!closeShot) {
      closeShot = true;
      const g = d.play.meadow[0].flies.find((q) => q.state === "rest") ?? f;
      await picture("rest", [g.at[0] + 0.45, g.at[1] + 0.3, g.at[2] + 0.45], g.at, 150);
    }
    const before = d.play.meadow[0].inJar.length;
    const dup = d.play.meadow[0].inJar.includes(d.use.split(" ")[2]);
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(300);
    d = await dbg();
    if (dup) { dupTried = true; check(d.play.meadow[0].inJar.length === before, "a second butterfly of a color you have doesn't go in the jar"); }
    else console.log(`  caught ${d.use}: jar ${d.play.meadow[0].inJar.join(", ")}`);
  }
  d = await dbg();
  check(d.play.meadow[0].inJar.length === 3 && new Set(d.play.meadow[0].inJar).size === 3, "one of each color in the jar", d.play.meadow[0].inJar.join(", "));
  if (!dupTried) console.log("SKIP  no chance to try catching a color twice this time (the butterflies didn't rest near enough)");
  const [jx, jy, jz] = BM.jar;
  await warp(jx + 0.9, jz, jy + 1);
  await page.waitForTimeout(500);
  await picture("jar", [jx + 0.7, jy + 0.35, jz + 0.5], [jx, jy, jz], 300);
  d = await dbg();
  check(d.use === "Let the butterflies go", "at the jar you can let them go", `offered "${d.use}"`);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(800);
  d = await dbg();
  check(d.play.meadow[0].done && d.play.meadow[0].inJar.length === 0 && d.coins - c0 >= 10, "let go together: +10 coins", `coins ${c0} → ${d.coins}`);
  await picture("free", [jx + 2.5, jy + 1.5, jz + 2.5], [jx, jy + 1.2, jz], 100);

  // ---- paper boats
  const [tx, ty, tz] = PB.table;
  await warp(tx + 0.6, tz, ty + 1.5);
  await page.waitForTimeout(600);
  d = await dbg();
  check(d.use === "Fold a paper boat", "at the table you can fold a paper boat", `offered "${d.use}"`);
  const c1 = d.coins;
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(400);
  d = await dbg();
  check(d.play.boats[0].afloat, "the boat's on the water");
  let shotBoat = false;
  for (let n = 0; n < 30 && !d.play.boats[0].done; n++) {
    d = await dbg();
    if (!d.play.boats[0].afloat) break;
    const [bx, , bz] = d.play.boats[0].boat;
    const [fx, , fz] = PB.flag;
    // stand behind the boat (away from the flag), on the pond's edge side
    const dx = bx - fx, dz = bz - fz, dl = Math.hypot(dx, dz) || 1;
    await warp(bx + dx / dl * 1.0, bz + dz / dl * 1.0, ty + 1.5);
    await page.waitForTimeout(250);
    d = await dbg();
    if (d.use !== "Blow the boat") { console.log(`  no blow: "${d.use}" boat ${d.play.boats[0].boat.map((v) => v.toFixed(1))} kid ${d.px.toFixed(1)},${d.pz.toFixed(1)}`); await page.waitForTimeout(300); continue; }
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(900);
    d = await dbg();
    console.log(`  blew: boat ${d.play.boats[0].boat.map((v) => v.toFixed(2))} flag ${PB.flag.map((v) => v.toFixed(2))}`);
    if (!shotBoat) { shotBoat = true; const b = d.play.boats[0].boat; await picture("boat", [b[0] + 1.2, b[1] + 0.8, b[2] + 1.4], b, 100); }
  }
  for (let i = 0; i < 10 && !d.play.boats[0].done; i++) { await page.waitForTimeout(300); d = await dbg(); }
  check(d.play.boats[0].done && d.coins - c1 >= 10, "blown across to the flag: +10 coins", `coins ${c1} → ${d.coins}`);
  await page.close();

  // ---- fireflies on a golden evening
  const ev = await open("dusk");
  d = await ev.evaluate(() => window.__gameDebug());
  check(d.play.fireflies > 20, "fireflies come out at dusk", `${d.play.fireflies}`);
  const [ex, ey, ez] = d.play.meadow[0].centre;
  await ev.evaluate(([x, z, y]) => window.__gameDebug().warp(x, z, y), [ex + 2, ez + 6, ey + 1.5]);
  await ev.evaluate(([f, a]) => { window.__filmCam = (c) => { c.position.set(f[0], f[1], f[2]); c.lookAt(a[0], a[1], a[2]); }; document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "hidden")); }, [[ex + 3, ey + 1.6, ez + 6], [ex, ey + 0.6, ez]]);
  await ev.waitForTimeout(1200);
  await ev.screenshot({ path: shot("fireflies") });
} finally { await browser.close(); server.close(); }
check(errors.length === 0, "no page errors", errors.join("\n"));
process.exit(fails ? 1 : 0);
