/**
 * check-verses.mjs — every Bible quotation in the game must be King James wording (it is what families are
 * promised, and modern translations belong to their publishers). Finds each "quotation" that stands beside a
 * reference in src/ and public/, and stops at modern words. No browser: about a second. It is a safety net,
 * not a proofreader: somebody should still check the verses against a printed Bible.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const OLD = "Genesis|Exodus|Leviticus|Numbers|Deuteronomy|Joshua|Judges|Ruth|1 Samuel|2 Samuel|1 Kings|2 Kings|1 Chronicles|2 Chronicles|Ezra|Nehemiah|Esther|Job|Psalms?|Proverbs|Ecclesiastes|Song of Solomon|Isaiah|Jeremiah|Lamentations|Ezekiel|Daniel|Hosea|Joel|Amos|Obadiah|Jonah|Micah|Nahum|Habakkuk|Zephaniah|Haggai|Zechariah|Malachi";
const NEW = "Matthew|Mark|Luke|John|Acts|Romans|1 Corinthians|2 Corinthians|Galatians|Ephesians|Philippians|Colossians|1 Thessalonians|2 Thessalonians|1 Timothy|2 Timothy|Titus|Philemon|Hebrews|James|1 Peter|2 Peter|1 John|2 John|3 John|Jude|Revelation";
const files = (dir) => readdirSync(join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(join(dir, e.name)) : /\.(ts|tsx|html)$/.test(e.name) ? [join(dir, e.name)] : []));
const found = new Map();
for (const f of [...files("src"), ...files("public").filter((x) => x.endsWith(".html")), "index.html"]) {
  const t = readFileSync(join(ROOT, f), "utf8").replace(/\\"/g, '"').replace(/\\'/g, "'").replace(/&quot;/g, '"');
  const near = new RegExp(`["“]([^"“”\`\\n]{10,420}?)["”]\\s*[·(]?\\s*\\(?((?:${OLD}|${NEW}) \\d+:\\d+(?:[-–]\\d+)?a?)\\)?`, "g");
  for (const m of t.matchAll(near)) found.set(`${m[2]}|${m[1].trim()}`, f);
  for (const m of t.matchAll(/verse:\s*"([^"\n]+)",\s*ref:\s*"([^"]+)"/g)) found.set(`${m[2]}|${m[1]}`, f);
  for (const m of t.matchAll(/v\(\d+, "([^"]+)", "([^"]+)"\)/g)) found.set(`${m[1]}|${m[2]}`, f);
}
// words the King James Bible does not use, and "the Lord" where the Old Testament prints LORD
const MODERN = /\b(has|does|loves|gives|makes|says|feeds|blows|goes|knows|you will|you are|you have|don't|won't|isn't|people of all|courageous|eagles\.? wings|like stars|patience, kindness)\b/i;
let bad = 0;
for (const [key, f] of found) {
  const [ref, text] = key.split("|"), old = new RegExp(`^(${OLD}) `).test(ref);
  const why = MODERN.exec(text)?.[0] ?? (old && /\bthe Lord\b/.test(text) ? "the Lord (should be LORD)" : null);
  if (why) { bad++; console.log(`FAIL  ${f}: "${text}" (${ref}) — ${why}`); }
}
console.log(bad || found.size < 150 ? `\n${bad} FAILED of ${found.size}` : `PASS  ${found.size} quotations, all in King James wording\n\nALL PASSED`);
process.exit(bad || found.size < 150 ? 1 : 0);
