/**
 * surprises.ts — something new on Adventure Island every day, made up by the game itself on this
 * device (nothing is downloaded, nothing is sent anywhere, no free text):
 *
 *  - **Today's challenge:** three things to do, mixed from the island's activities with their own
 *    numbers ("skip a stone 6 times", "catch a blue butterfly", "pour lemonade for 2 friends"…).
 *    Each one done is a little cheer and +5 coins; all three is +25 coins, a verse and a Daily Star.
 *  - **Today's surprise:** one special thing appears somewhere: a golden butterfly in the meadow, or
 *    a message in a bottle washed up on a beach.
 *
 * Everything comes from the date, so the whole day has the same challenge (two children on two
 * devices get the same one and can help each other), and it's new tomorrow. Progress is kept on
 * this device for the day.
 */
import { mulberry32 } from "./rng";
import { storage } from "./storage";

/** What happened in the game (boot.ts tells us). */
export type DailyEvent =
  | { e: "skip"; n: number }
  | { e: "golden" }
  | { e: "party"; games: string[] }
  | { e: "trail" }
  | { e: "derby" }
  | { e: "butterfly"; kind: string }
  | { e: "pool"; find: string }
  | { e: "boat" }
  | { e: "lemonade" }
  | { e: "fetch" }
  | { e: "hopscotch" }
  | { e: "crab" }
  | { e: "goal" }
  | { e: "pot" }
  | { e: "honey" }
  | { e: "eggs" }
  | { e: "goat" }
  | { e: "train" }
  | { e: "turtles" }
  | { e: "dolphins" }
  // (kind things, for today's kindness)
  | { e: "flowers" }
  | { e: "cheer" }
  | { e: "fav" }
  | { e: "trick" }
  | { e: "birthday" };

/** Today's kindness: one kind thing to do each day, beside the challenge (they take turns). */
export interface Kindness {
  id: "flowers" | "cheer" | "fav" | "trick" | "birthday";
  icon: string;
  /** On the card (with a hint how). */
  text: string;
  /** In the hello note. */
  short: string;
}
export const KINDNESSES: Kindness[] = [
  { id: "flowers", icon: "💐", text: "Give someone flowers (from the flower shop, or a best friend)", short: "Give someone flowers" },
  { id: "cheer", icon: "🌈", text: "Cheer up someone who feels sad (look for a little rain cloud)", short: "Cheer someone up" },
  { id: "fav", icon: "😊", text: "Find out what a friend loves (make a friend ❤️, then talk to them)", short: "Find out what a friend loves" },
  { id: "trick", icon: "🐾", text: "Practise a trick with your pet (say ⭐ when they're close)", short: "Practise a pet trick" },
  { id: "birthday", icon: "🎂", text: "Wish someone a happy birthday (look for the balloons)", short: "Wish someone a happy birthday" },
];
/** The day's kindness: the next in turn that can be done here. */
export function kindnessFor(day: number, can: (id: Kindness["id"]) => boolean): Kindness | null {
  for (let i = 0; i < KINDNESSES.length; i++) {
    const k = KINDNESSES[(day + i) % KINDNESSES.length];
    if (can(k.id)) return k;
  }
  return null;
}

export interface DailyTask {
  icon: string;
  text: string;
  /** The little story behind it (on the card). */
  why: string;
  /** How the story ends (when it's done). */
  yay: string;
  /** How many times (1 for one-off things). */
  need: number;
  have: number;
  /** Does this event count towards it? */
  counts: (ev: DailyEvent) => boolean;
}

type Maker = (r: () => number) => Omit<DailyTask, "have">;
const pickOf = <T,>(r: () => number, xs: readonly T[]) => xs[Math.floor(r() * xs.length) % xs.length];

/** The pool the challenge is mixed from: each makes a task with its own numbers. */
const MAKERS: { id: string; make: Maker }[] = [
  { id: "skip", make: (r) => { const n = pickOf(r, [3, 4, 5, 6]); return { icon: "🪨", text: `Skip a stone ${n} times in one throw`, why: `Captain Coral's best is ${n - 1} skips. Can you beat the captain?`, yay: "You beat Captain Coral's record!", need: 1, counts: (ev) => ev.e === "skip" && ev.n >= n }; } },
  { id: "golden", make: (r) => { const n = pickOf(r, [1, 2, 3]); return { icon: "🔥", text: n === 1 ? "Eat a golden marshmallow" : `Eat ${n} golden marshmallows`, why: "Keeper Kai says a golden marshmallow is the best supper for a storyteller.", yay: "Toasted to gold, just how Keeper Kai likes them!", need: n, counts: (ev) => ev.e === "golden" }; } },
  { id: "butterfly", make: (r) => { const k = pickOf(r, ["orange", "blue", "yellow"]); return { icon: "🦋", text: `Catch ${k === "orange" ? "an" : "a"} ${k} butterfly`, why: `Grandma Gigi is painting ${k === "orange" ? "an" : "a"} ${k} butterfly and wants to know just how it looks.`, yay: "Now Grandma Gigi knows how to paint it. (It flew off happily.)", need: 1, counts: (ev) => ev.e === "butterfly" && ev.kind === k }; } },
  { id: "pool", make: (r) => { const f = pickOf(r, ["crab", "starfish", "snail"]); const name = f === "snail" ? "sea snail" : f; return { icon: "🦀", text: `Find the ${name} in the rock pool`, why: `A little ${name} is playing hide and seek in the rock pool. It hopes you find it!`, yay: "Found you! It waved hello.", need: 1, counts: (ev) => ev.e === "pool" && ev.find === f }; } },
  { id: "boat", make: () => ({ icon: "⛵", text: "Sail a paper boat to the flag", why: "A paper boat is carrying a tiny thank-you note across the pond.", yay: "The note got there safe and dry!", need: 1, counts: (ev) => ev.e === "boat" }) },
  { id: "lemonade", make: (r) => { const n = pickOf(r, [1, 2, 3]); return { icon: "🍋", text: n === 1 ? "Pour lemonade for a friend" : `Pour lemonade for ${n} friends`, why: "It's a warm day, and a cool drink is a kind thing to share.", yay: "Cool drinks for warm friends. That was kind!", need: n, counts: (ev) => ev.e === "lemonade" }; } },
  { id: "fetch", make: (r) => { const n = pickOf(r, [2, 3, 4]); return { icon: "🐶", text: `Play fetch ${n} times`, why: "Your pet has waited all morning to play with you.", yay: "That is one happy pet!", need: n, counts: (ev) => ev.e === "fetch" }; } },
  { id: "hopscotch", make: () => ({ icon: "🔢", text: "Hop all the way up the hopscotch", why: "The island children chalked a hopscotch just for you.", yay: "All the way up, without a wobble!", need: 1, counts: (ev) => ev.e === "hopscotch" }) },
  { id: "crab", make: () => ({ icon: "🦀", text: "Make a crab scuttle sideways", why: "The rock-pool crab is shy, but a gentle visit makes it do its funny sideways dance.", yay: "What a dance! The crab feels brave now.", need: 1, counts: (ev) => ev.e === "crab" }) },
  { id: "pot", make: () => ({ icon: "🏺", text: "Make a pot on the potter's wheel", why: "The potter needs one more pot for the market shelf.", yay: "Your pot has pride of place on the shelf!", need: 1, counts: (ev) => ev.e === "pot" }) },
  { id: "honey", make: () => ({ icon: "🍯", text: "Collect a jar of honey from the beehive", why: "The bees have been busy, and Grandma Gigi would love honey on her toast.", yay: "Sweet! Honey toast for Grandma Gigi.", need: 1, counts: (ev) => ev.e === "honey" }) },
  { id: "eggs", make: () => ({ icon: "🥚", text: "Find 3 eggs in the hen yard", why: "The hens have hidden their eggs again, and Farmer Fern wants to make pancakes.", yay: "Pancakes for breakfast at Farmer Fern's!", need: 1, counts: (ev) => ev.e === "eggs" }) },
  { id: "train", make: () => ({ icon: "🚂", text: "Ride the train to the other station", why: "The engine driver has an empty seat, and a whistle that wants blowing.", yay: "Toot toot! What a ride over the sea.", need: 1, counts: (ev) => ev.e === "train" }) },
  { id: "turtles", make: () => ({ icon: "🐢", text: "Help the baby turtles reach the sea", why: "The baby turtles are hatching, and they need a friend on their way to the sea.", yay: "Every little turtle is swimming in the big blue sea.", need: 1, counts: (ev) => ev.e === "turtles" }) },
  { id: "goat", make: () => ({ icon: "🐐", text: "Feed, brush and play with Poppy the goat", why: "Poppy the goat feels a bit lonely today.", yay: "Poppy isn't lonely any more.", need: 1, counts: (ev) => ev.e === "goat" }) },
  { id: "party", make: (r) => { const [g, name, icon] = pickOf(r, [["sack", "the Sack Race", "🥔"], ["egg", "Egg and Spoon", "🥚"], ["mats", "Colour Mats", "🌈"], ["sheep", "the Lost Sheep", "🐑"], ["lamp", "Pass the Lamp", "🪔"]] as const); return { icon, text: `Play ${name} at the Sports Field`, why: `Zoe, Dan and Hana are setting up ${name}, and they need one more player.`, yay: "What a game! They hope you'll come again.", need: 1, counts: (ev) => ev.e === "party" && ev.games.includes(g) }; } },
  { id: "trail", make: () => ({ icon: "🌟", text: "Play the Star Trail at the Sports Field", why: "The great star on the hill is shining, and somebody has to hop up and say hello.", yay: "Up the hill, tile by tile, all the way to the star!", need: 1, counts: (ev) => ev.e === "trail" }) },
  { id: "goal", make: (r) => { const n = pickOf(r, [1, 2]); return { icon: "⚽", text: n === 1 ? "Score a goal" : `Score ${n} goals`, why: "The village team needs a goal to win the cup!", yay: "GOAL! The whole village cheered.", need: n, counts: (ev) => ev.e === "goal" }; } },
];

export type SurpriseKind = "golden-butterfly" | "bottle";

/** The kind notes a bottle might hold (from "a friend across the sea"), each with a KJV verse. */
export const BOTTLE_NOTES: { note: string; verse: string; ref: string }[] = [
  { note: "Hello, friend! I'm sending this across the big blue sea to say: God made you, and you are loved.", verse: "I will praise thee; for I am fearfully and wonderfully made", ref: "Psalm 139:14" },
  { note: "Ahoy! I hope the sun is shining where you are. Be kind to someone today!", verse: "Be ye kind one to another", ref: "Ephesians 4:32" },
  { note: "Hi there! I counted the waves today and lost count. God knows every one of them, and every one of us.", verse: "He telleth the number of the stars; he calleth them all by their names.", ref: "Psalm 147:4" },
  { note: "Greetings from far away! If you ever feel small, remember the One who made the whole ocean is with you.", verse: "I am with thee, and will keep thee in all places whither thou goest", ref: "Genesis 28:15" },
  { note: "Hello! Today I shared my snack with a friend and it made us both happy. Try it!", verse: "It is more blessed to give than to receive.", ref: "Acts 20:35" },
  { note: "Hi friend! Did you know God made the starfish AND the stars? He thinks of everything!", verse: "All things were made by him", ref: "John 1:3" },
];

/** The beaches a bottle can wash up on (Adventure Island: x, z just above the water line). */
export const BOTTLE_BEACHES: [number, number][] = [[33.2, -10], [31.5, -30.5], [3, 12.2], [-31, -28], [20.8, 9.5]];

export interface DailyPlan {
  day: number;
  tasks: DailyTask[];
  surprise: SurpriseKind;
  /** For a bottle: which beach, which note. */
  beach: number;
  note: number;
}

/** The day number (days since 1970, local time); `?day=N` picks one (for tests). */
export function today(now = new Date()): number {
  try {
    const q = new URLSearchParams(location.search).get("day");
    if (q !== null && /^\d+$/.test(q)) return Number(q);
  } catch { /* no location */ }
  return Math.floor(new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() / 86400000);
}

/** Mix today's challenge and surprise from the date. */
export function planFor(day: number): DailyPlan {
  const r = mulberry32(day * 2654435761 + 1234567);
  const pool = MAKERS.slice();
  const tasks: DailyTask[] = [];
  // three different activities (the two rock-pool ones don't both come on one day)
  while (tasks.length < 3 && pool.length) {
    const i = Math.floor(r() * pool.length) % pool.length;
    const m = pool.splice(i, 1)[0];
    if (m.id === "crab" || m.id === "pool") for (let k = pool.length - 1; k >= 0; k--) if (pool[k].id === "crab" || pool[k].id === "pool") pool.splice(k, 1);
    tasks.push({ ...m.make(r), have: 0 });
  }
  // the surprises take turns, so it's never the same one two days running
  r();
  const surprise: SurpriseKind = day % 2 === 0 ? "bottle" : "golden-butterfly";
  return { day, tasks, surprise, beach: Math.floor(r() * BOTTLE_BEACHES.length), note: Math.floor(r() * BOTTLE_NOTES.length) };
}

interface Saved { day: number; have: number[]; complete: boolean; surprise: boolean; stars: number; kind?: boolean; kinds?: number }

/** Today's challenge and surprise, and how far along they are (kept on this device for the day). */
export class Daily {
  readonly plan: DailyPlan;
  readonly kindness: Kindness | null;
  private saved: Saved;

  constructor(day = today(), can: (id: Kindness["id"]) => boolean = () => true) {
    this.plan = planFor(day);
    this.kindness = kindnessFor(day, can);
    const s = storage.get<Saved>("dailyChallenge", { day: -1, have: [], complete: false, surprise: false, stars: 0 });
    this.saved = s.day === day ? s : { day, have: [0, 0, 0], complete: false, surprise: false, stars: s.stars ?? 0, kinds: s.kinds ?? 0 };
    this.plan.tasks.forEach((t, i) => { t.have = Math.min(t.need, this.saved.have[i] ?? 0); });
  }

  get tasks(): DailyTask[] { return this.plan.tasks; }
  get done(): number { return this.plan.tasks.filter((t) => t.have >= t.need).length; }
  get complete(): boolean { return this.saved.complete; }
  /** Days with every challenge done (all time, on this device). */
  get stars(): number { return this.saved.stars; }
  /** Today's surprise has been found. */
  get surpriseFound(): boolean { return this.saved.surprise; }
  /** Today's kindness is done. */
  get kindDone(): boolean { return !!this.saved.kind; }
  /** Days with the kindness done (all time, on this device). */
  get kindDays(): number { return this.saved.kinds ?? 0; }

  /**
   * Something happened: which tasks it finished just now, and whether that finished the whole
   * challenge.
   */
  note(ev: DailyEvent): { finished: DailyTask[]; all: boolean; kind: boolean } {
    const finished: DailyTask[] = [];
    for (const t of this.plan.tasks) {
      if (t.have >= t.need || !t.counts(ev)) continue;
      t.have++;
      if (t.have >= t.need) finished.push(t);
    }
    let all = false, kind = false;
    if (this.kindness && !this.saved.kind && ev.e === this.kindness.id) {
      this.saved.kind = true;
      this.saved.kinds = (this.saved.kinds ?? 0) + 1;
      kind = true;
    }
    if (finished.length || kind || this.plan.tasks.some((t) => t.have > 0)) {
      if (!this.saved.complete && this.done === this.plan.tasks.length) {
        this.saved.complete = true;
        this.saved.stars++;
        all = true;
      }
      this.save();
    }
    return { finished, all, kind };
  }

  foundSurprise(): void {
    this.saved.surprise = true;
    this.save();
  }

  private save(): void {
    this.saved.have = this.plan.tasks.map((t) => t.have);
    storage.set("dailyChallenge", this.saved);
  }

  /** The list for the challenge card. */
  card(): { icon: string; text: string; why: string; yay: string; need: number; have: number }[] {
    return this.plan.tasks.map((t) => ({ icon: t.icon, text: t.text, why: t.why, yay: t.yay, need: t.need, have: t.have }));
  }

  /** The surprise, in a line for the card. */
  surpriseLine(): string {
    if (this.plan.surprise === "golden-butterfly") return this.saved.surprise ? "✨ You caught today's golden butterfly!" : "✨ Today's surprise: a golden butterfly is visiting the butterfly meadow!";
    return this.saved.surprise ? "✉️ You found today's message in a bottle!" : "✉️ Today's surprise: a message in a bottle has washed up on a beach somewhere…";
  }
}
