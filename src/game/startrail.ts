/**
 * startrail.ts — the Star Trail: a giant board game on a green hill above the clouds, for one or two
 * children and the young athletes of the Sports Field (always four at the start).
 *
 * Thirty tiles wind up round the hill to a great golden star. On your turn, throw the die (JUMP) and hop
 * along. Some tiles do something, and all of it is kind:
 *  - ⭐ a star to keep (two coins at the end)
 *  - 💛 kindness: you and whoever is farthest behind go ahead two together
 *  - 🌈 a rainbow: a lift of four tiles
 *  - 🎲 throw again
 *  - 🌧️ a puddle: hop back two
 *  - 🎉 a party game for everybody (sportsday.ts); the better you do, the farther you go
 * Nobody is ever out, and nobody waits long: the athletes throw quickly. The first to reach the star ends
 * it. "Thy word is a lamp unto my feet, and a light unto my path." (Psalm 119:105): little lamps along the
 * way light up as somebody passes.
 *
 * The hill is only there while the game is on. The players don't walk here: this file moves them, tile by
 * tile, and says where the camera should be.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Player } from "./player";
import { GAMES, type Game, type Rival } from "./sportsday";
import { makeTextSprite, disposeSprite } from "./social";

export interface TrailCtx {
  scene: THREE.Scene;
  kids: () => Player[];
  nameOf: (k: number) => string;
  athletes: () => Rival[];
  say: (text: string) => void;
  big: (text: string | null, small?: string, little?: boolean) => void;
  sfx: (id: "ui" | "pop" | "star" | "win" | "fireworks" | "plip" | "whee" | "clatter" | "checkpoint" | "bell" | "whistle") => void;
  burst: (x: number, y: number, z: number, color: number, n?: number) => void;
  /** Play one party game down on the field, then come back with everybody's place (null: it was left half way). */
  play: (game: Game, field: Rival[], then: (place: number[] | null) => void) => void;
  /** It is over (or was left: null): everybody's place, and the stars each child kept. */
  done: (result: { places: number[]; stars: number[] } | null) => void;
}

export type Tile = "plain" | "star" | "kind" | "rainbow" | "again" | "puddle" | "game" | "start" | "end";
const LOOK: Record<Tile, { hex: number; icon: string }> = {
  plain: { hex: 0xfff3d6, icon: "" },
  star: { hex: 0xffd23d, icon: "⭐" },
  kind: { hex: 0xff9ec7, icon: "💛" },
  rainbow: { hex: 0xb197fc, icon: "🌈" },
  again: { hex: 0x7ed957, icon: "🎲" },
  puddle: { hex: 0x7cc8ff, icon: "🌧️" },
  game: { hex: 0xff8c42, icon: "🎉" },
  start: { hex: 0xffffff, icon: "🏁" },
  end: { hex: 0xffd23d, icon: "" },
};
/** The last tile (the star); the hill's shape: how far out and how high the way begins and ends, and how often it goes round. */
const LAST = 30, R0 = 10.6, R1 = 2.7, TOP = 7.6, TURNS = 2.15;
const HOP = 0.36, HOP_FAST = 0.24;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

type State = "idle" | "intro" | "turn" | "throw" | "move" | "tile" | "away" | "prize" | "next" | "end";
interface Token { p: Player; rival: Rival | null; tile: number; pos: THREE.Vector3; from: THREE.Vector3; to: THREE.Vector3 | null; t: number; dur: number; face: number; stars: number; steps: number[] }

export class StarTrail {
  readonly group = new THREE.Group();
  state: State = "idle";
  private t = 0;
  private built = false;
  private owned: { dispose(): void }[] = [];
  private sprites: THREE.Sprite[] = [];
  private icons: (THREE.Sprite | null)[] = [];
  private mats: THREE.MeshStandardMaterial[] = [];
  private lamps: { tile: number; mat: THREE.MeshStandardMaterial }[] = [];
  private starTop!: THREE.Mesh;
  private die!: THREE.Mesh;
  private spots: THREE.Vector3[] = [];
  tiles: Tile[] = [];
  private tokens: Token[] = [];
  private field: Rival[] = [];
  private n = 1;
  private now = 0;
  private roll = 0;
  private asked: number | null = null; // (tests: the next number the die shows)
  private pressed = false;
  private dieFrom = new THREE.Vector3();
  private dieTo = new THREE.Vector3();
  private after: (() => void) | null = null;
  private turns = 0;
  private recent: Game[] = [];
  private leaveT = 0;
  private place: number[] = [];

  constructor(private readonly ctx: TrailCtx, readonly x: number, readonly y: number, readonly z: number) {
    // where the thirty tiles are: evenly along a spiral that climbs as it closes in
    const fine: THREE.Vector3[] = [];
    for (let i = 0; i <= 900; i++) {
      const u = i / 900, r = R0 + (R1 - R0) * u, a = Math.PI * 0.5 + u * Math.PI * 2 * TURNS;
      fine.push(new THREE.Vector3(x + Math.cos(a) * r, y + StarTrail.heightAt(r), z + Math.sin(a) * r));
    }
    const far = [0];
    for (let i = 1; i < fine.length; i++) far.push(far[i - 1] + fine[i].distanceTo(fine[i - 1]));
    let k = 0;
    for (let i = 0; i < LAST; i++) {
      const want = (far[far.length - 1] * i) / (LAST - 1);
      while (k < far.length - 1 && far[k] < want) k++;
      this.spots.push(fine[k].clone());
    }
    this.spots.push(new THREE.Vector3(x, y + TOP + 0.12, z)); // the star's own tile, at the very top
  }
  /** How high the way is, this far from the middle. */
  private static heightAt(r: number): number { return TOP * Math.pow((R0 - r) / (R0 - R1), 1.04); }

  get active(): boolean { return this.state !== "idle"; }
  /** Somebody is on the hill (not down at a party game). */
  get here(): boolean { return this.active && this.state !== "away"; }

  // ── the hill ──
  private own<T extends { dispose(): void }>(o: T): T { this.owned.push(o); return o; }
  private build(): void {
    this.built = true;
    const { x, y, z } = this;
    const mat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => this.own(new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra }));
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, px: number, py: number, pz: number, shadow = true) => {
      const mesh = new THREE.Mesh(this.own(geo), m);
      mesh.position.set(px, py, pz);
      mesh.castShadow = shadow; mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    // the hill itself: a smooth green cone a little under the way, with a soft edge that rolls down into the clouds
    const pts: THREE.Vector2[] = [];
    for (let i = 0; i <= 26; i++) { const r = 0.01 + (R0 + 1.6) * (i / 26); pts.push(new THREE.Vector2(r, r < R1 ? TOP - 0.05 - (r / R1) * 0.35 : StarTrail.heightAt(Math.min(R0, r)) - 0.95 * Math.min(1, (r - R1) / 1.5 + 0.35))); }
    pts.push(new THREE.Vector2(R0 + 2.4, -1.7), new THREE.Vector2(R0 + 2.6, -3.2), new THREE.Vector2(R0 + 0.6, -5));
    pts.reverse();
    const hill = add(new THREE.LatheGeometry(pts, 72), mat(0x7ed957, { side: THREE.DoubleSide }), x, y, z);
    hill.geometry.computeVertexNormals();
    // clouds all round the foot of it
    const puffs: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 46; i++) {
      const a = (i / 46) * Math.PI * 2 + rnd(-0.05, 0.05), r = R0 + rnd(1.6, 4.6), s = rnd(1.5, 2.9);
      const g = new THREE.SphereGeometry(s, 14, 10);
      g.scale(1, 0.62, 1);
      g.translate(Math.cos(a) * r, -3.1 + rnd(-0.7, 0.8), Math.sin(a) * r);
      puffs.push(g);
    }
    add(mergeGeometries(puffs)!, mat(0xffffff, { emissive: 0xdfe9f5, emissiveIntensity: 0.35, roughness: 1 }), x, y, z, false);
    for (const g of puffs) g.dispose();
    // the tiles: each on a little green pillar with a white rim
    const disc = this.own(new THREE.CylinderGeometry(1.12, 1.12, 0.16, 36)), rim = this.own(new THREE.CylinderGeometry(1.24, 1.24, 0.1, 36)), pillar = this.own(new THREE.CylinderGeometry(1.24, 1.34, 1.5, 30));
    const white = mat(0xffffff), turf = mat(0x6cc64a);
    for (let i = 0; i <= LAST; i++) {
      const p = this.spots[i], last = i === LAST;
      const m = mat(0xffffff, { roughness: 0.7 });
      this.mats.push(m);
      const d = new THREE.Mesh(disc, m); d.position.set(p.x, p.y - 0.08, p.z); d.receiveShadow = true;
      const w = new THREE.Mesh(rim, white); w.position.set(p.x, p.y - 0.12, p.z); w.receiveShadow = true;
      this.group.add(d, w);
      if (!last) { const q = new THREE.Mesh(pillar, turf); q.position.set(p.x, p.y - 0.92, p.z); q.castShadow = true; q.receiveShadow = true; this.group.add(q); } else { d.scale.setScalar(1.5); w.scale.setScalar(1.5); }
    }
    // stepping dots from tile to tile, so the way is easy to see
    const dots: THREE.BufferGeometry[] = [];
    for (let i = 0; i < LAST; i++) for (const k of [0.42, 0.58]) {
      const a = this.spots[i], b = this.spots[i + 1];
      const g = new THREE.CylinderGeometry(0.11, 0.11, 0.05, 10);
      g.translate(a.x + (b.x - a.x) * k - x, a.y + (b.y - a.y) * k - 0.1 - y, a.z + (b.z - a.z) * k - z);
      dots.push(g);
    }
    add(mergeGeometries(dots)!, mat(0xffffff), x, y, z, false);
    for (const g of dots) g.dispose();
    // a little lamp every fifth tile, on the inner side: dark until somebody passes
    const post = this.own(new THREE.CylinderGeometry(0.05, 0.07, 1.15, 8)), glass = this.own(new THREE.SphereGeometry(0.19, 14, 10)), wood = mat(0x6a4a33);
    for (let i = 5; i < LAST; i += 5) {
      const p = this.spots[i], a = Math.atan2(p.z - z, p.x - x), lx = p.x - Math.cos(a) * 1.45, lz = p.z - Math.sin(a) * 1.45;
      const s = new THREE.Mesh(post, wood); s.position.set(lx, p.y + 0.5, lz); s.castShadow = true;
      const m = mat(0x8d93a5, { emissive: 0xffc640, emissiveIntensity: 0, roughness: 0.4 });
      const l = new THREE.Mesh(glass, m); l.position.set(lx, p.y + 1.2, lz);
      this.group.add(s, l);
      this.lamps.push({ tile: i, mat: m });
    }
    // flowers and round bushes on the slope between the turns of the way
    const bush: THREE.BufferGeometry[] = [], petals: THREE.BufferGeometry[] = [];
    for (let i = 0; i < 260 && bush.length < 22; i++) {
      const r = rnd(R1 + 1, R0 + 0.9), a = rnd(0, Math.PI * 2), px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r, py = y + StarTrail.heightAt(Math.min(R0, r)) - 0.95;
      if (this.spots.some((p) => Math.hypot(p.x - px, p.z - pz) < 1.75)) continue;
      const s = rnd(0.24, 0.46);
      bush.push(new THREE.IcosahedronGeometry(s, 2).translate(px - x, py + s * 0.55 - y, pz - z));
      for (let f = 0; f < 4; f++) petals.push(new THREE.SphereGeometry(0.075, 8, 6).translate(px - x + rnd(-0.7, 0.7), py + rnd(0.1, 0.22) - y, pz - z + rnd(-0.7, 0.7)));
    }
    if (bush.length) { add(mergeGeometries(bush)!, mat(0x3fa34d), x, y, z); add(mergeGeometries(petals)!, mat(0xff8fb8), x, y, z, false); }
    for (const g of [...bush, ...petals]) g.dispose();
    // the great star over the last tile
    const sh = new THREE.Shape();
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.62 : 1.4; if (i) sh.lineTo(Math.cos(a) * r, -Math.sin(a) * r); else sh.moveTo(Math.cos(a) * r, -Math.sin(a) * r); }
    sh.closePath();
    this.starTop = add(new THREE.ExtrudeGeometry(sh, { depth: 0.34, bevelEnabled: true, bevelSize: 0.13, bevelThickness: 0.13, bevelSegments: 4 }).translate(0, 0, -0.17), mat(0xffd23d, { emissive: 0xb07400, emissiveIntensity: 0.55, roughness: 0.3, metalness: 0.25 }), x, y + TOP + 3.5, z);
    // the die: rounded, white, with proper dots
    const face = (v: number) => {
      const c = document.createElement("canvas"); c.width = c.height = 256;
      const g = c.getContext("2d")!;
      g.fillStyle = "#ffffff"; g.fillRect(0, 0, 256, 256);
      g.strokeStyle = "#ffd9a0"; g.lineWidth = 14; g.strokeRect(7, 7, 242, 242);
      g.fillStyle = v === 1 ? "#e84545" : "#3b3b6d";
      const at: Record<number, number[][]> = { 1: [[1, 1]], 2: [[0, 0], [2, 2]], 3: [[0, 0], [1, 1], [2, 2]], 4: [[0, 0], [2, 0], [0, 2], [2, 2]], 5: [[0, 0], [2, 0], [1, 1], [0, 2], [2, 2]], 6: [[0, 0], [2, 0], [0, 1], [2, 1], [0, 2], [2, 2]] };
      for (const [cx, cy] of at[v]) { g.beginPath(); g.arc(64 + cx * 64, 64 + cy * 64, v === 1 ? 36 : 25, 0, Math.PI * 2); g.fill(); }
      const tex = this.own(new THREE.CanvasTexture(c));
      tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
      return mat(0xffffff, { map: tex, roughness: 0.45 });
    };
    // (box sides: +x, −x, +y, −y, +z, −z; opposite faces add up to seven)
    this.die = new THREE.Mesh(this.own(new THREE.BoxGeometry(0.8, 0.8, 0.8)), [face(3), face(4), face(1), face(6), face(2), face(5)]);
    this.die.castShadow = true;
    this.die.visible = false;
    this.group.add(this.die);
  }
  /** Turn the die so this number is on top. */
  private static up(v: number): THREE.Euler {
    return new THREE.Euler(v === 2 ? -Math.PI / 2 : v === 5 ? Math.PI / 2 : v === 6 ? Math.PI : 0, 0, v === 3 ? Math.PI / 2 : v === 4 ? -Math.PI / 2 : 0);
  }

  /** What is on which tile: a new way every time, with the good things spread out. */
  private deal(): void {
    this.tiles = Array.from({ length: LAST + 1 }, () => "plain" as Tile);
    this.tiles[0] = "start"; this.tiles[LAST] = "end";
    const put = (what: Tile, from: number, to: number) => {
      const free: number[] = [];
      for (let i = from; i <= to; i++) if (this.tiles[i] === "plain") free.push(i);
      if (free.length) this.tiles[free[Math.floor(Math.random() * free.length)]] = what;
    };
    for (const [a, b] of [[3, 6], [10, 13], [17, 20], [24, 26]]) put("game", a, b);
    for (const [a, b] of [[2, 9], [11, 17], [18, 25]]) put("kind", a, b);
    for (const [a, b] of [[2, 10], [12, 22]]) put("rainbow", a, b);
    for (const [a, b] of [[5, 14], [15, 24]]) put("again", a, b);
    for (const [a, b] of [[7, 15], [16, 23], [26, 29]]) put("puddle", a, b);
    for (const [a, b] of [[1, 5], [6, 11], [12, 17], [18, 23], [24, 29]]) put("star", a, b);
    for (let i = 0; i <= LAST; i++) this.dress(i);
  }
  /** Colour a tile, and stand its picture on it. */
  private dress(i: number): void {
    const old = this.icons[i];
    if (old) { disposeSprite(old); this.sprites = this.sprites.filter((s) => s !== old); }
    this.icons[i] = null;
    const l = LOOK[this.tiles[i]];
    this.mats[i].color.setHex(l.hex);
    if (!l.icon) return;
    const p = this.spots[i], a = Math.atan2(p.z - this.z, p.x - this.x);
    const s = makeTextSprite(l.icon, { bg: "rgba(255,255,255,0.92)", fg: "#5a3a00", size: 50, height: 0.62 });
    s.material.depthTest = true; // (hidden behind the hill, like anything else)
    s.position.set(p.x + Math.cos(a) * 0.98, p.y + 0.42, p.z + Math.sin(a) * 0.98);
    this.group.add(s);
    this.sprites.push(s);
    this.icons[i] = s;
  }

  // ── a game ──
  start(): void {
    if (this.active) return;
    if (!this.built) this.build();
    const kids = this.ctx.kids(), rivals = this.ctx.athletes();
    this.n = Math.min(2, kids.length);
    const rest = this.n === 2 ? Math.floor(Math.random() * 3) : -1;
    this.field = rivals.filter((_, i) => i !== rest);
    this.deal();
    for (const l of this.lamps) { l.mat.emissiveIntensity = 0; l.mat.color.setHex(0x8d93a5); }
    this.tokens = [...kids.slice(0, this.n).map((p) => ({ p, rival: null as Rival | null })), ...this.field.map((r) => ({ p: r.p, rival: r as Rival | null }))]
      .map((o, i) => ({ ...o, tile: 0, pos: this.stand(0, i), from: new THREE.Vector3(), to: null, t: 0, dur: HOP, face: 0, stars: 0, steps: [] }));
    for (const k of this.tokens) { k.face = this.ahead(0); k.p.invuln = 0; } // (no blinking: they may have only just arrived)
    this.ctx.scene.add(this.group);
    this.now = -1; this.turns = 0; this.after = null; this.leaveT = 0;
    this.go("intro");
    this.ctx.sfx("whee");
    this.ctx.big("🌟", "The Star Trail");
    this.ctx.say('🌟 Throw the die, and hop up the hill to the star! "Thy word is a lamp unto my feet, and a light unto my path." (Psalm 119:105)');
  }

  private go(s: State): void { this.state = s; this.t = 0; this.pressed = false; }
  /** Where the i-th player stands on a tile: round its edge when it is shared, so all can be seen. */
  private stand(tile: number, i: number): THREE.Vector3 {
    const p = this.spots[tile], sharing = tile === 0 || this.tokens.some((k, j) => j !== i && k.tile === tile);
    const a = (i / 4) * Math.PI * 2 + 0.7, r = sharing ? (tile === LAST ? 1.05 : 0.6) : 0;
    return new THREE.Vector3(p.x + Math.cos(a) * r, p.y, p.z + Math.sin(a) * r);
  }
  /** Which way is on, from this tile. */
  private ahead(tile: number): number {
    const a = this.spots[Math.min(tile, LAST - 1)], b = this.spots[Math.min(tile, LAST - 1) + 1];
    return Math.atan2(b.x - a.x, b.z - a.z);
  }
  private who(i: number): string { return i < this.n ? this.ctx.nameOf(i) : this.field[i - this.n].name; }
  private isKid(i: number): boolean { return i < this.n; }

  /** A child pressed JUMP: throw the die on your turn; any other time, a hop to cheer. */
  press(k: number): void {
    if (!this.here) return;
    if (this.state === "turn" && this.now === k) { this.pressed = true; return; }
    const me = this.tokens[k];
    if (me && !me.to && !me.steps.length) this.hop(me, me.pos.clone(), 0.34);
  }

  private hop(k: Token, to: THREE.Vector3, dur: number): void { k.from.copy(k.pos); k.to = to; k.t = 0; k.dur = dur; }

  private nextTurn(): void {
    this.now = (this.now + 1) % 4;
    if (this.now === 0) this.turns++;
    this.ready();
  }
  private ready(): void {
    const kid = this.isKid(this.now);
    this.go("turn");
    this.die.visible = true;
    if (kid) {
      this.ctx.big(this.n === 2 ? `${this.who(this.now)}, your turn!` : "Your turn!", "Press JUMP to throw the die", true);
      this.ctx.sfx("ui");
    } else this.ctx.big(null);
  }

  /** Send somebody on (or back) so many tiles, then do what comes after. */
  private move(i: number, by: number, then: (() => void) | null): void {
    const k = this.tokens[i];
    const end = Math.max(0, Math.min(LAST, k.tile + by)), dir = Math.sign(end - k.tile);
    k.steps = [];
    for (let t = k.tile; t !== end; ) { t += dir; k.steps.push(t); }
    if (then) this.after = then;
  }
  private get moving(): boolean { return this.tokens.some((k) => k.to || k.steps.length); }

  /** Do what the tile says. */
  private land(): void {
    const i = this.now, k = this.tokens[i], what = this.tiles[k.tile], p = k.pos, kid = this.isKid(i);
    if (k.tile >= LAST) { this.finish(); return; }
    this.go("tile");
    this.told = what === "game";
    const on = (by: number) => { this.after = null; this.move(i, by, () => this.go("next")); };
    const name = kid && this.n === 1 ? "You" : this.who(i), has = name === "You" ? "have" : "has";
    if (what === "star") {
      k.stars++;
      this.ctx.sfx("star");
      this.ctx.burst(p.x, p.y + 1.4, p.z, 0xffd23d, 18);
      if (kid) this.ctx.big("⭐", `${name} found a star!`, true);
      this.after = () => this.go("next");
    } else if (what === "kind") {
      // whoever is farthest behind gets a hand up, too
      const behind = this.tokens.map((o, j) => ({ j, tile: o.tile })).filter((o) => o.j !== i).sort((a, b) => a.tile - b.tile)[0].j;
      this.ctx.sfx("checkpoint");
      this.ctx.burst(p.x, p.y + 1.4, p.z, 0xff9ec7, 18);
      this.ctx.big("💛", "Kindness! Two go on together", true);
      this.ctx.say(`💛 Kindness! ${name} and ${this.n === 1 && behind === 0 ? "you" : this.who(behind)} both go ahead two. "Bear ye one another's burdens." (Galatians 6:2)`);
      this.move(behind, 2, null);
      on(2);
    } else if (what === "rainbow") {
      this.ctx.sfx("whee");
      this.ctx.burst(p.x, p.y + 1.2, p.z, 0xb197fc, 22);
      this.ctx.big("🌈", "A rainbow lift! On four", true);
      on(4);
    } else if (what === "again") {
      this.ctx.sfx("pop");
      this.ctx.big("🎲", `${name} ${has} another throw!`, true);
      this.after = () => this.ready();
    } else if (what === "puddle") {
      this.ctx.sfx("plip");
      this.ctx.burst(p.x, p.y + 0.4, p.z, 0x7cc8ff, 16);
      this.ctx.big("🌧️", "Splash! Hop back two", true);
      on(-2);
    } else if (what === "game") {
      this.tiles[k.tile] = "plain"; // (each one is played once)
      this.dress(k.tile);
      this.ctx.sfx("bell");
      this.ctx.big("🎉", "Party game! Everybody plays");
      this.after = () => this.party();
    } else this.after = () => this.go("next");
  }

  /** Everybody down to the field for a game, and back up again. */
  private party(): void {
    const fresh = GAMES.filter((g) => !this.recent.includes(g));
    const g = fresh[Math.floor(Math.random() * fresh.length)];
    this.recent = [...this.recent, g].slice(-5);
    this.go("away");
    this.ctx.big(null);
    this.group.visible = false;
    this.ctx.play(g, this.field, (place) => {
      if (!this.active) return;
      if (!place) { this.stop(); return; }
      this.group.visible = true;
      // the better the place, the farther on: three, two, one (and fourth cheers)
      this.go("prize");
      this.ctx.sfx("win");
      this.ctx.big(null);
      this.ctx.say(`🎉 ${[0, 1, 2, 3].sort((a, b) => place[a] - place[b] || a - b).filter((i) => place[i] < 4).map((i) => `${this.who(i)} +${4 - place[i]}`).join(" · ")}`);
      this.tokens.forEach((k, i) => { this.move(i, 4 - place[i], null); k.pos.copy(this.stand(k.tile, i)); k.to = null; });
      this.after = () => { const up = this.tokens.findIndex((k) => k.tile >= LAST); if (up >= 0) this.finish(); else this.go("next"); };
    });
  }

  private finish(): void {
    this.go("end");
    this.die.visible = false;
    // places by how far each one got; two children on the same tile share theirs
    const far = this.tokens.map((k) => k.tile);
    const order = [0, 1, 2, 3].sort((a, b) => far[b] - far[a] || a - b);
    this.place = [0, 0, 0, 0];
    order.forEach((w, i) => { this.place[w] = i + 1; });
    if (this.n === 2 && far[0] === far[1]) this.place[0] = this.place[1] = Math.min(this.place[0], this.place[1]);
    const champ = order[0], both = this.n === 2 && this.place[0] === 1 && this.place[1] === 1;
    this.ctx.sfx("fireworks");
    const s = this.spots[LAST];
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; this.ctx.burst(s.x + Math.cos(a) * 1.6, s.y + 2.4, s.z + Math.sin(a) * 1.6, [0xffd23d, 0xff6b9d, 0x4ecbd9, 0x7ed957, 0xb197fc][i], 20); }
    this.ctx.big("🌟", both ? "You reached the star together!" : champ === 0 && this.n === 1 ? "You reached the star!" : `${this.who(champ)} reached the star!`);
    this.ctx.say(`🌟 ${order.map((i) => `${["🥇", "🥈", "🥉", "🎗️"][this.place[i] - 1]} ${this.who(i)}${this.tokens[i].stars ? ` ⭐${this.tokens[i].stars}` : ""}`.replace(/ /g, "\u00a0")).join(" · ")}`);
    this.tokens.forEach((k) => { k.p.feel("happy", 6); });
  }

  /** Go home before the end (or the world is closing). */
  stop(quiet = false): void {
    if (!this.active) return;
    this.close();
    if (!quiet) this.ctx.done(null);
  }
  private close(): void {
    this.state = "idle";
    this.ctx.big(null);
    this.group.visible = true;
    this.ctx.scene.remove(this.group);
  }
  /** Asked to leave: once to be sure, twice to go (true when it is really leaving). */
  leave(): void {
    if (!this.here) return;
    if (this.leaveT > 0) { this.stop(); return; }
    this.leaveT = 4;
    this.ctx.say("🚪 Go back down to the Sports Field? Press the button again to leave the Star Trail.");
  }

  update(dt: number): void {
    if (!this.active) return;
    if (this.ctx.kids().length < this.n) { this.stop(); return; }
    this.t += dt;
    if (this.leaveT > 0) this.leaveT -= dt;
    if (this.state === "away") return;
    // (the star sways, always more or less facing whoever is looking)
    this.starTop.rotation.y = this.facing + Math.sin(this.t * 0.9) * 0.45;
    this.starTop.position.y = this.y + TOP + 3.5 + Math.sin(this.t * 1.6) * 0.14;
    this.moveTokens(dt);
    const s = this.state;
    if (s === "end" && this.t > 2.6 && this.t - dt <= 2.6) this.ctx.big(null); // (now look at them up there)
    if (s === "intro") { if (this.t > 3.6) { this.ctx.big(null); this.nextTurn(); } }
    else if (s === "turn") {
      // the die waits by the thrower's side, rocking a little
      const k = this.tokens[this.now], a = this.out(k.tile);
      this.die.position.set(k.pos.x + Math.cos(a) * 0.95, k.pos.y + 1.0 + Math.sin(this.t * 3) * 0.07, k.pos.z + Math.sin(a) * 0.95);
      this.die.rotation.set(Math.sin(this.t * 2.1) * 0.3, this.t * 1.1, Math.cos(this.t * 1.7) * 0.3);
      this.die.scale.setScalar(Math.min(1, this.t * 4) * 0.8);
      if (this.isKid(this.now) ? this.pressed || this.t > 25 : this.t > 0.4) {
        this.roll = this.asked ?? 1 + Math.floor(Math.random() * 6);
        this.asked = null;
        this.go("throw");
        k.p.reach(null, "wave");
        this.dieFrom.copy(this.die.position);
        // (it lands on the way ahead, where the camera can see its top)
        const n = this.spots[Math.min(LAST, k.tile + 1)], here = this.spots[k.tile];
        this.dieTo.set(here.x + (n.x - here.x) * 0.42 + Math.cos(a) * 0.75, here.y + 0.42 + (n.y - here.y) * 0.42, here.z + (n.z - here.z) * 0.42 + Math.sin(a) * 0.75);
        this.ctx.sfx("clatter");
        this.ctx.big(null);
      }
    } else if (s === "throw") {
      const D = this.isKid(this.now) ? 0.85 : 0.5, u = Math.min(1, this.t / D);
      this.die.position.lerpVectors(this.dieFrom, this.dieTo, u);
      // a high arc and two small bounces
      this.die.position.y += u < 0.62 ? Math.sin((u / 0.62) * Math.PI) * 1.9 : u < 0.86 ? Math.sin(((u - 0.62) / 0.24) * Math.PI) * 0.4 : Math.sin(((u - 0.86) / 0.14) * Math.PI) * 0.1;
      const e = StarTrail.up(this.roll), left = (1 - u) ** 1.4 * 9;
      this.die.rotation.set(e.x + left, e.y + left * 0.7, e.z + left * 0.4);
      this.die.scale.setScalar(0.8 + 0.25 * u);
      if (u >= 1 && this.t < D + dt * 1.5) { this.ctx.sfx("pop"); this.ctx.big(String(this.roll), this.n === 1 && this.now === 0 ? "" : this.who(this.now), true); }
      if (this.t > D + (this.isKid(this.now) ? 0.65 : 0.35)) { this.go("move"); this.ctx.big(null); this.move(this.now, this.roll, () => this.land()); }
    } else if (!this.moving && this.t > this.pause()) {
      if (s === "move" || s === "tile" || s === "prize") {
        this.die.visible = false;
        const f = this.after; this.after = null;
        if (s !== "move") this.ctx.big(null);
        if (f) f(); else this.go("next");
      } else if (s === "next") {
        // (a lift or a prize may have carried somebody to the top)
        if (this.tokens.some((k) => k.tile >= LAST)) this.finish(); else this.nextTurn();
      } else if (s === "end" && this.t > 8) {
        const places = this.place.slice(), stars = this.tokens.slice(0, this.n).map((k) => k.stars);
        this.close();
        this.ctx.done({ places, stars });
      }
    }
  }
  /** How long to wait once everybody stands still: long enough to read a tile's news, and no longer. */
  private pause(): number {
    if (this.state === "move") return 0;
    if (this.state === "next") return 0.25;
    if (this.state !== "tile") return 0.9;
    const what = this.tiles[this.tokens[this.now].tile];
    return this.after === null || what !== "plain" || this.told ? (this.isKid(this.now) || this.told ? 1.5 : 0.8) : 0.2;
  }
  /** The tile just landed on had news for everybody (it may be plain by now: a party game, once played). */
  private told = false;

  /** The way out from the middle of the hill at this tile. */
  private out(tile: number): number { const p = this.spots[Math.min(tile, LAST - 1)]; return Math.atan2(p.z - this.z, p.x - this.x); }

  private moveTokens(dt: number): void {
    this.tokens.forEach((k, i) => {
      const quick = !this.isKid(i) || this.state === "prize";
      // held back a moment when a tile is telling its news
      const waiting = this.state === "tile" && this.t < 0.75;
      if (!k.to && k.steps.length && !waiting) {
        const next = k.steps.shift()!;
        k.face = Math.atan2(this.spots[next].x - k.pos.x, this.spots[next].z - k.pos.z);
        k.tile = next;
        this.hop(k, k.steps.length ? this.spots[next].clone() : this.stand(next, i), quick ? HOP_FAST : HOP);
      }
      let vy = 0, vx = 0, vz = 0, up = 0, air = false;
      if (k.to) {
        k.t += dt;
        const u = Math.min(1, k.t / k.dur), far = Math.hypot(k.to.x - k.from.x, k.to.z - k.from.z);
        k.pos.lerpVectors(k.from, k.to, u);
        up = Math.sin(u * Math.PI) * (0.45 + far * 0.18);
        vy = Math.cos(u * Math.PI) * 4; vx = (k.to.x - k.from.x) / k.dur; vz = (k.to.z - k.from.z) / k.dur;
        air = true;
        if (u >= 1) {
          k.pos.copy(k.to); k.to = null; up = 0;
          if (far > 0.8) {
            if (this.isKid(i) || i === this.now) this.ctx.sfx("plip");
            for (const l of this.lamps) if (l.tile === k.tile && l.mat.emissiveIntensity < 1) { l.mat.emissiveIntensity = 1.5; l.mat.color.setHex(0xffe9a8); this.ctx.burst(this.spots[l.tile].x, this.spots[l.tile].y + 1.3, this.spots[l.tile].z, 0xffe9a8, 10); }
          }
          if (!k.steps.length) k.face = k.tile >= LAST ? this.out(0) : this.ahead(k.tile);
        }
      }
      k.p.applyRemote(dt, k.pos.x, k.pos.y + up, k.pos.z, vx, vy, vz, !air, false, false, k.face, false);
      if (!air) { k.p.facing = k.face; k.p.group.rotation.y = k.face; }
      if (k.rival) k.rival.pos.copy(k.pos);
    });
  }

  /** Where the camera should be, and what it looks at. (True: go there at once.) */
  view(from: THREE.Vector3, at: THREE.Vector3): boolean {
    const cut = this.look(from, at);
    this.facing = Math.atan2(from.x - this.x, from.z - this.z);
    return cut;
  }
  private facing = 0;
  private look(from: THREE.Vector3, at: THREE.Vector3): boolean {
    const s = this.state;
    if (s === "intro" || s === "end") {
      // the whole hill, slowly going round; at the end, close to the star
      const a = Math.PI * 0.5 + this.t * 0.16, r = s === "intro" ? 23 - this.t * 1.1 : 11.5, h = s === "intro" ? 14 : TOP + 3.6;
      from.set(this.x + Math.cos(a) * r, this.y + h, this.z + Math.sin(a) * r);
      at.set(this.x, this.y + (s === "intro" ? 2.8 : TOP + 2.5), this.z);
      return this.t < 0.05;
    }
    if (s === "prize") {
      const a = this.out(this.tokens[0].tile);
      from.set(this.x + Math.cos(a) * 22, this.y + 14, this.z + Math.sin(a) * 22);
      at.set(this.x, this.y + 3, this.z);
      return this.t < 0.05;
    }
    // beside the way, looking in at whoever's turn it is, with the tiles ahead in the picture
    const k = this.tokens[Math.max(0, this.now)], a = Math.atan2(k.pos.z - this.z, k.pos.x - this.x), lead = k.tile >= LAST ? 0 : 0.12;
    const d = Math.hypot(k.pos.x - this.x, k.pos.z - this.z), r = d + 7.4;
    from.set(this.x + Math.cos(a - lead) * r, k.pos.y + 3.9, this.z + Math.sin(a - lead) * r);
    at.set(k.pos.x, k.pos.y + 0.95, k.pos.z);
    return false;
  }

  /** For tests: the die's next number. */
  ask(v: number): void { this.asked = v; }
  /** For tests: what is on this tile. */
  set(i: number, what: Tile): void { if (this.tiles[i] && i > 0 && i < LAST) { this.tiles[i] = what; this.dress(i); } }
  debug(): Record<string, unknown> {
    return { state: this.state, now: this.now, roll: this.roll, turns: this.turns, tiles: this.tiles.slice(), at: this.tokens.map((k) => k.tile), stars: this.tokens.map((k) => k.stars), kids: this.n, places: this.place.slice(), lamps: this.lamps.filter((l) => l.mat.emissiveIntensity > 0).length, spots: this.spots.map((p) => [+p.x.toFixed(2), +p.y.toFixed(2), +p.z.toFixed(2)]) };
  }

  dispose(): void {
    this.stop(true);
    for (const s of this.sprites) disposeSprite(s);
    for (const o of this.owned) o.dispose();
  }
}
