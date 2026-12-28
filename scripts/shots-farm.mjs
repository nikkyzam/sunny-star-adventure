/**
 * shots-farm.mjs — the farmyard: hens (scatter grain and they come to peck it, find 3 eggs, a chick
 * hatches and follows its mother) and Poppy the goat (hay, brush, play: she leaps onto the spool).
 * Pictures: 99-farm-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-farm-${name}.png`);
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
  const H = d.play.hens[0], G = d.play.goat[0];
  check(!!H && !!G, "there's a hen house and a goat pen");
  check(H.hens.length === 5, "five hens in the yard", `${H.hens.length}`);
  const [cx, cy, cz] = H.centre;
  await warp(cx + 1, cz + 3.2, cy + 1);
  await page.waitForTimeout(1500);
  await picture("coop", [cx + 2.6, cy + 1.8, cz + 4.2], [cx, cy + 0.4, cz + 0.4], 300);
  d = await dbg();
  const hen = d.play.hens[0].hens[1];
  await picture("hen", [hen.at[0] + 0.55, hen.at[1] + 0.35, hen.at[2] + 0.55], [hen.at[0], hen.at[1] + 0.18, hen.at[2]], 60);

  // ---- grain
  const [bx, by, bz] = H.bucket;
  await warp(bx + 0.5, bz + 0.5, by + 1);
  await page.waitForTimeout(500);
  d = await dbg();
  check(d.use === "Scatter some grain", "by the bucket: Scatter some grain", `offered "${d.use}"`);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(300);
  d = await dbg();
  const g0 = d.play.hens[0].grain;
  check(g0 > 20 && d.play.hens[0].hens.some((h) => h.mode === "grain"), "grain on the ground and the hens come running", `${g0} grains`);
  const sx = d.px + Math.sin(d.facing) * 1.1, sz = d.pz + Math.cos(d.facing) * 1.1;
  await warp(bx - 3, bz + 3, by + 1);
  await page.waitForTimeout(2200);
  await picture("grain", [sx + 1.4, by + 0.9, sz + 1.6], [sx, by - 0.1, sz], 60);
  for (let i = 0; i < 30 && d.play.hens[0].grain > 0; i++) { await page.waitForTimeout(500); d = await dbg(); }
  check(d.play.hens[0].grain < g0, "the hens peck up the grain", `${g0} → ${d.play.hens[0].grain}`);

  // ---- eggs
  const c0 = d.coins;
  const eggs = d.play.hens[0].eggs;
  check(eggs.length === 3, "three eggs hidden round the yard", JSON.stringify(eggs));
  let firstEgg = true;
  for (const e of eggs) {
    // stand beside it (on the open side), facing it
    await warp(e[0] + 0.55, e[2] + 0.55, e[1] + 1);
    await page.waitForTimeout(500);
    if (firstEgg) { await picture("egg", [e[0] + 0.5, e[1] + 0.45, e[2] + 0.7], [e[0], e[1], e[2]], 60); firstEgg = false; }
    d = await dbg();
    if (d.use !== "Pick up the egg") { await warp(e[0] - 0.5, e[2] + 0.6, e[1] + 1); await page.waitForTimeout(500); d = await dbg(); }
    if (d.use !== "Pick up the egg") { await warp(e[0], e[2] + 0.75, e[1] + 1); await page.waitForTimeout(500); d = await dbg(); }
    check(d.use === "Pick up the egg", "next to an egg: Pick up the egg", `offered "${d.use}" at ${d.px.toFixed(2)},${d.py.toFixed(2)},${d.pz.toFixed(2)} egg ${e.map((v) => v.toFixed(2))}`);
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(600);
  }
  d = await dbg();
  check(d.play.hens[0].found === 3 && d.play.hens[0].done && d.coins - c0 >= 10, "all three eggs in the basket: +10 coins", `found ${d.play.hens[0].found}, coins ${c0} → ${d.coins}`);
  const [kx, , kz] = H.centre;
  await picture("basket", [kx - 1.2, cy + 0.8, kz + 1.2], [kx - 1.55, cy + 0.35, kz + 0.55], 100);
  check(d.play.hens[0].hatchReady, "an egg in the nest box is ready to hatch");
  const [nx, ny, nz] = H.nest;
  await warp(nx + 0.8, nz + 0.4, ny + 0.6);
  await page.waitForTimeout(500);
  d = await dbg();
  check(d.use === "Look in the nest box", "by the nest box: Look in the nest box", `offered "${d.use}"`);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(3000);
  d = await dbg();
  check(d.play.hens[0].chicks === 1 && d.play.hens[0].hens.some((h) => h.chick), "a chick hatches", `chicks ${d.play.hens[0].chicks}`);
  const chick = d.play.hens[0].hens.find((h) => h.chick);
  await warp(cx - 3, cz + 4, cy + 1);
  await page.waitForTimeout(300);
  if (chick) await picture("chick", [chick.at[0] + 0.3, chick.at[1] + 0.2, chick.at[2] + 0.35], [chick.at[0], chick.at[1] + 0.05, chick.at[2]], 60);

  // ---- the goat
  const [gx, gy, gz] = G.centre;
  await warp(gx, gz + 1.9, gy + 1);
  await page.waitForTimeout(800);
  await picture("pen", [gx + 2.2, gy + 1.7, gz + 3.4], [gx, gy + 0.3, gz], 200);
  const c1 = (await dbg()).coins;
  for (const want of ["Give the goat some hay", "Brush the goat", "Play with the goat"]) {
    // walk up to where Poppy is (she wanders)
    for (let i = 0; i < 40; i++) {
      d = await dbg();
      if (!d.play.goat[0].busy) break;
      await page.waitForTimeout(400);
    }
    const [ax, ay, az] = d.play.goat[0].at;
    await warp(ax + 0.7, az + 0.5, ay + 1);
    await page.waitForTimeout(350);
    d = await dbg();
    check(d.use === want, `next to Poppy: "${want}"`, `offered "${d.use}"`);
    await page.keyboard.press("KeyE");
    // (the press is handled on the next frame: let it land before stepping back out of the pictures)
    await page.waitForTimeout(200);
    await warp(gx - 2.6, gz + 2.6, gy + 1);
    await page.waitForTimeout(want === "Play with the goat" ? 200 : 900);
    if (want === "Brush the goat") { d = await dbg(); const [qx, qy, qz] = d.play.goat[0].at; await picture("brush", [qx + 0.7, qy + 1.3, qz + 0.7], [qx, qy + 0.45, qz], 100); }
    if (want === "Give the goat some hay") { await page.waitForTimeout(1800); d = await dbg(); const [qx, qy, qz] = d.play.goat[0].at; await picture("hay", [qx + 1.0, qy + 0.8, qz + 1.2], [qx, qy + 0.4, qz - 0.3], 100); }
  }
  let sawTop = false;
  for (let i = 0; i < 40; i++) {
    d = await dbg();
    if (d.play.goat[0].onTop && !sawTop) { sawTop = true; await page.waitForTimeout(600); const [qx, qy, qz] = d.play.goat[0].at; await picture("spool", [qx + 1.3, qy + 0.9, qz + 1.6], [qx, qy + 0.5, qz], 60); }
    if (d.play.goat[0].done) break;
    await page.waitForTimeout(300);
  }
  check(sawTop, "Poppy leaps up onto the spool");
  d = await dbg();
  check(d.play.goat[0].done && d.coins - c1 >= 10, "hay, brush and play: +10 coins", `coins ${c1} → ${d.coins}`);
} finally { await browser.close(); server.close(); }
check(errors.length === 0, "no page errors", errors.join("\n"));
process.exit(fails ? 1 : 0);
