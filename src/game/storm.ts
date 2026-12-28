/**
 * storm.ts — "The Night of the Big Storm", played the first time a new story begins on Adventure
 * Island, just before its first page. The sky goes dark, rain sweeps past, thunder rumbles far away
 * (gently: no flashes, nothing that strobes), then a great gust tears the nine lamps off the
 * Lighthouse's gallery and whirls them away in every direction over the island and the sea. Then
 * the page opens and the story asks the kid to bring them home. Any key or a tap skips it.
 *
 * This module is the rain and the flying lamps. boot.ts does the sky, the camera and the page.
 */
import * as THREE from "three";
import { glowTexture } from "./lostboat";
import { Rain } from "./weather";

/** How long it lasts (s), and when the gust takes the lamps. */
export const STORM_LEN = 7.5;
export const STORM_GUST = 2.6;

interface FlyingLamp {
  s: THREE.Sprite;
  trail: THREE.Sprite[];
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  delay: number;
  k: number;
}

export class Storm {
  readonly group = new THREE.Group();
  /** Seconds since it began. */
  t = 0;
  /** Where the lamps are, on average (for the camera to follow). */
  readonly centre = new THREE.Vector3();
  private readonly rain = new Rain({ drops: 900, fall: 24, wind: 7, opacity: 0.5, box: [18, 12, 18], streak: 0.035, width: 0.035, color: 0xb8c6dc });
  private readonly lamps: FlyingLamp[] = [];
  private readonly origin = new THREE.Vector3();

  constructor() {
    // rain: short slanting streaks in a box that follows the camera
    this.group.add(this.rain.mesh);
    // the nine lamps, each a warm light with a little trail behind it
    const tex = glowTexture();
    for (let k = 0; k < 9; k++) {
      const mat = () => new THREE.SpriteMaterial({ map: tex, color: 0xffcf5a, transparent: true, depthWrite: false, fog: false });
      const s = new THREE.Sprite(mat());
      s.scale.setScalar(2.4);
      const trail: THREE.Sprite[] = [];
      for (let j = 0; j < 5; j++) {
        const tr = new THREE.Sprite(mat());
        tr.scale.setScalar(2 - j * 0.3);
        (tr.material as THREE.SpriteMaterial).opacity = 0.5 - j * 0.09;
        trail.push(tr);
        this.group.add(tr);
      }
      this.group.add(s);
      this.lamps.push({ s, trail, pos: new THREE.Vector3(), vel: new THREE.Vector3(), delay: 0, k });
    }
    this.group.visible = false;
  }

  get active(): boolean {
    return this.group.visible;
  }

  /** Begin, with the Lighthouse's lantern at `lantern`. */
  start(lantern: THREE.Vector3): void {
    this.origin.copy(lantern);
    this.t = 0;
    this.lamps.forEach((l, k) => {
      // round the gallery, where the story's lamps hang; each blown a different way
      const a = (k / 9) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      l.pos.set(lantern.x + Math.cos(a) * 1.2, lantern.y - 0.6, lantern.z + Math.sin(a) * 1.2);
      const sp = 13 + Math.random() * 8;
      l.vel.set(Math.cos(a) * sp, 7 + Math.random() * 5, Math.sin(a) * sp);
      l.delay = STORM_GUST + k * 0.09 + Math.random() * 0.1;
      l.s.position.copy(l.pos);
      l.s.visible = true;
      (l.s.material as THREE.SpriteMaterial).opacity = 1;
      for (const tr of l.trail) { tr.position.copy(l.pos); tr.visible = false; }
    });
    this.centre.copy(lantern);
    this.group.visible = true;
  }

  stop(): void {
    this.group.visible = false;
  }

  /** `cam`: the camera, so the rain stays round it (`right`: its right, flat, so the rain faces it). */
  update(dt: number, cam: THREE.Vector3, right: THREE.Vector3): void {
    if (!this.active) return;
    this.t += dt;
    this.rain.update(dt, cam, right);
    // the lamps rattle on the gallery, then the gust takes them, whirling up and away
    let n = 0;
    this.centre.set(0, 0, 0);
    for (const l of this.lamps) {
      const m = l.s.material as THREE.SpriteMaterial;
      if (this.t < l.delay) {
        l.s.position.set(l.pos.x + Math.sin(this.t * 31 + l.k) * 0.05, l.pos.y, l.pos.z + Math.cos(this.t * 27 + l.k) * 0.05);
      } else {
        // trail: each piece steps to where the one before it was
        for (let j = l.trail.length - 1; j > 0; j--) l.trail[j].position.copy(l.trail[j - 1].position);
        l.trail[0].position.copy(l.s.position);
        for (const tr of l.trail) tr.visible = true;
        l.vel.y -= 3.2 * dt;
        // swirling in the wind
        const sw = Math.sin((this.t - l.delay) * 5 + l.k) * 4;
        l.s.position.x += (l.vel.x + -l.vel.z * 0.12 * sw / 4) * dt;
        l.s.position.y += l.vel.y * dt;
        l.s.position.z += (l.vel.z + l.vel.x * 0.12 * sw / 4) * dt;
        const age = this.t - l.delay;
        const fade = Math.max(0, 1 - Math.max(0, age - 2.6) / 1.2);
        m.opacity = fade;
        for (let j = 0; j < l.trail.length; j++) (l.trail[j].material as THREE.SpriteMaterial).opacity = (0.5 - j * 0.09) * fade;
      }
      this.centre.add(l.s.position);
      n++;
    }
    if (n) this.centre.multiplyScalar(1 / n);
  }

  /** For tests: how far the lamps have flown from the lantern, on average. */
  spread(): number {
    let d = 0;
    for (const l of this.lamps) d += l.s.position.distanceTo(this.origin);
    return d / this.lamps.length;
  }
}
