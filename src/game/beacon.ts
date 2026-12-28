/**
 * beacon.ts — "Shine the Light", a little game at the top of the lighthouse on Adventure Island.
 * Once the Lighthouse shines again (the story's ending, or any time when the story is off), a kid
 * on its gallery can work the great lamp. Fog rolls in over the sea and little sailboats are lost
 * in it, each with a ❓. Turn the beam (◀ ▶, the stick, or a drag) and hold it on a boat: in a
 * moment the boat sees the way, lights its own lantern, toots and sails off home. Five boats a
 * round, two lost at a time; the fastest round is kept on this device. There's no losing: the boats
 * just wait in the fog for the light. "Let your light so shine before men" (Matthew 5:16).
 * Each boat has a sailor in a yellow rain hat: lost, they shade their eyes and look all round for the
 * way; found, they turn to the lighthouse and wave both arms, and a "Thank you!" pops up.
 *
 * This module is the beam, the boats and the count. boot.ts does the fog, the light, the camera and
 * the coins.
 */
import * as THREE from "three";
import { makeTextSprite } from "./social";
import { glowTexture, hullSlab } from "./lostboat";
import { fadeTexture } from "./story";

export const BEACON_BOATS = 5;
/** Half the beam's width (radians), and how long a boat must stay in it to be found (s). */
const HALF = THREE.MathUtils.degToRad(10);
const FIND = 1.0;
/** How fast the beam turns at full stick (rad/s). */
const TURN = 1.3;
/** Boats are lost within this of straight out to sea, between these distances (m). */
export const BEACON_ARC = THREE.MathUtils.degToRad(58);
const NEAR = 16, FAR = 28;
/** The beam's length, and where it meets the water (it leans down). */
const LEN = 44;
const HIT = 22;
/** Lost at once (the next one drifts in when one is found). */
const AT_ONCE = 2;
const COLORS = [0xd9483b, 0x3b7dd8, 0x3aa65a, 0xf2b630, 0x8e5cc9];
/** Each boat's sailor: skin and shirt. */
const SKINS = [0xf1c27d, 0x8d5524, 0xe0ac69, 0xc68642, 0xffdbac];
const SHIRTS = [0x2f6fb5, 0xe0533d, 0xf2f2f2, 0x3aa65a, 0xff9f40];

/** -π..π */
function wrap(a: number): number {
  return Math.atan2(Math.sin(a), Math.cos(a));
}

type BoatState = "lost" | "found" | "gone";
interface Sailor {
  g: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
}
interface FogBoat {
  g: THREE.Group;
  body: THREE.Group;
  ask: THREE.Sprite;
  thanks: THREE.Sprite;
  sailor: Sailor;
  glow: THREE.Sprite;
  flame: THREE.Mesh;
  /** The spot it drifts round while lost. */
  spot: THREE.Vector3;
  /** Its bearing from the lamp (a yaw, like the beam's). */
  bearing: number;
  /** Seconds in the light so far (found at FIND). */
  lit: number;
  state: BoatState;
  t: number;
  heading: number;
  speed: number;
  /** Which way round the island it sails home (+1 / -1). */
  side: number;
  /** How wide and how fast it drifts round while lost (later boats wander more). */
  r: number;
  w: number;
}

export type BeaconEvent =
  | { e: "found"; n: number; x: number; y: number; z: number }
  | { e: "done"; secs: number };

export class Beacon {
  readonly group = new THREE.Group();
  /** The beam's direction as a yaw (as rotation.y: 0 is +z). */
  angle = 0;
  /** Straight out to sea from the lamp (a yaw). */
  out = 0;
  /** Boats home this round, and seconds since it began (stops when all are home). */
  home = 0;
  time = 0;
  /** Every boat ever guided home on this device (boot.ts keeps it). */
  total = 0;
  readonly origin = new THREE.Vector3();
  private seaY = 0;
  private spawned = 0;
  private nextAt = 0;
  private readonly boats: FogBoat[] = [];
  private readonly beam: THREE.Mesh;
  private readonly pool: THREE.Mesh;
  private readonly flare: THREE.Sprite;
  private isSea: (x: number, z: number) => boolean = () => true;
  private readonly tmp = new THREE.Vector3();

  constructor() {
    // the beam: a long cone from the lamp, bright at the lamp and fading out over the sea
    const cone = new THREE.ConeGeometry(Math.tan(HALF) * LEN, LEN, 28, 1, true).translate(0, -LEN / 2, 0).rotateX(-Math.PI / 2);
    // (glowing: added on top of the misty dusk, which is dim enough for it to show)
    this.beam = new THREE.Mesh(cone, new THREE.MeshBasicMaterial({ color: 0xffdf8a, transparent: true, opacity: 0.32, alphaMap: fadeTexture(true), depthWrite: false, side: THREE.DoubleSide, fog: false, blending: THREE.AdditiveBlending }));
    this.beam.rotation.order = "YXZ";
    this.beam.renderOrder = 4;
    // where it meets the water, a bright patch
    this.pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: glowTexture(), color: 0xffd98a, transparent: true, opacity: 0.42, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
    this.pool.renderOrder = 3;
    // and a glare round the lamp itself
    this.flare = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffe9a0, transparent: true, opacity: 0.85, depthWrite: false, fog: false }));
    this.flare.scale.setScalar(3.2);
    this.group.add(this.beam, this.pool, this.flare);
    for (const c of COLORS) this.boats.push(this.makeBoat(c));
    this.group.visible = false;
  }

  get active(): boolean {
    return this.group.visible;
  }

  /** Start a round: the lamp at `origin`, the sea at `seaY`, and which way is open sea. */
  start(origin: THREE.Vector3, seaY: number, isSea: (x: number, z: number) => boolean): void {
    this.origin.copy(origin);
    this.seaY = seaY;
    this.isSea = isSea;
    this.out = this.findOpenSea();
    this.angle = this.out;
    this.home = this.time = this.spawned = 0;
    this.nextAt = 0.6;
    for (const b of this.boats) {
      b.state = "gone";
      b.g.visible = false;
    }
    this.group.visible = true;
    this.spawn();
  }

  stop(): void {
    this.group.visible = false;
    for (const b of this.boats) b.g.visible = false;
  }

  /** Turn the beam by `d` radians (kept within the arc out over the sea). */
  turn(d: number): void {
    this.angle = this.out + THREE.MathUtils.clamp(wrap(this.angle + d - this.out), -BEACON_ARC - 0.3, BEACON_ARC + 0.3);
  }

  /** The line at the top while it runs. */
  label(): string {
    return this.home >= BEACON_BOATS
      ? `⛵ All home safe! You've guided ${this.total} boats home`
      : `🔦 Shine on the lost boats: ${this.home} of ${BEACON_BOATS} home`;
  }

  /** The lost boat furthest from the beam (for the arrow at the edge of the screen), or null. */
  target(): THREE.Vector3 | null {
    let best: FogBoat | null = null, far = -1;
    for (const b of this.boats) {
      if (b.state !== "lost") continue;
      const d = Math.abs(wrap(b.bearing - this.angle));
      if (d > far) { far = d; best = b; }
    }
    return best ? this.tmp.copy(best.g.position).setY(this.seaY + 3) : null;
  }

  /** For tests: each boat's state and bearing. */
  debug(): { state: BoatState; bearing: number; at: number[]; lit: number; armsUp: boolean; thanks: boolean }[] {
    return this.boats.filter((b) => b.state !== "gone").map((b) => ({
      state: b.state, bearing: b.bearing, at: b.g.position.toArray(), lit: b.lit,
      // both hands up over the head (waving), and the thank-you showing
      armsUp: b.sailor.armR.rotation.z > 2 && b.sailor.armL.rotation.z < -2,
      thanks: b.thanks.visible,
    }));
  }

  /** `steer`: -1..1 from the stick or the keys (+1 turns the beam to the right on screen). */
  update(dt: number, steer: number): BeaconEvent[] {
    const ev: BeaconEvent[] = [];
    if (!this.active) return ev;
    if (this.home < BEACON_BOATS) this.time += dt;
    // (turning right on screen is a smaller yaw, as the camera looks along the beam)
    if (steer) this.turn(-steer * TURN * dt);
    const dx = Math.sin(this.angle), dz = Math.cos(this.angle);
    const drop = Math.max(1, this.origin.y - this.seaY);
    this.beam.position.copy(this.origin);
    this.beam.rotation.set(Math.atan2(drop, HIT), this.angle, 0);
    this.pool.position.set(this.origin.x + dx * HIT, this.seaY + 0.08, this.origin.z + dz * HIT);
    this.pool.rotation.y = this.angle;
    this.pool.scale.set(Math.tan(HALF) * HIT * 3.2, 1, 10);
    this.flare.position.copy(this.origin);
    (this.flare.material as THREE.SpriteMaterial).opacity = 0.75 + Math.sin(this.time * 6) * 0.08;

    // the next lost boat drifts in when there's room
    const lost = this.boats.filter((b) => b.state === "lost").length;
    if (this.spawned < BEACON_BOATS && lost < AT_ONCE && this.time >= this.nextAt) {
      this.spawn();
      this.nextAt = this.time + 1.1;
    }

    for (const b of this.boats) {
      if (b.state === "gone") continue;
      b.t += dt;
      b.body.rotation.z = Math.sin(b.t * 1.7) * 0.07;
      b.body.rotation.x = Math.sin(b.t * 1.3) * 0.04;
      b.body.position.y = Math.sin(b.t * 2) * 0.05;
      if (b.state === "lost") {
        // drifting round in the fog, waiting for the light
        const w = b.w, r = b.r;
        b.g.position.set(b.spot.x + Math.cos(b.t * w) * r, this.seaY, b.spot.z + Math.sin(b.t * w) * r);
        b.g.rotation.y = -b.t * w;
        b.bearing = Math.atan2(b.g.position.x - this.origin.x, b.g.position.z - this.origin.z);
        const inLight = Math.abs(wrap(b.bearing - this.angle)) < HALF + 0.035;
        b.lit = inLight ? b.lit + dt : Math.max(0, b.lit - dt * 0.6);
        const k = Math.min(1, b.lit / FIND);
        (b.glow.material as THREE.SpriteMaterial).opacity = k * 0.85;
        b.ask.position.y = 4.8 + Math.sin(b.t * 2.2) * 0.2;
        // the sailor shades their eyes and looks all round for the way
        const sl = b.sailor;
        sl.g.rotation.y = Math.PI * 0.5 + Math.sin(b.t * 0.45) * 0.9;
        sl.head.rotation.y = Math.sin(b.t * 1.1) * 0.6;
        sl.armR.rotation.set(-2.5, 0, -0.35);
        sl.armL.rotation.set(0, 0, -0.12 - Math.sin(b.t * 0.8) * 0.05);
        b.ask.scale.set(b.ask.userData.w * (1 + k * 0.5), b.ask.userData.h * (1 + k * 0.5), 1);
        if (b.lit >= FIND) {
          // found! its lantern lights and it turns for home
          b.state = "found";
          b.t = 0;
          b.ask.visible = false;
          b.thanks.visible = true;
          b.thanks.scale.set(0.01, 0.01, 1);
          b.flame.visible = true;
          (b.glow.material as THREE.SpriteMaterial).opacity = 0.95;
          b.heading = b.g.rotation.y;
          b.speed = 0.6;
          b.side = wrap(b.bearing - this.out) >= 0 ? 1 : -1;
          this.home++;
          this.nextAt = Math.max(this.nextAt, this.time + 1.3);
          ev.push({ e: "found", n: this.home, x: b.g.position.x, y: this.seaY + 2.6, z: b.g.position.z });
          if (this.home >= BEACON_BOATS) ev.push({ e: "done", secs: this.time });
        }
      } else {
        // sailing off round the island, out of the fog and home
        const want = b.bearing + b.side * Math.PI * 0.5;
        b.heading += wrap(want - b.heading) * Math.min(1, dt * 1.2);
        b.speed = Math.min(4.2, b.speed + dt * 1.4);
        b.g.rotation.y = b.heading;
        b.g.position.x += Math.sin(b.heading) * b.speed * dt;
        b.g.position.z += Math.cos(b.heading) * b.speed * dt;
        // the sailor turns to the lighthouse and waves both arms; "Thank you!" pops up, then fades
        const sl = b.sailor;
        const toLamp = Math.atan2(this.origin.x - b.g.position.x, this.origin.z - b.g.position.z);
        sl.g.rotation.y += wrap(toLamp - b.heading - sl.g.rotation.y) * Math.min(1, dt * 6);
        sl.head.rotation.y *= Math.max(0, 1 - dt * 6);
        const wave = Math.sin(b.t * 11) * 0.45;
        sl.armR.rotation.set(0, 0, 2.6 + wave); // (up and out over the shoulders)
        sl.armL.rotation.set(0, 0, -2.6 - wave);
        const pop = Math.min(1, b.t * 4) * (b.t > 4 ? Math.max(0, 1 - (b.t - 4) * 2) : 1);
        b.thanks.scale.set(b.thanks.userData.w * pop, b.thanks.userData.h * pop, 1);
        b.thanks.position.y = 3.6 + Math.min(0.6, b.t * 0.25);
        if (pop <= 0) b.thanks.visible = false;
        b.bearing = Math.atan2(b.g.position.x - this.origin.x, b.g.position.z - this.origin.z);
        if (b.t > 7) {
          const s = Math.max(0, 1 - (b.t - 7));
          b.g.scale.setScalar(s);
          if (s <= 0) {
            b.state = "gone";
            b.g.visible = false;
            b.g.scale.setScalar(1);
          }
        }
      }
    }
    return ev;
  }

  /** The way out to sea with the most open water in front of it. */
  private findOpenSea(): number {
    let best = Math.PI, score = -1;
    const STEP = THREE.MathUtils.degToRad(6);
    const sea: boolean[] = [];
    for (let a = 0; a < Math.PI * 2 - 1e-6; a += STEP) {
      let n = 0;
      for (const d of [NEAR, (NEAR + FAR) / 2, FAR]) if (this.isSea(this.origin.x + Math.sin(a) * d, this.origin.z + Math.cos(a) * d)) n++;
      sea.push(n === 3);
    }
    const span = Math.round(BEACON_ARC / STEP);
    for (let i = 0; i < sea.length; i++) {
      let n = 0;
      for (let k = -span; k <= span; k++) if (sea[(i + k + sea.length) % sea.length]) n++;
      if (n > score) { score = n; best = i * STEP; }
    }
    return wrap(best);
  }

  private spawn(): void {
    const b = this.boats.find((k) => k.state === "gone");
    if (!b || this.spawned >= BEACON_BOATS) return;
    const others = this.boats.filter((k) => k.state === "lost");
    let at: { x: number; z: number; bearing: number } | null = null;
    for (let tries = 0; tries < 60 && !at; tries++) {
      const bearing = this.out + (Math.random() * 2 - 1) * BEACON_ARC;
      // not already in the light (it should take a turn to find), and apart from the other lost one
      if (tries < 45 && Math.abs(wrap(bearing - this.angle)) < HALF * 2.5) continue;
      if (tries < 50 && others.some((k) => Math.abs(wrap(k.bearing - bearing)) < THREE.MathUtils.degToRad(25))) continue;
      const d = NEAR + Math.random() * (FAR - NEAR);
      const x = this.origin.x + Math.sin(bearing) * d, z = this.origin.z + Math.cos(bearing) * d;
      if (![[0, 0], [2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5]].every(([ox, oz]) => this.isSea(x + ox, z + oz))) continue;
      at = { x, z, bearing };
    }
    if (!at) {
      const d = (NEAR + FAR) / 2;
      at = { x: this.origin.x + Math.sin(this.out) * d, z: this.origin.z + Math.cos(this.out) * d, bearing: this.out };
    }
    b.spot.set(at.x, this.seaY, at.z);
    b.bearing = at.bearing;
    b.lit = 0;
    b.state = "lost";
    b.r = 1.2 + this.spawned * 0.7;
    b.w = 0.22 + this.spawned * 0.05;
    b.t = Math.random() * 20;
    b.speed = 0;
    b.g.position.copy(b.spot);
    b.g.scale.setScalar(1);
    b.g.visible = true;
    b.ask.visible = true;
    b.thanks.visible = false;
    b.flame.visible = false;
    (b.glow.material as THREE.SpriteMaterial).opacity = 0;
    this.spawned++;
  }

  /** A little sailor in a yellow rain hat, standing on the deck (arms swing from the shoulders). */
  private makeSailor(k: number): Sailor {
    const g = new THREE.Group(), head = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: SKINS[k % SKINS.length], roughness: 0.7 });
    const shirt = new THREE.MeshStandardMaterial({ color: SHIRTS[k % SHIRTS.length], roughness: 0.75 });
    const trousers = new THREE.MeshStandardMaterial({ color: 0x2d3e5c, roughness: 0.8 });
    const yellow = new THREE.MeshStandardMaterial({ color: 0xf6c431, roughness: 0.5 });
    const dark = new THREE.MeshBasicMaterial({ color: 0x1d1d24 });
    const legs = new THREE.Mesh(new THREE.CapsuleGeometry(0.1, 0.22, 4, 8), trousers);
    legs.position.y = 0.21;
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.15, 0.24, 4, 10), shirt);
    body.position.y = 0.58;
    body.castShadow = true;
    // the head turns on its own (looking about); a round face, two eyes, a smile and a sou'wester
    head.position.y = 0.92;
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.15, 14, 10), skin);
    for (const x of [-0.05, 0.05]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 5), dark);
      eye.position.set(x, 0.02, 0.135);
      head.add(eye);
    }
    const smile = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.009, 4, 10, Math.PI), dark);
    smile.position.set(0, -0.045, 0.138);
    smile.rotation.z = Math.PI;
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.16, 0.12, 12), yellow);
    crown.position.y = 0.12;
    const brim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.025, 14), yellow);
    brim.position.set(0, 0.07, -0.03);
    brim.rotation.x = -0.18; // (longer at the back, like a real rain hat)
    head.add(face, smile, crown, brim);
    const arm = (side: number): THREE.Group => {
      const a = new THREE.Group();
      a.position.set(side * 0.19, 0.74, 0);
      const sleeve = new THREE.Mesh(new THREE.CapsuleGeometry(0.05, 0.22, 4, 6), shirt);
      sleeve.position.y = -0.14;
      const hand = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), skin);
      hand.position.y = -0.3;
      a.add(sleeve, hand);
      return a;
    };
    const armL = arm(-1), armR = arm(1);
    g.add(legs, body, head, armL, armR);
    return { g, head, armL, armR };
  }

  /** A little sailboat: a coloured hull, a wooden deck, a mast with a white sail, a lantern, a sailor. */
  private makeBoat(color: number): FogBoat {
    const g = new THREE.Group(), body = new THREE.Group();
    const hull = new THREE.MeshStandardMaterial({ color, roughness: 0.6 });
    const white = new THREE.MeshStandardMaterial({ color: 0xf7f4ec, roughness: 0.6 });
    const wood = new THREE.MeshStandardMaterial({ color: 0xb98a55, roughness: 0.85 });
    body.add(hullSlab(0.66, 3.3, -0.4, 0.05, white));
    body.add(hullSlab(0.7, 3.4, 0.05, 0.36, hull));
    body.add(hullSlab(0.58, 3.0, 0.36, 0.4, wood));
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.065, 3.1, 6), wood);
    mast.position.set(0, 1.9, 0.35);
    const sailShape = new THREE.Shape();
    sailShape.moveTo(0, 0);
    sailShape.lineTo(0, 2.5);
    sailShape.lineTo(1.35, 0);
    sailShape.closePath();
    const sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape), new THREE.MeshStandardMaterial({ color: 0xfdfbf4, roughness: 0.8, side: THREE.DoubleSide }));
    sail.rotation.y = Math.PI / 2; // (back along the boom, toward the stern)
    sail.position.set(0, 0.75, 0.3);
    sail.castShadow = true;
    // the lantern at the bow: dark in the fog, warming up in the light, lit once found
    const flame = new THREE.Mesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe27a }));
    flame.position.set(0, 0.8, 1.25);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.4, 5), wood);
    post.position.set(0, 0.58, 1.25);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffcf5a, transparent: true, opacity: 0, depthWrite: false, fog: false }));
    glow.position.copy(flame.position);
    glow.scale.setScalar(1.6);
    body.add(mast, sail, post, flame, glow);
    // the sailor keeps a lookout at the bow, in front of the sail
    const sailor = this.makeSailor(this.boats.length);
    sailor.g.position.set(0.1, 0.4, 0.82);
    body.add(sailor.g);
    g.add(body);
    // a big ❓ that shows through the fog
    const ask = makeTextSprite("❓", { bg: "rgba(255,255,255,0.92)", fg: "#c0461b", size: 64, height: 2.1 });
    (ask.material as THREE.SpriteMaterial).fog = false;
    ask.userData.w = ask.scale.x;
    ask.userData.h = ask.scale.y;
    ask.position.y = 4.8;
    g.add(ask);
    // and a thank-you once the light has found them
    const thanks = makeTextSprite("Thank you! 💛", { bg: "rgba(255,255,255,0.95)", fg: "#2a7a3b", size: 48, height: 0.95 });
    (thanks.material as THREE.SpriteMaterial).fog = false;
    thanks.userData.w = thanks.scale.x;
    thanks.userData.h = thanks.scale.y;
    thanks.visible = false;
    g.add(thanks);
    g.visible = false;
    this.group.add(g);
    return { g, body, ask, thanks, sailor, glow, flame, spot: new THREE.Vector3(), bearing: 0, lit: 0, state: "gone", t: 0, heading: 0, speed: 0, side: 1, r: 1.2, w: 0.25 };
  }
}
