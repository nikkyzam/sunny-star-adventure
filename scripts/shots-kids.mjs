/**
 * shots-kids.mjs — the kids who share a device, the grown-ups' progress page, and keeping progress safe:
 * a backup file, and the cloud backup (tested against a stand-in for Firebase that runs inside this
 * test: nothing leaves the computer). Pictures: 99-kids-*.png. DIST=dist-x to test another build.
 * The cloud half builds its own copy of the game (dist-cloud) pointed at the stand-in.
 */
import { chromium } from "playwright";
import { createServer } from "node:http";
import { readFile, rm } from "node:fs/promises";
import { execSync } from "node:child_process";
import { extname, join, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
function serve(dir) {
  const DIST = join(ROOT, dir);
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
  return new Promise((r) => server.listen(0, () => r(server)));
}
const browser = await chromium.launch({ args: ["--no-sandbox", "--use-angle=metal", "--enable-gpu"] });
const errors = [];
let fails = 0;
const check = (ok, what, info = "") => { console.log(`${ok ? "PASS" : "FAIL"}  ${what}${info ? " — " + info : ""}`); if (!ok) fails++; };
const shot = (name) => join(ROOT, `verification-shots/99-kids-${name}.png`);
const ready = (page) => page.waitForFunction(() => window.__GAME_READY__ === true, null, { timeout: 120000 });
const kidName = (page) => page.evaluate(() => document.getElementById("kid-name").textContent.replace(/^Hi, |!$/g, ""));
async function passGate(page) {
  const q = await page.textContent("#gate-question");
  const [a, b] = q.split("×").map((n) => Number(n.trim()));
  await page.fill("#gate-answer", String(a * b));
  await page.click("[data-action=gate-ok]");
}
async function openProgress(page) {
  await page.click("[data-action=progress]");
  await passGate(page);
  await page.waitForSelector("#ov-progress .kid-report");
}
const cards = (page) => page.evaluate(() => [...document.querySelectorAll("#progress-list .kid-report")].map((c) => ({ kid: c.dataset.kid, on: c.classList.contains("on"), text: c.innerText })));
const watch = (page) => { page.on("pageerror", (e) => errors.push(String(e.stack || e))); };

let site = null, cloudSite = null, fake = null;
try {
  // ══ kids and the progress page ══
  site = await serve(process.env.DIST ?? "dist");
  const url = `http://127.0.0.1:${site.address().port}/?time=day&season=none`;
  const ctx = await browser.newContext({ viewport: { width: 1100, height: 760 }, acceptDownloads: true });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(url, { waitUntil: "load" });
  await ready(page);
  const first = await kidName(page);
  // the first kid has done a few things
  await page.evaluate(() => { localStorage.setItem("game.jobsDone", "3"); localStorage.setItem("game.memorized", JSON.stringify(["John 3:16", "Psalm 23:1"])); localStorage.setItem("game.bank", "45"); localStorage.setItem("game.playSecs", "4380"); localStorage.setItem("game.friends", JSON.stringify(["Grandma Gigi"])); localStorage.setItem("game.lesson", JSON.stringify({ picks: [], own: [{ ref: "Test 1:1", text: "typed by a grown-up" }], family: false })); });
  await page.reload({ waitUntil: "load" });
  await ready(page);

  await page.click("[data-action=kids]");
  await page.waitForSelector("#ov-kids .kid-chip");
  let chips = await page.evaluate(() => [...document.querySelectorAll("#kids-list .kid-chip")].map((c) => ({ on: c.classList.contains("on"), text: c.innerText.replace(/\n/g, " · ") })));
  check(chips.length === 1 && chips[0].on && chips[0].text.includes(first) && /playing now/.test(chips[0].text), "Who's playing? shows the kid who is playing", chips[0]?.text);
  // a new kid: the page starts again as them, with a clean start
  await Promise.all([page.waitForEvent("load"), page.click("[data-action=kid-add]")]);
  await ready(page);
  const second = await kidName(page);
  const fresh = await page.evaluate(() => ({ active: localStorage.getItem("game.activeKid"), bank: localStorage.getItem("game.k1.bank"), firstBank: localStorage.getItem("game.bank") }));
  check(second !== first && fresh.active === "1" && fresh.firstBank === "45" && (fresh.bank === null || Number(fresh.bank) < 45), "a new kid gets their own nickname and a clean start (the first kid's things are untouched)", `${first} → ${second}`);
  await page.click("[data-action=kids]");
  await page.waitForSelector("#ov-kids .kid-chip");
  chips = await page.evaluate(() => [...document.querySelectorAll("#kids-list .kid-chip")].map((c) => ({ on: c.classList.contains("on"), text: c.innerText.replace(/\n/g, " · ") })));
  check(chips.length === 2 && !chips[0].on && chips[1].on && chips[0].text.includes(first) && chips[1].text.includes(second), "both kids are listed; the new one is playing", chips.map((c) => c.text).join(" | "));
  await page.screenshot({ path: shot("who") });
  await page.click("#ov-kids [data-action=back]");

  // the grown-ups' page (behind the sum): a card for each kid
  await openProgress(page);
  let cs = await cards(page);
  check(cs.length === 2 && cs[1].on && !cs[0].on, "the grown-ups' page has a card for each kid", `${cs.length} cards`);
  check(cs[0].text.includes(first) && /Time played: 1 h 13 min/.test(cs[0].text) && /from memory: 2/.test(cs[0].text) && /John 3:16, Psalm 23:1/.test(cs[0].text) && /jobs done: 3/.test(cs[0].text) && /Friends made: 1/.test(cs[0].text) && /45 play coins/.test(cs[0].text), "the first kid's card: time played, verses, jobs, friends, coins", cs[0].text.replace(/\n/g, " · ").slice(0, 220));
  check(cs[1].text.includes(second) && /playing now/.test(cs[1].text) && /from memory: 0/.test(cs[1].text) && /jobs done: 0/.test(cs[1].text), "the new kid's card starts at nothing", cs[1].text.replace(/\n/g, " · ").slice(0, 120));
  const hasCloud = await page.evaluate(() => !!document.getElementById("cloud-on") || !!document.getElementById("cloud-code"));
  const note = await page.textContent("#progress-note");
  check(!hasCloud && /Nothing is sent anywhere/.test(note), "without a Firebase project there is no cloud backup, and the page says nothing is sent");
  await page.screenshot({ path: shot("progress"), fullPage: false });

  // a backup file: save it, wipe the device, load it back
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#backup-save")]);
  const file = join(ROOT, "verification-shots/_kids-backup.json");
  await dl.saveAs(file);
  const saved = JSON.parse(await readFile(file, "utf8"));
  check(saved.app === "shine-like-stars" && saved.data["game.jobsDone"] === "3" && !!saved.data["game.k1.profile"] && /^shine-like-stars-backup-\d{4}-\d\d-\d\d\.json$/.test(dl.suggestedFilename()), "💾 Save a backup file: one file with every kid's progress", dl.suggestedFilename());
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: "load" });
  await ready(page);
  check((await kidName(page)) !== second && (await page.evaluate(() => localStorage.getItem("game.jobsDone"))) === null, "(the device is wiped: everything is gone)");
  await openProgress(page);
  await Promise.all([page.waitForEvent("load"), page.setInputFiles("#backup-file", file)]);
  await ready(page);
  const back = await page.evaluate(() => ({ jobs: localStorage.getItem("game.jobsDone"), active: localStorage.getItem("game.activeKid") }));
  check(back.jobs === "3" && back.active === "1" && (await kidName(page)) === second, "📂 Load a backup file: both kids and their progress are back", `${await kidName(page)} · jobs ${back.jobs}`);
  await rm(file, { force: true });

  // switch back to the first kid, then remove the second (two taps)
  await page.click("[data-action=kids]");
  await page.waitForSelector("#ov-kids .kid-chip");
  await Promise.all([page.waitForEvent("load"), page.click("#kids-list .kid-chip[data-kid='0']")]);
  await ready(page);
  check((await kidName(page)) === first, "tapping a kid plays as them", await kidName(page));
  await openProgress(page);
  await page.click(".kid-report[data-kid='1'] .kid-remove");
  const still = (await cards(page)).length;
  const warn = await page.textContent(".kid-report[data-kid='1'] .kid-remove");
  await page.click(".kid-report[data-kid='1'] .kid-remove");
  await page.waitForTimeout(200);
  cs = await cards(page);
  const gone = await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith("game.k1.")).length);
  check(still === 2 && /Tap again/.test(warn) && cs.length === 1 && gone === 0 && (await page.evaluate(() => !document.querySelector(".kid-report[data-kid='0'] .kid-remove"))), "removing a kid takes two taps, and the kid who is playing can't be removed", warn);
  await ctx.close();

  // ══ the cloud backup, against a stand-in for Firebase ══
  const docs = new Map();
  let signUps = 0, lastAuth = "";
  fake = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const cors = { "access-control-allow-origin": "*", "access-control-allow-headers": "content-type, authorization", "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS" };
      const send = (code, obj) => res.writeHead(code, { "content-type": "application/json", ...cors }).end(JSON.stringify(obj));
      if (req.method === "OPTIONS") return res.writeHead(204, cors).end();
      const path = req.url.split("?")[0];
      if (path === "/auth") { signUps++; return send(200, { idToken: "pass-" + signUps, refreshToken: "refresh-" + signUps }); }
      if (path === "/token") { const m = /refresh_token=([^&]+)/.exec(body); return m ? send(200, { id_token: "pass-" + decodeURIComponent(m[1]), refresh_token: decodeURIComponent(m[1]) }) : send(400, {}); }
      const m = /^\/store\/projects\/test-project\/databases\/\(default\)\/documents\/families\/([A-Z0-9]+)$/.exec(decodeURIComponent(path));
      if (!m) return send(404, {});
      lastAuth = req.headers.authorization ?? "";
      if (!/^Bearer pass-/.test(lastAuth)) return send(401, {});
      if (req.method === "PATCH") { docs.set(m[1], JSON.parse(body)); return send(200, {}); }
      if (req.method === "GET") return docs.has(m[1]) ? send(200, docs.get(m[1])) : send(404, {});
      if (req.method === "DELETE") { docs.delete(m[1]); return send(200, {}); }
      send(405, {});
    });
  });
  await new Promise((r) => fake.listen(0, r));
  const fp = fake.address().port;
  execSync("npx vite build --outDir dist-cloud", { cwd: ROOT, stdio: "ignore", env: { ...process.env, VITE_FIREBASE_API_KEY: "test-key", VITE_FIREBASE_PROJECT_ID: "test-project", VITE_FIREBASE_AUTH_URL: `http://127.0.0.1:${fp}/auth`, VITE_FIREBASE_TOKEN_URL: `http://127.0.0.1:${fp}/token`, VITE_FIREBASE_STORE_URL: `http://127.0.0.1:${fp}/store` } });
  cloudSite = await serve("dist-cloud");
  const curl = `http://127.0.0.1:${cloudSite.address().port}/?time=day&season=none`;
  const c1 = await browser.newContext({ viewport: { width: 1100, height: 760 } });
  const p1 = await c1.newPage();
  watch(p1);
  await p1.goto(curl, { waitUntil: "load" });
  await ready(p1);
  await p1.evaluate(() => { localStorage.setItem("game.jobsDone", "7"); localStorage.setItem("game.memorized", JSON.stringify(["John 3:16"])); localStorage.setItem("game.lesson", JSON.stringify({ picks: [], own: [{ ref: "Test 1:1", text: "typed by a grown-up" }], family: false })); localStorage.setItem("game.painting", JSON.stringify("a kid's painting")); });
  await p1.reload({ waitUntil: "load" });
  await ready(p1);
  const name1 = await kidName(p1);
  await openProgress(p1);
  check((await p1.evaluate(() => !!document.getElementById("cloud-on"))) && docs.size === 0 && signUps === 0, "with a Firebase project the cloud backup is offered, and it is off: nothing has been sent");
  await p1.screenshot({ path: shot("cloud-off") });
  await p1.click("#cloud-on");
  await p1.waitForSelector("#backup-code");
  const shown = await p1.textContent("#backup-code");
  const code = shown.replace(/-/g, "");
  const doc = docs.get(code);
  const sent = doc ? JSON.parse(doc.fields.data.stringValue) : {};
  check(/^[A-HJ-NP-Z2-9]{4}(-[A-HJ-NP-Z2-9]{4}){3}$/.test(shown) && docs.size === 1 && sent["game.jobsDone"] === "7" && signUps === 1, "a grown-up turns it on: a 16-character family code, and the first copy is in the cloud", shown);
  const keys = Object.keys(sent);
  check(!keys.includes("game.lesson") && !keys.includes("game.painting") && !keys.includes("game.cloud") && !doc.fields.data.stringValue.includes("typed by a grown-up") && !doc.fields.data.stringValue.includes("refresh-"), "verses a grown-up typed, the painting and the sign-in are never in the cloud copy", `${keys.length} things sent`);
  await p1.screenshot({ path: shot("cloud-on") });
  // more progress, then "Back up now"
  await p1.evaluate(() => localStorage.setItem("game.jobsDone", "9"));
  await p1.click("#cloud-now");
  await p1.waitForFunction(() => /Backed up/.test(document.getElementById("backup-status")?.textContent ?? ""));
  check(JSON.parse(docs.get(code).fields.data.stringValue)["game.jobsDone"] === "9" && signUps === 1, "☁️ Back up now sends the newer progress (the device signs in only once)");
  await c1.close();

  // a new device: bring it back with the code
  const c2 = await browser.newContext({ viewport: { width: 1100, height: 760 } });
  const p2 = await c2.newPage();
  watch(p2);
  await p2.goto(curl, { waitUntil: "load" });
  await ready(p2);
  await openProgress(p2);
  await p2.fill("#cloud-code", "not a code");
  await p2.click("#cloud-restore");
  const bad = await p2.textContent("#backup-status");
  await p2.fill("#cloud-code", "ABCD-EFGH-JKLM-NPQR");
  await p2.click("#cloud-restore");
  await p2.waitForFunction(() => /No backup was found/.test(document.getElementById("backup-status")?.textContent ?? ""));
  check(/doesn't look like a family code/.test(bad), "a wrong code is turned away kindly", bad);
  await p2.fill("#cloud-code", shown.toLowerCase().replace(/-/g, " "));
  await Promise.all([p2.waitForEvent("load"), p2.click("#cloud-restore")]);
  await ready(p2);
  const got = await p2.evaluate(() => ({ jobs: localStorage.getItem("game.jobsDone"), verses: localStorage.getItem("game.memorized") }));
  check(got.jobs === "9" && /John 3:16/.test(got.verses) && (await kidName(p2)) === name1, "on a new device, the family code brings the kid and their progress back", `${await kidName(p2)} · jobs ${got.jobs}`);
  await openProgress(p2);
  check((await p2.textContent("#backup-code")) === shown, "and that device now backs up to the same code");
  // delete the cloud copy (two taps): the device keeps its progress
  await p2.click("#cloud-delete");
  const before = docs.size;
  await p2.click("#cloud-delete");
  await p2.waitForFunction(() => /is deleted/.test(document.getElementById("backup-status")?.textContent ?? ""));
  check(before === 1 && docs.size === 0 && (await p2.evaluate(() => localStorage.getItem("game.jobsDone"))) === "9" && (await p2.evaluate(() => !!document.getElementById("cloud-on"))), "Delete the cloud copy takes two taps; the progress on the device stays");
  await c2.close();
  check(errors.length === 0, "no page errors", errors.slice(0, 2).join(" | "));
} catch (e) {
  console.log("FAIL  the test crashed — " + (e.stack || e));
  fails++;
} finally {
  await browser.close();
  site?.close(); cloudSite?.close(); fake?.close();
  await rm(join(ROOT, "dist-cloud"), { recursive: true, force: true });
}
console.log(fails ? `\n${fails} FAILED` : "\nALL PASSED");
process.exit(fails ? 1 : 0);
