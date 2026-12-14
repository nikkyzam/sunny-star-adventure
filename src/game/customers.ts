/**
 * customers.ts — thirsty children who come to the lemonade stand, one at a time. Each walks up the
 * beach to the counter, waits (looking hopefully at the jug), takes a cup with a "thank you!",
 * and wanders off sipping it. Then, after a little while, the next one comes.
 * They're made-up children (Pip, Rosie, Tobi), and they only come while a kid is nearby.
 */
import * as THREE from "three";
import { Player } from "./player";
import { lookOf, safeLook } from "./profile";
import type { LemonadeStand } from "./beachfun";

const NAMES = ["Pip", "Rosie", "Tobi"];
const LOOKS = [
  { body: 0, outfit: 2, skin: 1, hair: 3, hairColor: 2, glasses: 0, clothes: 1 },
  { body: 1, outfit: 5, skin: 3, hair: 1, hairColor: 4, glasses: 0, clothes: 0 },
  { body: 0, outfit: 0, skin: 4, hair: 0, hairColor: 0, glasses: 1, clothes: 2 },
];

interface Customer {
  p: Player;
  name: string;
  cup: THREE.Group;
  state: "away" | "in" | "wait" | "out";
  path: THREE.Vector3[];
  leg: number;
}

function makeCup(): THREE.Group {
  const g = new THREE.Group();
  const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.042, 0.12, 10), new THREE.MeshStandardMaterial({ color: 0xff6b9d, roughness: 0.6 }));
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.005, 10), new THREE.MeshStandardMaterial({ color: 0xfff08a, roughness: 0.3 }));
  top.position.y = 0.05;
  const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.16, 5), new THREE.MeshStandardMaterial({ color: 0xffffff }));
  straw.position.set(0.02, 0.1, 0);
  straw.rotation.z = -0.2;
  g.add(cup, top, straw);
  return g;
}

export class LemonadeQueue {
  readonly group = new THREE.Group();
  private kids: Customer[] = [];
  private turn = 0;
  private wait = 2;
  private built = false;
  /** Cups handed out so far (this visit to the level). */
  served = 0;

  constructor(private stand: LemonadeStand, private enter: THREE.Vector3[], private leave: THREE.Vector3[], private groundY: (x: number, z: number) => number) {}

  /** The customer at the counter waiting for a cup, if any. */
  get waiting(): Customer | null {
    return this.kids.find((k) => k.state === "wait") ?? null;
  }

  /** Where each customer is (for tests). */
  get where(): { name: string; state: string; at: number[] }[] {
    return this.kids.map((k) => ({ name: k.name, state: k.state, at: k.p.pos.toArray() }));
  }

  private build(): void {
    this.built = true;
    this.kids = NAMES.map((name, i) => {
      const p = new Player({ ...lookOf(safeLook(LOOKS[i])) });
      p.setHat(0);
      p.group.visible = false;
      const cup = makeCup();
      cup.visible = false;
      p.group.add(cup);
      cup.position.set(0.24, 0.95, 0.28);
      this.group.add(p.group);
      return { p, name, cup, state: "away" as const, path: [], leg: 0 };
    });
  }

  /** Hand the waiting customer a cup; returns their name. */
  serve(): string | null {
    const k = this.waiting;
    if (!k) return null;
    k.cup.visible = true;
    k.state = "out";
    k.path = this.leave;
    k.leg = 0;
    this.served++;
    this.wait = 5;
    return k.name;
  }

  /** Move the customers along. `near` is whether a kid is close enough to see them. */
  update(dt: number, near: boolean): "arrived" | null {
    if (!near && !this.kids.some((k) => k.state !== "away")) return null;
    if (!this.built) this.build();
    let ev: "arrived" | null = null;
    // the next one sets off once nobody's on their way in or waiting
    if (near && !this.kids.some((k) => k.state === "in" || k.state === "wait")) {
      this.wait -= dt;
      if (this.wait <= 0) {
        const k = this.kids[this.turn % this.kids.length];
        if (k.state === "away") {
          this.turn++;
          k.state = "in";
          k.path = [...this.enter, this.stand.front];
          k.leg = 0;
          k.cup.visible = false;
          k.p.pos.copy(k.path[0]);
          k.p.group.visible = true;
        }
      }
    }
    for (const k of this.kids) {
      if (k.state === "away") continue;
      let vx = 0, vz = 0;
      if (k.state === "in" || k.state === "out") {
        const target = k.path[Math.min(k.leg + 1, k.path.length - 1)];
        const dx = target.x - k.p.pos.x, dz = target.z - k.p.pos.z, d = Math.hypot(dx, dz);
        const sp = k.state === "out" ? 1.6 : 2.2;
        if (d < 0.15) {
          k.leg++;
          if (k.leg >= k.path.length - 1) {
            if (k.state === "in") { k.state = "wait"; ev = "arrived"; }
            else { k.state = "away"; k.p.group.visible = false; k.cup.visible = false; }
          }
        } else {
          const step = Math.min(d, sp * dt);
          vx = (dx / d) * sp; vz = (dz / d) * sp;
          k.p.facing = Math.atan2(dx, dz);
          k.p.pos.x += (dx / d) * step;
          k.p.pos.z += (dz / d) * step;
        }
      }
      if (k.state === "wait") k.p.facing = this.stand.facing + Math.PI;
      // sip, sip: the cup goes up to the mouth now and then on the way home
      if (k.state === "out") {
        const sip = (performance.now() / 1000 + k.name.length) % 2.4 < 0.6;
        k.cup.position.set(sip ? 0.1 : 0.24, sip ? 1.32 : 0.95, sip ? 0.2 : 0.28);
      }
      const y = this.groundY(k.p.pos.x, k.p.pos.z);
      k.p.group.rotation.y = k.p.facing;
      k.p.applyRemote(dt, k.p.pos.x, y, k.p.pos.z, vx, 0, vz, true, false, false, k.p.facing, false);
      k.p.group.rotation.y = k.p.facing;
    }
    return ev;
  }

  /** Back to the start (a new visit to the level). */
  reset(): void {
    for (const k of this.kids) { k.state = "away"; k.p.group.visible = false; k.cup.visible = false; }
    this.turn = 0;
    this.wait = 2;
    this.served = 0;
  }
}
