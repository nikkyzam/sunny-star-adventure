/**
 * creation.ts — the Creation Book: the creatures of the game, to find and get to know.
 * "But ask now the beasts, and they shall teach thee; and the fowls of the air, and they shall tell thee."
 * (Job 12:7)
 *
 * For each creature there are up to three small things, in any order and with no clock:
 *   👀 meet it        come close enough to see it
 *   🤫 watch it       stand still nearby for a few seconds, quietly: it teaches you its secret (a true fact)
 *   💛 be a friend    something kind to do for it (pat it, feed it, help it home)
 * Nothing can go wrong, nothing runs out, and nothing is lost by staying away.
 *
 * boot.ts tells it where the creatures are (look) and when something kind was done (friend); hud.ts draws
 * the book. Kept on this device, for each kid.
 */
import { storage } from "./storage";

export type CreatureId =
  | "cow" | "bull" | "horse" | "donkey" | "alpaca" | "deer" | "fox" | "wolf" | "dog" | "lamb" | "goat" | "hen" | "duck"
  | "peacock" | "butterfly" | "bee" | "crab" | "starfish" | "snail" | "turtle" | "dolphin" | "fish";
export type Step = "meet" | "watch" | "friend";
const BIT: Record<Step, number> = { meet: 1, watch: 2, friend: 4 };

export interface Creature {
  id: CreatureId;
  icon: string;
  name: string;
  /** Where to look for it. */
  where: string;
  /** Its secret: true, and short enough to be read aloud. */
  secret: string;
  /** What a friend does for it. */
  kind: string;
  /** How near is near (metres), if not the usual. */
  near?: number;
  steps: Step[];
}

const ALL: Step[] = ["meet", "watch", "friend"];
export const CREATURES: Creature[] = [
  { id: "cow", icon: "🐄", name: "Cow", where: "The farm on East Isle", secret: "A cow chews its grass, swallows it, and brings it up again later to chew some more.", kind: "Pat a cow", steps: ALL },
  { id: "bull", icon: "🐂", name: "Bull", where: "The farm on East Isle", secret: "A bull is the father of the herd, and its little ones are called calves.", kind: "Pat the bull", steps: ALL },
  { id: "horse", icon: "🐎", name: "Horse", where: "By the castle gate, and on East Isle", secret: "A horse can take a nap standing up.", kind: "Go for a ride together", steps: ALL },
  { id: "donkey", icon: "🫏", name: "Donkey", where: "By Farmer Fern's field", secret: "Many donkeys have a cross of dark hair on their backs. A donkey carried Jesus into Jerusalem.", kind: "Go for a ride together", steps: ALL },
  { id: "alpaca", icon: "🦙", name: "Alpaca", where: "By Farmer Fern's field", secret: "Alpacas hum softly to talk to each other.", kind: "Go for a ride together", steps: ALL },
  { id: "deer", icon: "🦌", name: "Deer", where: "The woods on West Isle", secret: "A stag's antlers fall off every year, and he grows new ones.", kind: "Pat a deer, gently", steps: ALL },
  { id: "fox", icon: "🦊", name: "Fox", where: "The woods on West Isle", secret: "A fox curls its bushy tail round itself like a warm blanket.", kind: "Pat the fox, gently", steps: ALL },
  { id: "wolf", icon: "🐺", name: "Wolf", where: "Waiting for Noah's ark", secret: "Wolves live in families, and the whole family helps to look after the little ones.", kind: "Pat a wolf (these ones are friendly)", steps: ALL },
  { id: "dog", icon: "🐕", name: "Dog", where: "The kennel by the start beach, or Maple Park", secret: "Every dog's nose has its own pattern, like your fingerprint.", kind: "Pat a puppy, or play fetch", steps: ALL },
  { id: "lamb", icon: "🐑", name: "Lamb", where: "Shepherd Sam's pen, or the Lost Sheep party game", secret: "Sheep know the voice of their own shepherd, and come when he calls.", kind: "Bring a lost lamb home", steps: ["watch", "friend"] },
  { id: "goat", icon: "🐐", name: "Goat", where: "Poppy's pen, near the pasture", secret: "The dark part of a goat's eye is a long slot, so it can see almost all the way round.", kind: "Feed, brush and play with Poppy", steps: ALL },
  { id: "hen", icon: "🐔", name: "Hen", where: "Farmer Fern's hen yard", secret: "A mother hen clucks to her chicks before they hatch, and they peep back from inside the egg.", kind: "Scatter grain for the hens", steps: ALL },
  { id: "duck", icon: "🦆", name: "Duck", where: "The duck pond", secret: "Water rolls right off a duck's feathers, so it stays warm and dry underneath.", kind: "Feed the ducks", steps: ALL },
  { id: "peacock", icon: "🦚", name: "Peacock", where: "The castle garden", secret: "A peacock's long feathers fall out every year, and he grows them all again.", kind: "Pat the peacock", steps: ALL },
  { id: "butterfly", icon: "🦋", name: "Butterfly", where: "The butterfly meadow", secret: "A butterfly tastes with its feet!", kind: "Hold one gently, and let it go", steps: ALL },
  { id: "bee", icon: "🐝", name: "Honeybee", where: "The beehive by the meadow", secret: "A bee does a little dance to show her sisters where the flowers are.", kind: "Look after the hive and fill a jar", steps: ALL },
  { id: "crab", icon: "🦀", name: "Crab", where: "The rock pool on the beach", secret: "Most crabs walk sideways, because that is the way their knees bend.", kind: "Peek under its rock, gently", steps: ALL },
  { id: "starfish", icon: "⭐", name: "Starfish", where: "Under a flat rock in the rock pool", secret: "If a starfish loses an arm, it can grow a new one.", kind: "", steps: ["meet", "watch"] },
  { id: "snail", icon: "🐚", name: "Sea snail", where: "Under a flat rock in the rock pool", secret: "A sea snail's shell grows as it grows, so its house always fits.", kind: "", steps: ["meet", "watch"] },
  { id: "turtle", icon: "🐢", name: "Sea turtle", where: "The nest on Sunset Island (take the train!)", secret: "A mother turtle comes back to the beach where she hatched to lay her own eggs.", kind: "Help the baby turtles reach the sea", steps: ALL },
  { id: "dolphin", icon: "🐬", name: "Dolphin", where: "The sea round Sunset Island", secret: "Every dolphin has a whistle of its own, a little like a name.", kind: "", near: 24, steps: ["meet", "watch"] },
  { id: "fish", icon: "🐟", name: "Fish", where: "The castle's fishing spot", secret: "A fish breathes under the water, through its gills.", kind: "Catch one, and let it swim away again", steps: ["friend"] },
];
export const CREATION_STEPS = CREATURES.reduce((n, c) => n + c.steps.length, 0);

/** What just happened: a step done for the first time. */
export interface Found { c: Creature; step: Step; whole: boolean; first: boolean; all: boolean }

const KEY = "creation";
const NEAR = 4.2;
/** How long to stand still (seconds): a moment to settle, then the watching itself. */
const SETTLE = 1.1, WATCH = 3.6;

export class CreationBook {
  private got: Record<string, number>;
  /** Watching one now: which, and for how long. */
  watching: { c: Creature; t: number } | null = null;
  private still = 0;

  /** Standing quite still for a moment now: the animals get curious (critters.ts). */
  get calm(): boolean { return this.still > 0.7; }
  /** Beside a creature, quite still: nothing bumps into a child who is doing that. */
  get peaceful(): boolean { return this.beside && this.still > 0.2; }
  private beside = false;
  /** Something else is going on. */
  rest(): void { this.still = 0; this.watching = null; this.beside = false; }

  constructor() {
    const s = storage.get<Record<string, number>>(KEY, {});
    this.got = s && typeof s === "object" && !Array.isArray(s) ? s : {};
  }

  has(id: CreatureId, step: Step): boolean { return ((this.got[id] ?? 0) & BIT[step]) !== 0; }
  /** Creatures met (in any way), and how many there are. */
  get met(): number { return CREATURES.filter((c) => this.got[c.id]).length; }
  get total(): number { return CREATURES.length; }
  get steps(): number { return CREATURES.reduce((n, c) => n + c.steps.filter((s) => this.has(c.id, s)).length, 0); }
  whole(id: CreatureId): boolean { const c = CREATURES.find((o) => o.id === id)!; return c.steps.every((s) => this.has(id, s)); }

  /** Something was done for the first time (null if it was done before, or isn't in the book). */
  mark(id: CreatureId, step: Step): Found | null {
    const c = CREATURES.find((o) => o.id === id);
    if (!c || !c.steps.includes(step) || this.has(id, step)) return null;
    const first = !this.met;
    this.got[id] = (this.got[id] ?? 0) | BIT[step];
    storage.set(KEY, this.got);
    return { c, step, whole: this.whole(id), first, all: this.steps === CREATION_STEPS };
  }

  /**
   * A few times a second: what is near a child, how far away, and are they standing still? Meeting happens
   * by itself; watching takes a few quiet seconds.
   */
  look(dt: number, near: { id: CreatureId; d: number }[], moving: boolean): Found | null {
    this.still = moving ? 0 : this.still + dt;
    const here = near.map((o) => ({ ...o, c: CREATURES.find((q) => q.id === o.id)! })).filter((o) => o.c && o.d < (o.c.near ?? NEAR)).sort((a, b) => a.d - b.d);
    this.beside = here.length > 0;
    for (const o of here) { const f = this.mark(o.id, "meet"); if (f) return f; }
    const w = moving || this.still < SETTLE ? undefined : here.find((o) => o.c.steps.includes("watch") && !this.has(o.id, "watch"));
    if (!w) { this.watching = null; return null; }
    if (this.watching?.c.id !== w.id) this.watching = { c: w.c, t: 0 };
    this.watching.t += dt;
    if (this.watching.t < WATCH) return null;
    this.watching = null;
    return this.mark(w.id, "watch");
  }

  debug(): Record<string, unknown> { return { met: this.met, steps: this.steps, of: CREATION_STEPS, got: { ...this.got }, watching: this.watching ? { id: this.watching.c.id, t: +this.watching.t.toFixed(2) } : null }; }
}
