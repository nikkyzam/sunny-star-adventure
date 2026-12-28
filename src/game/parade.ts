/**
 * parade.ts — villagers who come along with the kid. Say "👉 Follow me!" near one and they walk
 * behind the kid (several make a parade); say "🆘 Help!" and someone runs over with a hug.
 *
 * Everyone walks along a path of points half a metre apart. A follower's path is the short straight
 * line from their home to where the kid was, then the kid's own footsteps from there on, so they go
 * round walls and corners the way the kid did, with no path-finding. The kid's steps are only
 * recorded on foot and out of deep water; if the kid jumps far (a ride, a teleport) the followers
 * can't follow, and walk the same path back home, cutting out any loops the kid made. Followers walk
 * two by two, a step to either side of the path, so the middle (where the camera looks along at the
 * kid) stays clear.
 */

import * as THREE from "three";

/** Points on a path are this far apart (metres). */
const STEP = 0.5;
/** How long someone follows before saying goodbye (seconds). */
export const FOLLOW_LEN = 75;
/** The most people following at once. */
export const PARADE_MAX = 5;
/** Running to catch up, running to help, and strolling home (metres a second). */
const RUN = 7.6, HELP_RUN = 5.2, WALK = 2.4;
/** Strolling over to visit a neighbour, and how long they stop to chat. */
const STROLL = 1.5, CHAT_TIME = 6.5;
/** A gap in the kid's steps longer than this means they rode or jumped somewhere: followers turn back. */
const BREAK = 8;
/** Someone walking home for longer than this is simply put back (they're far behind the kid by then). */
const HOME_MAX = 45;
/** Followers walk this far to the side of the kid's path (metres), and pairs this far apart along it. */
const SIDE = 0.95, PAIR_GAP = 1.5, FIRST_GAP = 1.7;

export type WalkMode = "follow" | "help" | "hug" | "home" | "hide" | "flee" | "visit" | "chat";

export interface Walk<K> {
  who: K;
  /** Where they live (the path's first point). */
  home: THREE.Vector3;
  path: THREE.Vector3[];
  /** How far along the path they are (a fractional point index). */
  at: number;
  mode: WalkMode;
  /** Running away (Catch me!): how fast, in metres a second. */
  speed?: number;
  /** Seconds in this mode. */
  t: number;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  /** How far to the side of the path they are just now (eases in and out). */
  side: number;
}

export interface ParadeEvent<K> {
  e: "hug" | "home" | "bye" | "visit";
  who: K;
}

/** Ground height at (x, z), looking down from about y; null where there's none to stand on. */
export type GroundFn = (x: number, z: number, y: number) => number | null;
/** Can someone step from `a` to `b`? (no wall, no cliff, no deep water) */
export type StepOk = (a: THREE.Vector3, b: THREE.Vector3) => boolean;
/** Can someone stand at p, beside the path? (sets p.y to the ground there) */
export type PlaceOk = (p: THREE.Vector3) => boolean;

const TMP = new THREE.Vector3(), SIDE_V = new THREE.Vector3();

/** Half-metre points along the straight line from a to b on the ground, or null if it's blocked. */
export function lineOver(a: THREE.Vector3, b: THREE.Vector3, ground: GroundFn, ok: StepOk): THREE.Vector3[] | null {
  const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / STEP));
  const out = [a.clone()];
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    const x = a.x + (b.x - a.x) * k, z = a.z + (b.z - a.z) * k;
    const y = ground(x, z, a.y + (b.y - a.y) * k + 1.2);
    if (y === null) return null;
    const v = new THREE.Vector3(x, y, z);
    if (!ok(out[out.length - 1], v)) return null;
    out.push(v);
  }
  return out;
}

/** Points every half metre along the straight line from a to b (no checks: a short way, known to be open). */
export function straight(a: THREE.Vector3, b: THREE.Vector3): THREE.Vector3[] {
  const n = Math.max(1, Math.ceil(a.distanceTo(b) / STEP));
  const out: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) out.push(new THREE.Vector3().lerpVectors(a, b, i / n));
  return out;
}

/** The point a fractional way along a path. */
function pointAt(path: THREE.Vector3[], at: number, out: THREE.Vector3): THREE.Vector3 {
  const i = Math.max(0, Math.min(path.length - 1, Math.floor(at)));
  const j = Math.min(path.length - 1, i + 1);
  return out.lerpVectors(path[i], path[j], Math.min(1, Math.max(0, at - i)));
}

/** The way home from point `end`: the same path, but skipping every loop that came back within a metre. */
function shortcut(path: THREE.Vector3[], end: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  let i = 0;
  while (i <= end) {
    out.push(path[i]);
    let j = i + 1;
    for (let k = end; k > i + 2; k--) {
      if (path[k].distanceToSquared(path[i]) < 1) { j = k; break; }
    }
    i = j;
  }
  return out;
}

export class Parade<K> {
  readonly walks: Walk<K>[] = [];
  /** What happened this frame (hugs given, goodbyes, people home). */
  readonly events: ParadeEvent<K>[] = [];
  /** The kid's last recorded step. */
  private last: THREE.Vector3 | null = null;

  get followers(): number {
    return this.walks.reduce((n, w) => n + (w.mode === "follow" ? 1 : 0), 0);
  }

  /** Followers, in the order they came along. */
  get following(): K[] {
    return this.walks.filter((w) => w.mode === "follow").map((w) => w.who);
  }

  isAway(who: K): boolean {
    return this.walks.some((w) => w.who === who);
  }

  walkOf(who: K): Walk<K> | undefined {
    return this.walks.find((w) => w.who === who);
  }

  /** Someone starts following, from home along `line` (home to the kid). */
  follow(who: K, line: THREE.Vector3[]): void {
    this.add(who, line, "follow");
    if (!this.last) this.last = line[line.length - 1].clone();
  }

  /** Someone runs over to help, along `line` (home to beside the kid). */
  help(who: K, line: THREE.Vector3[]): void {
    this.add(who, line, "help");
  }

  /** A villager strolls over to visit a neighbour (along `line`, from home), has a chat, and walks home. */
  visit(who: K, line: THREE.Vector3[]): void {
    this.add(who, line, "visit");
  }

  /** A follower hides at `spot` (put there while the kid's eyes are shut), and stays until found. */
  hide(who: K, spot: THREE.Vector3): void {
    const w = this.walkOf(who);
    if (!w) return;
    w.mode = "hide";
    w.path = [spot.clone()];
    w.at = 0;
    w.t = 0;
    w.side = 0;
    w.pos.copy(spot);
    w.vel.set(0, 0, 0);
  }

  /** Back to following after a game (found hiding, or caught at Catch me!): along this line to the kid. */
  rejoin(who: K, line: THREE.Vector3[]): void {
    const w = this.walkOf(who);
    if (!w || (w.mode !== "hide" && w.mode !== "flee")) return;
    w.mode = "follow";
    w.path = line;
    w.at = 0;
    w.t = 0;
    if (!this.last) this.last = line[line.length - 1].clone();
  }

  /** Catch me!: off they run along this line (and stand at its end until given another). */
  flee(who: K, line: THREE.Vector3[], speed: number): void {
    const w = this.walkOf(who);
    if (!w || (w.mode !== "follow" && w.mode !== "flee") || line.length < 2) return;
    w.mode = "flee";
    w.path = line;
    w.at = 0;
    w.speed = speed;
  }

  /** Never found (the game's over): they head home from their hiding place (put back once out of sight). */
  giveUp(who: K): void {
    const w = this.walkOf(who);
    if (w?.mode === "hide") {
      w.mode = "home";
      w.t = 0;
    }
  }

  private add(who: K, line: THREE.Vector3[], mode: WalkMode): void {
    if (this.isAway(who)) return;
    this.walks.push({ who, home: line[0].clone(), path: line, at: 0, mode, t: 0, pos: line[0].clone(), vel: new THREE.Vector3(), side: 0 });
  }

  /**
   * The kid's footsteps (call each frame they're on foot and out of deep water). A step far from the
   * last (they rode, jumped down a long way or were carried off) sends the followers home.
   */
  step(kid: THREE.Vector3): void {
    if (!this.followers) {
      this.last = null;
      return;
    }
    if (!this.last) {
      this.last = kid.clone();
      return;
    }
    const d = Math.hypot(kid.x - this.last.x, kid.z - this.last.z);
    if (d > BREAK || Math.abs(kid.y - this.last.y) > 3) {
      this.allHome();
      return;
    }
    if (d < STEP) return;
    // (a gap of more than a step, after a jump, is filled in along a straight line)
    const n = Math.ceil(d / STEP);
    for (let i = 1; i <= n; i++) {
      const v = new THREE.Vector3().lerpVectors(this.last, kid, i / n);
      for (const w of this.walks) if (w.mode === "follow") w.path.push(v);
    }
    this.last.copy(kid);
  }

  /** Followers say goodbye and head home. */
  allHome(): void {
    for (const w of this.walks) if (w.mode === "follow") this.goHome(w, true);
    this.last = null;
  }

  private goHome(w: Walk<K>, bye: boolean): void {
    const path = shortcut(w.path, Math.floor(w.at));
    path.push(w.pos.clone());
    w.path = path;
    w.at = path.length - 1;
    w.mode = "home";
    w.t = 0;
    if (bye) this.events.push({ e: "bye", who: w.who });
  }

  /** Someone walking home is simply put back (when nobody can see them, far behind the kid). */
  sendHome(who: K): void {
    const i = this.walks.findIndex((w) => w.who === who);
    if (i < 0) return;
    this.walks.splice(i, 1);
    this.events.push({ e: "home", who });
  }

  /** Everyone straight home (a new world, or a scene that needs them in their places). */
  clear(): void {
    for (const w of this.walks) this.events.push({ e: "home", who: w.who });
    this.walks.length = 0;
    this.last = null;
  }

  update(dt: number, place?: PlaceOk): void {
    let rank = 0;
    for (const w of [...this.walks]) {
      w.t += dt;
      const end = w.path.length - 1;
      let target = w.at, speed = 0, side = 0;
      if (w.mode === "follow") {
        // two by two behind the kid, the first to come along at the front
        target = Math.max(0, end - (FIRST_GAP + Math.floor(rank / 2) * PAIR_GAP) / STEP);
        side = rank % 2 === 0 ? SIDE : -SIDE;
        rank++;
        const behind = (target - w.at) * STEP;
        speed = behind > 0 ? Math.min(RUN, 0.8 + behind * 1.6) : 0;
      } else if (w.mode === "help") {
        target = end;
        speed = HELP_RUN;
      } else if (w.mode === "home") {
        target = 0;
        speed = WALK;
      } else if (w.mode === "flee") {
        target = end;
        speed = w.speed ?? HELP_RUN;
      } else if (w.mode === "visit") {
        target = end;
        speed = STROLL;
      }
      const prev = TMP.copy(w.pos);
      const d = target - w.at;
      w.at += Math.sign(d) * Math.min(Math.abs(d), (speed * dt) / STEP);
      pointAt(w.path, w.at, w.pos);
      // a step to the side of the path (easing over, and only where there's room to stand)
      w.side += (side - w.side) * Math.min(1, dt * 2.5);
      const i = Math.min(Math.floor(w.at), w.path.length - 2);
      if (Math.abs(w.side) > 0.02 && i >= 0) {
        const a = w.path[i], b = w.path[i + 1];
        const fx = b.x - a.x, fz = b.z - a.z, fl = Math.hypot(fx, fz);
        if (fl > 1e-3) {
          // (no room: step in closer to the path, a bit at a time, rather than jumping across)
          let placed = false;
          for (const k of [1, 0.5]) {
            SIDE_V.set(w.pos.x - (fz / fl) * w.side * k, w.pos.y, w.pos.z + (fx / fl) * w.side * k);
            if (!place || place(SIDE_V)) {
              w.pos.copy(SIDE_V);
              placed = true;
              if (k < 1) w.side *= k;
              break;
            }
          }
          if (!placed) w.side *= 0.5;
        }
      }
      w.vel.subVectors(w.pos, prev).divideScalar(Math.max(dt, 1e-4));
      w.vel.y = 0;
      // (a sidestep must not look like a sprint)
      const vl = Math.hypot(w.vel.x, w.vel.z);
      if (vl > RUN * 1.2) w.vel.multiplyScalar((RUN * 1.2) / vl);
      if (w.mode === "follow" && w.t > FOLLOW_LEN) this.goHome(w, true);
      else if (w.mode === "help" && w.at >= end - 1e-3) {
        w.mode = "hug";
        w.t = 0;
        w.vel.set(0, 0, 0);
        this.events.push({ e: "hug", who: w.who });
      } else if (w.mode === "hug" && w.t > 2.6) this.goHome(w, false);
      else if (w.mode === "visit" && w.at >= end - 1e-3) {
        w.mode = "chat";
        w.t = 0;
        w.vel.set(0, 0, 0);
        this.events.push({ e: "visit", who: w.who });
      } else if (w.mode === "chat" && w.t > CHAT_TIME) this.goHome(w, true);
      else if (w.mode === "home" && (w.at <= 1e-3 || w.t > HOME_MAX)) {
        // (a path that began at a hiding place ends there: they wait to be put back, out of sight)
        if (w.t <= HOME_MAX && w.path[0].distanceTo(w.home) > 0.5) continue;
        this.walks.splice(this.walks.indexOf(w), 1);
        this.events.push({ e: "home", who: w.who });
      }
    }
    if (!this.followers) this.last = null;
  }
}
