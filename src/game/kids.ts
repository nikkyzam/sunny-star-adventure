/**
 * kids.ts — the kids who share this device (up to four), and what a grown-up can see about each.
 *
 * No accounts and no real names: a kid is a made-up nickname ("Brave Fox"), a look, a pet and
 * their own saved progress (storage.ts keeps each kid's keys apart). Everything stays on the device.
 * Choosing another kid reloads the page, so the whole game starts again as that kid.
 */
import { storage, MAX_KIDS } from "./storage";
import { NAME_ADJ, NAME_ANIMAL, PETS, HATS, randomName, safeName } from "./profile";
import { levelOf } from "./shine";

export interface KidReport {
  slot: number;
  playing: boolean;
  name: string;
  pet: string;
  hat: string;
  shine: number;
  lamps: number;
  verses: string[];
  worlds: number;
  jobs: number;
  friends: number;
  bestFriends: number;
  kindDays: number;
  dailyStars: number;
  cheered: number;
  letters: number;
  streak: number;
  lastPlayed: string;
  minutes: number;
  coins: number;
  /** Creatures in their Creation Book, and gold medals from the party games. */
  creatures: number;
  gold: number;
}

const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const num = (v: unknown): number => Math.max(0, Math.floor(Number(v) || 0));

/** The kids on this device: the first is always there, the others once they have been made. */
export function kidSlots(): number[] {
  const out = [0];
  for (let s = 1; s < MAX_KIDS; s++) if (storage.used(s)) out.push(s);
  return out;
}

export function kidReport(slot: number): KidReport {
  const p = storage.peek<{ name?: unknown; pet?: unknown; hat?: unknown } | null>(slot, "profile", null);
  const n = p?.name ? safeName(p.name) : null;
  const pet = Number.isInteger(p?.pet) ? PETS[Math.abs(p!.pet as number) % PETS.length] : PETS[1];
  const story = storage.peek<{ lamps?: unknown } | null>(slot, "story", null);
  const daily = storage.peek<{ last?: string; streak?: number }>(slot, "daily", {});
  const chal = storage.peek<{ stars?: number; kinds?: number }>(slot, "dailyChallenge", {});
  const bank = num(storage.peek(slot, "bank", 0));
  return {
    slot,
    playing: slot === storage.slot,
    name: n ? `${NAME_ADJ[n[0]]} ${NAME_ANIMAL[n[1]]}` : "A new kid",
    pet: pet === "🚫" ? "" : pet,
    hat: (Number.isInteger(p?.hat) ? HATS[Math.abs(p!.hat as number) % HATS.length] : HATS[0]).replace("🚫", ""),
    shine: levelOf(num(storage.peek<number | null>(slot, "shine", null) ?? bank)),
    lamps: arr(story?.lamps).length,
    verses: arr(storage.peek(slot, "memorized", [])).filter((x): x is string => typeof x === "string"),
    worlds: 1 + arr(storage.peek(slot, "places", [])).length,
    jobs: num(storage.peek(slot, "jobsDone", 0)),
    friends: arr(storage.peek(slot, "friends", [])).length,
    bestFriends: arr(storage.peek(slot, "bestFriends", [])).length,
    kindDays: num(chal.kinds),
    dailyStars: num(chal.stars),
    cheered: num(storage.peek(slot, "cheeredUp", 0)),
    letters: arr(storage.peek(slot, "letters", [])).length,
    streak: num(daily.streak),
    lastPlayed: typeof daily.last === "string" ? daily.last : "",
    minutes: Math.round(num(storage.peek(slot, "playSecs", 0)) / 60),
    coins: bank,
    creatures: Object.values(storage.peek<Record<string, unknown>>(slot, "creation", {}) ?? {}).filter((v) => num(v) > 0).length,
    gold: num(storage.peek(slot, "sportsGold", 0)),
  };
}

/** Make a new kid (a fresh nickname and a clean start) and return their place, or -1 if full. */
export function addKid(): number {
  for (let s = 1; s < MAX_KIDS; s++) {
    if (storage.used(s)) continue;
    // (their nickname is not one another kid here already has)
    const taken = new Set(kidSlots().map((k) => kidReport(k).name));
    let name = randomName();
    for (let i = 0; i < 20 && taken.has(`${NAME_ADJ[name[0]]} ${NAME_ANIMAL[name[1]]}`); i++) name = randomName();
    try { localStorage.setItem(`game.k${s}.profile`, JSON.stringify({ name, outfit: s % 6, hair: s % 5, body: s % 2 })); } catch { return -1; }
    return s;
  }
  return -1;
}

/** Play as this kid from now on: the page starts again as them. */
export function switchKid(slot: number): void {
  storage.choose(slot);
  window.location.reload();
}

/** Forget a kid (never the first, never the one playing). */
export function removeKid(slot: number): boolean {
  if (slot <= 0 || slot === storage.slot) return false;
  storage.forget(slot);
  return true;
}

/** "1 h 20 min", "35 min", "under a minute". */
export function timeText(min: number): string {
  if (min < 1) return "under a minute";
  const h = Math.floor(min / 60), m = min % 60;
  return h ? `${h} h${m ? ` ${m} min` : ""}` : `${m} min`;
}
