/**
 * story.ts — runs "The Lighthouse Lamps" (the chapters are in storydata.ts).
 *
 * Keeps track of where the kid is in each chapter (on this device only), says what to do next,
 * and marks where to go: a soft golden beam and a ❗ over whoever to talk to, a glowing lamp where
 * one fell. A found lamp flies home; on Adventure Island the Lighthouse wears every lamp found so
 * far round its gallery, and once all nine are home it shines its beams out over the sea.
 *
 * boot.ts feeds it what happens (talking, jobs, quests, flowers, Sky Island clears) and shows the
 * story cards and the line at the top of the screen.
 */

import * as THREE from "three";
import { FINALE, LAMPS, SKY, STORY, type Chapter, type StoryStep, CHATTER, FINALE_CHATTER } from "./storydata";
import { storage } from "./storage";
import { makeTextSprite } from "./social";

interface Saved {
  /** Chapters whose lamp is home. */
  lamps: string[];
  /** The step each chapter is on. */
  steps: Record<string, number>;
  /** Chapters whose opening card has been shown. */
  seen: string[];
  /** The last visit to the Lighthouse is done. */
  finale: boolean;
}

/** What the story needs to know about the place it's in. */
export interface StoryWorld {
  level: string;
  /** One of the Sky Islands (no travel gate; the portal leads on). */
  sky: boolean;
  ground: (x: number, z: number, refY: number) => number;
  /** Where a villager is right now (null: not here). */
  npc: (name: string) => THREE.Vector3 | null;
  /** In front of a shop's counter. */
  shop: (sign: string) => THREE.Vector3 | null;
  portal: THREE.Vector3;
  station: THREE.Vector3 | null;
  lighthouse: { x: number; z: number; h: number } | null;
  questDone: (id: string) => boolean;
}

/** What's going on this frame. */
export interface StoryNow {
  /** The kid, or the ride they're in. */
  kid: THREE.Vector3;
  driving: boolean;
  /** The car (or moon buggy) to drive, when there is one. */
  car: THREE.Vector3 | null;
  /** The job running, if any. */
  job: string | null;
  /** A quest here is under way (it has its own clues). */
  questOn: boolean;
  /** Holding flowers from the flower shop. */
  flowers: boolean;
  /** In any ride at all. */
  riding: boolean;
  /** The sailboat, when there is one. */
  boat: THREE.Vector3 | null;
  /** Where the camera is (the Lighthouse's glow sits on the side facing it). */
  eye: THREE.Vector3;
}

export type StoryEvent =
  | { t: "step" }
  | { t: "toast"; text: string }
  | { t: "picked"; x: number; y: number; z: number }
  | { t: "home"; ch: Chapter }
  | { t: "spark"; x: number; y: number; z: number }
  | { t: "allHome" }
  | { t: "finale" };

export type StoryNote = { e: "job"; id: string } | { e: "quest"; id: string } | { e: "flowers" } | { e: "clear" };

export interface StoryCard {
  art: string;
  kicker: string;
  title: string;
  lines: string[];
  verse: string;
  go: string;
  lit: number;
}

const KEY = "story";
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ── the lamp: brass base and cap, a glass chimney with a flame, a ring to carry it by ──
let parts: {
  base: THREE.BufferGeometry; glass: THREE.BufferGeometry; flame: THREE.BufferGeometry; band: THREE.BufferGeometry;
  cap: THREE.BufferGeometry; knob: THREE.BufferGeometry; ring: THREE.BufferGeometry; bar: THREE.BufferGeometry;
  brass: THREE.Material; lit: THREE.Material; dark: THREE.Material; fire: THREE.Material; halo: THREE.SpriteMaterial;
} | null = null;

function haloTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,246,210,1)");
  grad.addColorStop(0.45, "rgba(255,220,120,0.6)");
  grad.addColorStop(1, "rgba(255,190,60,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function lampParts(): NonNullable<typeof parts> {
  if (parts) return parts;
  parts = {
    base: new THREE.CylinderGeometry(0.17, 0.2, 0.07, 16),
    glass: new THREE.CylinderGeometry(0.13, 0.13, 0.26, 16, 1, true),
    flame: new THREE.SphereGeometry(0.07, 10, 8),
    band: new THREE.CylinderGeometry(0.15, 0.15, 0.035, 16),
    cap: new THREE.ConeGeometry(0.16, 0.13, 16),
    knob: new THREE.SphereGeometry(0.035, 8, 6),
    ring: new THREE.TorusGeometry(0.07, 0.013, 6, 18),
    bar: new THREE.BoxGeometry(0.018, 0.26, 0.018),
    brass: new THREE.MeshStandardMaterial({ color: 0xd9a441, metalness: 0.75, roughness: 0.32 }),
    // warm glass you can see the flame through (a glow added on top of a bright sky barely shows, so
    // the halo is painted gold instead)
    lit: new THREE.MeshStandardMaterial({ color: 0xffd98a, emissive: 0xffa526, emissiveIntensity: 1.05, roughness: 0.2, transparent: true, opacity: 0.62, depthWrite: false }),
    dark: new THREE.MeshStandardMaterial({ color: 0x4a5160, roughness: 0.18, metalness: 0.2, transparent: true, opacity: 0.85 }),
    fire: new THREE.MeshBasicMaterial({ color: 0xffe27a }),
    halo: new THREE.SpriteMaterial({ map: haloTexture(), color: 0xffcf5a, transparent: true, opacity: 0.7, depthWrite: false }),
  };
  return parts;
}

/** A lamp about 0.6 m tall (before scaling); a lit one glows. */
function makeLamp(lit: boolean): THREE.Group {
  const P = lampParts();
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, y: number, x = 0, z = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    g.add(m);
    return m;
  };
  add(P.base, P.brass, 0.035).castShadow = true;
  add(P.glass, lit ? P.lit : P.dark, 0.2);
  if (lit) add(P.flame, P.fire, 0.17).scale.set(1, 1.7, 1);
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * Math.PI * 2 + Math.PI / 4;
    add(P.bar, P.brass, 0.2, Math.cos(a) * 0.135, Math.sin(a) * 0.135);
  }
  add(P.band, P.brass, 0.34);
  add(P.cap, P.brass, 0.42).castShadow = true;
  add(P.knob, P.brass, 0.5);
  add(P.ring, P.brass, 0.57);
  if (lit) {
    const h = new THREE.Sprite(P.halo);
    h.position.y = 0.22;
    h.scale.setScalar(1.15);
    h.name = "halo";
    g.add(h);
  }
  return g;
}

/** A fade along a beam: bright at its foot (the marker), or bright at its tip (a lighthouse cone). */
export function fadeTexture(brightTip = false): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, brightTip ? "#fff" : "#000");
  grad.addColorStop(1, brightTip ? "#000" : "#fff");
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 64);
  return new THREE.CanvasTexture(c);
}

export class Story {
  readonly group = new THREE.Group();
  /** Off for test links that jump straight into a level. */
  enabled = true;
  private s: Saved;
  private w: StoryWorld | null = null;
  /** This place's unfinished chapter. */
  private ch: Chapter | null = null;
  /** Every lamp is home and we're on Adventure Island: the last visit to Keeper Kai. */
  private finaleHere = false;
  private driven = 0;
  private readonly last = new THREE.Vector3();
  private hasLast = false;
  private questCheckT = 0;
  private events: StoryEvent[] = [];
  private t = 0;
  /** Villagers who've already chatted about the story this visit, and whose turn the next line is. */
  private readonly heard = new Set<string>();
  private chatK = 0;

  // the marker
  private readonly beam: THREE.Mesh;
  private readonly foot: THREE.Mesh;
  private readonly bang: THREE.Sprite;
  // the lamp waiting where it fell, the one being carried (chapter 1), the ones flying home
  private lamp: THREE.Group | null = null;
  private carried: THREE.Group | null = null;
  private flying: { g: THREE.Group; t: number; from: THREE.Vector3; mid: THREE.Vector3; to: THREE.Vector3; spark: number; fade: boolean }[] = [];
  // the Lighthouse's lamps (Adventure Island)
  private house: { g: THREE.Group; beams: THREE.Group | null; lamps: THREE.Group[]; glow: THREE.Sprite | null; at: THREE.Vector3; op: number } | null = null;

  constructor() {
    this.s = this.load();
    const fade = fadeTexture();
    this.beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42, 0.42, 1, 16, 1, true).translate(0, 0.5, 0),
      new THREE.MeshBasicMaterial({ color: 0xffd76a, transparent: true, opacity: 0.4, alphaMap: fade, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }),
    );
    this.beam.scale.y = 34;
    this.beam.renderOrder = 3;
    this.foot = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.82, 36).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffd23d, transparent: true, opacity: 0.7, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.bang = makeTextSprite("❗", { bg: "rgba(255,201,60,0.96)", fg: "#5a3c00", size: 56, height: 0.62 });
    this.group.add(this.beam, this.foot, this.bang);
    this.hideMarker();
  }

  // ── saved progress ──
  private load(): Saved {
    const v = storage.get<Partial<Saved>>(KEY, {});
    return {
      lamps: Array.isArray(v.lamps) ? v.lamps.filter((id) => STORY.some((c) => c.id === id)) : [],
      steps: v.steps && typeof v.steps === "object" ? v.steps : {},
      seen: Array.isArray(v.seen) ? v.seen : [],
      finale: v.finale === true,
    };
  }

  private save(): void {
    storage.set(KEY, this.s);
  }

  /** How many lamps are home. */
  get lit(): number {
    return this.s.lamps.length;
  }

  get finished(): boolean {
    return this.s.finale;
  }

  private done(id: string): boolean {
    return this.s.lamps.includes(id);
  }

  /** The next chapter to do, in story order. */
  next(): Chapter | null {
    return STORY.find((c) => !this.done(c.id)) ?? null;
  }

  /** The chapter for a place on the travel list: done, the next one, or neither. */
  placeMark(level: string): "home" | "next" | null {
    const c = STORY.find((k) => k.place === level);
    if (!c) return null;
    if (this.done(c.id)) return "home";
    return this.next()?.id === c.id ? "next" : null;
  }

  get chapter(): Chapter | null {
    return this.ch;
  }

  get stepIndex(): number {
    return this.ch ? this.s.steps[this.ch.id] ?? 0 : -1;
  }

  get step(): StoryStep | null {
    return this.ch ? this.ch.steps[this.stepIndex] ?? null : null;
  }

  /** Chapter 1: the lamp rides overhead from Lookout Hill to Keeper Kai. */
  private get carrying(): boolean {
    const ch = this.ch;
    if (!ch) return false;
    const i = this.stepIndex;
    return i > 0 && ch.steps[i - 1].kind === "lamp" && ch.steps[i].kind === "talk";
  }

  // ── a new place ──
  /** Set up for the place just loaded. Returns a chapter whose opening card should show (the first visit). */
  enter(w: StoryWorld): Chapter | null {
    this.w = w;
    this.clearLamps();
    this.flying.forEach((f) => this.group.remove(f.g));
    this.flying = [];
    this.events = [];
    this.driven = 0;
    this.hasLast = false;
    this.heard.clear();
    this.chatK = 0;
    this.buildHouse();
    if (!this.enabled) {
      this.ch = null;
      this.finaleHere = false;
      this.hideMarker();
      return null;
    }
    this.ch = STORY.find((c) => (c.place === w.level || (c.place === SKY && w.sky)) && !this.done(c.id)) ?? null;
    this.finaleHere = this.lit >= LAMPS && !this.s.finale && w.level === FINALE.place;
    this.skipFinished();
    this.refresh();
    return this.ch && !this.s.seen.includes(this.ch.id) ? this.ch : null;
  }

  /** What a villager here says about the story (once a visit each), or null. */
  rumor(name: string): string | null {
    const w = this.w;
    if (!this.enabled || !w || this.heard.has(name)) return null;
    let list: string[] | undefined;
    if (w.level === FINALE.place && this.lit >= LAMPS) list = this.s.finale ? FINALE_CHATTER.after : FINALE_CHATTER.waiting;
    else {
      const c = STORY.find((k) => k.place === w.level || (k.place === SKY && w.sky));
      if (c) list = this.done(c.id) ? CHATTER[c.id]?.after : CHATTER[c.id]?.before;
    }
    if (!list?.length) return null;
    this.heard.add(name);
    return list[this.chatK++ % list.length].replace("{n}", String(this.lit));
  }

  hasSeen(id: string): boolean {
    return this.s.seen.includes(id);
  }

  /** The thing to do needs the sailboat, and the kid is still on land far away from it. */
  private needBoat(st: StoryStep | null, tg: THREE.Vector3 | null, now: StoryNow): boolean {
    return st?.via === "boat" && !now.riding && now.boat !== null && tg !== null && Math.hypot(tg.x - now.kid.x, tg.z - now.kid.z) > 30;
  }

  markSeen(id: string): void {
    if (this.s.seen.includes(id)) return;
    this.s.seen.push(id);
    this.save();
  }

  /** A quest finished before its step came up counts straight away. */
  private skipFinished(): void {
    const st = this.step;
    if (st?.kind === "quest" && st.quest && this.w?.questDone(st.quest)) {
      this.events.push({ t: "toast", text: st.done ?? "✅ You've already done that one. On to the next thing!" });
      this.advance();
    }
  }

  private advance(): void {
    const ch = this.ch;
    if (!ch) return;
    const i = this.stepIndex + 1;
    this.driven = 0;
    if (i >= ch.steps.length) {
      this.finishChapter(ch);
      return;
    }
    this.s.steps[ch.id] = i;
    this.save();
    this.events.push({ t: "step" });
    this.skipFinished();
    this.refresh();
  }

  private finishChapter(ch: Chapter): void {
    this.s.steps[ch.id] = ch.steps.length;
    if (!this.s.lamps.includes(ch.id)) this.s.lamps.push(ch.id);
    this.save();
    this.ch = null;
    this.clearLamps();
    this.hideMarker();
    this.events.push({ t: "home", ch });
    this.launch();
    if (this.lit >= LAMPS && !this.s.finale) {
      this.events.push({ t: "allHome" });
      if (this.w?.level === FINALE.place) this.finaleHere = true;
    }
    this.buildHouse();
  }

  // ── what happens ──
  /** Talking to someone. Returns what they say for the story (and moves it on), or null. */
  talk(name: string): string | null {
    if (!this.enabled || !this.w) return null;
    if (this.finaleHere && name === FINALE.who) {
      this.finaleHere = false;
      this.s.finale = true;
      this.save();
      this.events.push({ t: "finale" });
      this.buildHouse();
      return FINALE.say;
    }
    const st = this.step;
    if (st?.kind !== "talk" || st.who !== name) return null;
    const say = st.say ?? "";
    this.advance();
    return say;
  }

  note(ev: StoryNote): void {
    if (!this.enabled) return;
    const st = this.step;
    if (!st) return;
    const hit =
      (ev.e === "job" && st.kind === "job" && st.job === ev.id) ||
      (ev.e === "quest" && st.kind === "quest" && st.quest === ev.id) ||
      (ev.e === "flowers" && st.kind === "flowers") ||
      (ev.e === "clear" && st.kind === "clear");
    if (!hit) return;
    if (st.done) this.events.push({ t: "toast", text: st.done });
    this.advance();
  }

  /** Test hook: do the current step. */
  debugStep(): void {
    const st = this.step;
    if (!st) return;
    if (st.kind === "lamp") this.pick();
    else this.advance();
  }

  // ── each frame ──
  update(dt: number, now: StoryNow): StoryEvent[] {
    this.t += dt;
    if (this.enabled && this.w) {
      const st = this.step;
      // a quest finished (its own finale has already played)
      if (st?.kind === "quest" && st.quest) {
        this.questCheckT -= dt;
        if (this.questCheckT <= 0) {
          this.questCheckT = 0.5;
          if (this.w.questDone(st.quest)) {
            if (st.done) this.events.push({ t: "toast", text: st.done });
            this.advance();
          }
        }
      }
      // the moon buggy
      if (st?.kind === "drive" && now.driving && this.hasLast) {
        this.driven += Math.min(2, Math.hypot(now.kid.x - this.last.x, now.kid.z - this.last.z));
        if (this.driven >= (st.dist ?? 20)) {
          if (st.done) this.events.push({ t: "toast", text: st.done });
          this.advance();
        }
      }
      // the lamp where it fell
      if (this.step?.kind === "lamp" && this.lamp) {
        const L = this.lamp.position;
        if (Math.hypot(now.kid.x - L.x, now.kid.z - L.z) < 1.35 && Math.abs(now.kid.y - L.y) < 1.9) this.pick();
      }
    }
    this.last.copy(now.kid);
    this.hasLast = true;
    this.animate(dt, now);
    const out = this.events;
    this.events = [];
    return out;
  }

  private pick(): void {
    const L = this.lamp?.position ?? this.last;
    this.events.push({ t: "picked", x: L.x, y: L.y + 0.4, z: L.z });
    this.clearLamps();
    this.advance();
  }

  /** Does the story want this villager just now (to talk to, or for their job or quest)? */
  needs(name: string): boolean {
    if (!this.enabled || !this.w) return false;
    if (this.finaleHere) return name === FINALE.who;
    return (this.step as { who?: string } | null)?.who === name;
  }

  // ── where to go ──
  /** Where the arrow and the beam point (null: nowhere just now): the sailboat first, when it's needed. */
  target(now: StoryNow): THREE.Vector3 | null {
    const tg = this.goal(now);
    return this.needBoat(this.step, tg, now) ? now.boat : tg;
  }

  private goal(now: StoryNow): THREE.Vector3 | null {
    const w = this.w;
    if (!this.enabled || !w) return null;
    if (this.finaleHere) return w.npc(FINALE.who);
    if (this.lit >= LAMPS && !this.s.finale) return w.station;
    const st = this.step;
    if (!st) return this.next() && !this.s.finale ? w.station : null;
    switch (st.kind) {
      case "talk": return st.who ? w.npc(st.who) : null;
      case "job": return now.job === st.job ? null : st.who ? w.npc(st.who) : null;
      case "quest": return now.questOn ? null : st.who ? w.npc(st.who) : null;
      case "lamp": return this.lamp ? this.lamp.position : null;
      case "flowers": return now.flowers ? null : st.shop ? w.shop(st.shop) : null;
      case "drive": return now.driving ? null : now.car;
      case "clear": return w.portal;
    }
  }

  /** The line at the top of the screen (null: nothing to say). */
  label(now: StoryNow): string | null {
    if (!this.enabled || !this.w || this.s.finale) return null;
    const lamps = `🪔 ${this.lit}/${LAMPS}`;
    if (this.finaleHere) return `${lamps} · 🗼 ${FINALE.text}`;
    if (this.lit >= LAMPS) return `${lamps} · ${FINALE.away}${this.w.station ? ": walk into the 🧭 travel gate" : ""}`;
    const st = this.step;
    if (st) {
      if (st.kind === "flowers" && now.flowers) return `${lamps} · 💐 Now give the flowers to someone: walk up and talk to them`;
      if (this.needBoat(st, this.goal(now), now)) return `${lamps} · ${st.text} (⛵ hop in the sailboat first)`;
      return `${lamps} · ${st.text}`;
    }
    const n = this.next();
    if (!n) return null;
    return `${lamps} · Next lamp: ${n.icon} ${n.place}${this.w.station ? ". Walk into the 🧭 travel gate" : ""}`;
  }

  // ── cards ──
  card(kind: "intro" | "prologue" | "outro" | "allHome" | "finale" | "recap", ch?: Chapter | null, now?: StoryNow): StoryCard {
    const lit = this.lit;
    const v = (c: { verse: { text: string; ref: string } }) => `"${c.verse.text}" (${c.verse.ref})`;
    if (kind === "prologue") {
      // how it all began, for a kid whose first stop isn't Adventure Island
      const c = STORY[0];
      return { art: c.art, kicker: "The Lighthouse Lamps · how it all began", title: c.title, lines: c.intro, verse: v(c), go: c.go ?? "▶ Let's go!", lit };
    }
    if (kind === "intro" && ch) {
      return { art: ch.art, kicker: `Chapter ${ch.n} · ${ch.icon} ${ch.place}`, title: ch.title, lines: ch.intro, verse: v(ch), go: ch.go ?? "▶ Let's go!", lit };
    }
    if (kind === "outro" && ch) {
      return {
        art: "🪔 ✨ 🗼", kicker: `Chapter ${ch.n} complete!`, title: `${cap(ch.lamp)} is home!`,
        lines: [...ch.outro, `${lit} of ${LAMPS} lamps are home.`], verse: v(ch), go: "▶ Keep going", lit,
      };
    }
    if (kind === "allHome") {
      return {
        art: "🪔 🪔 🪔", kicker: "All nine lamps!", title: "Every lamp is home!",
        lines: ["You found all nine lamps! Keeper Kai can hardly wait.", "Go back to the Lighthouse on Adventure Island and see it shine!"],
        verse: v(FINALE), go: "🗼 Let's go and see!", lit,
      };
    }
    if (kind === "finale") {
      return { art: FINALE.art, kicker: "The Lighthouse Lamps", title: FINALE.title, lines: FINALE.lines, verse: v(FINALE), go: "✨ Keep shining!", lit };
    }
    // recap: the chapter here and what to do now, or the story so far
    const here = this.ch;
    const doing = now ? this.label(now)?.replace(/^🪔 \d+\/\d+ · /, "") : null;
    if (here) {
      return {
        art: here.art, kicker: `Chapter ${here.n} · ${here.icon} ${here.place}`, title: here.title,
        lines: [...here.intro, ...(doing ? [`👉 Now: ${doing}`] : [])], verse: v(here), go: "▶ Back to the game", lit,
      };
    }
    const n = this.next();
    return {
      art: "🗼 🪔 🌊", kicker: "The Lighthouse Lamps", title: this.s.finale ? "The Lighthouse shines!" : "The story so far",
      lines: [
        "A storm blew the nine lamps out of the Lighthouse and scattered them all over the world.",
        `${lit} of ${LAMPS} lamps are home.`,
        ...(this.s.finale ? ["The Lighthouse shines every night now, because you helped. Keep shining!"] : doing ? [`👉 Now: ${doing}`] : n ? [`👉 Next: ${n.icon} ${n.place}, "${n.title}"`] : []),
      ],
      verse: `"Ye are the light of the world." (Matthew 5:14)`, go: "▶ Back to the game", lit,
    };
  }

  /** For the title screen. */
  titleLine(): string {
    if (this.s.finale) return "🗼 The Lighthouse shines! All 9 lamps are home. Keep shining!";
    const n = this.next();
    if (!n) return "🪔 All 9 lamps are home! Go and see the Lighthouse shine.";
    if (!this.lit) return "🌩️ A storm blew the Lighthouse's nine lamps all over the world! Help people everywhere, and bring them home.";
    return `🪔 ${this.lit} of ${LAMPS} lamps are home · Next: ${n.icon} ${n.place}`;
  }

  debug(now: StoryNow): { chapter: string | null; step: number; kind: string | null; text: string | null; lamps: string[]; label: string | null; target: number[] | null; lamp: number[] | null; carrying: boolean; finaleHere: boolean; finale: boolean; house: number } {
    const tg = this.target(now);
    return {
      chapter: this.ch?.id ?? null, step: this.stepIndex, kind: this.step?.kind ?? null, text: this.step?.text ?? null,
      lamps: [...this.s.lamps], label: this.label(now), target: tg ? tg.toArray() : null,
      lamp: this.lamp ? this.lamp.position.toArray() : null, carrying: this.carried !== null,
      finaleHere: this.finaleHere, finale: this.s.finale, house: this.house?.lamps.length ?? 0,
    };
  }

  // ── what you see ──
  private hideMarker(): void {
    this.beam.visible = this.foot.visible = this.bang.visible = false;
  }

  private clearLamps(): void {
    if (this.lamp) this.group.remove(this.lamp);
    if (this.carried) this.group.remove(this.carried);
    this.lamp = this.carried = null;
  }

  /** The lamp for this step: waiting where it fell, or carried overhead. */
  private refresh(): void {
    const w = this.w, st = this.step;
    if (!w) return;
    if (st?.kind === "lamp" && st.at && !this.lamp) {
      let x: number, z: number, y: number;
      if (st.at === "portal") {
        const p = w.portal;
        x = p.x + 1.2;
        z = p.z + 2.1;
        y = w.ground(x, z, p.y + 3);
        if (Math.abs(y - p.y) > 1.5) y = p.y;
      } else {
        [x, z] = st.at;
        y = w.ground(x, z, st.at[2]);
      }
      this.lamp = makeLamp(true);
      this.lamp.scale.setScalar(1.6);
      this.lamp.position.set(x, y + 0.15, z);
      this.lamp.userData.y0 = y + 0.15;
      this.group.add(this.lamp);
    }
    if (this.carrying && !this.carried) {
      this.carried = makeLamp(true);
      this.carried.scale.setScalar(1.55);
      this.group.add(this.carried);
    }
  }

  /** A found lamp flies home: to its place on the Lighthouse, or up and away over the horizon. */
  private launch(): void {
    const from = this.last.clone().add(new THREE.Vector3(0, 2.2, 0));
    const g = makeLamp(true);
    g.scale.setScalar(1.4);
    g.position.copy(from);
    this.group.add(g);
    const lh = this.w?.lighthouse;
    let to: THREE.Vector3, fade = false;
    if (lh) {
      const k = this.lit - 1;
      const a = (k / LAMPS) * Math.PI * 2;
      to = new THREE.Vector3(lh.x + Math.cos(a) * 1.2, lh.h + 0.4, lh.z + Math.sin(a) * 1.2);
    } else {
      to = from.clone().add(new THREE.Vector3(0, 46, -30));
      fade = true;
    }
    const mid = from.clone().lerp(to, 0.5).add(new THREE.Vector3(0, 9, 0));
    this.flying.push({ g, t: 0, from, mid, to, spark: 0, fade });
  }

  /** On Adventure Island: the lamps found so far stand round the Lighthouse's gallery, glowing. */
  private buildHouse(): void {
    if (this.house) this.group.remove(this.house.g);
    this.house = null;
    const lh = this.w?.lighthouse;
    if (!lh || !this.enabled) return;
    const g = new THREE.Group();
    const lamps: THREE.Group[] = [];
    const lit = this.lit;
    for (let k = 0; k < LAMPS; k++) {
      const a = (k / LAMPS) * Math.PI * 2;
      const m = makeLamp(k < lit);
      m.scale.setScalar(1.15);
      m.position.set(lh.x + Math.cos(a) * 1.2, lh.h + 0.25, lh.z + Math.sin(a) * 1.2);
      g.add(m);
      if (k < lit) lamps.push(m);
    }
    let glow: THREE.Sprite | null = null, beams: THREE.Group | null = null;
    if (lit > 0) {
      // the more lamps, the bigger the glow round the lantern room
      glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: lampParts().halo.map, color: 0xffe08a, transparent: true, opacity: 0.25 + lit * 0.04, depthWrite: false }));
      glow.position.set(lh.x, lh.h + 0.85, lh.z);
      glow.scale.setScalar(2 + lit * 0.7);
      g.add(glow);
    }
    if (lit >= LAMPS) {
      // all nine: two great beams sweep round over the sea, day and night
      beams = new THREE.Group();
      beams.position.set(lh.x, lh.h + 0.85, lh.z);
      const m = new THREE.MeshBasicMaterial({ color: 0xffe9a0, transparent: true, opacity: 0.5, alphaMap: fadeTexture(true), depthWrite: false, side: THREE.DoubleSide });
      for (const s of [1, -1]) {
        const cone = new THREE.ConeGeometry(2.2, 26, 20, 1, true).rotateZ((s * Math.PI) / 2).translate(s * 13.4, 0, 0);
        beams.add(new THREE.Mesh(cone, m));
      }
      g.add(beams);
    }
    this.group.add(g);
    this.house = { g, beams, lamps, glow, at: new THREE.Vector3(lh.x, lh.h + 0.85, lh.z), op: 0.25 + lit * 0.04 };
  }

  /** The Lighthouse's own sweeping beams (hidden while a kid works the lamp in beacon.ts). */
  showBeams(on: boolean): void {
    if (this.house?.beams) this.house.beams.visible = on;
  }

  private animate(dt: number, now: StoryNow): void {
    const t = this.t;
    // the marker: a beam at the spot, a ring on the ground, a ❗ over a villager's head
    const tg = this.target(now);
    const st = this.step;
    const show = tg !== null && !(st?.kind === "lamp" && this.lamp === null);
    this.beam.visible = this.foot.visible = show;
    if (show && tg) {
      this.beam.position.copy(tg);
      (this.beam.material as THREE.MeshBasicMaterial).opacity = 0.32 + Math.sin(t * 3) * 0.08;
      this.foot.position.set(tg.x, tg.y + 0.06, tg.z);
      this.foot.scale.setScalar(1 + ((t * 0.8) % 1) * 0.5);
      (this.foot.material as THREE.MeshBasicMaterial).opacity = 0.75 * (1 - ((t * 0.8) % 1));
    }
    const toBoat = this.needBoat(st, this.goal(now), now);
    const person = show && tg && !toBoat && (this.finaleHere || st?.kind === "talk" || st?.kind === "job" || st?.kind === "quest");
    this.bang.visible = !!person;
    if (person && tg) this.bang.position.set(tg.x, tg.y + 2.75 + Math.sin(t * 4) * 0.12, tg.z);
    // the lamp bobs and turns
    if (this.lamp) {
      this.lamp.position.y = (this.lamp.userData.y0 as number) + Math.sin(t * 2.2) * 0.1 + 0.1;
      this.lamp.rotation.y = t * 1.2;
      const h = this.lamp.getObjectByName("halo");
      if (h) h.scale.setScalar(1.15 + Math.sin(t * 7) * 0.08);
    }
    if (this.carried) {
      this.carried.position.set(now.kid.x, now.kid.y + 2.5 + Math.sin(t * 3) * 0.07, now.kid.z);
      this.carried.rotation.y = t * 0.8;
    }
    // lamps on their way home
    for (const f of this.flying) {
      f.t += dt / 2.6;
      const u = Math.min(1, f.t);
      const a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
      f.g.position.set(
        a * f.from.x + b * f.mid.x + c * f.to.x,
        a * f.from.y + b * f.mid.y + c * f.to.y,
        a * f.from.z + b * f.mid.z + c * f.to.z,
      );
      f.g.rotation.y += dt * 6;
      if (f.fade) f.g.scale.setScalar(1.4 * (1 - u * 0.85));
      f.spark -= dt;
      if (f.spark <= 0 && u < 1) {
        f.spark = 0.12;
        this.events.push({ t: "spark", x: f.g.position.x, y: f.g.position.y, z: f.g.position.z });
      }
    }
    const landed = this.flying.filter((f) => f.t >= 1);
    if (landed.length) {
      landed.forEach((f) => this.group.remove(f.g));
      this.flying = this.flying.filter((f) => f.t < 1);
    }
    // the Lighthouse: lit lamps flicker, the glow breathes, and with all nine the beams sweep round
    if (this.house) {
      this.house.lamps.forEach((m, k) => {
        const h = m.getObjectByName("halo");
        if (h) h.scale.setScalar(1.1 + Math.sin(t * 6 + k * 1.7) * 0.1);
      });
      const gl = this.house.glow;
      if (gl) {
        // in front of the lantern (seen from wherever the camera is), so the tower doesn't hide its middle;
        // faded out when the camera is right beside it
        const at = this.house.at, e = now.eye;
        const d = Math.max(0.001, at.distanceTo(e));
        gl.position.copy(at).addScaledVector(e.clone().sub(at), 2.2 / d);
        gl.scale.setScalar(2 + this.house.lamps.length * 0.7 + Math.sin(t * 1.5) * 0.25);
        gl.material.opacity = this.house.op * THREE.MathUtils.smoothstep(d, 7, 14);
      }
      if (this.house.beams) this.house.beams.rotation.y = t * 0.45;
    }
  }
}
