/**
 * shots-fetch.mjs — fetch at the kennel by the start beach (throw a stick, Biscuit or your pet
 * runs after it and brings it back: 3 fetches +10 coins) and the hopscotch (hop 1 to 10 in order:
 * +10 coins). Pictures: 99-fetch-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-fetch-${name}.png`);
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
  const K = d.play.kennel[0], H = d.play.hopscotch[0];
  check(!!K && !!H, "there's a kennel and a hopscotch");
  const [bx, by, bz] = K.basket;
  check(Math.hypot(K.biscuit[0] - K.door[0], K.biscuit[2] - K.door[2]) < 1.2, "Biscuit sits by the kennel door");

  // fetch three times
  const c0 = d.coins;
  for (let n = 1; n <= 3; n++) {
    if (n < 3) {
      await warp(bx + (n - 2) * 0.6, bz + 1.2, by + 1.5);
      await page.waitForTimeout(700);
      d = await dbg();
      check(/^Throw (a|the) stick for (Biscuit|your pet)$/.test(d.use ?? ""), `throw ${n}: by the basket you can throw a stick`, `offered "${d.use}"`);
    } else {
      // the dog left the last stick at the kid's feet: pick it up and throw it again
      const L = d.play.kennel[0].lying;
      check(!!L, "the dog drops the stick at your feet", `stick ${d.play.kennel[0].stick}`);
      if (L) {
        await film([L[0] + 1.6, L[1] + 1.4, L[2] + 1.8], [L[0], L[1] + 0.2, L[2]]);
        await hideToasts();
        await page.waitForTimeout(300);
        await page.screenshot({ path: shot("dropped") });
        await unfilm();
        await showToasts();
        await warp(L[0] + 0.5, L[2] + 0.5, L[1] + 1.5);
      }
      await page.waitForTimeout(700);
      d = await dbg();
      check(/^Throw the stick for (Biscuit|your pet)$/.test(d.use ?? ""), "by the dropped stick you can throw it again", `offered "${d.use}"`);
    }
    await page.keyboard.press("KeyE");
    if (n === 1) {
      await page.waitForTimeout(350);
      d = await dbg();
      const L = d.play.kennel[0].landing;
      check(d.play.kennel[0].stick === "fly", "the stick flies", `${d.play.kennel[0].stick}, landing ${L.map((v) => v.toFixed(1))}`);
      check(Math.hypot(L[0] - bx, L[2] - bz) > 2.5, "it lands a good way off", `${Math.hypot(L[0] - bx, L[2] - bz).toFixed(1)} m`);
      // watch for Biscuit carrying it
      let carried = false;
      for (let i = 0; i < 40 && !carried; i++) { await page.waitForTimeout(150); carried = (await dbg()).play.kennel[0].stick === "back"; }
      check(carried, "the dog picks the stick up");
      d = await dbg();
      const [qx, qy, qz] = d.play.kennel[0].pet ?? d.play.kennel[0].biscuit;
      const ux = d.px - qx, uz = d.pz - qz, ul = Math.hypot(ux, uz) || 1;
      await film([qx - (uz / ul) * 3.4 - (ux / ul) * 1.2, qy + 1.6, qz + (ux / ul) * 3.4 - (uz / ul) * 1.2], [qx + (ux / ul) * 0.6, qy + 0.35, qz + (uz / ul) * 0.6]);
      await hideToasts();
      await page.waitForTimeout(120);
      await page.screenshot({ path: shot("carry") });
      await unfilm();
      await showToasts();
    }
    let back = false;
    for (let i = 0; i < 80 && !back; i++) { await page.waitForTimeout(150); d = await dbg(); back = d.play.kennel[0].fetches >= n && d.play.kennel[0].stick === "lying"; }
    check(back, `fetch ${n}: the dog brings it back`, `stick ${d.play.kennel[0].stick}, fetches ${d.play.kennel[0].fetches}`);
  }
  d = await dbg();
  check(d.play.kennel[0].done && d.coins - c0 >= 10, "three fetches: +10 coins", `coins ${c0} → ${d.coins}`);
  // Biscuit goes home
  await warp(bx + 6, bz + 3, by + 1.5);
  let home = false;
  for (let i = 0; i < 40 && !home; i++) { await page.waitForTimeout(150); d = await dbg(); const b = d.play.kennel[0].biscuit; home = Math.hypot(b[0] - K.door[0], b[2] - K.door[2]) < 0.6; }
  check(home, "Biscuit trots back to the kennel");
  await film([K.door[0] - 3.2, K.door[1] + 1.8, K.door[2] + 2.8], [K.door[0] + 0.6, K.door[1] + 0.6, K.door[2] + 0.4]);
  await hideToasts();
  await page.waitForTimeout(800);
  await page.screenshot({ path: shot("kennel") });
  await unfilm();
  await showToasts();

  // footprints: walk along the sand and leave prints behind
  await warp(1.5, 10, 1.5);
  await page.waitForTimeout(600);
  const w0 = await dbg();
  await page.keyboard.down("KeyS");
  await page.waitForTimeout(1000);
  await page.keyboard.up("KeyS");
  await page.waitForTimeout(300);
  d = await dbg();
  const walked = Math.hypot(d.px - w0.px, d.pz - w0.pz);
  check(walked > 2.5 && d.prints - w0.prints >= 4, "walking on the sand leaves footprints", `walked ${walked.toFixed(1)} m, ${w0.prints} → ${d.prints} prints`);
  await film([(d.px + w0.px) / 2 + 2.5, d.py + 3.4, (d.pz + w0.pz) / 2 + 2.5], [(d.px + w0.px) / 2, d.py, (d.pz + w0.pz) / 2]);
  await hideToasts();
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot("prints") });
  await unfilm();
  await showToasts();

  // hopscotch: skipping ahead doesn't count
  const S = H.spots;
  const c1 = (await dbg()).coins;
  await warp(H.start[0], H.start[2] + 1.5, H.start[1] + 1.5);
  await page.waitForTimeout(500);
  await warp(S[2][0], S[2][2], S[2][1] + 0.3);
  await page.waitForTimeout(400);
  d = await dbg();
  check(d.play.hopscotch[0].next === 0, "hopping straight to 3 doesn't count", `next ${d.play.hopscotch[0].next}`);
  for (let i = 0; i < S.length; i++) {
    await warp(S[i][0], S[i][2], S[i][1] + 0.3);
    await page.waitForTimeout(350);
    d = await dbg();
    if (i < S.length - 1) check(d.play.hopscotch[0].next === i + 1, `hop ${i + 1} counts`, `next ${d.play.hopscotch[0].next}`);
    if (i === 4) {
      const [hx, hy, hz] = H.centre;
      await film([hx + 3.2, hy + 4.2, hz + 5.2], [hx, hy, hz - 0.4]);
      await hideToasts();
      await page.waitForTimeout(150);
      await page.screenshot({ path: shot("hop") });
      await unfilm();
      await showToasts();
    }
  }
  d = await dbg();
  check(d.play.hopscotch[0].done && d.play.hopscotch[0].times === 1 && d.coins - c1 >= 10, "all the way to 10: +10 coins", `done ${d.play.hopscotch[0].done}, coins ${c1} → ${d.coins}`);
  // walking off and back starts again
  await warp(S[0][0] + 4, S[0][2] + 2, S[0][1] + 1.5);
  await page.waitForTimeout(1900);
  await warp(S[0][0], S[0][2], S[0][1] + 0.3);
  await page.waitForTimeout(400);
  d = await dbg();
  check(d.play.hopscotch[0].next === 1, "coming back starts from 1 again", `next ${d.play.hopscotch[0].next}`);
} finally { await browser.close(); server.close(); }
check(errors.length === 0, "no page errors", errors.join("\n"));
process.exit(fails ? 1 : 0);
