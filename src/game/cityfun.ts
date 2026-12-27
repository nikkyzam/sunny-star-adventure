/**
 * cityfun.ts — things to do in the city: treats at the shop counters (bought with play coins), a
 * check-up at the doctor's, a verse at the library, the town hall clock, and pigeons on the square
 * that peck about, bob their heads as they walk, flutter up if you run at them, and come for crumbs
 * if you stand still and feed them.
 */

import * as THREE from "three";

export type TreatKind = "speed" | "jump" | "big" | "heart" | "float" | "flowers" | "checkup" | "verse" | "clock";

export interface Treat {
  icon: string;
  label: string;
  /** Play coins (0 = free). */
  price: number;
  kind: TreatKind;
  /** What the shopkeeper says, taking turns. */
  lines: string[];
}

/** By shop sign: what the counter offers. */
export const CITY_TREATS: Record<string, Treat> = {
  "🍦 Ice Cream": {
    icon: "🍦", label: "Buy an ice cream", price: 2, kind: "speed",
    lines: ["🍓 A strawberry ice cream! Yum! Super speed!", "🍫 A chocolate ice cream! Yum! Super speed!", "🍦 A vanilla cone with sprinkles! Super speed!",
      "🍋 A lemon ice cream! Zingy! Super speed!", "🫐 A blueberry ice cream! Super speed!", "🍌 A banana ice cream! Super speed!"],
  },
  "🥐 Bakery": {
    icon: "🥐", label: "Buy a warm bun", price: 2, kind: "jump",
    lines: ["🥐 A warm cinnamon bun, fresh from the oven! Mega jumps!", "🥨 A soft pretzel! Mega jumps!", "🧁 A cupcake with a cherry on top! Mega jumps!", "🍞 A little honey loaf! Mega jumps!"],
  },
  "🍭 Sweet Shop": {
    icon: "🍭", label: "Buy a lollipop", price: 1, kind: "big",
    lines: ["🍭 A giant swirly lollipop! You feel GIANT!", "🍬 A rainbow sweet! You feel GIANT!", "🍫 A chocolate coin! You feel GIANT!"],
  },
  "🧃 Juice Bar": {
    icon: "🧃", label: "Buy a juice", price: 1, kind: "heart",
    lines: ["🍊 Fresh orange juice! +1 ♥", "🍎 Cold apple juice! +1 ♥", "🍓 A strawberry smoothie! +1 ♥", "🥭 A mango smoothie! +1 ♥"],
  },
  "☕ Café": {
    icon: "☕", label: "Buy a hot chocolate", price: 1, kind: "heart",
    lines: ["☕ A hot chocolate with marshmallows. Cosy! +1 ♥", "🥛 A warm milk with honey. Cosy! +1 ♥", "🍪 Milk and a cookie. Cosy! +1 ♥"],
  },
  "🎈 Balloons": {
    icon: "🎈", label: "Buy a balloon", price: 3, kind: "float",
    lines: ["🎈 A big red balloon! Up, up and away!", "🎈 A shiny balloon! Hold on tight!", "🎈 Whee! Look how high you go!"],
  },
  "💐 Flowers": {
    icon: "💐", label: "Buy flowers to give", price: 2, kind: "flowers",
    lines: ["💐 A bunch of flowers! Give them to someone to make their day: talk to a villager."],
  },
  "🩺 Doctor": {
    icon: "🩺", label: "Have a check-up", price: 0, kind: "checkup",
    lines: ["🩺 \"Say aah!\" The doctor says you're healthy and strong! Hearts full ♥", "🩺 The doctor listens to your heart: thump, thump! Hearts full ♥"],
  },
  "📚 Library": {
    icon: "📖", label: "Read a Bible verse", price: 0, kind: "verse",
    lines: [],
  },
  "🏛️ Town Hall": {
    icon: "🕰️", label: "Read the big clock", price: 0, kind: "clock",
    lines: [],
  },
};

/** What the big clock says, the way you'd say it out loud. */
export function clockWords(d: Date): string {
  const h = d.getHours() % 12 || 12, m = d.getMinutes();
  const next = (h % 12) + 1;
  if (m === 0) return `${h} o'clock`;
  if (m === 15) return `quarter past ${h}`;
  if (m === 30) return `half past ${h}`;
  if (m === 45) return `quarter to ${next}`;
  return `${h}:${String(m).padStart(2, "0")}`;
}

// ── pigeons ──

type State = "peck" | "fly" | "land";

interface Bird {
  g: THREE.Group;
  head: THREE.Object3D;
  wings: THREE.Object3D[];
  home: THREE.Vector2;
  state: State;
  t: number;
  /** Where it's walking (or flying) to. */
  goal: THREE.Vector3;
  heading: number;
  speed: number;
  /** Seconds left being fed (they stay round the crumbs). */
  fed: number;
  crumbs: THREE.Vector2;
  phase: number;
}

const GREY = 0x9aa3ad, DARK = 0x5d6672;

/** A pigeon: grey body, a darker head with a green-purple neck, a little beak, wings that flap. */
function pigeonModel(mats: Record<string, THREE.Material>): { g: THREE.Group; head: THREE.Object3D; wings: THREE.Object3D[] } {
  const g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), mats.grey);
  body.scale.set(0.95, 0.9, 1.45);
  body.position.y = 0.15;
  body.castShadow = true;
  g.add(body);
  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.025, 0.14), mats.dark);
  tail.position.set(0, 0.17, -0.17);
  tail.rotation.x = -0.35;
  g.add(tail);
  const head = new THREE.Object3D();
  head.position.set(0, 0.24, 0.1);
  g.add(head);
  const neck = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 6), mats.neck);
  neck.position.set(0, -0.03, -0.01);
  head.add(neck);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), mats.dark);
  skull.position.set(0, 0.02, 0.02);
  head.add(skull);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.05, 5), mats.beak);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.01, 0.08);
  head.add(beak);
  for (const s of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.011, 5, 4), mats.eye);
    eye.position.set(s * 0.036, 0.03, 0.045);
    head.add(eye);
  }
  const wings: THREE.Object3D[] = [];
  for (const s of [-1, 1]) {
    const pivot = new THREE.Object3D();
    pivot.position.set(s * 0.07, 0.2, 0.0);
    const w = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.2), mats.wing);
    w.position.set(s * 0.09, 0, -0.03);
    pivot.add(w);
    g.add(pivot);
    wings.push(pivot);
  }
  for (const s of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.08, 4), mats.beak);
    leg.position.set(s * 0.03, 0.04, 0.01);
    g.add(leg);
  }
  return { g, head, wings };
}

export class Pigeons {
  readonly group = new THREE.Group();
  private birds: Bird[] = [];
  private mats: Record<string, THREE.Material> | null = null;
  private last: THREE.Vector3[] = [];
  /** Take-offs so far (for tests). */
  flights = 0;

  build(spots: [number, number, number][], groundAt: (x: number, z: number) => number): void {
    for (const b of this.birds) this.group.remove(b.g);
    this.birds = [];
    this.groundAt = groundAt;
    if (!spots.length) return;
    this.mats ??= {
      grey: new THREE.MeshStandardMaterial({ color: GREY, roughness: 0.8 }),
      dark: new THREE.MeshStandardMaterial({ color: DARK, roughness: 0.8 }),
      neck: new THREE.MeshStandardMaterial({ color: 0x5a7f78, roughness: 0.35, metalness: 0.3, emissive: 0x2a1d3a, emissiveIntensity: 0.4 }),
      wing: new THREE.MeshStandardMaterial({ color: 0x8b95a1, roughness: 0.8 }),
      beak: new THREE.MeshStandardMaterial({ color: 0xd98b8b, roughness: 0.7 }),
      eye: new THREE.MeshBasicMaterial({ color: 0xff8a2a }),
    };
    let k = 0;
    for (const [x, z, n] of spots) {
      for (let i = 0; i < n; i++, k++) {
        const m = pigeonModel(this.mats);
        const a = (i / n) * Math.PI * 2 + k, r = 0.6 + ((k * 37) % 10) / 6;
        const px = x + Math.cos(a) * r, pz = z + Math.sin(a) * r;
        m.g.position.set(px, groundAt(px, pz), pz);
        this.group.add(m.g);
        this.birds.push({
          g: m.g, head: m.head, wings: m.wings, home: new THREE.Vector2(x, z), state: "peck", t: Math.random() * 3,
          goal: new THREE.Vector3(px, 0, pz), heading: a, speed: 0, fed: 0, crumbs: new THREE.Vector2(), phase: Math.random() * 10,
        });
      }
    }
  }

  private groundAt: (x: number, z: number) => number = () => 0;

  /** A flock with birds on the ground near `p`? (to offer feeding) */
  near(p: THREE.Vector3, r = 4): boolean {
    return this.birds.some((b) => b.state === "peck" && Math.hypot(b.g.position.x - p.x, b.g.position.z - p.z) < r);
  }

  /** Crumbs at `p`: the birds nearby on the ground come round and peck for a while. */
  feed(p: THREE.Vector3): number {
    let n = 0;
    for (const b of this.birds) {
      if (b.state !== "peck" || Math.hypot(b.g.position.x - p.x, b.g.position.z - p.z) > 9) continue;
      const a = Math.random() * Math.PI * 2, r = 0.65 + Math.random() * 0.55;
      b.goal.set(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r);
      b.crumbs.set(p.x, p.z);
      b.fed = 9;
      b.t = 0;
      n++;
    }
    return n;
  }

  /** How many are being fed right now (for tests). */
  get feeding(): number {
    return this.birds.filter((b) => b.fed > 0 && b.state === "peck").length;
  }

  /** Returns how many took off this step (a running kid came too close). */
  update(dt: number, t: number, kids: THREE.Vector3[]): number {
    if (!this.birds.length) return 0;
    // how fast each kid is going (a kid walking past slowly doesn't scare them)
    const speeds = kids.map((k, i) => {
      const prev = this.last[i];
      const v = prev && dt > 0 ? Math.hypot(k.x - prev.x, k.z - prev.z) / dt : 0;
      (this.last[i] ??= new THREE.Vector3()).copy(k);
      // (a jump across the map — a new level, a respawn — isn't running)
      return v > 25 ? 0 : v;
    });
    let flew = 0;
    for (const b of this.birds) {
      const pos = b.g.position;
      b.t += dt;
      if (b.state === "peck") {
        // (being fed, they trust you: only running at them scares them off)
        const scare = kids.some((k, i) => Math.hypot(k.x - pos.x, k.z - pos.z) < (speeds[i] > 3 ? 2.6 : b.fed > 0 ? 0 : 0.4) && Math.abs(k.y - pos.y) < 2);
        if (scare) {
          // flap away from the kid, up into the air, and round
          b.state = "fly";
          b.t = 0;
          b.fed = 0;
          const k = kids.reduce((a, c) => (Math.hypot(c.x - pos.x, c.z - pos.z) < Math.hypot(a.x - pos.x, a.z - pos.z) ? c : a));
          const away = Math.atan2(pos.x - k.x, pos.z - k.z) + (Math.random() - 0.5) * 0.8;
          b.goal.set(pos.x + Math.sin(away) * 5, pos.y + 3.2 + Math.random() * 1.6, pos.z + Math.cos(away) * 5);
          flew++;
          this.flights++;
          continue;
        }
        if (b.fed > 0) b.fed -= dt;
        // walk to the goal with that head-bob, peck about, then pick somewhere new
        const dx = b.goal.x - pos.x, dz = b.goal.z - pos.z, dist = Math.hypot(dx, dz);
        if (dist > 0.06) {
          b.heading = turnTo(b.heading, Math.atan2(dx, dz), dt * 6);
          const step = Math.min(dist, dt * (b.fed > 0 ? 0.9 : 0.45));
          pos.x += Math.sin(b.heading) * step;
          pos.z += Math.cos(b.heading) * step;
          pos.y = this.groundAt(pos.x, pos.z);
          // the head pumps forward and back with each step
          const bob = Math.sin((t + b.phase) * 14);
          b.head.position.z = 0.1 + bob * 0.03;
          b.head.position.y = 0.24;
          b.head.rotation.x = 0;
        } else {
          // pecking at the ground
          const peck = Math.max(0, Math.sin((t + b.phase) * (b.fed > 0 ? 9 : 5)));
          b.head.rotation.x = peck * 0.9;
          b.head.position.y = 0.24 - peck * 0.08;
          b.head.position.z = 0.1 + peck * 0.04;
          if (b.t > (b.fed > 0 ? 1.2 : 2.5 + (b.phase % 3))) {
            b.t = 0;
            const a = Math.random() * Math.PI * 2;
            if (b.fed > 0) {
              // hop to another crumb round the kid
              const r = 0.65 + Math.random() * 0.55;
              b.goal.set(b.crumbs.x + Math.cos(a) * r, 0, b.crumbs.y + Math.sin(a) * r);
            } else {
              const r = Math.random() * 3.2;
              b.goal.set(b.home.x + Math.cos(a) * r, 0, b.home.y + Math.sin(a) * r);
            }
          }
        }
        for (const w of b.wings) w.rotation.z = 0;
        b.g.rotation.y = b.heading;
        continue;
      }
      // flying: flap hard, head for the goal, then circle home and come down
      const flap = Math.sin((t + b.phase) * 28) * 0.9;
      b.wings[0].rotation.z = 0.2 + flap;
      b.wings[1].rotation.z = -0.2 - flap;
      b.head.rotation.x = -0.2;
      if (b.state === "fly") {
        const dx = b.goal.x - pos.x, dy = b.goal.y - pos.y, dz = b.goal.z - pos.z;
        const d = Math.hypot(dx, dy, dz);
        const v = dt * 5.5;
        if (d > 0.3) { pos.x += (dx / d) * Math.min(v, d); pos.y += (dy / d) * Math.min(v, d); pos.z += (dz / d) * Math.min(v, d); }
        b.heading = turnTo(b.heading, Math.atan2(dx, dz), dt * 5);
        if (b.t > 3 + (b.phase % 2)) {
          // pick a landing spot back near home
          b.state = "land";
          b.t = 0;
          const a = Math.random() * Math.PI * 2, r = 0.5 + Math.random() * 3;
          const lx = b.home.x + Math.cos(a) * r, lz = b.home.y + Math.sin(a) * r;
          b.goal.set(lx, this.groundAt(lx, lz), lz);
        } else if (d < 0.6) {
          // circle about up there
          const a = b.t * 1.6 + b.phase;
          b.goal.set(b.home.x + Math.cos(a) * 4, b.goal.y, b.home.y + Math.sin(a) * 4);
        }
      } else {
        const dx = b.goal.x - pos.x, dy = b.goal.y - pos.y, dz = b.goal.z - pos.z;
        const d = Math.hypot(dx, dy, dz);
        const v = dt * 4;
        b.heading = turnTo(b.heading, Math.atan2(dx, dz), dt * 5);
        if (d > 0.08) { pos.x += (dx / d) * Math.min(v, d); pos.y += (dy / d) * Math.min(v, d); pos.z += (dz / d) * Math.min(v, d); }
        else {
          b.state = "peck";
          b.t = 0;
          pos.y = b.goal.y;
          b.goal.set(pos.x, 0, pos.z);
        }
      }
      b.g.rotation.y = b.heading;
    }
    return flew;
  }
}

function turnTo(from: number, to: number, max: number): number {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return from + Math.max(-max, Math.min(max, d));
}
