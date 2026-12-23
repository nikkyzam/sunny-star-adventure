/**
 * playtest-online-fun.mjs — friends online see what each other is doing (needs internet:
 * PeerJS's public signalling server brokers the WebRTC link).
 *   F1 a friend on the throne sits there (not in a car) with 👑 on their name tag
 *   F3 a friend riding a horse rides; F4 finishing something sends friends a cheer
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DIST = join(ROOT, process.env.DIST || "dist");
if (!existsSync(join(DIST, "index.html"))) { console.error("no dist — build first"); process.exit(1); }

const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".jpg": "image/jpeg", ".json": "application/json", ".mp3": "audio/mpeg", ".wasm": "application/wasm" };
const server = createServer(async (req, res) => {
  try {
    let raw = req.url.split("?")[0];
    if (raw === "/") raw = "/index.html";
    const file = resolve(DIST, "." + decodeURIComponent(raw));
    if (file !== DIST && !file.startsWith(DIST + sep)) { res.writeHead(403).end(); return; }
    const data = await readFile(file);
    res.writeHead(200, { "content-type": MIME[extname(file)] || "application/octet-stream" });
    res.end(data);
  } catch { res.writeHead(404).end(); }
});
await new Promise((r) => server.listen(0, r));
const port = server.address().port;

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--no-sandbox", "--disable-gpu-sandbox", "--use-gl=swiftshader"],
});

let failures = 0;
const check = (name, ok, detail = "") => {
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? " — " + detail : ""}`);
  if (!ok) failures++;
};


// (both kids start on the castle island: the guest goes wherever the host's room is)
async function kid(profile) {
  const ctx = await browser.newContext({ viewport: { width: 960, height: 600 } });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => { errors.push(String(e)); console.log("page error:", e.stack); });
  await page.addInitScript((p) => localStorage.setItem("game.profile", JSON.stringify(p)), profile);
  await page.goto(`http://127.0.0.1:${port}/?level=9&time=day&season=none`, { waitUntil: "load" });
  await page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 90000 });
  return { page, errors };
}
const dbg = (page) => page.evaluate(() => window.__gameDebug());
const text = (page, id) => page.evaluate((i) => document.getElementById(i)?.textContent ?? "", id);
const friend = async (page) => (await dbg(page)).friends[0] ?? {};
const until = (page, fn, arg) => page.waitForFunction(fn, arg, { timeout: 8000 }).then(() => true, () => false);

let skipped = "";
try {
  const host = await kid({ outfit: 0, name: [0, 0], skin: 1, body: 0, clothes: 0, hair: 1 });
  const guest = await kid({ outfit: 2, name: [3, 5], skin: 3, body: 1, clothes: 2, hair: 2 });
  await host.page.click("[data-action=online]");
  await host.page.click("[data-action=host]");
  const made = await host.page.waitForFunction(() => document.getElementById("hud-room")?.textContent?.includes("🌐"), null, { timeout: 45000 }).then(() => true, () => false);
  const code = (await text(host.page, "hud-room")).match(/🌐 (\w+)/)?.[1] ?? "";
  if (!made || !code) skipped = "couldn't reach the PeerJS server to make a room";
  else {
    await guest.page.click("[data-action=online]");
    await guest.page.fill("#join-code", code);
    await guest.page.click("[data-action=join]");
    const joined = await guest.page.waitForFunction(() => window.__gameDebug().state === "playing", null, { timeout: 60000 }).then(() => true, () => false);
    if (!joined) skipped = `the guest couldn't join (${await text(guest.page, "online-status")})`;
  }
  if (!skipped) {
    await until(guest.page, () => window.__gameDebug().remotes === 1);
    const lv = [(await dbg(host.page)).levelIdx, (await dbg(guest.page)).levelIdx];
    check("F0 both kids are on the castle island", lv[0] === lv[1] && lv[0] >= 0, lv.join(" / "));

    // the host sits on the throne
    const t = (await host.page.evaluate(() => window.__gameDebug().castleFun())).thrones[0];
    const fx = Math.sin(t.facing), fz = Math.cos(t.facing);
    await host.page.evaluate(([x, z]) => window.__gameDebug().warp(x, z, 3), [t.seat[0] + fx * 1.2, t.seat[2] + fz * 1.2]);
    await host.page.waitForTimeout(700);
    await host.page.keyboard.press("KeyE");
    await until(guest.page, () => window.__gameDebug().friends[0]?.act === "👑");
    let f = await friend(guest.page);
    check("F1 a friend on the throne is seen sitting there, with a 👑 on their name", f.act === "👑" && f.seated && !f.car, JSON.stringify(f));
    // a picture from the guest's side, looking at the host
    const hp = await dbg(host.page);
    await guest.page.evaluate(([x, y, z, fa]) => {
      window.__filmCam = (c) => { c.position.set(x + Math.sin(fa) * 3.2, y + 1.8, z + Math.cos(fa) * 3.2); c.lookAt(x, y + 0.9, z); };
    }, [hp.px, hp.py, hp.pz, t.facing]);
    await guest.page.waitForTimeout(600);
    await guest.page.screenshot({ path: join(ROOT, "verification-shots/99-online-friend-throne.png") });
    await guest.page.evaluate(() => { window.__filmCam = undefined; });
    await host.page.keyboard.press("KeyE"); // stand up
    await until(guest.page, () => window.__gameDebug().friends[0]?.act === "");
    f = await friend(guest.page);
    check("F2 standing up again: no icon, not sitting", f.act === "" && !f.seated && !f.car, JSON.stringify(f));

    // the host rides a horse
    await host.page.evaluate(() => window.__gameDebug().warp(-12.5, 28.5));
    await host.page.waitForTimeout(800);
    let mounted = false;
    for (let tries = 0; tries < 8 && !mounted; tries++) {
      const h = (await host.page.evaluate(() => window.__gameDebug().castleFun())).horse;
      if (h) await host.page.evaluate(([x, z]) => window.__gameDebug().warp(x + 1.2, z), [h[0], h[2]]);
      await host.page.waitForTimeout(300);
      await host.page.keyboard.press("KeyE");
      await host.page.waitForTimeout(500);
      mounted = (await dbg(host.page)).mounts.includes("animal");
    }
    await until(guest.page, () => /🐴|🫏|🦙/.test(window.__gameDebug().friends[0]?.act ?? ""));
    f = await friend(guest.page);
    check("F3 a friend riding a horse shows riding, not in a car", mounted && /🐴|🫏|🦙/.test(f.act) && !f.car, `mounted ${mounted} ${JSON.stringify(f)}`);
    await host.page.keyboard.press("KeyE");

    // the host finishes something: the guest sees a cheer
    await host.page.evaluate(() => window.__gameDebug().reward(10));
    await until(guest.page, () => window.__gameDebug().friends[0]?.cheered === true);
    check("F4 finishing something sends friends a cheer", (await friend(guest.page)).cheered === true);

    check("F5 no page errors", host.errors.length === 0 && guest.errors.length === 0, [...host.errors, ...guest.errors].join(" | "));
  }
} catch (e) {
  console.error(e);
  failures++;
} finally {
  await browser.close();
  server.close();
}
if (skipped) console.log(`SKIPPED (${skipped})`);
console.log(failures ? `PLAYTEST-ONLINE-FUN FAILED (${failures})` : "PLAYTEST-ONLINE-FUN OK");
process.exit(failures ? 1 : 0);
