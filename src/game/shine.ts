/**
 * shine.ts — Shine Levels: every coin a kid earns also fills their Shine bar, and spending coins
 * never empties it. Each new level brings a gift: a hat, a pet that follows them, or a sparkle
 * trail, with a verse about light. A few more treats wait in the Treasure Shop for coins.
 *
 * Kind to kids by design: no real money, no timers, nothing to lose by not playing, and the next
 * gift is always in sight. It all stays in this browser.
 */

import { storage } from "./storage";
import { HATS, PETS, NO_HAT } from "./profile";

export type GiftKind = "hat" | "pet" | "trail";

/** Sparkle trails behind the kid; index matches trails.ts (0 = none). */
export const TRAILS = ["🚫", "✨", "💖", "⭐", "🌈", "🌸", "🎵", "❄️"];

export interface Gift {
  kind: GiftKind;
  index: number;
  icon: string;
  name: string;
  /** Free at this Shine Level... */
  level?: number;
  /** ...or bought in the Treasure Shop for this many coins. */
  price?: number;
}

/** Everyone has these from the start: the first six hats and pets, and no trail. */
const BASE: Record<GiftKind, number> = { hat: 6, pet: 6, trail: 1 };

export const GIFTS: Gift[] = [
  { kind: "trail", index: 1, icon: "✨", name: "Sparkle trail", level: 2 },
  { kind: "pet", index: 6, icon: "🐑", name: "Little lamb", level: 3 },
  { kind: "hat", index: 6, icon: "👒", name: "Sun hat", level: 4 },
  { kind: "trail", index: 2, icon: "💖", name: "Heart trail", level: 5 },
  { kind: "pet", index: 7, icon: "🦊", name: "Fox", level: 6 },
  { kind: "hat", index: 7, icon: "🎀", name: "Big bow", level: 7 },
  { kind: "trail", index: 3, icon: "⭐", name: "Star trail", level: 8 },
  { kind: "pet", index: 8, icon: "🐰", name: "Bunny", level: 9 },
  { kind: "hat", index: 8, icon: "🌟", name: "Star crown", level: 10 },
  { kind: "trail", index: 4, icon: "🌈", name: "Rainbow trail", level: 11 },
  { kind: "pet", index: 9, icon: "🦌", name: "Fawn", level: 12 },
  { kind: "hat", index: 9, icon: "🤠", name: "Cowboy hat", level: 13 },
  { kind: "trail", index: 5, icon: "🌸", name: "Petal trail", level: 14 },
  { kind: "pet", index: 10, icon: "🕊️", name: "Dove", level: 15 },
  { kind: "pet", index: 11, icon: "🐴", name: "Pony", level: 16 },
  // the Treasure Shop
  { kind: "hat", index: 10, icon: "🌻", name: "Sunflower", price: 40 },
  { kind: "trail", index: 6, icon: "🎵", name: "Music trail", price: 50 },
  { kind: "hat", index: 11, icon: "⚓", name: "Sailor hat", price: 60 },
  { kind: "trail", index: 7, icon: "❄️", name: "Snow trail", price: 70 },
  { kind: "hat", index: 12, icon: "🎩", name: "Top hat", price: 80 },
  { kind: "pet", index: 12, icon: "🐢", name: "Turtle", price: 100 },
  { kind: "pet", index: 13, icon: "🐧", name: "Penguin", price: 120 },
  { kind: "pet", index: 14, icon: "🦙", name: "Alpaca", price: 150 },
];

const TITLES = [
  "Little Light", "Bright Spark", "Candle Glow", "Sunbeam", "Lamp on a Stand", "Morning Glow", "Rainbow Shine",
  "Twinkle Star", "Lighthouse", "Shining Star", "Golden Dawn", "City on a Hill", "Bright Lantern", "Starlight",
  "Sunrise", "Shine Like Stars",
];

/** A verse about light for each new level (KJV). */
export const LIGHT_VERSES = [
  "\"Let your light so shine before men, that they may see your good works, and glorify your Father which is in heaven.\" (Matthew 5:16)",
  "\"Ye are the light of the world. A city that is set on an hill cannot be hid.\" (Matthew 5:14)",
  "\"Thy word is a lamp unto my feet, and a light unto my path.\" (Psalm 119:105)",
  "\"The LORD is my light and my salvation; whom shall I fear?\" (Psalm 27:1)",
  "\"I am the light of the world: he that followeth me shall not walk in darkness, but shall have the light of life.\" (John 8:12)",
  "\"Arise, shine; for thy light is come, and the glory of the LORD is risen upon thee.\" (Isaiah 60:1)",
  "\"God is light, and in him is no darkness at all.\" (1 John 1:5)",
  "\"Walk as children of light.\" (Ephesians 5:8)",
  "\"The path of the just is as the shining light, that shineth more and more unto the perfect day.\" (Proverbs 4:18)",
  "\"And God said, Let there be light: and there was light.\" (Genesis 1:3)",
  "\"They that be wise shall shine as the brightness of the firmament; and they that turn many to righteousness as the stars for ever and ever.\" (Daniel 12:3)",
  "\"For thou wilt light my candle: the LORD my God will enlighten my darkness.\" (Psalm 18:28)",
  "\"Every good gift and every perfect gift is from above, and cometh down from the Father of lights.\" (James 1:17)",
  "\"Among whom ye shine as lights in the world.\" (Philippians 2:15)",
];

/** Shine needed to reach a level: 30 for level 2, then a little more each time (70, 120, 180...). */
export function shineFor(level: number): number {
  return level <= 1 ? 0 : 5 * (level - 1) * (level + 4);
}

export function levelOf(points: number): number {
  let l = 1;
  while (shineFor(l + 1) <= points) l++;
  return l;
}

export function titleOf(level: number): string {
  return level <= TITLES.length ? TITLES[level - 1] : `${TITLES[TITLES.length - 1]} ${"⭐".repeat(Math.min(5, level - TITLES.length))}`;
}

export function giftAt(level: number): Gift | undefined {
  return GIFTS.find((g) => g.level === level);
}

export interface LevelUp { level: number; title: string; gift: Gift | undefined; verse: string }

export class Shine {
  private pts: number;
  private bought: Set<string>;
  /** The level last celebrated (so a level is only celebrated once, even across visits). */
  private seen: number;
  /** True the first time Shine Levels are seen on this device (a kid who already had coins). */
  readonly fresh: boolean;

  constructor(bank: number) {
    const saved = storage.get<number | null>("shine", null);
    this.fresh = saved === null;
    // kids who were already playing start with the coins in their piggy bank
    this.pts = Math.max(0, Math.floor(Number(saved ?? bank) || 0));
    const b = storage.get<unknown>("shine.bought", []);
    this.bought = new Set(Array.isArray(b) ? b.filter((x): x is string => typeof x === "string") : []);
    this.seen = Math.floor(Number(storage.get<number>("shine.seen", levelOf(this.pts))) || 1);
    if (this.fresh) this.save();
  }

  get points(): number { return this.pts; }
  get level(): number { return levelOf(this.pts); }

  /** Where the bar is: shine into this level, shine this level needs, and the next gift. */
  progress(): { level: number; title: string; into: number; need: number; next: Gift | undefined } {
    const level = this.level;
    const base = shineFor(level), top = shineFor(level + 1);
    return {
      level, title: titleOf(level), into: this.pts - base, need: top - base,
      next: GIFTS.filter((g) => g.level && g.level > level).sort((a, b) => a.level! - b.level!)[0],
    };
  }

  /** Coins earned: add their shine. Returns the new levels reached (usually none, sometimes one). */
  add(n: number): LevelUp[] {
    if (!(n > 0)) return [];
    this.pts += Math.floor(n);
    const ups: LevelUp[] = [];
    while (this.seen < this.level) {
      this.seen++;
      ups.push({ level: this.seen, title: titleOf(this.seen), gift: giftAt(this.seen), verse: LIGHT_VERSES[(this.seen - 2) % LIGHT_VERSES.length] });
    }
    this.save();
    return ups;
  }

  gift(kind: GiftKind, index: number): Gift | undefined {
    return GIFTS.find((g) => g.kind === kind && g.index === index);
  }

  /** Can this kid wear (or bring along) this one? */
  has(kind: GiftKind, index: number): boolean {
    if (index < BASE[kind] || (kind === "hat" && index === NO_HAT)) return true;
    const g = this.gift(kind, index);
    if (!g) return false;
    if (g.level) return this.level >= g.level;
    return this.bought.has(`${kind}:${index}`);
  }

  /** A small badge for a locked one: "🔒5" (a Shine Level) or "◉60" (the shop). Null if it's theirs. */
  badge(kind: GiftKind, index: number): string | null {
    if (this.has(kind, index)) return null;
    const g = this.gift(kind, index);
    return g?.level ? `🔒${g.level}` : g?.price ? `◉${g.price}` : "🔒";
  }

  /** Mark a shop treat as bought (the caller takes the coins). */
  buy(kind: GiftKind, index: number): void {
    this.bought.add(`${kind}:${index}`);
    this.save();
  }

  private save(): void {
    storage.set("shine", this.pts);
    storage.set("shine.bought", [...this.bought]);
    storage.set("shine.seen", this.seen);
  }
}

/** The list each kind's choices come from (for labels in the book). */
export function choicesOf(kind: GiftKind): string[] {
  return kind === "hat" ? HATS : kind === "pet" ? PETS : TRAILS;
}
