/**
 * profile.ts — the kid's look and name, plus kid-friendly settings (persisted locally).
 *
 * Names are never typed: they're built from two word lists and sent over the network as
 * indices, so nobody can put real names or unkind words above another kid's head.
 */

import type { KidPalette } from "./player";
import { storage } from "./storage";

export const OUTFITS: KidPalette[] = [
  { jacket: 0xff8c42, cap: 0xff4757, pants: 0x4a69bd },
  { jacket: 0x4ecbd9, cap: 0x4a69bd, pants: 0x6d5bd0 },
  { jacket: 0xff6b9d, cap: 0xb197fc, pants: 0x5cb8ff },
  { jacket: 0x7ed957, cap: 0xffd93d, pants: 0x8a5a33 },
  { jacket: 0xb197fc, cap: 0xff9ecf, pants: 0x4a3b6b },
  { jacket: 0xffd93d, cap: 0x5cb8ff, pants: 0x3fa34d },
];

/** Hat choices shown on the title screen; index matches makeHat() in player.ts. */
// (from 6 on they're Shine Level gifts and Treasure Shop treats: shine.ts)
// (the last one is "no hat at all", so a kid's hair shows: free for everyone, and first in the wardrobe)
export const HATS = ["🧢", "👑", "🐰", "🧙", "🌸", "🛡️", "👒", "🎀", "🌟", "🤠", "🌻", "⚓", "🎩", "🚫"];
export const NO_HAT = 13;

// the last one is alien green (the Moon's villagers wear it; kids can too)
export const SKINS = [0xffd9b3, 0xf2c39a, 0xd9a273, 0xb07a50, 0x7d5236, 0x8fe07a];

export const HAIR_COLORS = [0x5a3a22, 0x1b1b22, 0xe3b04b, 0xc4562a, 0x8a5a33, 0xff6b9d, 0x5cb8ff];
export const HAIR_STYLES = ["Short", "Long", "Buns", "Buzz", "Curly", "Pigtails", "Ponytail", "Bob"];
export const BODIES = ["👧", "👦"];
export const GLASSES = ["🚫", "👓", "🕶️", "❤️"];
export const CLOTHES = ["🧥", "👗", "🩳", "👖"];

/** Pets that follow you everywhere; index matches makePet() in pets.ts (0 = no pet). */
// (from 6 on they're Shine Level gifts and Treasure Shop treats: shine.ts)
export const PETS = ["🚫", "🐶", "🐱", "🐥", "🐲", "🐺", "🐑", "🦊", "🐰", "🦌", "🕊️", "🐴", "🐢", "🐧", "🦙"];

/** Sparkle trails (index matches trails.ts; 0 = none): all of them are gifts (shine.ts). */
export const TRAIL_COUNT = 8;

export const NAME_ADJ = [
  "Bouncy", "Happy", "Sunny", "Zippy", "Giggly", "Sparkly", "Brave", "Fluffy",
  "Speedy", "Jolly", "Cosmic", "Silly", "Wiggly", "Snuggly", "Super", "Twinkly",
];
export const NAME_ANIMAL = [
  "Panda", "Bunny", "Otter", "Kitten", "Puppy", "Dino", "Koala", "Penguin",
  "Fox", "Owl", "Duckling", "Hedgehog", "Dolphin", "Tiger", "Llama", "Unicorn",
];

export interface Profile {
  outfit: number;
  hat: number;
  skin: number;
  body: number;
  hair: number;
  hairColor: number;
  glasses: number;
  clothes: number;
  pet: number;
  name: [number, number];
  easy: boolean;
  /** Graphics: "auto" picks simple by itself on a slow device; "simple" is lighter for older tablets and school laptops. */
  graphics: "auto" | "uhd" | "best" | "simple";
  /** The sparkle trail behind the kid (0 = none). */
  trail: number;
}

const KEY = "profile";

export function randomName(): [number, number] {
  return [Math.floor(Math.random() * NAME_ADJ.length), Math.floor(Math.random() * NAME_ANIMAL.length)];
}

/** Clamp anything (local storage or a network message) to a valid name pair. */
export function safeName(v: unknown): [number, number] {
  const a = Array.isArray(v) ? v : [];
  const i = Number.isInteger(a[0]) ? (a[0] as number) : 0;
  const j = Number.isInteger(a[1]) ? (a[1] as number) : 0;
  return [Math.abs(i) % NAME_ADJ.length, Math.abs(j) % NAME_ANIMAL.length];
}

export function safeOutfit(v: unknown): number {
  return Number.isInteger(v) ? Math.abs(v as number) % OUTFITS.length : 0;
}

export function safeHat(v: unknown): number {
  return Number.isInteger(v) ? Math.abs(v as number) % HATS.length : 0;
}

export function safeSkin(v: unknown): number {
  return Number.isInteger(v) ? Math.abs(v as number) % SKINS.length : 0;
}

export function safePet(v: unknown): number {
  return Number.isInteger(v) ? Math.abs(v as number) % PETS.length : 0;
}

export function safeTrail(v: unknown): number {
  return Number.isInteger(v) ? Math.abs(v as number) % TRAIL_COUNT : 0;
}

/** Clamp any integer (local storage or a network message) into a list's range. */
export function pick(v: unknown, list: readonly unknown[]): number {
  return Number.isInteger(v) ? Math.abs(v as number) % list.length : 0;
}

/** What a kid looks like, as list indices (this is also what travels over the network). */
export interface Look {
  body: number; outfit: number; skin: number; hair: number; hairColor: number; glasses: number; clothes: number;
}

/** Any object (a profile, a network message, a villager) → a safe Look. */
export function safeLook(o: Partial<Record<keyof Look, unknown>>): Look {
  return {
    body: pick(o.body, BODIES),
    outfit: pick(o.outfit, OUTFITS), skin: pick(o.skin, SKINS), hair: pick(o.hair, HAIR_STYLES),
    hairColor: pick(o.hairColor, HAIR_COLORS), glasses: pick(o.glasses, GLASSES), clothes: pick(o.clothes, CLOTHES),
  };
}

/** The colors and shapes the Player model is built from. */
export function lookOf(l: Look): KidPalette {
  return {
    ...OUTFITS[l.outfit], skin: SKINS[l.skin], hair: HAIR_COLORS[l.hairColor], hairStyle: l.hair,
    glasses: l.glasses, style: l.clothes, body: l.body,
  };
}

export function nameText(n: [number, number]): string {
  return `${NAME_ADJ[n[0]]} ${NAME_ANIMAL[n[1]]}`;
}

/** How a brand-new kid may look (until they visit the wardrobe): one of these, so no two families start the same. */
const FIRST_LOOKS: Partial<Profile>[] = [
  { body: 0, skin: 3, hair: 6, hairColor: 1, clothes: 1, outfit: 2, hat: NO_HAT },
  { body: 1, skin: 1, hair: 0, hairColor: 4, clothes: 0, outfit: 1, hat: NO_HAT },
  { body: 0, skin: 1, hair: 5, hairColor: 2, clothes: 3, outfit: 2, hat: NO_HAT },
  { body: 1, skin: 4, hair: 4, hairColor: 1, clothes: 2, outfit: 0, hat: NO_HAT },
  { body: 0, skin: 0, hair: 1, hairColor: 3, clothes: 1, outfit: 1, hat: NO_HAT },
  { body: 1, skin: 2, hair: 0, hairColor: 1, clothes: 3, outfit: 5, hat: NO_HAT },
];

export function loadProfile(): Profile {
  // (the same look for a kid the moment they are made: it is saved with their name just below)
  const raw = storage.get<Partial<Profile> | null>(KEY, null) ?? FIRST_LOOKS[Math.floor(Math.random() * FIRST_LOOKS.length)];
  const p: Profile = {
    // (a new kid starts in teal: it stands out against every skin tone, where orange blended in)
    outfit: raw?.outfit === undefined ? 1 : safeOutfit(raw.outfit),
    hat: safeHat(raw?.hat),
    skin: safeSkin(raw?.skin),
    body: pick(raw?.body, BODIES),
    hair: pick(raw?.hair, HAIR_STYLES),
    hairColor: pick(raw?.hairColor, HAIR_COLORS),
    glasses: pick(raw?.glasses, GLASSES),
    clothes: pick(raw?.clothes, CLOTHES),
    pet: raw?.pet === undefined ? 1 : safePet(raw.pet), // everyone starts with a puppy
    name: raw?.name ? safeName(raw.name) : randomName(),
    easy: raw?.easy ?? true, // the youngest players shouldn't meet a game-over screen by default
    graphics: raw?.graphics === "uhd" || raw?.graphics === "best" || raw?.graphics === "simple" ? raw.graphics : "auto",
    trail: safeTrail(raw?.trail),
  };
  // a kid's made-up nickname is theirs from the first moment (before, it was only kept once they
  // changed something, so it could be a different one on the next visit)
  if (!raw?.name) storage.set(KEY, p);
  return p;
}

export function saveProfile(p: Profile): void {
  storage.set(KEY, p);
}

export function rerollName(p: Profile): void {
  p.name = randomName();
}
