/**
 * shots-beacon.mjs — "The Lighthouse Lamps", the story through the whole game (story.ts).
 * Plays chapter 1 on Adventure Island: the opening page, talking to Captain Coral, Shepherd Sam's
 * lambs, the lamp on Lookout Hill carried to Keeper Kai, the page when it's home, the lamp on the
 * Lighthouse and the pointer to the next place. Plays the city chapter (the Mayor, the kittens,
 * flowers to give, the lamp on Sunshine Tower). Walks every other chapter step by step, checking
 * that everyone it sends you to is there and every lamp sits somewhere you can reach. Then the
 * last lamp, and the Lighthouse shining at the end. No errors.
 * Pictures: 99-beacon-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-beacon-${name}.png`);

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



/**
 * "Shine the Light" (beacon.ts): at the top of the lighthouse, once it shines again, a kid works
 * the great lamp: fog rolls in, little boats are lost in it, and turning the beam onto each one
 * sends it home (+3 each, +10 for all five, the best time kept). Before the story's ending the
 * lamp isn't offered; E (or the button) stops a round; drags and ◀ ▶ turn the beam.
 */

const ALL = ["island", "city", "moon", "ark", "jonah", "david", "resort", "sky", "bethlehem"];
async function open(state, { story = true, viewport = { width: 1000, height: 640 } } = {}) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript((s) => {
    localStorage.setItem("game.profile", JSON.stringify({ skin: 2, body: 0, clothes: 1, hair: 2 }));
    if (s) localStorage.setItem("game.story", JSON.stringify(s));
  }, state);
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=none${story ? "&story=1" : ""}`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  return { ctx, page };
}
const boat = (page) => page.evaluate(() => window.__gameDebug().lostBoat());
const dialog = (page) => page.evaluate(() => { const d = document.getElementById("dialog"); return d && d.style.display !== "none" ? d.textContent : ""; });
const bank = (page) => page.evaluate(() => window.__gameDebug().bank);
const warp = (page, x, z, y) => page.evaluate(([x, z, y]) => window.__gameDebug().warp(x, z, y), [x, z, y]);
const lookAt = (page, eye, at) => page.evaluate(([eye, at]) => {
  window.__filmCam = (c) => { c.fov = 50; c.position.set(eye[0], eye[1], eye[2]); c.lookAt(at[0], at[1], at[2]); };
  document.querySelectorAll("#toast, #shine-pop").forEach((t) => (t.style.visibility = "hidden"));
}, [eye, at]);
const freeCam = (page) => page.evaluate(() => { window.__filmCam = undefined; document.querySelectorAll("#toast, #shine-pop").forEach((t) => (t.style.visibility = "")); });
async function talkTo(page, name) {
  // (Skipper Sue is last in the island's list, past the debug view's first dozen: find her on her boat)
  const v = name === "Skipper Sue"
    ? await page.evaluate(() => { const s = window.__gameDebug().lostBoat().skipper; return s ? { x: s[0], z: s[2] } : null; })
    : await page.evaluate((n) => window.__gameDebug().eyes.villagers.find((x) => x.name === n) ?? null, name);
  if (!v) return null;
  await warp(page, v.x + 1.1, v.z + 0.6, 0.5);
  await page.waitForTimeout(400);
  await page.keyboard.press("KeyF");
  await page.waitForTimeout(400);
  return dialog(page);
}
const bk = (page) => page.evaluate(() => window.__gameDebug().beacon());
const useLabel = (page) => page.evaluate(() => window.__gameDebug().use);
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const toGallery = async (page) => { await warp(page, 7.15, -78, 12); await page.waitForTimeout(700); };

/** Turn the beam onto each lost boat in turn until all are home (or time runs out). */
async function guideAll(page, { onLit } = {}) {
  const t0 = Date.now();
  let b = await bk(page);
  while (Date.now() - t0 < 120000) {
    b = await bk(page);
    if (b.home >= 5 || !b.active) break;
    const lost = b.boats.filter((x) => x.state === "lost");
    if (!lost.length) { await page.waitForTimeout(150); continue; }
    lost.sort((p, q) => Math.abs(wrapA(p.bearing - b.angle)) - Math.abs(wrapA(q.bearing - b.angle)));
    const d = wrapA(lost[0].bearing - b.angle);
    if (Math.abs(d) < 0.09) {
      if (onLit && lost[0].lit > 0.45) await onLit();
      await page.waitForTimeout(120);
      continue;
    }
    // a smaller yaw is to the right on screen (D), a bigger one to the left (A)
    const key = d < 0 ? "KeyD" : "KeyA";
    await page.keyboard.down(key);
    await page.waitForTimeout(Math.min(350, Math.max(35, (Math.abs(d) / 1.3) * 1000 * 0.75)));
    await page.keyboard.up(key);
  }
  return b;
}

try {
  // ── story off (a test link): the lamp can be worked any time ──
  {
    const { ctx, page } = await open(null, { story: false });
    await toGallery(page);
    const st = await page.evaluate(() => window.__gameDebug());
    check(st.py > 9, "standing on the lighthouse gallery", `y ${st.py.toFixed(2)}`);
    check((await useLabel(page)) === "Shine the light", "the button offers: 🔦 Shine the light", await useLabel(page));
    const before = await bk(page);
    const bank0 = await bank(page);
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(900);
    let b = await bk(page);
    check(b.active && b.fogFar < 70 && b.sun < before.sun * 0.6, "fog rolls in and the daylight dims", `fog ${before.fogFar} → ${b.fogFar}, sun ${before.sun.toFixed(2)} → ${b.sun.toFixed(2)}`);
    check(b.boats.some((x) => x.state === "lost"), "a little boat is lost in the fog", JSON.stringify(b.boats.map((x) => x.state)));
    const btn = await page.evaluate(() => document.getElementById("btn-car")?.textContent ?? "");
    check(/Stop/.test(btn), "the button now says Stop", btn);
    const pill = await page.evaluate(() => document.getElementById("hud-story")?.textContent ?? "");
    check(/Shine on the lost boats: 0 of 5 home/.test(pill), "the top line says what to do", pill);
    // every boat is out over open water, in front of the lamp
    check(b.boats.every((x) => Math.abs(wrapA(x.bearing - b.out)) < 1.1), "boats are out to sea, in front of the lamp", b.boats.map((x) => wrapA(x.bearing - b.out).toFixed(2)).join(", "));
    const ground = await page.evaluate((bs) => bs.map((x) => window.__gameDebug().groundAt(x.at[0], x.at[2])), b.boats);
    check(ground.every((g) => g === null || g < -0.6), "and over the water, not on land", JSON.stringify(ground));
    // D turns the beam to the right on screen, A to the left
    const right = await page.evaluate(() => window.__gameDebug().beaconAhead(-0.35));
    const a0 = b.angle;
    await page.keyboard.down("KeyD");
    await page.waitForTimeout(300);
    await page.keyboard.up("KeyD");
    b = await bk(page);
    check(right > 0.05 && b.angle < a0 - 0.1, "D turns the beam to the right", `a point right of the beam is at screen x ${right.toFixed(2)}; angle ${a0.toFixed(2)} → ${b.angle.toFixed(2)}`);
    await page.keyboard.down("KeyA");
    await page.waitForTimeout(300);
    await page.keyboard.up("KeyA");
    const b2 = await bk(page);
    check(b2.angle > b.angle + 0.1, "and A to the left", `${b.angle.toFixed(2)} → ${b2.angle.toFixed(2)}`);
    // a drag turns it too (like looking round)
    const box = await page.evaluate(() => { const c = document.querySelector("canvas"); const r = c.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; });
    await page.mouse.move(box.x, box.y);
    await page.mouse.down();
    for (let k = 1; k <= 8; k++) await page.mouse.move(box.x + k * 20, box.y, { steps: 2 });
    await page.mouse.up();
    await page.waitForTimeout(200);
    const b3 = await bk(page);
    check(Math.abs(b3.angle - b2.angle) > 0.05, "dragging turns the beam", `${b2.angle.toFixed(2)} → ${b3.angle.toFixed(2)}`);
    // the kid stays put at the lamp (the stick turns the light, not the kid)
    const st2 = await page.evaluate(() => window.__gameDebug());
    check(Math.hypot(st2.px - st.px, st2.pz - st.pz) < 0.3 && st2.py > 9, "the kid stays at the lamp", `${st.px.toFixed(2)},${st.pz.toFixed(2)} → ${st2.px.toFixed(2)},${st2.pz.toFixed(2)}`);
    await page.screenshot({ path: shot("fog") });
    // up close: the sailor on a lost boat shades their eyes and looks for the way
    {
      const lost = (await bk(page)).boats.find((x) => x.state === "lost");
      const [x, y, z] = lost.at;
      const o = await page.evaluate(() => window.__gameDebug().beacon().origin);
      const d = Math.hypot(o[0] - x, o[2] - z), ux = (o[0] - x) / d, uz = (o[2] - z) / d;
      await lookAt(page, [x + ux * 4.2 - uz * 1.5, y + 2.2, z + uz * 4.2 + ux * 1.5], [x, y + 1.3, z]);
      await page.waitForTimeout(400);
      await page.screenshot({ path: shot("sailor-lost") });
      await freeCam(page);
      check(!lost.armsUp && !lost.thanks, "a lost sailor isn't waving yet", JSON.stringify(lost).slice(0, 120));
    }
    // guide them all home (the first one found gets a close-up: waving, with a thank-you)
    let litShot = false, waveShot = false, waved = null;
    b = await guideAll(page, { onLit: async () => {
      if (!litShot) { litShot = true; await page.screenshot({ path: shot("finding") }); }
      const st = await bk(page);
      const f = st.boats.find((x) => x.state === "found");
      if (f && !waveShot) {
        waveShot = true;
        await page.waitForTimeout(700);
        const f2 = (await bk(page)).boats.find((x) => x.state === "found") ?? f;
        waved = f2;
        const [x, y, z] = f2.at;
        const o = (await bk(page)).origin;
        const d = Math.hypot(o[0] - x, o[2] - z), ux = (o[0] - x) / d, uz = (o[2] - z) / d;
        await lookAt(page, [x + ux * 7, y + 3, z + uz * 7], [x, y + 2.4, z]); // (the waving sailor and the thank-you over them)
        await page.waitForTimeout(350);
        await page.screenshot({ path: shot("thanks") });
        await freeCam(page);
      }
    } });
    check(waved && waved.armsUp && waved.thanks, "found: the sailor waves both arms and says thank you", JSON.stringify(waved).slice(0, 160));
    check(b.home === 5, "all five boats are found and sail home", `${b.home} home in ${b.time.toFixed(1)} s`);
    await page.waitForTimeout(1200);
    await page.screenshot({ path: shot("sailing-off") });
    const bank1 = await bank(page);
    check(bank1 - bank0 === 5 * 3 + 10, "+3 coins a boat, +10 for all five", `bank ${bank0} → ${bank1}`);
    const toasts = await page.evaluate(() => window.__gameDebug().toasts.join(" | "));
    check(/All 5 boats are home safe in \d+ seconds/.test(toasts) && /Matthew 5:16/.test(toasts), "a cheer with the time and Matthew 5:16", toasts.slice(-200));
    b = await bk(page);
    check(b.best > 0 && b.best <= Math.round(b.time) + 1, "the time is kept as the best on this device", `best ${b.best} s`);
    check(b.total === 5, "every boat guided home is counted on this device", `total ${b.total}`);
    const pillDone = await page.evaluate(() => document.getElementById("hud-story")?.textContent ?? "");
    check(/You've guided 5 boats home/.test(pillDone), "the top line says how many boats you've guided", pillDone);
    // then the fog clears and play goes on
    await page.waitForFunction(() => !window.__gameDebug().beacon().active, null, { timeout: 10000 }).catch(() => {});
    b = await bk(page);
    check(!b.active && b.fogFar === before.fogFar && Math.abs(b.sun - before.sun) < 1e-6, "afterwards the fog clears and the day comes back", `active ${b.active}, fog ${b.fogFar}, sun ${b.sun.toFixed(2)}`);
    check((await useLabel(page)) === "Shine the light", "and the lamp can be worked again", await useLabel(page));
    // stopping part way: E
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(600);
    check((await bk(page)).active, "a second round starts", "");
    await page.click("#hud-story");
    await page.waitForTimeout(300);
    const helpT = await page.evaluate(() => ({ t: window.__gameDebug().toasts.slice(-1)[0] ?? "", state: window.__gameDebug().state }));
    check(/hold it on each/.test(helpT.t) && helpT.state === "playing", "tapping the top line explains the controls (and doesn't open a page)", JSON.stringify(helpT).slice(0, 140));
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(400);
    b = await bk(page);
    check(!b.active && b.fogFar === before.fogFar, "E stops it, and the fog clears", `active ${b.active}, fog ${b.fogFar}`);
    // Space doesn't jump off the lighthouse while the lamp is worked
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(500);
    const y0 = (await page.evaluate(() => window.__gameDebug())).py;
    await page.keyboard.press("Space");
    await page.waitForTimeout(300);
    const y1 = (await page.evaluate(() => window.__gameDebug())).py;
    check(Math.abs(y1 - y0) < 0.2, "no jumping while working the lamp", `${y0.toFixed(2)} → ${y1.toFixed(2)}`);
    await page.keyboard.press("KeyE");
    await ctx.close();
  }

  // ── a keeper's milestone: the 10th boat ever guided home ──
  {
    const { ctx, page } = await open(null, { story: false });
    await page.evaluate(() => localStorage.setItem("game.beaconTotal", "9"));
    await toGallery(page);
    const bank0 = await bank(page);
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(900);
    await guideAll(page);
    const toasts = await page.evaluate(() => window.__gameDebug().toasts.join(" | "));
    check(/10 boats guided home! Keeper Kai says you're a natural! \+10/.test(toasts), "the 10th boat ever: a keeper's milestone (+10)", toasts.slice(-140));
    check((await bank(page)) - bank0 >= 13, "with coins for it", `bank ${bank0} → ${await bank(page)}`);
    await page.keyboard.press("KeyE");
    await ctx.close();
  }

  // ── with the story: not before the Lighthouse shines ──
  {
    const { ctx, page } = await open({ lamps: ["island"], steps: {}, seen: ["island"], finale: false });
    await toGallery(page);
    const u = await useLabel(page);
    check(u !== "Shine the light", "before the story's ending, the great lamp is dark (no button)", String(u));
    await ctx.close();
  }
  {
    const { ctx, page } = await open({ lamps: ALL, steps: {}, seen: ["island"], finale: true });
    await toGallery(page);
    check((await useLabel(page)) === "Shine the light", "after the ending, it can be worked", await useLabel(page));
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(1500);
    const b = await bk(page);
    check(b.active, "and works", JSON.stringify(b).slice(0, 120));
    await page.screenshot({ path: shot("story-done") });
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(400);
    check(!(await bk(page)).active, "and stops", "");
    await ctx.close();
  }

  // ── on a phone held upright: the beam, a boat and the Stop button all fit ──
  {
    const { ctx, page } = await open(null, { story: false, viewport: { width: 390, height: 844 } });
    await toGallery(page);
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(1500);
    const b = await bk(page);
    const stop = await page.evaluate(() => { const r = document.getElementById("btn-car")?.getBoundingClientRect(); return r ? [r.left, r.top, r.right, r.bottom] : null; });
    check(b.active && stop && stop[2] <= 390 && stop[3] <= 844 && stop[0] >= 0, "on a phone the game runs and Stop is on screen", JSON.stringify(stop));
    await page.screenshot({ path: shot("phone") });
    await ctx.close();
  }

  check(errors.length === 0, "zero page errors", errors.slice(0, 3).join(" | "));
} finally {
  await browser.close();
  server.close();
}
console.log(fails ? `SHOTS-BEACON: ${fails} FAILED` : "SHOTS-BEACON OK");
process.exit(fails ? 1 : 0);
