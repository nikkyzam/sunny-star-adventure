/**
 * lostboat.ts — Skipper Sue's fishing boat, lost in the storm that blew out the Lighthouse.
 *
 * Until every lamp is home it drifts round and round outside Adventure Island's harbour, rocking
 * on the waves, its lantern dark and a ❓ over it: without the Lighthouse, Sue can't find the way
 * in. When the Lighthouse shines again it sails in and ties up beside the dock, its lantern lit.
 *
 * Drawn in code: a red-bottomed white hull, a wooden deck, a little wheelhouse, a mast with a flag
 * and a lantern, crates, a coil of rope and a lifebuoy. Skipper Sue herself is a villager (world.ts,
 * `boat: true`); boot.ts stands her on `deck` every frame. Nothing here is solid: it's out at sea.
 */

import * as THREE from "three";
import { makeTextSprite } from "./social";

export interface LostBoatDef {
  /** Where it drifts while lost: the middle of its circle, and how wide the circle is. */
  lost: [x: number, z: number, r: number];
  /** Its mooring by the dock, and which way its bow points (radians, 0 = +z). */
  home: [x: number, z: number, heading: number];
}

export type BoatState = "lost" | "coming" | "home";

/** Seconds for the trip in from the open sea to the dock. */
const TRIP = 22;

/** A top view of the hull, bow at +z: pointed at the front, round at the back. */
function hullShape(halfW: number, len: number): THREE.Shape {
  const s = new THREE.Shape();
  const back = -len / 2, front = len / 2;
  s.moveTo(-halfW, back + 0.5);
  s.quadraticCurveTo(-halfW, back, 0, back);
  s.quadraticCurveTo(halfW, back, halfW, back + 0.5);
  s.lineTo(halfW, front - 1.9);
  s.quadraticCurveTo(halfW, front - 0.5, 0, front);
  s.quadraticCurveTo(-halfW, front - 0.5, -halfW, front - 1.9);
  s.closePath();
  return s;
}

/** A slab of the hull from y0 to y1 (extruded upward from the top-view shape). */
export function hullSlab(halfW: number, len: number, y0: number, y1: number, mat: THREE.Material): THREE.Mesh {
  const g = new THREE.ExtrudeGeometry(hullShape(halfW, len), { depth: y1 - y0, bevelEnabled: false, curveSegments: 10 });
  // the shape's y becomes +z (bow forward) and the extrusion runs downward from y1
  g.rotateX(Math.PI / 2);
  g.translate(0, y1, 0);
  const m = new THREE.Mesh(g, mat);
  m.castShadow = true;
  return m;
}

export class LostBoat {
  readonly group = new THREE.Group();
  /** Where Skipper Sue stands (world space), kept up to date by update(). */
  readonly deck = new THREE.Vector3();
  readonly pos = new THREE.Vector3();
  state: BoatState = "lost";
  /** Seconds into the trip home. */
  private trip = 0;
  private path: THREE.CatmullRomCurve3 | null = null;
  private def: LostBoatDef | null = null;
  private seaY = 0;
  private t = Math.random() * 10;
  private angle = 0;
  private heading = 0;
  private readonly body = new THREE.Group();
  private readonly glass: THREE.MeshStandardMaterial;
  private readonly flame: THREE.Mesh;
  private readonly glow: THREE.Sprite;
  private readonly flag: THREE.Mesh;
  private readonly ask: THREE.Sprite;

  constructor() {
    const white = new THREE.MeshStandardMaterial({ color: 0xf7f4ec, roughness: 0.6 });
    const red = new THREE.MeshStandardMaterial({ color: 0xc8372d, roughness: 0.65 });
    const blue = new THREE.MeshStandardMaterial({ color: 0x2f6fb5, roughness: 0.55 });
    const wood = new THREE.MeshStandardMaterial({ color: 0xb98a55, roughness: 0.85 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x24364d, roughness: 0.3, metalness: 0.2 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc9a13b, roughness: 0.35, metalness: 0.6 });
    const halfW = 1.05, len = 5.4;
    // the hull: a red bottom under the waterline, white sides, a blue stripe, a wooden deck
    this.body.add(hullSlab(halfW * 0.92, len * 0.95, -0.55, -0.1, red));
    this.body.add(hullSlab(halfW, len, -0.1, 0.5, white));
    this.body.add(hullSlab(halfW * 1.01, len * 1.005, 0.18, 0.3, blue));
    const deck = hullSlab(halfW * 0.88, len * 0.92, 0.5, 0.56, wood);
    deck.receiveShadow = true;
    this.body.add(deck);
    // the wheelhouse at the back, with windows all round
    const house = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.25, 1.3), white);
    house.position.set(0, 1.18, -1.25);
    house.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(1.62, 0.12, 1.55), blue);
    roof.position.set(0, 1.86, -1.25);
    this.body.add(house, roof);
    for (const [x, z, ry, w] of [[0, -0.59, 0, 1.05], [0.71, -1.25, Math.PI / 2, 0.9], [-0.71, -1.25, Math.PI / 2, 0.9]] as const) {
      const win = new THREE.Mesh(new THREE.PlaneGeometry(w, 0.5), dark);
      win.position.set(x, 1.38, z);
      win.rotation.y = ry;
      if (x < 0) win.rotation.y += Math.PI;
      this.body.add(win);
    }
    // the mast, its flag, and the lantern that guides the boat (dark until the Lighthouse shines)
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.09, 3.6, 8), wood);
    mast.position.set(0, 2.3, 0.75);
    this.body.add(mast);
    this.flag = new THREE.Mesh(new THREE.PlaneGeometry(0.8, 0.5, 6, 1), new THREE.MeshStandardMaterial({ color: 0xffd23d, side: THREE.DoubleSide, roughness: 0.8 }));
    this.flag.geometry.translate(0.4, 0, 0);
    this.flag.position.set(0.05, 3.85, 0.75);
    this.body.add(this.flag);
    const lamp = new THREE.Group();
    lamp.position.set(0.2, 2.75, 0.75);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.14, 8), brass);
    cap.position.y = 0.2;
    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.06, 8), brass);
    base.position.y = -0.13;
    this.glass = new THREE.MeshStandardMaterial({ color: 0x5d6572, roughness: 0.2, transparent: true, opacity: 0.85 });
    const glassM = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.24, 8), this.glass);
    this.flame = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffe27a }));
    this.glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color: 0xffcf5a, transparent: true, opacity: 0.75, depthWrite: false }));
    this.glow.scale.setScalar(1.3);
    lamp.add(cap, base, glassM, this.flame, this.glow);
    this.body.add(lamp);
    // the catch: crates, a coil of rope, and a lifebuoy on the wheelhouse
    for (const [x, z, s] of [[0.55, -0.25, 0.5], [-0.55, -0.15, 0.42], [0.5, 0.25, 0.36]] as const) {
      const c = new THREE.Mesh(new THREE.BoxGeometry(s, s * 0.75, s), wood);
      c.position.set(x, 0.56 + s * 0.375, z);
      c.rotation.y = x * 0.6;
      c.castShadow = true;
      this.body.add(c);
    }
    const rope = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.07, 6, 14), new THREE.MeshStandardMaterial({ color: 0xd9c08a, roughness: 0.9 }));
    rope.rotation.x = Math.PI / 2;
    rope.position.set(-0.48, 0.62, 0.45);
    const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.09, 8, 16), red);
    buoy.position.set(0, 1.2, -1.92);
    this.body.add(rope, buoy);
    this.group.add(this.body);
    // a question mark over a lost boat, seen from the shore
    this.ask = makeTextSprite("❓", { bg: "rgba(255,255,255,0.92)", fg: "#c0461b", size: 64, height: 1.6 });
    this.ask.position.set(0, 6, 0);
    this.group.add(this.ask);
    this.group.visible = false;
  }

  get active(): boolean {
    return this.group.visible;
  }

  /** Put it in this level's sea: lost out past the harbour, or tied up at home. */
  place(def: LostBoatDef, seaY: number, home: boolean): void {
    this.def = def;
    this.seaY = seaY;
    this.trip = 0;
    this.path = null;
    this.angle = Math.random() * Math.PI * 2;
    this.setState(home ? "home" : "lost");
    this.group.visible = true;
    this.update(0);
  }

  hide(): void {
    this.group.visible = false;
    this.def = null;
  }

  /** The Lighthouse is shining: sail in from wherever it is now, round to the dock. */
  sailHome(): void {
    if (!this.def || this.state !== "lost") return;
    const [hx, hz, hh] = this.def.home;
    const from = this.pos.clone();
    // come in from the open sea and turn in alongside the dock, bow first
    const approach = new THREE.Vector3(hx - Math.sin(hh) * 9, this.seaY, hz - Math.cos(hh) * 9);
    const mid = from.clone().lerp(approach, 0.5);
    this.path = new THREE.CatmullRomCurve3([from, mid, approach, new THREE.Vector3(hx, this.seaY, hz)]);
    this.trip = 0;
    this.setState("coming");
  }

  private setState(s: BoatState): void {
    this.state = s;
    const lit = s !== "lost";
    this.glass.color.setHex(lit ? 0xffd98a : 0x5d6572);
    this.glass.emissive.setHex(lit ? 0xffa526 : 0x000000);
    this.glass.emissiveIntensity = lit ? 1.1 : 0;
    this.flame.visible = lit;
    this.glow.visible = lit;
    this.ask.visible = !lit;
  }

  update(dt: number): void {
    if (!this.def) return;
    this.t += dt;
    const t = this.t;
    const sea = this.seaY;
    let rock = 0.03;
    if (this.state === "lost") {
      // round and round, slowly, rocking on the waves
      const [cx, cz, r] = this.def.lost;
      this.angle += dt * 0.11;
      this.pos.set(cx + Math.cos(this.angle) * r, sea, cz + Math.sin(this.angle) * r);
      this.heading = Math.atan2(-Math.sin(this.angle), Math.cos(this.angle)); // along the circle
      rock = 0.09;
    } else if (this.state === "coming" && this.path) {
      this.trip = Math.min(TRIP, this.trip + dt);
      // ease in and out, so it sets off and ties up gently
      const u = this.trip / TRIP;
      const e = u * u * (3 - 2 * u);
      this.path.getPointAt(e, this.pos);
      const ahead = this.path.getTangentAt(Math.min(0.999, e));
      if (ahead.lengthSq() > 1e-6) this.heading = Math.atan2(ahead.x, ahead.z);
      rock = 0.05;
      if (this.trip >= TRIP) {
        this.heading = this.def.home[2];
        this.setState("home");
      }
    } else {
      const [hx, hz, hh] = this.def.home;
      this.pos.set(hx, sea, hz);
      this.heading = hh;
    }
    this.group.position.set(this.pos.x, sea + Math.sin(t * 1.1) * 0.07, this.pos.z);
    this.group.rotation.y = this.heading;
    this.body.rotation.z = Math.sin(t * 1.3) * rock;
    this.body.rotation.x = Math.sin(t * 0.9 + 1) * rock * 0.6;
    // the flag flutters; the lantern's flame flickers
    const fp = this.flag.geometry.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < fp.count; i++) {
      const x = fp.getX(i);
      fp.setZ(i, Math.sin(t * 6 + x * 6) * 0.08 * x);
    }
    fp.needsUpdate = true;
    if (this.glow.visible) this.glow.scale.setScalar(1.25 + Math.sin(t * 7) * 0.08);
    this.ask.position.y = 6 + Math.sin(t * 2) * 0.2;
    // Skipper Sue stands at the bow, in front of the mast
    this.deck.set(0, 0.56, 1.75).applyAxisAngle(THREE.Object3D.DEFAULT_UP, this.heading).add(this.group.position);
  }
}

/** A soft round glow for the lantern. */
export function glowTexture(): THREE.CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,246,210,1)");
  grad.addColorStop(0.45, "rgba(255,220,120,0.55)");
  grad.addColorStop(1, "rgba(255,190,60,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
