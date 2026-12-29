/**
 * shots-welcome.mjs — the first seconds: the welcome screen while the game arrives, what it says when the
 * download is slow, and the kind message on a device that can't draw 3D. Pictures: 99-welcome-*.png.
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
    const data = await readFile(file);
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" }).end(data);
  } catch { if (!res.headersSent) res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const url = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
const errors = [];
let fails = 0;
const check = (ok, what, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}${info ? " — " + info : ""}`); if (!ok) fails++; };
const shot = (name) => join(ROOT, `verification-shots/99-welcome-${name}.png`);
const splash = (page) => page.evaluate(() => { const s = document.getElementById("splash"); if (!s) return null; const vis = (sel) => { const e = s.querySelector(sel); return !!e && getComputedStyle(e).display !== "none"; }; return { cls: s.className, title: s.querySelector("h1")?.textContent, wait: vis(".wait"), slow: vis(".help.slow"), sorry: vis(".help.sorry"), bar: vis(".bar") }; });

try {
  // ── the game's code is held back: the welcome screen is there at once ──
  let ctx = await browser.newContext({ viewport: { width: 1000, height: 640 } });
  let page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  let release;
  const held = new Promise((r) => (release = r));
  await page.route("**/assets/*.js", async (route) => { await held; await route.continue(); });
  await page.goto(url, { waitUntil: "commit" });
  await page.waitForSelector("#splash h1");
  let s = await splash(page);
  check(s?.title === "Shine Like Stars" && s.wait && s.bar && !s.slow && !s.sorry, "the welcome screen shows at once, before the game has arrived", JSON.stringify(s));
  await page.screenshot({ path: shot("loading") });
  // a slow download: after a while it says why
  await page.waitForFunction(() => document.getElementById("splash")?.classList.contains("slow"), null, { timeout: 20000 });
  s = await splash(page);
  check(s.slow && /needs the internet/.test(await page.textContent("#splash .help.slow")), "if it takes a long time, it says why", "after 15 s");
  await page.screenshot({ path: shot("slow") });
  release();
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.waitForFunction(() => !document.getElementById("splash"), null, { timeout: 5000 });
  check((await splash(page)) === null && (await page.isVisible("[data-action=play]")), "when the game's first picture is up, the welcome screen goes and the title screen is there");
  await ctx.close();

  // ── a device that can't draw 3D ──
  ctx = await browser.newContext({ viewport: { width: 1000, height: 640 } });
  page = await ctx.newPage();
  await page.addInitScript(() => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...rest) { return /webgl/i.test(String(kind)) ? null : real.call(this, kind, ...rest); };
  });
  const crashes = [];
  page.on("pageerror", (e) => crashes.push(String(e)));
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => document.getElementById("splash")?.classList.contains("sorry"), null, { timeout: 30000 });
  s = await splash(page);
  const hidden = await page.evaluate(() => getComputedStyle(document.getElementById("ui-overlay")).display === "none");
  check(s.sorry && !s.wait && !s.bar && hidden && crashes.length === 0, "no 3D on this device: a kind message, not a blank page (and no crash)", (await page.textContent("#splash .help.sorry")).slice(0, 70));
  await page.screenshot({ path: shot("no-3d") });
  await page.waitForTimeout(16000);
  check(!(await splash(page)).slow, "(the 'taking a while' note doesn't appear on top of it)");
  await page.click("#splash .help.sorry a[href*=baby]");
  await page.waitForSelector("[data-action=baby-start]");
  check((await splash(page)) === null, "Baby Play still works there, one tap away");
  await ctx.close();

  // ── straight to Baby Play: no welcome screen left over it ──
  ctx = await browser.newContext({ viewport: { width: 1000, height: 640 } });
  page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(url + "#/baby", { waitUntil: "load" });
  await page.waitForSelector("[data-action=baby-start]");
  await page.waitForFunction(() => !document.getElementById("splash"), null, { timeout: 5000 });
  check(await page.isVisible("[data-action=baby-start]"), "opening Baby Play directly: the welcome screen goes at once");
  await ctx.close();
  // ── a home-screen icon ──
  ctx = await browser.newContext({ viewport: { width: 1000, height: 700 } });
  page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  const vis = () => page.evaluate(() => getComputedStyle(document.getElementById("btn-install")).display !== "none");
  const before = await vis();
  // the browser says the game can be installed
  await page.evaluate(() => { const e = new Event("beforeinstallprompt", { cancelable: true }); window.__asked = 0; e.prompt = () => { window.__asked++; return Promise.resolve(); }; e.userChoice = Promise.resolve({ outcome: "accepted" }); window.__prevented = !window.dispatchEvent(e); });
  const after = await vis();
  await page.click("#btn-install");
  await page.waitForTimeout(300);
  const done = await page.evaluate(() => ({ asked: window.__asked, prevented: window.__prevented }));
  check(!before && after && done.asked === 1 && done.prevented && !(await vis()), "when the browser can install the game, a button offers it, asks through the browser, and goes once it's installed", JSON.stringify(done));
  await ctx.close();
  // an iPad: no such question, so the button shows how
  ctx = await browser.newContext({ viewport: { width: 820, height: 1100 }, hasTouch: true, userAgent: "Mozilla/5.0 (iPad; CPU OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1" });
  page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(url, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  const shownIpad = await page.evaluate(() => getComputedStyle(document.getElementById("btn-install")).display !== "none");
  await page.evaluate(() => document.getElementById("btn-install").click());
  const how = await page.evaluate(() => { const h = document.getElementById("install-help"); return getComputedStyle(h).display !== "none" ? h.textContent : ""; });
  check(shownIpad && /Share/.test(how) && /Add to Home Screen/.test(how), "on an iPad the button shows the two taps to do it", how.slice(0, 80));
  await page.evaluate(() => document.getElementById("install-help").scrollIntoView({ block: "center" }));
  await page.screenshot({ path: shot("install-ipad") });
  await ctx.close();
  check(errors.length === 0, "no page errors", errors.slice(0, 2).join(" | "));
} catch (e) {
  console.log("FAIL  the test crashed — " + (e.stack || e));
  fails++;
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
