/**
 * babyplay.ts — Baby Play: a gentle toy for the littlest ones. Any touch (or any key) anywhere
 * makes something nice happen: there is nothing to get wrong, nothing to read and nothing to win.
 *
 * Five scenes take turns: bubbles to pop, animal friends who peek out of bushes, a rainbow to
 * play like a xylophone, a little sea of fish, and a night sky to fill with stars. Left alone, the
 * scene plays gently by itself. When the grown-up's timer runs out, the sky turns to night, a
 * lullaby plays, and the toy goes quiet.
 *
 * Kind to little eyes and ears: nothing flashes (every glow fades in and out slowly), the notes
 * are all from one soft scale so mashing still sounds sweet, and the volume is low.
 * Nothing is saved, sent or downloaded. Words are said by the device's own voice.
 */
import { livePads, PadButtons } from "../game/gamepad";
import { ANIMALS, drawAnimal, drawFish, starPath, heartPath, FISH_COLOURS } from "./animals";

export interface BabyOptions {
  /** Play time in seconds; 0 = no limit. */
  seconds: number;
  sound: boolean;
  /** The first scene (tests). */
  scene?: number;
}

export interface BabyDebug {
  scene: string; sceneIndex: number; t: number; touches: number; pops: number; stars: number; peeks: number;
  notes: number; flowers: number; fish: number; sleepy: boolean; auto: number; said: string[]; w: number; h: number; audio: string; paused: boolean;
  bushes: { x: number; y: number; r: number }[]; bubbles: { x: number; y: number; r: number }[];
}

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;
const SCALE = [261.63, 293.66, 329.63, 392.0, 440.0, 523.25, 587.33, 659.25, 783.99, 880.0];
const SCENES = ["bubbles", "animals", "rainbow", "sea", "stars"] as const;
const SCENE_SECS = 55;
const RAINBOW = ["#ff8a8a", "#ffb877", "#ffe27a", "#9be38f", "#84d3f5", "#9aa8f7", "#d3a0f2"];
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const ease = (t: number) => t * t * (3 - 2 * t);

// ── sound: soft notes from one scale, a pop, and a lullaby ─────────────
class Sound {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private recent: number[] = [];
  private lastSay = 0;
  said: string[] = [];
  notes = 0;
  constructor(public on: boolean) {}

  start(): void {
    if (!this.on || this.ctx) return;
    try {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AC();
      const comp = this.ctx.createDynamicsCompressor();
      this.out = this.ctx.createGain();
      this.out.gain.value = 0.32;
      this.out.connect(comp).connect(this.ctx.destination);
      void this.ctx.resume();
    } catch { this.ctx = null; }
  }

  /** At most a dozen sounds a second, however many hands are on the screen. */
  private ok(): boolean {
    const now = performance.now();
    this.recent = this.recent.filter((t) => now - t < 1000);
    if (this.recent.length >= 12) return false;
    this.recent.push(now);
    return true;
  }

  tone(freq: number, dur = 0.7, vol = 0.5, type: OscillatorType = "sine", delay = 0, force = false): void {
    this.notes++;
    if (!this.ctx || !this.out || (!force && !this.ok())) return;
    const t = this.ctx.currentTime + delay;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    g.connect(this.out);
    for (const [mul, v] of [[1, 1], [2, 0.25]] as const) {
      const o = this.ctx.createOscillator();
      o.type = type;
      o.frequency.value = freq * mul;
      const og = this.ctx.createGain();
      og.gain.value = v;
      o.connect(og).connect(g);
      o.start(t);
      o.stop(t + dur + 0.05);
    }
  }

  /** A note of the scale (0–9); any other number wraps round. */
  note(i: number, vol = 0.5, delay = 0): void {
    const n = ((Math.round(i) % SCALE.length) + SCALE.length) % SCALE.length;
    this.tone(SCALE[n], 0.9, vol, "triangle", delay);
  }

  pop(size = 0.5): void {
    if (!this.ctx || !this.out || !this.ok()) return;
    const t = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(700 - size * 350, t);
    o.frequency.exponentialRampToValueAtTime(180, t + 0.09);
    g.gain.setValueAtTime(0.5, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
    o.connect(g).connect(this.out);
    o.start(t);
    o.stop(t + 0.15);
  }

  /** "Twinkle, twinkle, little star" (an old French tune, 1761), like a music box. */
  lullaby(): void {
    const C = 261.63, D = 293.66, E = 329.63, F = 349.23, G = 392.0, A = 440.0;
    const tune = [C, C, G, G, A, A, G, 0, F, F, E, E, D, D, C, 0, G, G, F, F, E, E, D, 0, G, G, F, F, E, E, D, 0, C, C, G, G, A, A, G, 0, F, F, E, E, D, D, C];
    tune.forEach((f, i) => { if (f) this.tone(f * 2, 1.3, 0.34, "sine", 0.6 + i * 0.62, true); });
  }

  /** A word or two in the device's own voice (never more than one thing at a time). */
  say(text: string, important = false): void {
    this.said.push(text);
    if (this.said.length > 30) this.said.shift();
    if (!this.on) return;
    const now = performance.now();
    if (!important && now - this.lastSay < 2200) return;
    this.lastSay = now;
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      const voices = synth.getVoices().filter((v) => v.localService && /^en/i.test(v.lang));
      if (!voices.length) return;
      const voice = voices.find((v) => /samantha|karen|moira|tessa|serena|female/i.test(v.name)) ?? voices[0];
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = voice; u.lang = voice.lang; u.rate = 0.82; u.pitch = 1.25; u.volume = 0.9;
      synth.speak(u);
    } catch { /* no voice on this device */ }
  }

  /** Put away (the tab is hidden, the tablet is locked): silence. Back again: carry on. */
  hush(on: boolean): void {
    try { if (on) window.speechSynthesis?.cancel(); } catch { /* none */ }
    try { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); } catch { /* closed */ }
  }
  get state(): string { return this.ctx?.state ?? "none"; }

  stop(): void {
    try { window.speechSynthesis?.cancel(); } catch { /* none */ }
    try { void this.ctx?.close(); } catch { /* closed */ }
    this.ctx = null;
  }
}

// ── little things that float about ─────────────────────────────────────
interface Bit { x: number; y: number; vx: number; vy: number; life: number; max: number; r: number; col: string; kind: "dot" | "star" | "heart" | "ring"; rot: number; g: number }
interface Bubble { x: number; y: number; r: number; vy: number; ph: number; hue: number; born: number }
interface Bush { x: number; y: number; r: number; animal: number; out: number; want: number; hold: number; talk: number; blink: number; hop: number; swap: boolean }
interface Flower { x: number; y: number; r: number; col: string; t: number }
interface Star { x: number; y: number; r: number; rot: number; t: number; life: number; col: string }
interface Fish { x: number; y: number; r: number; col: number; dir: number; vx: number; vy: number; tx: number; ty: number; follow: number; spin: number; ph: number; blink: number }
interface Cloud { x: number; y: number; s: number; v: number }

export function startBaby(canvas: HTMLCanvasElement, opts: BabyOptions): { stop: () => void; debug: () => BabyDebug; next: () => void; pause: (on: boolean) => void } {
  const c = canvas.getContext("2d") as Ctx;
  const sound = new Sound(opts.sound);
  sound.start();
  let W = 1, H = 1, dpr = 1;
  let running = true, raf = 0, last = performance.now();
  let t = 0, sceneT = 0, sceneI = (opts.scene ?? 0) % SCENES.length, fade = 0, nextScene = -1;
  let idle = 0, autoT = 0, autoCount = 0, touches = 0, pops = 0, peeks = 0, starCount = 0;
  let sleepy = false, sleepT = 0;
  /** A grown-up's question is up: the toy takes no touches or keys. */
  let paused = false;
  const bits: Bit[] = [];
  const bubbles: Bubble[] = [];
  const bushes: Bush[] = [];
  const flowers: Flower[] = [];
  const stars: Star[] = [];
  const fish: Fish[] = [];
  const clouds: Cloud[] = [];
  const glow = RAINBOW.map(() => 0);
  const trail = new Map<number, { x: number; y: number }>();
  const padButtons = new PadButtons();
  const sky: { x: number; y: number; r: number; ph: number }[] = [];
  let moonWob = 0, sunWob = 0, tune = 0;

  function resize(): void {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const oldW = W, oldH = H;
    W = Math.max(1, canvas.clientWidth);
    H = Math.max(1, canvas.clientHeight);
    // the device was turned: everything on screen moves to its place in the new shape
    if (oldW > 1 && oldH > 1 && (oldW !== W || oldH !== H)) {
      const kx = W / oldW, ky = H / oldH;
      for (const list of [bubbles, flowers, stars, fish, bits] as { x: number; y: number }[][]) for (const o of list) { o.x *= kx; o.y *= ky; }
      for (const f of fish) { f.tx *= kx; f.ty *= ky; }
      trail.clear();
    }
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    layout();
  }

  /** Put each scene's things where they fit this screen. */
  function layout(): void {
    const u = Math.min(W, H);
    bushes.length = 0;
    const n = W > H * 1.15 ? 4 : 3;
    for (let i = 0; i < n; i++) {
      bushes.push({ x: W * ((i + 0.5) / n), y: H * (0.74 + (i % 2) * 0.06), r: clamp(u * 0.15, 44, 120), animal: i % ANIMALS.length, out: 0, want: 0, hold: 0, talk: 0, blink: 0, hop: 0, swap: false });
    }
    if (!clouds.length) for (let i = 0; i < 4; i++) clouds.push({ x: rand(0, 1), y: rand(0.06, 0.3), s: rand(0.7, 1.2), v: rand(0.004, 0.01) });
    if (!sky.length) for (let i = 0; i < 46; i++) sky.push({ x: Math.random(), y: Math.random() * 0.8, r: rand(0.8, 2.2), ph: rand(0, TAU) });
    if (!fish.length) {
      for (let i = 0; i < 6; i++) fish.push({ x: rand(0.1, 0.9) * W, y: rand(0.2, 0.75) * H, r: 1, col: i, dir: Math.random() < 0.5 ? -1 : 1, vx: 0, vy: 0, tx: rand(0.1, 0.9) * W, ty: rand(0.2, 0.75) * H, follow: 0, spin: 0, ph: rand(0, TAU), blink: 0 });
    }
    fish.forEach((f, i) => { f.r = clamp(u * (0.055 + (i % 3) * 0.012), 22, 64); });
  }

  function puff(x: number, y: number, n: number, col: string | string[], kind: Bit["kind"] = "dot", speed = 120, r = 6): void {
    for (let i = 0; i < n && bits.length < 220; i++) {
      const a = rand(0, TAU), s = rand(0.4, 1) * speed;
      bits.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.3, life: 0, max: rand(0.7, 1.3), r: rand(0.6, 1.2) * r, col: Array.isArray(col) ? col[i % col.length] : col, kind, rot: rand(0, TAU), g: 90 });
    }
  }

  const noteAt = (y: number) => Math.round(clamp(1 - y / H, 0, 0.999) * (SCALE.length - 1));
  const scene = () => SCENES[sceneI];

  function enter(i: number): void {
    sceneI = i;
    sceneT = 0;
    autoT = 1.5;
    trail.clear();
    const s = scene();
    if (s === "bubbles") { bubbles.length = 0; for (let k = 0; k < 9; k++) addBubble(true); sound.say("Bubbles! Pop, pop, pop!", true); }
    if (s === "animals") { flowers.length = 0; bushes.forEach((b, k) => { b.out = 0; b.want = 0; b.swap = false; b.animal = (k + Math.floor(rand(0, ANIMALS.length))) % ANIMALS.length; }); spread(); sound.say("God made the animals. Who is hiding?", true); }
    if (s === "rainbow") { glow.fill(0); tune = 0; sound.say("God made the rainbow. Let's play!", true); }
    if (s === "sea") sound.say("God made the fish. Splash!", true);
    if (s === "stars") { stars.length = 0; sound.say(sleepy ? "Night night. Time to rest." : "God made the stars. Twinkle, twinkle!", true); }
  }
  /** No two bushes hide the same friend. */
  function spread(): void {
    const used = new Set<number>();
    for (const b of bushes) { while (used.has(b.animal)) b.animal = (b.animal + 1) % ANIMALS.length; used.add(b.animal); }
  }

  function addBubble(anywhere = false): void {
    const u = Math.min(W, H);
    const r = rand(0.06, 0.12) * u;
    bubbles.push({ x: rand(r, W - r), y: anywhere ? rand(H * 0.2, H) : H + r, r, vy: rand(18, 42), ph: rand(0, TAU), hue: rand(0, 360), born: t });
  }

  // ── a touch (or a key, or the scene playing by itself) ────────────────
  function touch(x: number, y: number, id: number, soft = false): void {
    const vol = soft ? 0.22 : 0.5;
    const s = scene();
    if (sleepy) {
      // quiet time: a tiny silent star, and that is all
      if (stars.length < 30) stars.push({ x, y, r: rand(8, 14), rot: rand(-0.3, 0.3), t: 0, life: 6, col: "#fff3b0" });
      return;
    }
    if (s === "bubbles") {
      let hit = -1, best = 1e9;
      bubbles.forEach((b, i) => { const d = Math.hypot(b.x - x, b.y - y) - b.r; if (d < 18 && d < best) { best = d; hit = i; } });
      if (hit >= 0) {
        const b = bubbles.splice(hit, 1)[0];
        pops++;
        sound.pop(b.r / (Math.min(W, H) * 0.12));
        sound.note(noteAt(b.y), vol * 0.8, 0.03);
        puff(b.x, b.y, 10, [`hsl(${b.hue},90%,80%)`, "#ffffff", "#fff3b0"], "dot", 150, b.r * 0.12);
        bits.push({ x: b.x, y: b.y, vx: 0, vy: 0, life: 0, max: 0.5, r: b.r, col: "rgba(255,255,255,0.8)", kind: "ring", rot: 0, g: 0 });
        if (hit % 3 === 0) puff(b.x, b.y, 3, ["#ff9ecf", "#ffd93d"], "heart", 90, 9);
      } else {
        sound.note(noteAt(y), vol * 0.7);
        const u = Math.min(W, H);
        for (let k = 0; k < 3 && bubbles.length < 22; k++) bubbles.push({ x: x + rand(-30, 30), y: y + rand(-20, 20), r: rand(0.03, 0.055) * u, vy: rand(30, 60), ph: rand(0, TAU), hue: rand(0, 360), born: t });
      }
    } else if (s === "animals") {
      const b = bushes.find((q) => Math.hypot(q.x - x, q.y - q.r * 0.5 - y) < q.r * 1.35);
      if (b) {
        const a = ANIMALS[b.animal];
        if (b.want < 1) peeks++;
        b.want = 1; b.hold = 3.2; b.talk = 1.2; b.hop = 1;
        sound.note(a.notes[0], vol);
        sound.note(a.notes[1], vol, 0.22);
        sound.say(`${a.name}! ${a.says}`);
        puff(b.x, b.y - b.r * 1.4, 6, ["#fff3b0", "#ff9ecf", "#9be38f"], "star", 110, 8);
      } else if (y < H * 0.3 && Math.hypot(x - W * 0.84, y - H * 0.16) < Math.min(W, H) * 0.16) {
        sunWob = 1; sound.note(7, vol); sound.note(9, vol, 0.15); sound.say("Sun!");
      } else {
        sound.note(noteAt(y), vol * 0.8);
        flowers.push({ x, y: Math.max(y, H * 0.52), r: rand(14, 24), col: RAINBOW[Math.floor(rand(0, RAINBOW.length))], t: 0 });
        if (flowers.length > 40) flowers.shift();
      }
    } else if (s === "rainbow") {
      const wide = W >= H;
      const i = clamp(Math.floor(((wide ? x / W : y / H)) * RAINBOW.length), 0, RAINBOW.length - 1);
      glow[i] = 1;
      sound.note(wide ? i : RAINBOW.length - 1 - i, vol);
      const kind: Bit["kind"] = (["star", "heart", "dot"] as const)[(touches + i) % 3];
      bits.push({ x, y, vx: rand(-30, 30), vy: -rand(120, 200), life: 0, max: 1.8, r: rand(14, 24), col: "#ffffff", kind, rot: rand(-0.4, 0.4), g: -20 });
    } else if (s === "sea") {
      const f = fish.find((q) => Math.hypot(q.x - x, q.y - y) < q.r * 1.5);
      if (f) {
        f.spin = TAU;
        sound.note(5 + (f.col % 4), vol); sound.note(8, vol * 0.7, 0.14);
        sound.say("Fish! Blub blub!");
        puff(f.x, f.y, 6, ["#ffffff", "#d6f6ff"], "ring", 70, 7);
      } else sound.note(noteAt(y), vol * 0.7);
      for (const q of fish) { q.tx = x + rand(-60, 60); q.ty = y + rand(-50, 50); q.follow = 3.5; }
      for (let k = 0; k < 5; k++) bits.push({ x: x + rand(-14, 14), y: y + rand(-8, 8), vx: rand(-12, 12), vy: -rand(50, 110), life: 0, max: rand(1.4, 2.4), r: rand(4, 10), col: "rgba(255,255,255,0.75)", kind: "ring", rot: 0, g: -30 });
    } else {
      if (Math.hypot(x - W * 0.8, y - H * 0.2) < Math.min(W, H) * 0.15) {
        moonWob = 1; sound.note(2, vol); sound.note(5, vol, 0.18); sound.note(7, vol, 0.36); sound.say("Moon!");
      } else {
        sound.note(noteAt(y), vol);
        addStar(x, y, rand(20, 34));
      }
    }
    void id;
  }

  function addStar(x: number, y: number, r: number): void {
    stars.push({ x, y, r, rot: rand(-0.4, 0.4), t: 0, life: rand(14, 20), col: ["#fff3b0", "#ffe066", "#ffd6f0", "#d6f0ff"][Math.floor(rand(0, 4))] });
    starCount++;
    if (stars.length > 70) stars.shift();
  }

  /** Dragging a finger: bubbles pop, stars follow, the rainbow plays. */
  function drag(x: number, y: number, id: number): void {
    const p = trail.get(id);
    if (!p) { trail.set(id, { x, y }); return; }
    const d = Math.hypot(x - p.x, y - p.y);
    const s = scene();
    if (sleepy) return;
    if (s === "stars" && d > 34) { p.x = x; p.y = y; addStar(x, y, rand(9, 15)); if (starCount % 3 === 0) sound.note(noteAt(y), 0.25); }
    else if (s === "rainbow" && d > 12) {
      const wide = W >= H;
      const a = Math.floor((wide ? p.x / W : p.y / H) * RAINBOW.length), b = Math.floor((wide ? x / W : y / H) * RAINBOW.length);
      p.x = x; p.y = y;
      if (a !== b) touch(x, y, id);
    } else if (s === "bubbles" && d > 26) {
      p.x = x; p.y = y;
      if (bubbles.some((b) => Math.hypot(b.x - x, b.y - y) < b.r)) touch(x, y, id);
    } else if (s === "sea" && d > 40) {
      p.x = x; p.y = y;
      for (const q of fish) { q.tx = x + rand(-60, 60); q.ty = y + rand(-50, 50); q.follow = 3.5; }
    } else if (s === "animals" && d > 46) {
      p.x = x; p.y = y;
      if (y > H * 0.52 && !bushes.some((q) => Math.hypot(q.x - x, q.y - q.r * 0.5 - y) < q.r * 1.35)) touch(x, y, id);
    }
  }

  /** Nobody is touching: the scene plays softly by itself. */
  function auto(): void {
    autoCount++;
    const s = scene();
    if (sleepy) return;
    if (s === "bubbles") { const b = bubbles[Math.floor(rand(0, bubbles.length))]; if (b && b.y < H * 0.85) touch(b.x, b.y, -1, true); }
    else if (s === "animals") {
      const hidden = bushes.filter((b) => b.want < 0.5);
      const b = hidden[Math.floor(rand(0, hidden.length))];
      // peekaboo: half out, then back
      if (b) { b.want = 0.55; b.hold = 1.6; sound.note(ANIMALS[b.animal].notes[0], 0.18); }
    } else if (s === "rainbow") {
      const twinkle = [0, 0, 4, 4, 5, 5, 4, -1, 3, 3, 2, 2, 1, 1, 0, -1];
      const n = twinkle[tune++ % twinkle.length];
      if (n >= 0) { const wide = W >= H; const f = (n + 0.5) / RAINBOW.length; touch(wide ? f * W : rand(0.3, 0.7) * W, wide ? rand(0.3, 0.7) * H : (1 - f) * H, -1, true); }
    } else if (s === "sea") {
      const x = rand(0.15, 0.85) * W;
      for (let k = 0; k < 4; k++) bits.push({ x: x + rand(-8, 8), y: H * 0.9, vx: rand(-8, 8), vy: -rand(50, 90), life: k * -0.2, max: rand(2.2, 3.2), r: rand(4, 9), col: "rgba(255,255,255,0.7)", kind: "ring", rot: 0, g: -30 });
      const f = fish[Math.floor(rand(0, fish.length))];
      if (f) { f.tx = rand(0.1, 0.9) * W; f.ty = rand(0.2, 0.75) * H; }
      sound.note(Math.floor(rand(3, 8)), 0.14);
    } else touch(rand(0.1, 0.7) * W, rand(0.12, 0.6) * H, -1, true);
  }

  // ── every frame ───────────────────────────────────────────────────────
  function update(dt: number): void {
    t += dt; sceneT += dt; idle += dt;
    if (opts.seconds > 0 && !sleepy && t >= opts.seconds) {
      sleepy = true; sleepT = 0;
      if (scene() !== "stars") nextScene = SCENES.indexOf("stars"); else sound.say("Night night. Time to rest.", true);
      sound.lullaby();
    }
    if (sleepy) sleepT += dt;
    if (!sleepy && nextScene < 0 && sceneT > SCENE_SECS) nextScene = (sceneI + 1) % SCENES.length;
    // a slow fade between scenes (never a flash)
    if (nextScene >= 0) { fade = Math.min(1, fade + dt / 1.2); if (fade >= 1) { enter(nextScene); nextScene = -1; } }
    else fade = Math.max(0, fade - dt / 1.2);
    if (idle > 4.5 && nextScene < 0) { autoT -= dt; if (autoT <= 0) { autoT = scene() === "rainbow" ? 0.75 : rand(1.8, 2.8); auto(); } }

    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.life += dt;
      if (b.life < 0) continue;
      b.x += b.vx * dt; b.y += b.vy * dt; b.vy += b.g * dt; b.rot += dt * 1.5;
      if (b.life > b.max) bits.splice(i, 1);
    }
    const s = scene();
    if (s === "bubbles") {
      for (let i = bubbles.length - 1; i >= 0; i--) { const b = bubbles[i]; b.y -= b.vy * dt; b.x += Math.sin(t * 0.9 + b.ph) * 14 * dt; if (b.y < -b.r * 1.2) bubbles.splice(i, 1); }
      if (bubbles.length < 12 && Math.random() < dt * 1.6) addBubble();
    }
    if (s === "animals") {
      for (const b of bushes) {
        if (b.hold > 0) { b.hold -= dt; if (b.hold <= 0) { if (b.want >= 1) b.swap = true; b.want = 0; } }
        b.out += clamp(b.want - b.out, -dt * 2.2, dt * 3.5);
        // back behind the bush after a real visit: someone new hides there
        if (b.swap && b.want === 0 && b.out < 0.03) { b.swap = false; b.animal = (b.animal + 1 + Math.floor(rand(0, 3))) % ANIMALS.length; const others = bushes.filter((q) => q !== b).map((q) => q.animal); while (others.includes(b.animal)) b.animal = (b.animal + 1) % ANIMALS.length; }
        b.talk = Math.max(0, b.talk - dt); b.hop = Math.max(0, b.hop - dt * 1.6);
        b.blink -= dt; if (b.blink < -0.14) b.blink = rand(2, 5);
      }
      for (const f of flowers) f.t += dt;
    }
    for (let i = 0; i < glow.length; i++) glow[i] = Math.max(0, glow[i] - dt * 1.1);
    if (s === "sea") {
      for (const f of fish) {
        f.follow -= dt;
        if (Math.hypot(f.tx - f.x, f.ty - f.y) < 30 && f.follow <= 0) { f.tx = rand(0.08, 0.92) * W; f.ty = rand(0.18, 0.78) * H; }
        const sp = f.follow > 0 ? 150 : 46;
        const dx = f.tx - f.x, dy = f.ty - f.y, d = Math.hypot(dx, dy) || 1;
        f.vx += ((dx / d) * sp - f.vx) * Math.min(1, dt * 2); f.vy += ((dy / d) * sp - f.vy) * Math.min(1, dt * 2);
        if (d > 12) { f.x += f.vx * dt; f.y += f.vy * dt; }
        if (Math.abs(f.vx) > 8) f.dir = f.vx > 0 ? 1 : -1;
        f.spin = Math.max(0, f.spin - dt * 7);
        f.blink -= dt; if (f.blink < -0.14) f.blink = rand(2, 6);
      }
    }
    for (let i = stars.length - 1; i >= 0; i--) { stars[i].t += dt; if (stars[i].t > stars[i].life) stars.splice(i, 1); }
    for (const cl of clouds) { cl.x += cl.v * dt; if (cl.x > 1.25) cl.x = -0.25; }
    moonWob = Math.max(0, moonWob - dt * 1.2); sunWob = Math.max(0, sunWob - dt * 1.2);
  }

  // ── drawing ───────────────────────────────────────────────────────────
  function grad(stops: [number, string][]): void {
    const g = c.createLinearGradient(0, 0, 0, H);
    for (const [p, col] of stops) g.addColorStop(p, col);
    c.fillStyle = g;
    c.fillRect(0, 0, W, H);
  }
  function cloud(x: number, y: number, s: number, a = 0.9): void {
    c.fillStyle = `rgba(255,255,255,${a})`;
    for (const [dx, dy, r] of [[-0.6, 0.1, 0.42], [0, -0.12, 0.6], [0.62, 0.1, 0.45], [0.05, 0.22, 0.52]]) { c.beginPath(); c.arc(x + dx * s, y + dy * s, r * s, 0, TAU); c.fill(); }
  }
  function sun(x: number, y: number, r: number): void {
    const g = c.createRadialGradient(x, y, r * 0.3, x, y, r * 2.4);
    g.addColorStop(0, "rgba(255,240,170,0.55)"); g.addColorStop(1, "rgba(255,240,170,0)");
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r * 2.4, 0, TAU); c.fill();
    c.save(); c.translate(x, y); c.rotate(Math.sin(t * 0.6) * 0.06 + Math.sin(sunWob * 9) * 0.2 * sunWob);
    c.fillStyle = "#ffd84d"; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fill();
    // a sleepy happy face
    c.strokeStyle = "#b9791a"; c.lineWidth = Math.max(2, r * 0.07); c.lineCap = "round";
    for (const s of [-1, 1]) { c.beginPath(); c.arc(s * r * 0.35, -r * 0.08, r * 0.14, 1.1 * Math.PI, 1.9 * Math.PI); c.stroke(); }
    c.beginPath(); c.arc(0, r * 0.12, r * 0.34, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    c.fillStyle = "rgba(255,130,110,0.4)"; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * r * 0.58, r * 0.2, r * 0.15, r * 0.1, 0, 0, TAU); c.fill(); }
    c.restore();
  }
  function hill(y: number, amp: number, col: string, ph: number): void {
    c.fillStyle = col; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W + 20; x += 20) c.lineTo(x, y + Math.sin(x / W * Math.PI * 2 + ph) * amp);
    c.lineTo(W, H); c.closePath(); c.fill();
  }
  function drawBits(): void {
    for (const b of bits) {
      if (b.life < 0) continue;
      const k = b.life / b.max;
      c.globalAlpha = k < 0.15 ? k / 0.15 : 1 - ease(clamp((k - 0.5) / 0.5, 0, 1));
      c.fillStyle = b.col;
      if (b.kind === "dot") { c.beginPath(); c.arc(b.x, b.y, b.r, 0, TAU); c.fill(); }
      else if (b.kind === "star") { starPath(c, b.x, b.y, b.r, b.rot); c.fill(); }
      else if (b.kind === "heart") { heartPath(c, b.x, b.y, b.r); c.fill(); }
      else { c.strokeStyle = b.col; c.lineWidth = 2.5; c.beginPath(); c.arc(b.x, b.y, b.r * (b.g === 0 ? 1 + k * 0.6 : 1), 0, TAU); c.stroke(); }
    }
    c.globalAlpha = 1;
  }

  function drawBubbles(): void {
    grad([[0, "#8fd6ff"], [0.7, "#c9efff"], [1, "#e9fbff"]]);
    sun(W * 0.84, H * 0.16, Math.min(W, H) * 0.09);
    for (const cl of clouds) cloud(cl.x * W, cl.y * H, cl.s * Math.min(W, H) * 0.12);
    hill(H * 0.9, H * 0.025, "#a6e58a", 0.5);
    hill(H * 0.94, H * 0.02, "#86d46c", 2.2);
    for (const b of bubbles) {
      const grow = ease(clamp((t - b.born) / 0.4, 0, 1));
      const r = b.r * grow * (1 + Math.sin(t * 2 + b.ph) * 0.03);
      const g = c.createRadialGradient(b.x - r * 0.3, b.y - r * 0.3, r * 0.1, b.x, b.y, r);
      g.addColorStop(0, `hsla(${b.hue},95%,92%,0.5)`); g.addColorStop(0.75, `hsla(${b.hue + 40},90%,78%,0.34)`); g.addColorStop(1, `hsla(${b.hue + 80},90%,70%,0.62)`);
      c.fillStyle = g; c.beginPath(); c.arc(b.x, b.y, r, 0, TAU); c.fill();
      c.strokeStyle = "rgba(255,255,255,0.75)"; c.lineWidth = 2; c.stroke();
      c.strokeStyle = "rgba(255,255,255,0.9)"; c.lineWidth = Math.max(2, r * 0.09); c.lineCap = "round";
      c.beginPath(); c.arc(b.x, b.y, r * 0.7, 1.12 * Math.PI, 1.42 * Math.PI); c.stroke();
    }
  }

  function flower(f: Flower): void {
    const k = ease(clamp(f.t / 0.5, 0, 1));
    const sway = Math.sin(t * 1.4 + f.x * 0.01) * 0.08;
    c.save(); c.translate(f.x, f.y + f.r * 1.6); c.rotate(sway);
    c.strokeStyle = "#4fae4a"; c.lineWidth = Math.max(3, f.r * 0.16); c.lineCap = "round";
    c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -f.r * 1.6 * k); c.stroke();
    c.translate(0, -f.r * 1.6 * k);
    c.fillStyle = f.col;
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; c.beginPath(); c.arc(Math.cos(a) * f.r * 0.55 * k, Math.sin(a) * f.r * 0.55 * k, f.r * 0.42 * k, 0, TAU); c.fill(); }
    c.fillStyle = "#fff3b0"; c.beginPath(); c.arc(0, 0, f.r * 0.36 * k, 0, TAU); c.fill();
    c.restore();
  }

  function drawAnimals(): void {
    grad([[0, "#9adcff"], [0.55, "#d8f4ff"], [1, "#eafcff"]]);
    sun(W * 0.84, H * 0.16, Math.min(W, H) * 0.09);
    for (const cl of clouds) cloud(cl.x * W, cl.y * H * 0.9, cl.s * Math.min(W, H) * 0.11);
    hill(H * 0.52, H * 0.03, "#b5ea96", 0.3);
    hill(H * 0.6, H * 0.025, "#9be07a", 2.6);
    c.fillStyle = "#86d46c"; c.fillRect(0, H * 0.66, W, H);
    hill(H * 0.66, H * 0.012, "#86d46c", 4.4);
    for (const f of flowers) if (f.y + f.r * 1.6 < H * 0.7) flower(f);
    for (const b of bushes) {
      const who = ANIMALS[b.animal];
      const out = ease(clamp(b.out, 0, 1));
      const hop = Math.sin((1 - b.hop) * Math.PI) * (b.hop > 0 ? b.r * 0.22 : 0);
      const ar = b.r * 0.62;
      const ay = b.y - b.r * 0.35 - out * b.r * 1.15 - hop;
      if (out > 0.02) {
        drawAnimal(c, who.kind, b.x, ay, ar, b.blink < 0 ? 1 : 0, b.talk > 0 ? 0.5 + 0.5 * Math.sin(t * 14) : 0, Math.sin(t * 2.2 + b.x) * 0.07);
        if (b.out > 0.9 && b.want >= 1) {
          c.font = `800 ${Math.round(b.r * 0.32)}px "Comic Sans MS", "Chalkboard SE", "Baloo 2", system-ui, sans-serif`;
          c.textAlign = "center"; c.textBaseline = "middle";
          c.lineWidth = Math.max(4, b.r * 0.08); c.strokeStyle = "rgba(255,255,255,0.95)"; c.lineJoin = "round";
          c.strokeText(who.name, b.x, ay - ar * 1.75); c.fillStyle = "#4a6a2f"; c.fillText(who.name, b.x, ay - ar * 1.75);
        }
      }
      // the bush in front
      const sway = Math.sin(t * 1.3 + b.x * 0.02) * b.r * 0.02 + (b.want > 0 && b.out < 0.9 ? Math.sin(t * 22) * b.r * 0.025 : 0);
      for (const [dx, dy, rr, col] of [[-0.7, 0.1, 0.62, "#3f9a45"], [0.7, 0.1, 0.62, "#3f9a45"], [0, -0.22, 0.8, "#4aad4f"], [-0.38, 0.02, 0.6, "#5cc05c"], [0.4, 0.04, 0.6, "#5cc05c"], [0, 0.2, 0.7, "#4aad4f"]] as const) {
        c.fillStyle = col; c.beginPath(); c.arc(b.x + dx * b.r + sway, b.y + dy * b.r, rr * b.r, 0, TAU); c.fill();
      }
      c.fillStyle = "rgba(255,255,255,0.16)";
      for (const [dx, dy] of [[-0.35, -0.35], [0.3, -0.5], [0.55, -0.1], [-0.6, 0]]) { c.beginPath(); c.arc(b.x + dx * b.r + sway, b.y + dy * b.r, b.r * 0.12, 0, TAU); c.fill(); }
      for (const [dx, dy, col] of [[-0.5, 0.25, "#ff9ecf"], [0.2, 0.05, "#fff3b0"], [0.6, 0.35, "#ffffff"]] as const) { c.fillStyle = col; c.beginPath(); c.arc(b.x + dx * b.r + sway, b.y + dy * b.r, b.r * 0.07, 0, TAU); c.fill(); }
    }
    for (const f of flowers) if (f.y + f.r * 1.6 >= H * 0.7) flower(f);
  }

  function drawRainbow(): void {
    grad([[0, "#fff6e6"], [1, "#ffe9f3"]]);
    const wide = W >= H, n = RAINBOW.length;
    const gap = Math.min(W, H) * 0.02;
    for (let i = 0; i < n; i++) {
      const g = ease(glow[i]);
      const len = (wide ? H : W) * (0.86 - i * 0.045);
      const size = ((wide ? W : H) - gap * (n + 1)) / n;
      const a = gap + i * (size + gap), bst = ((wide ? H : W) - len) / 2 - g * 8;
      const x = wide ? a : bst, y = wide ? bst : a, w = wide ? size : len, h = wide ? len : size;
      c.fillStyle = "rgba(120,80,120,0.12)"; c.beginPath(); c.roundRect(x + 4, y + 8, w, h, Math.min(w, h) * 0.3); c.fill();
      c.fillStyle = RAINBOW[i]; c.beginPath(); c.roundRect(x, y, w, h, Math.min(w, h) * 0.3); c.fill();
      c.fillStyle = `rgba(255,255,255,${0.22 + g * 0.4})`; c.beginPath(); c.roundRect(x + w * 0.12, y + h * 0.04, wide ? w * 0.28 : w * 0.76, wide ? h * 0.92 : h * 0.28, Math.min(w, h) * 0.14); c.fill();
      // a little face on each bar: it smiles wider when played
      const fx = x + w / 2, fy = y + h / 2, fr = Math.min(w, h) * 0.3;
      c.fillStyle = "rgba(70,40,60,0.75)";
      for (const s of [-1, 1]) { c.beginPath(); c.ellipse(fx + s * fr * 0.5, fy - fr * 0.15, fr * 0.14, fr * (0.14 + g * 0.04), 0, 0, TAU); c.fill(); }
      c.strokeStyle = "rgba(70,40,60,0.75)"; c.lineWidth = Math.max(2, fr * 0.1); c.lineCap = "round";
      c.beginPath(); c.arc(fx, fy + fr * 0.05, fr * (0.3 + g * 0.16), 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    }
  }

  function drawSea(): void {
    grad([[0, "#7fe0f0"], [0.5, "#3fb2dc"], [1, "#2a78b8"]]);
    // slow rays of light
    c.save(); c.globalAlpha = 0.08; c.fillStyle = "#ffffff";
    for (let i = 0; i < 5; i++) { const x = W * (0.1 + i * 0.2) + Math.sin(t * 0.3 + i) * W * 0.03; c.beginPath(); c.moveTo(x, 0); c.lineTo(x + W * 0.07, 0); c.lineTo(x + W * 0.16, H); c.lineTo(x - W * 0.02, H); c.closePath(); c.fill(); }
    c.restore();
    // sand, weed and a starfish
    const sy = H * 0.88;
    c.fillStyle = "#f2dba6"; c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W + 20; x += 20) c.lineTo(x, sy + Math.sin(x / W * 9) * H * 0.012);
    c.lineTo(W, H); c.closePath(); c.fill();
    for (let i = 0; i < 7; i++) {
      const x = W * (0.06 + i * 0.15), h = H * (0.14 + (i % 3) * 0.05);
      c.strokeStyle = i % 2 ? "#3fae6a" : "#2f9a78"; c.lineWidth = Math.max(6, W * 0.012); c.lineCap = "round";
      c.beginPath(); c.moveTo(x, sy + 6);
      for (let k = 1; k <= 6; k++) c.lineTo(x + Math.sin(t * 1.1 + i + k * 0.7) * W * 0.012 * k * 0.5, sy + 6 - (h * k) / 6);
      c.stroke();
    }
    c.save(); c.translate(W * 0.72, sy + H * 0.05); c.rotate(Math.sin(t * 0.8) * 0.1);
    const sr = Math.min(W, H) * 0.05;
    c.fillStyle = "#ff9a76"; starPath(c, 0, 0, sr, 0); c.fill();
    c.fillStyle = "#5a3640"; for (const s of [-1, 1]) { c.beginPath(); c.arc(s * sr * 0.18, -sr * 0.08, sr * 0.07, 0, TAU); c.fill(); }
    c.strokeStyle = "#5a3640"; c.lineWidth = 2; c.beginPath(); c.arc(0, sr * 0.02, sr * 0.18, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    c.restore();
    for (const f of fish) drawFish(c, f.x, f.y + Math.sin(t * 1.6 + f.ph) * 4, f.r, f.col, f.dir, Math.sin(t * (f.follow > 0 ? 12 : 6) + f.ph), f.spin * f.dir, f.blink < 0 ? 1 : 0);
  }

  function drawStars(): void {
    const dim = sleepy ? ease(clamp(sleepT / 20, 0, 1)) : 0;
    grad([[0, "#1c2560"], [0.6, "#3b3a8c"], [1, "#6b4fa0"]]);
    for (const s of sky) {
      // a slow twinkle (several seconds each way)
      c.globalAlpha = 0.45 + 0.35 * Math.sin(t * 0.7 + s.ph);
      c.fillStyle = "#ffffff"; c.beginPath(); c.arc(s.x * W, s.y * H, s.r, 0, TAU); c.fill();
    }
    c.globalAlpha = 1;
    // the moon, with a sleepy face
    const mx = W * 0.8, my = H * 0.2, mr = Math.min(W, H) * 0.1;
    const g = c.createRadialGradient(mx, my, mr * 0.5, mx, my, mr * 2.6);
    g.addColorStop(0, "rgba(255,250,210,0.35)"); g.addColorStop(1, "rgba(255,250,210,0)");
    c.fillStyle = g; c.beginPath(); c.arc(mx, my, mr * 2.6, 0, TAU); c.fill();
    c.save(); c.translate(mx, my); c.rotate(Math.sin(moonWob * 9) * 0.22 * moonWob);
    c.fillStyle = "#fff6c8"; c.beginPath(); c.arc(0, 0, mr, 0, TAU); c.fill();
    c.fillStyle = "rgba(230,215,150,0.5)"; for (const [dx, dy, r] of [[-0.4, -0.45, 0.16], [0.5, 0.35, 0.12], [0.35, -0.5, 0.08]]) { c.beginPath(); c.arc(dx * mr, dy * mr, r * mr, 0, TAU); c.fill(); }
    c.strokeStyle = "#8a7440"; c.lineWidth = Math.max(2, mr * 0.07); c.lineCap = "round";
    for (const s of [-1, 1]) { c.beginPath(); c.arc(s * mr * 0.32, -mr * 0.05, mr * 0.14, 0.1 * Math.PI, 0.9 * Math.PI); c.stroke(); }
    c.beginPath(); c.arc(0, mr * 0.22, mr * 0.2, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke();
    c.fillStyle = "rgba(255,150,150,0.35)"; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * mr * 0.6, mr * 0.25, mr * 0.14, mr * 0.09, 0, 0, TAU); c.fill(); }
    c.restore();
    hill(H * 0.9, H * 0.03, "#2a2a6a", 0.8);
    hill(H * 0.95, H * 0.02, "#22225a", 2.9);
    for (const s of stars) {
      const k = s.t / s.life;
      const pop = s.t < 0.5 ? 1 + Math.sin((s.t / 0.5) * Math.PI) * 0.35 : 1;
      c.globalAlpha = (s.t < 0.3 ? s.t / 0.3 : 1 - ease(clamp((k - 0.7) / 0.3, 0, 1))) * (0.85 + 0.15 * Math.sin(t * 1.1 + s.x));
      c.fillStyle = "rgba(255,245,180,0.22)"; c.beginPath(); c.arc(s.x, s.y, s.r * 1.7 * pop, 0, TAU); c.fill();
      c.fillStyle = s.col; starPath(c, s.x, s.y, s.r * pop, s.rot + Math.sin(t * 0.8 + s.y) * 0.12); c.fill();
    }
    c.globalAlpha = 1;
    if (dim > 0) {
      c.fillStyle = `rgba(10,12,40,${dim * 0.45})`; c.fillRect(0, 0, W, H);
      c.globalAlpha = dim;
      c.font = `800 ${Math.round(Math.min(W, H) * 0.07)}px "Comic Sans MS", "Chalkboard SE", "Baloo 2", system-ui, sans-serif`;
      c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = "#fff6c8";
      c.fillText("Night night", W / 2, H * 0.5);
      c.font = `700 ${Math.round(Math.min(W, H) * 0.032)}px "Comic Sans MS", "Chalkboard SE", "Baloo 2", system-ui, sans-serif`;
      c.fillStyle = "rgba(255,246,200,0.85)";
      c.fillText("All done! Time for a cuddle.", W / 2, H * 0.5 + Math.min(W, H) * 0.075);
      c.globalAlpha = 1;
    }
  }

  function draw(): void {
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const s = scene();
    if (s === "bubbles") drawBubbles();
    else if (s === "animals") drawAnimals();
    else if (s === "rainbow") drawRainbow();
    else if (s === "sea") drawSea();
    else drawStars();
    drawBits();
    if (fade > 0) { c.fillStyle = `rgba(255,250,240,${ease(fade)})`; c.fillRect(0, 0, W, H); }
  }

  function frame(now: number): void {
    if (!running) return;
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    // a game controller in a small hand: every button does something
    if (!paused && document.visibilityState === "visible") for (const p of livePads()) for (const b of padButtons.pressed(p)) poke(`pad${p.index}-${b}`);
    update(dt);
    draw();
    raf = requestAnimationFrame(frame);
  }

  // ── hands and keys ────────────────────────────────────────────────────
  const at = (e: PointerEvent): [number, number] => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  const down = (e: PointerEvent) => { e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur?.(); sound.start(); idle = 0; touches++; const [x, y] = at(e); trail.set(e.pointerId, { x, y }); if (nextScene < 0 && !paused) touch(x, y, e.pointerId); };
  const move = (e: PointerEvent) => { if (!trail.has(e.pointerId)) return; e.preventDefault(); idle = 0; const [x, y] = at(e); if (nextScene < 0 && !paused) drag(x, y, e.pointerId); };
  const up = (e: PointerEvent) => { trail.delete(e.pointerId); };
  const key = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    // a grown-up finding their way with the keyboard: Tab moves on, and Enter or Space presses
    // whatever button they are on (the lock, an answer)
    if (paused || e.key === "Tab" || e.key === "Escape" || e.key === "F11") return;
    const on = document.activeElement;
    if ((e.key === "Enter" || e.key === " ") && on instanceof HTMLElement && on.matches("button, a, [tabindex]")) return;
    e.preventDefault();
    if (e.repeat) return;
    poke(e.code);
  };
  /** A key, or a button on a game controller: something happens, at a place of its own. */
  const poke = (code: string) => {
    idle = 0; touches++;
    if (nextScene >= 0) return;
    // each key has its own place, so the same key does the same thing
    const k = code.split("").reduce((a, ch) => (a * 31 + ch.charCodeAt(0)) % 9973, 7);
    const b = scene() === "animals" ? bushes[k % bushes.length] : null;
    if (b && k % 2) touch(b.x, b.y - b.r * 0.5, -2); else touch(((k % 89) / 89 * 0.84 + 0.08) * W, ((k % 53) / 53 * 0.7 + 0.12) * H, -2);
  };
  const noMenu = (e: Event) => e.preventDefault();
  canvas.addEventListener("pointerdown", down);
  canvas.addEventListener("pointermove", move);
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  canvas.addEventListener("contextmenu", noMenu);
  window.addEventListener("keydown", key);
  window.addEventListener("resize", resize);
  // quiet when put away: no notes, no voice, and the lullaby waits
  const away = () => { const hidden = document.visibilityState === "hidden"; sound.hush(hidden); if (!hidden) last = performance.now(); };
  document.addEventListener("visibilitychange", away);
  resize();
  enter(sceneI);
  raf = requestAnimationFrame(frame);

  return {
    stop: () => {
      running = false;
      cancelAnimationFrame(raf);
      canvas.removeEventListener("pointerdown", down);
      canvas.removeEventListener("pointermove", move);
      canvas.removeEventListener("pointerup", up);
      canvas.removeEventListener("pointercancel", up);
      canvas.removeEventListener("contextmenu", noMenu);
      window.removeEventListener("keydown", key);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", away);
      sound.stop();
    },
    next: () => { if (nextScene < 0 && !sleepy) nextScene = (sceneI + 1) % SCENES.length; },
    pause: (on: boolean) => { paused = on; },
    debug: () => ({
      scene: scene(), sceneIndex: sceneI, t, touches, pops, stars: starCount, peeks, notes: sound.notes, flowers: flowers.length, fish: fish.length,
      sleepy, auto: autoCount, said: sound.said.slice(), w: W, h: H, audio: sound.state, paused,
      bushes: bushes.map((b) => ({ x: b.x, y: b.y - b.r * 0.5, r: b.r })), bubbles: bubbles.map((b) => ({ x: b.x, y: b.y, r: b.r })),
    }),
  };
}

export { FISH_COLOURS };
