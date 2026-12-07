/**
 * shots-sports.mjs — the football goal and the skittles alley on the meadow by the start: E kicks
 * the ball into the net (+10 coins for the first goal), running into it is aimed too, the ball
 * comes back to the spot; a rolled ball knocks the skittles down (all six: +10 coins) and they
 * stand back up; walking into them doesn't count. Pictures: 99-sport-*.png. DIST=dist-x for another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-sport-${name}.png`);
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
  const G = d.play.goal[0], K = d.play.skittles[0];
  check(!!G && !!K, "there's a goal and a skittles alley on the meadow");
  const ballAt = (home) => d.play.balls.find((b) => Math.hypot(b.home[0] - home[0], b.home[2] - home[2]) < 1);
  const fb = ballAt(G.spot);
  check(!!fb, "a ball waits on the penalty spot");

  // E kicks it into the net
  const [sx, , sz] = fb.at;
  await warp(sx + 1.35, sz, 1.5);
  await page.waitForTimeout(800);
  d = await dbg();
  check(d.use === "Kick the ball", "by the ball you can kick it", `offered "${d.use}"`);
  const c0 = d.coins;
  await film([G.mouth[0] + 4, 2.6, G.mouth[2] + 6.5], [G.mouth[0] + 0.5, 0.9, G.mouth[2]]);
  await hideToasts();
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(420);
  await page.screenshot({ path: shot("kick") });
  await page.waitForFunction(() => window.__gameDebug().play.goal[0].scored >= 1, null, { timeout: 5000 }).catch(() => {});
  await page.waitForTimeout(150);
  await page.screenshot({ path: shot("goal") });
  await unfilm();
  await showToasts();
  d = await dbg();
  check(d.play.goal[0].scored === 1 && d.coins - c0 >= 10, "it goes in: GOAL, +10 coins", `goals ${d.play.goal[0].scored}, coins ${c0} → ${d.coins}`);
  await page.waitForTimeout(2600);
  d = await dbg();
  const back = ballAt(G.spot);
  check(Math.hypot(back.at[0] - back.home[0], back.at[2] - back.home[2]) < 0.3, "the ball comes back to the spot");
  // running into it from a slight angle still goes in
  await warp(sx + 0.85, sz + 0.25, 1.5);
  await page.waitForFunction(() => window.__gameDebug().play.goal[0].scored >= 2, null, { timeout: 5000 }).catch(() => {});
  d = await dbg();
  check(d.play.goal[0].scored === 2, "running into the ball is aimed at the goal too", `goals ${d.play.goal[0].scored}`);
  await warp(sx + 4, sz + 3, 1.5);

  // skittles: roll the ball down the lane
  const kb = ballAt(K.start);
  check(!!kb && K.standing === 6, "six skittles stand at the end of the lane, the ball at the other");
  await page.waitForTimeout(2500);
  await warp(K.start[0] + 1.35, K.start[2], 1.5);
  await page.waitForTimeout(800);
  d = await dbg();
  check(d.use === "Kick the ball", "at the lane's end you can roll the ball", `offered "${d.use}"`);
  const c1 = d.coins;
  await film([K.head[0] + 3.2, 1.5, K.head[2] + 2.6], [K.head[0] - 0.4, 0.35, K.head[2]]);
  await hideToasts();
  await page.keyboard.press("KeyE");
  await page.waitForFunction(() => window.__gameDebug().play.skittles[0].standing < 6, null, { timeout: 4000 }).catch(() => {});
  await page.waitForTimeout(120);
  await page.screenshot({ path: shot("skittles") });
  await page.waitForTimeout(1200);
  d = await dbg();
  await unfilm();
  await showToasts();
  const down = 6 - d.play.skittles[0].standing;
  check(down >= 4, "the ball knocks the skittles down", `${down} down`);
  if (down === 6) check(d.play.skittles[0].strikes === 1 && d.coins - c1 >= 10, "all six down: +10 coins", `coins ${c1} → ${d.coins}`);
  await page.waitForTimeout(4000);
  d = await dbg();
  const kb2 = ballAt(K.start);
  check(d.play.skittles[0].standing === 6 && Math.hypot(kb2.at[0] - kb2.home[0], kb2.at[2] - kb2.home[2]) < 0.3, "they stand back up and the ball comes back", `standing ${d.play.skittles[0].standing}`);
  // walking into them knocks them over but doesn't count
  const s0 = d.play.skittles[0].strikes;
  for (const p of d.play.skittles[0].pins) { await warp(p.at[0], p.at[2], 1.5); await page.waitForTimeout(120); }
  await page.waitForTimeout(600);
  d = await dbg();
  check(d.play.skittles[0].standing < 6 && d.play.skittles[0].strikes === s0, "walking through knocks them over, but no prize", `standing ${d.play.skittles[0].standing}, strikes ${s0} → ${d.play.skittles[0].strikes}`);

  // the other beach balls don't offer a kick (E stays free for bikes and scooters)
  const other = d.play.balls.find((b) => b.home[0] === 3.5 && b.home[2] === 9);
  if (other) {
    await warp(other.at[0] + 1.3, other.at[2], 1.5);
    await page.waitForTimeout(600);
    d = await dbg();
    check(d.use !== "Kick the ball", "an ordinary beach ball doesn't offer a kick", `offered "${d.use}"`);
  }
  // a wide view
  await warp(-1, 8, 1.5);
  await film([6, 6.5, 12], [-4, 0.5, 2]);
  await hideToasts();
  await page.waitForTimeout(700);
  await page.screenshot({ path: shot("meadow") });
} finally { await browser.close(); server.close(); }
check(errors.length === 0, "no page errors", errors.join("\n"));
process.exit(fails ? 1 : 0);
