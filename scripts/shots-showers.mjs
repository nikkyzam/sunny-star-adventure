/**
 * shots-showers.mjs — rain showers and rainbows (weather.ts).
 * On Adventure Island a little shower passes over: the sky goes soft grey, rain falls, and the
 * villagers put up their umbrellas (held over their heads). When it stops they put them down, and a
 * rainbow comes out with one end on the land nearby, where a little chest waits: run there for
 * +12 play coins and Genesis 9:13. Puddles gather while it rains: running through splashes, jumping in
 * SPLASHES (10 big ones: +5), and they dry up afterwards. The first shower comes after a few minutes of play, the next a
 * few minutes after that. No rain on the Moon, and none while the lighthouse lamp is worked.
 * No errors. Pictures: 99-showers-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-showers-${name}.png`);

async function open(level, viewport = { width: 1000, height: 640 }, time = "day") {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(() => { localStorage.setItem("game.profile", JSON.stringify({ skin: 1, body: 1, clothes: 2, hair: 1 })); });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  // (&weather=1: showers come by themselves, as they do for players; automated tests are otherwise left dry)
  await page.goto(`http://127.0.0.1:${port}/?level=${level}&time=${time}&season=none&story=0&weather=1`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  return { ctx, page };
}
const wx = (page, cmd) => page.evaluate((c) => window.__gameDebug().weather(c), cmd ?? null);
const dbg = (page) => page.evaluate(() => { const d = window.__gameDebug(); return { px: d.px, py: d.py, pz: d.pz, bank: d.bank, toasts: d.toasts }; });
const warp = (page, x, z, y) => page.evaluate(([x, z, y]) => window.__gameDebug().warp(x, z, y), [x, z, y]);
const lookAt = (page, eye, at, fov = 50) => page.evaluate(([eye, at, fov]) => {
  window.__filmCam = (c) => { c.fov = fov; c.position.set(eye[0], eye[1], eye[2]); c.lookAt(at[0], at[1], at[2]); };
}, [eye, at, fov]);
const freeCam = (page) => page.evaluate(() => { window.__filmCam = undefined; });
const waitW = async (page, fn, ms) => { const t0 = Date.now(); for (;;) { const w = await wx(page); if (fn(w) || Date.now() - t0 > ms) return w; await page.waitForTimeout(200); } };

try {
  // ── a shower on Adventure Island ──
  {
    const { ctx, page } = await open(9);
    let w = await wx(page);
    check(w.here && !w.raining && w.showerIn > 120 && w.showerIn < 230, "Adventure Island has showers, the first after a few minutes of play", `in ${Math.round(w.showerIn)} s`);
    const bank0 = (await dbg(page)).bank;
    const sky0 = w.bg;

    // (brought forward to 14 s from now: it comes the way it would, when its time comes)
    await wx(page, "in:14");
    await page.waitForTimeout(6000);
    w = await wx(page);
    check(!w.raining && w.clouds > 0.04 && w.mood, "first the clouds gather (the sky greys a little)", `clouds ${w.clouds.toFixed(2)}, raining ${w.raining}`);
    if (w.villager) {
      // and the villagers notice (the first time anyone is met they say hello, so ask twice)
      const [vx, vy, vz] = w.villager;
      await warp(page, vx + 1.1, vz + 0.6, vy + 0.3);
      await page.waitForTimeout(500);
      let said = "";
      for (let i = 0; i < 2 && !/rain|cloud|umbrella/i.test(said); i++) {
        await page.keyboard.press("KeyF");
        await page.waitForTimeout(600);
        said = await page.evaluate(() => document.getElementById("dialog-text")?.textContent ?? "");
      }
      check(/rain|cloud|umbrella/i.test(said), "a villager notices the rain coming", said);
    }
    w = await waitW(page, (x) => x.raining, 15000);
    check(w.raining, "a little shower begins when its time comes");
    await page.waitForTimeout(4500);
    w = await wx(page);
    let d = await dbg(page);
    const grey = (h) => { const n = parseInt(h ?? "0", 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return { spread: Math.max(r, g, b) - Math.min(r, g, b), sum: r + g + b }; };
    const g0 = grey(sky0), g1 = grey(w.bg);
    check(w.mood && w.rain && g1.spread < g0.spread * 0.5 && g1.sum <= g0.sum, "the sky goes soft grey and the rain falls", `${sky0} → ${w.bg}, rain ${w.rain}`);
    check(d.toasts.some((t) => /Pitter-patter/.test(t)), "\"Pitter-patter!\"", d.toasts.slice(-1)[0]);
    check(w.villagers > 3 && w.umbrellas >= Math.ceil(w.villagers * 0.8), "the villagers put up their umbrellas", `${w.umbrellas} of ${w.villagers}`);
    check(w.near && w.near.over, "an umbrella is held up over the head", JSON.stringify(w.near));
    check(w.kidUmbrella && w.kidUmbrellaOver, "the kid gets an umbrella too", `${w.kidUmbrella} ${w.kidUmbrellaOver}`);
    await page.screenshot({ path: shot("rain") });
    {
      const kid = await dbg(page);
      const ps = w.puddles;
      const near = ps.filter((q) => Math.hypot(q.at[0] - kid.px, q.at[2] - kid.pz) < 32);
      check(ps.length >= 6 && near.length === ps.length && ps.every((q) => q.land), "puddles gather round about on open ground", `${ps.length} puddles`);
    }
    // close up on a villager under an umbrella
    if (w.near) {
      const [x, y, z] = w.near.at;
      await warp(page, x - 4, z - 4, y + 0.5);
      await page.waitForTimeout(600);
      await lookAt(page, [x + 3, y + 2.2, z + 3.2], [x, y + 1.75, z], 50);
      await page.waitForTimeout(500);
      await page.screenshot({ path: shot("umbrella") });
      await freeCam(page);
      await warp(page, x + 6, z + 6, y + 0.5);
      await page.waitForTimeout(800);
    }

    // ── the rain stops: the umbrellas come down, and a rainbow comes out ──
    await wx(page, "stop");
    w = await waitW(page, (x) => x.rainbow.out, 6000);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: shot("rainbow") });
    check(!w.raining && w.rainbow.out, "when the rain stops, a rainbow comes out", JSON.stringify(w.rainbow));
    d = await dbg(page);
    const [fx, fy, fz] = w.rainbow.foot;
    const far = Math.hypot(fx - d.px, fz - d.pz);
    check(far > 12 && far < 36 && w.rainbow.land, "one end touches the land nearby: somewhere to run to", `${far.toFixed(1)} m away, on land ${w.rainbow.land}`);
    check(d.toasts.some((t) => /rainbow/i.test(t)), "\"A rainbow! Run to where it touches the ground\"", d.toasts.slice(-1)[0]);
    await page.waitForTimeout(3500);
    w = await wx(page);
    check(w.umbrellas === 0 && !w.kidUmbrella && !w.mood && w.bg === sky0, "the umbrellas come down and the sky clears", `${w.umbrellas} up, the kid's ${w.kidUmbrella}, sky ${w.bg}`);
    // the whole rainbow, from a little way off
    {
      const k = await dbg(page);
      await lookAt(page, [k.px - (fx - k.px) * 0.6, k.py + 5, k.pz - (fz - k.pz) * 0.6], [fx, fy + 9, fz], 70);
      await page.waitForTimeout(500);
      await page.screenshot({ path: shot("rainbow-wide") });
    }
    // the chest where it touches the ground
    await lookAt(page, [fx + 2.4, fy + 1.8, fz + 2.6], [fx, fy + 0.6, fz], 45);
    await page.waitForTimeout(500);
    await page.screenshot({ path: shot("chest") });
    await freeCam(page);

    // ── jump in a puddle ──
    {
      w = await wx(page);
      const q = w.puddles.filter((x) => x.full > 0.6).sort((a, b) => b.r - a.r)[0];
      check(!!q, "the puddles are still there after the rain", JSON.stringify(w.puddles.slice(0, 2)));
      if (q) {
        const [px, py, pz] = q.at;
        const s0 = await page.evaluate(() => Number(localStorage.getItem("game.splashes") ?? 0));
        const b0 = (await dbg(page)).bank;
        await warp(page, px, pz, py + 1.8);
        await page.waitForTimeout(250);
        await lookAt(page, [px + 2.6, py + 1.5, pz + 2.6], [px, py + 0.4, pz], 50);
        await page.waitForTimeout(280);
        await page.screenshot({ path: shot("splash") });
        await freeCam(page);
        await page.waitForTimeout(500);
        d = await dbg(page);
        const s1 = await page.evaluate(() => Number(localStorage.getItem("game.splashes") ?? 0));
        check(s1 === s0 + 1 && d.toasts.some((t) => /SPLASH/.test(t)), "jumping in a puddle: SPLASH!", `${s0} → ${s1} · ${d.toasts.slice(-1)[0]}`);
        // nine more big splashes: the tenth is a little milestone
        for (let i = 0; i < 9; i++) {
          await page.keyboard.down("Space");
          await page.waitForTimeout(120);
          await page.keyboard.up("Space");
          await page.waitForTimeout(1100);
        }
        d = await dbg(page);
        const s2 = await page.evaluate(() => Number(localStorage.getItem("game.splashes") ?? 0));
        check(s2 >= s0 + 10 && d.toasts.some((t) => /10 big splashes/.test(t)) && d.bank >= b0 + 5, "ten big splashes: a little cheer and +5", `${s2} splashes, bank ${b0} → ${d.bank}`);
      }
    }

    // ── run there ──
    await warp(page, fx + 0.4, fz + 0.3, fy + 0.6);
    w = await waitW(page, (x) => x.rainbow.found, 4000);
    await page.waitForTimeout(900);
    d = await dbg(page);
    const msg = d.toasts.find((t) => /end of the rainbow/.test(t)) ?? "";
    check(w.rainbow.found && d.bank >= bank0 + 12, "at the rainbow's end: a chest of play coins", `bank ${bank0} → ${d.bank}`);
    check(/Genesis 9:13/.test(msg) && /bow in the cloud/.test(msg), "and God's rainbow promise (Genesis 9:13)", msg);
    const count = await page.evaluate(() => localStorage.getItem("game.rainbows"));
    check(count === "1", "the rainbows found are counted on this device", String(count));
    await warp(page, fx - 1.6, fz + 1.2, fy + 0.6);
    await lookAt(page, [fx + 2.4, fy + 1.8, fz + 2.6], [fx, fy + 0.6, fz], 45);
    await page.waitForTimeout(400);
    await page.screenshot({ path: shot("found") });
    await freeCam(page);
    w = await wx(page);
    check(w.showerIn > 200, "the next shower comes a few minutes later", `in ${Math.round(w.showerIn)} s`);
    await wx(page, "dry");
    w = await waitW(page, (x) => x.puddles.length === 0, 8000);
    check(w.puddles.length === 0, "and the puddles dry up", `${w.puddles.length} left`);
    // a second one later says how many (it waits for the last rainbow to fade away first)
    await wx(page, "soon");
    await waitW(page, (x) => x.raining, 20000);
    await wx(page, "stop");
    w = await waitW(page, (x) => x.rainbow.out && !x.rainbow.found, 7000);
    const [gx, gy, gz] = w.rainbow.foot;
    await warp(page, gx + 0.4, gz + 0.3, gy + 0.6);
    await waitW(page, (x) => x.rainbow.found, 4000);
    await page.waitForTimeout(600);
    d = await dbg(page);
    check(d.toasts.some((t) => /2 rainbows/.test(t)), "the second one says \"That's 2 rainbows!\"", `${d.toasts.slice(-1)[0]} · kid (${d.px.toFixed(1)}, ${d.py.toFixed(1)}, ${d.pz.toFixed(1)}), end (${gx.toFixed(1)}, ${gy.toFixed(1)}, ${gz.toFixed(1)})`);
    await ctx.close();
  }

  // ── on a phone: the rainbow from where the kid stands ──
  {
    const { ctx, page } = await open(0, { width: 390, height: 760 });
    let w = await wx(page);
    check(w.here, "Sunny Meadow has showers too");
    await wx(page, "soon");
    await waitW(page, (x) => x.raining, 5000);
    await page.waitForTimeout(2500);
    await page.screenshot({ path: shot("phone-rain") });
    await wx(page, "stop");
    w = await waitW(page, (x) => x.rainbow.out, 6000);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: shot("phone-rainbow") });
    check(w.rainbow.out, "a rainbow on a phone too");
    await ctx.close();
  }

  // ── a shower on a golden evening greys that evening's own sky (not a bright day one) ──
  {
    const { ctx, page } = await open(9, undefined, "dusk");
    const w0 = await wx(page);
    await wx(page, "soon");
    await waitW(page, (x) => x.raining, 5000);
    await page.waitForTimeout(4500);
    const w1 = await wx(page);
    const sum = (h) => { const n = parseInt(h ?? "0", 16); return (n >> 16) + ((n >> 8) & 255) + (n & 255); };
    const warm = (h) => { const n = parseInt(h ?? "0", 16); return (n >> 16) - (n & 255); };
    check(w0.fog !== "c4ecff" && w1.raining && sum(w1.fog) < sum(w0.fog) && warm(w1.fog) > 0, "an evening shower greys the evening's own sky (still warm, not a day sky)", `fog ${w0.fog} → ${w1.fog}`);
    await page.screenshot({ path: shot("dusk") });
    await ctx.close();
  }

  // ── no rain on the Moon ──
  {
    const { ctx, page } = await open(10);
    const w = await wx(page, "soon");
    await page.waitForTimeout(2500);
    const w2 = await wx(page);
    check(!w.here && !w2.raining && w2.showerIn < 0, "no showers on the Moon", JSON.stringify(w2));
    await ctx.close();
  }

  // ── none while the lighthouse lamp is worked ──
  {
    const { ctx, page } = await open(9);
    await warp(page, 7.15, -78, 12);
    await page.waitForTimeout(700);
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(900);
    const on = await page.evaluate(() => window.__gameDebug().beacon().active);
    await wx(page, "soon");
    await page.waitForTimeout(2500);
    const w = await wx(page);
    check(on && !w.raining, "no shower while the lighthouse lamp is worked (it waits)", `beacon ${on}, raining ${w.raining}`);
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(500);
    const w2 = await waitW(page, (x) => x.raining, 5000);
    check(w2.raining, "and comes once the lamp game is over", String(w2.raining));
    await ctx.close();
  }
} catch (e) {
  check(false, "the test ran to the end", String(e.stack || e));
} finally {
  check(errors.length === 0, "no errors", errors.slice(0, 3).join(" | "));
  await browser.close();
  server.close();
  console.log(fails ? `SHOTS-SHOWERS: ${fails} FAILED` : "SHOTS-SHOWERS OK");
  process.exit(fails ? 1 : 0);
}
