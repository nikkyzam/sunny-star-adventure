/**
 * shots-faces.mjs — kids and grown-ups look alive:
 *  - kids have a child's face (bigger eyes, smaller nose and chin, light brows, no grown-up eye
 *    make-up), warm skin even in the shade, and relaxed hands with curled fingers,
 *  - kids and grown-up villagers blink every few seconds (and their eyes are open most of the time),
 *  - tops have a straight hem and straight cuffs (not the body's zig-zag triangles).
 * Pictures: 99-faces-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-faces-${name}.png`);

const film = async (page, which, dist, dy, ay, side = 0) => page.evaluate(([which, dist, dy, ay, side]) => {
  const f = window.__gameDebug().facing;
  window.__filmCam = (c, scene, kid) => {
    let head = null, best = 1e9;
    const v = new c.position.constructor();
    scene.traverse((o) => {
      if (o.name !== "Head") return;
      o.getWorldPosition(v);
      const d = Math.hypot(v.x - kid.x, v.z - kid.z);
      // (a grown-up's head is well above the kid's feet: not a pet's)
      if (which === "kid" ? d < best : d > 1.2 && d < best && v.y - kid.y > 1.45) { best = d; head = v.clone(); }
    });
    if (!head) return;
    const ang = which === "kid" ? f + side : Math.atan2(kid.x - head.x, kid.z - head.z);
    c.fov = 35;
    c.position.set(head.x + Math.sin(ang) * dist, head.y + dy, head.z + Math.cos(ang) * dist);
    c.lookAt(head.x, head.y + ay, head.z);
  };
  document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "hidden"));
}, [which, dist, dy, ay, side]);

async function game(ctx, profile) {
  await ctx.addInitScript((p) => { localStorage.setItem("game.profile", JSON.stringify(p)); }, profile);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=none`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(2000);
  return page;
}

try {
  // ---- a girl: face, blinking, hands, hem
  const ctx = await browser.newContext({ viewport: { width: 900, height: 600 } });
  const page = await game(ctx, { skin: 1, body: 0, clothes: 0, hair: 1 });

  // blinking: watch the eyes for 9 s
  // (counted, not just watched: on a busy computer a quick blink can fall between two looks)
  const watch = await page.evaluate(async () => {
    const seen = [];
    const b0 = window.__gameDebug().eyes.myBlinks;
    const t0 = performance.now();
    while (performance.now() - t0 < 9000) {
      seen.push(window.__gameDebug().eyes.me);
      await new Promise((r) => setTimeout(r, 25));
    }
    return { blinks: window.__gameDebug().eyes.myBlinks - b0, max: Math.max(...seen), shutShare: seen.filter((x) => x > 0.5).length / seen.length, n: seen.length };
  });
  check(watch.blinks >= 1 && watch.shutShare < 0.15, "the kid blinks (and the eyes are open most of the time)", JSON.stringify(watch));

  await film(page, "kid", 0.75, 0.03, 0.02);
  await page.waitForTimeout(400);
  await page.screenshot({ path: shot("girl-face") });
  await film(page, "kid", 0.8, 0.03, 0.02, 0.7);
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot("girl-side") });
  await film(page, "kid", 1.4, -0.4, -0.62, 0.4);
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot("hands-hem") });
  await film(page, "kid", 2.3, -0.35, -0.55);
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot("girl-body") });
  // a blink caught on camera
  await film(page, "kid", 0.75, 0.03, 0.02);
  const caught = await page.evaluate(async () => {
    const t0 = performance.now();
    while (performance.now() - t0 < 8000) {
      if (window.__gameDebug().eyes.me > 0.9) return true;
      await new Promise((r) => requestAnimationFrame(r));
    }
    return false;
  });
  if (caught) await page.screenshot({ path: shot("girl-blink") });
  check(caught, "a blink, caught on camera");

  // grown-up villagers blink too (those whose eyes are their own part: every man, and women in
  // dresses; the other women's eyes are painted on)
  const blinkers = await page.evaluate(async () => {
    const start = new Map(window.__gameDebug().eyes.villagers.map((v) => [v.name, v.blinks]));
    await new Promise((r) => setTimeout(r, 9000));
    return window.__gameDebug().eyes.villagers.filter((v) => v.blinks > (start.get(v.name) ?? 0)).map((v) => v.name);
  });
  check(blinkers.length >= 2, "villagers blink too", blinkers.join(", "));
  const vs = await page.evaluate(() => window.__gameDebug().eyes.villagers);
  const v = vs.find((x) => blinkers.includes(x.name) && !/Zib|Blorp|David/.test(x.name)) ?? vs[0];
  if (v) await page.evaluate(([x, z]) => window.__gameDebug().warp(x + 1.6, z + 0.6), [v.x, v.z]);
  await page.waitForTimeout(1200);
  await film(page, "adult", 0.95, 0.03, 0.02);
  await page.waitForTimeout(300);
  await page.screenshot({ path: shot("villager") });
  await ctx.close();

  // ---- a boy in a T-shirt and shorts (straight sleeves and shorts), darker skin
  const ctx2 = await browser.newContext({ viewport: { width: 900, height: 600 } });
  const boy = await game(ctx2, { skin: 3, body: 1, clothes: 2, hair: 0 });
  await film(boy, "kid", 0.75, 0.03, 0.02);
  await boy.waitForTimeout(400);
  await boy.screenshot({ path: shot("boy-face") });
  await film(boy, "kid", 2.3, -0.35, -0.55);
  await boy.waitForTimeout(300);
  await boy.screenshot({ path: shot("boy-body") });
  await ctx2.close();

  check(errors.length === 0, "no page errors", errors.join("\n").slice(0, 400));
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `SHOTS-FACES: ${fails} FAILED` : "SHOTS-FACES OK");
process.exit(fails ? 1 : 0);
