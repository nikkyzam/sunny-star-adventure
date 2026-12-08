/**
 * shots-art.mjs — the art corner (E opens the painting pad, the game waits, a picture painted with
 * the mouse hangs on the easel: +10 coins the first time, kept on this device) and Pine Island's
 * orchard (shake a tree, apples fall, walk over them to pick them up, 6 in the cart: +10 coins).
 * Pictures: 99-art-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-art-${name}.png`);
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
  const E = d.play.easel[0];
  check(!!E, "there's an art corner");

  // paint a picture
  await warp(E.spot[0], E.spot[2], 1.5);
  await page.waitForTimeout(800);
  d = await dbg();
  check(d.use === "Paint a picture", "at the easel you can paint", `offered "${d.use}"`);
  const c0 = d.coins;
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(500);
  d = await dbg();
  const shown = await page.evaluate(() => document.getElementById("ov-paint")?.style.display);
  check(d.play.painting.open && d.state === "paused" && shown === "flex", "the painting pad opens and the game waits", `state ${d.state}, display ${shown}`);
  const box = await page.locator(".paint-canvas").boundingBox();
  const P = (u, v) => [box.x + u * box.width, box.y + v * box.height];
  const stroke = async (pts) => { await page.mouse.move(...P(...pts[0])); await page.mouse.down(); for (const q of pts.slice(1)) await page.mouse.move(...P(...q), { steps: 6 }); await page.mouse.up(); };
  // green grass, a yellow sun, a red house, a rainbow
  await page.click("[data-paint=s2]");
  await page.click("[data-paint=c4]");
  for (let v = 0.82; v < 0.98; v += 0.05) await stroke([[0.02, v], [0.98, v]]);
  await page.click("[data-paint=c3]");
  const sun = []; for (let a = 0; a <= 6.4; a += 0.4) sun.push([0.8 + Math.cos(a) * 0.07, 0.18 + Math.sin(a) * 0.07]);
  await stroke(sun);
  await page.click("[data-paint=c1]");
  for (let v = 0.55; v < 0.8; v += 0.06) await stroke([[0.25, v], [0.5, v]]);
  await page.click("[data-paint=s1]");
  await page.click("[data-paint=c7]");
  await stroke([[0.22, 0.56], [0.375, 0.4], [0.53, 0.56]]);
  await page.click("[data-paint=rainbow]");
  await page.click("[data-paint=s2]");
  const arc = []; for (let a = Math.PI; a <= 2 * Math.PI + 0.01; a += 0.15) arc.push([0.5 + Math.cos(a) * 0.4, 0.62 + Math.sin(a) * 0.4]);
  await stroke(arc);
  await page.screenshot({ path: shot("pad") });
  const ink = await page.evaluate(() => { const c = document.querySelector(".paint-canvas"); const px = c.getContext("2d").getImageData(0, 0, 256, 256).data; let n = 0; for (let i = 0; i < px.length; i += 4) if (px[i] < 230 || px[i + 1] < 230 || px[i + 2] < 220) n++; return n / (256 * 256); });
  check(ink > 0.1, "dragging paints on the canvas", `${(ink * 100).toFixed(0)}% painted`);
  await page.click("[data-paint=done]");
  await page.waitForTimeout(600);
  d = await dbg();
  check(!d.play.painting.open && d.state === "playing" && d.coins - c0 >= 10, "Done: back to play, +10 coins", `state ${d.state}, coins ${c0} → ${d.coins}`);
  const saved = await page.evaluate(() => (localStorage.getItem("game.painting") || "").length);
  check(saved > 1000, "the picture is kept on this device", `${saved} chars`);
  const [ex, ey, ez] = E.canvas;
  await warp(E.spot[0] + 1.6, E.spot[2] + 0.8, 1.5);
  await film([ex + 1.2, ey + 0.3, ez + 3.2], [ex, ey - 0.15, ez]);
  await hideToasts();
  await page.waitForTimeout(700);
  await page.screenshot({ path: shot("easel") });
  await unfilm();
  await showToasts();

  // the orchard
  const O = d.play.orchard[0];
  check(!!O && O.onTree.every((n) => n === 5), "the orchard's trees have apples", O ? O.onTree.join(",") : "none");
  const c1 = (await dbg()).coins;
  for (const ti of [0, 1]) {
    const [tx, ty, tz] = O.trees[ti];
    // stand by the trunk (on another side if a wandering animal is in the way and E would pat it)
    for (const a of [Math.PI / 2, 0, Math.PI, -Math.PI / 2, Math.PI / 4, -3 * Math.PI / 4]) {
      await warp(tx + Math.cos(a) * 1.2, tz + Math.sin(a) * 1.2, ty + 1.5);
      await page.waitForTimeout(700);
      d = await dbg();
      if (d.use === "Shake the apple tree") break;
    }
    check(d.use === "Shake the apple tree", `by tree ${ti + 1} you can shake it`, `offered "${d.use}"`);
    if (ti === 0) { await film([tx + 2.6, ty + 2.2, tz + 4.6], [tx, ty + 1.2, tz]); await hideToasts(); }
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(ti === 0 ? 260 : 1500);
    if (ti === 0) { await page.screenshot({ path: shot("shake") }); await unfilm(); await showToasts(); await page.waitForTimeout(1300); }
    d = await dbg();
    const o = d.play.orchard[0];
    check(o.onTree[ti] === 2, `three apples fall from tree ${ti + 1}`, `${o.onTree[ti]} left on it, ${o.fallen.length} fallen`);
    for (const a of o.fallen) { await warp(a[0], a[2], ty + 1.5); await page.waitForTimeout(350); }
  }
  d = await dbg();
  check(d.play.orchard[0].carrying === 6, "walking over them picks them up", `carrying ${d.play.orchard[0].carrying}`);
  const [kx, ky, kz] = O.cart;
  await warp(kx, kz + 1.3, ky + 1.5);
  await page.waitForTimeout(700);
  d = await dbg();
  check(d.use === "Put the apples in the cart", "at the cart you can tip them in", `offered "${d.use}"`);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(600);
  d = await dbg();
  check(d.play.orchard[0].inCart === 6 && d.play.orchard[0].done && d.coins - c1 >= 10, "six in the cart: +10 coins", `in cart ${d.play.orchard[0].inCart}, coins ${c1} → ${d.coins}`);
  await warp(kx + 2.5, kz + 2.5, ky + 1.5);
  await film([kx + 2.2, ky + 2.4, kz + 3.6], [kx - 0.3, ky + 0.6, kz]);
  await hideToasts();
  await page.waitForTimeout(700);
  await page.screenshot({ path: shot("cart") });
} finally { await browser.close(); server.close(); }
check(errors.length === 0, "no page errors", errors.join("\n"));
process.exit(fails ? 1 : 0);
