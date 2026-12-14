/**
 * shots-beach.mjs — skipping stones on the east beach (skip, ripples, 5+ skips: +10 coins) and the
 * lemonade stand (squeeze lemons, pour cups for the thirsty children who walk up: 3 served +10 coins).
 * Pictures: 99-beach-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-beach-${name}.png`);
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=none`, { waitUntil: "load" });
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
  let d = await dbg();
  const SK = d.play.skipping[0], LS = d.play.lemonade[0];
  check(!!SK && !!LS, "there are skipping stones and a lemonade stand");

  // skipping stones: keep going till one skips 5 times
  const c0 = d.coins;
  const [px, py, pz] = SK.pile;
  let shot1 = false;
  for (let n = 1; n <= 6 && !d.play.skipping[0].done; n++) {
    await warp(px + Math.sin(SK.dir) * 0.6, pz + Math.cos(SK.dir) * 0.6, py + 1.5);
    await page.waitForTimeout(600);
    d = await dbg();
    check(d.use === "Skip a stone", `throw ${n}: by the pebbles you can skip a stone`, `offered "${d.use}"`);
    await page.keyboard.press("KeyE");
    if (!shot1) {
      shot1 = true;
      // from the side, looking along the skips
      const fx = Math.sin(SK.dir), fz = Math.cos(SK.dir);
      await film([px + fx * 3 - fz * 3, py + 1.3, pz + fz * 3 + fx * 3], [px + fx * 5, py - 0.6, pz + fz * 5]);
      await hideToasts();
      await page.waitForTimeout(800);
      await page.screenshot({ path: shot("skip") });
      await unfilm();
      await showToasts();
    }
    for (let i = 0; i < 40; i++) { await page.waitForTimeout(150); d = await dbg(); if (!d.play.skipping[0].busy) break; }
    console.log(`  throw ${n}: ${d.play.skipping[0].touches} skips (best ${d.play.skipping[0].best})`);
  }
  check(d.play.skipping[0].best >= 5 && d.play.skipping[0].done && d.coins - c0 >= 10, "with practice a stone skips 5 times: +10 coins", `best ${d.play.skipping[0].best}, coins ${c0} → ${d.coins}`);

  // the lemonade stand
  const [sx, sy, sz] = LS.seller;
  await warp(sx, sz, sy + 1.5);
  await page.waitForTimeout(600);
  d = await dbg();
  check(d.use === "Squeeze a lemon", "behind the counter you can squeeze lemons", `offered "${d.use}"`);
  for (let i = 0; i < 3; i++) { await page.keyboard.press("KeyE"); await page.waitForTimeout(900); }
  d = await dbg();
  check(d.play.lemonade[0].level > 0.95 || d.play.lemonade[0].served > 0, "the lemons fill the jug (or a cup is poured for the first friend)", `level ${d.play.lemonade[0].level.toFixed(2)}, served ${d.play.lemonade[0].served}`);
  const c1 = d.coins, s0 = d.play.lemonade[0].served;
  for (let n = 1; s0 + n <= 3; n++) {
    let who = null;
    for (let i = 0; i < 100 && !who; i++) { await page.waitForTimeout(200); d = await dbg(); who = d.play.lemonade[0].waiting; }
    check(!!who, `customer ${n} walks up to the counter`, who ?? JSON.stringify(d.play.lemonade[0].kids.map((k) => k.state)));
    if (!who) break;
    if (n === 1) {
      const [fx, fy, fz] = LS.front;
      await film([fx - 2.2, fy + 2.0, fz + 3.0], [(fx + sx) / 2, fy + 1.0, (fz + sz) / 2]);
      await hideToasts();
      await page.waitForTimeout(500);
      await page.screenshot({ path: shot("stand") });
      await unfilm();
      await showToasts();
    }
    if (d.play.lemonade[0].level < 0.2) { await page.keyboard.press("KeyE"); await page.waitForTimeout(900); d = await dbg(); }
    check(d.use === `Pour lemonade for ${who}`, `you can pour a cup for ${who}`, `offered "${d.use}"`);
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(900);
    d = await dbg();
    check(d.play.lemonade[0].served === s0 + n && d.play.lemonade[0].waiting === null, `${who} takes the cup and goes`, `served ${d.play.lemonade[0].served}`);
    if (n === 1) {
      await page.waitForTimeout(1500);
      d = await dbg();
      const k = d.play.lemonade[0].kids.find((q) => q.name === who);
      await film([k.at[0] + 2.4, k.at[1] + 1.6, k.at[2] + 1.6], [k.at[0], k.at[1] + 1.0, k.at[2]]);
      await hideToasts();
      await page.waitForTimeout(300);
      await page.screenshot({ path: shot("sip") });
      await unfilm();
      await showToasts();
    }
  }
  d = await dbg();
  check(d.play.lemonade[0].done && d.play.lemonade[0].served === 3 && d.coins - c0 >= 20, "three friends served: +10 coins", `coins ${c0} → ${d.coins}`);
} finally { await browser.close(); server.close(); }
check(errors.length === 0, "no page errors", errors.join("\n"));
process.exit(fails ? 1 : 0);
