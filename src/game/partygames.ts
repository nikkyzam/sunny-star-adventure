/**
 * partygames.ts — four more games for Sports Day (sportsday.ts runs the day: the countdown, the places,
 * the points and the mats; each game here looks after its own few minutes).
 *
 *  - **The Sack Race:** hop to the finish in a sack. Every press of JUMP is one hop.
 *  - **Egg and Spoon:** run with an egg on a spoon. Run too long and it wobbles off: slow down to steady it.
 *  - **Colour Mats:** Coach calls a colour (then a picture); run to that mat before the whistle.
 *  - **The Lost Sheep:** lambs have wandered all over the field. Touch one and it follows; lead it home
 *    to your own fold. "Rejoice with me; for I have found my sheep which was lost." (Luke 15:6)
 *
 * They are kind, like the rest of Sports Day: a fall costs a moment, never the game.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Player } from "./player";
import type { Rival, SportsCtx } from "./sportsday";
import { makePet } from "./pets";
import { makeTextSprite, disposeSprite } from "./social";

/** What a game may use of the Sports Day it belongs to. */
export interface PartyHost {
  readonly ctx: SportsCtx;
  readonly group: THREE.Group;
  /** How many children are playing (1 or 2): they are numbers 0 and 1, the athletes come after. */
  readonly n: number;
  readonly field: Rival[];
  readonly fx: number; readonly fz: number;
  readonly startX: number; readonly finishX: number;
  readonly laneZ: number[]; readonly kidLanes: number[]; readonly fieldLanes: number[];
  place(kid: Player, x: number, z: number, face: number, front?: boolean): void;
  snap(r: Rival, x: number, z: number, face: number): void;
  send(r: Rival, x: number, z: number, speed: number): void;
  who(i: number): string;
}

export interface PartyGame {
  /** What Coach says before it starts. */
  readonly say: string;
  /** The best score is the lowest (a race against the clock) or the highest. */
  readonly lowWins: boolean;
  /** Everybody to their places. */
  setup(h: PartyHost): void;
  /** Every step: `clock` is null while it counts down, then the seconds since GO. Everybody's score once it is over. */
  update(h: PartyHost, dt: number, clock: number | null): number[] | null;
  /** How it went: a few words for a child playing alone, everybody's marks (for two), and perhaps a verse. */
  how(scores: number[]): { told: string; marks: string[]; verse?: string };
  /** Put everything away (it may be stopped half way). */
  tidy(h: PartyHost): void;
  debug(): Record<string, unknown>;
}

/** The "time" of somebody who had not finished when a race was called. */
export const LATE = 90;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);
/** The times of a race, for the results: "3.6 s" (nothing for somebody who had not finished). */
export const raceMarks = (times: number[]): string[] => times.map((v) => (v < LATE ? `${v.toFixed(1)} s` : ""));

/** Things made for a game, thrown away together at the end. */
class Kit {
  private things: THREE.Object3D[] = [];
  private sprites: THREE.Sprite[] = [];
  private owned: { dispose(): void }[] = [];
  own<T extends { dispose(): void }>(o: T): T { this.owned.push(o); return o; }
  mat(color: number, extra: THREE.MeshStandardMaterialParameters = {}): THREE.MeshStandardMaterial { return this.own(new THREE.MeshStandardMaterial({ color, roughness: 0.85, ...extra })); }
  add<T extends THREE.Object3D>(to: THREE.Object3D, o: T): T { to.add(o); this.things.push(o); return o; }
  sign(to: THREE.Object3D, text: string, bg: string, x: number, y: number, z: number, height = 0.42): THREE.Sprite {
    const s = makeTextSprite(text, { bg, fg: "#ffffff", size: 44, height });
    s.position.set(x, y, z);
    to.add(s);
    this.sprites.push(s);
    return s;
  }
  clear(): void {
    for (const t of this.things) t.removeFromParent();
    for (const s of this.sprites) disposeSprite(s);
    for (const o of this.owned) o.dispose();
    this.things = []; this.sprites = []; this.owned = [];
  }
}

/** The end of a race down the lanes: who is home, and when to call it. */
class Finish {
  readonly times = [0, 0, 0, 0];
  private home = new Set<number>();
  is(who: number): boolean { return this.home.has(who); }
  /** Everybody's time once it is over: all home, or the children a few seconds behind the last athlete. */
  check(h: PartyHost, clock: number): number[] | null {
    const kids = h.ctx.kids();
    const at = (who: number) => (who < h.n ? kids[who].pos.x : h.field[who - h.n].pos.x);
    for (let w = 0; w < 4; w++) if (!this.home.has(w) && at(w) <= h.finishX) { this.home.add(w); this.times[w] = clock; if (w < h.n) h.ctx.sfx("star"); }
    if (this.home.size === 4) return this.times;
    const athletes = h.field.map((_, i) => h.n + i);
    if (!athletes.every((w) => this.home.has(w)) || clock < Math.max(...athletes.map((w) => this.times[w])) + 7) return null;
    for (let k = 0; k < h.n; k++) if (!this.home.has(k)) this.times[k] = LATE + Math.max(0, at(k) - h.finishX);
    return this.times;
  }
}

const raceHow = (t: number[]) => ({ told: t[0] < LATE ? `Your time: ${t[0].toFixed(1)} seconds.` : "", marks: raceMarks(t) });

/** Everybody on the line, each in a lane. */
function lineUp(h: PartyHost): void {
  h.ctx.kids().forEach((k, i) => h.place(k, h.startX + 0.6, h.laneZ[h.kidLanes[i]], -Math.PI / 2));
  h.field.forEach((r, i) => h.snap(r, h.startX + 0.6, h.laneZ[h.fieldLanes[i]], -Math.PI / 2));
}

// ── The Sack Race ──────────────────────────────────────────────────────────
class SackRace implements PartyGame {
  readonly say = "🥔 The Sack Race! Hop, hop, hop: every press of JUMP is one hop. Find a rhythm!";
  readonly lowWins = true;
  private kit = new Kit();
  private end = new Finish();
  private hops: { t: number; rest: number; len: number }[] = [];
  private count = [0, 0];

  setup(h: PartyHost): void {
    lineUp(h);
    // a sack each: wide at the top, a little crumpled, with a darker hem
    const pts = [[0.2, 0], [0.31, 0.06], [0.33, 0.3], [0.31, 0.55], [0.36, 0.72], [0.33, 0.74]].map(([r, y]) => new THREE.Vector2(r, y));
    const geo = this.kit.own(new THREE.LatheGeometry(pts, 18));
    const p = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.05 * Math.sin(a * 5 + p.getY(i) * 7); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
    geo.computeVertexNormals();
    const band = this.kit.own(new THREE.TorusGeometry(0.345, 0.022, 6, 20).rotateX(Math.PI / 2));
    const cloth = this.kit.mat(0xcfa873, { side: THREE.DoubleSide, roughness: 1 });
    const hems = [0x2f7df6, 0xf97316, 0x14a078, 0x14a078, 0x14a078];
    const everyone = [...h.ctx.kids(), ...h.field.map((r) => r.p)];
    everyone.forEach((who, i) => {
      const sack = this.kit.add(who.group, new THREE.Mesh(geo, cloth));
      sack.castShadow = true;
      const hem = new THREE.Mesh(band, this.kit.mat(i < h.n ? hems[i] : hems[2]));
      hem.position.y = 0.7;
      sack.add(hem);
    });
    this.hops = h.field.map(() => ({ t: -1, rest: rnd(0.1, 0.4), len: 2.2 }));
  }

  update(h: PartyHost, dt: number, clock: number | null): number[] | null {
    h.ctx.kids().forEach((k, i) => {
      if (clock === null) { k.pace = 0; return; }
      const was = k.onGround;
      k.sack = this.end.is(i) ? 0 : -1;
      k.pace = 1;
      k.pos.z = h.laneZ[h.kidLanes[i]];
      if (!was && k.vel.y > 5) this.count[i]++;
    });
    if (clock === null) return null;
    h.field.forEach((r, i) => {
      const s = this.hops[i];
      if (this.end.is(h.n + i) && r.pos.x < h.finishX - 0.8) { r.hop = 0; return; }
      if (s.t < 0) {
        r.hop = 0;
        if ((s.rest -= dt) <= 0) { s.t = 0; s.len = rnd(1.9, 2.35); }
        return;
      }
      s.t += dt;
      const D = 0.42;
      r.pos.x -= (s.len * Math.min(dt, D)) / D;
      r.hop = Math.max(0, Math.sin(Math.min(1, s.t / D) * Math.PI)) * 0.5;
      // (a breath between hops; now and then a wobble)
      if (s.t >= D) { s.t = -1; r.hop = 0; s.rest = Math.random() < 0.07 ? 0.9 : rnd(0.14, 0.3); }
    });
    return this.end.check(h, clock);
  }

  how(scores: number[]) { return raceHow(scores); }
  tidy(h: PartyHost): void {
    for (const k of h.ctx.kids()) { k.sack = 0; k.pace = 1; }
    for (const r of h.field) r.hop = 0;
    this.kit.clear();
  }
  debug(): Record<string, unknown> { return { hops: this.count.slice() }; }
}

// ── Egg and Spoon ──────────────────────────────────────────────────────────
class EggAndSpoon implements PartyGame {
  readonly say = "🥚 Egg and Spoon! Run, but not for too long: when the egg turns red and wobbles, slow down until it is steady.";
  readonly lowWins = true;
  private end = new Finish();
  /** How much each child's egg is wobbling (1 = off it goes), and how long until a dropped one is back. */
  private wobble = [0, 0];
  private drop = [0, 0];
  private at = [0, 0];
  drops = [0, 0];
  private plan: { run: number; rest: boolean; oops: boolean }[] = [];

  setup(h: PartyHost): void {
    lineUp(h);
    for (const p of [...h.ctx.kids(), ...h.field.map((r) => r.p)]) p.setSpoon(true);
    this.plan = h.field.map(() => ({ run: rnd(0.9, 1.6), rest: false, oops: false }));
  }

  update(h: PartyHost, dt: number, clock: number | null): number[] | null {
    h.ctx.kids().forEach((k, i) => {
      if (clock === null) return;
      k.pace = 0.74;
      if (this.end.is(i)) { this.wobble[i] = Math.max(0, this.wobble[i] - dt * 2); k.eggWobble(this.wobble[i]); return; }
      if (this.drop[i] > 0) {
        // stooping for the egg
        this.drop[i] -= dt;
        k.pos.x = this.at[i]; k.vel.x = 0; k.vel.z = 0;
        k.eggWobble(this.drop[i] > 0.45 ? 2 : 0);
        if (this.drop[i] <= 0) this.wobble[i] = 0;
        return;
      }
      const v = Math.hypot(k.vel.x, k.vel.z);
      // (a jump shakes it, too)
      this.wobble[i] = Math.max(0, this.wobble[i] + (v > 2.4 || !k.onGround ? (k.onGround ? 0.47 : 1.1) : -1.35) * dt);
      if (this.wobble[i] >= 1) {
        this.drop[i] = 1.4; this.at[i] = k.pos.x; this.drops[i]++;
        h.ctx.sfx("plop");
        h.ctx.say(`🥚 Oops! ${h.n === 1 ? "Your" : `${h.who(i)}'s`} egg fell off. Pick it up, and slow down when it turns red.`);
        k.reach(null, "reach");
      }
      k.eggWobble(this.wobble[i]);
    });
    if (clock === null) return null;
    h.field.forEach((r, i) => {
      const s = this.plan[i];
      if (!r.to && r.pos.x > h.finishX) h.send(r, h.finishX - 1.4, h.laneZ[h.fieldLanes[i]], rnd(4.5, 5.0));
      r.p.eggWobble(s.oops && s.run > 0.4 ? 2 : s.rest ? 0.15 : 0.35 + 0.3 * Math.sin(clock * 2 + i));
      if ((s.run -= dt) > 0) return;
      s.rest = !s.rest;
      // (they know to slow down, and drop it once in a while like anybody else)
      s.oops = s.rest && Math.random() < 0.12;
      s.run = s.rest ? (s.oops ? 1.5 : rnd(0.55, 0.95)) : rnd(1.2, 1.9);
      if (s.rest) r.wait = s.run;
    });
    return this.end.check(h, clock);
  }

  how(scores: number[]) { return raceHow(scores); }
  tidy(h: PartyHost): void {
    for (const k of h.ctx.kids()) { k.pace = 1; k.setSpoon(false); }
    for (const r of h.field) { r.wait = 0; r.p.setSpoon(false); }
  }
  debug(): Record<string, unknown> { return { wobble: this.wobble.map((v) => +v.toFixed(2)), drops: this.drops.slice() }; }
}

// ── Colour Mats ────────────────────────────────────────────────────────────
const MATS: { colour: string; hex: number; dot: string; icon: string; thing: string }[] = [
  { colour: "RED", hex: 0xe84545, dot: "🔴", icon: "🍓", thing: "STRAWBERRY" },
  { colour: "YELLOW", hex: 0xffd23d, dot: "🟡", icon: "🌞", thing: "SUN" },
  { colour: "GREEN", hex: 0x3fbf5a, dot: "🟢", icon: "🍀", thing: "CLOVER" },
  { colour: "BLUE", hex: 0x3b82f6, dot: "🔵", icon: "🐟", thing: "FISH" },
  { colour: "ORANGE", hex: 0xff9326, dot: "🟠", icon: "🥕", thing: "CARROT" },
  { colour: "PURPLE", hex: 0x9b5de5, dot: "🟣", icon: "🍇", thing: "GRAPES" },
];
const MAT_R = 1.45, CALLS = 6;

class ColourMats implements PartyGame {
  readonly say = "🌈 Colour Mats! Listen for the colour, and run to that mat before the whistle. First one there gets an extra point!";
  readonly lowWins = false;
  private kit = new Kit();
  private at: { x: number; z: number }[] = [];
  private score = [0, 0, 0, 0];
  private call = -1;
  private round = 0;
  private t = 0;          // seconds left in this call, or until the next
  private calling = false;
  private first = -1;
  private brains: { wait: number; to: number; oops: boolean }[] = [];

  setup(h: PartyHost): void {
    const cx = h.fx - 0.5, cz = h.fz - 1.3;
    const disc = this.kit.own(new THREE.CylinderGeometry(MAT_R, MAT_R, 0.05, 36));
    const rim = this.kit.own(new THREE.TorusGeometry(MAT_R, 0.05, 8, 40).rotateX(Math.PI / 2));
    const white = this.kit.mat(0xffffff);
    // (which colour goes where changes every time)
    const order = MATS.map((_, i) => i).sort(() => Math.random() - 0.5);
    order.forEach((m, i) => {
      const a = (i / MATS.length) * Math.PI * 2, x = cx + Math.cos(a) * 6.6, z = cz + Math.sin(a) * 4.9;
      this.at[m] = { x, z };
      const y = h.ctx.ground(x, z);
      const d = this.kit.add(h.group, new THREE.Mesh(disc, this.kit.mat(MATS[m].hex)));
      d.position.set(x, y + 0.045, z);
      d.receiveShadow = true;
      const e = this.kit.add(h.group, new THREE.Mesh(rim, white));
      e.position.set(x, y + 0.06, z);
      this.kit.sign(h.group, MATS[m].icon, "rgba(255,255,255,0.9)", x, y + 0.55, z - MAT_R + 0.1, 0.66);
    });
    h.ctx.kids().forEach((k, i) => h.place(k, cx + (h.n === 1 ? 0 : i ? 0.9 : -0.9), cz + 0.4, Math.PI));
    h.field.forEach((r, i) => h.snap(r, cx + [-1.8, 1.8, 0][i], cz + [-1, -1, -1.9][i], 0));
    this.brains = h.field.map(() => ({ wait: 0, to: -1, oops: false }));
    this.t = 1.2;
  }

  private on(m: number, x: number, z: number): boolean { return Math.hypot(this.at[m].x - x, this.at[m].z - z) < MAT_R + 0.15; }

  update(h: PartyHost, dt: number, clock: number | null): number[] | null {
    if (clock === null) return null;
    this.t -= dt;
    const kids = h.ctx.kids();
    if (!this.calling) {
      if (this.t > 0) return null;
      if (this.round >= CALLS) return this.score;
      // call the next one: a colour to begin with, then by its picture
      let m = this.call;
      while (m === this.call) m = Math.floor(Math.random() * MATS.length);
      this.call = m;
      this.round++;
      this.calling = true;
      this.first = -1;
      this.t = 3.5 - this.round * 0.17;
      const c = MATS[m], byName = this.round <= CALLS / 2;
      h.ctx.big(byName ? c.dot : c.icon, `${byName ? c.colour : `the ${c.thing}`}!`, true);
      h.ctx.say(byName ? `Run to ${c.colour}! ${c.dot}` : `Find the ${c.thing}! ${c.icon}`);
      h.ctx.sfx("ui");
      this.brains = h.field.map(() => ({ wait: rnd(0.35, 0.85), to: m, oops: Math.random() < 0.14 }));
      return null;
    }
    if (this.t < 2.1 - this.round * 0.05) h.ctx.big(null);
    h.field.forEach((r, i) => {
      const b = this.brains[i];
      if (b.wait <= 0) return;
      if ((b.wait -= dt) > 0) return;
      // (now and then somebody sets off for the wrong one, and turns round)
      const to = b.oops ? (b.to + 1) % MATS.length : b.to, spot = this.at[to];
      if (b.oops) { b.oops = false; b.wait = 0.6; }
      h.send(r, spot.x + [-0.5, 0.5, 0][i], spot.z + [0.3, 0.3, -0.5][i], rnd(4.8, 5.7));
    });
    const there = (w: number) => { const p = w < h.n ? kids[w].pos : h.field[w - h.n].pos; return this.on(this.call, p.x, p.z); };
    if (this.first < 0) for (let w = 0; w < 4; w++) if (there(w)) { this.first = w; this.score[w]++; if (w < h.n) h.ctx.sfx("star"); break; }
    if (this.t > 0) return null;
    // the whistle: a point for everyone standing on it
    this.calling = false;
    this.t = 1.1;
    h.ctx.sfx("whistle");
    const m = this.at[this.call];
    h.ctx.burst(m.x, h.ctx.ground(m.x, m.z) + 0.6, m.z, MATS[this.call].hex, 18);
    for (let w = 0; w < 4; w++) if (there(w)) this.score[w]++;
    h.ctx.big(null);
    return null;
  }

  how(scores: number[]) { return { told: `You got ${scores[0]} ${scores[0] === 1 ? "point" : "points"}.`, marks: scores.map(String) }; }
  tidy(): void { this.kit.clear(); }
  debug(): Record<string, unknown> { return { round: this.round, calling: this.calling, mat: this.call < 0 ? null : [this.at[this.call].x, this.at[this.call].z], score: this.score.slice() }; }
}

// ── The Lost Sheep ─────────────────────────────────────────────────────────
interface Lamb { mesh: THREE.Mesh; x: number; z: number; face: number; with: number; home: boolean; t: number; tx: number; tz: number; size: number }
/** Lambs in all, and how many are out at once (when some are home, others wander in). */
const FOLD_R = 1.7, LAMBS = 15, OUT = 7;

let lambGeo: THREE.BufferGeometry | null = null;
/** A lamb in one piece, colours and all (nine of them are on the field at once). */
function oneLamb(): THREE.BufferGeometry {
  if (lambGeo) return lambGeo;
  const g = makePet(6)!;
  g.updateMatrixWorld(true);
  const parts: THREE.BufferGeometry[] = [];
  g.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    const geo = (o.geometry as THREE.BufferGeometry).index ? (o.geometry as THREE.BufferGeometry).toNonIndexed() : (o.geometry as THREE.BufferGeometry).clone();
    geo.applyMatrix4(o.matrixWorld);
    geo.deleteAttribute("uv");
    const c = (o.material as THREE.MeshStandardMaterial).color, n = geo.attributes.position.count, col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    parts.push(geo);
    (o.geometry as THREE.BufferGeometry).dispose();
  });
  lambGeo = mergeGeometries(parts)!;
  for (const p of parts) p.dispose();
  return lambGeo;
}

class LostSheep implements PartyGame {
  readonly say = "🐑 The Lost Sheep! Touch a lamb and it follows you. Lead it home to your own fold, two at a time, then find the next one!";
  readonly lowWins = false;
  private kit = new Kit();
  private lambs: Lamb[] = [];
  private folds: { x: number; z: number }[] = [];
  private score = [0, 0, 0, 0];
  private think = 0;

  setup(h: PartyHost): void {
    this.folds = [[8.6, -5.2], [8.6, 2.6], [-9.6, -5.2], [-9.6, 2.6]].map(([dx, dz]) => ({ x: h.fx + dx, z: h.fz + dz }));
    const colours = [0x2f7df6, 0xf97316, 0x14a078, 0x14a078], text = ["rgba(47,125,246,0.94)", "rgba(249,115,22,0.94)", "rgba(20,160,120,0.92)", "rgba(20,160,120,0.92)"];
    const mats = this.kit.own(new THREE.CylinderGeometry(FOLD_R, FOLD_R, 0.04, 36));
    // a low fence of stakes round it, with a gap toward the middle of the field
    const stake = this.kit.own(new THREE.CylinderGeometry(0.045, 0.055, 0.5, 6)), rail = this.kit.own(new THREE.BoxGeometry(0.05, 0.05, 0.86));
    const wood = this.kit.mat(0x9a6a3f), straw = this.kit.mat(0xe9cf7a);
    this.folds.forEach((f, w) => {
      const c = this.colourOf(h, w), y = h.ctx.ground(f.x, f.z);
      const base = this.kit.add(h.group, new THREE.Mesh(mats, straw));
      base.position.set(f.x, y + 0.04, f.z);
      base.receiveShadow = true;
      const gate = f.x > h.fx ? Math.PI : 0;
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * Math.PI * 2;
        let off = Math.abs(a - gate); if (off > Math.PI) off = Math.PI * 2 - off;
        if (off < 0.8) continue;
        const s = this.kit.add(h.group, new THREE.Mesh(stake, wood));
        s.position.set(f.x + Math.cos(a) * FOLD_R, y + 0.25, f.z + Math.sin(a) * FOLD_R);
        s.castShadow = true;
        const b = a + Math.PI / 12;
        let off2 = Math.abs(b - gate); if (off2 > Math.PI) off2 = Math.PI * 2 - off2;
        if (off2 < 0.8) continue;
        const r = this.kit.add(h.group, new THREE.Mesh(rail, this.kit.mat(colours[c])));
        r.position.set(f.x + Math.cos(b) * FOLD_R * 0.97, y + 0.38, f.z + Math.sin(b) * FOLD_R * 0.97);
        r.rotation.y = -b;
      }
      this.kit.sign(h.group, h.n === 1 && w === 0 ? "🏠 Your fold" : `🏠 ${h.who(w)}`, text[c], f.x, y + 1.25, f.z, 0.42);
    });
    h.ctx.kids().forEach((k, i) => h.place(k, this.folds[i].x - 2.6, this.folds[i].z, -Math.PI / 2));
    h.field.forEach((r, i) => { const f = this.folds[h.n + i]; h.snap(r, f.x + (f.x > h.fx ? -2.4 : 2.4), f.z, f.x > h.fx ? -Math.PI / 2 : Math.PI / 2); });
    const wool = this.kit.own(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }));
    this.wool = wool;
    for (let i = 0; i < OUT; i++) this.stray(h);
  }
  private wool!: THREE.Material;
  private late = 0;
  /** Another lamb has wandered off: somewhere on the field, not beside anybody or a fold. */
  private stray(h: PartyHost): void {
    const people = [...h.ctx.kids().map((k) => k.pos), ...h.field.map((r) => r.pos)];
    let x = h.fx, z = h.fz;
    for (let tries = 0; tries < 30; tries++) {
      x = h.fx + rnd(-8.5, 7.5); z = h.fz + rnd(-7.5, 5);
      if (this.folds.every((f) => Math.hypot(f.x - x, f.z - z) > 3.6) && this.lambs.every((l) => l.home || Math.hypot(l.x - x, l.z - z) > 1.8) && people.every((p) => Math.hypot(p.x - x, p.z - z) > 3)) break;
    }
    const mesh = this.kit.add(h.group, new THREE.Mesh(oneLamb(), this.wool));
    mesh.castShadow = true;
    mesh.scale.setScalar(0.01);
    const l: Lamb = { mesh, x, z, face: rnd(-3, 3), with: -1, home: false, t: rnd(0, 4), tx: x, tz: z, size: 0 };
    this.lambs.push(l);
    this.put(h, l, 0);
  }
  private colourOf(h: PartyHost, w: number): number { return w < h.n ? w : 2; }

  private put(h: PartyHost, l: Lamb, bounce: number): void {
    l.mesh.position.set(l.x, h.ctx.ground(l.x, l.z) + bounce, l.z);
    l.mesh.rotation.y = l.face;
  }

  update(h: PartyHost, dt: number, clock: number | null): number[] | null {
    const kids = h.ctx.kids();
    const at = (w: number) => (w < h.n ? kids[w].pos : h.field[w - h.n].pos);
    for (const l of this.lambs) {
      l.t += dt;
      if (l.size < 1) { l.size = Math.min(1, l.size + dt * 3); l.mesh.scale.setScalar(1.25 * (1 - (1 - l.size) ** 2)); }
      let speed = 0;
      if (l.home) speed = Math.hypot(l.tx - l.x, l.tz - l.z) > 0.15 ? 1.6 : 0;
      else if (l.with >= 0) {
        // trotting along behind whoever found it (the second one a little farther back)
        const p = at(l.with), k = this.lambs.filter((o) => o.with === l.with && !o.home).indexOf(l);
        const d = Math.hypot(p.x - l.x, p.z - l.z), gap = 0.95 + k * 0.8;
        l.tx = p.x; l.tz = p.z;
        speed = d > gap ? Math.min(6.6, (d - gap) * 5) : 0;
        const f = this.folds[l.with];
        if (Math.hypot(f.x - l.x, f.z - l.z) < FOLD_R - 0.1 || (Math.hypot(f.x - p.x, f.z - p.z) < FOLD_R && d < gap + 0.6)) {
          l.home = true;
          this.score[l.with]++;
          const a = rnd(0, Math.PI * 2);
          l.tx = f.x + Math.cos(a) * 0.9; l.tz = f.z + Math.sin(a) * 0.9;
          h.ctx.sfx("baa");
          h.ctx.burst(f.x, h.ctx.ground(f.x, f.z) + 0.8, f.z, 0xffd23d, 12);
          if (l.with < h.n) h.ctx.big(h.n === 1 ? `🐑 ${this.score[0]}` : `${this.score[0]} 🐑 ${this.score[1]}`, h.n === 1 ? "" : `${h.who(0)} · ${h.who(1)}`, true);
          this.shown = 0.9;
        }
      } else {
        // pottering about, looking for grass
        if (l.t > 5) { l.t = rnd(0, 3); const a = rnd(0, Math.PI * 2); l.tx = Math.max(h.fx - 9, Math.min(h.fx + 8, l.x + Math.cos(a) * 1.4)); l.tz = Math.max(h.fz - 8, Math.min(h.fz + 5, l.z + Math.sin(a) * 1.4)); }
        speed = Math.hypot(l.tx - l.x, l.tz - l.z) > 0.15 ? 0.7 : 0;
      }
      const d = Math.hypot(l.tx - l.x, l.tz - l.z);
      if (speed > 0 && d > 0.01) {
        const s = Math.min(d, speed * dt);
        l.x += ((l.tx - l.x) / d) * s; l.z += ((l.tz - l.z) / d) * s;
        let turn = Math.atan2(l.tx - l.x, l.tz - l.z) - l.face;
        while (turn > Math.PI) turn -= Math.PI * 2;
        while (turn < -Math.PI) turn += Math.PI * 2;
        l.face += turn * Math.min(1, dt * 9);
      }
      this.put(h, l, speed > 0.4 ? Math.abs(Math.sin(l.t * (speed > 2 ? 13 : 7))) * (speed > 2 ? 0.13 : 0.04) : 0);
    }
    if (clock === null) return null;
    if (this.shown > 0 && (this.shown -= dt) <= 0) h.ctx.big(null);
    if (clock < 1 && clock > 0.9) h.ctx.big(null);
    // some are home: another has wandered off
    if (this.lambs.length < LAMBS && this.lambs.filter((l) => l.with < 0).length < OUT - 2 && (this.late -= dt) <= 0) { this.late = 1.3; this.stray(h); h.ctx.sfx("baa"); }
    // found one!
    for (let w = 0; w < 4; w++) {
      let mine = this.lambs.filter((l) => l.with === w && !l.home).length;
      for (const l of this.lambs) {
        if (mine >= 2) break;
        if (l.with >= 0 || Math.hypot(at(w).x - l.x, at(w).z - l.z) > 1.15) continue;
        l.with = w; mine++;
        if (w < h.n) { h.ctx.sfx("baa"); h.ctx.burst(l.x, h.ctx.ground(l.x, l.z) + 0.8, l.z, 0xffffff, 8); }
      }
    }
    // the athletes: the nearest lamb nobody nearer is after, then home with it
    if ((this.think -= dt) <= 0) {
      this.think = 0.35;
      const free = this.lambs.filter((l) => l.with < 0), taken = new Set<Lamb>();
      h.field.forEach((r, i) => {
        const w = h.n + i, mine = this.lambs.filter((l) => l.with === w && !l.home).length;
        const near = free.filter((l) => !taken.has(l)).sort((a, b) => Math.hypot(a.x - r.pos.x, a.z - r.pos.z) - Math.hypot(b.x - r.pos.x, b.z - r.pos.z))[0];
        if (mine && (mine >= 2 || !near || Math.random() < 0.25)) h.send(r, this.folds[w].x, this.folds[w].z, 4.4);
        else if (near) { taken.add(near); h.send(r, near.x, near.z, [4.0, 4.3, 4.6][i]); }
        else if (!mine) r.to = null;
      });
    }
    return (this.lambs.length === LAMBS && this.lambs.every((l) => l.home)) || clock > 55 ? this.score : null;
  }
  private shown = 0;

  how(scores: number[]) {
    return { told: `You brought ${scores[0]} ${scores[0] === 1 ? "lamb" : "lambs"} home.`, marks: scores.map(String), verse: '"Rejoice with me; for I have found my sheep which was lost." (Luke 15:6)' };
  }
  tidy(): void { this.kit.clear(); this.lambs = []; }
  debug(): Record<string, unknown> { return { lambs: this.lambs.map((l) => ({ at: [+l.x.toFixed(2), +l.z.toFixed(2)], with: l.with, home: l.home })), folds: this.folds.map((f) => [f.x, f.z]), score: this.score.slice() }; }
}

export type PartyId = "sack" | "egg" | "mats" | "sheep";
export function makeParty(id: PartyId): PartyGame {
  return id === "sack" ? new SackRace() : id === "egg" ? new EggAndSpoon() : id === "mats" ? new ColourMats() : new LostSheep();
}
