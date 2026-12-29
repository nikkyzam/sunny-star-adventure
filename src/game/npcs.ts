/**
 * npcs.ts — friendly villagers to talk to. Each one is a kid model with their own outfit and a
 * name tag; walk up and press F (or the Talk button) and they say their next line.
 * Lines are fixed, friendly text from the level data — there is no free-text chat anywhere.
 */

import * as THREE from "three";
import { Player } from "./player";
import { lookOf, safeHat, safeLook } from "./profile";
import { makeTextSprite, disposeSprite } from "./social";
import { adultKindFor, peopleReady, robeFor } from "./people";
import type { NpcDef } from "./world";

const TALK_RADIUS = 2.6;

export interface Npc {
  def: NpcDef;
  p: Player;
  tag: THREE.Sprite;
  nextLine: number;
  met: boolean;
  /** Knocked flat on their back (Goliath, once David's stone has flown). */
  fallen?: boolean;
  /** Away from their spot (following the kid, come to help, or walking home): where they are and how fast they're going. */
  away?: { pos: THREE.Vector3; vel: THREE.Vector3; mode?: string };
  /** A way to turn and face (to chat with a neighbour, or wave across the field), when the kid isn't close. */
  turnTo?: number | null;
  /** A happy hop in the air (Copy me!): seconds left of it. */
  hop?: number;
  /** A little glance about (at a neighbour, at something far off, or straight ahead) and until when. */
  glance?: { at: THREE.Vector3 | null; until: number };
  /** Where they're looking (reused each frame). */
  lookV?: THREE.Vector3;
  /** Feeling sad: their head hangs low, looking at the ground, until someone cheers them up. */
  sad?: boolean;
}

/** How long a villager's happy hop lasts (seconds). */
export const HOP_TIME = 0.55;

/** A villager's name tag: job givers wear a briefcase, the kid's friends a heart (on pink), best friends 💖 (on purple). */
function nameTag(def: NpcDef, friend: boolean, best = false, cake = false): THREE.Sprite {
  const text = `${cake ? "🎂 " : ""}${def.job ? "💼 " : ""}${best ? "💖 " : friend ? "❤️ " : ""}${def.name}`;
  const bg = def.job ? "rgba(41,98,255,0.92)" : best ? "rgba(168,85,247,0.92)" : friend ? "rgba(236,72,153,0.92)" : "rgba(255,169,77,0.92)";
  const tag = makeTextSprite(text, { bg, fg: "#ffffff", size: 44, height: 0.4 });
  tag.position.y = cake ? 2.85 : 2.3; // (up above the birthday balloons)
  // hidden behind walls and trees like everything else (not drawn through them)
  (tag.material as THREE.SpriteMaterial).depthTest = true;
  tag.scale.multiplyScalar(0.8);
  tag.userData.text = text;
  return tag;
}

function makeVillager(def: NpcDef, friend = false, best = false): { p: Player; tag: THREE.Sprite } {
  // villagers get a mix of hair, glasses and clothes from their other choices
  const p = new Player({ ...lookOf(safeLook({
    body: (def.outfit + def.skin + def.hat) % 2,
    outfit: def.outfit, skin: def.skin, hair: def.outfit + def.hat, hairColor: def.skin * 2 + def.outfit,
    // (nobody in Bible times wore glasses)
    glasses: (def.outfit + def.skin) % 3 === 0 && !robeFor(def.name) ? 1 : 0, clothes: def.hat + def.skin,
  })), adult: peopleReady() ? adultKindFor(def.name) : null, robe: robeFor(def.name),
    hairPick: [...def.name].reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) >>> 0, 7) % 6, elder: /^(Grandma|Grandpa|Granny|Gran|Old|Noah|Jesse)\b/.test(def.name) });
  // in Bible-times clothes: kings and the Wise Men wear crowns, everyone else their head cloth
  const robe = robeFor(def.name);
  p.setHat(robe && peopleReady() ? (robe.head === "crown" ? 1 : 0) : safeHat(def.hat));
  p.pos.set(def.x, def.y, def.z);
  p.facing = 0;
  if (def.scale) p.group.scale.setScalar(def.scale);
  const tag = nameTag(def, friend, best);
  p.group.add(tag);
  return { p, tag };
}

export class Npcs {
  readonly group = new THREE.Group();
  items: Npc[] = [];
  /** Test hook (robe checks): villagers made to walk or run on the spot, or ride (an animal seats them). */
  readonly posed = new Map<string, { speed: number; ride: boolean }>();

  /** The kid's friends (their name tags wear a heart), and best friends (💖). */
  private friends = new Set<string>();
  private best = new Set<string>();
  /** Whose birthday it is today (their name tag wears a 🎂). */
  private cake: string | null = null;
  /** Seconds since the start (for glances), and how fast the kid is going (a running kid gets watched). */
  private clock = 0;
  private kidSpeed = 0;
  private lastLook = new THREE.Vector3(NaN, 0, 0);

  build(defs: NpcDef[], spawn?: [number, number, number], friends?: Iterable<string>, best?: Iterable<string>): void {
    this.clear();
    this.friends = new Set(friends ?? []);
    this.best = new Set(best ?? []);
    this.cake = null;
    this.items = defs.map((def) => ({ def, ...makeVillager(def, this.friends.has(def.name), this.best.has(def.name)), nextLine: 0, met: false }));
    for (const n of this.items) this.group.add(n.p.group);
    // which way each one faces before anyone comes close: toward a neighbour standing near (as if
    // chatting), or else roughly toward where kids arrive, each a little differently (not a crowd all
    // looking the same way)
    for (const n of this.items) {
      const d = n.def;
      const pal = this.items.filter((o) => o !== n && Math.hypot(o.def.x - d.x, o.def.z - d.z) < 5 && Math.abs(o.def.y - d.y) < 1.2)
        .sort((a, b) => Math.hypot(a.def.x - d.x, a.def.z - d.z) - Math.hypot(b.def.x - d.x, b.def.z - d.z))[0];
      let h = 0;
      for (let i = 0; i < d.name.length; i++) h = (h * 31 + d.name.charCodeAt(i)) % 1000;
      const to = pal ? pal.def : spawn ? { x: spawn[0], z: spawn[2] } : null;
      if (!to || (Math.abs(to.x - d.x) < 0.01 && Math.abs(to.z - d.z) < 0.01)) continue;
      n.p.facing = Math.atan2(to.x - d.x, to.z - d.z) + (pal ? 0 : (h / 1000 - 0.5) * 1.4);
      n.p.group.rotation.y = n.p.facing;
    }
  }

  /** New models for the same villagers (e.g. once the human models have loaded): who has been
   *  met, what they say next and any job pointing at them all stay. */
  refreshLooks(): void {
    const kept = this.items;
    this.clear();
    for (const n of kept) {
      const facing = n.p.facing;
      Object.assign(n, makeVillager(n.def, this.friends.has(n.def.name), this.best.has(n.def.name)));
      n.p.facing = facing;
      this.group.add(n.p.group);
    }
    this.items = kept;
  }

  /**
   * Where a villager looks: a kid close by, in the face; a kid running or riding past (within 15 m),
   * watched as they go by; otherwise now and then a glance about, at a neighbour or at something
   * off in the distance, and back again, the way people do.
   */
  private lookFor(n: Npc, d2: number, kid: THREE.Vector3, walking: boolean): THREE.Vector3 | null {
    if (n.fallen) return null;
    const v = (n.lookV ??= new THREE.Vector3());
    if (n.sad) return v.set(n.p.pos.x + Math.sin(n.p.facing) * 1.1, n.p.pos.y + 0.15, n.p.pos.z + Math.cos(n.p.facing) * 1.1);
    if (d2 < 36) return v.set(kid.x, kid.y + 1.35, kid.z);
    // (not everyone: some are busy with their own thoughts)
    if (d2 < 225 && this.kidSpeed > 2.5 && (n.def.name.length + n.def.name.charCodeAt(0)) % 5 < 3) return v.set(kid.x, kid.y + 1.0, kid.z);
    if (walking || !n.p.near) return null;
    if (!n.glance || this.clock > n.glance.until) n.glance = this.nextGlance(n);
    return n.glance.at ? v.copy(n.glance.at) : null;
  }

  private nextGlance(n: Npc): { at: THREE.Vector3 | null; until: number } {
    const r = Math.random();
    let at: THREE.Vector3 | null = null;
    if (r < 0.3) {
      let best: Npc | null = null, bd = 36;
      for (const o of this.items) {
        if (o === n) continue;
        const d = o.p.pos.distanceToSquared(n.p.pos);
        if (d < bd && Math.abs(o.p.pos.y - n.p.pos.y) < 1.5) { bd = d; best = o; }
      }
      if (best) at = new THREE.Vector3(best.p.pos.x, best.p.pos.y + 1.5 * (best.def.scale ?? 1), best.p.pos.z);
    } else if (r < 0.58) {
      const a = n.p.facing + (Math.random() - 0.5) * 2;
      at = new THREE.Vector3(n.p.pos.x + Math.sin(a) * 9, n.p.pos.y + 1.1 + Math.random() * 3, n.p.pos.z + Math.cos(a) * 9);
    }
    return { at, until: this.clock + (at ? 1.3 + Math.random() * 2.2 : 2 + Math.random() * 4.5) };
  }

  /** A new friend (or best friend): their name tag gets its heart straight away. */
  markFriend(name: string, best = false): void {
    this.friends.add(name);
    if (best) this.best.add(name);
    const n = this.items.find((x) => x.def.name === name);
    if (!n || String(n.tag.userData.text ?? "").includes(best ? "💖" : "❤️")) return;
    this.retag(n);
  }

  /** Today's birthday (a 🎂 on their name tag), or nobody's. */
  markBirthday(name: string | null): void {
    const was = this.cake;
    this.cake = name;
    for (const nm of new Set([was, name])) {
      const n = nm ? this.items.find((x) => x.def.name === nm) : undefined;
      if (n) this.retag(n);
    }
  }

  /** A fresh name tag for someone whose heart or cake changed. */
  private retag(n: Npc): void {
    const t = nameTag(n.def, this.friends.has(n.def.name), this.best.has(n.def.name), this.cake === n.def.name);
    t.visible = n.tag.visible;
    (t.material as THREE.SpriteMaterial).opacity = (n.tag.material as THREE.SpriteMaterial).opacity;
    disposeSprite(n.tag);
    n.p.group.add(t);
    n.tag = t;
  }

  private clear(): void {
    for (const n of this.items) disposeSprite(n.tag);
    // free the cartoon kids' meshes (human models share their geometry, so skip those)
    const free = (o: THREE.Object3D) => {
      if (o.userData.shared) return;
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        (o.material as THREE.Material).dispose();
      }
      for (const c of o.children) free(c);
    };
    free(this.group);
    this.group.clear();
  }

  get metCount(): number {
    return this.items.reduce((n, i) => n + (i.met ? 1 : 0), 0);
  }

  /** The villager within reach of pos, or null. */
  nearest(pos: THREE.Vector3): Npc | null {
    let best: Npc | null = null;
    let bestD = TALK_RADIUS * TALK_RADIUS;
    for (const n of this.items) {
      const d2 = n.p.pos.distanceToSquared(pos);
      if (d2 < bestD) { bestD = d2; best = n; }
    }
    return best;
  }

  /** Lay a villager flat on their back, or stand them up again. */
  setFallen(name: string, fallen: boolean): void {
    const n = this.items.find((i) => i.def.name === name);
    if (n) n.fallen = fallen;
  }

  /** Villagers are solid: nudge a kid who walks into one back out. */
  pushOut(pos: THREE.Vector3): void {
    for (const n of this.items) {
      const dx = pos.x - n.p.pos.x, dz = pos.z - n.p.pos.z;
      const d2 = dx * dx + dz * dz;
      if (d2 >= 0.75 * 0.75 || Math.abs(pos.y - n.p.pos.y) > 1.6) continue;
      const d = Math.sqrt(d2) || 0.001;
      pos.x = n.p.pos.x + (dx / d) * 0.75;
      pos.z = n.p.pos.z + (dz / d) * 0.75;
    }
  }

  /** Say the next line. Returns the line and whether this is the first time they've met. */
  talk(n: Npc): { name: string; text: string; firstTime: boolean } {
    const text = n.def.lines[n.nextLine % n.def.lines.length];
    n.nextLine++;
    const firstTime = !n.met;
    n.met = true;
    n.p.dance();
    return { name: n.def.name, text, firstTime };
  }

  /** Idle animation; villagers turn to face a kid who comes close. */
  update(dt: number, look: THREE.Vector3): void {
    this.clock += dt;
    if (Number.isFinite(this.lastLook.x) && dt > 0) {
      const sp = Math.min(30, Math.hypot(look.x - this.lastLook.x, look.z - this.lastLook.z) / dt);
      this.kidSpeed += (sp - this.kidSpeed) * Math.min(1, dt * 4);
    }
    this.lastLook.copy(look);
    for (const n of this.items) {
      const dx = look.x - n.p.pos.x, dz = look.z - n.p.pos.z;
      const d2 = dx * dx + dz * dz;
      n.p.near = d2 < 45 * 45; // far-away villagers animate less often
      n.p.group.visible = d2 < 70 * 70; // and very far ones (a speck on screen) aren't drawn at all
      if (!n.p.group.visible) continue;
      // the name shows when you're close enough to say hello (fading in from 11 m to 8 m), like a real meeting
      // (not while hiding in hide and seek: it would peek over the wall)
      const show = n.away?.mode === "hide" ? 0 : Math.min(1, Math.max(0, (11 - Math.sqrt(d2)) / 3));
      n.tag.visible = show > 0.02;
      (n.tag.material as THREE.SpriteMaterial).opacity = show;
      // (someone walking somewhere faces the way they're going)
      const walking = !!n.away && Math.hypot(n.away.vel.x, n.away.vel.z) > 0.6;
      if (dx * dx + dz * dz < 64 && !walking) {
        let d = Math.atan2(dx, dz) - n.p.facing;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        n.p.facing += d * Math.min(1, dt * 5);
        n.p.group.rotation.y = n.p.facing;
        n.turnTo = null;
      } else if (n.turnTo != null && !walking) {
        let d = n.turnTo - n.p.facing;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        n.p.facing += d * Math.min(1, dt * 3);
        n.p.group.rotation.y = n.p.facing;
        if (Math.abs(d) < 0.02) n.turnTo = null;
      }
      n.p.lookTarget = this.lookFor(n, d2, look, walking);
      const posed = this.posed.get(n.def.name);
      if (posed?.ride) { n.p.riding = true; n.p.rideTick(dt); continue; }
      const v = posed?.speed ?? 0;
      const a = n.away;
      // (a happy hop: up and down again, feet off the ground)
      let hy = 0, hv = 0;
      if (n.hop && n.hop > 0) {
        n.hop = Math.max(0, n.hop - dt);
        const f = 1 - n.hop / HOP_TIME;
        hy = Math.sin(Math.PI * f) * 0.62;
        hv = f < 0.5 ? 3 : -3;
      }
      const air = hy > 0.02;
      if (a) n.p.applyRemote(dt, a.pos.x, a.pos.y + hy, a.pos.z, a.vel.x, hv, a.vel.z, !air, false, false, n.p.facing, false);
      else n.p.applyRemote(dt, n.def.x, n.def.y + hy, n.def.z, 0, hv, v, !air, false, false, n.p.facing, false);
      if (n.def.scale) n.p.group.scale.setScalar(n.def.scale); // (the kid model resets its own size each frame)
      const lean = n.fallen ? -Math.PI / 2 : 0;
      n.p.group.rotation.x += (lean - n.p.group.rotation.x) * Math.min(1, dt * 4);
    }
  }
}
