/**
 * shots-uhd.mjs — the picture: how sharp and clean it is, and how fast it draws. Films the same four views
 * (the start, a villager close up, the Sports Field, the city) and measures frames a second.
 * Then the automatic choice: on an ordinary screen that runs easily it steps up to Ultra HD; if that is too
 * much for the device it steps back, and remembers; a screen that is sharp already is left alone.
 * Pictures: 99-uhd-<TAG>-*.png. DIST=dist-x, TAG=before|after, GFX=uhd|best|simple, DPR=1|2.
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DIST = join(ROOT, process.env.DIST ?? "dist");
const TAG = process.env.TAG ?? "now", GFX = process.env.GFX ?? "best", DPR = Number(process.env.DPR ?? 1);
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer(async (req, res) => {
  try {
    let raw = req.url.split("?")[0];
    if (raw === "/") raw = "/index.html";
    const file = resolve(DIST, "." + decodeURIComponent(raw));
    if (file !== DIST && !file.startsWith(DIST + sep)) { res.writeHead(403).end(); return; }
    const data = await readFile(file);
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" }).end(data);
  } catch { if (!res.headersSent) res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
const errors = [];
let fails = 0;
const check = (ok, what, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}${info ? " — " + info : ""}`); if (!ok) fails++; };
const views = [
  ["start", 9, [2.4, 1.9, 17.5], [0, 1.1, 10]],
  ["island", 9, [16, 9, 26], [-2, 0, -6]],
  ["sports", 9, [-58, 8, 2], [-82, 0, -14]],
];
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: DPR });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.addInitScript(() => localStorage.setItem("game.profile", JSON.stringify({ skin: 1, body: 0, clothes: 1, hair: 5, hairColor: 3, outfit: 1, hat: 13, pet: 1, name: [6, 8] })));
  for (const lv of [9, 11]) {
    await page.goto(`http://127.0.0.1:${server.address().port}/?level=${lv}&time=day&season=none&story=0&gfx=${GFX}`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
    await page.click("[data-action=play]");
    await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
    await page.waitForTimeout(3500);
    await page.evaluate(() => { for (const id of ["ui-overlay"]) document.getElementById(id).style.visibility = "hidden"; });
    if (lv === 11) await page.screenshot({ path: join(ROOT, `verification-shots/99-uhd-${TAG}-city.png`) });
    else for (const [name, , f, a] of views) {
      await page.evaluate(([f, a]) => { window.__filmCam = (c) => { c.position.set(...f); c.lookAt(...a); }; }, [f, a]);
      await page.waitForTimeout(500);
      await page.screenshot({ path: join(ROOT, `verification-shots/99-uhd-${TAG}-${name}.png`) });
    }
    await page.evaluate(() => { window.__filmCam = undefined; });
    const r = await page.evaluate(async () => {
      let n = 0; const t0 = performance.now();
      while (performance.now() - t0 < 5000) { await new Promise(requestAnimationFrame); n++; }
      const c = document.getElementById("game-canvas");
      return { fps: +(n / 5).toFixed(1), canvas: `${c.width}x${c.height}`, gfx: window.__gameDebug().gfx };
    });
    console.log(`${TAG} level ${lv}: ${r.fps} fps, drawn at ${r.canvas}, ${JSON.stringify(r.gfx)}`);
  }
  await ctx.close();

  // ── the automatic choice (?gfxstep=1: tests are left at Best otherwise) ──
  /** Play on auto; `slow`: a pretend device that can't keep up once the picture is bigger than its screen. */
  const auto = async (dpr, slow, secs) => {
    const c = await browser.newContext({ viewport: { width: 1100, height: 640 }, deviceScaleFactor: dpr });
    const p = await c.newPage();
    p.on("pageerror", (e) => errors.push(String(e.stack || e)));
    if (slow) await p.addInitScript(() => {
      const busy = () => { const cv = document.getElementById("game-canvas"); if (cv && cv.width > innerWidth * 1.2) { const t = performance.now(); while (performance.now() - t < 28); } requestAnimationFrame(busy); };
      requestAnimationFrame(busy);
    });
    await p.goto(`http://127.0.0.1:${server.address().port}/?level=0&time=day&season=none&story=0&gfxstep=1`, { waitUntil: "load" });
    await p.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
    await p.click("[data-action=play]");
    await p.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
    const seen = [];
    for (let i = 0; i < secs * 4; i++) {
      const t = await p.evaluate(() => window.__gameDebug().gfx.tier);
      if (seen[seen.length - 1] !== t) seen.push(t);
      if (await p.evaluate(() => localStorage.getItem("game.gfxTop"))) break;
      await p.waitForTimeout(250);
    }
    const end = await p.evaluate(() => ({ tier: window.__gameDebug().gfx.tier, top: localStorage.getItem("game.gfxTop") }));
    if (seen[seen.length - 1] !== end.tier) seen.push(end.tier);
    await c.close();
    return { seen: seen.join(" → "), ...end };
  };
  const easy = await auto(1, false, 24);
  check(easy.seen === "best → uhd" && easy.top === '"uhd"', "auto: a device that runs easily steps up to Ultra HD, and remembers", JSON.stringify(easy));
  const hard = await auto(1, true, 24);
  check(hard.seen === "best → uhd → best" && hard.top === '"best"', "auto: if Ultra HD is too much it steps back to Best, and remembers", JSON.stringify(hard));
  const sharp = await auto(2, false, 13);
  check(sharp.seen === "best" && sharp.top === null, "auto: a tablet's or phone's sharp screen is left as it is (kinder to the battery)", JSON.stringify(sharp));
  check(errors.length === 0, "no page errors", errors[0] ?? "");
} finally { await browser.close(); server.close(); }
console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
