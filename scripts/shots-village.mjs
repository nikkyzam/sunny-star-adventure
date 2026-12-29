/**
 * shots-village.mjs — the villagers answer the kid's stickers (parade.ts).
 * On Adventure Island: "👉 Follow me!" near villagers and they come along, three make a parade, and
 * they walk behind the kid in a line along the kid's own path. 💃 with three or more close by is a
 * dance party. 👋 and the villagers wave back (a real wave, the kid waves too). ❤️ makes a friend
 * (counted once each, on this device). 🆘 and someone runs over with a pat on the shoulder and a heart.
 * Shopkeepers and job givers stay at work. When the kid goes far away the followers say bye and go home.
 * No errors. Pictures: 99-village-*.png. DIST=dist-x to test another build.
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
const shot = (name) => join(ROOT, `verification-shots/99-village-${name}.png`);

async function open(level, viewport = { width: 1000, height: 640 }) {
  const ctx = await browser.newContext({ viewport });
  await ctx.addInitScript(() => { localStorage.setItem("game.profile", JSON.stringify({ skin: 1, body: 1, clothes: 2, hair: 1 }));
    // (a full Creation Book: meeting an animal on the way must not add to the coins counted here)
    localStorage.setItem("game.creation", JSON.stringify(Object.fromEntries(["cow", "bull", "horse", "donkey", "alpaca", "deer", "fox", "wolf", "dog", "lamb", "goat", "hen", "duck", "peacock", "butterfly", "bee", "crab", "starfish", "snail", "turtle", "dolphin", "fish"].map((k) => [k, 7])))); });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(String(e.stack || e)));
  await page.goto(`http://127.0.0.1:${port}/?level=${level}&time=day&season=none&story=0`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
  await page.click("[data-action=play]");
  await page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 60000 });
  await page.waitForTimeout(1500);
  return { ctx, page };
}
const vg = (page, cmd) => page.evaluate((c) => window.__gameDebug().village(c), cmd ?? null);
const dbg = (page) => page.evaluate(() => { const d = window.__gameDebug(); return { px: d.px, py: d.py, pz: d.pz, bank: d.bank, toasts: d.toasts, use: d.use }; });
const warp = (page, x, z, y) => page.evaluate(([x, z, y]) => window.__gameDebug().warp(x, z, y), [x, z, y]);
const lookAt = (page, eye, at, fov = 50) => page.evaluate(([eye, at, fov]) => {
  window.__filmCam = (c) => { c.fov = fov; c.position.set(eye[0], eye[1], eye[2]); c.lookAt(at[0], at[1], at[2]); };
}, [eye, at, fov]);
const freeCam = (page) => page.evaluate(() => { window.__filmCam = undefined; });
const lastToast = async (page) => { const t = (await dbg(page)).toasts; return t[t.length - 1] ?? ""; };
const hasToast = async (page, re) => (await dbg(page)).toasts.some((t) => re.test(t));
const dist2 = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
const press = async (page, key, n = 1) => { for (let i = 0; i < n; i++) { await page.keyboard.press(key); await page.waitForTimeout(350); } };

try {
  const { ctx, page } = await open(9);
  let v = await vg(page);
  const free = v.villagers.filter((n) => n.can);
  check(v.villagers.length > 10 && free.length >= 3, "Adventure Island has villagers who can come along", `${free.length} of ${v.villagers.length}`);

  // ── villagers glance about (at a neighbour, at something far off) while the kid stands well away ──
  {
    const k0 = await dbg(page);
    const watch = v.villagers.filter((n) => { const d = dist2(n.at, [k0.px, 0, k0.pz]); return d > 9 && d < 40; }).map((n) => n.name);
    const yaws = async () => Object.fromEntries((await page.evaluate(() => window.__gameDebug().heads())).filter(([n]) => watch.includes(n)));
    const seen = new Map();
    for (let i = 0; i < 12; i++) {
      for (const [n, y] of Object.entries(await yaws())) {
        const s = seen.get(n) ?? { lo: y, hi: y };
        seen.set(n, { lo: Math.min(s.lo, y), hi: Math.max(s.hi, y) });
      }
      await page.waitForTimeout(500);
    }
    const moved = [...seen].filter(([, s]) => s.hi - s.lo > 0.15).map(([n]) => n);
    check(moved.length >= 2, "villagers glance about now and then (heads turning)", `${moved.length} of ${watch.length}: ${moved.slice(0, 4).join(", ")}`);
    // the kid's been standing still all this while: they turn round and give us a wave
    let waved = null;
    const tw0 = Date.now();
    while (Date.now() - tw0 < 9000 && !waved) {
      const w = await vg(page);
      if (w.kidGesture === "wave") waved = w;
      else await page.waitForTimeout(150);
    }
    const kq = await page.evaluate(() => { const d = window.__gameDebug(); return { f: d.facing, px: d.px, pz: d.pz }; });
    let off = 9;
    if (waved) {
      let d = Math.atan2(waved.cam[0] - kq.px, waved.cam[2] - kq.pz) - kq.f;
      while (d > Math.PI) d -= 2 * Math.PI;
      while (d < -Math.PI) d += 2 * Math.PI;
      off = Math.abs(d);
    }
    check(!!waved && off < 0.7, "a kid left standing still turns round and waves at you", waved ? `facing the camera within ${off.toFixed(2)} rad` : "no wave");
    if (waved) await page.screenshot({ path: shot("idle-wave") });
  }

  // ── village life: someone strolls over to visit a neighbour, they chat, and they walk home ──
  {
    await vg(page, "visit");
    let vv = null;
    const tv0 = Date.now();
    // (one may have set off by itself already: any visit will do, on its way or chatting)
    while (Date.now() - tv0 < 6000) { const all = (await vg(page)).visits ?? []; vv = all.find((x) => x.mode === "visit") ?? all[0]; if (vv) break; await page.waitForTimeout(250); }
    check(!!vv && (vv.mode === "visit" || vv.mode === "chat"), "now and then a villager strolls over to visit a neighbour", vv ? `${vv.who} → ${vv.to} (${vv.mode})` : "none");
    if (vv) {
      let arrived = null;
      const ta = Date.now();
      while (Date.now() - ta < 20000) {
        const x = (await vg(page)).visits?.find((y) => y.who === vv.who);
        if (x?.mode === "chat") { arrived = x; break; }
        await page.waitForTimeout(300);
      }
      check(!!arrived && dist2(arrived.at, arrived.pal) < 2.2, "they get there and stop for a chat", arrived ? `${dist2(arrived.at, arrived.pal).toFixed(1)} m apart` : "never got there");
      if (arrived) {
        // a picture of the two of them chatting, from the side
        const mx = (arrived.at[0] + arrived.pal[0]) / 2, mz = (arrived.at[2] + arrived.pal[2]) / 2;
        const ex = arrived.pal[0] - arrived.at[0], ez = arrived.pal[2] - arrived.at[2], el = Math.hypot(ex, ez) || 1;
        // (from a little higher, over signs and fences, once the day's challenge note has gone)
        for (let i = 0; i < 16 && (await page.evaluate(() => document.getElementById("toast")?.classList.contains("show"))); i++) await page.waitForTimeout(250);
        await page.waitForTimeout(300);
        await lookAt(page, [mx - (ez / el) * 5, arrived.at[1] + 3.3, mz + (ex / el) * 5], [mx, arrived.at[1] + 1.0, mz], 50);
        await page.waitForTimeout(250);
        await page.screenshot({ path: shot("visit") });
        await freeCam(page);
        // and home again
        const th = Date.now();
        let back = false;
        while (Date.now() - th < 40000) {
          if (!(await vg(page)).visits.some((y) => y.who === vv.who)) { back = true; break; }
          await page.waitForTimeout(500);
        }
        await page.waitForTimeout(600); // (put back out of sight: a moment to settle on the spot)
        const hv = (await vg(page)).villagers.find((y) => y.name === vv.who);
        check(back && dist2(hv.at, hv.home) < 0.6, "then they walk home again", `${vv.who} ${dist2(hv.at, hv.home).toFixed(1)} m from home`);
      }
    }
    // (no more visits from here on: the rest of the test needs the villagers where it expects them)
    await vg(page, "visits-off");
  }

  // ── a kind word: villagers notice the kid's pet or hat (one in three, after hello) ──
  {
    const vi = v.villagers.findIndex((x, i) => i % 3 === 0 && x.can);
    if (vi >= 0) {
      const who = v.villagers[vi];
      await warp(page, who.home[0] + 1.4, who.home[2], who.home[1] + 0.4);
      await page.waitForTimeout(700);
      let said = "";
      for (let i = 0; i < 6 && !/lovely|sweet|love your|splendid/i.test(said); i++) {
        await page.keyboard.press("KeyF");
        await page.waitForTimeout(450);
        said = await page.evaluate(() => document.getElementById("dialog-text")?.textContent ?? "");
      }
      check(/lovely|sweet|love your|splendid/i.test(said), "villagers notice the kid's pet or hat (a kind word)", `${who.name}: ${said}`);
      // standing there a while: the pet trots over to say hello, and gets a pat
      let seen = false, w = null;
      const tp = Date.now();
      while (Date.now() - tp < 9000) {
        w = await vg(page);
        if (w.villagers.find((x) => x.name === who.name)?.gesture === "pat" && w.petPatted.includes(who.name)) {
          seen = true;
          await page.screenshot({ path: shot("pet-pat") });
          break;
        }
        if (w.petPatted.includes(who.name)) break;
        await page.waitForTimeout(120);
      }
      check(w.petPatted.includes(who.name), "the pet trots over to say hello, and the villager gives it a pat", `${who.name}: ${w.petPatted.includes(who.name) ? "patted" : "no pat"}${seen ? " (picture)" : ""} · hello ${JSON.stringify(w.petHello)}`);
    }
  }

  // ── a birthday: one villager a day has balloons and 🎂 on their name tag; 🎉 wishes them happy birthday ──
  {
    const bv = await vg(page);
    const bn = bv.birthday;
    const b = bv.villagers.find((x) => x.name === bn);
    check(!!b && /🎂/.test(b.tag) && bv.balloons === 3, "one villager has a birthday today (🎂 on their name tag, balloons)", `${bn}: ${b?.tag} · ${bv.balloons} balloons`);
    if (b && !b.away) {
      const c0 = (await dbg(page)).bank;
      await vg(page, "birthday-rearm");
      await warp(page, b.at[0] + 1.6, b.at[2], b.at[1] + 0.4);
      await page.waitForTimeout(1300);
      const hinted = await page.evaluate(() => document.querySelectorAll("#sticker-bar button")[4]?.classList.contains("hint") ?? false);
      const told = (await vg(page)).said.filter((x) => x.startsWith(`${bn}:`)).pop() ?? "";
      check(/birthday/.test(told) && hinted, "they say it's their birthday as the kid comes near, and 🎉 glows", `${told} · 🎉 ${hinted ? "glows" : "doesn't glow"}`);
      await press(page, "Digit5");
      await page.waitForTimeout(1600);
      const after = await dbg(page);
      check(after.bank - c0 >= 3 && after.toasts.some((t) => /Psalm 118:24/.test(t)), "saying 🎉 wishes them a happy birthday (+3, Psalm 118:24)", `+${after.bank - c0}`);
      for (let i = 0; i < 20 && (await page.evaluate(() => document.getElementById("toast")?.classList.contains("show"))); i++) await page.waitForTimeout(250);
      const bb = (await vg(page)).villagers.find((x) => x.name === bn);
      const kb = await dbg(page);
      // (from beside the kid, a little back, so the balloons and the 🎂 tag are in the picture)
      const ex = kb.px - bb.at[0], ez = kb.pz - bb.at[2], el = Math.hypot(ex, ez) || 1;
      await lookAt(page, [bb.at[0] + (ex / el) * 4.2 + (ez / el) * 1.4, bb.at[1] + 2.4, bb.at[2] + (ez / el) * 4.2 - (ex / el) * 1.4], [bb.at[0], bb.at[1] + 1.8, bb.at[2]], 50);
      await page.waitForTimeout(400);
      await page.screenshot({ path: shot("birthday") });
      await freeCam(page);
    }
  }

  // ── teach the pet a trick: ⭐ near them, three goes, and they've learned to spin ──
  {
    const tp0 = await vg(page);
    const pp = tp0.pet;
    if (pp) {
      const k0 = await dbg(page);
      const c0 = k0.bank;
      let seen = new Set();
      for (let i = 0; i < 3; i++) {
        await page.keyboard.press("Digit2");
        const tt = Date.now();
        while (Date.now() - tt < 1500) { const w = await vg(page); if (w.petTrick) seen.add(w.petTrick); await page.waitForTimeout(120); }
      }
      const tp = await vg(page);
      check(tp.petPractice >= 3 && tp.petTricks >= 1 && seen.size >= 1 && (await hasToast(page, /learned a new trick: Spin.*Proverbs 12:10/)) && (await dbg(page)).bank - c0 >= 2, "⭐ near the pet: practise, and it learns to spin (+2, Proverbs 12:10)", `${tp.petPractice} goes · ${tp.petTricks} trick(s) · seen ${[...seen].join(",")}`);
      // (skip ahead to the 15th go: the last trick, dancing on two legs; with a picture of it)
      await page.evaluate(() => {
        const r = JSON.parse(localStorage.getItem("game.petPractice") || "{}");
        for (const key of Object.keys(r)) r[key] = 14;
        localStorage.setItem("game.petPractice", JSON.stringify(r));
      });
      for (let i = 0; i < 16 && (await page.evaluate(() => document.getElementById("toast")?.classList.contains("show"))); i++) await page.waitForTimeout(250);
      const kk = await dbg(page), pp2 = (await vg(page)).pet;
      const qx = kk.px - pp2[0], qz = kk.pz - pp2[2], ql = Math.hypot(qx, qz) || 1;
      await lookAt(page, [pp2[0] + (qx / ql) * 0.9 - (qz / ql) * 1.9, pp2[1] + 0.75, pp2[2] + (qz / ql) * 0.9 + (qx / ql) * 1.9], [pp2[0] + (qx / ql) * 0.35, pp2[1] + 0.4, pp2[2] + (qz / ql) * 0.35], 50);
      await page.waitForTimeout(300);
      await page.keyboard.press("Digit2");
      await page.waitForTimeout(620);
      await page.screenshot({ path: shot("pet-trick") });
      const tq = await vg(page);
      check(tq.petTrick === "beg" && tq.petTricks === 4 && (await hasToast(page, /Dance on two legs/)), "the 15th go: it learns the last trick, dancing on two legs", `${tq.petTrick} · ${tq.petTricks} tricks`);
      await freeCam(page);
    }
  }

  // ── someone sad (a little rain cloud over their head): a kind sticker cheers them up ──
  {
    await vg(page, "sad-now");
    const s0 = (await vg(page)).sad;
    let told = false, spot = null;
    if (s0) {
      for (const ang of [0, 1.57, 3.14, 4.71, 0.78, 2.36, 3.93, 5.5]) {
        const q = [s0.at[0] + Math.cos(ang) * 3.2, s0.at[1], s0.at[2] + Math.sin(ang) * 3.2];
        if (await page.evaluate(([h, t]) => window.__gameDebug().canWalk(h, t), [s0.at, q])) { spot = q; break; }
      }
      spot ??= [s0.at[0] + 3.2, s0.at[1], s0.at[2]];
      // (the picture first, from a little way off: before they say why, so nothing covers the cloud)
      const dx = spot[0] - s0.at[0], dz = spot[2] - s0.at[2], dl = Math.hypot(dx, dz) || 1;
      await warp(page, s0.at[0] + (dx / dl) * 8, s0.at[2] + (dz / dl) * 8, s0.at[1] + 0.4);
      for (let i = 0; i < 30 && (await page.evaluate(() => document.getElementById("toast")?.classList.contains("show"))); i++) await page.waitForTimeout(250);
      await lookAt(page, [s0.at[0] + (dx / dl) * 4.6 + (dz / dl) * 1.0, s0.at[1] + 2.0, s0.at[2] + (dz / dl) * 4.6 - (dx / dl) * 1.0], [s0.at[0], s0.at[1] + 1.9, s0.at[2]], 55);
      await page.waitForTimeout(700);
      await page.screenshot({ path: shot("sad") });
      const sadFace = (await vg(page)).villagers.find((x) => x.name === s0.name)?.face;
      check(sadFace === "sad", "their face is sad too", `${s0.name}: ${sadFace}`);
      await freeCam(page);
      await warp(page, spot[0], spot[2], spot[1] + 0.4);
      for (let i = 0; i < 12 && !told; i++) { await page.waitForTimeout(250); told = (await vg(page)).sad?.told ?? false; }
      const said = (await vg(page)).said.filter((x) => x.startsWith(`${s0.name}:`)).pop() ?? "";
      check(told && /😢/.test(said) && (await hasToast(page, /is feeling sad/)), "someone feels sad, and says why when the kid comes near", `${s0.name}: ${said}`);
      await press(page, "Digit6");
      await page.waitForTimeout(700);
      const s1 = await vg(page);
      const thanks = s1.said.filter((x) => x.startsWith(`${s0.name}:`)).pop() ?? "";
      check(!s1.sad && s1.cheeredUp >= 1 && s1.sadRainbow && /cheered me right up/.test(thanks) && (await hasToast(page, /You cheered .* up!/)),
        "a kind ❤️ cheers them up (the cloud turns into a rainbow)", `${thanks} · cheered up ${s1.cheeredUp}`);
      const gladFace = s1.villagers.find((x) => x.name === s0.name)?.face;
      check(gladFace === "happy", "and then it's a big smile", `${s0.name}: ${gladFace}`);
    } else check(false, "someone feels sad, and says why when the kid comes near", "(nobody could be sad here)");
  }

  // ── a nap: left standing a long while, the pet lies down to sleep (💤), and wakes when the kid moves ──
  {
    await vg(page, "idle-long");
    let napped = false;
    for (let i = 0; i < 70 && !napped; i++) { await page.waitForTimeout(150); napped = (await vg(page)).petAsleep; }
    const nv = await vg(page);
    if (napped) {
      const kk = await dbg(page), pq = nv.pet;
      const qx = kk.px - pq[0], qz = kk.pz - pq[2], ql = Math.hypot(qx, qz) || 1;
      await lookAt(page, [pq[0] + (qx / ql) * 0.8 - (qz / ql) * 2.0, pq[1] + 0.9, pq[2] + (qz / ql) * 0.8 + (qx / ql) * 2.0], [pq[0] + (qx / ql) * 0.3, pq[1] + 0.35, pq[2] + (qz / ql) * 0.3], 50);
      await page.waitForTimeout(700);
      await page.screenshot({ path: shot("pet-nap") });
      await freeCam(page);
    }
    check(napped && nv.napZ, "left standing a long while, the pet lies down for a nap (💤)", `${nv.petNap ? "lying down" : "awake"} · ${nv.petAsleep ? "asleep" : "-"} · 💤 ${nv.napZ}`);
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(450);
    await page.keyboard.up("KeyW");
    await page.waitForTimeout(300);
    const nw = await vg(page);
    check(!nw.petNap && !nw.napZ, "the pet wakes up as soon as the kid moves", `${nw.petNap ? "still napping" : "awake"}`);
  }

  // ── a parade: three villagers a short walk apart; 👉 by each in turn ──
  let best = null;
  for (const a of free) {
    const b = free.filter((x) => x !== a && Math.abs(x.home[1] - a.home[1]) < 1.5).sort((x, y) => dist2(x.home, a.home) - dist2(y.home, a.home))[0];
    if (!b) continue;
    const c = free.filter((x) => x !== a && x !== b && Math.abs(x.home[1] - b.home[1]) < 1.5).sort((x, y) => dist2(x.home, b.home) - dist2(y.home, b.home))[0];
    if (!c) continue;
    const len = dist2(a.home, b.home) + dist2(b.home, c.home);
    if (!best || len < best.len) best = { a, b, c, len };
  }
  check(!!best && best.len < 50, "three villagers who can come along live a short walk apart", best ? `${best.a.name}, ${best.b.name}, ${best.c.name}: ${best.len.toFixed(1)} m` : "");
  /** Walk the kid (in small steps) to 1.6 m short of a villager's spot. */
  const walkTo = async (to) => {
    const k = await dbg(page);
    // (to wherever they are now: usually home)
    const at = (await vg(page)).villagers.find((x) => x.name === to.name)?.at ?? to.home;
    to = { ...to, home: at };
    const dx = to.home[0] - k.px, dz = to.home[2] - k.pz, dl = Math.hypot(dx, dz);
    const n = Math.max(1, Math.ceil((dl - 1.6) / 1.5));
    for (let i = 1; i <= n; i++) {
      const f = ((dl - 1.6) * i) / n / dl;
      await warp(page, k.px + dx * f, k.pz + dz * f, Math.max(k.py, to.home[1]) + 0.4);
      await page.waitForTimeout(260);
    }
    await page.waitForTimeout(400);
  };
  if (best) {
    const b1 = best.b, b2 = best.c;
    const ax = best.b.home[0] - best.a.home[0], az = best.b.home[2] - best.a.home[2], al = Math.hypot(ax, az) || 1;
    await warp(page, best.a.home[0] + (ax / al) * 1.6, best.a.home[2] + (az / al) * 1.6, best.a.home[1] + 0.4);
    await page.waitForTimeout(800);
    await press(page, "Digit3");
    v = await vg(page);
    check(v.followers === 1 && (await hasToast(page, /is coming with you/)), "👉 Follow me! A villager comes along", `${v.followers} following · ${await lastToast(page)}`);
    await walkTo(b1);
    await press(page, "Digit3");
    await walkTo(b2);
    await press(page, "Digit3");
    await page.waitForTimeout(400);
    v = await vg(page);
    check(v.followers === 3, "more villagers join in", `${v.followers} following: ${v.walks.map((w) => `${w.name} ${w.mode} ${w.kid.toFixed(1)} m`).join(", ")}`);
    if (v.followers >= 3) check(await hasToast(page, /A parade!/), "three make a parade (Psalm 133:1)", await lastToast(page));

    // walk off: they follow along the kid's path, in a line
    const k0 = await dbg(page);
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(2600);
    await page.keyboard.up("KeyW");
    await page.waitForTimeout(1800);
    const k1 = await dbg(page);
    v = await vg(page);
    const moved = Math.hypot(k1.px - k0.px, k1.pz - k0.pz);
    const fol = v.walks.filter((w) => w.mode === "follow");
    const kids = fol.map((w) => w.kid.toFixed(1));
    check(moved > 5 && fol.length >= 2 && fol.every((w) => w.kid < 7.5 && dist2(w.at, w.home) > 3), "they walk behind the kid", `kid moved ${moved.toFixed(1)} m; behind by ${kids.join(", ")} m; from home ${fol.map((w) => dist2(w.at, w.home).toFixed(1)).join(", ")} m`);
    const apart = fol.every((a, i) => fol.every((b, j) => j <= i || dist2(a.at, b.at) > 0.7));
    check(apart, "two by two, not in a heap", fol.map((w) => w.at.map((x) => x.toFixed(1)).join(",")).join(" · "));
    // (the middle stays clear: nobody right behind the kid, where the camera looks along at them)
    const cam = v.cam;
    const kk = [k1.px, k1.py, k1.pz];
    if (cam) {
      const cx = cam[0] - kk[0], cz = cam[2] - kk[2], cl = Math.hypot(cx, cz) || 1;
      const inWay = fol.filter((w) => { const ax = w.at[0] - kk[0], az = w.at[2] - kk[2]; const along = (ax * cx + az * cz) / cl; const off = Math.abs(ax * cz - az * cx) / cl; return along > 0.5 && along < cl && off < 0.45; });
      check(inWay.length === 0, "nobody walks between the camera and the kid", inWay.map((w) => w.name).join(", "));
    }

    // a picture from in front and above, looking back along the parade (once the message has gone)
    await page.waitForTimeout(2500);
    const k = kk;
    const back = fol.length ? fol.reduce((a, b) => (a.kid > b.kid ? a : b)).at : [k[0], k[1], k[2] - 4];
    const ux = k[0] - back[0], uz = k[2] - back[2], ul = Math.hypot(ux, uz) || 1;
    await lookAt(page, [k[0] + (ux / ul) * 6.5 + (uz / ul) * 2.2, k[1] + 3.6, k[2] + (uz / ul) * 6.5 - (ux / ul) * 2.2], [(k[0] + back[0]) / 2, k[1] + 1.2, (k[2] + back[2]) / 2], 55);
    await press(page, "Digit1");
    await page.waitForTimeout(350);
    v = await vg(page);
    const waving = v.villagers.filter((n) => n.gesture === "wave").length;
    check(waving >= 1 && v.kidGesture === "wave", "👋 the kid waves, and the villagers wave back", `${waving} waving, the kid: ${v.kidGesture}`);
    await page.screenshot({ path: shot("parade") });

    // 💃 everyone dances: a dance party
    await press(page, "Digit7");
    await page.waitForTimeout(900);
    check(await hasToast(page, /dance party/i), "💃 three or more dancing make a dance party (Psalm 149:3)", await lastToast(page));
    await page.waitForTimeout(300);
    await page.screenshot({ path: shot("dance") });
    await freeCam(page);

    // ❤️ friends, once each
    await press(page, "Digit6");
    v = await vg(page);
    check(v.friends === 1 && (await hasToast(page, /friends now/)), "❤️ makes a friend (Proverbs 17:17)", `${v.friends} · ${await lastToast(page)}`);
    await press(page, "Digit6");
    v = await vg(page);
    check(v.friends === 1, "the same friend only counts once", `${v.friends}`);
    const tags = v.villagers.filter((x) => /❤️/.test(x.tag ?? "")).map((x) => x.tag);
    check(tags.length === 1, "a friend's name tag wears a heart", tags.join(", "));

    // 🙈 hide and seek with the friends following
    v = await vg(page);
    const use = await page.evaluate(() => window.__gameDebug().use ?? "");
    check(v.followers >= 2 && /Hide and seek/.test(use), "with friends following, there's 🙈 Hide and seek to play", `${v.followers} following, offered "${use}"`);
    const bank0 = (await dbg(page)).bank;
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(700);
    v = await vg(page);
    const dark = await page.evaluate(() => document.getElementById("seek-count")?.classList.contains("show") ?? false);
    check(v.seek?.phase === "count" && dark, "the kid shuts their eyes and counts (the screen goes dark)", JSON.stringify(v.seek && { phase: v.seek.phase, n: v.seek.hiders.length }));
    const c0 = await dbg(page);
    await page.keyboard.down("KeyW");
    await page.waitForTimeout(900);
    await page.keyboard.up("KeyW");
    const c1 = await dbg(page);
    check(Math.hypot(c1.px - c0.px, c1.pz - c0.pz) < 0.2, "no walking off while counting", `${Math.hypot(c1.px - c0.px, c1.pz - c0.pz).toFixed(2)} m`);
    await page.screenshot({ path: shot("counting") });
    const t0s = Date.now();
    while (Date.now() - t0s < 8000 && (await vg(page)).seek?.phase === "count") await page.waitForTimeout(200);
    await page.waitForTimeout(300);
    v = await vg(page);
    const hiders = v.seek?.hiders ?? [];
    check(v.seek?.phase === "seek" && (await hasToast(page, /Ready or not/)), "ready or not, here I come!", await lastToast(page));
    check(hiders.length >= 2 && hiders.every((h) => h.hidden && dist2(h.at, h.spot) < 0.3), "they're hiding out of sight, behind walls and houses", hiders.map((h) => `${h.name} ${h.hidden ? "hidden" : "IN SIGHT"} ${dist2(h.at, h.spot).toFixed(1)} m from the spot`).join(", "));
    if (hiders.length) {
      // two pictures: what the kid sees (just a wall), and round the back (there they are!)
      const h0 = hiders[0], kq = await dbg(page);
      const hx = h0.spot[0] - kq.px, hz = h0.spot[2] - kq.pz, hl = Math.hypot(hx, hz) || 1;
      await lookAt(page, [kq.px - (hx / hl) * 2.6 + (hz / hl) * 0.7, kq.py + 2.2, kq.pz - (hz / hl) * 2.6 - (hx / hl) * 0.7], [h0.spot[0], h0.spot[1] + 1.2, h0.spot[2]], 60);
      await page.waitForTimeout(300);
      await page.screenshot({ path: shot("hiding-kid") });
      await lookAt(page, [h0.spot[0] + (hx / hl) * 3.4 - (hz / hl) * 1.6, h0.spot[1] + 2.1, h0.spot[2] + (hz / hl) * 3.4 + (hx / hl) * 1.6], [h0.spot[0] - (hx / hl) * 0.8, h0.spot[1] + 1.1, h0.spot[2] - (hz / hl) * 0.8], 55);
      await page.waitForTimeout(300);
      await page.screenshot({ path: shot("hiding") });
      await freeCam(page);
    }
    // a while later the pet sniffs one out: it runs toward them
    if (hiders.length) {
      const p0 = (await vg(page)).pet;
      const near = [...hiders].sort((a, b) => dist2(a.spot, [kk[0], 0, kk[2]]) - dist2(b.spot, [kk[0], 0, kk[2]]));
      await vg(page, "sniff");
      await page.waitForTimeout(3500);
      v = await vg(page);
      const target = v.sniff ? [v.sniff.to[0], 0, v.sniff.to[1]] : near[0].spot;
      const before = dist2(p0, target), after = dist2(v.pet, target);
      check(!!v.sniff && (after < before - 2 || v.sniff.found) && (await hasToast(page, /Sniff, sniff/)), "🐾 the pet sniffs out someone hiding, and runs to them", `pet ${before.toFixed(1)} → ${after.toFixed(1)} m from them${v.sniff?.found ? " (there!)" : ""}`);
    }
    // find them one by one
    for (const h of hiders) {
      await warp(page, h.spot[0] + 1.4, h.spot[2], h.spot[1] + 0.4);
      await page.waitForTimeout(900);
    }
    await page.waitForTimeout(500);
    v = await vg(page);
    const bank1 = (await dbg(page)).bank;
    check(!v.seek && v.hideSeekWon === 1 && (await hasToast(page, /You found everyone!.*Matthew 7:7/)), "found everyone: Matthew 7:7", await lastToast(page));
    // (a hiding place can be right by something else that pays, such as the way out of the maze: +15)
    const extra = (await dbg(page)).toasts.some((t) => /\+15 coins/.test(t)) ? 15 : 0;
    check(bank1 - bank0 === 5 || bank1 - bank0 === 5 + extra, "and +5 play coins", `${bank0} → ${bank1}${extra ? " (with +15 found on the way)" : ""}`);
    check((await dbg(page)).toasts.some((t) => /You found .*more to find/.test(t)), "each one found is cheered", (await dbg(page)).toasts.filter((t) => /found/.test(t)).join(" | "));
    // and the villagers have heard about it (after hello, the next thing they say)
    await page.waitForTimeout(1200);
    let heard = "";
    for (let i = 0; i < 3 && !/hide and seek/.test(heard); i++) {
      await page.keyboard.press("KeyF");
      await page.waitForTimeout(500);
      heard = await page.evaluate(() => document.getElementById("dialog-text")?.textContent ?? "");
    }
    check(/hide and seek/.test(heard), "a villager has heard about the kid's hide and seek win", heard);

    // (the test hopped from hider to hider, which looks like a kid zooming off, so the friends found
    // first went home: gather the three again, walking, the way a kid would)
    await warp(page, best.a.home[0] + (ax / al) * 1.6, best.a.home[2] + (az / al) * 1.6, best.a.home[1] + 0.4);
    const tw = Date.now();
    // (neighbours out visiting don't count: just the three)
    const three = [best.a.name, b1.name, b2.name];
    // (a long way from a far hiding place takes a while, at a stroll)
    while (Date.now() - tw < 45000 && (await vg(page)).walks.some((w) => three.includes(w.name))) await page.waitForTimeout(500);
    await page.waitForTimeout(400);
    await press(page, "Digit3");
    await walkTo(b1);
    await press(page, "Digit3");
    await walkTo(b2);
    await press(page, "Digit3");
    await page.waitForTimeout(1200);
    {
      const g3 = await vg(page), k3 = await dbg(page);
      const where = three.map((nm) => { const x = g3.villagers.find((y) => y.name === nm); const w = g3.walks.find((y) => y.name === nm); return `${nm} ${w ? w.mode : "home"} ${x ? Math.hypot(x.at[0] - k3.px, x.at[2] - k3.pz).toFixed(1) : "?"} m${x?.gesture ? ` (${x.gesture})` : ""}`; });
      check(g3.followers === 3, "the three come along again for the next game", `${g3.followers} following · ${where.join(" · ")} · said ${g3.said.slice(-4).join(" | ")}`);
    }

    // 🙌 Copy me!: the game button takes turns, so after hide and seek it offers Copy me
    let cd = await dbg(page);
    check(cd.use === "Copy me", "after hide and seek, the button offers 🙌 Copy me", `offered "${cd.use}"`);
    const coins0 = cd.bank;
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(300);
    check(await hasToast(page, /Copy me! Watch/), "🙌 Copy me! starts: watch your friends and do the same", (await dbg(page)).toasts.filter((t) => /Copy me/.test(t))[0]);
    const KEY = { wave: "Digit1", star: "Digit2", yay: "Digit5", dance: "Digit7", jump: "Space" };
    let copied = 0, wrongTried = false, wrongOk = false, glow = null, pic = false, lastRound = -1, hopped = false;
    const leadersSeen = new Set();
    const tc = Date.now();
    while (Date.now() - tc < 45000) {
      const v = await vg(page);
      if (!v.copy) break;
      if ((v.copy.phase === "show" || v.copy.phase === "wait") && v.copy.round !== lastRound) {
        const lead = v.villagers.find((x) => x.name === v.copy.leaders[v.copy.round % v.copy.leaders.length]);
        if (lead) leadersSeen.add(lead.name);
        if (["star", "yay", "jump"].includes(v.copy.move) && !hopped && lead) {
          // (a happy hop: the leader's feet leave the ground)
          let top = 0;
          for (let i = 0; i < 6; i++) { const w = await vg(page); const l = w.villagers.find((x) => x.name === lead.name); top = Math.max(top, l.at[1] - lead.home[1]); await page.waitForTimeout(40); }
          hopped = top > 0.2 || hopped;
        }
        const toastUp = await page.evaluate(() => document.getElementById("toast")?.classList.contains("show"));
        if (!pic && lead && v.copy.round >= 3 && (!toastUp || v.copy.round >= 5)) {
          // a picture from the side: the leader doing the move, the kid watching
          const kq = await dbg(page);
          const dx = kq.px - lead.at[0], dz = kq.pz - lead.at[2], dl = Math.hypot(dx, dz) || 1;
          const mx = (kq.px + lead.at[0]) / 2, mz = (kq.pz + lead.at[2]) / 2;
          await lookAt(page, [mx - (dz / dl) * 4.6 + (dx / dl) * 1.4, kq.py + 2.1, mz + (dx / dl) * 4.6 + (dz / dl) * 1.4], [mx, kq.py + 1.1, mz], 55);
          await page.waitForTimeout(250);
          await page.screenshot({ path: shot("copy") });
          await freeCam(page);
          pic = true;
        }
        if (!wrongTried) {
          wrongTried = true;
          await page.keyboard.press(KEY[v.copy.move === "star" ? "wave" : "star"]);
          await page.waitForTimeout(250);
          const w = await vg(page);
          wrongOk = w.copy?.note === "try" && w.copy?.miss === 1;
          glow = w.copy?.hint;
        }
        await page.keyboard.press(KEY[v.copy.move]);
        await page.waitForTimeout(200);
        const r = await vg(page);
        if (!r.copy || r.copy.note === "yes") { copied++; lastRound = v.copy.round; }
        if (!r.copy) break;
      }
      await page.waitForTimeout(120);
    }
    check(wrongOk, "a wrong move gets a kind 🙂 Try again, and the right button glows", `glowing: ${glow}`);
    check(copied === 6, "the kid copies all six moves (a wave, a star, a cheer, a dance, a jump…)", `${copied} of 6`);
    check(leadersSeen.size >= 2, "the friends take turns to lead", [...leadersSeen].join(", "));
    check(hopped, "the friends do happy hops", String(hopped));
    await page.waitForTimeout(1500);
    cd = await dbg(page);
    check(await hasToast(page, /You copied 6 of 6 moves! \+3 .*Ephesians 5:1/), "six of six: Ephesians 5:1", cd.toasts.filter((t) => /copied/.test(t))[0]);
    check(cd.bank === coins0 + 3, "and +3 play coins", `${coins0} → ${cd.bank}`);
    check((await vg(page)).copyGames === 1 && !(await vg(page)).copy, "the game is over, and counted", JSON.stringify({ games: (await vg(page)).copyGames }));

    // 😆 Catch me!: the button's next game; the friends run off and the kid chases them
    await page.waitForTimeout(700);
    cd = await dbg(page);
    check(cd.use === "Catch me", "after Copy me, the button offers 😆 Catch me", `offered "${cd.use}"`);
    const coinsT = cd.bank, kt = [cd.px, cd.py, cd.pz];
    await page.keyboard.press("KeyE");
    await page.waitForTimeout(900);
    let tv = await vg(page);
    check(!!tv.tag && (await hasToast(page, /Catch me!.*running away/)), "😆 Catch me! starts", (await dbg(page)).toasts.filter((t) => /Catch me/.test(t))[0]);
    if (tv.tag) {
      // a picture: the friends running off (from behind the kid, a little above)
      const cx = tv.tag.runners.reduce((a, r) => a + r.at[0], 0) / tv.tag.runners.length;
      const cz = tv.tag.runners.reduce((a, r) => a + r.at[2], 0) / tv.tag.runners.length;
      const dx = cx - kt[0], dz = cz - kt[2], dl = Math.hypot(dx, dz) || 1;
      await lookAt(page, [kt[0] - (dx / dl) * 4.5, kt[1] + 3.4, kt[2] - (dz / dl) * 4.5], [(kt[0] + cx) / 2, kt[1] + 0.9, (kt[2] + cz) / 2], 55);
      await page.waitForTimeout(150);
      await page.screenshot({ path: shot("catch") });
      await freeCam(page);
      await page.waitForTimeout(700);
      tv = await vg(page);
      const off = tv.tag.runners.map((r) => dist2(r.at, kt));
      check(tv.tag.runners.every((r) => r.mode === "flee") && Math.min(...off) > 3.5, "the friends run away from the kid", off.map((x) => x.toFixed(1)).join(", ") + " m away");
      // chase the first one for a while: they get tired
      const first = tv.tag.runners[0].name;
      let tired = false;
      const tch = Date.now();
      while (Date.now() - tch < 9000 && !tired) {
        const q = await dbg(page), r = (await vg(page)).tag?.runners.find((x) => x.name === first);
        if (!r) break;
        const ex = r.at[0] - q.px, ez = r.at[2] - q.pz, el = Math.hypot(ex, ez) || 1;
        await warp(page, r.at[0] - (ex / el) * 2.4, r.at[2] - (ez / el) * 2.4, r.at[1] + 0.4);
        await page.waitForTimeout(350);
        tired = !!(await vg(page)).tag?.runners.find((x) => x.name === first)?.tired;
      }
      check(tired, "chased a while, they get tired (😮‍💨 Puff, puff!)", `${first} tired: ${tired}`);
      // and catch them all
      for (let i = 0; i < 12; i++) {
        const t2 = (await vg(page)).tag;
        const r = t2?.runners.find((x) => !x.caught);
        if (!r) break;
        await warp(page, r.at[0] + 0.5, r.at[2], r.at[1] + 0.4);
        await page.waitForTimeout(450);
      }
      await page.waitForTimeout(400);
      cd = await dbg(page);
      check(cd.toasts.some((t) => /You caught .*more to catch/.test(t)) || tv.tag.runners.length === 1, "each one caught is cheered", cd.toasts.filter((t) => /caught/.test(t)).join(" | "));
      check(cd.toasts.some((t) => /You caught everyone! \+3 .*1 Corinthians 9:24/.test(t)), "caught everyone: 1 Corinthians 9:24", cd.toasts.filter((t) => /everyone/.test(t)).slice(-1)[0]);
      // (+3, and maybe a coin picked up on the way round)
      check(cd.bank >= coinsT + 3 && cd.bank <= coinsT + 5 && (await vg(page)).tagGames === 1, "and +3 play coins (and counted)", `${coinsT} → ${cd.bank}`);
      // three games together (hide and seek, Copy me, Catch me): best friends
      await page.waitForTimeout(2800);
      const bf = await vg(page);
      const bfTags = bf.villagers.filter((x) => /💖/.test(x.tag ?? "")).map((x) => x.tag);
      check(bf.bestFriends.length >= 1 && (await hasToast(page, /best friends now! \+5 .*Proverbs 18:24/)), "three games together make 💖 best friends (Proverbs 18:24)", (await dbg(page)).toasts.filter((t) => /best friends/.test(t))[0]);
      check(bfTags.length === bf.bestFriends.length, "a best friend's name tag wears 💖", bfTags.join(", "));
    }

    // the Shine book shows what the kid has done
    await page.click("#hud-shine");
    await page.waitForTimeout(500);
    const stats = await page.evaluate(() => document.getElementById("shine-stats")?.innerText ?? "");
    check(/❤️\s*[1-3]\s*friends?/.test(stats) && /🙈\s*1\s*hide and seek/.test(stats) && /🙌\s*1\s*Copy me/.test(stats) && /😆\s*1\s*Catch me/.test(stats) && /💖\s*[1-3]\s*best friends?/.test(stats) && /🪔\s*0\/9/.test(stats), "the Shine book shows my adventures (friends, hide and seek, lamps…)", stats.replace(/\s+/g, " "));
    const myFriends = await page.evaluate(() => document.getElementById("shine-friends")?.innerText ?? "");
    check(/💖/.test(myFriends) && myFriends.split(/\n|💖|❤️/).filter((x) => x.trim()).length >= 3, "the Shine book lists my friends by name (best friends first)", myFriends.replace(/\n/g, " "));
    await page.screenshot({ path: shot("adventures") });
    await page.click("#shine-close");
    await page.waitForTimeout(400);

    // far away: they say bye and go home
    const kf = await dbg(page);
    await warp(page, kf.px + 40, kf.pz + 40, kf.py + 8);
    await page.waitForTimeout(1500);
    v = await vg(page);
    check(v.followers === 0, "when the kid goes far away the followers turn back", `${v.walks.map((w) => `${w.name} ${w.mode}`).join(", ")}`);
    const t0 = Date.now();
    const ours = [best.a.name, b1.name, b2.name];
    while (Date.now() - t0 < 20000 && (await vg(page)).walks.some((w) => ours.includes(w.name))) await page.waitForTimeout(500);
    await page.waitForTimeout(600);
    v = await vg(page);
    const home = v.villagers.filter((n) => [best.a.name, b1.name, b2.name].includes(n.name));
    check(!v.walks.some((w) => ours.includes(w.name)) && home.every((n) => !n.away && dist2(n.at, n.home) < 0.5), "and they're all home again", home.map((n) => `${n.name} ${dist2(n.at, n.home).toFixed(1)} m`).join(", "));
  }

  // ── 🆘 someone runs over with a hug and a heart ──
  {
    v = await vg(page, "hurt");
    const h0 = v.hearts;
    // (somewhere open, 8 m from a villager)
    let k = null;
    for (const n of v.villagers.filter((x) => x.can)) {
      for (const [ox, oz] of [[8, 0], [-8, 0], [0, 8], [0, -8]]) {
        await warp(page, n.home[0] + ox, n.home[2] + oz, n.home[1] + 0.5);
        await page.waitForTimeout(500);
        k = await dbg(page);
        if (Math.abs(Math.hypot(k.px - n.home[0], k.pz - n.home[2]) - 8) < 0.6 && Math.abs(k.py - n.home[1]) < 0.6) break;
        k = null;
      }
      if (k) break;
    }
    await page.evaluate(() => document.getElementById("dialog-text") && (document.getElementById("dialog-text").textContent = ""));
    await page.keyboard.press("Digit4");
    await page.waitForTimeout(150);
    v = await vg(page);
    const helper = v.walks.find((w) => w.mode === "help" || w.mode === "hug");
    check(!!helper && helper.path > 6, "🆘 Help! Someone runs over", helper ? `${helper.name}, ${helper.kid.toFixed(1)} m away, ${helper.mode}` : JSON.stringify(v.walks));
    const t0 = Date.now();
    while (Date.now() - t0 < 8000 && (await vg(page)).hearts === h0) await page.waitForTimeout(250);
    v = await vg(page);
    const said = await page.evaluate(() => document.getElementById("dialog-text")?.textContent ?? "");
    check(v.hearts === h0 + 1 && /all right/.test(said), "a pat on the shoulder, kind words and a heart", `hearts ${h0} → ${v.hearts} · ${said}`);
    check(await hasToast(page, /Galatians 6:2/), "the first time: Galatians 6:2", await lastToast(page));
    k = await dbg(page);
    const hw = v.walks[0];
    if (hw) {
      // (from above and to the side of the two of them)
      const hx = hw.at[0] - k.px, hz = hw.at[2] - k.pz, hl = Math.hypot(hx, hz) || 1;
      await lookAt(page, [k.px + hx / 2 - (hz / hl) * 4.5, k.py + 4, k.pz + hz / 2 + (hx / hl) * 4.5], [(k.px + hw.at[0]) / 2, k.py + 1, (k.pz + hw.at[2]) / 2], 50);
      await page.waitForTimeout(250);
      await page.screenshot({ path: shot("help") });
      await freeCam(page);
    }
  }

  // ── people at work stay at work ──
  {
    v = await vg(page);
    const busy = v.villagers.find((x) => !x.can && !v.villagers.some((o) => o !== x && dist2(o.home, x.home) < 9));
    if (busy) {
      await warp(page, busy.home[0] + 1.8, busy.home[2], busy.home[1] + 0.5);
      await page.waitForTimeout(900);
      await press(page, "Digit3");
      v = await vg(page);
      check(v.followers === 0 && !v.villagers.find((x) => x.name === busy.name).away, "a shopkeeper or job giver stays at work",
        `${busy.name} · ${v.followers} following: ${v.walks.filter((x) => x.mode === "follow").map((x) => x.name).join(", ") || "-"}`);
    } else console.log("(no worker standing on their own; skipped)");
  }

  // ── a phone, and the online sticker bar ──
  await ctx.close();
  {
    const { ctx: c2, page: p2 } = await open(9, { width: 390, height: 844 });
    const vv = await vg(p2);
    const a = vv.villagers.find((x) => x.can);
    // (a friend from before: they wave hello the first time the kid comes near)
    await p2.evaluate((name) => localStorage.setItem("game.friends", JSON.stringify([name])), a.name);
    await warp(p2, a.home[0] + 1.6, a.home[2], a.home[1] + 0.4);
    await p2.waitForTimeout(800);
    const g = await vg(p2);
    const hiText = g.said.filter((x) => x.startsWith(`${a.name}:`)).pop() ?? "";
    check(/(Hi|Hello|Good (morning|afternoon|evening)), [A-Z][a-z]+ [A-Z][a-z]+!/.test(hiText), "a friend says hello by the kid's nickname (and the time of day)", hiText || "(nothing said)");
    check(g.greeted.includes(a.name) && g.villagers.find((x) => x.name === a.name)?.gesture === "wave", "a friend from before waves hello", `${a.name}: greeted ${g.greeted.join(",")}, ${g.villagers.find((x) => x.name === a.name)?.gesture}`);
    // a friend tells the kid their favourite thing, and it goes on their card in the Shine book
    // (someone with a part in the story tells that first: the test tries a few friends in turn)
    {
      const pals = (await vg(p2)).villagers.filter((x) => x.can).slice(0, 5);
      await p2.evaluate((names) => localStorage.setItem("game.friends", JSON.stringify(names)), pals.map((x) => x.name));
      let fav = "", who = a;
      for (const x of pals) {
        who = x;
        const at = (await vg(p2)).villagers.find((y) => y.name === x.name)?.at ?? x.home;
        await warp(p2, at[0] + 1.2, at[2], at[1] + 0.4);
        await p2.waitForTimeout(500);
        for (let i = 0; i < 4 && !/I really love/.test(fav); i++) {
          await p2.keyboard.press("KeyF");
          await p2.waitForTimeout(450);
          fav = await p2.evaluate(() => document.getElementById("dialog-text")?.textContent ?? "");
        }
        if (/I really love/.test(fav)) break;
      }
      const fk = await vg(p2);
      await p2.evaluate(() => document.getElementById("hud-shine")?.click());
      await p2.waitForTimeout(400);
      await p2.evaluate((name) => [...document.querySelectorAll("#shine-friends button")].find((b) => b.textContent?.includes(name))?.click(), who.name);
      await p2.waitForTimeout(400);
      const cardText = await p2.evaluate(() => { const c = document.getElementById("shine-friend-card"); c?.scrollIntoView({ block: "center" }); return c && c.style.display !== "none" ? c.textContent ?? "" : ""; });
      const loves = (fav.match(/I really love (.+)!/) ?? [])[1] ?? "?";
      check(/I really love/.test(fav) && fk.favKnown.includes(who.name) && cardText.includes(`Loves ${loves}`) && /Lives on Adventure Island/.test(cardText),
        "a friend tells you their favourite thing, and it's on their card", `${who.name}: ${fav} · card: ${cardText}`);
      await p2.waitForTimeout(300);
      await p2.screenshot({ path: shot("friend-card") });
      await p2.evaluate(() => document.getElementById("shine-close")?.click());
      await p2.waitForTimeout(300);
      await p2.evaluate((name) => localStorage.setItem("game.friends", JSON.stringify([name])), a.name);
    }
    const btn = await p2.$$("#sticker-bar button");
    check(btn.length >= 7, "the sticker bar has all seven buttons on a phone", `${btn.length}`);
    if (btn.length >= 3) await btn[2].click();
    await p2.waitForTimeout(500);
    check((await vg(p2)).followers === 1, "tapping 👉 on a phone brings a villager along");
    // (and a best friend from before runs over from across the way, and comes along)
    const b = vv.villagers.find((x) => x.can && x.name !== a.name && dist2(x.home, a.home) > 25);
    let spot = null;
    for (const ang of b ? [0, 1.57, 3.14, 4.71, 0.78, 2.36, 3.93, 5.5] : []) {
      const x = b.home[0] + Math.cos(ang) * 12, z = b.home[2] + Math.sin(ang) * 12;
      if (await p2.evaluate(([h, t]) => window.__gameDebug().canWalk(h, t), [b.home, [x, b.home[1], z]])) { spot = [x, z]; break; }
    }
    if (!spot) console.log("(no open ground 12 m from a free villager: best friend check skipped)");
    else {
      // (first the one who came along goes home: the kid has zoomed off; then the best friend is planted)
      await warp(p2, spot[0] + 70, spot[1] + 70, b.home[1] + 4);
      await p2.waitForTimeout(1500);
      // (and they played Catch me together yesterday)
      const today = (await vg(p2)).day;
      await p2.evaluate(([name, day]) => {
        localStorage.setItem("game.bestFriends", JSON.stringify([name]));
        localStorage.setItem("game.friends", JSON.stringify([name]));
        localStorage.setItem("game.friendMemory", JSON.stringify({ [name]: { game: "tag", day: day - 1 } }));
      }, [b.name, today]);
      await warp(p2, spot[0], spot[1], b.home[1] + 0.5);
      let ran = false, hello = "";
      const tb = Date.now();
      while (Date.now() - tb < 12000) {
        const w = await vg(p2);
        ran = ran || w.walks.some((x) => x.name === b.name && x.mode === "follow");
        hello = await p2.evaluate(() => document.getElementById("dialog-text")?.textContent ?? "");
        if (/missed you/.test(hello)) break;
        await p2.waitForTimeout(300);
      }
      check(ran && /missed you/.test(hello), "a best friend runs over to say hello, and comes along", `${b.name}: ${ran ? "came running" : "stayed"} · ${hello}`);
      let memo = "";
      for (let i = 0; i < 20 && !memo; i++) { await p2.waitForTimeout(250); memo = (await vg(p2)).said.filter((x) => x.startsWith(`${b.name}:`) && /Remember our game/.test(x)).pop() ?? ""; }
      check(/Remember our game of Catch me yesterday/.test(memo), "a best friend remembers yesterday's game together", memo || "(nothing said)");
      // they picked some flowers for the kid (once a day): give them to someone, to make their day
      const fl = await vg(p2);
      check(fl.flowers && fl.kidBouquet && /flowers for you/.test(hello), "a best friend brings flowers, to give to someone else", `${fl.flowers ? "holding flowers" : "no flowers"} · ${hello}`);
      const c = fl.villagers.find((x) => x.can && !x.away && x.name !== b.name && x.name !== a.name && dist2(x.home, b.home) > 9);
      if (fl.flowers && c) {
        const c0 = (await dbg(p2)).bank;
        await warp(p2, c.home[0] + 1.4, c.home[2], c.home[1] + 0.4);
        await p2.waitForTimeout(700);
        await p2.keyboard.press("KeyF");
        await p2.waitForTimeout(600);
        const thanks = await p2.evaluate(() => document.getElementById("dialog-text")?.textContent ?? "");
        const after = await vg(p2), cb = after.villagers.find((x) => x.name === c.name);
        check(/Flowers[?] For me/.test(thanks) && !after.flowers && !after.kidBouquet && cb?.bouquet && (await dbg(p2)).bank - c0 >= 5 && (await hasToast(p2, /Ephesians 4:32/)), "giving the flowers makes their day (+5, Ephesians 4:32), and they hold them", `${c.name}: ${thanks} · ${cb?.bouquet ? "holding them" : "not holding"}`);
        for (let i = 0; i < 16 && (await p2.evaluate(() => document.getElementById("toast")?.classList.contains("show"))); i++) await p2.waitForTimeout(250);
        const kq = await dbg(p2);
        const ex = kq.px - cb.at[0], ez = kq.pz - cb.at[2], el = Math.hypot(ex, ez) || 1;
        const ux = ex / el, uz = ez / el; // (towards the kid)
        const vp = p2.viewportSize(); // (a landscape picture, then back to the phone)
        await p2.setViewportSize({ width: 1000, height: 640 });
        // a camera spot with nothing in the way: walkable ground from them to it, starting near the kid's side
        let cam = null;
        for (const off of [0.7, -0.7, 1.2, -1.2, 0.35, -0.35, 1.7, -1.7, 2.3, -2.3, 2.8, -2.8, Math.PI]) {
          const ang = Math.atan2(uz, ux) + off, q = [cb.at[0] + Math.cos(ang) * 2.5, cb.at[1], cb.at[2] + Math.sin(ang) * 2.5];
          if (await p2.evaluate(([a, b]) => window.__gameDebug().canWalk(a, b), [cb.at, q])) { cam = q; break; }
        }
        cam ??= [cb.at[0] + ux * 2.0 + uz * 0.9, cb.at[1], cb.at[2] + uz * 2.0 - ux * 0.9];
        await lookAt(p2, [cam[0], cam[1] + 1.8, cam[2]], [cb.at[0], cb.at[1] + 1.05, cb.at[2]], 50);
        await p2.waitForTimeout(600);
        await p2.screenshot({ path: shot("flowers") });
        if (vp) await p2.setViewportSize(vp);
        await freeCam(p2);
        // a thank-you letter is on its way (it comes a few minutes later: here, straight away)
        const lq = await vg(p2);
        await vg(p2, "letters-now");
        // (the note waits until no other message is showing)
        for (let i = 0; i < 100 && !(await hasToast(p2, /📬 (A letter from|\d+ letters for you)/)); i++) await p2.waitForTimeout(300);
        const pill = await p2.evaluate(() => { const b = document.getElementById("hud-mail"); return b && b.style.display !== "none" ? b.textContent : null; });
        await p2.evaluate(() => document.getElementById("hud-mail")?.click());
        await p2.waitForTimeout(500);
        const card = await p2.evaluate(() => (document.getElementById("sticker-book")?.style.display !== "none" ? document.getElementById("sticker-grid")?.textContent ?? "" : ""));
        const lq2 = await vg(p2);
        const told = await hasToast(p2, /📬/);
        check(lq.letters >= 1 && !!pill && card.includes(`From ${c.name}`) && /lovely flowers/.test(card) && /Proverbs 15:13/.test(card) && lq2.lettersUnread === 0 && told,
          "📬 a thank-you letter comes, and opens to read",
          `${lq.letters} on the way · pill ${pill} · from ${c.name}: ${card.includes(`From ${c.name}`)} · flowers ${/lovely flowers/.test(card)} · verse ${/Proverbs 15:13/.test(card)} · unread ${lq2.lettersUnread} · told ${told}${told ? "" : ` · last notes: ${(await dbg(p2)).toasts.slice(-3).map((t) => t.slice(0, 40)).join(" | ")}`}`);
        const vp2 = p2.viewportSize(); // (a landscape picture of the letters)
        await p2.setViewportSize({ width: 1000, height: 640 });
        await p2.waitForTimeout(600);
        await p2.screenshot({ path: shot("letters") });
        if (vp2) await p2.setViewportSize(vp2);
        // write back ❤️ to the newest letter: its writer says thank you next time
        const writer = await p2.evaluate(() => (document.querySelector(".letter-list li .from")?.textContent ?? "").replace(/^.*From /, ""));
        await p2.evaluate(() => document.querySelector(".letter-list li .reply button")?.click());
        await p2.waitForTimeout(400);
        const sent = await p2.evaluate(() => document.querySelector(".letter-list li .reply")?.textContent ?? "");
        const lr = await vg(p2);
        check(lr.lettersReplied === 1 && /You wrote back: ❤️/.test(sent) && (await hasToast(p2, new RegExp(`Your ❤️ is on its way to ${writer}`))), "write back to a letter with ❤️", `${writer} · ${sent}`);
        await p2.evaluate(() => document.getElementById("sticker-close")?.click());
        await p2.waitForTimeout(300);
        const wv = (await vg(p2)).villagers.find((x) => x.name === writer);
        let thankYou = "";
        if (wv) {
          await warp(p2, wv.at[0] + 1.1, wv.at[2], wv.at[1] + 0.4);
          await p2.waitForTimeout(600);
          // (a friend may say it as they wave hello; otherwise when the kid talks to them)
          for (let i = 0; i < 3 && !/I got your ❤️/.test(thankYou); i++) {
            thankYou = (await vg(p2)).said.filter((x) => x.startsWith(`${writer}:`) && /I got your/.test(x)).pop() ?? "";
            if (/I got your ❤️/.test(thankYou)) break;
            await p2.keyboard.press("KeyF");
            await p2.waitForTimeout(500);
            const dl = await p2.evaluate(() => document.getElementById("dialog-text")?.textContent ?? "");
            if (/I got your ❤️/.test(dl)) thankYou = dl;
          }
        }
        check(/I got your ❤️, [A-Z][a-z]+ [A-Z][a-z]+!/.test(thankYou) && (await vg(p2)).lettersThanked >= 1, "next time, they say thank you for it", `${writer}: ${thankYou || "(nothing)"}`);
      }
    }
    await p2.keyboard.down("KeyW");
    await p2.waitForTimeout(1500);
    await p2.keyboard.up("KeyW");
    await p2.waitForTimeout(1200);
    await p2.screenshot({ path: shot("phone") });
    await c2.close();
  }
} finally {
  check(errors.length === 0, "no errors", errors.slice(0, 3).join(" | "));
  console.log(fails ? `SHOTS-VILLAGE: ${fails} FAILED` : "SHOTS-VILLAGE OK");
  await browser.close();
  server.close();
  process.exit(fails ? 1 : 0);
}
