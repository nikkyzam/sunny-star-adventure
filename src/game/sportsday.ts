/**
 * sportsday.ts — Sports Day: three quick party games on the Sports Field, against three friendly
 * young athletes who live there.
 *
 * Each Sports Day is three of these ten, a different mix each time (or one game, picked from the list):
 *  - **The Dash:** a 24-metre sprint. 3, 2, 1, GO!
 *  - **The Hurdles:** the same sprint with four low hurdles to jump.
 *  - **Stop and Go:** run on GO, stand still as a statue on STOP; move and it's a few steps back.
 *  - **The Long Jump:** run, jump at the white board, land in the sand. Best of three.
 *  - **The Star Scramble:** stars pop up all over the field; whoever gathers most wins.
 *  - **The Sack Race, Egg and Spoon, Colour Mats, The Lost Sheep and Pass the Lamp:** partygames.ts.
 *
 * Each game gives 4, 3, 2 or 1 points; the totals decide who stands on which mat at the end. It is
 * a game for small children, so it is kind: everyone gets a ribbon, a tie goes to the child, there
 * is nothing to lose, and it can be played again straight away.
 *
 * One child plays against three athletes; two children sharing a device play together against two
 * of them (the third cheers from the side). In the Long Jump the two take turns, and a tie between
 * them is a tie: they share the place, and the mat.
 *
 * The athletes are the game's own kid characters, moved from here (they are not villagers, so the
 * village's comings and goings are untouched). The world and the child are reached through `Ctx`.
 */
import * as THREE from "three";
import type { Player } from "./player";
import { makeTextSprite, disposeSprite } from "./social";
import { LATE, raceMarks, makeParty, type PartyGame, type PartyHost, type PartyId } from "./partygames";

export interface SportsCtx {
  scene: THREE.Scene;
  /** The height of the ground at a place. */
  ground: (x: number, z: number) => number;
  /** The children playing: one, or two sharing a device. */
  kids: () => Player[];
  /** What to call each of them when there are two ("Player 1", or their made-up nickname). */
  nameOf: (k: number) => string;
  /** One of the three athletes (0–2). */
  makeRival: (i: number) => Player;
  say: (text: string) => void;
  /** Big words in the middle of the screen (null takes them away); `little` ones keep out of the way of the game. */
  big: (text: string | null, small?: string, little?: boolean) => void;
  sfx: (id: "ui" | "checkpoint" | "star" | "fireworks" | "whistle" | "win" | "pop" | "coin" | "plop" | "baa") => void;
  burst: (x: number, y: number, z: number, color: number, n?: number) => void;
  /** Swing the view round: behind the child looking the way they face, or (front) in front, looking at their face. */
  view: (face: number, front?: boolean) => void;
  /** It's over: for each child, where they came (1–4) and their place in each game. */
  done: (results: { place: number; places: number[] }[], games: Game[]) => void;
}

export const RIVALS = ["Zippy Zoe", "Dashing Dan", "Hoppy Hana"];
const MEDAL = ["🥇", "🥈", "🥉", "🎗️"];
const PLACE = ["1st", "2nd", "3rd", "4th"];
const TRACK = 24, LANE = 2.4, PIT = 11, STARS = 14;
export type Game = "dash" | "hurdles" | "statues" | "jump" | "stars" | PartyId;
export const GAMES: Game[] = ["dash", "hurdles", "statues", "sack", "egg", "jump", "stars", "mats", "sheep", "lamp"];
/** Races down the lanes, and games all over the field: a Sports Day has some of each. */
const RACES: Game[] = ["dash", "hurdles", "statues", "sack", "egg"];
export const GAME_NAME: Record<Game, string> = { dash: "Dash", hurdles: "Hurdles", statues: "Stop and Go", jump: "Long Jump", stars: "Star Scramble", sack: "Sack Race", egg: "Egg and Spoon", mats: "Colour Mats", sheep: "Lost Sheep", lamp: "Pass the Lamp" };
export const GAME_ICON: Record<Game, string> = { dash: "🏃", hurdles: "🚧", statues: "🚦", jump: "🦘", stars: "⭐", sack: "🥔", egg: "🥚", mats: "🌈", sheep: "🐑", lamp: "🪔" };
/** ("the Dash", but "Stop and Go") */
const named = (g: Game): string => (g === "statues" || g === "egg" || g === "mats" || g === "lamp" ? "" : "the ") + GAME_NAME[g];
const HURDLES = [5, 10, 15, 20]; // metres from the start
type State = "idle" | "ready" | "dash" | "between" | "jumpIntro" | "jump" | "jumpRivals" | "starsIntro" | "stars" | "partyIntro" | "party" | "podium";

export interface Rival { p: Player; name: string; tag: THREE.Sprite; pos: THREE.Vector3; home: THREE.Vector3; to: THREE.Vector3 | null; speed: number; face: number; air: { from: number; len: number; t: number; dur: number } | null; done: boolean; wait: number; slip: boolean; /** Height off the ground, when a game is hopping them along. */ hop: number }
interface Star { mesh: THREE.Mesh; x: number; z: number; live: boolean; born: number }

const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class SportsDay implements PartyHost {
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
  /** How many children are playing (1 or 2). Everybody has a number: the children first, then the athletes. */
  n = 1;
  /** The athletes taking part: three with one child, two with two children. */
  field: Rival[] = [];
  // results
  /** Points so far: the children first, then the athletes. */
  points = [0, 0, 0, 0];
  /** Each child's place in each game so far (1–4). */
  places: number[][] = [[], []];
  /** Today's three games, and which one we are on. */
  plan: Game[] = [];
  private gi = 0;
  private lastPlan: Game[] = [];
  /** Which race is being run on the track: a plain dash, hurdles, or stop and go. */
  private race: "dash" | "hurdles" | "statues" = "dash";
  // hurdles: a bar per lane per hurdle; how often each child has knocked each one
  private bars: THREE.Mesh[][] = [];
  private hurdleGroup = new THREE.Group();
  private knocks = [[0, 0, 0, 0], [0, 0, 0, 0]];
  private prevX = [0, 0];
  // stop and go
  private signal: "go" | "stop" = "go";
  private signalT = 0;
  private caught = [false, false];
  private graceT = [0, 0];
  private heldX = [0, 0];
  // the dash
  private times = [0, 0, 0, 0];
  private finished: number[] = []; // who has finished, in order (the children are 0 and 1)
  // the long jump (each child's tries and longest; whose turn it is)
  tries = [0, 0];
  best = [0, 0];
  private turn = 0;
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

  /** The game from partygames.ts that is on now. */
  private party: PartyGame | null = null;

  constructor(readonly ctx: SportsCtx, readonly fx: number, readonly fz: number) {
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
      this.rivals.push({ p, name: RIVALS[i], tag, pos: home.clone(), home, to: null, speed: 0, face: -Math.PI / 2, air: null, done: false, wait: 0, slip: false, hop: 0 });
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
    const s = makeTextSprite("🎉 Party games: start here!", { bg: "rgba(255,244,200,0.96)", fg: "#7a4600", size: 44, height: 0.42 });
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
  start(plan?: Game[], field?: Rival[]): void {
    if (this.active) return;
    this.only = null;
    this.n = Math.min(2, this.ctx.kids().length);
    // two children: one of the athletes sits this one out, and cheers
    const rest = this.n === 2 ? Math.floor(Math.random() * 3) : -1;
    this.field = field ?? this.rivals.filter((_, i) => i !== rest);
    this.points = [0, 0, 0, 0];
    this.places = [[], []];
    this.clearMedals();
    if (plan?.length) this.plan = plan.slice();
    else {
      // a race down the lanes, a game all over the field, and one more of either: none of last time's three
      const fresh = GAMES.filter((g) => !this.lastPlan.includes(g)).sort(() => Math.random() - 0.5);
      const race = fresh.find((g) => RACES.includes(g))!, field = fresh.find((g) => !RACES.includes(g))!;
      this.plan = [race, field, fresh.find((g) => g !== race && g !== field)!];
    }
    this.lastPlan = this.plan.slice();
    this.gi = 0;
    this.ctx.sfx("whistle");
    // (short: it is still up when the race begins)
    const names = this.plan.map(named).join(", ").replace(/, ([^,]*)$/, " and $1");
    this.ctx.say(`🏅 ${this.plan.length > 1 ? "Today's games" : "Here we go"}: ${names}! "Let us run with patience the race that is set before us." (Hebrews 12:1)`);
    // the one sitting out goes to the side of the track to cheer
    this.rivals.forEach((r) => { if (!this.field.includes(r)) this.snap(r, this.fx + 5, this.fz + 8.9, Math.PI); });
    this.begin();
  }

  /** One game for the Star Trail (startrail.ts), against these athletes: no mats and no medals, just everybody's place (null: left half way). */
  play(g: Game, field: Rival[], then: (place: number[] | null) => void): void {
    this.lent = false;
    this.start([g], field);
    this.only = then;
  }
  private only: ((place: number[] | null) => void) | null = null;
  private lastPlace = [1, 2, 3, 4];
  /** The athletes are up on the Star Trail, which moves them itself. */
  lent = false;
  get athletes(): Rival[] { return this.rivals; }
  /** The athletes walk back to their own places. */
  home(): void { this.lent = false; for (const r of this.rivals) { r.air = null; r.wait = 0; r.hop = 0; this.snap(r, r.home.x, r.home.z, -Math.PI / 2); } }

  /** Set up the game we are on. */
  private begin(): void {
    const g = this.plan[this.gi];
    this.hurdleGroup.visible = g === "hurdles";
    if (g === "dash" || g === "hurdles" || g === "statues") {
      this.race = g;
      if (g === "hurdles") this.ctx.say("🏃 The Hurdles! Run, and JUMP over each little hurdle. Knock one and you have to hop it again.");
      if (g === "statues") this.ctx.say("🚦 Stop and Go! Run when it says GO. When it says STOP, stand as still as a statue! Move, and it's a few steps back.");
      this.toDash();
    } else if (g === "jump") {
      this.ctx.big("🦘", "The Long Jump");
      this.ctx.say(this.n === 1
        ? "🦘 The Long Jump! Run, JUMP at the white board, and land in the sand. Three tries: your longest counts."
        : "🦘 The Long Jump! Take turns: run, JUMP at the white board, and land in the sand. Two tries each. Cheer for each other!");
      this.tries = [0, 0]; this.best = [0, 0]; this.turn = 0;
      this.field.forEach((r, i) => this.snap(r, this.startX + 1.6, this.runZ + 2.6 + i * 1.3, Math.PI));
      this.newTry();
      this.go("jumpIntro");
    } else if (g !== "stars") {
      this.party = makeParty(g);
      this.ctx.say(this.party.say);
      this.party.setup(this);
      this.go("partyIntro");
    } else {
      this.ctx.big("⭐", "The Star Scramble");
      this.ctx.say("⭐ The Star Scramble! Stars are popping up all over the field. Run and gather as many as you can!");
      this.ctx.kids().forEach((k, i) => this.place(k, this.fx + 3, this.fz - 1.5 + i * 3, -Math.PI / 2));
      this.field.forEach((r, i) => this.snap(r, this.fx + [-4, 5, -2][i], this.fz + [4, 4.5, -7][i], Math.PI));
      this.got = [0, 0, 0, 0];
      this.spawned = 0; this.spawnT = 0; this.retarget = 0;
      this.go("starsIntro");
    }
  }

  private go(s: State): void { this.state = s; this.t = 0; this.lastCount = ""; }
  place(kid: Player, x: number, z: number, face: number, front = false): void {
    kid.respawn(x, this.ctx.ground(x, z), z);
    kid.invuln = 0;
    kid.facing = face;
    kid.group.rotation.y = face;
    // (the view swings round too, so "forward" on the stick is down the track)
    this.ctx.view(face, front);
  }
  send(r: Rival, x: number, z: number, speed: number): void { r.to = new THREE.Vector3(x, 0, z); r.speed = speed; r.done = false; }
  snap(r: Rival, x: number, z: number, face: number): void { r.pos.set(x, this.ctx.ground(x, z), z); r.to = null; r.face = face; r.air = null; }

  /** The lanes the children run in (0–3), and the athletes' lanes. */
  get kidLanes(): number[] { return this.n === 1 ? [1] : [1, 2]; }
  get fieldLanes(): number[] { return this.n === 1 ? [0, 2, 3] : [0, 3]; }

  private toDash(): void {
    this.go("ready");
    this.finished = [];
    this.times = [0, 0, 0, 0];
    this.knocks = [[0, 0, 0, 0], [0, 0, 0, 0]];
    this.signal = "go"; this.signalT = 0;
    this.caught = [false, false]; this.graceT = [0, 0];
    for (const row of this.bars) for (const b of row) b.rotation.z = 0;
    for (const r of this.rivals) { r.wait = 0; r.slip = false; }
    // the children have the middle lanes; the athletes the others
    this.ctx.kids().forEach((k, i) => this.place(k, this.startX + 0.6, this.laneZ[this.kidLanes[i]], -Math.PI / 2));
    this.field.forEach((r, i) => this.snap(r, this.startX + 0.6, this.laneZ[this.fieldLanes[i]], -Math.PI / 2));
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

  /** Who came where: the scores highest first (or lowest for a race). A tie goes to the children; between two children it is shared. */
  private rank(scores: number[], lowWins: boolean): number[] {
    const place = this.order(scores, lowWins);
    place.forEach((p, who) => { this.points[who] += 5 - p; });
    for (let k = 0; k < this.n; k++) this.places[k].push(place[k]);
    this.lastPlace = place;
    return place;
  }
  /** Everybody's place (1–4), in the order children then athletes. */
  private order(scores: number[], lowWins: boolean): number[] {
    const order = [0, 1, 2, 3].sort((a, b) => (lowWins ? scores[a] - scores[b] : scores[b] - scores[a]) || a - b);
    const place = [0, 0, 0, 0];
    order.forEach((who, i) => { place[who] = i + 1; });
    if (this.n === 2 && scores[0] === scores[1]) place[0] = place[1] = Math.min(place[0], place[1]);
    return place;
  }

  /** One team: everybody comes first. */
  private shareFirst(): number[] {
    for (let w = 0; w < 4; w++) this.points[w] += 4;
    for (let k = 0; k < this.n; k++) this.places[k].push(1);
    return (this.lastPlace = [1, 1, 1, 1]);
  }
  private tellTogether(told: string, verse = ""): void {
    this.ctx.sfx("win");
    for (const k of this.ctx.kids()) this.ctx.burst(k.pos.x, k.pos.y + 1.6, k.pos.z, 0xffd23d, 24);
    this.ctx.big("🥇", "Together!");
    this.ctx.say(`🪔 ${told} ${verse}`.trim());
  }

  who(i: number): string { return i < this.n ? this.ctx.nameOf(i) : this.field[i - this.n].name; }
  /** "🥇 Player 1 (3.6 s) · 🥈 Dashing Dan (3.9 s) · …", in the order they came. */
  private results(place: number[], marks: string[]): string {
    return [0, 1, 2, 3].sort((a, b) => place[a] - place[b] || a - b).map((i) => `${MEDAL[place[i] - 1]} ${this.who(i)}${marks[i] ? ` (${marks[i]})` : ""}`.replace(/ /g, "\u00a0")).join(" · "); // (each one stays on one line)
  }

  /** Say how a game went: `detail` is for a child playing alone; two children get everybody's marks. */
  private tell(game: string, place: number[], detail: string, marks: string[], verse = ""): void {
    const best = Math.min(...place.slice(0, this.n));
    this.ctx.kids().forEach((k, i) => this.ctx.burst(k.pos.x, k.pos.y + 1.6, k.pos.z, [0xffd23d, 0xcfd6e0, 0xd99a5b, 0x9be38f][place[i] - 1], place[i] === 1 ? 30 : 14));
    this.ctx.sfx(best === 1 ? "win" : "checkpoint");
    if (this.n === 2) {
      this.ctx.big(MEDAL[best - 1], place[0] === place[1] ? `A tie! You both came ${PLACE[best - 1]}!` : best === 1 ? `${this.who(place[0] === 1 ? 0 : 1)} won the ${game}!` : `${this.who(0)} ${PLACE[place[0] - 1]} · ${this.who(1)} ${PLACE[place[1] - 1]}`);
      this.ctx.say(`${game}: ${this.results(place, marks)} ${verse}`.trim());
      return;
    }
    const p = place[0];
    this.ctx.big(MEDAL[p - 1], p === 1 ? `You won the ${game}!` : `${PLACE[p - 1]} in the ${game}`);
    this.ctx.say(`${MEDAL[p - 1]} ${game}: ${p === 1 ? "you won!" : p === 4 ? "well run! Everyone gets a ribbon." : `you came ${PLACE[p - 1]}!`} ${detail} ${verse}`.trim());
  }

  update(dt: number): void {
    this.t += dt;
    const kids = this.ctx.kids();
    const s = this.state;
    if (s !== "idle" && kids.length < this.n) { this.stop(); return; } // (one of the two has gone)
    if (s !== "idle" && s !== "podium" && kids.slice(0, this.n).some((k) => Math.hypot(k.pos.x - this.fx, k.pos.z - this.fz) > 30)) { this.stop("🏅 Sports Day is paused. Come back to the field any time!"); return; }

    if (s === "ready") {
      // held on the line until GO
      for (const k of kids) if (k.pos.x < this.startX + 0.55) { k.pos.x = this.startX + 0.6; k.vel.x = Math.max(0, k.vel.x); }
      if (this.count(this.race === "dash" ? "The Dash" : this.race === "hurdles" ? "The Hurdles" : "Stop and Go")) {
        this.go("dash");
        this.clock = 0;
        kids.forEach((k, i) => { this.prevX[i] = k.pos.x; });
        this.signalT = rnd(2.2, 3.2);
        // (a little slower for the hurdles and for stop and go: the child loses time jumping and stopping)
        const slow = this.race === "dash" ? 0 : this.race === "hurdles" ? 0.5 : 0.9;
        const speeds = [rnd(5.5, 6.0), rnd(5.9, 6.4), rnd(6.3, 6.7)].map((v) => v - slow).sort(() => Math.random() - 0.5);
        this.field.forEach((r, i) => this.send(r, this.finishX - 1.5, this.laneZ[this.fieldLanes[i]], speeds[i]));
      }
    } else if (s === "dash") {
      this.clock += dt;
      if (this.t > 1 && this.race !== "statues") this.ctx.big(null);
      if (this.race === "hurdles") this.runHurdles(kids);
      if (this.race === "statues") this.runStatues(dt, kids);
      kids.forEach((k, i) => {
        this.prevX[i] = k.pos.x;
        if (!this.finished.includes(i) && k.pos.x <= this.finishX) { this.finished.push(i); this.times[i] = this.clock; this.ctx.sfx("star"); }
      });
      this.field.forEach((r, i) => { const w = this.n + i; if (!this.finished.includes(w) && r.pos.x <= this.finishX) { this.finished.push(w); this.times[w] = this.clock; } });
      // over when everyone is home, or a little after the last athlete (whoever is still running comes in behind them)
      const running = kids.map((_, i) => i).filter((i) => !this.finished.includes(i));
      const home = this.field.every((_, i) => this.finished.includes(this.n + i));
      const waited = home && running.length > 0 && this.clock > Math.max(...this.times.slice(this.n)) + (this.n === 1 ? 5 : 7);
      if (this.finished.length === 4 || waited) {
        for (const i of running) this.times[i] = LATE + Math.max(0, kids[i].pos.x - this.finishX); // (the one farther along comes first)
        const place = this.rank(this.times, true);
        const first = place.indexOf(1);
        this.rivals.forEach((r) => { r.wait = 0; });
        const mine = this.times[0] < LATE ? `Your time: ${this.times[0].toFixed(1)} seconds.` : "";
        this.tell(GAME_NAME[this.race], place, mine && first ? `${mine} ${this.who(first)} was first.` : mine, raceMarks(this.times));
        this.go("between");
      }
    } else if (s === "between") {
      // a breath between games, then the next one (or the mats)
      if (this.t > 3.6) {
        this.gi++;
        if (this.gi < this.plan.length) this.begin();
        else if (this.only) { const then = this.only; this.only = null; this.hurdleGroup.visible = false; this.ctx.big(null); this.go("idle"); then(this.lastPlace); }
        else this.toPodium();
      }
    } else if (s === "jumpIntro") {
      if (this.t > 2.4) {
        if (this.n === 2) { this.ctx.big("🦘", `${this.who(0)}, your turn!`); this.hideBig = 1; } else this.ctx.big(null);
        this.go("jump");
      }
    } else if (s === "jump") {
      // a jump is measured from the board to where the feet come down in the sand
      const kid = kids[this.turn];
      if (this.n === 2 && this.hideBig > 0 && this.t > 1.8) { this.ctx.big(null); this.hideBig = 0; }
      if (!kid.onGround) this.airT += dt;
      if (kid.onGround && !this.wasGround && this.airT > 0.22 && kid.pos.x < this.boardX - 0.2 && Math.abs(kid.pos.z - this.runZ) < 2.6) this.landed(this.boardX - kid.pos.x);
      else if (kid.onGround && kid.pos.x < this.boardX - PIT - 1) this.landed(0);
      else if (this.t > 16) this.landed(0);
      if (kid.onGround) this.airT = 0;
      this.wasGround = kid.onGround;
    } else if (s === "jumpRivals") {
      const r = this.field[this.jumpNow];
      if (r && !r.to && !r.air && r.done) {
        // landed: on to the next athlete
        this.ctx.burst(r.pos.x, r.pos.y + 0.2, r.pos.z, 0xf2dba6, 10);
        this.ctx.say(`🦘 ${r.name}: ${this.rivalJumps[this.jumpNow].toFixed(1)} m`);
        this.snap(r, this.startX + 1.6, this.runZ + 2.6 + this.jumpNow * 1.3, Math.PI);
        this.jumpNow++;
        r.done = false;
        if (this.jumpNow < this.field.length) this.rivalRun(); else {
          const place = this.rank([...this.best.slice(0, this.n), ...this.rivalJumps], false);
          this.tell("Long Jump", place, `Your longest: ${this.best[0].toFixed(1)} m.`, [...this.best.slice(0, this.n), ...this.rivalJumps].map((v) => `${v.toFixed(1)} m`));
          this.go("between");
        }
      }
    } else if (s === "starsIntro") {
      if (this.count("Star Scramble")) { this.go("stars"); this.clock = 0; this.hideBig = 1; }
    } else if (s === "stars") {
      this.clock += dt;
      if (this.hideBig > 0 && this.clock > this.hideBig) { this.ctx.big(null); this.hideBig = 0; }
      this.runStars(dt, kids);
    } else if (s === "partyIntro") {
      const go = this.count(GAME_NAME[this.plan[this.gi]]);
      // held at their places until GO
      if (RACES.includes(this.plan[this.gi])) for (const k of kids) { if (k.pos.x < this.startX + 0.55) k.pos.x = this.startX + 0.6; k.vel.x = Math.max(0, k.vel.x); }
      this.party?.update(this, dt, null);
      if (go) { this.go("party"); this.clock = 0; this.hideBig = 0.9; }
    } else if (s === "party" && this.party) {
      this.clock += dt;
      if (this.hideBig > 0 && this.clock > this.hideBig) { this.ctx.big(null); this.hideBig = 0; }
      const scores = this.party.update(this, dt, this.clock);
      if (scores) {
        const { together } = this.party, { told, marks, verse } = this.party.how(scores);
        const place = together ? this.shareFirst() : this.rank(scores, this.party.lowWins);
        this.endParty();
        if (together) this.tellTogether(told, verse); else this.tell(GAME_NAME[this.plan[this.gi]], place, told, marks, verse);
        this.go("between");
      }
    } else if (s === "podium") {
      if (this.t > 2.5) this.ctx.big(null);
      if (this.t > 9) { this.go("idle"); this.hurdleGroup.visible = false; this.rivals.forEach((r) => { r.wait = 0; this.send(r, r.home.x, r.home.z, 3); }); this.clearMedals(); }
    }

    if (this.n === 2 && (this.state === "jumpIntro" || this.state === "jump")) this.holdWaiting(kids[1 - this.turn]);
    for (const m of this.stars) if (m.live) { m.mesh.rotation.y += dt * 2.2; m.mesh.position.y = this.ctx.ground(m.x, m.z) + 0.9 + Math.sin(this.t * 3 + m.x) * 0.12; const k = Math.min(1, (this.t - m.born) * 3); m.mesh.scale.setScalar(k < 0 ? 1 : 0.3 + 0.7 * Math.min(1, Math.max(0, k))); }
    this.moveRivals(dt);
  }

  /** The Hurdles: run over a hurdle without jumping and it's knocked, and the child is put back a step to hop it. */
  private runHurdles(kids: Player[]): void {
    kids.forEach((kid, i) => {
      const ground = this.ctx.ground(kid.pos.x, kid.pos.z), knocks = this.knocks[i], lane = this.kidLanes[i];
      HURDLES.forEach((d, h) => {
        const hx = this.startX - d;
        if (!(this.prevX[i] > hx && kid.pos.x <= hx) || knocks[h] >= 2) return; // (not crossing it now, or it is down for good)
        if (kid.pos.y - ground > 0.32) { this.ctx.sfx("pop"); return; }          // cleared it!
        knocks[h]++;
        this.bars[h][lane].rotation.z = knocks[h] >= 2 ? 1.45 : 0.5;
        this.ctx.sfx("checkpoint");
        this.ctx.burst(hx, ground + 0.5, kid.pos.z, 0xffffff, 8);
        if (knocks[h] >= 2) return; // knocked twice: it stays down, on you go
        kid.pos.x = hx + 1.1;
        kid.vel.x = 0;
        this.ctx.say("🏃 Bump! Hop over the hurdle: press JUMP just before it.");
      });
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
  private runStatues(dt: number, kids: Player[]): void {
    this.signalT -= dt;
    if (this.signalT <= 0) {
      this.signal = this.signal === "go" ? "stop" : "go";
      this.signalT = this.signal === "go" ? rnd(1.8, 3.0) : rnd(1.5, 2.2);
      this.caught = [false, false];
      this.ctx.sfx(this.signal === "go" ? "whistle" : "ui");
      this.ctx.big(this.signal === "go" ? "🟢 GO!" : "🔴 STOP!", this.signal === "go" ? "Run!" : "Stand like a statue!");
      for (const r of this.rivals) {
        // an athlete wobbles now and then, and goes back like anybody else
        if (this.signal === "stop") { r.wait = this.signalT + rnd(0.05, 0.3); if (r.to && Math.random() < 0.14) r.pos.x = Math.min(this.startX + 0.6, r.pos.x + 4); }
      }
    }
    kids.forEach((kid, i) => {
      if (this.signal !== "stop" || this.finished.includes(i)) { this.graceT[i] = 0; return; }
      if (this.caught[i]) {
        // sent back once: then held still until GO (one setback, however long the stick is held)
        kid.pos.x = this.heldX[i];
        kid.vel.x = 0; kid.vel.z = 0;
        return;
      }
      // (a moment's grace after STOP: little legs need time to stop)
      this.graceT[i] += dt;
      if (this.graceT[i] > 0.5 && Math.hypot(kid.vel.x, kid.vel.z) > 0.9) {
        this.caught[i] = true;
        kid.pos.x = this.heldX[i] = Math.min(this.startX + 0.6, kid.pos.x + 4);
        kid.vel.x = 0; kid.vel.z = 0;
        this.ctx.sfx("checkpoint");
        this.ctx.say(`🚦 Oops, ${this.n === 1 ? "you" : this.who(i)} moved! A few steps back. Stand as still as a statue on STOP.`);
      }
    });
  }

  private newTry(): void {
    this.tries[this.turn]++;
    this.place(this.ctx.kids()[this.turn], this.startX + 0.4, this.runZ, -Math.PI / 2);
    this.wasGround = true;
    this.airT = 0;
  }
  /** Two children, one jumping: the other waits beside the sand (they can hop and cheer, but not wander into the way). */
  private holdWaiting(kid: Player): void {
    kid.pos.x = this.boardX + 1.4; kid.pos.z = this.runZ + 3.2;
    kid.vel.x = 0; kid.vel.z = 0;
    kid.facing = Math.PI;
    kid.group.rotation.y = Math.PI;
  }
  /** Who the camera should follow, when it isn't everybody: the child whose turn it is to jump. */
  get star(): number | null { return this.n === 2 && (this.state === "jumpIntro" || this.state === "jump") ? this.turn : null; }

  /** The child's jump came down (0 = no jump that time). */
  private landed(d: number): void {
    const m = Math.round(Math.max(0, Math.min(d, PIT)) * 10) / 10;
    const me = this.turn, kids = this.ctx.kids(), k = kids[me];
    if (m > 0) { this.ctx.burst(k.pos.x, k.pos.y + 0.2, k.pos.z, 0xf2dba6, 16); this.ctx.sfx("star"); }
    const better = m > this.best[me];
    this.best[me] = Math.max(this.best[me], m);
    if (this.n === 2) {
      // take turns: one, the other, and round again
      const said = m > 0 ? `🦘 ${m.toFixed(1)} m!` : "🦘 No jump that time.";
      if (me === 0 || this.tries[1] < 2) {
        this.turn = 1 - me;
        this.ctx.big(m > 0 ? `${m.toFixed(1)} m` : "🦘", `${this.who(this.turn)}, your turn!`);
        this.hideBig = 1;
        this.ctx.say(`${said} Well done, ${this.who(me)}. Now ${this.who(this.turn)}: run, then JUMP at the white board!`);
        this.newTry();
        this.t = 0;
        return;
      }
      this.ctx.big(null);
      this.ctx.say(`${said} ${this.who(0)}'s longest is ${this.best[0].toFixed(1)} m, and ${this.who(1)}'s is ${this.best[1].toFixed(1)} m. Now watch the others jump!`);
    } else if (this.tries[0] < 3) {
      this.ctx.say(m > 0 ? `🦘 ${m.toFixed(1)} m!${better && this.tries[0] > 1 ? " Your longest yet!" : ""} Try ${this.tries[0] + 1} of 3…` : `🦘 No jump that time. Run, then JUMP at the white board! Try ${this.tries[0] + 1} of 3…`);
      this.newTry();
      this.t = 0;
      return;
    } else this.ctx.say(m > 0 ? `🦘 ${m.toFixed(1)} m! Your longest is ${this.best[0].toFixed(1)} m. Now watch the others jump!` : `🦘 Your longest is ${this.best[0].toFixed(1)} m. Now watch the others jump!`);
    // out of the way to watch
    kids.slice(0, this.n).forEach((c, i) => this.place(c, this.boardX + 3 - i * 1.6, this.runZ + 3.4, Math.PI));
    // their jumps: near the children's, a little either side, so it is always a contest
    const mine = this.n === 1 ? this.best[0] : (this.best[0] + this.best[1]) / 2;
    const base = Math.max(2.2, Math.min(mine, PIT - 1.5));
    this.rivalJumps = [base * rnd(0.72, 0.9), base * rnd(0.82, 0.98), base * rnd(0.9, 1.06)].map((v) => Math.round(Math.max(1.5, Math.min(v, PIT - 0.5)) * 10) / 10).sort(() => Math.random() - 0.5).slice(0, this.field.length);
    this.jumpNow = 0;
    this.go("jumpRivals");
    this.rivalRun();
  }

  /** An athlete takes their run-up. */
  private rivalRun(): void {
    const r = this.field[this.jumpNow];
    this.snap(r, this.boardX + 7, this.runZ, -Math.PI / 2);
    this.send(r, this.boardX, this.runZ, 6.2);
    r.air = null;
    r.done = false;
  }

  private runStars(dt: number, kids: Player[]): void {
    // stars pop up a few at a time
    this.spawnT -= dt;
    const live = this.stars.filter((m) => m.live).length;
    if (this.spawned < STARS && live < 5 && this.spawnT <= 0) {
      this.spawnT = 0.9;
      for (let tries = 0; tries < 12; tries++) {
        const a = rnd(0, Math.PI * 2), d = rnd(2, 11.5);
        const x = this.fx + Math.cos(a) * d, z = this.fz + Math.sin(a) * d * 0.8;
        // (not on top of anybody: nobody gets one for free)
        if ([...kids.map((k) => k.pos), ...this.field.map((r) => r.pos)].some((p) => Math.hypot(p.x - x, p.z - z) < 4)) continue;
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
        if (who < this.n) {
          this.ctx.sfx("star");
          this.ctx.big(this.n === 1 ? `⭐ ${this.got[0]}` : `${this.got[0]} ⭐ ${this.got[1]}`, this.n === 1 ? "" : `${this.who(0)} · ${this.who(1)}`, true);
          this.hideBig = this.clock + 0.8;
        }
      }
    };
    kids.forEach((k, i) => take(i, k.pos));
    this.field.forEach((r, i) => take(this.n + i, r.pos));
    // the athletes each go for the nearest star nobody nearer is after
    this.retarget -= dt;
    if (this.retarget <= 0) {
      this.retarget = 0.45;
      const live2 = this.stars.filter((m) => m.live);
      const taken = new Set<Star>();
      this.field.forEach((r, i) => {
        const pick = live2.filter((m) => !taken.has(m)).sort((a, b) => Math.hypot(a.x - r.pos.x, a.z - r.pos.z) - Math.hypot(b.x - r.pos.x, b.z - r.pos.z))[0];
        if (pick) { taken.add(pick); this.send(r, pick.x, pick.z, [4.3, 4.7, 5.0][i]); } else r.to = null;
      });
    }
    if ((this.spawned >= STARS && !this.stars.some((m) => m.live)) || this.clock > 40) {
      for (const m of this.stars) if (m.live) this.group.remove(m.mesh);
      this.stars = [];
      this.rivals.forEach((r) => { r.to = null; });
      const place = this.rank(this.got, false);
      this.tell("Star Scramble", place, `You gathered ${this.got[0]} ${this.got[0] === 1 ? "star" : "stars"}.`, this.got.map(String));
      this.go("between");
    }
  }

  /** The end: everyone to their mat, medals overhead (two children who tied share one). */
  private toPodium(): void {
    const place = this.order(this.points, false);
    const kids = this.ctx.kids();
    // (after a game played as one team everybody has the same points: four mats, and gold for all)
    const all = this.points.every((v) => v === this.points[0]);
    if (all) place.fill(1);
    const tied = this.n === 2 && place[0] === place[1] && !all;
    place.forEach((p, who) => {
      const m = this.mats[all ? who : p - 1], x = m.x + (tied && who < 2 ? (who ? 0.5 : -0.5) : 0);
      if (who < this.n) this.place(kids[who], x, m.z, Math.PI, true);
      else this.snap(this.field[who - this.n], m.x, m.z, Math.PI);
      const s = makeTextSprite(MEDAL[p - 1], { bg: "rgba(0,0,0,0)", fg: "#ffffff", size: 64, height: 0.6 });
      s.position.set(x, m.y + 2.9, m.z);
      this.ctx.scene.add(s);
      this.podiumMedals.push(s);
    });
    const best = Math.min(...place.slice(0, this.n));
    const champ = place[0] === best ? 0 : 1;
    this.ctx.big(MEDAL[best - 1], all ? "Champions together!" : this.n === 1
      ? (best === 1 ? "Sports Day champion!" : `${PLACE[best - 1]} place. Well played!`)
      : tied ? (best === 1 ? "Champions together!" : `${PLACE[best - 1]} place, together!`) : best === 1 ? `${this.who(champ)} is the champion!` : `${this.who(0)} ${PLACE[place[0] - 1]} · ${this.who(1)} ${PLACE[place[1] - 1]}`);
    this.ctx.sfx("fireworks");
    for (const m of this.mats.slice(0, 3)) this.ctx.burst(m.x, m.y + 2, m.z, 0xffd23d, 22);
    // (the athlete who sat out comes to clap, beside the mats)
    this.rivals.forEach((r) => { if (!this.field.includes(r)) this.snap(r, this.mats[3].x + 2, this.mats[3].z - 0.4, Math.PI); r.p.dance?.(); });
    kids.forEach((k) => k.dance?.());
    this.go("podium");
    this.ctx.done(kids.slice(0, this.n).map((_, k) => ({ place: place[k], places: this.places[k].slice() })), this.plan.slice());
  }
  private podiumMedals: THREE.Sprite[] = [];
  private clearMedals(): void {
    for (const s of this.podiumMedals) { this.ctx.scene.remove(s); disposeSprite(s); }
    this.podiumMedals = [];
  }

  private endParty(): void {
    this.party?.tidy(this);
    this.party = null;
    for (const r of this.rivals) { r.hop = 0; r.wait = 0; r.to = null; }
  }

  /** Stop part-way (the child wandered off, or the world is closing). */
  stop(why = ""): void {
    if (!this.active) return;
    for (const m of this.stars) if (m.live) this.group.remove(m.mesh);
    this.stars = [];
    this.endParty();
    this.clearMedals();
    this.ctx.big(null);
    this.hurdleGroup.visible = false;
    this.rivals.forEach((r) => { r.air = null; r.wait = 0; this.send(r, r.home.x, r.home.z, 3.5); });
    this.go("idle");
    const then = this.only;
    this.only = null;
    if (then) then(null); else if (why) this.ctx.say(why);
  }

  /** Walk, run and jump the athletes (they are drawn like a friend playing online: by where they are and how fast). */
  private moveRivals(dt: number): void {
    if (this.lent) return;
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
          if (this.state === "jumpRivals" && r === this.field[this.jumpNow]) r.air = { from: r.pos.x, len: this.rivalJumps[this.jumpNow], t: 0, dur: 0.75 };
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
      } else r.pos.y = this.ctx.ground(r.pos.x, r.pos.z) + r.hop;
      if (r.hop > 0.05) onGround = false;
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
      state: this.state, game: this.plan[this.gi] ?? null, plan: this.plan.slice(), signal: this.signal, knocks: this.knocks[0].slice(), knocks2: this.knocks[1].slice(), hurdles: HURDLES.map((d) => this.startX - d), t: +this.t.toFixed(2), points: this.points.slice(), places: this.places[0].slice(), places2: this.places[1].slice(), tries: this.tries[0], best: this.best[0], tries2: this.tries[1], best2: this.best[1], turn: this.turn, kids: this.n, field: this.field.map((r) => r.name),
      startX: this.startX, finishX: this.finishX, laneZ: this.laneZ.slice(), boardX: this.boardX, runZ: this.runZ, sign: [this.sign.x, this.sign.y, this.sign.z],
      center: [this.fx, this.fz], got: this.got.slice(), rivalJumps: this.rivalJumps.slice(),
      stars: this.stars.filter((m) => m.live).map((m) => [m.x, m.z]), party: this.party?.debug() ?? null,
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
