/**
 * cloud.ts — keeping progress safe: a backup file, and (when the site is set up for it) a cloud
 * backup a grown-up turns on.
 *
 * Why: everything is saved on the device, so a lost tablet or cleared browser loses a child's
 * progress. The game still has no accounts.
 *
 *  - **Backup file:** a grown-up saves one file with everything, and can load it on any device.
 *  - **Cloud backup** (Google Firebase; off unless the site was built with a Firebase project, see
 *    FIREBASE.md, and off until a grown-up turns it on behind the sum): the device signs in
 *    without a name or e-mail (Firebase "anonymous" sign-in) and keeps one copy of the progress
 *    under a long random **family code**. On a new device, the grown-up types the code to bring it
 *    back. Whoever has the code can read and replace that copy, so it is 16 random letters and
 *    digits, and nothing in the copy says who the family is.
 *
 * What goes in a backup: each kid's made-up nickname (as numbers), look, pet and progress.
 * What never goes to the cloud: verses a grown-up typed, and a kid's painting. (They are in the
 * backup file, which stays in the grown-up's hands.)
 *
 * Plain web requests to Firebase's REST API: no library to download.
 */

const env = import.meta.env as Record<string, string | undefined>;
const API_KEY = env.VITE_FIREBASE_API_KEY ?? "";
const PROJECT = env.VITE_FIREBASE_PROJECT_ID ?? "";
const AUTH_URL = env.VITE_FIREBASE_AUTH_URL ?? "https://identitytoolkit.googleapis.com/v1/accounts:signUp";
const TOKEN_URL = env.VITE_FIREBASE_TOKEN_URL ?? "https://securetoken.googleapis.com/v1/token";
const STORE_URL = env.VITE_FIREBASE_STORE_URL ?? "https://firestore.googleapis.com/v1";

/** Kept on the device only, about the cloud backup itself (never inside a backup). */
const META = "game.cloud";
/** Never sent to the cloud. */
const PRIVATE = /^game\.(k\d\.)?(lesson|painting)$/;
const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // (no I, O, 0 or 1: easy to read out and copy)
const MAX_BYTES = 900_000;

interface Meta { on: boolean; code: string; refresh: string; at: number; hash: string }
const noMeta: Meta = { on: false, code: "", refresh: "", at: 0, hash: "" };

function meta(): Meta {
  try {
    const m = JSON.parse(localStorage.getItem(META) ?? "null") as Partial<Meta> | null;
    return m ? { ...noMeta, ...m } : { ...noMeta };
  } catch {
    return { ...noMeta };
  }
}
function saveMeta(m: Meta): void {
  try { localStorage.setItem(META, JSON.stringify(m)); } catch { /* storage unavailable */ }
}

/** Everything the game has saved on this device ("game.…"), as one object. */
function snapshot(forCloud: boolean): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith("game.") || k === META) continue;
      if (forCloud && PRIVATE.test(k)) continue;
      const v = localStorage.getItem(k);
      if (v !== null) out[k] = v;
    }
  } catch { /* storage unavailable */ }
  return out;
}

/** Put a backup's contents in place of what is saved here. Returns how many things were restored. */
function restore(data: unknown, keepPrivate: boolean): number {
  if (!data || typeof data !== "object") return 0;
  const entries = Object.entries(data as Record<string, unknown>).filter(([k, v]) => k.startsWith("game.") && k !== META && typeof v === "string" && (v as string).length < MAX_BYTES);
  if (!entries.length) return 0;
  try {
    const old: string[] = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("game.") && k !== META && !(keepPrivate && PRIVATE.test(k))) old.push(k); }
    for (const k of old) localStorage.removeItem(k);
    for (const [k, v] of entries) localStorage.setItem(k, v as string);
  } catch {
    return 0;
  }
  return entries.length;
}

function hashOf(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return `${s.length}:${(h >>> 0).toString(36)}`;
}

function newCode(): string {
  const r = new Uint8Array(16);
  crypto.getRandomValues(r);
  return Array.from(r, (b) => CODE_CHARS[b % CODE_CHARS.length]).join("");
}
/** "ABCD-EFGH-JKLM-NPQR" for reading; any spacing or case is accepted back. */
export function showCode(code: string): string {
  return code.replace(/(.{4})(?=.)/g, "$1-");
}
export function cleanCode(typed: string): string {
  const c = typed.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return c.length === 16 && [...c].every((ch) => CODE_CHARS.includes(ch)) ? c : "";
}

// ── the backup file ─────────────────────────────────────────────────────
/** The backup as text (a grown-up saves it as a file). */
export function backupText(): string {
  return JSON.stringify({ app: "shine-like-stars", v: 1, saved: new Date().toISOString(), data: snapshot(false) });
}
/** Load a backup file's text over what is saved here. Returns how many things came back (0 = not a backup). */
export function restoreText(text: string): number {
  try {
    const j = JSON.parse(text) as { app?: string; data?: unknown };
    return j?.app === "shine-like-stars" ? restore(j.data, false) : 0;
  } catch {
    return 0;
  }
}

// ── the cloud ───────────────────────────────────────────────────────────
export const cloud = {
  /** Was the site built with a Firebase project? (If not, there is only the backup file.) */
  get ready(): boolean { return !!API_KEY && !!PROJECT; },
  get on(): boolean { return this.ready && meta().on; },
  get code(): string { return meta().code; },
  /** When the last backup reached the cloud (ms; 0 = never). */
  get lastAt(): number { return meta().at; },

  /** Sign in without a name (once per device), and get a short-lived pass for the requests. */
  async pass(): Promise<string> {
    const m = meta();
    if (m.refresh) {
      const r = await fetch(`${TOKEN_URL}?key=${API_KEY}`, { method: "POST", headers: { "content-type": "application/x-www-form-urlencoded" }, body: `grant_type=refresh_token&refresh_token=${encodeURIComponent(m.refresh)}` });
      if (r.ok) { const j = await r.json() as { id_token?: string; refresh_token?: string }; if (j.id_token) { if (j.refresh_token && j.refresh_token !== m.refresh) saveMeta({ ...meta(), refresh: j.refresh_token }); return j.id_token; } }
    }
    const r = await fetch(`${AUTH_URL}?key=${API_KEY}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ returnSecureToken: true }) });
    if (!r.ok) throw new Error(`sign-in ${r.status}`);
    const j = await r.json() as { idToken?: string; refreshToken?: string };
    if (!j.idToken) throw new Error("sign-in");
    saveMeta({ ...meta(), refresh: j.refreshToken ?? "" });
    return j.idToken;
  },

  doc(code: string): string {
    return `${STORE_URL}/projects/${PROJECT}/databases/(default)/documents/families/${code}`;
  },

  /** A grown-up turns it on: make a family code and send the first copy. */
  async turnOn(): Promise<string> {
    if (!this.ready) throw new Error("not set up");
    const m = meta();
    const code = m.code || newCode();
    // (it only counts as on once the first copy has really arrived)
    saveMeta({ ...m, code });
    await this.push(true, false, true);
    saveMeta({ ...meta(), on: true });
    return code;
  },

  /** Stop backing up from this device (the cloud copy stays until deleted). */
  turnOff(): void {
    saveMeta({ ...meta(), on: false });
  },

  /** Send a copy, if anything changed since the last one (or `force`). Returns true if it was sent. */
  async push(force = false, keepalive = false, first = false): Promise<boolean> {
    const m = meta();
    if (!this.ready || !(m.on || first) || !m.code) return false;
    let text = JSON.stringify(snapshot(true));
    if (text.length > MAX_BYTES) return false;
    const hash = hashOf(text);
    if (!force && hash === m.hash) return false;
    const pass = await this.pass();
    const now = Date.now();
    const r = await fetch(this.doc(m.code), {
      method: "PATCH", keepalive,
      headers: { "content-type": "application/json", authorization: `Bearer ${pass}` },
      body: JSON.stringify({ fields: { v: { integerValue: "1" }, updated: { integerValue: String(now) }, data: { stringValue: text } } }),
    });
    text = "";
    if (!r.ok) throw new Error(`backup ${r.status}`);
    saveMeta({ ...meta(), at: now, hash });
    return true;
  },

  /** Bring a family's copy back onto this device (replaces what is saved here), and keep backing up to it. */
  async pull(code: string): Promise<number> {
    if (!this.ready) throw new Error("not set up");
    const pass = await this.pass();
    const r = await fetch(this.doc(code), { headers: { authorization: `Bearer ${pass}` } });
    if (r.status === 404) return 0;
    if (!r.ok) throw new Error(`restore ${r.status}`);
    const j = await r.json() as { fields?: { data?: { stringValue?: string } } };
    const text = j.fields?.data?.stringValue;
    if (!text) return 0;
    let data: unknown = null;
    try { data = JSON.parse(text); } catch { return 0; }
    const n = restore(data, true);
    if (n) saveMeta({ ...meta(), on: true, code, at: Date.now(), hash: hashOf(JSON.stringify(snapshot(true))) });
    return n;
  },

  /** Delete the cloud copy for good, and stop backing up. */
  async erase(): Promise<void> {
    const m = meta();
    if (!this.ready || !m.code) return;
    const pass = await this.pass();
    const r = await fetch(this.doc(m.code), { method: "DELETE", headers: { authorization: `Bearer ${pass}` } });
    if (!r.ok && r.status !== 404) throw new Error(`delete ${r.status}`);
    saveMeta({ ...noMeta, refresh: meta().refresh });
  },
};
