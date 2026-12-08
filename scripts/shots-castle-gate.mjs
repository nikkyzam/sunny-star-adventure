/**
 * shots-castle-gate.mjs — kids can walk into Sunny Castle through its open gate (the parapet on
 * the wall above the gate once stood as an invisible wall right across it), and the parapet still
 * stops a kid walking off the walkway over the gate. Pictures: 99-gate-*.png. DIST=dist-x for another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-gate-${name}.png`);
try {
  for (const season of ["none", "christmas"]) {
    const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
    page.on("pageerror", (e) => errors.push(String(e.stack || e)));
    await page.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=${season}`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
    await page.click("[data-action=play]");
    await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
    await page.waitForTimeout(2000);
    const pos = () => page.evaluate(() => { const g = window.__gameDebug(); return [g.px, g.py, g.pz]; });
    const warp = (x, z, y) => page.evaluate(([a, b, c]) => window.__gameDebug().warp(a, b, c), [x, z, y]);
    /** Find the arrow key that walks the kid along `dx` (camera-relative controls), from (x, z). */
    const keyFor = async (x, z, y, dx) => {
      for (const k of ["ArrowLeft", "ArrowUp", "ArrowRight", "ArrowDown"]) {
        await warp(x, z, y);
        await page.waitForTimeout(600);
        const a = await pos();
        await page.keyboard.down(k); await page.waitForTimeout(300); await page.keyboard.up(k);
        const b = await pos();
        if ((b[0] - a[0]) * dx > 0.3) return k;
      }
      return null;
    };
    // Sunny Castle's middle is (-27, 22) and its gate faces +x: walk in from the meadow outside
    const k = await keyFor(-13, 22, 1.5, -1);
    check(!!k, `[${season}] a kid can walk toward the gate`);
    await warp(-13, 22, 1.5);
    await page.waitForTimeout(600);
    await page.keyboard.down(k); await page.waitForTimeout(3500); await page.keyboard.up(k);
    let p = await pos();
    check(p[0] < -21, `[${season}] walking through the gate goes into the courtyard`, `got to x ${p[0].toFixed(2)} (the gate is at -18.3)`);
    if (season === "none") {
      await page.evaluate(() => document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "hidden")));
      await page.waitForTimeout(300);
      await page.screenshot({ path: shot("inside") });
    }
    // up on the walkway over the gate, walking outward: the parapet stops the kid
    const out = await keyFor(-19, 22, 6, 1);
    if (out) {
      await warp(-19, 22, 6);
      await page.waitForTimeout(700);
      const top = await pos();
      await page.keyboard.down(out); await page.waitForTimeout(1500); await page.keyboard.up(out);
      p = await pos();
      check(top[1] > 4.3 && p[1] > 4.3 && p[0] < -18, `[${season}] the parapet over the gate still stops a kid walking off the top`, `stood at y ${top[1].toFixed(2)}, now x ${p[0].toFixed(2)} y ${p[1].toFixed(2)}`);
    } else {
      // no key moved the kid outward at all: check they really were up on the walkway, and stayed there
      await warp(-19, 22, 6);
      await page.waitForTimeout(700);
      p = await pos();
      check(p[1] > 4.3 && p[0] < -18, `[${season}] the parapet over the gate still stops a kid walking off the top`, `on the walkway at x ${p[0].toFixed(2)} y ${p[1].toFixed(2)}; no key moved them outward`);
    }
    await page.close();
  }
} finally { await browser.close(); server.close(); }
check(errors.length === 0, "no page errors", errors.join("\n"));
process.exit(fails ? 1 : 0);
