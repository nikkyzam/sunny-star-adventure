/**
 * gamepad.ts — game controllers (any the browser knows: one or two of them).
 *
 * In play:   stick or cross = move · bottom button = jump (hold to glide) · left or right button = use
 *            things (E) · top button = talk (F) · right stick = look round · left shoulder = wave ·
 *            right shoulder = dance · start = pause.
 * On cards:  stick or cross moves a bright ring from button to button, the bottom button presses it, the
 *            right button goes back, the right stick scrolls.
 *
 * With two children on one device the second controller is player 2; otherwise every controller is
 * player 1. A controller only presses the keys and buttons a child could press anyway: it can't type,
 * so it can't get past the grown-ups' question (verses can be built from word tiles: versetiles.ts), and it never follows a link out of the game.
 * Buttons are named by where they are ("the bottom button"), because every maker labels them differently.
 */
import type { Input } from "./input";
import { onXbox } from "./tv";

export interface PadsCtx {
  input: Input;
  /** Two children are sharing the device. */
  two: () => boolean;
  /** Walking about (not on a menu); paused. */
  playing: () => boolean;
  paused: () => boolean;
  /** Keys the game uses for player 2's jump and for the dance. */
  jump2: string;
  dance: string;
  /** A controller stopped answering in the middle of a game. */
  lost: () => void;
}

const DEAD = 0.24;
/** The browser's standard layout. */
const B = { down: 0, right: 1, left: 2, up: 3, l1: 4, r1: 5, start: 9, dUp: 12, dDown: 13, dLeft: 14, dRight: 15 };
const FIRST_REPEAT = 0.38, NEXT_REPEAT = 0.15;

/** The controllers plugged in and awake. */
export function livePads(): Gamepad[] {
  try { return [...(navigator.getGamepads?.() ?? [])].filter((p): p is Gamepad => !!p && p.connected); } catch { return []; }
}
/** A stick axis with the wobble in the middle taken out. */
const axis = (v: number | undefined): number => { const a = Math.abs(v ?? 0); return a < DEAD ? 0 : Math.sign(v!) * Math.min(1, (a - DEAD) / (0.95 - DEAD)); };

/** Which buttons went down since last time, for each controller. */
export class PadButtons {
  private was = new Map<number, boolean[]>();
  /** (A controller seen for the first time: the press that woke it doesn't count.) */
  pressed(p: Gamepad): Set<number> {
    const now = p.buttons.map((b) => b.pressed), before = this.was.get(p.index);
    this.was.set(p.index, now);
    return new Set(before ? now.flatMap((on, i) => (on && !before[i] ? [i] : [])) : []);
  }
  forget(index: number): void { this.was.delete(index); }
}

export class Pads {
  private buttons = new PadButtons();
  private seen = new Set<number>();
  private hint: HTMLElement;
  private hintT = 0;
  /** The button on a card that the ring is round. */
  private at: HTMLElement | null = null;
  /** Which way each controller's stick is being held on a card, and until it moves the ring again. */
  private dirs = new Map<number, { d: string; t: number }>();

  constructor(private readonly ctx: PadsCtx) {
    this.hint = document.createElement("div");
    this.hint.className = "pad-hint";
    this.hint.id = "pad-hint";
    (document.getElementById("ui-overlay") ?? document.body).append(this.hint);
  }

  get count(): number { return livePads().length; }

  /** Every step of the game: read the controllers. */
  poll(dt: number): void {
    const pads = livePads();
    // Edge on an Xbox keeps the controller to itself (it moves a pointer, and B leaves the page) until it is told otherwise
    if (onXbox) document.body.classList.toggle("no-pad", !pads.length);
    if (this.hintT > 0 && (this.hintT -= dt) <= 0) this.hint.classList.remove("show");
    // hello, and goodbye
    for (const i of [...this.seen]) if (!pads.some((p) => p.index === i)) {
      this.seen.delete(i);
      this.buttons.forget(i);
      this.dirs.delete(i);
      this.say("🎮 The controller has gone to sleep. Press any button on it to wake it up.");
      if (this.ctx.playing()) this.ctx.lost();
    }
    const { input } = this.ctx;
    if (!pads.length) { if (this.at) this.focus(null); input.setPad(0, 0, 0, false); input.setPad(1, 0, 0, false); return; }
    const root = this.card();
    const move = [[0, 0], [0, 0]], held = [false, false];
    pads.forEach((p, n) => {
      const press = this.buttons.pressed(p);
      if (!this.seen.has(p.index)) {
        this.seen.add(p.index);
        this.say("🎮 Controller ready! The stick moves, the bottom button jumps, the left button uses things and the top button talks.");
      }
      const down = (b: number) => p.buttons[b]?.pressed ?? false;
      let x = axis(p.axes[0]) + (down(B.dRight) ? 1 : 0) - (down(B.dLeft) ? 1 : 0);
      let z = -axis(p.axes[1]) + (down(B.dUp) ? 1 : 0) - (down(B.dDown) ? 1 : 0);
      x = Math.max(-1, Math.min(1, x)); z = Math.max(-1, Math.min(1, z));
      if (root) { this.onCard(root, dt, p.index, [x, z], press, axis(p.axes[3])); return; }
      const who = n > 0 && this.ctx.two() ? 1 : 0;
      if (Math.hypot(x, z) > Math.hypot(move[who][0], move[who][1])) move[who] = [x, z];
      held[who] ||= down(B.down);
      input.yawDelta -= axis(p.axes[2]) * 2.3 * dt;
      input.pitchDelta -= axis(p.axes[3]) * 1.3 * dt;
      if (press.has(B.down)) input.press(who ? this.ctx.jump2 : "Space");
      if (press.has(B.left) || press.has(B.right)) input.press("KeyE");
      if (press.has(B.up)) input.press("KeyF");
      if (press.has(B.l1)) input.press("Digit1");
      if (press.has(B.r1)) input.press(this.ctx.dance);
      if (press.has(B.start)) input.press("Escape");
    });
    if (!root && this.at) this.focus(null);
    for (const k of [0, 1] as const) input.setPad(k, move[k][0], move[k][1], held[k]);
  }

  private say(text: string): void {
    this.hint.textContent = text;
    this.hint.classList.add("show");
    this.hintT = 6;
  }

  // ── cards and menus ──
  /** The card on top of everything just now, if there is one. */
  private card(): HTMLElement | null {
    let top: HTMLElement | null = null, z = -1;
    for (const o of document.querySelectorAll<HTMLElement>("#ui-overlay .overlay, #ui-overlay .sticker-book, .photo-overlay")) {
      if (!o.offsetWidth) continue;
      const zi = Number(getComputedStyle(o).zIndex) || 0;
      if (zi >= z) { top = o; z = zi; }
    }
    return top;
  }

  private choices(root: HTMLElement): HTMLElement[] {
    return [...root.querySelectorAll<HTMLElement>("button, a[href], summary")].filter((e) => e.offsetWidth > 0 && !(e as HTMLButtonElement).disabled && e.getAttribute("target") !== "_blank" && getComputedStyle(e).visibility !== "hidden");
  }

  private focus(e: HTMLElement | null): void {
    this.at?.classList.remove("pad-focus");
    this.at = e;
    e?.classList.add("pad-focus");
    e?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  private onCard(root: HTMLElement, dt: number, who: number, [x, z]: [number, number], press: Set<number>, scroll: number): void {
    const all = this.choices(root);
    if (!all.length) return;
    if (!this.at || !all.includes(this.at)) this.focus(all.find((e) => e.matches(".primary")) ?? all[0]);
    if (scroll) (root.querySelector<HTMLElement>(".panel, .sticker-card") ?? root).scrollTop += scroll * 700 * dt;
    const d = Math.hypot(x, z) < 0.5 ? "" : Math.abs(x) > Math.abs(z) ? (x > 0 ? "right" : "left") : z > 0 ? "up" : "down";
    const held = this.dirs.get(who) ?? { d: "", t: 0 };
    this.dirs.set(who, held);
    if (d !== held.d) { held.d = d; held.t = FIRST_REPEAT; if (d) this.step(all, d); }
    else if (d && (held.t -= dt) <= 0) { held.t = NEXT_REPEAT; this.step(all, d); }
    if (press.has(B.down)) this.at?.click();
    else if (press.has(B.right)) (root.querySelector<HTMLElement>("[data-action=back], [data-action=games-close], [data-action=travel-close], .sticker-close, [data-paint=done]") ?? null)?.click();
    else if (press.has(B.start) && this.ctx.paused()) this.ctx.input.press("Escape");
  }

  /** Move the ring to the nearest button that way. */
  private step(all: HTMLElement[], d: string): void {
    const from = this.at!.getBoundingClientRect();
    const side = d === "left" || d === "right";
    let best: HTMLElement | null = null, bs = Infinity;
    for (const e of all) {
      if (e === this.at) continue;
      const r = e.getBoundingClientRect();
      const along = d === "right" ? r.left - from.right : d === "left" ? from.left - r.right : d === "down" ? r.top - from.bottom : from.top - r.bottom;
      // (it must lie that way: its middle past this one's, and not mostly beside it)
      const past = d === "right" ? r.left + r.right - from.left - from.right : d === "left" ? from.left + from.right - r.left - r.right : d === "down" ? r.top + r.bottom - from.top - from.bottom : from.top + from.bottom - r.top - r.bottom;
      if (past <= 6 || along < -0.45 * Math.min(side ? r.width : r.height, side ? from.width : from.height)) continue;
      // (how far off to the side: nothing if the two overlap that way)
      const off = side ? Math.max(0, r.top - from.bottom, from.top - r.bottom) : Math.max(0, r.left - from.right, from.left - r.right);
      const mid = side ? Math.abs(r.top + r.bottom - from.top - from.bottom) : Math.abs(r.left + r.right - from.left - from.right);
      const s = Math.max(0, along) + off * 3 + mid * 0.1;
      if (s < bs) { bs = s; best = e; }
    }
    if (best) this.focus(best);
  }

  dispose(): void {
    this.focus(null);
    this.hint.remove();
  }
}
