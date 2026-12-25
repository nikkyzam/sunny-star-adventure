/**
 * shots-turtles.mjs — sea life on Sunset Island: brush the sand off the turtles' nest, the eggs
 * hatch, a seagull comes down by a lonely turtle and flies off when a kid comes over, kids turn
 * over toppled turtles and lift stuck ones over the driftwood, all six reach the sea (+ a verse),
 * and dolphins leap offshore. Pictures: 99-turtles-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-turtles-${name}.png`);
try {
  const page = await browser.newPage({ viewport: { width: 900, height: 600 } });
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=none`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(2500);
  const dbg = () => page.evaluate(() => window.__gameDebug());
  const nest = () => page.evaluate(() => window.__gameDebug().play.turtles);
  const warp = (x, z, y) => page.evaluate(([a, b, c]) => window.__gameDebug().warp(a, b, c), [x, z, y]);
  const text = () => page.evaluate(() => document.body.innerText);
  const picture = async (name, from, at, wait = 400) => {
    await page.evaluate(([f, a]) => { window.__filmCam = (c) => { c.position.set(f[0], f[1], f[2]); c.lookAt(a[0], a[1], a[2]); }; document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "hidden")); }, [from, at]);
    await page.waitForTimeout(wait);
    await page.screenshot({ path: shot(name) });
    await page.evaluate(() => { window.__filmCam = undefined; document.querySelectorAll(".toast, #hud-toast, #toast").forEach((t) => (t.style.visibility = "")); });
  };

  let n = await nest();
  check(!!n && n.stage === "mound" && n.total === 6, "there's a turtles' nest (a sandy mound) on Sunset Island", n && `${n.stage}, ${n.total}`);
  const [cx, cy, cz] = n.centre;
  // the way to the sea: from the island's middle (62, 22) out through the nest
  const out = Math.atan2(cx - 62, cz - 22), ox = Math.sin(out), oz = Math.cos(out);
  await warp(cx - ox * 0.9, cz - oz * 0.9, cy + 0.6);
  await page.waitForTimeout(900);
  await picture("nest", [cx - ox * 2.6 + oz * 1.2, cy + 1.5, cz - oz * 2.6 - ox * 1.2], [cx + ox * 0.6, cy, cz + oz * 0.6]);

  // ---- brush the sand away, three times
  let d = await dbg();
  check(d.use === "Brush the sand away gently", "by the nest: \"Brush the sand away gently\"", d.use);
  for (let k = 0; k < 3; k++) { await page.keyboard.press("KeyE"); await page.waitForTimeout(500); if (k === 1) await picture("eggs", [cx - ox * 0.9 + oz * 0.5, cy + 0.9, cz - oz * 0.9 - ox * 0.5], [cx, cy, cz], 200); }
  n = await nest();
  check(n.brushed === 3 && n.stage === "hatching", "three gentle brushes: the eggs are uncovered and wiggling", `${n.brushed}, ${n.stage}`);
  await page.waitForTimeout(2600);
  n = await nest();
  check(n.stage === "crawling" && /baby turtles/.test(await text()), "crack crack: six baby turtles head for the sea", n.stage);
  await page.waitForTimeout(2200);
  n = await nest();
  const lead = n.turtles.reduce((a, b) => (Math.hypot(b.at[0] - cx, b.at[2] - cz) > Math.hypot(a.at[0] - cx, a.at[2] - cz) ? b : a));
  await picture("hatchlings", [lead.at[0] - ox * 0.6 + oz * 0.55, lead.at[1] + 0.5, lead.at[2] - oz * 0.6 - ox * 0.55], [lead.at[0] - ox * 0.3, lead.at[1] + 0.03, lead.at[2] - oz * 0.3], 100);

  // ---- step away: a seagull comes down by a lonely turtle; walk over and it flies off
  await warp(cx - ox * 7, cz - oz * 7, cy + 2);
  let landed = false;
  for (let k = 0; k < 40 && !landed; k++) {
    await page.waitForTimeout(250);
    n = await nest();
    landed = n.gull[1] < cy + 0.6;
  }
  check(landed, "with nobody near, a seagull comes down beside a little turtle", `gull y ${n.gull[1].toFixed(2)}`);
  if (landed) {
    await page.waitForTimeout(700); // (settled, wings folded)
    n = await nest();
    const [gx, gy2, gz] = n.gull;
    await picture("gull", [gx - ox * 1.3 + oz * 0.9, gy2 + 0.7, gz - oz * 1.3 - ox * 0.9], [gx, gy2, gz], 100);
    check(n.turtles.some((t) => t.state === "hiding"), "the turtle tucks in and waits (nothing bad happens)", n.turtles.map((t) => t.state).join(","));
    await warp(gx - ox * 1.5, gz - oz * 1.5, cy + 0.6);
    await page.waitForTimeout(1800);
    n = await nest();
    check(n.gull[1] > cy + 1.0, "walk over and the seagull flaps away", `gull y ${n.gull[1].toFixed(2)}`);
  }

  // ---- help every little turtle that needs it, until all six are in the sea
  const helped = { flip: 0, lift: 0 };
  for (let k = 0; k < 120; k++) {
    n = await nest();
    if (n.stage === "rest") break;
    const t = n.turtles.find((x) => x.state === "flipped" || x.state === "stuck");
    if (t) {
      await warp(t.at[0] - ox * 0.55, t.at[2] - oz * 0.55, t.at[1] + 0.5);
      await page.waitForTimeout(350);
      d = await dbg();
      if (d.use === "Turn the baby turtle over" || d.use === "Lift the turtle over the log") {
        if (!helped.flip && !helped.lift) await picture(t.state === "flipped" ? "flipped" : "stuck", [t.at[0] - ox * 0.7 + oz * 0.6, t.at[1] + 0.55, t.at[2] - oz * 0.7 - ox * 0.6], [t.at[0], t.at[1] + 0.03, t.at[2]], 60);
        helped[d.use.startsWith("Turn") ? "flip" : "lift"]++;
        await page.keyboard.press("KeyE");
      }
    } else {
      // keep the seagull away: stand by the turtles
      const c = n.turtles.find((x) => x.state !== "gone");
      if (c) await warp(c.at[0] - ox * 1.2, c.at[2] - oz * 1.2, c.at[1] + 0.5);
    }
    await page.waitForTimeout(400);
  }
  n = await nest();
  d = await dbg();
  check(helped.flip >= 1 && helped.lift >= 1, "toppled turtles turned over, stuck ones lifted over the log", JSON.stringify(helped));
  check(n.stage === "rest" && n.saved === 6, "all six baby turtles reach the sea", `${n.stage}, saved ${n.saved}`);
  check(n.done && /Matthew 18:14/.test(await text()), "all safe: +10 coins and Matthew 18:14");

  // ---- dolphins: stand on the shore nearest the pod and watch
  let dl = (await nest(), (await dbg()).play.dolphins);
  check(dl && dl.list.length === 3, "a pod of three dolphins swims round the island");
  const p0 = dl.list[0].at, a = Math.atan2(p0[0] - 62, p0[2] - 22);
  // a little ahead of them, on the sand
  const sa = a + 0.18;
  await warp(62 + Math.sin(sa) * 16.5, 22 + Math.cos(sa) * 16.5, 1.5);
  let pic = false, sawToast = false;
  for (let k = 0; k < 80; k++) {
    await page.waitForTimeout(250);
    dl = (await dbg()).play.dolphins;
    const lp = dl.list.find((x) => x.leaping && x.at[1] > 0.3);
    if (lp && !pic) {
      pic = true;
      // from the shore side, close up
      const ia = Math.atan2(lp.at[0] - 62, lp.at[2] - 22);
      await picture("dolphin", [lp.at[0] - Math.sin(ia) * 4.5 + Math.cos(ia) * 1.5, 1.6, lp.at[2] - Math.cos(ia) * 4.5 - Math.sin(ia) * 1.5], [lp.at[0], lp.at[1] - 0.2, lp.at[2]], 30);
    }
    if (dl.seen && (await dbg()).toasts.some((m) => /Dolphins jumping.*Psalm 104:25/.test(m))) sawToast = true;
    if (sawToast && pic) break;
  }
  check(sawToast, "\"Look! Dolphins jumping out of the sea!\" with Psalm 104:25");
  check(dl.seen && pic, "dolphins leap out of the sea nearby (+5 coins and Psalm 104:25)", `seen ${dl.seen}, picture ${pic}, ${JSON.stringify(dl.list.map((x) => x.at.map((v) => +v.toFixed(1))))} kid ${(await dbg()).px.toFixed(1)},${(await dbg()).pz.toFixed(1)}`);
} catch (e) {
  console.error(e);
  fails++;
} finally {
  check(errors.length === 0, "no page errors", errors.join("\n"));
  await browser.close();
  server.close();
}
console.log(fails ? `SHOTS-TURTLES FAILED (${fails})` : "SHOTS-TURTLES OK");
process.exit(fails ? 1 : 0);
