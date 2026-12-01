/**
 * shots-treehouse.mjs — Pine Island's treehouse (steps up, the rope bridge across to the lookout,
 * the fireman's pole down) and the main island's bandstand (xylophone, hand-bells and drums each
 * play their tune; all three makes a band, +10 coins). Pictures: 99-tree-*.png.
 * DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-tree-${name}.png`);
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=9&time=day`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  const hideToasts = () => page.evaluate(() => document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "hidden")));
  const dbg = () => page.evaluate(() => window.__gameDebug());
  const film = (from, at) => page.evaluate(([f, a]) => { window.__filmCam = (c) => { c.position.set(f[0], f[1], f[2]); c.lookAt(a[0], a[1], a[2]); }; }, [from, at]);
  const unfilm = () => page.evaluate(() => { window.__filmCam = undefined; });
  const warp = (x, z, y) => page.evaluate(([a, b, c]) => window.__gameDebug().warp(a, b, c), [x, z, y]);
  let d = await dbg();
  const T = d.play.tree[0];
  check(!!T, "there's a treehouse on Pine Island");
  const [dx, dy, dz] = T.deck, [lx, ly, lz] = T.lookout;

  // up on the deck: the steps climb evenly, and the hut's deck holds a kid
  await warp(dx, dz, dy + 1);
  await page.waitForTimeout(1200);
  d = await dbg();
  check(Math.abs(d.py - dy) < 0.25, "a kid can stand in the treehouse", `y ${d.py.toFixed(2)} vs ${dy.toFixed(2)}`);
  const steps = await page.evaluate(([x, z]) => { const g = window.__gameDebug(); const out = []; for (let i = 8; i >= 0; i--) out.push(g.groundAt(x, z + 1.7 + 0.25 + i * 0.5)); return out; }, [dx, dz]);
  check(steps.every((h, i) => i === 0 || h > steps[i - 1] + 0.2) && dy - steps[8] < 0.5, "the steps climb evenly up to the hut", steps.map((h) => h?.toFixed(1)).join(" "));
  await film([dx - 4, dy + 1.5, dz + 9], [dx + 3.5, dy - 0.5, dz]);
  await hideToasts();
  await page.waitForTimeout(500);
  await page.screenshot({ path: shot("treehouse") });
  await unfilm();
  // the rope bridge: walk across it (it dips a little in the middle)
  const mid = (dx + lx) / 2;
  await warp(mid, dz, dy + 1);
  await page.waitForTimeout(1000);
  d = await dbg();
  check(d.py > dy - 0.4 && d.py < dy, "the rope bridge holds a kid in the middle, dipping a little", `y ${d.py.toFixed(2)} (deck ${dy.toFixed(2)})`);
  await film([mid + 1, dy + 1.4, dz + 4.5], [mid, dy + 0.5, dz]);
  await hideToasts();
  await page.waitForTimeout(400);
  await page.screenshot({ path: shot("bridge") });
  await unfilm();
  // the lookout and the fireman's pole
  await warp(T.pole[0] - 0.7, T.pole[2], dy + 1);
  await page.waitForTimeout(900);
  d = await dbg();
  check(Math.abs(d.py - ly) < 0.25, "the lookout holds a kid", `y ${d.py.toFixed(2)}`);
  check(d.canMount === "pole", "by the pole you can grab it", `canMount ${d.canMount}`);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(250);
  d = await dbg();
  const y0 = d.play.poling;
  await film([T.pole[0] + 3, dy, T.pole[2] + 3.5], [T.pole[0], dy - 1, T.pole[2]]);
  await hideToasts();
  await page.waitForTimeout(80);
  await page.screenshot({ path: shot("pole") });
  await unfilm();
  await page.waitForTimeout(1600);
  d = await dbg();
  check(y0 !== null && y0 < ly, "E grabs the pole and slides down", `from ${y0?.toFixed?.(2)}`);
  check(d.mounted === null && d.play.poling === null && Math.abs(d.py - T.bottom[1]) < 0.3, "the kid lands at the foot of the pole", `y ${d.py.toFixed(2)} vs ${T.bottom[1].toFixed(2)}`);

  // the bandstand: each instrument plays its tune
  const B = d.play.band[0];
  check(!!B && B.instruments.length === 3, "there's a bandstand with three instruments");
  const coins0 = d.coins;
  const [bx, by, bz] = B.centre;
  for (let k = 0; k < 3; k++) {
    const ins = B.instruments[k];
    // stand between the instrument and the middle
    const ax = ins.at[0] + (bx - ins.at[0]) * 0.45, az = ins.at[2] + (bz - ins.at[2]) * 0.45;
    await warp(ax, az, by + 1);
    await page.waitForTimeout(800);
    d = await dbg();
    check(d.use === ins.label, `by the ${ins.kind} you can play it`, `offered "${d.use}"`);
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(900);
    d = await dbg();
    check(d.play.bandPlaying === k, `the ${ins.kind} tune starts`);
    if (k === 0) {
      await film([bx + 1.5, by + 2.4, bz + 4.8], [bx - 0.3, by + 0.8, bz - 0.6]);
      await hideToasts();
      await page.waitForTimeout(300);
      await page.screenshot({ path: shot("bandstand") });
      await unfilm();
    }
    await page.waitForFunction(() => window.__gameDebug().play.bandPlaying === null, null, { timeout: 15000 }).catch(() => {});
  }
  d = await dbg();
  check(d.play.bandPlayed.length === 3 && d.play.bandDone && d.coins >= coins0 + 10, "playing all three makes a band (+10 coins)", `played ${d.play.bandPlayed}, coins ${coins0} → ${d.coins}`);
  check(errors.length === 0, "no page errors", errors[0]);
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `SHOTS-TREEHOUSE FAILED (${fails})` : "SHOTS-TREEHOUSE OK");
process.exit(fails ? 1 : 0);
