/**
 * storage.ts — localStorage persistence (high score/progress/settings).
 * Browser-local storage: doesn't sync across devices, and clearing browser data loses it — state this to the user on delivery.
 *
 * Up to four kids can share a device (kids.ts). Each has their own copy of everything saved here:
 * the first kid's keys are "game.<key>" (as they always were), the others' are "game.k1.<key>",
 * "game.k2.<key>", "game.k3.<key>". A few things belong to the device, not to a kid (the grown-up's
 * chosen verses, which kid is playing): those are always "game.<key>".
 */

export const MAX_KIDS = 4;
/** Saved once for the device, whoever is playing. */
const DEVICE_KEYS = new Set(["lesson", "activeKid", "gfxTop"]);

function readSlot(): number {
  try {
    const n = Number(localStorage.getItem("game.activeKid"));
    return Number.isInteger(n) && n > 0 && n < MAX_KIDS ? n : 0;
  } catch {
    return 0;
  }
}
/** Which kid is playing (0–3). It only changes with a reload: see kids.ts. */
const SLOT = readSlot();
const prefixOf = (slot: number) => (slot > 0 ? `game.k${slot}.` : "game.");
const full = (key: string, slot = SLOT) => (DEVICE_KEYS.has(key) ? "game." : prefixOf(slot)) + key;

export const storage = {
  /** The kid who is playing (0–3). */
  slot: SLOT,
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(full(key));
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  set<T>(key: string, value: T): void {
    try {
      localStorage.setItem(full(key), JSON.stringify(value));
    } catch {
      // fails silently when storage is full/in private mode, without affecting the game
    }
  },
  remove(key: string): void {
    try {
      localStorage.removeItem(full(key));
    } catch {
      // same as set(): storage unavailable is not a game error
    }
  },
  /** Read another kid's saved value (for the grown-ups' progress page). */
  peek<T>(slot: number, key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(full(key, slot));
      return raw === null ? fallback : (JSON.parse(raw) as T);
    } catch {
      return fallback;
    }
  },
  /** Does this kid have anything saved? */
  used(slot: number): boolean {
    try {
      return localStorage.getItem(prefixOf(slot) + "profile") !== null;
    } catch {
      return false;
    }
  },
  /** Make this kid the one who plays next (takes effect when the page reloads). */
  choose(slot: number): void {
    try {
      localStorage.setItem("game.activeKid", String(slot));
    } catch { /* storage unavailable */ }
  },
  /** Forget everything about a kid other than the first (their keys all start "game.k<n>."). */
  forget(slot: number): void {
    if (slot <= 0 || slot >= MAX_KIDS) return;
    try {
      const p = prefixOf(slot);
      const keys: string[] = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(p)) keys.push(k); }
      for (const k of keys) localStorage.removeItem(k);
    } catch { /* storage unavailable */ }
  },
};

export const highScore = {
  get: () => storage.get<number>("highScore", 0),
  set: (v: number) => storage.set("highScore", v),
};
