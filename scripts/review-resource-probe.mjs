/** Review probe: measure live WebGL objects over repeated play -> pause -> title cycles. */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";

const DIST = resolve("dist");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const server = createServer(async (req, res) => {
  try {
    let raw = req.url.split("?")[0];
    if (raw === "/") raw = "/index.html";
    const file = resolve(DIST, "." + decodeURIComponent(raw));
    if (file !== DIST && !file.startsWith(DIST + sep)) { res.writeHead(403).end(); return; }
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" });
    res.end(await readFile(file));
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-gpu-sandbox", "--use-gl=swiftshader"] });
const page = await browser.newPage({ viewport: { width: 800, height: 450 } });
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.addInitScript(() => {
  const live = { buffers: 0, textures: 0, programs: 0, vertexArrays: 0 };
  const wrap = (proto, create, destroy, key) => {
    if (!proto) return;
    const c = proto[create], d = proto[destroy];
    if (typeof c === "function") proto[create] = function (...args) { const value = c.apply(this, args); if (value) live[key]++; return value; };
    if (typeof d === "function") proto[destroy] = function (value, ...args) { if (value) live[key]--; return d.call(this, value, ...args); };
  };
  for (const name of ["WebGLRenderingContext", "WebGL2RenderingContext"]) {
    const p = window[name]?.prototype;
    wrap(p, "createBuffer", "deleteBuffer", "buffers");
    wrap(p, "createTexture", "deleteTexture", "textures");
    wrap(p, "createProgram", "deleteProgram", "programs");
  }
  wrap(window.WebGL2RenderingContext?.prototype, "createVertexArray", "deleteVertexArray", "vertexArrays");
  window.__reviewResources = () => ({ ...live });
});
try {
  await page.goto(`http://127.0.0.1:${server.address().port}/?level=0&season=none`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 30000 });
  await page.waitForTimeout(1000);
  console.log("baseline", JSON.stringify(await page.evaluate(() => window.__reviewResources())));
  for (let i = 1; i <= 5; i++) {
    await page.click("[data-action=play]");
    await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 10000 });
    await page.waitForTimeout(350);
    await page.keyboard.press("Escape");
    await page.click("[data-action=title]");
    await page.waitForFunction(() => window.__gameDebug().state === "title", null, { timeout: 10000 });
    await page.waitForTimeout(1000);
    console.log(`cycle ${i}`, JSON.stringify(await page.evaluate(() => window.__reviewResources())));
  }
  console.log("page errors", JSON.stringify(errors));
} finally {
  await browser.close();
  server.close();
}
