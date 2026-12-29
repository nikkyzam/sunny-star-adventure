/** Current-build visual review captures. Does not alter product source or saved user data. */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DIST = join(ROOT, process.env.DIST ?? "dist");
const OUT = join(ROOT, "verification-shots/review-ui");
await mkdir(OUT, { recursive: true });
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webmanifest": "application/manifest+json" };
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
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
const results = [];
const errors = [];
const watch = (page, name) => {
  page.on("pageerror", (e) => errors.push(`${name}: ${e.stack || e}`));
  page.on("console", (m) => { if (m.type() === "error") errors.push(`${name} console: ${m.text()}`); });
};
const shot = async (page, name, fullPage = false) => {
  await page.waitForTimeout(450);
  await page.screenshot({ path: join(OUT, `${name}.png`), fullPage });
  const audit = await page.evaluate(() => {
    const visible = (el) => {
      const s = getComputedStyle(el), r = el.getBoundingClientRect();
      return s.display !== "none" && s.visibility !== "hidden" && Number(s.opacity) > 0 && r.width > 0 && r.height > 0;
    };
    const panel = [...document.querySelectorAll(".panel,.baby-card")].filter(visible).map((el) => {
      const r = el.getBoundingClientRect();
      return { id: el.id || el.className, x: +r.x.toFixed(1), y: +r.y.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1), clientHeight: el.clientHeight, scrollHeight: el.scrollHeight, scrollable: el.scrollHeight > el.clientHeight + 2 };
    });
    const controls = [...document.querySelectorAll("button,a,input,textarea,summary")].filter(visible).map((el) => {
      const r = el.getBoundingClientRect();
      return { label: (el.getAttribute("aria-label") || el.textContent || el.getAttribute("placeholder") || el.id).trim().replace(/\s+/g, " ").slice(0, 80), x: +r.x.toFixed(1), y: +r.y.toFixed(1), width: +r.width.toFixed(1), height: +r.height.toFixed(1), offscreen: r.right < 0 || r.bottom < 0 || r.left > innerWidth || r.top > innerHeight, partiallyOutside: r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1 };
    });
    return { viewport: [innerWidth, innerHeight], horizontalOverflow: document.documentElement.scrollWidth > innerWidth + 1, panels: panel, controls: controls.filter((c) => c.offscreen || c.partiallyOutside), tinyControls: controls.filter((c) => !c.offscreen && (c.width < 44 || c.height < 44)).slice(0, 80) };
  });
  results.push({ name, ...audit });
  console.log(`SHOT ${name} ${audit.viewport.join("x")} panels=${audit.panels.length} outside=${audit.controls.length}`);
};
const ready = async (page, url = "/?time=day&season=none&story=0") => {
  await page.goto(base + url, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.waitForSelector("#ov-title", { state: "visible" });
};
const back = async (page) => {
  const overlay = page.locator(".overlay:visible [data-action=back]:visible").last();
  await overlay.click();
  await page.waitForSelector("#ov-title", { state: "visible" });
};
const unlockGate = async (page) => {
  await page.click("[data-action=teach]");
  await page.waitForSelector("#ov-gate", { state: "visible" });
  const q = await page.textContent("#gate-question");
  const m = q.match(/(\d+)\s*([+×x*\-])\s*(\d+)/i);
  if (!m) throw new Error(`Unknown grown-up question: ${q}`);
  const a = m[2] === "+" ? +m[1] + +m[3] : m[2] === "-" ? +m[1] - +m[3] : +m[1] * +m[3];
  await page.fill("#gate-answer", String(a));
  await page.click("[data-action=gate-ok]");
  await page.waitForSelector("#ov-teach", { state: "visible" });
};

try {
  // Title and primary overlays, large desktop.
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage(); watch(page, "desktop");
  await ready(page);
  await shot(page, "01-title-desktop-1440");
  await page.click(".how-to summary");
  await shot(page, "02-title-instructions-desktop");
  await page.click(".how-to summary");
  await page.click("[data-action=dress]");
  await page.waitForSelector("#ov-dress", { state: "visible" });
  await shot(page, "03-dress-desktop");
  await back(page);
  await page.click("[data-action=online]");
  await page.waitForSelector("#ov-online", { state: "visible" });
  await shot(page, "04-online-desktop");
  await back(page);
  await page.click("[data-action=teach]");
  await page.waitForSelector("#ov-gate", { state: "visible" });
  await shot(page, "05-grownup-gate-desktop");
  const q = await page.textContent("#gate-question");
  const m = q.match(/(\d+)\s*([+×x*\-])\s*(\d+)/i);
  const a = m[2] === "+" ? +m[1] + +m[3] : m[2] === "-" ? +m[1] - +m[3] : +m[1] * +m[3];
  await page.fill("#gate-answer", String(a));
  await page.click("[data-action=gate-ok]");
  await page.waitForSelector("#ov-teach", { state: "visible" });
  await shot(page, "06-teacher-top-desktop");
  await page.locator("#ov-teach .teach-own summary").click();
  await shot(page, "07-teacher-expanded-desktop");
  await back(page);
  await page.click("#title-shine");
  await page.waitForSelector("#shine-book", { state: "visible" });
  await shot(page, "08-shine-desktop");
  await page.click("#shine-close");
  await page.waitForSelector("#ov-title", { state: "visible" });

  // 1280x720 laptop and all world openings.
  await page.setViewportSize({ width: 1280, height: 720 });
  await ready(page);
  await shot(page, "09-title-laptop-1280");
  const count = await page.evaluate(() => { let i = 0; while (window.__gameDebug().levelDef(i)) i++; return i; });
  console.log(`WORLD COUNT ${count}`);
  for (let i = 0; i < count; i++) {
    const name = await page.evaluate((n) => window.__gameDebug().levelDef(n).name, i);
    await ready(page, `/?level=${i}&time=day&season=none&story=0&review=${i}`);
    await page.click("[data-action=play]");
    await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 45000 });
    if (await page.locator("#ov-story").isVisible()) await page.click("#story-ok");
    await page.waitForTimeout(i === 9 || i === 16 ? 2400 : 1400);
    await shot(page, `world-${String(i).padStart(2, "0")}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`);
    if (i === 9) {
      await page.keyboard.press("Escape");
      await page.waitForSelector("#ov-pause", { state: "visible" });
      await shot(page, "10-pause-laptop");
      await page.click("[data-action=resume]");
      await page.click("#hud-shine");
      await page.waitForSelector("#shine-book", { state: "visible" });
      await shot(page, "11-shine-book-long-desktop");
      await page.click("#shine-close");
      await page.evaluate(() => { const t = document.querySelector("#toast"); t.textContent = "🎉 Level clear! On to a place with a very long name!"; t.classList.add("show"); });
      await shot(page, "12-long-toast-desktop");
    }
  }

  // Portrait phone: title, expanded help, wardrobe, teacher content, and touch HUD.
  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const phone = await mobile.newPage(); watch(phone, "phone");
  await ready(phone);
  await shot(phone, "20-title-phone-390");
  await phone.click(".how-to summary");
  await shot(phone, "21-title-instructions-phone");
  await phone.click(".how-to summary");
  await phone.click("[data-action=dress]");
  await phone.waitForSelector("#ov-dress", { state: "visible" });
  await shot(phone, "22-dress-phone");
  await back(phone);
  await unlockGate(phone);
  await shot(phone, "23-teacher-phone");
  await back(phone);
  await ready(phone, "/?level=9&time=day&season=none&story=0&review=phone-play");
  await phone.click("[data-action=play]");
  await phone.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 45000 });
  await phone.waitForTimeout(1800);
  await shot(phone, "24-touch-hud-phone");
  await phone.setViewportSize({ width: 568, height: 320 });
  await shot(phone, "25-touch-hud-landscape-568");
  await phone.keyboard.press("Escape");
  await phone.waitForSelector("#ov-pause", { state: "visible" });
  await shot(phone, "26-pause-landscape-568");
  await phone.click("[data-action=resume]");

  // Very small phone and short landscape title/menu layouts.
  const small = await browser.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
  const sp = await small.newPage(); watch(sp, "small-phone");
  await ready(sp);
  await shot(sp, "27-title-small-320");
  await sp.click("[data-action=dress]");
  await sp.waitForSelector("#ov-dress", { state: "visible" });
  await shot(sp, "28-dress-small-320");
  await back(sp);
  await sp.setViewportSize({ width: 568, height: 320 });
  await shot(sp, "29-title-landscape-568");
  await sp.click("[data-action=online]");
  await sp.waitForSelector("#ov-online", { state: "visible" });
  await shot(sp, "30-online-landscape-568");
  await back(sp);
  await unlockGate(sp);
  await shot(sp, "31-teacher-landscape-568");

  // Public grown-up pages, desktop/mobile and light/dark.
  for (const scheme of ["light", "dark"]) {
    const info = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, colorScheme: scheme });
    const ip = await info.newPage(); watch(ip, `info-${scheme}`);
    for (const file of ["parents.html", "privacy.html"]) {
      await ip.goto(`${base}/${file}`, { waitUntil: "load" });
      await shot(ip, `info-${file.replace(".html", "")}-${scheme}-desktop`);
      await ip.setViewportSize({ width: 390, height: 844 });
      await shot(ip, `info-${file.replace(".html", "")}-${scheme}-phone`);
    }
    await info.close();
  }

  await writeFile(join(OUT, "audit.json"), JSON.stringify({ results, errors }, null, 2));
  console.log(`DONE ${results.length} captures, ${errors.length} browser errors`);
} finally {
  await browser.close();
  await new Promise((r) => server.close(r));
}
