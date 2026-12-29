/**
 * helperstar.ts — the Helper Star: player 2 as a little flying star, for a much younger (or a much kinder)
 * brother or sister. It can't fall, get hurt or get lost: it floats beside player 1 and never far away.
 *
 *  - the stick (or the arrow keys) flies it about
 *  - JUMP makes a little cloud where it is: a step up if there is ground there, a bridge if there is not.
 *    Three at a time; each one melts away after a while (never while somebody is standing on it)
 *  - it gathers coins and stars, just by touching them (boot.ts)
 *
 * In the party games player 2 is an ordinary child again: boot.ts puts the star away until they are over.
 */
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import type { Player } from "./player";
import type { Platform, World } from "./world";
import { makeTextSprite, disposeSprite } from "./social";

const SPEED = 8, FAR = 4.6, HOVER = 1.2;
const CLOUDS = 3, LIFE = 8, MELT = 1.4, CLOUD_R = 1.05;
/** A step a child can hop onto. */
const STEP = 0.95;

interface Cloud { plat: Platform; mesh: THREE.Mesh; t: number; size: number }

export class HelperStar {
  readonly pos = new THREE.Vector3();
  private readonly group = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly tag: THREE.Sprite;
  private readonly owned: { dispose(): void }[] = [];
  private readonly cloudGeo: THREE.BufferGeometry;
  private readonly cloudMat: THREE.MeshStandardMaterial;
  private readonly vel = new THREE.Vector2();
  private clouds: Cloud[] = [];
  private t = 0;
  private spin = 0;
  made = 0;

  constructor(private readonly scene: THREE.Scene, private readonly world: World, name: string) {
    const own = <T extends { dispose(): void }>(o: T): T => { this.owned.push(o); return o; };
    // a plump five-pointed star with a friendly face
    const s = new THREE.Shape(), P = 5, R = 0.46, r = 0.27;
    for (let i = 0; i < P * 2; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / P, b = Math.PI / 2 + ((i + 1) * Math.PI) / P, q = i % 2 ? r : R, n = (i + 1) % 2 ? r : R;
      const x = Math.cos(a) * q, y = Math.sin(a) * q, nx = Math.cos(b) * n, ny = Math.sin(b) * n;
      if (!i) s.moveTo((x + nx) / 2, (y + ny) / 2); else s.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2);
    }
    s.quadraticCurveTo(0, R, (Math.cos(Math.PI / 2) * R + Math.cos(Math.PI / 2 + Math.PI / P) * r) / 2, (R + Math.sin(Math.PI / 2 + Math.PI / P) * r) / 2);
    const gold = own(new THREE.MeshStandardMaterial({ color: 0xffc93c, emissive: 0xff9a1f, emissiveIntensity: 0.55, roughness: 0.35 }));
    const star = new THREE.Mesh(own(new THREE.ExtrudeGeometry(s, { depth: 0.14, bevelEnabled: true, bevelSize: 0.09, bevelThickness: 0.1, bevelSegments: 5, curveSegments: 6 }).translate(0, 0, -0.07)), gold);
    star.castShadow = true;
    const ink = own(new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.3 })), cheek = own(new THREE.MeshStandardMaterial({ color: 0xff8a70, roughness: 0.8 }));
    const eye = own(new THREE.SphereGeometry(0.045, 12, 10)), blush = own(new THREE.CircleGeometry(0.045, 14)), smile = own(new THREE.TorusGeometry(0.075, 0.017, 8, 16, Math.PI).rotateZ(Math.PI));
    this.body.add(star);
    for (const side of [0, Math.PI]) {
      // (a face on both sides: the camera is behind it most of the time)
      const f = new THREE.Group();
      f.rotation.y = side;
      for (const sx of [-1, 1]) {
        const e = new THREE.Mesh(eye, ink); e.position.set(sx * 0.11, 0.07, 0.165); e.scale.set(1, 1.35, 0.6);
        const c = new THREE.Mesh(blush, cheek); c.position.set(sx * 0.19, -0.02, 0.172);
        f.add(e, c);
      }
      const m = new THREE.Mesh(smile, ink); m.position.set(0, -0.01, 0.17);
      f.add(m);
      this.body.add(f);
    }
    this.body.scale.setScalar(1.3);
    this.group.add(this.body);
    this.tag = makeTextSprite(name, { bg: "rgba(249,115,22,0.94)", fg: "#ffffff", size: 44, height: 0.34 });
    this.tag.position.y = 1.0;
    this.group.add(this.tag);
    // the clouds it makes: soft, round, flat on top
    const puffs = [[0, 0, 0.62], [0.55, 0.12, 0.46], [-0.52, 0.18, 0.48], [0.18, -0.52, 0.46], [-0.24, 0.55, 0.44], [0.5, -0.42, 0.36], [-0.55, -0.38, 0.38]].map(([x, z, q]) => new THREE.SphereGeometry(q, 14, 10).scale(1, 0.55, 1).translate(x, -0.3, z));
    this.cloudGeo = own(mergeGeometries(puffs)!);
    for (const g of puffs) g.dispose();
    this.cloudMat = own(new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xdfe9f5, emissiveIntensity: 0.35, roughness: 1 }));
    this.group.visible = false; // (until it joins player 1)
    scene.add(this.group);
  }

  get shown(): boolean { return this.group.visible; }
  set shown(on: boolean) { if (this.group.visible === on) return; this.group.visible = on; if (!on) this.clear(); }

  /** Beside player 1, at once (the start of a place, or back from a party game). */
  join(lead: Player): void {
    this.pos.set(lead.pos.x + 1.3, lead.pos.y + HOVER, lead.pos.z + 0.4);
    this.vel.set(0, 0);
  }

  /** `cloud`: JUMP was pressed. Returns what to celebrate: a new cloud, if it made one. */
  update(dt: number, lead: Player, wishX: number, wishZ: number, cloud: boolean): boolean {
    this.t += dt;
    this.vel.x += (wishX * SPEED - this.vel.x) * Math.min(1, dt * 7);
    this.vel.y += (wishZ * SPEED - this.vel.y) * Math.min(1, dt * 7);
    this.pos.x += this.vel.x * dt;
    this.pos.z += this.vel.y * dt;
    // never far from player 1: a soft lead, and straight there if they have been whisked away
    const dx = this.pos.x - lead.pos.x, dz = this.pos.z - lead.pos.z, d = Math.hypot(dx, dz);
    if (d > 22 || Math.abs(this.pos.y - lead.pos.y) > 14) this.join(lead);
    else if (d > FAR) { const k = 1 - (1 - FAR / d) * Math.min(1, dt * 9); this.pos.x = lead.pos.x + dx * k; this.pos.z = lead.pos.z + dz * k; }
    // just over the ground, or level with player 1's head when there is none
    const g = this.world.groundAt(this.pos.x, this.pos.z, lead.pos.y + 1.6)?.y;
    const y = Math.max(lead.pos.y, g !== undefined && g < lead.pos.y + 2 ? g : -1e9) + HOVER + Math.sin(this.t * 2.6) * 0.12;
    this.pos.y += (y - this.pos.y) * Math.min(1, dt * 6);
    const v = Math.hypot(this.vel.x, this.vel.y);
    this.spin += (Math.min(1, v / SPEED) * 0.3 * Math.sign(this.vel.x || 1) - this.spin) * Math.min(1, dt * 6);
    this.group.position.copy(this.pos);
    this.body.rotation.set(0, Math.sin(this.t * 1.3) * 0.35, -this.spin + Math.sin(this.t * 2.1) * 0.06);

    // the clouds: grow, wait, and melt away (but not from under anybody)
    for (const c of this.clouds) {
      c.t += dt;
      if (this.under(c, lead) && c.t > LIFE - MELT) c.t = LIFE - MELT;
      const left = LIFE - c.t;
      c.size += ((left < MELT ? Math.max(0, left / MELT) : 1) - c.size) * Math.min(1, dt * 9);
      c.mesh.scale.setScalar(Math.max(0.01, c.size));
      c.plat.r = left < 0.5 ? 0 : CLOUD_R * Math.min(1, c.size + 0.25);
    }
    for (const c of this.clouds.filter((o) => o.t >= LIFE)) this.drop(c);
    return cloud ? this.make(lead, g) : false;
  }

  /** Is player 1 on this cloud (or just above it, in a hop)? */
  private under(c: Cloud, lead: Player): boolean {
    return Math.hypot(lead.pos.x - c.plat.x, lead.pos.z - c.plat.z) < CLOUD_R + 0.2 && lead.pos.y > c.plat.topY - 0.3 && lead.pos.y < c.plat.topY + 2.2;
  }

  private make(lead: Player, ground: number | undefined): boolean {
    const x = this.pos.x, z = this.pos.z, feet = lead.pos.y;
    // ground here at about player 1's height: a step up from it; nothing here (a gap, the sea): a bridge
    const solid = ground !== undefined && ground > feet - 0.6;
    const topY = solid ? Math.max(ground, feet) + STEP : feet - 0.04;
    // (one too many: the oldest goes, but never the one player 1 is standing on or hopping over)
    while (this.clouds.length >= CLOUDS) this.drop(this.clouds.find((c) => !this.under(c, lead)) ?? this.clouds[0]);
    const mesh = new THREE.Mesh(this.cloudGeo, this.cloudMat);
    mesh.position.set(x, topY, z);
    mesh.scale.setScalar(0.01);
    mesh.castShadow = mesh.receiveShadow = true;
    this.scene.add(mesh);
    const plat: Platform = { kind: "disc", x, z, r: CLOUD_R * 0.5, hw: 0, hd: 0, topY, spring: 0, baseX: x, baseZ: z, dx: 0, dz: 0, mesh, squashT: 0 };
    this.world.platforms.push(plat);
    this.clouds.push({ plat, mesh, t: 0, size: 0 });
    this.made++;
    return true;
  }
  private drop(c: Cloud): void {
    c.mesh.removeFromParent();
    const i = this.world.platforms.indexOf(c.plat);
    if (i >= 0) this.world.platforms.splice(i, 1);
    this.clouds = this.clouds.filter((o) => o !== c);
  }
  clear(): void { while (this.clouds.length) this.drop(this.clouds[0]); }

  debug(): Record<string, unknown> { return { at: this.pos.toArray().map((v) => +v.toFixed(2)), shown: this.shown, made: this.made, clouds: this.clouds.map((c) => ({ x: +c.plat.x.toFixed(2), z: +c.plat.z.toFixed(2), top: +c.plat.topY.toFixed(2), left: +(LIFE - c.t).toFixed(1) })) }; }

  dispose(): void {
    this.clear();
    disposeSprite(this.tag);
    this.group.removeFromParent();
    for (const o of this.owned) o.dispose();
  }
}
