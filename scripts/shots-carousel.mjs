/**
 * shots-carousel.mjs — Pine Island's carousel (climb on a horse, it turns and the horses bob, two
 * laps gives +10 coins, hop off the edge) and the Christmas snowy corner (roll three snowballs,
 * dress the snowman: +10 coins; no snow outside Christmas). Pictures: 99-fair-*.png.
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
const shot = (name) => join(ROOT, `verification-shots/99-fair-${name}.png`);
const open = async (page, season) => {
  await page.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=${season}`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(2500);
};
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await open(page, "christmas");
  const hideToasts = () => page.evaluate(() => document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "hidden")));
  const showToasts = () => page.evaluate(() => document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "")));
  const dbg = () => page.evaluate(() => window.__gameDebug());
  const film = (from, at) => page.evaluate(([f, a]) => { window.__filmCam = (c) => { c.position.set(f[0], f[1], f[2]); c.lookAt(a[0], a[1], a[2]); }; }, [from, at]);
  const unfilm = () => page.evaluate(() => { window.__filmCam = undefined; });
  const warp = (x, z, y) => page.evaluate(([a, b, c]) => window.__gameDebug().warp(a, b, c), [x, z, y]);
  let d = await dbg();
  const C = d.play.carousel[0];
  check(!!C, "there's a carousel on Pine Island");
  const [cx, cy, cz] = C.centre;

  // a still carousel, from the meadow
  await warp(cx + 2, cz + C.r + 2.5, cy + 1);
  await page.waitForTimeout(1200);
  await film([cx + 8.5, cy + 3.4, cz - 4], [cx, cy + 1.5, cz]);
  await hideToasts();
  await page.waitForTimeout(500);
  await page.screenshot({ path: shot("carousel") });
  await unfilm();

  // climb on from the step
  await warp(cx, cz + C.r + 0.5, cy + 1);
  await page.waitForTimeout(900);
  d = await dbg();
  check(d.canMount === "carousel", "by the carousel you can climb on a horse", `canMount ${d.canMount}, y ${d.py.toFixed(2)} vs ${cy.toFixed(2)}`);
  const coins0 = d.coins;
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(400);
  d = await dbg();
  check(d.mounted === "carousel" && !!d.play.riding, "E puts the kid on a horse", `mounted ${d.mounted}`);
  const h = d.play.riding?.h ?? 0;
  const ys = [];
  for (let i = 0; i < 8; i++) { await page.waitForTimeout(500); d = await dbg(); ys.push(d.py); }
  const seat = d.play.carousel[0].seats[h];
  check(d.play.carousel[0].spin > 0.2, "it starts turning", `spin ${d.play.carousel[0].spin.toFixed(2)}`);
  check(Math.hypot(d.px - seat[0], d.pz - seat[2]) < 0.05 && Math.abs(d.py + 0.45 - seat[1]) < 0.05, "the kid stays on their horse", `kid ${d.px.toFixed(2)},${d.pz.toFixed(2)} seat ${seat[0].toFixed(2)},${seat[2].toFixed(2)}`);
  check(Math.max(...ys) - Math.min(...ys) > 0.15, "the horse rises and falls", ys.map((y) => y.toFixed(2)).join(" "));
  // a picture of the ride, from just outside
  const s2 = d.play.carousel[0].seats[h];
  const out = Math.atan2(s2[2] - cz, s2[0] - cx);
  await film([cx + Math.cos(out + 0.5) * 6.5, cy + 2.4, cz + Math.sin(out + 0.5) * 6.5], [s2[0], s2[1] + 0.3, s2[2]]);
  await hideToasts();
  await page.waitForTimeout(150);
  await page.screenshot({ path: shot("ride") });
  await unfilm();
  await showToasts();
  // and as the game's own camera sees it
  await hideToasts();
  await page.waitForTimeout(150);
  await page.screenshot({ path: shot("ride-cam") });
  await showToasts();
  // round twice: +10 coins
  await page.waitForFunction(() => window.__gameDebug().play.carouselStars, null, { timeout: 45000 }).catch(() => {});
  d = await dbg();
  check(d.play.carouselStars && d.coins - coins0 >= 10, "two times round gives +10 coins", `coins ${coins0} → ${d.coins}, laps ${d.play.riding?.laps}`);
  // hop off: the kid lands outside the turning floor and it slows to a stop
  await page.keyboard.down("ArrowDown"); await page.waitForTimeout(250); await page.keyboard.up("ArrowDown");
  await page.waitForTimeout(1500);
  d = await dbg();
  const dist = Math.hypot(d.px - cx, d.pz - cz);
  check(d.mounted === null && dist > C.r, "a push of the stick hops off the edge", `mounted ${d.mounted}, ${dist.toFixed(2)} from the middle`);
  const sp1 = d.play.carousel[0].spin;
  await page.waitForTimeout(3000);
  d = await dbg();
  check(d.play.carousel[0].spin < sp1 * 0.3 && d.play.carousel[0].riders === 0, "with nobody on, it slows to a stop", `spin ${sp1.toFixed(2)} → ${d.play.carousel[0].spin.toFixed(3)}`);

  // the snowy corner (Christmas)
  const S = d.play.snow[0];
  check(!!S, "at Christmas there's a snowy corner");
  if (S) {
    const [sx, sy, sz] = S.spot;
    await warp(sx, sz, sy + 1);
    await page.waitForTimeout(900);
    d = await dbg();
    check(d.use === "Roll a big snowball", "in the snow you can roll a snowball", `offered "${d.use}"`);
    const c1 = d.coins;
    const labels = [];
    for (let k = 0; k < 4; k++) {
      d = await dbg();
      labels.push(d.use);
      await page.keyboard.press("KeyE");
      await page.waitForTimeout(900);
    }
    d = await dbg();
    check(labels.join("|") === "Roll a big snowball|Roll a middle snowball|Roll his head|Give him a hat and scarf", "it's built a bit at a time", labels.join(" | "));
    check(d.play.snow[0].stage === 4 && d.play.snow[0].done && d.coins - c1 >= 10, "the finished snowman gives +10 coins", `stage ${d.play.snow[0].stage}, coins ${c1} → ${d.coins}`);
    check(d.use !== "Give him a hat and scarf", "a finished snowman isn't built again", `offered "${d.use}"`);
    const solid = await page.evaluate(([x, z]) => window.__gameDebug().solidAt(x, z), [S.centre[0], S.centre[2]]);
    check(solid != null, "the snowman is solid");
    const [mx, my, mz] = S.centre;
    await warp(mx - 1.6, mz + 1.6, my + 1);
    await page.waitForTimeout(700);
    await film([mx + 1.2, my + 2.2, mz + 5.2], [mx - 0.2, my + 1.3, mz]);
    await hideToasts();
    await page.waitForTimeout(600);
    await page.screenshot({ path: shot("snowman") });
    await unfilm();
  }

  // outside Christmas there's no snow, but the carousel is still there
  await open(page, "none");
  d = await dbg();
  check(d.play.snow.length === 0 && d.play.carousel.length === 1, "no snow outside Christmas", `snow ${d.play.snow.length}, carousels ${d.play.carousel.length}`);
} finally { await browser.close(); server.close(); }
check(errors.length === 0, "no page errors", errors.join("\n"));
process.exit(fails ? 1 : 0);
