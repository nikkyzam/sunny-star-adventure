/**
 * shots-bodies.mjs — the children's bodies and clothes, front and back, standing and running: a child's flat
 * chest for girls and boys alike, neat hems, no gap at the waist. One sheet: 99-bodies-sheet.png. DIST=dist-x.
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
    const data = await readFile(file);
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" }).end(data);
  } catch { if (!res.headersSent) res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
const errors = [];
const kids = [];
for (const body of [0, 1]) for (const clothes of [0, 1, 2, 3]) if (!(body === 1 && clothes === 1)) kids.push({ body, clothes });
const cells = new Map();
async function worker() {
  const page = await (await browser.newContext({ viewport: { width: 360, height: 460 } })).newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  while (kids.length) {
    const k = kids.shift(), id = `${k.body ? "boy" : "girl"} ${["jacket", "dress", "T-shirt", "dungarees"][k.clothes]}`;
    await page.goto(`http://127.0.0.1:${server.address().port}/`, { waitUntil: "commit" });
    await page.evaluate((k) => localStorage.setItem("game.profile", JSON.stringify({ ...k, skin: 1, hair: k.body ? 0 : 6, hairColor: 0, outfit: k.clothes === 2 ? 3 : 1, hat: 13, pet: 0, name: [1, 1] })), k);
    await page.goto(`http://127.0.0.1:${server.address().port}/?level=0&time=day&season=none&story=0&gfx=uhd`, { waitUntil: "load" });
    await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 60000 });
    await page.evaluate(() => document.querySelector("[data-action=play]").click());
    await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
    await page.waitForTimeout(2600); // (a kid blinks in and out for the first moments of play)
    await page.evaluate(() => { document.getElementById("ui-overlay").style.visibility = "hidden"; });
    const row = [];
    const snap = async (side) => {
      await page.evaluate((side) => { window.__filmCam = (c, _s, kid) => { const a = window.__gameDebug().facing + side; c.fov = 34; c.updateProjectionMatrix(); c.position.set(kid.x + Math.sin(a) * 2.9, kid.y + 1.05, kid.z + Math.cos(a) * 2.9); c.lookAt(kid.x, kid.y + 0.78, kid.z); }; }, side);
      await page.waitForTimeout(220);
      row.push((await page.screenshot({ type: "jpeg", quality: 90 })).toString("base64"));
    };
    await snap(0.35); await snap(2.7);
    await page.keyboard.down("KeyS"); await page.waitForTimeout(300); await snap(0.6); await page.keyboard.up("KeyS");
    cells.set(id, row);
  }
}
await Promise.all([worker(), worker()]);
const sheet = await browser.newPage({ viewport: { width: 1440, height: 1380 } });
await sheet.setContent(`<body style="margin:0;display:grid;align-content:start;grid-template-columns:repeat(7,205px)">${[...cells].sort().flatMap(([id, r]) => r.map((b, i) => `<div style="position:relative"><img src="data:image/jpeg;base64,${b}" style="width:205px;height:262px;display:block"><b style="position:absolute;left:3px;top:2px;color:#fff;background:#000a;font:11px sans-serif;padding:1px 4px">${id} ${["front", "back", "run"][i]}</b></div>`)).join("")}</body>`);
await sheet.screenshot({ path: join(ROOT, "verification-shots/99-bodies-sheet.png"), clip: { x: 0, y: 0, width: 1435, height: 786 } });
await browser.close(); server.close();
console.log(errors.length ? "FAIL  page errors " + errors[0] : `PASS  ${cells.size} children filmed, no page errors`);
process.exit(errors.length ? 1 : 0);
