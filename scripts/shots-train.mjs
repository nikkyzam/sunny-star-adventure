/**
 * shots-train.mjs — the Sunset Line: a little steam train from Seaside Halt on the east beach, over
 * the sea, to Sunset Island. Hop on while it's in, toot the whistle on the way, arrive for a verse,
 * hop off, ring the station bell, and the train nudges walking kids off its track.
 * Pictures: 99-train-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-train-${name}.png`);
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=none`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  const dbg = () => page.evaluate(() => window.__gameDebug());
  const train = () => page.evaluate(() => window.__gameDebug().play.train);
  const warp = (x, z, y) => page.evaluate(([a, b, c]) => window.__gameDebug().warp(a, b, c), [x, z, y]);
  const text = () => page.evaluate(() => document.body.innerText);
  /** Move the timetable so it's `at` seconds into its cycle. */
  const goPhase = (at) => page.evaluate((a) => { const t = window.__gameDebug().play.train; let d = a - t.phase; d -= Math.floor(d / t.cycle) * t.cycle; t.shift(d); }, at);
  const picture = async (name, from, at, wait = 400) => {
    await page.evaluate(([f, a]) => { window.__filmCam = (c) => { c.position.set(f[0], f[1], f[2]); c.lookAt(a[0], a[1], a[2]); }; document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "hidden")); }, [from, at]);
    await page.waitForTimeout(wait);
    await page.screenshot({ path: shot(name) });
    await page.evaluate(() => { window.__filmCam = undefined; document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "")); });
  };

  let t = await train();
  check(!!t && t.stations.length === 2, "there's a railway with two stations", t && t.stations.map((s) => s.name).join(" & "));
  const [A, B] = t.stations;

  // ---- at Seaside Halt, the train is in
  await goPhase(1);
  const [bx, by, bz] = A.board;
  await warp(bx, bz, by + 0.5);
  await page.waitForTimeout(800);
  t = await train();
  check(t.at === 0, "the train is standing at Seaside Halt", `at ${t.at}, phase ${t.phase.toFixed(1)}`);
  await picture("halt", [A.platform[0] - 3.4, A.platform[1] + 1.6, A.platform[2] - 3.2], [A.platform[0] + 0.4, A.platform[1] + 0.5, A.platform[2] + 1]);
  const e = t.engine;
  await picture("engine", [e[0] + 1.6, e[1] - 0.3, e[2] - 2.2], [e[0] - 0.2, e[1] - 0.8, e[2]]);

  // ---- hop on
  const coins0 = (await dbg()).coins;
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(700);
  let d = await dbg();
  t = await train();
  check(d.mounts.includes("train") && t.riding.length === 1, "E on the platform: on the train, sitting on a bench", `${d.mounts} seats ${t.riding}`);
  check(/All aboard for Sunset Island/.test(await text()), "\"All aboard for Sunset Island!\"");
  const seatY = d.py;
  check(seatY > A.platform[1] - 0.3 && seatY < A.platform[1] + 0.8, "sitting at carriage height", `feet ${seatY.toFixed(2)} / platform ${A.platform[1].toFixed(2)}`);
  await picture("aboard", [d.px - 1.6, d.py + 1.6, d.pz - 2.2], [d.px, d.py + 0.8, d.pz]);

  // ---- off it goes: whistle, chuffing, over the bridge
  await goPhase(t.standing[0][1] - 1.2);
  await page.waitForTimeout(2500);
  t = await train();
  d = await dbg();
  check(t.at === -1 && d.mounts.includes("train"), "it pulls out with the kid on board", `at ${t.at}`);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(400);
  d = await dbg();
  check(d.mounts.includes("train") && /Toot toot/.test(await text()), "E on the move toots the whistle (and doesn't fall off)");
  check(/Toot toot!/.test(await page.evaluate(() => [...document.querySelectorAll("button")].map((b) => b.textContent).join("|"))), "on the move, the ride button says \"Toot toot!\"");
  await goPhase(t.standing[0][1] + 5.5);
  await page.waitForTimeout(900);
  d = await dbg();
  check(d.px > 30 && d.px < 47 && d.py > -0.2, "riding out over the sea", `at ${d.px.toFixed(1)}, ${d.py.toFixed(2)}, ${d.pz.toFixed(1)}`);
  await picture("bridge", [d.px + 3.5, 1.8, d.pz - 6], [d.px - 0.5, d.py + 0.7, d.pz]);

  // ---- arriving at Sunset Island: a verse
  await goPhase(t.standing[1][0] - 2.5);
  await page.waitForTimeout(3500);
  t = await train();
  d = await dbg();
  check(t.at === 1, "it pulls in at Sunset Island", `at ${t.at}`);
  check(t.done && d.coins - coins0 >= 10 && /Psalm 121:8/.test(await text()), "first ride over the sea: +10 coins and Psalm 121:8", `coins ${coins0} → ${d.coins}`);
  await picture("sunset", [B.platform[0] - 1, B.platform[1] + 2.4, B.platform[2] - 4.4], [B.platform[0] + 0.6, B.platform[1] + 0.6, B.platform[2] + 1]);

  // ---- hop off with a move key
  await page.keyboard.down("KeyA");
  await page.waitForTimeout(300);
  await page.keyboard.up("KeyA");
  await page.waitForTimeout(600);
  d = await dbg();
  check(!d.mounts.includes("train") && Math.abs(d.pz - B.platform[2]) < 1.6 && Math.abs(d.py - B.platform[1]) < 0.4, "a move key hops off onto the Sunset Island platform", `${d.px.toFixed(1)}, ${d.py.toFixed(2)}, ${d.pz.toFixed(1)}`);

  // ---- the bell
  await goPhase(t.standing[1][1] + 3);
  const [lx, ly, lz] = B.bell;
  await warp(lx - 0.5, lz - 0.3, ly + 0.5);
  await page.waitForTimeout(700);
  d = await dbg();
  check(d.use === "Ring the station bell", "by the bell: \"Ring the station bell\"", d.use);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(300);
  check(/Ding ding! The train will be here in \d+ seconds/.test(await text()), "ding ding: it says when the train will come");

  // ---- standing on the track: the train nudges you aside
  await goPhase(t.standing[1][0] - 4);
  await page.waitForTimeout(300);
  // (right on the rails of the Sunset Island straight, where the engine will stop)
  await warp(B.platform[0] + 1.5, 19.5, B.platform[1] + 0.5);
  let pushed = false;
  for (let k = 0; k < 30 && !pushed; k++) {
    await page.waitForTimeout(200);
    d = await dbg();
    pushed = Math.abs(d.pz - 19.5) > 0.6;
  }
  check(pushed, "a kid on the track gets nudged off it, not run over", `${d.px.toFixed(1)}, ${d.pz.toFixed(1)}`);

  // ---- the whole line from above
  await picture("line", [37, 46, 19.01], [37, 0, 19], 500);
} catch (e) {
  console.error(e);
  fails++;
} finally {
  check(errors.length === 0, "no page errors", errors.join("\n"));
  await browser.close();
  server.close();
}
console.log(fails ? `SHOTS-TRAIN FAILED (${fails})` : "SHOTS-TRAIN OK");
process.exit(fails ? 1 : 0);
