/**
 * pets.ts — a pet that follows its kid everywhere: puppy, kitten, duckling or baby dragon, and the
 * Shine Level gifts and Treasure Shop treats (shine.ts): a lamb, fox, bunny, fawn, dove, pony,
 * turtle, penguin and alpaca.
 * Pets are chosen on the dress-up screen, show up for friends online, hop along behind you,
 * and do a happy spin when you dance or send a heart.
 */

import * as THREE from "three";
import { loadAnimal, makeAnimal, type AnimalKind, type AnimalModel } from "./critters";

/** Pets that have a real animated model (shown once it has loaded; the blocky one until then). */
const REAL: Partial<Record<number, AnimalKind>> = { 1: "shibainu", 5: "husky", 7: "fox", 9: "deer", 11: "horse_white", 14: "alpaca" };
/** How big each real one is next to its grown-up size (the fawn, pony and alpaca are babies). */
const REAL_SCALE: Partial<Record<number, number>> = { 1: 0.9, 5: 0.85, 7: 1, 9: 0.42, 11: 0.42, 14: 0.4 };
/** The blocky stand-in's fur until the real one has loaded. */
const STAND_IN: Partial<Record<number, [number, number]>> = {
  1: [0xd9a066, 0x8a5a33], 5: [0xb8bec9, 0x4a4f5c], 7: [0xe07a2e, 0x3a2a22], 9: [0xc8925a, 0x8a5a33], 11: [0xf2efe8, 0xb8b0a0], 14: [0xf3e3c8, 0xd8c4a0],
};

function mat(color: number): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, flatShading: false, roughness: 0.8 });
}

function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number): THREE.Mesh {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Build a pet mesh facing +Z. `kind` is an index into PETS (profile.ts); 0 = none. */
export function makePet(kind: number): THREE.Group | null {
  const g = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x33323e, roughness: 0.4 });
  const eyes = (y: number, z: number, dx: number) => {
    for (const sx of [-1, 1]) part(g, new THREE.SphereGeometry(0.035, 6, 6), dark, dx * sx, y, z);
  };
  if (STAND_IN[kind]) {
    // puppy (5: a grey husky puppy; and the stand-in for the other real animals while they load)
    const fur = mat(STAND_IN[kind]![0]), ear = mat(STAND_IN[kind]![1]);
    part(g, new THREE.CapsuleGeometry(0.17, 0.3, 4, 8), fur, 0, 0.3, 0).rotation.x = Math.PI / 2;
    part(g, new THREE.SphereGeometry(0.19, 10, 8), fur, 0, 0.5, 0.3);
    part(g, new THREE.SphereGeometry(0.09, 8, 6), mat(0xfff1dc), 0, 0.45, 0.46);
    part(g, new THREE.SphereGeometry(0.035, 6, 6), dark, 0, 0.48, 0.54);
    for (const sx of [-1, 1]) {
      part(g, new THREE.BoxGeometry(0.08, 0.2, 0.12), ear, 0.17 * sx, 0.52, 0.27).rotation.z = 0.25 * sx;
      part(g, new THREE.CylinderGeometry(0.05, 0.05, 0.2, 6), fur, 0.11 * sx, 0.1, 0.18);
      part(g, new THREE.CylinderGeometry(0.05, 0.05, 0.2, 6), fur, 0.11 * sx, 0.1, -0.18);
    }
    part(g, new THREE.CylinderGeometry(0.03, 0.045, 0.25, 6), fur, 0, 0.45, -0.33).rotation.x = -0.7;
    eyes(0.56, 0.46, 0.08);
  } else if (kind === 2) {
    // kitten
    const fur = mat(0x9aa4b0), pink = mat(0xffb3c6);
    part(g, new THREE.CapsuleGeometry(0.15, 0.26, 4, 8), fur, 0, 0.27, 0).rotation.x = Math.PI / 2;
    part(g, new THREE.SphereGeometry(0.18, 10, 8), fur, 0, 0.46, 0.27);
    part(g, new THREE.SphereGeometry(0.03, 6, 6), pink, 0, 0.44, 0.45);
    for (const sx of [-1, 1]) {
      part(g, new THREE.ConeGeometry(0.07, 0.14, 4), fur, 0.11 * sx, 0.66, 0.26);
      part(g, new THREE.CylinderGeometry(0.04, 0.04, 0.18, 6), fur, 0.09 * sx, 0.09, 0.16);
      part(g, new THREE.CylinderGeometry(0.04, 0.04, 0.18, 6), fur, 0.09 * sx, 0.09, -0.16);
    }
    part(g, new THREE.CylinderGeometry(0.03, 0.03, 0.42, 6), fur, 0, 0.5, -0.32).rotation.x = -0.35;
    eyes(0.5, 0.42, 0.075);
  } else if (kind === 3) {
    // duckling
    const yellow = mat(0xffe066), orange = mat(0xff9f43);
    part(g, new THREE.SphereGeometry(0.2, 10, 8), yellow, 0, 0.25, 0).scale.set(1, 0.9, 1.2);
    part(g, new THREE.SphereGeometry(0.14, 10, 8), yellow, 0, 0.5, 0.14);
    part(g, new THREE.ConeGeometry(0.06, 0.14, 6), orange, 0, 0.48, 0.3).rotation.x = Math.PI / 2;
    for (const sx of [-1, 1]) {
      part(g, new THREE.SphereGeometry(0.1, 8, 6), yellow, 0.19 * sx, 0.27, -0.02).scale.set(0.4, 0.8, 1.1);
      part(g, new THREE.BoxGeometry(0.1, 0.03, 0.14), orange, 0.08 * sx, 0.02, 0.04);
    }
    eyes(0.55, 0.25, 0.07);
  } else if (kind === 4) {
    // baby dragon
    const green = mat(0x5ed48a), belly = mat(0xfff1a8), wing = mat(0xb197fc);
    part(g, new THREE.SphereGeometry(0.22, 10, 8), green, 0, 0.3, 0).scale.set(1, 1.05, 1.15);
    part(g, new THREE.SphereGeometry(0.15, 8, 6), belly, 0, 0.26, 0.12);
    part(g, new THREE.SphereGeometry(0.17, 10, 8), green, 0, 0.6, 0.2);
    part(g, new THREE.BoxGeometry(0.16, 0.1, 0.16), green, 0, 0.56, 0.36);
    for (const sx of [-1, 1]) {
      part(g, new THREE.ConeGeometry(0.035, 0.12, 5), belly, 0.08 * sx, 0.8, 0.16);
      const w = part(g, new THREE.ConeGeometry(0.16, 0.34, 3), wing, 0.26 * sx, 0.5, -0.08);
      w.rotation.z = -1.1 * sx;
      w.scale.z = 0.25;
      part(g, new THREE.CylinderGeometry(0.05, 0.05, 0.14, 6), green, 0.1 * sx, 0.07, 0.06);
    }
    part(g, new THREE.ConeGeometry(0.08, 0.4, 6), green, 0, 0.22, -0.36).rotation.x = -1.9;
    for (let i = 0; i < 3; i++) part(g, new THREE.ConeGeometry(0.035, 0.09, 4), wing, 0, 0.56 - i * 0.07, -0.1 - i * 0.09);
    eyes(0.66, 0.34, 0.085);
  } else if (kind === 6) {
    // a little lamb: a cloud of wool, a soft cream face and dark legs
    const wool = new THREE.MeshStandardMaterial({ color: 0xfbf8f2, roughness: 1 });
    const face = mat(0xf2dccb), hoof = mat(0x3b3030), pink = mat(0xffb3c6);
    const puffs: [number, number, number, number][] = [
      [0, 0.34, 0, 0.17], [0.1, 0.38, 0.1, 0.12], [-0.1, 0.38, 0.1, 0.12], [0.11, 0.36, -0.1, 0.12], [-0.11, 0.36, -0.1, 0.12],
      [0, 0.45, 0, 0.13], [0, 0.32, 0.16, 0.12], [0, 0.33, -0.17, 0.12], [0.13, 0.28, 0, 0.11], [-0.13, 0.28, 0, 0.11],
    ];
    for (const [x, y, z, r] of puffs) part(g, new THREE.SphereGeometry(r, 10, 8), wool, x, y, z);
    part(g, new THREE.SphereGeometry(0.11, 10, 8), face, 0, 0.47, 0.25).scale.set(0.95, 1, 1.15);
    part(g, new THREE.SphereGeometry(0.075, 8, 6), wool, 0, 0.57, 0.22); // a tuft on top
    part(g, new THREE.SphereGeometry(0.02, 6, 6), pink, 0, 0.45, 0.37);
    for (const sx of [-1, 1]) {
      const e = part(g, new THREE.SphereGeometry(0.05, 8, 6), face, 0.12 * sx, 0.5, 0.22);
      e.scale.set(1.5, 0.55, 0.8);
      e.rotation.z = -0.4 * sx;
      part(g, new THREE.CylinderGeometry(0.03, 0.028, 0.2, 6), hoof, 0.09 * sx, 0.1, 0.11);
      part(g, new THREE.CylinderGeometry(0.03, 0.028, 0.2, 6), hoof, 0.09 * sx, 0.1, -0.11);
    }
    part(g, new THREE.SphereGeometry(0.05, 8, 6), wool, 0, 0.38, -0.27);
    eyes(0.5, 0.33, 0.055);
  } else if (kind === 8) {
    // a bunny: long ears, a pink nose and a cotton tail
    const fur = mat(0xe9dccb), white = mat(0xffffff), pink = mat(0xffb3c6);
    part(g, new THREE.SphereGeometry(0.17, 10, 8), fur, 0, 0.2, -0.02).scale.set(1, 0.95, 1.2);
    part(g, new THREE.SphereGeometry(0.13, 10, 8), fur, 0, 0.38, 0.16);
    part(g, new THREE.SphereGeometry(0.06, 8, 6), white, 0, 0.34, 0.26).scale.set(1.3, 0.8, 0.8);
    part(g, new THREE.SphereGeometry(0.022, 6, 6), pink, 0, 0.37, 0.29);
    part(g, new THREE.SphereGeometry(0.065, 8, 6), white, 0, 0.24, -0.22);
    for (const sx of [-1, 1]) {
      const ear = part(g, new THREE.CapsuleGeometry(0.04, 0.2, 4, 8), fur, 0.05 * sx, 0.6, 0.11);
      ear.rotation.z = -0.2 * sx; ear.rotation.x = -0.25;
      const inner = part(g, new THREE.CapsuleGeometry(0.022, 0.15, 4, 6), pink, 0.05 * sx, 0.6, 0.135);
      inner.rotation.z = -0.2 * sx; inner.rotation.x = -0.25;
      part(g, new THREE.SphereGeometry(0.06, 8, 6), fur, 0.09 * sx, 0.05, 0.1).scale.set(0.8, 0.6, 1.3);
      part(g, new THREE.SphereGeometry(0.08, 8, 6), fur, 0.12 * sx, 0.1, -0.08).scale.set(0.7, 0.9, 1.3);
    }
    eyes(0.42, 0.25, 0.06);
  } else if (kind === 10) {
    // a white dove that flies along at the kid's shoulder
    const white = mat(0xfafafa), grey = mat(0xdfe3ea), beak = mat(0xf0a868);
    const bird = new THREE.Group();
    g.add(bird);
    part(bird, new THREE.SphereGeometry(0.1, 10, 8), white, 0, 0, 0).scale.set(0.9, 0.85, 1.5);
    part(bird, new THREE.SphereGeometry(0.07, 10, 8), white, 0, 0.06, 0.13);
    part(bird, new THREE.ConeGeometry(0.02, 0.06, 6), beak, 0, 0.05, 0.21).rotation.x = Math.PI / 2;
    const tail = part(bird, new THREE.BoxGeometry(0.12, 0.015, 0.12), grey, 0, 0.01, -0.17);
    tail.rotation.x = 0.25;
    const wings: THREE.Object3D[] = [];
    for (const sx of [-1, 1]) {
      const pivot = new THREE.Group();
      pivot.position.set(0.06 * sx, 0.04, 0.01);
      bird.add(pivot);
      const w = part(pivot, new THREE.BoxGeometry(0.22, 0.012, 0.13), white, 0.11 * sx, 0, 0);
      w.rotation.y = 0.15 * sx;
      part(pivot, new THREE.BoxGeometry(0.1, 0.01, 0.09), grey, 0.2 * sx, 0, -0.02);
      wings.push(pivot);
    }
    for (const sx of [-1, 1]) part(bird, new THREE.SphereGeometry(0.014, 6, 6), dark, 0.04 * sx, 0.09, 0.17);
    g.userData.fly = { bird, wings };
  } else if (kind === 12) {
    // a little turtle: a domed shell, a head that peeks out, four flippers; it waddles, never hops
    const shell = mat(0x4f8a3c), skin = mat(0x9fcf7a), rim = mat(0x3a6b2c);
    part(g, new THREE.SphereGeometry(0.2, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), shell, 0, 0.08, 0).scale.set(1, 0.75, 1.15);
    part(g, new THREE.CylinderGeometry(0.205, 0.2, 0.04, 14), rim, 0, 0.08, 0).scale.set(1, 1, 1.15);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      part(g, new THREE.CylinderGeometry(0.05, 0.05, 0.01, 6), rim, Math.cos(a) * 0.09, 0.22 - 0.02, Math.sin(a) * 0.1).rotation.x = 0.2 * Math.sin(a);
    }
    part(g, new THREE.SphereGeometry(0.075, 10, 8), skin, 0, 0.12, 0.26).scale.set(1, 0.9, 1.15);
    for (const sx of [-1, 1]) {
      part(g, new THREE.SphereGeometry(0.06, 8, 6), skin, 0.17 * sx, 0.05, 0.13).scale.set(1.4, 0.4, 0.9);
      part(g, new THREE.SphereGeometry(0.05, 8, 6), skin, 0.15 * sx, 0.05, -0.15).scale.set(1.3, 0.4, 0.9);
    }
    part(g, new THREE.ConeGeometry(0.03, 0.08, 6), skin, 0, 0.07, -0.25).rotation.x = -Math.PI / 2;
    eyes(0.15, 0.32, 0.04);
    g.userData.waddle = 0.12;
  } else if (kind === 13) {
    // a penguin chick: black and white, orange feet and beak, little flippers; it waddles
    const black = mat(0x2b2d38), white = mat(0xffffff), orange = mat(0xffa23a);
    part(g, new THREE.CapsuleGeometry(0.14, 0.18, 6, 10), black, 0, 0.27, 0);
    part(g, new THREE.SphereGeometry(0.125, 10, 8), white, 0, 0.24, 0.05).scale.set(0.95, 1.35, 0.8);
    part(g, new THREE.SphereGeometry(0.12, 10, 8), black, 0, 0.5, 0.01);
    for (const sx of [-1, 1]) part(g, new THREE.SphereGeometry(0.045, 8, 6), white, 0.05 * sx, 0.52, 0.09);
    part(g, new THREE.ConeGeometry(0.03, 0.08, 6), orange, 0, 0.48, 0.15).rotation.x = Math.PI / 2;
    for (const sx of [-1, 1]) {
      const f = part(g, new THREE.SphereGeometry(0.06, 8, 6), black, 0.15 * sx, 0.3, 0);
      f.scale.set(0.3, 1.2, 0.7);
      f.rotation.z = 0.3 * sx;
      part(g, new THREE.BoxGeometry(0.07, 0.02, 0.1), orange, 0.06 * sx, 0.01, 0.04);
    }
    for (const sx of [-1, 1]) part(g, new THREE.SphereGeometry(0.02, 6, 6), dark, 0.05 * sx, 0.54, 0.115);
    g.userData.waddle = 0.22;
  } else {
    return null;
  }
  return g;
}

/** Tricks a pet can learn. */
export type PetTrick = "spin" | "hop" | "roll" | "beg";
const TRICK_TIME: Record<PetTrick, number> = { spin: 0.9, hop: 1.3, roll: 1.1, beg: 1.6 };
/** How far each neck bone (and the head) bends down for a nap (radians). */
const NAP_BEND = [0.32, 0.28, 0.22];
const NAP_UP = new THREE.Vector3(0, 1, 0), NAP_A = new THREE.Vector3(), NAP_B = new THREE.Vector3(), NAP_F = new THREE.Vector3(), NAP_R = new THREE.Vector3();
const NAP_PQ = new THREE.Quaternion(), NAP_Q = new THREE.Quaternion();

export class Pet {
  private napping = false;
  private napK = 0;
  private napDrop = 0;
  private napBase = new THREE.Vector3(1, 1, 1);
  /** The real model's neck and head bones (found once per model), the body, and how they were before bending. */
  private napFor: AnimalModel | null = null;
  private napBones: THREE.Object3D[] = [];
  private napBody: THREE.Object3D | null = null;
  private napBase0: THREE.Quaternion[] = [];
  private napBent: THREE.Quaternion[] = [];
  private trickKind: PetTrick = "spin";
  private trickSmall = false;
  private trickT = 0;
  /** Places pets keep out of (campfires): x, z, radius. */
  static keepOut: { x: number; z: number; r: number }[] = [];
  readonly group = new THREE.Group();
  private mesh: THREE.Group | null = null;
  private kind = 0;
  private phase = Math.random() * 6;
  private happyT = 0;
  private placed = false;
  /** The real animated pet, once loaded (its meshes are shared, so never disposed here). */
  private real: AnimalModel | null = null;
  private lastX = 0;
  private lastZ = 0;
  private speed = 0;

  /** Change the pet (0 = none). */
  setKind(kind: number): void {
    if (kind === this.kind) return;
    this.kind = kind;
    this.real = null;
    if (this.mesh && this.mesh.userData.shared) {
      this.group.remove(this.mesh);
    } else if (this.mesh) {
      this.mesh.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          (o.material as THREE.Material).dispose();
        }
      });
      this.group.remove(this.mesh);
    }
    this.mesh = makePet(kind);
    if (this.mesh) this.group.add(this.mesh);
    const real = REAL[kind];
    if (real) {
      loadAnimal(real).then((kit) => {
        if (!kit || this.kind !== kind || !this.mesh) return;
        // swap the blocky pet for the real one
        this.mesh.traverse((o) => {
          if (o instanceof THREE.Mesh) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
        });
        this.group.remove(this.mesh);
        const m = makeAnimal(kit, REAL_SCALE[kind] ?? 0.9);
        m.play("Idle", 0);
        m.root.userData.shared = true;
        this.mesh = m.root;
        this.real = m;
        this.group.add(m.root);
      });
    }
  }

  get active(): boolean {
    return this.mesh !== null;
  }

  /** A happy spin with a little jump (dance, heart sticker, new pet). */
  cheer(): void {
    this.happyT = 1.2;
  }

  /** A trick it's learning (`small`: a wobbly try) or knows: a spin, bunny hops, a roll over, or dancing on two legs. */
  trick(kind: PetTrick, small = false): void {
    this.trickKind = kind;
    this.trickSmall = small;
    this.trickT = TRICK_TIME[kind];
    this.happyT = 0;
  }

  /** Lie down for a nap, or wake up. */
  nap(on: boolean): void {
    this.napping = on;
  }

  /** Napping, or lying down for one. */
  get napOn(): boolean {
    return this.napping;
  }

  /** Fast asleep. */
  get asleep(): boolean {
    return this.napping && this.napK >= 1;
  }

  /** Where the pet's head is (the 💤 rises from it). */
  headAt(out: THREE.Vector3): THREE.Vector3 {
    const h = this.real && this.napFor === this.real ? this.napBones[this.napBones.length - 1] : undefined;
    if (h) return h.getWorldPosition(out);
    return out.set(this.group.position.x, this.group.position.y + 0.45, this.group.position.z);
  }

  /**
   * A real pet's head sinks down onto its paws: the neck bones and the head bend nose-down, about the
   * pet's own left-right line (worked out in the world, so it doesn't matter which way each bone points).
   */
  private droopHead(e: number): void {
    const real = this.real!;
    if (this.napFor !== real) {
      this.napFor = real;
      this.napBones = ["Neck1", "Neck2", "Head"].map((n) => real.root.getObjectByName(n)).filter((b): b is THREE.Object3D => !!b);
      this.napBody = real.root.getObjectByName("Body") ?? null;
      this.napBase0 = this.napBones.map((b) => b.quaternion.clone());
      this.napBent = this.napBones.map((b) => b.quaternion.clone());
    }
    const bones = this.napBones, head = bones[bones.length - 1];
    if (!head || !this.napBody) return;
    // (a bone the animation didn't set this frame still has last frame's bend: start again from before it)
    bones.forEach((b, i) => {
      if (b.quaternion.equals(this.napBent[i])) b.quaternion.copy(this.napBase0[i]);
      else this.napBase0[i].copy(b.quaternion);
    });
    head.getWorldPosition(NAP_A);
    this.napBody.getWorldPosition(NAP_B);
    NAP_F.set(NAP_A.x - NAP_B.x, 0, NAP_A.z - NAP_B.z);
    if (NAP_F.lengthSq() > 1e-8 && e > 0) {
      NAP_F.normalize();
      NAP_R.crossVectors(NAP_UP, NAP_F).normalize();
      bones.forEach((b, i) => {
        b.parent!.getWorldQuaternion(NAP_PQ);
        NAP_Q.setFromAxisAngle(NAP_R, (NAP_BEND[i] ?? 0.2) * e);
        b.quaternion.premultiply(NAP_PQ).premultiply(NAP_Q).premultiply(NAP_PQ.invert());
      });
    }
    bones.forEach((b, i) => this.napBent[i].copy(b.quaternion));
  }

  /** The trick being done right now (tests). */
  get trickNow(): PetTrick | null {
    return this.trickT > 0 ? this.trickKind : null;
  }

  /** Jump straight to the kid (new level, respawn). */
  snapTo(x: number, y: number, z: number): void {
    this.group.position.set(x + 0.9, y, z + 0.6);
    this.placed = true;
  }

  /** Trail behind the kid with a springy hop. `groundY` is the kid's feet height. */
  update(dt: number, t: number, kx: number, groundY: number, kz: number, reach = 1.1): void {
    if (!this.mesh) return;
    const p = this.group.position;
    if (!this.placed) this.snapTo(kx, groundY, kz);
    const dx = kx - p.x, dz = kz - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 14) {
      this.snapTo(kx, groundY, kz); // teleports, portals, boat rides
    } else if (dist > reach) {
      const k = Math.min(1, dt * (dist > 4 ? 6 : reach < 1 ? 5 : 3.6));
      p.x += dx * k;
      p.z += dz * k;
      this.group.rotation.y = Math.atan2(dx, dz);
    }
    for (const o of Pet.keepOut) {
      const ox = p.x - o.x, oz = p.z - o.z, od = Math.hypot(ox, oz);
      if (od < o.r) { const k = o.r / (od || 1); p.x = o.x + (od ? ox : 1) * k; p.z = o.z + (od ? oz : 0) * k; }
    }
    p.y += (groundY - p.y) * Math.min(1, dt * 6);
    if (this.real && dt > 0) {
      // steps timed to how fast the pet really moved this frame
      const moved = Math.hypot(p.x - this.lastX, p.z - this.lastZ) / dt;
      this.speed += (Math.min(moved, 12) - this.speed) * Math.min(1, dt * 8);
      this.real.moveAt(this.speed < 0.3 ? 0 : this.speed, 0.2);
      this.real.mixer.update(dt);
    }
    this.lastX = p.x;
    this.lastZ = p.z;
    const going = dist > reach + 0.2;
    const fly = this.mesh.userData.fly as { bird: THREE.Object3D; wings: THREE.Object3D[] } | undefined;
    const waddle = this.mesh.userData.waddle as number | undefined;
    const hop = this.real || fly || waddle ? 0 : going ? Math.abs(Math.sin(t * 8 + this.phase)) * 0.22 : 0;
    this.mesh.position.y = hop;
    if (fly) {
      // the dove flies at shoulder height: quick wingbeats on the move, slow and gliding when the kid stops
      fly.bird.position.y = 1.45 + Math.sin(t * 2.2 + this.phase) * 0.08;
      fly.bird.rotation.x = going ? 0.15 : 0;
      const flap = Math.sin(t * (going ? 18 : 7) + this.phase) * (going ? 0.75 : 0.35);
      fly.wings[0].rotation.z = flap;
      fly.wings[1].rotation.z = -flap;
    } else if (waddle) {
      // a turtle and a penguin rock side to side as they toddle along
      this.mesh.rotation.z = going ? Math.sin(t * 10 + this.phase) * waddle : 0;
    }
    if (this.happyT > 0) {
      this.happyT = Math.max(0, this.happyT - dt);
      this.mesh.rotation.y = this.happyT * 10;
      this.mesh.position.y = Math.abs(Math.sin(this.happyT * 9)) * 0.35;
      if (this.happyT === 0) this.mesh.rotation.y = 0;
    }
    if (this.trickT > 0) this.doTrick(dt, fly?.bird ?? null);
    if (this.napping || this.napK > 0) this.doNap(dt, t, fly);
  }

  /**
   * Lying down for a nap: it sinks a third of its height, so the legs fold away and the tummy is on
   * the ground, and breathes slowly; a dove settles on the ground with its wings folded.
   */
  private doNap(dt: number, t: number, fly?: { bird: THREE.Object3D; wings: THREE.Object3D[] }): void {
    const m = this.mesh!;
    if (this.napping && this.napK === 0) {
      const box = new THREE.Box3().setFromObject(m);
      this.napDrop = Math.max(0, (box.max.y - box.min.y) * 0.3);
      this.napBase.copy(m.scale);
      if (this.real) this.real.mixer.timeScale = 0.35; // (a slow, sleepy breath)
    }
    this.napK = this.napping ? Math.min(1, this.napK + dt / 1.4) : Math.max(0, this.napK - dt / 0.35);
    const e = this.napK * this.napK * (3 - 2 * this.napK);
    if (fly) {
      fly.bird.position.y += (0.14 - fly.bird.position.y) * e;
      for (const w of fly.wings) w.rotation.z *= 1 - e;
    } else {
      m.position.y -= this.napDrop * e;
      const breathe = this.napK >= 1 ? Math.sin(t * 2.2) * 0.03 : 0;
      m.scale.set(this.napBase.x * (1 + breathe * 0.4), this.napBase.y * (1 + breathe), this.napBase.z * (1 + breathe * 0.4));
      if (this.real) this.droopHead(e);
    }
    if (this.napK === 0) {
      m.scale.copy(this.napBase);
      if (this.real) this.real.mixer.timeScale = 1;
    }
  }

  /** Where the trick is up to: `u` runs 0 → 1 over the trick (a wobbly try only goes partway). */
  private doTrick(dt: number, bird: THREE.Object3D | null): void {
    const m = this.mesh!;
    const T = TRICK_TIME[this.trickKind];
    this.trickT = Math.max(0, this.trickT - dt);
    const u = 1 - this.trickT / T, amt = this.trickSmall ? 0.45 : 1;
    const ease = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
    const body = bird ?? m;
    switch (this.trickKind) {
      case "spin":
        body.rotation.y = ease * Math.PI * 2 * amt;
        m.position.y = Math.sin(u * Math.PI) * 0.18 * amt;
        break;
      case "hop":
        m.position.y = Math.abs(Math.sin(u * Math.PI * 3)) * 0.6 * amt;
        break;
      case "roll":
        body.rotation.z = ease * Math.PI * 2 * amt;
        if (!bird) m.position.y = Math.sin(u * Math.PI) * 0.25;
        break;
      case "beg": {
        if (bird) {
          // (the dove loops the loop)
          bird.rotation.x = -ease * Math.PI * 2 * amt;
          break;
        }
        // up on two legs (lifted so the back feet stay on the ground), a little wiggle, and down again
        const tilt = Math.sin(Math.min(1, u * 1.25) * Math.PI) * 0.95 * amt;
        m.rotation.x = -tilt;
        m.rotation.z = Math.sin(u * Math.PI * 8) * 0.18 * amt;
        m.position.y = Math.sin(tilt) * 0.22;
        break;
      }
    }
    if (this.trickT === 0) {
      body.rotation.set(0, 0, 0);
      m.rotation.set(0, 0, 0);
      m.position.y = 0;
    }
  }
}
