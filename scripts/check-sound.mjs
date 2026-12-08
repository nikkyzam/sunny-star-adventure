/**
 * check-sound.mjs — does the game make sound? Taps to start (browsers block sound until then),
 * then listens to what actually reaches the speakers (an analyser on the way out) while music
 * plays, while sound effects fire (jump, kick, carousel music box, painting pad), and checks that
 * mute makes it silent and unmute brings it back. DIST=dist-x to test another build;
 * BROWSER=webkit to listen in the Safari engine (as on an iPad).
 */
import { chromium, webkit } from "playwright";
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
const WEBKIT = process.env.BROWSER === "webkit"; // the Safari engine (iPad, iPhone, Mac Safari)
const browser = WEBKIT ? await webkit.launch() : await chromium.launch({ args: ["--autoplay-policy=no-user-gesture-required", "--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
const errors = [];
let fails = 0;
const check = (ok, what, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}${info ? " — " + info : ""}`); if (!ok) fails++; };
const shot = (name) => join(ROOT, `verification-shots/99-sound-${name}.png`);
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  const songs = [];
  page.on("response", (r) => { if (r.url().includes("/music/")) songs.push(`${r.status()} ${r.url().split("/music/")[1]}`); });
  // put a meter on the way out to the speakers, and count every sound the game starts
  await page.addInitScript(() => {
    const Orig = window.AudioContext || window.webkitAudioContext;
    window.__oscs = 0;
    window.__peak = 0;
    window.AudioContext = class extends Orig {
      constructor(...a) {
        super(...a);
        const an = super.createAnalyser();
        an.fftSize = 2048;
        an.connect(super.destination);
        this.__an = an;
        window.__actx = this;
        const buf = new Float32Array(2048);
        setInterval(() => { an.getFloatTimeDomainData(buf); let m = 0; for (const v of buf) m = Math.max(m, Math.abs(v)); window.__peak = Math.max(window.__peak, m); }, 15);
      }
      get destination() { return this.__an ?? super.destination; }
      createOscillator() { window.__oscs++; return super.createOscillator(); }
    };
  });
  await page.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=none`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  const dbg = () => page.evaluate(() => window.__gameDebug());
  const warp = (x, z, y) => page.evaluate(([a, b, c]) => window.__gameDebug().warp(a, b, c), [x, z, y]);
  /** Loudest sample (0–1) and sounds started over the next `ms`. */
  const listen = async (ms, act) => {
    await page.evaluate(() => { window.__peak = 0; window.__o0 = window.__oscs; });
    if (act) await act();
    await page.waitForTimeout(ms);
    return page.evaluate(() => ({ peak: window.__peak, oscs: window.__oscs - window.__o0 }));
  };
  const before = await page.evaluate(() => window.__actx?.state ?? "none");
  await page.click("[data-action=play]");   // the first tap: sound may start now
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(3000);
  const st = await page.evaluate(() => window.__actx?.state ?? "none");
  check(st === "running", "the first tap switches sound on", `before the tap: ${before}, after: ${st}`);
  const muted = await page.evaluate(() => localStorage.getItem("game.muted"));
  check(muted !== "true", "sound isn't muted to begin with", `game.muted = ${muted}`);
  let r = await listen(2500);
  check(r.peak > 0.01, "music is playing", `loudest ${r.peak.toFixed(3)}; songs fetched: ${songs.join(", ") || "none"}`);
  check(songs.some((s) => s.startsWith("200")), "the island's song file loads", songs.join(", "));

  // sound effects
  r = await listen(700, () => page.keyboard.press("Space"));
  check(r.oscs > 0 && r.peak > 0.01, "jumping makes a sound", `${r.oscs} sounds, loudest ${r.peak.toFixed(3)}`);
  let d = await dbg();
  const K = d.play.skittles[0];
  await warp(K.start[0] + 1.35, K.start[2], 1.5);
  await page.waitForTimeout(800);
  r = await listen(3000, () => page.keyboard.press("KeyE"));
  check(r.oscs >= 4, "kicking the ball and knocking skittles make sounds", `${r.oscs} sounds, loudest ${r.peak.toFixed(3)}`);
  const C = d.play.carousel[0];
  await warp(C.centre[0], C.centre[2] + C.r + 0.5, 1.5);
  await page.waitForTimeout(800);
  r = await listen(4000, () => page.keyboard.press("KeyE"));
  check(r.oscs >= 10, "the carousel's music box plays", `${r.oscs} sounds in 4 s`);
  await page.keyboard.down("ArrowDown"); await page.waitForTimeout(250); await page.keyboard.up("ArrowDown");
  await page.waitForTimeout(800);
  const E = d.play.easel[0];
  await warp(E.spot[0], E.spot[2], 1.5);
  await page.waitForTimeout(800);
  await page.keyboard.press("KeyE");
  await page.waitForTimeout(400);
  r = await listen(500, () => page.click("[data-paint=c3]"));
  check(r.oscs > 0, "tapping a paint colour clicks", `${r.oscs} sounds`);
  await page.click("[data-paint=done]");
  await page.waitForTimeout(500);

  // mute and unmute (the M key, same as the 🔈 button)
  await page.keyboard.press("KeyM");
  await page.waitForTimeout(400);
  r = await listen(1500, () => page.keyboard.press("Space"));
  check(r.peak < 0.002, "mute makes it silent", `loudest ${r.peak.toFixed(4)}`);
  await page.keyboard.press("KeyM");
  await page.waitForTimeout(400);
  r = await listen(2000, () => page.keyboard.press("Space"));
  check(r.peak > 0.01, "unmute brings the sound back", `loudest ${r.peak.toFixed(3)}`);
  const m2 = await page.evaluate(() => localStorage.getItem("game.muted"));
  check(m2 !== "true", "unmuted is remembered", `game.muted = ${m2}`);
} finally { await browser.close(); server.close(); }
check(errors.length === 0, "no page errors", errors.join("\n"));
process.exit(fails ? 1 : 0);
