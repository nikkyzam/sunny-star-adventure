/**
 * shots-craft.mjs — the potter's hut (make two pots step by step: centre, open, pull, shape, glaze, fire)
 * and the beehives (bees visit the flowers; puff the smoker, lift a frame, pour a jar of honey).
 * Pictures: 99-craft-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-craft-${name}.png`);
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=none`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  const dbg = () => page.evaluate(() => window.__gameDebug());
  const warp = (x, z, y) => page.evaluate(([a, b, c]) => window.__gameDebug().warp(a, b, c), [x, z, y]);
  const picture = async (name, from, at, wait = 400) => {
    await page.evaluate(([f, a]) => { window.__filmCam = (c) => { c.position.set(f[0], f[1], f[2]); c.lookAt(a[0], a[1], a[2]); }; document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "hidden")); }, [from, at]);
    await page.waitForTimeout(wait);
    await page.screenshot({ path: shot(name) });
    await page.evaluate(() => { window.__filmCam = undefined; document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "")); });
  };
  let d = await dbg();
  const PH = d.play.pottery[0], AP = d.play.apiary[0];
  check(!!PH && !!AP, "there's a potter's hut and beehives");

  // ---- the potter's wheel
  const [sx, sy, sz] = PH.seat, [wx, wy, wz] = PH.wheel;
  await warp(sx, sz, sy + 1.5);
  await page.waitForTimeout(700);
  await picture("hut", [wx + 3.4, wy + 1.6, wz + 3.8], [wx + 0.3, wy, wz - 0.4], 500);
  const c0 = (await dbg()).coins;
  const want = ["Make a pot on the wheel", "Open the middle", "Pull up the walls", "Pull the walls up higher", "Shape your pot", "Glaze it", "Fire it in the kiln"];
  for (let pot = 1; pot <= 2; pot++) {
    for (let i = 0; i < want.length; i++) {
      await warp(sx, sz, sy + 1.5);
      await page.waitForTimeout(300);
      d = await dbg();
      // (the first step's label is "Make a pot on the wheel", which also centres it)
      check(d.use === want[i], `pot ${pot}: next is "${want[i]}"`, `offered "${d.use}"`);
      await page.keyboard.press("KeyE");
      await page.waitForTimeout(1100);
      if (pot === 1 && (i === 0 || i === 3 || i === 4 || i === 5)) await picture(`wheel-${i}`, [wx + 0.55, wy + 0.45, wz + 0.6], [wx, wy + 0.12, wz], 150);
    }
    d = await dbg();
    check(d.play.pottery[0].busy, `pot ${pot} is firing in the kiln`);
    if (pot === 1) await picture("kiln", [wx + 1.0, wy + 0.5, wz + 2.0], [wx + 1.0, wy - 0.2, wz - 0.7], 600);
    for (let i = 0; i < 20 && d.play.pottery[0].busy; i++) { await page.waitForTimeout(300); d = await dbg(); }
    check(d.play.pottery[0].made.length === pot, `pot ${pot} comes out and goes on the shelf`, JSON.stringify(d.play.pottery[0].made));
  }
  const made = d.play.pottery[0].made;
  check(made[0].shape !== made[1].shape && made[0].glaze !== made[1].glaze, "each pot is a different shape and color", JSON.stringify(made));
  check(d.play.pottery[0].done && d.coins - c0 >= 10, "the first pot: +10 coins", `coins ${c0} → ${d.coins}`);
  await warp(sx + 4, sz + 3, sy + 1.5);
  await page.waitForTimeout(400);
  await picture("shelf", [wx + 0.2, wy + 0.6, wz + 1.0], [wx - 0.5, wy + 0.2, wz - 1.6], 300);

  // ---- the beehive
  const [hx, hy, hz] = AP.hive;
  await warp(hx + 0.2, hz + 1.1, hy + 1);
  await page.waitForTimeout(2500);
  d = await dbg();
  check(d.play.apiary[0].bees.some((b) => b.out), "bees are out visiting the flowers", `${d.play.apiary[0].bees.filter((b) => b.out).length} out`);
  const bee = d.play.apiary[0].bees.find((b) => b.out);
  if (bee) await picture("bee", [bee.at[0] + 0.3, bee.at[1] + 0.12, bee.at[2] + 0.3], bee.at, 60);
  await warp(hx + 0.2, hz + 1.1, hy + 1);
  await page.waitForTimeout(400);
  const c1 = (await dbg()).coins;
  for (const [i, label] of ["Puff the smoker", "Lift out a honey frame", "Pour the honey into a jar"].entries()) {
    d = await dbg();
    check(d.use === label, `at the hive: "${label}"`, `offered "${d.use}"`);
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(i === 0 ? 500 : 1200);
    if (i === 0) { d = await dbg(); check(d.play.apiary[0].calm, "the smoke makes the bees calm"); await picture("smoke", [hx - 1.2, hy + 0.3, hz + 1.4], [hx - 0.3, hy - 0.2, hz], 100); }
    if (i === 1) await picture("frame", [hx + 0.7, hy + 0.5, hz + 1.1], [hx, hy + 0.35, hz], 200);
  }
  await page.waitForTimeout(2000);
  d = await dbg();
  check(d.play.apiary[0].jars === 1 && d.play.apiary[0].done && d.coins - c1 >= 10, "a jar of honey on the stand: +10 coins", `jars ${d.play.apiary[0].jars}, coins ${c1} → ${d.coins}`);
  const [tx, ty, tz] = d.play.apiary[0].stand;
  await picture("honey", [tx + 0.5, ty + 1.0, tz + 0.9], [tx, ty + 0.7, tz], 200);
} finally { await browser.close(); server.close(); }
check(errors.length === 0, "no page errors", errors.join("\n"));
process.exit(fails ? 1 : 0);
