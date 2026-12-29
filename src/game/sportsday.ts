/**
 * sportsday.ts — Sports Day: three quick party games on the Sports Field, against three friendly
 * young athletes who live there.
 *
 * Each Sports Day is three of these five, a different mix each time:
 *  - **The Dash:** a 24-metre sprint. 3, 2, 1, GO!
 *  - **The Hurdles:** the same sprint with four low hurdles to jump.
 *  - **Stop and Go:** run on GO, stand still as a statue on STOP; move and it's a few steps back.
 *  - **The Long Jump:** run, jump at the white board, land in the sand. Best of three.
 *  - **The Star Scramble:** stars pop up all over the field; whoever gathers most wins.
 *
 * Each game gives 4, 3, 2 or 1 points; the totals decide who stands on which mat at the end. It is
 * a game for small children, so it is kind: everyone gets a ribbon, a tie goes to the child, there
 * is nothing to lose, and it can be played again straight away.
 *
 * The athletes are the game's own kid characters, moved from here (they are not villagers, so the
 * village's comings and goings are untouched). The world and the child are reached through `Ctx`.
 */
import * as THREE from "three";
import type { Player } from "./player";
import { makeTextSprite, disposeSprite } from "./social";

export interface SportsCtx {
  scene: THREE.Scene;
  /** The height of the ground at a place. */
  ground: (x: number, z: number) => number;
  kid: () => Player;
  /** One of the three athletes (0–2). */
  makeRival: (i: number) => Player;
  say: (text: string) => void;
  /** Big words in the middle of the screen (null takes them away). */
  big: (text: string | null, small?: string) => void;
  sfx: (id: "ui" | "checkpoint" | "star" | "fireworks" | "whistle" | "win" | "pop" | "coin") => void;
  burst: (x: number, y: number, z: number, color: number, n?: number) => void;
  /** Swing the view round: behind the child looking the way they face, or (front) in front, looking at their face. */
  view: (face: number, front?: boolean) => void;
  /** It's over: where the child came (1–4), and their place in each game. */
  done: (place: number, places: number[]) => void;
}

export const RIVALS = ["Zippy Zoe", "Dashing Dan", "Hoppy Hana"];
const MEDAL = ["🥇", "🥈", "🥉", "🎗️"];
const PLACE = ["1st", "2nd", "3rd", "4th"];
const TRACK = 24, LANE = 2.4, PIT = 11, STARS = 14;
export type Game = "dash" | "hurdles" | "statues" | "jump" | "stars";
export const GAMES: Game[] = ["dash", "hurdles", "statues", "jump", "stars"];
const GAME_NAME: Record<Game, string> = { dash: "Dash", hurdles: "Hurdles", statues: "Stop and Go", jump: "Long Jump", stars: "Star Scramble" };
const HURDLES = [5, 10, 15, 20]; // metres from the start
type State = "idle" | "ready" | "dash" | "between" | "jumpIntro" | "jump" | "jumpRivals" | "starsIntro" | "stars" | "podium";

interface Rival { p: Player; name: string; tag: THREE.Sprite; pos: THREE.Vector3; home: THREE.Vector3; to: THREE.Vector3 | null; speed: number; face: number; air: { from: number; len: number; t: number; dur: number } | null; score: number; done: boolean; wait: number; slip: boolean }
interface Star { mesh: THREE.Mesh; x: number; z: number; live: boolean; born: number }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class SportsDay {
  readonly group = new THREE.Group();
  state: State = "idle";
  private t = 0;          // seconds in this state
  private clock = 0;      // seconds since GO in a timed game
  private rivals: Rival[] = [];
  private stars: Star[] = [];
  private starGeo: THREE.BufferGeometry;
  private starMat: THREE.MeshStandardMaterial;
  private owned: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
  private medals: THREE.Sprite[] = [];
  private lastCount = "";
  // results
  /** Points so far: the child first, then the three athletes. */
  points = [0, 0, 0, 0];
  /** The child's place in each game so far (1–4). */
  places: number[] = [];
  /** Today's three games, and which one we are on. */
  plan: Game[] = [];
  private gi = 0;
  private lastPlan = "";
  /** Which race is being run on the track: a plain dash, hurdles, or stop and go. */
  private race: "dash" | "hurdles" | "statues" = "dash";
  // hurdles: a bar per lane per hurdle; how often the child has knocked each one
  private bars: THREE.Mesh[][] = [];
  private hurdleGroup = new THREE.Group();
  private knocks = [0, 0, 0, 0];
  private prevX = 0;
  // stop and go
  private signal: "go" | "stop" = "go";
  private signalT = 0;
  private caught = false;
  // the dash
  private kidTime = 0;
  private finished: number[] = []; // who has finished, in order (0 = the child)
  // the long jump
  tries = 0;
  best = 0;
  private wasGround = true;
  private airT = 0;
  private jumpNow = 0;   // which athlete is jumping
  private rivalJumps = [0, 0, 0];
  // the scramble
  private got = [0, 0, 0, 0];
  private spawned = 0;
  private spawnT = 0;
  private retarget = 0;
  /** When the big words go away (on the game's clock). */
  private hideBig = 1;

  // places on the field (the track runs west, toward −x)
  readonly startX: number; readonly finishX: number;
  readonly laneZ: number[];
  readonly boardX: number; readonly runZ: number;
  readonly sign: THREE.Vector3;
  private readonly mats: THREE.Vector3[];

  constructor(private readonly ctx: SportsCtx, readonly fx: number, readonly fz: number) {
    this.startX = fx + TRACK / 2;
    this.finishX = fx - TRACK / 2;
    this.laneZ = [0, 1, 2, 3].map((i) => fz - 7 + i * LANE);
    this.boardX = fx + 1;
    this.runZ = fz + 6.2;
    const y = ctx.ground(fx, fz);
    this.sign = new THREE.Vector3(fx + 14.4, y, fz + 3.4);
    this.mats = [[0, 0], [-2.2, 0.35], [2.2, 0.35], [4.4, 0.7]].map(([dx, dz]) => new THREE.Vector3(fx + dx, y, fz + 11 + dz));
    this.starGeo = this.makeStarGeo();
    this.starMat = new THREE.MeshStandardMaterial({ color: 0xffd23d, emissive: 0x8a5a00, roughness: 0.35, metalness: 0.3 });
    this.owned.push(this.starGeo, this.starMat);
    this.build(y);
    ctx.scene.add(this.group);
    for (let i = 0; i < 3; i++) {
      const p = ctx.makeRival(i);
      const home = new THREE.Vector3(fx + 13.4, y, fz - 5.5 + i * 1.7);
      const tag = makeTextSprite(RIVALS[i], { bg: "rgba(20,160,120,0.92)", fg: "#ffffff", size: 44, height: 0.38 });
      tag.position.y = 2.25;
      p.group.add(tag);
      p.pos.copy(home);
      ctx.scene.add(p.group);
      this.rivals.push({ p, name: RIVALS[i], tag, pos: home.clone(), home, to: null, speed: 0, face: -Math.PI / 2, air: null, score: 0, done: false, wait: 0, slip: false });
    }
  }

  private makeStarGeo(): THREE.BufferGeometry {
    const s = new THREE.Shape();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 0.2 : 0.44;
      if (i) s.lineTo(Math.cos(a) * r, -Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, -Math.sin(a) * r);
    }
    s.closePath();
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.12, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 });
    g.translate(0, 0, -0.06);
    return g;
  }

  /** The field's furniture: lanes, the sandpit, the banner, flags, the three mats. */
  private build(y: number): void {
    const mat = (color: number, extra: THREE.MeshStandardMaterialParameters = {}) => { const m = new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...extra }); this.owned.push(m); return m; };
    const add = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, yy: number, z: number, shadow = false) => {
      this.owned.push(geo);
      const mesh = new THREE.Mesh(geo, m);
      mesh.position.set(x, yy, z);
      mesh.castShadow = shadow;
      mesh.receiveShadow = true;
      this.group.add(mesh);
      return mesh;
    };
    const flat = (w: number, d: number) => { const g = new THREE.PlaneGeometry(w, d); g.rotateX(-Math.PI / 2); return g; };
    const { fx, fz, startX, finishX } = this;
    const mid = (this.laneZ[0] + this.laneZ[3]) / 2;
    // the track: a clay strip with white lane lines, a start and a chequered finish
    add(flat(TRACK + 5, LANE * 4 + 0.6), mat(0xd9825a), fx, y + 0.012, mid);
    const white = mat(0xffffff);
    for (let i = 0; i <= 4; i++) add(flat(TRACK + 5, 0.09), white, fx, y + 0.02, this.laneZ[0] - LANE / 2 + i * LANE);
    add(flat(0.16, LANE * 4), white, startX, y + 0.022, mid);
    const dark = mat(0x2b2b33);
    for (let i = 0; i < 16; i++) for (let k = 0; k < 2; k++) add(flat(0.3, LANE / 4), (i + k) % 2 ? white : dark, finishX - 0.15 - k * 0.3, y + 0.022, this.laneZ[0] - LANE / 2 + (i + 0.5) * (LANE / 4));
    // lane numbers at the start
    for (let i = 0; i < 4; i++) {
      const n = makeTextSprite(String(i + 1), { bg: "rgba(255,255,255,0.95)", fg: "#c0461b", size: 46, height: 0.5 });
      n.position.set(startX + 1.5, y + 0.45, this.laneZ[i]);
      this.group.add(n);
      this.medals.push(n); // (disposed with the rest)
    }
    // the long jump: a runway, the white board, and the sand
    add(flat(TRACK / 2 + 1, 1.5), mat(0xd9825a), (startX + this.boardX) / 2 + 0.25, y + 0.012, this.runZ);
    add(flat(0.3, 1.5), white, this.boardX, y + 0.022, this.runZ);
    add(new THREE.BoxGeometry(PIT, 0.1, 3.2), mat(0xf2dba6), this.boardX - 0.4 - PIT / 2, y + 0.02, this.runZ);
    for (let m = 1; m <= 10; m++) add(flat(0.05, 0.5), mat(0xc9a86a), this.boardX - m, y + 0.075, this.runZ - 1.3);
    // the way in: two posts and a banner
    const post = mat(0xffffff);
    // (between the track and the runway, so it is never in the way of the view down either of them)
    const gz = fz + 3.4;
    for (const dz of [-2.1, 2.1]) add(new THREE.CylinderGeometry(0.11, 0.13, 3.6, 10), post, fx + 16.4, y + 1.8, gz + dz, true);
    add(new THREE.BoxGeometry(0.12, 0.8, 4.4), mat(0x3b82f6), fx + 16.4, y + 3.3, gz, true);
    // the words are painted on, one side each (a floating label turns to the camera, and two of them overlap)
    const cv = document.createElement("canvas");
    cv.width = 1024; cv.height = 186;
    const c = cv.getContext("2d")!;
    c.fillStyle = "#2f6fe0"; c.fillRect(0, 0, cv.width, cv.height);
    c.fillStyle = "#ffffff"; c.textAlign = "center"; c.textBaseline = "middle";
    c.font = '900 104px "Comic Sans MS", "Chalkboard SE", "Baloo 2", system-ui, sans-serif';
    c.fillText("🏅 SPORTS DAY 🏅", cv.width / 2, cv.height / 2 + 6, cv.width - 40);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    this.owned.push(tex);
    const words = mat(0xffffff, { map: tex });
    for (const side of [-1, 1]) add(new THREE.PlaneGeometry(4.4, 0.8), words, fx + 16.4 + side * 0.07, y + 3.3, gz).rotation.y = (side * Math.PI) / 2;
    // bunting round the track: little flags on a line of posts
    const cols = [0xff6b6b, 0xffd23d, 0x4ecbd9, 0x7ed957, 0xb197fc];
    const flag = new THREE.ConeGeometry(0.16, 0.34, 3);
    flag.rotateX(Math.PI);
    this.owned.push(flag);
    for (let i = 0; i <= 12; i++) {
      const x = startX + 2 - (i * (TRACK + 4)) / 12, z = this.laneZ[0] - LANE / 2 - 1.1;
      if (i % 3 === 0) add(new THREE.CylinderGeometry(0.05, 0.05, 1.7, 6), post, x, y + 0.85, z);
      const f = new THREE.Mesh(flag, mat(cols[i % cols.length], { side: THREE.DoubleSide }));
      f.position.set(x - 1.2, y + 1.5 - Math.sin((i % 3) / 3 * Math.PI) * 0.0, z);
      this.group.add(f);
    }
    // the three mats (and one for fourth, a little to the side: everyone has a place)
    const matCols = [0xffd23d, 0xcfd6e0, 0xd99a5b, 0x9be38f];
    this.mats.forEach((m, i) => {
      add(new THREE.CylinderGeometry(0.85, 0.9, 0.06 + (3 - i) * 0.0, 20), mat(matCols[i]), m.x, y + 0.03, m.z);
      const n = makeTextSprite(i < 3 ? String(i + 1) : "🎗️", { bg: "rgba(0,0,0,0)", fg: "#5a3a00", size: 54, height: 0.5 });
      n.position.set(m.x, y + 0.3, m.z + 1.05);
      this.group.add(n);
      this.medals.push(n);
    });
    // the hurdles: a striped bar on two little posts in every lane (only out for the Hurdles)
    const barGeo = new THREE.BoxGeometry(0.07, 0.09, LANE * 0.78);
    const legGeo = new THREE.BoxGeometry(0.06, 0.45, 0.06);
    this.owned.push(barGeo, legGeo);
    const barM = mat(0xffffff), legM = mat(0xe2574c);
    HURDLES.forEach((d, h) => {
      this.bars[h] = [];
      for (let lane = 0; lane < 4; lane++) {
        const bar = new THREE.Mesh(barGeo, barM);
        bar.position.set(startX - d, y + 0.47, this.laneZ[lane]);
        bar.castShadow = true;
        this.hurdleGroup.add(bar);
        this.bars[h].push(bar);
        for (const dz of [-LANE * 0.36, LANE * 0.36]) { const leg = new THREE.Mesh(legGeo, legM); leg.position.set(startX - d, y + 0.225, this.laneZ[lane] + dz); this.hurdleGroup.add(leg); }
      }
    });
    this.hurdleGroup.visible = false;
    this.group.add(this.hurdleGroup);
    // the sign where it starts
    add(new THREE.CylinderGeometry(0.06, 0.07, 1.5, 8), mat(0x8a5a33), this.sign.x, y + 0.75, this.sign.z, true);
    const s = makeTextSprite("🏅 Sports Day: start here!", { bg: "rgba(255,244,200,0.96)", fg: "#7a4600", size: 44, height: 0.42 });
    s.position.set(this.sign.x, y + 1.75, this.sign.z);
    this.group.add(s);
    this.medals.push(s);
  }

  get active(): boolean { return this.state !== "idle"; }
  /** Is the child at the sign (to start)? */
  atSign(pos: THREE.Vector3): boolean {
    return Math.hypot(pos.x - this.sign.x, pos.z - this.sign.z) < 2.2 && Math.abs(pos.y - this.sign.y) < 2;
  }

  // ── running the day ────────────────────────────────────────────────────
  /** Start a Sports Day: three games, a different mix from last time (or the ones asked for). */
  start(plan?: Game[]): void {
    if (this.active) return;
    this.points = [0, 0, 0, 0];
    this.places = [];
    this.clearMedals();
    if (plan?.length) this.plan = plan.slice();
    else {
      // one race on the track, then two of the others; never the same three twice running
      for (let tries = 0; tries < 8; tries++) {
        const races: Game[] = ["dash", "hurdles", "statues"].sort(() => Math.random() - 0.5) as Game[];
        const rest: Game[] = [...races.slice(1), "jump", "stars"].sort(() => Math.random() - 0.5).slice(0, 2) as Game[];
        this.plan = [races[0], ...rest];
        if (this.plan.join() !== this.lastPlan) break;
      }
    }
    this.lastPlan = this.plan.join();
    this.gi = 0;
    this.ctx.sfx("whistle");
    const names = this.plan.map((g) => `the ${GAME_NAME[g]}`);
    this.ctx.say(`🏅 Welcome to Sports Day! Today's games: ${names[0]}, ${names[1]} and ${names[2]}. Do your best, and cheer for your friends! "Let us run with patience the race that is set before us." (Hebrews 12:1)`);
    this.begin();
  }

  /** Set up the game we are on. */
  private begin(): void {
    const g = this.plan[this.gi];
    const kid = this.ctx.kid();
    this.hurdleGroup.visible = g === "hurdles";
    if (g === "dash" || g === "hurdles" || g === "statues") {
      this.race = g;
      if (g === "hurdles") this.ctx.say("🏃 The Hurdles! Run, and JUMP over each little hurdle. Knock one and you have to hop it again.");
      if (g === "statues") this.ctx.say("🚦 Stop and Go! Run when it says GO. When it says STOP, stand as still as a statue! Move, and it's a few steps back.");
      this.toDash();
    } else if (g === "jump") {
      this.ctx.big("🦘", "The Long Jump");
      this.ctx.say("🦘 The Long Jump! Run, JUMP at the white board, and land in the sand. Three tries: your longest counts.");
      this.tries = 0; this.best = 0;
      this.rivals.forEach((r, i) => this.snap(r, this.startX + 1.6, this.runZ + 2.6 + i * 1.3, Math.PI));
      this.newTry();
      this.go("jumpIntro");
    } else {
      this.ctx.big("⭐", "The Star Scramble");
      this.ctx.say("⭐ The Star Scramble! Stars are popping up all over the field. Run and gather as many as you can!");
      this.place(kid, this.fx + 3, this.fz - 1.5, -Math.PI / 2);
      this.rivals.forEach((r, i) => this.snap(r, this.fx + [-4, 5, -2][i], this.fz + [4, 4.5, -7][i], Math.PI));
      this.got = [0, 0, 0, 0];
      this.spawned = 0; this.spawnT = 0; this.retarget = 0;
      this.go("starsIntro");
    }
  }

  private go(s: State): void { this.state = s; this.t = 0; this.lastCount = ""; }
  private place(kid: Player, x: number, z: number, face: number, front = false): void {
    kid.respawn(x, this.ctx.ground(x, z), z);
    kid.invuln = 0;
    kid.facing = face;
    kid.group.rotation.y = face;
    // (the view swings round too, so "forward" on the stick is down the track)
    this.ctx.view(face, front);
  }
  private send(r: Rival, x: number, z: number, speed: number): void { r.to = new THREE.Vector3(x, 0, z); r.speed = speed; r.done = false; }
  private snap(r: Rival, x: number, z: number, face: number): void { r.pos.set(x, this.ctx.ground(x, z), z); r.to = null; r.face = face; r.air = null; }

  private toDash(): void {
    this.go("ready");
    this.finished = [];
    this.kidTime = 0;
    this.knocks = [0, 0, 0, 0];
    this.signal = "go"; this.signalT = 0; this.caught = false;
    for (const row of this.bars) for (const b of row) b.rotation.z = 0;
    for (const r of this.rivals) { r.wait = 0; r.slip = false; }
    // the child has lane 2; the athletes the others
    this.place(this.ctx.kid(), this.startX + 0.6, this.laneZ[1], -Math.PI / 2);
    [0, 2, 3].forEach((lane, i) => this.snap(this.rivals[i], this.startX + 0.6, this.laneZ[lane], -Math.PI / 2));
  }

  /** 3, 2, 1, GO! (returns true once it's GO) */
  private count(label: string): boolean {
    const n = this.t < 1.2 ? label : this.t < 2.2 ? "3" : this.t < 3.2 ? "2" : this.t < 4.2 ? "1" : "GO!";
    if (n !== this.lastCount) {
      this.lastCount = n;
      this.ctx.big(n, n === label ? "Get ready…" : n === "GO!" ? "" : "On your marks…");
      this.ctx.sfx(n === "GO!" ? "whistle" : n === label ? "ui" : "pop");
    }
    return this.t >= 4.2;
  }

  /** Who came where: the scores highest first (or lowest for a race), a tie going to the child. */
  private rank(scores: number[], lowWins: boolean): number[] {
    const order = [0, 1, 2, 3].sort((a, b) => (lowWins ? scores[a] - scores[b] : scores[b] - scores[a]) || a - b);
    const place = [0, 0, 0, 0];
    order.forEach((who, i) => { place[who] = i + 1; this.points[who] += 4 - i; });
    this.places.push(place[0]);
    return place;
  }

  private tell(game: string, place: number, detail: string): void {
    this.ctx.big(MEDAL[place - 1], place === 1 ? `You won the ${game}!` : `${PLACE[place - 1]} in the ${game}`);
    this.ctx.sfx(place === 1 ? "win" : "checkpoint");
    const k = this.ctx.kid();
    this.ctx.burst(k.pos.x, k.pos.y + 1.6, k.pos.z, [0xffd23d, 0xcfd6e0, 0xd99a5b, 0x9be38f][place - 1], place === 1 ? 30 : 14);
    this.ctx.say(`${MEDAL[place - 1]} ${game}: ${place === 1 ? "you won!" : place === 4 ? "well run! Everyone gets a ribbon." : `you came ${PLACE[place - 1]}!`} ${detail}`);
  }

  update(dt: number): void {
    this.t += dt;
    const kid = this.ctx.kid();
    const s = this.state;
    if (s !== "idle" && s !== "podium" && Math.hypot(kid.pos.x - this.fx, kid.pos.z - this.fz) > 30) { this.stop("🏅 Sports Day is paused. Come back to the field any time!"); return; }

    if (s === "ready") {
      // held on the line until GO
      if (kid.pos.x < this.startX + 0.55) { kid.pos.x = this.startX + 0.6; kid.vel.x = Math.max(0, kid.vel.x); }
      if (this.count(this.race === "dash" ? "The Dash" : this.race === "hurdles" ? "The Hurdles" : "Stop and Go")) {
        this.go("dash");
        this.clock = 0;
        this.prevX = kid.pos.x;
        this.signalT = rnd(2.2, 3.2);
        // (a little slower for the hurdles and for stop and go: the child loses time jumping and stopping)
        const slow = this.race === "dash" ? 0 : this.race === "hurdles" ? 0.5 : 0.9;
        const speeds = [rnd(5.5, 6.0), rnd(5.9, 6.4), rnd(6.3, 6.7)].map((v) => v - slow).sort(() => Math.random() - 0.5);
        [0, 2, 3].forEach((lane, i) => this.send(this.rivals[i], this.finishX - 1.5, this.laneZ[lane], speeds[i]));
      }
    } else if (s === "dash") {
      this.clock += dt;
      if (this.t > 1 && this.race !== "statues") this.ctx.big(null);
      if (this.race === "hurdles") this.runHurdles(kid);
      if (this.race === "statues") this.runStatues(dt, kid);
      this.prevX = kid.pos.x;
      if (!this.finished.includes(0) && kid.pos.x <= this.finishX) { this.finished.push(0); this.kidTime = this.clock; this.ctx.sfx("star"); }
      this.rivals.forEach((r, i) => { if (!this.finished.includes(i + 1) && r.pos.x <= this.finishX) { this.finished.push(i + 1); r.score = this.clock; } });
      // over when everyone is home, or a little after the last athlete (the child is then 4th)
      const waited = this.finished.length === 3 && !this.finished.includes(0) && this.clock > Math.max(...this.rivals.map((r) => r.score)) + 5;
      if (this.finished.length === 4 || waited) {
        if (waited) { this.finished.push(0); this.kidTime = 99; }
        const times = [this.kidTime, ...this.rivals.map((r) => r.score)];
        const place = this.rank(times, true);
        const first = place.indexOf(1);
        this.rivals.forEach((r) => { r.wait = 0; });
        this.tell(GAME_NAME[this.race], place[0], this.kidTime < 99 ? `Your time: ${this.kidTime.toFixed(1)} seconds.${first ? ` ${this.rivals[first - 1].name} was first.` : ""}` : "");
        this.go("between");
      }
    } else if (s === "between") {
      // a breath between games, then the next one (or the mats)
      if (this.t > 3.6) {
        this.gi++;
        if (this.gi < this.plan.length) this.begin(); else this.toPodium();
      }
    } else if (s === "jumpIntro") {
      if (this.t > 2.4) { this.ctx.big(null); this.go("jump"); }
    } else if (s === "jump") {
      // a jump is measured from the board to where the feet come down in the sand
      if (!kid.onGround) this.airT += dt;
      if (kid.onGround && !this.wasGround && this.airT > 0.22 && kid.pos.x < this.boardX - 0.2 && Math.abs(kid.pos.z - this.runZ) < 2.6) this.landed(this.boardX - kid.pos.x);
      else if (kid.onGround && kid.pos.x < this.boardX - PIT - 1) this.landed(0);
      else if (this.t > 16) this.landed(0);
      if (kid.onGround) this.airT = 0;
      this.wasGround = kid.onGround;
    } else if (s === "jumpRivals") {
      const r = this.rivals[this.jumpNow];
      if (r && !r.to && !r.air && r.done) {
        // landed: on to the next athlete
        this.ctx.burst(r.pos.x, r.pos.y + 0.2, r.pos.z, 0xf2dba6, 10);
        this.ctx.say(`🦘 ${r.name}: ${this.rivalJumps[this.jumpNow].toFixed(1)} m`);
        this.snap(r, this.startX + 1.6, this.runZ + 2.6 + this.jumpNow * 1.3, Math.PI);
        this.jumpNow++;
        r.done = false;
        if (this.jumpNow < 3) this.rivalRun(); else {
          const place = this.rank([this.best, ...this.rivalJumps], false);
          this.tell("Long Jump", place[0], `Your longest: ${this.best.toFixed(1)} m.`);
          this.go("between");
        }
      }
    } else if (s === "starsIntro") {
      if (this.count("Star Scramble")) { this.go("stars"); this.clock = 0; this.hideBig = 1; }
    } else if (s === "stars") {
      this.clock += dt;
      if (this.hideBig > 0 && this.clock > this.hideBig) { this.ctx.big(null); this.hideBig = 0; }
      this.runStars(dt, kid);
    } else if (s === "podium") {
      if (this.t > 2.5) this.ctx.big(null);
      if (this.t > 9) { this.go("idle"); this.hurdleGroup.visible = false; this.rivals.forEach((r) => { r.wait = 0; this.send(r, r.home.x, r.home.z, 3); }); this.clearMedals(); }
    }

    for (const m of this.stars) if (m.live) { m.mesh.rotation.y += dt * 2.2; m.mesh.position.y = this.ctx.ground(m.x, m.z) + 0.9 + Math.sin(this.t * 3 + m.x) * 0.12; const k = Math.min(1, (this.t - m.born) * 3); m.mesh.scale.setScalar(k < 0 ? 1 : 0.3 + 0.7 * Math.min(1, Math.max(0, k))); }
    this.moveRivals(dt);
  }

  /** The Hurdles: run over a hurdle without jumping and it's knocked, and the child is put back a step to hop it. */
  private runHurdles(kid: Player): void {
    const ground = this.ctx.ground(kid.pos.x, kid.pos.z);
    HURDLES.forEach((d, h) => {
      const hx = this.startX - d;
      if (!(this.prevX > hx && kid.pos.x <= hx) || this.knocks[h] >= 2) return; // (not crossing it now, or it is down for good)
      if (kid.pos.y - ground > 0.32) { this.ctx.sfx("pop"); return; }              // cleared it!
      this.knocks[h]++;
      this.bars[h][1].rotation.z = this.knocks[h] >= 2 ? 1.45 : 0.5;
      this.ctx.sfx("checkpoint");
      this.ctx.burst(hx, ground + 0.5, kid.pos.z, 0xffffff, 8);
      if (this.knocks[h] >= 2) return; // knocked twice: it stays down, on you go
      kid.pos.x = hx + 1.1;
      kid.vel.x = 0;
      this.ctx.say("🏃 Bump! Hop over the hurdle: press JUMP just before it.");
    });
    // the athletes hop each one (a little skip in their stride), and now and then clip one and lose a moment
    for (const r of this.rivals) {
      if (!r.to) continue;
      for (const d of HURDLES) {
        const hx = this.startX - d, before = r.pos.x - hx;
        if (before > 0 && before < 0.12 && r.wait <= 0 && !r.slip) { r.slip = true; if (Math.random() < 0.16) r.wait = 0.55; }
      }
      if (!HURDLES.some((d) => { const b = r.pos.x - (this.startX - d); return b > -0.3 && b < 0.3; })) r.slip = false;
    }
  }

  /** How high an athlete is off the ground just now (hopping a hurdle). */
  private hopOf(r: Rival): number {
    if (this.state !== "dash" || this.race !== "hurdles" || !r.to) return 0;
    let up = 0;
    for (const d of HURDLES) { const b = (r.pos.x - (this.startX - d)) / 1.0; if (Math.abs(b) < 1) up = Math.max(up, Math.cos((b * Math.PI) / 2) * 0.62); }
    return up;
  }

  /** Stop and Go: GO and STOP take turns; whoever is still moving a moment after STOP goes back a few steps. */
  private runStatues(dt: number, kid: Player): void {
    this.signalT -= dt;
    if (this.signalT <= 0) {
      this.signal = this.signal === "go" ? "stop" : "go";
      this.signalT = this.signal === "go" ? rnd(1.8, 3.0) : rnd(1.5, 2.2);
      this.caught = false;
      this.ctx.sfx(this.signal === "go" ? "whistle" : "ui");
      this.ctx.big(this.signal === "go" ? "🟢 GO!" : "🔴 STOP!", this.signal === "go" ? "Run!" : "Stand like a statue!");
      for (const r of this.rivals) {
        // an athlete wobbles now and then, and goes back like anybody else
        if (this.signal === "stop") { r.wait = this.signalT + rnd(0.05, 0.3); if (r.to && Math.random() < 0.14) r.pos.x = Math.min(this.startX + 0.6, r.pos.x + 4); }
      }
    }
    // (a moment's grace after STOP: little legs need time to stop)
    if (this.signal === "stop" && this.caught && !this.finished.includes(0)) {
      // sent back once: then held still until GO (one setback, however long the stick is held)
      kid.pos.x = this.heldX;
      kid.vel.x = 0; kid.vel.z = 0;
    } else if (this.signal === "stop" && !this.finished.includes(0)) {
      this.graceT += dt;
      if (this.graceT > 0.5 && Math.hypot(kid.vel.x, kid.vel.z) > 0.9) {
        this.caught = true;
        kid.pos.x = this.heldX = Math.min(this.startX + 0.6, kid.pos.x + 4);
        kid.vel.x = 0; kid.vel.z = 0;
        this.ctx.sfx("checkpoint");
        this.ctx.say("🚦 Oops, you moved! A few steps back. Stand as still as a statue on STOP.");
      }
    } else this.graceT = 0;
  }
  private graceT = 0;
  private heldX = 0;

  private newTry(): void {
    this.tries++;
    this.place(this.ctx.kid(), this.startX + 0.4, this.runZ, -Math.PI / 2);
    this.wasGround = true;
    this.airT = 0;
  }

  /** The child's jump came down (0 = no jump that time). */
  private landed(d: number): void {
    const m = Math.round(Math.max(0, Math.min(d, PIT)) * 10) / 10;
    const k = this.ctx.kid();
    if (m > 0) { this.ctx.burst(k.pos.x, k.pos.y + 0.2, k.pos.z, 0xf2dba6, 16); this.ctx.sfx("star"); }
    const better = m > this.best;
    this.best = Math.max(this.best, m);
    if (this.tries < 3) {
      this.ctx.say(m > 0 ? `🦘 ${m.toFixed(1)} m!${better && this.tries > 1 ? " Your longest yet!" : ""} Try ${this.tries + 1} of 3…` : `🦘 No jump that time. Run, then JUMP at the white board! Try ${this.tries + 1} of 3…`);
      this.newTry();
      this.t = 0;
      return;
    }
    this.ctx.say(m > 0 ? `🦘 ${m.toFixed(1)} m! Your longest is ${this.best.toFixed(1)} m. Now watch the others jump!` : `🦘 Your longest is ${this.best.toFixed(1)} m. Now watch the others jump!`);
    // out of the way to watch
    this.place(k, this.boardX + 3, this.runZ + 3.4, Math.PI);
    // their jumps: near the child's, a little either side, so it is always a contest
    const base = Math.max(2.2, Math.min(this.best, PIT - 1.5));
    this.rivalJumps = [base * rnd(0.72, 0.9), base * rnd(0.82, 0.98), base * rnd(0.9, 1.06)].map((v) => Math.round(Math.max(1.5, Math.min(v, PIT - 0.5)) * 10) / 10).sort(() => Math.random() - 0.5);
    this.jumpNow = 0;
    this.go("jumpRivals");
    this.rivalRun();
  }

  /** An athlete takes their run-up. */
  private rivalRun(): void {
    const r = this.rivals[this.jumpNow];
    this.snap(r, this.boardX + 7, this.runZ, -Math.PI / 2);
    this.send(r, this.boardX, this.runZ, 6.2);
    r.air = null;
    r.done = false;
  }

  private runStars(dt: number, kid: Player): void {
    // stars pop up a few at a time
    this.spawnT -= dt;
    const live = this.stars.filter((m) => m.live).length;
    if (this.spawned < STARS && live < 5 && this.spawnT <= 0) {
      this.spawnT = 0.9;
      for (let tries = 0; tries < 12; tries++) {
        const a = rnd(0, Math.PI * 2), d = rnd(2, 11.5);
        const x = this.fx + Math.cos(a) * d, z = this.fz + Math.sin(a) * d * 0.8;
        // (not on top of anybody: nobody gets one for free)
        if ([kid.pos, ...this.rivals.map((r) => r.pos)].some((p) => Math.hypot(p.x - x, p.z - z) < 4)) continue;
        const mesh = new THREE.Mesh(this.starGeo, this.starMat);
        mesh.position.set(x, this.ctx.ground(x, z) + 0.9, z);
        mesh.castShadow = true;
        this.group.add(mesh);
        this.stars.push({ mesh, x, z, live: true, born: this.t });
        this.spawned++;
        this.ctx.sfx("pop");
        break;
      }
    }
    // gathering
    const take = (who: number, pos: THREE.Vector3) => {
      for (const m of this.stars) {
        if (!m.live || Math.hypot(pos.x - m.x, pos.z - m.z) > 1.15) continue;
        m.live = false;
        this.group.remove(m.mesh);
        this.got[who]++;
        this.ctx.burst(m.x, pos.y + 1, m.z, 0xffd23d, 10);
        if (who === 0) { this.ctx.sfx("star"); this.ctx.big(`⭐ ${this.got[0]}`, ""); this.hideBig = this.clock + 0.8; }
      }
    };
    take(0, kid.pos);
    this.rivals.forEach((r, i) => take(i + 1, r.pos));
    // the athletes each go for the nearest star nobody nearer is after
    this.retarget -= dt;
    if (this.retarget <= 0) {
      this.retarget = 0.45;
      const live2 = this.stars.filter((m) => m.live);
      const taken = new Set<Star>();
      this.rivals.forEach((r, i) => {
        const pick = live2.filter((m) => !taken.has(m)).sort((a, b) => Math.hypot(a.x - r.pos.x, a.z - r.pos.z) - Math.hypot(b.x - r.pos.x, b.z - r.pos.z))[0];
        if (pick) { taken.add(pick); this.send(r, pick.x, pick.z, [4.3, 4.7, 5.0][i]); } else r.to = null;
      });
    }
    if ((this.spawned >= STARS && !this.stars.some((m) => m.live)) || this.clock > 40) {
      for (const m of this.stars) if (m.live) this.group.remove(m.mesh);
      this.stars = [];
      this.rivals.forEach((r) => { r.to = null; });
      const place = this.rank(this.got, false);
      this.tell("Star Scramble", place[0], `You gathered ${this.got[0]} ${this.got[0] === 1 ? "star" : "stars"}.`);
      this.go("between");
    }
  }

  /** The end: everyone to their mat, medals overhead. */
  private toPodium(): void {
    const order = [0, 1, 2, 3].sort((a, b) => this.points[b] - this.points[a] || a - b);
    const kid = this.ctx.kid();
    order.forEach((who, i) => {
      const m = this.mats[i];
      if (who === 0) this.place(kid, m.x, m.z, Math.PI, true);
      else this.snap(this.rivals[who - 1], m.x, m.z, Math.PI);
      const s = makeTextSprite(MEDAL[i], { bg: "rgba(0,0,0,0)", fg: "#ffffff", size: 64, height: 0.6 });
      s.position.set(m.x, m.y + 2.9, m.z);
      this.ctx.scene.add(s);
      this.podiumMedals.push(s);
    });
    const place = order.indexOf(0) + 1;
    this.ctx.big(MEDAL[place - 1], place === 1 ? "Sports Day champion!" : `${PLACE[place - 1]} place. Well played!`);
    this.ctx.sfx("fireworks");
    for (const m of this.mats.slice(0, 3)) this.ctx.burst(m.x, m.y + 2, m.z, 0xffd23d, 22);
    this.rivals.forEach((r) => r.p.dance?.());
    kid.dance?.();
    this.go("podium");
    this.ctx.done(place, this.places.slice());
  }
  private podiumMedals: THREE.Sprite[] = [];
  private clearMedals(): void {
    for (const s of this.podiumMedals) { this.ctx.scene.remove(s); disposeSprite(s); }
    this.podiumMedals = [];
  }

  /** Stop part-way (the child wandered off, or the world is closing). */
  stop(why = ""): void {
    if (!this.active) return;
    for (const m of this.stars) if (m.live) this.group.remove(m.mesh);
    this.stars = [];
    this.clearMedals();
    this.ctx.big(null);
    this.hurdleGroup.visible = false;
    this.rivals.forEach((r) => { r.air = null; r.wait = 0; this.send(r, r.home.x, r.home.z, 3.5); });
    this.go("idle");
    if (why) this.ctx.say(why);
  }

  /** Walk, run and jump the athletes (they are drawn like a friend playing online: by where they are and how fast). */
  private moveRivals(dt: number): void {
    for (const r of this.rivals) {
      let vx = 0, vz = 0, onGround = true;
      if (r.air) {
        // a jump: a smooth arc from the board to the landing
        r.air.t += dt;
        const k = Math.min(1, r.air.t / r.air.dur);
        r.pos.x = r.air.from - r.air.len * k;
        r.pos.y = this.ctx.ground(r.pos.x, r.pos.z) + Math.sin(k * Math.PI) * (0.5 + r.air.len * 0.16);
        vx = -r.air.len / r.air.dur;
        onGround = false;
        if (k >= 1) { r.air = null; r.done = true; r.pos.y = this.ctx.ground(r.pos.x, r.pos.z); }
      } else if (r.to && r.wait > 0) {
        // stock still (STOP!), or picking themselves up after clipping a hurdle
        r.wait -= dt;
        r.pos.y = this.ctx.ground(r.pos.x, r.pos.z);
      } else if (r.to) {
        const dx = r.to.x - r.pos.x, dz = r.to.z - r.pos.z, d = Math.hypot(dx, dz);
        if (d < 0.12) {
          r.to = null;
          if (this.state === "jumpRivals" && r === this.rivals[this.jumpNow]) r.air = { from: r.pos.x, len: this.rivalJumps[this.jumpNow], t: 0, dur: 0.75 };
          else r.done = true;
        } else {
          const step = Math.min(d, r.speed * dt);
          vx = (dx / d) * r.speed; vz = (dz / d) * r.speed;
          r.pos.x += (dx / d) * step; r.pos.z += (dz / d) * step;
          r.face = Math.atan2(dx, dz);
        }
        const up = this.hopOf(r);
        r.pos.y = this.ctx.ground(r.pos.x, r.pos.z) + up;
        if (up > 0.05) onGround = false;
      } else r.pos.y = this.ctx.ground(r.pos.x, r.pos.z);
      r.p.applyRemote(dt, r.pos.x, r.pos.y, r.pos.z, vx, 0, vz, onGround, false, false, r.face, false);
      // (standing still they face where they were told to: the track, the sandpit, the crowd)
      if (!vx && !vz) { r.p.facing = r.face; r.p.group.rotation.y = r.face; }
    }
  }

  /** For tests: a jump of this length has just come down. */
  testLand(d: number): void {
    if (this.state === "jump") this.landed(d);
  }

  /** For tests: what is going on. */
  debug(): Record<string, unknown> {
    return {
      state: this.state, game: this.plan[this.gi] ?? null, plan: this.plan.slice(), signal: this.signal, knocks: this.knocks.slice(), hurdles: HURDLES.map((d) => this.startX - d), t: +this.t.toFixed(2), points: this.points.slice(), places: this.places.slice(), tries: this.tries, best: this.best,
      startX: this.startX, finishX: this.finishX, laneZ: this.laneZ.slice(), boardX: this.boardX, runZ: this.runZ, sign: [this.sign.x, this.sign.y, this.sign.z],
      center: [this.fx, this.fz], got: this.got.slice(), rivalJumps: this.rivalJumps.slice(),
      stars: this.stars.filter((m) => m.live).map((m) => [m.x, m.z]),
      rivals: this.rivals.map((r) => ({ name: r.name, at: [+r.pos.x.toFixed(2), +r.pos.y.toFixed(2), +r.pos.z.toFixed(2)] })),
      mats: this.mats.map((m) => [m.x, m.z]),
    };
  }

  dispose(): void {
    this.stop();
    this.clearMedals();
    for (const r of this.rivals) { disposeSprite(r.tag); this.ctx.scene.remove(r.p.group); }
    for (const s of this.medals) disposeSprite(s);
    this.ctx.scene.remove(this.group);
    for (const o of this.owned) o.dispose();
  }
}
