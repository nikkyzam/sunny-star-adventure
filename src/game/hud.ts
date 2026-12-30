/**
 * hud.ts — DOM heads-up display + overlay screens. The DOM lives in src/pages/Home.tsx;
 * this module caches elements, updates them on change, and routes button actions to the game.
 */

export type HudAction =
  | "play" | "play2" | "continue" | "resume" | "retry" | "next" | "title" | "again" | "jump" | "mute"
  | "online" | "host" | "join" | "back" | "reroll" | "easy" | "gfx" | "drive" | "car" | "honk"
  | "photo" | "christmas" | "dress" | "island" | "city" | "ark" | "jonah" | "david" | "resort" | "talk" | "verse-ready" | "verse-tiles" | "verse-check" | "verse-peek"
  | "teach" | "gate-ok" | "class-start" | "family" | "own-add" | "book" | "book-close" | "class-link" | "travel-close"
  | "story-ok" | "story-open" | "kids" | "kid-add" | "progress" | "sports" | "jump2" | "games-mix" | "games-close" | "games-trail" | "games-derby";

type OverlayName = "title" | "pause" | "gameover" | "clear" | "win" | "online" | "dress" | "verse" | "gate" | "teach" | "book" | "travel" | "story" | "kids" | "progress" | "two" | "games";

const OVERLAY_IDS: Record<OverlayName, string> = {
  title: "ov-title",
  two: "ov-two",
  games: "ov-games",
  pause: "ov-pause",
  gameover: "ov-gameover",
  clear: "ov-clear",
  win: "ov-win",
  online: "ov-online",
  dress: "ov-dress",
  verse: "ov-verse",
  gate: "ov-gate",
  teach: "ov-teach",
  book: "ov-book",
  travel: "ov-travel",
  story: "ov-story",
  kids: "ov-kids",
  progress: "ov-progress",
};

/** A page of the story (see story.ts). */
export interface StoryCardView {
  art: string;
  kicker: string;
  title: string;
  lines: string[];
  verse: string;
  go: string;
  lit: number;
}

function el<T extends HTMLElement = HTMLElement>(id: string): T {
  const e = document.getElementById(id);
  if (!e) throw new Error(`HUD element #${id} missing from Home.tsx`);
  return e as T;
}

/** A clicked button keeps keyboard focus, so the next Space / Enter would click it again. */
function unfocus(e: Event): void {
  (e.currentTarget as HTMLElement | null)?.blur();
}

export class Hud {
  private onActionCb: ((a: HudAction) => void) | null = null;
  private unsub: Array<() => void> = [];
  private toastTimer: number | null = null;

  private hearts = el("hud-hearts");
  private stars = el("hud-stars");
  private score = el("hud-score");
  private level = el("hud-level");
  private time = el("hud-time");
  private coins = el("hud-coins");
  private buddies = el("hud-buddies");
  private magnet = el("hud-magnet");
  private job = el("hud-job");
  private storyPill = el("hud-story");
  private storyArrow = el("story-arrow");
  private storyText: string | null = null;
  private arrowOn = false;
  private toast = el("toast");
  private topbar = el("hud-top");
  private jumpBtn = el("btn-jump");
  /** Player 2's, for two children on one touch screen. */
  private jump2Btn = el("btn-jump2");
  private muteBtn = el("btn-mute");
  private room = el("hud-room");
  private carBtn = el("btn-car");
  private honkBtn = el("btn-honk");
  private photoBtn = el("btn-photo");
  private readBtn = el("btn-read");
  private castlePill = el("hud-castle");
  private dailyPill = el("hud-daily");
  private mailPill = el("hud-mail");
  private creationPill = el("hud-creation");
  private mailTotal = 0;
  private onMailCb: (() => void) | null = null;
  private daily: { list: { icon: string; text: string; why?: string; yay?: string; need: number; have: number }[]; surprise: string; stars: number; kind?: { icon: string; text: string; done: boolean } | null } | null = null;
  private stickerPop = el("sticker-pop");
  private stickerTimer: number | null = null;
  private stickerList: { icon: string; name: string; got: boolean }[] = [];
  /** Set by boot: show the Royal Explorer certificate. */
  onCertificate: (() => void) | null = null;
  private reading = false;
  private carMode: string | null = null;
  private talkBtn = el("btn-talk");
  private bookBtn = el("btn-book");
  private bookText: string | null = null;
  private talkShown = false;
  private dialog = el("dialog");
  private dialogTimer: number | null = null;
  private stickerBar = el("sticker-bar");
  private onStickerCb: ((i: number) => void) | null = null;
  /** True while a finger is holding the on-screen jump button (hold = glide). */
  jumpHeld = false;
  jump2Held = false;

  constructor() {
    let saved = false;
    try { saved = localStorage.getItem("game.readAloud") === "1"; } catch { /* private mode */ }
    this.reading = saved;
    this.readBtn.classList.toggle("on", saved);
    try { window.speechSynthesis?.getVoices(); } catch { /* loads the voice list early */ }
    this.castlePill.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); this.openStickerBook(); });
    this.dailyPill.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); this.openDaily(); });
    this.creationPill.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); this.openCreation(); });
    this.mailPill.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); this.onMailCb?.(); });
    el("sticker-close").addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); el("sticker-book").style.display = "none"; });
    el("sticker-book").addEventListener("click", (e) => { if (e.target === e.currentTarget) el("sticker-book").style.display = "none"; });
    this.readBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.setReading(!this.reading);
      const ok = (() => { try { return window.speechSynthesis.getVoices().some((v) => v.localService && /^en/i.test(v.lang)); } catch { return false; } })();
      this.showToast(this.reading ? (ok ? "🗣️ Read to me is on! I'll read the messages out loud." : "🗣️ Sorry, this device doesn't have a reading voice.") : "🗣️ Read to me is off.");
    });
    const bind = (elm: HTMLElement, action: HudAction) => {
      const fn = (e: Event) => {
        e.preventDefault();
        unfocus(e);
        this.onActionCb?.(action);
      };
      elm.addEventListener("click", fn);
      this.unsub.push(() => elm.removeEventListener("click", fn));
    };
    document.querySelectorAll<HTMLElement>("[data-action]").forEach((b) => {
      bind(b, b.dataset.action as HudAction);
    });
    bind(this.muteBtn, "mute");
    // In-game buttons act on press, not on click: iPad sends no click for a second finger while
    // the other thumb is steering, and a click waits for the finger to lift.
    const press = (elm: HTMLElement, action: HudAction) => {
      const fn = (e: Event) => {
        e.preventDefault();
        this.onActionCb?.(action);
      };
      elm.addEventListener("pointerdown", fn);
      this.unsub.push(() => elm.removeEventListener("pointerdown", fn));
    };
    press(this.carBtn, "car");
    press(this.honkBtn, "honk");
    press(this.photoBtn, "photo");
    press(this.talkBtn, "talk");
    press(this.bookBtn, "book");
    press(this.storyPill, "story-open");
    // the story line (and, on phones, the sticker row) sit just under the status pills, however many rows they wrap into
    const relayout = () => this.layoutTop();
    if (typeof ResizeObserver !== "undefined") {
      const ro = new ResizeObserver(relayout);
      for (const id of ["hud-top", "sticker-bar", "hud-story"]) { const e = document.getElementById(id); if (e) ro.observe(e); }
    }
    window.addEventListener("resize", relayout);
    // jump: press to jump, keep holding to glide
    const jumper = (btn: HTMLElement, action: "jump" | "jump2", held: (on: boolean) => void) => {
      const down = (e: PointerEvent) => {
        e.preventDefault();
        held(true);
        try { btn.setPointerCapture(e.pointerId); } catch { /* fine without capture */ }
        this.onActionCb?.(action);
      };
      const up = () => held(false);
      btn.addEventListener("pointerdown", down);
      btn.addEventListener("pointerup", up);
      btn.addEventListener("pointercancel", up);
      this.unsub.push(() => {
        btn.removeEventListener("pointerdown", down);
        btn.removeEventListener("pointerup", up);
        btn.removeEventListener("pointercancel", up);
      });
    };
    jumper(this.jumpBtn, "jump", (on) => { this.jumpHeld = on; });
    jumper(this.jump2Btn, "jump2", (on) => { this.jump2Held = on; });
    const noMenu = (e: Event) => e.preventDefault(); // iOS long-press menu on a held button
    document.addEventListener("contextmenu", noMenu);
    this.unsub.push(() => document.removeEventListener("contextmenu", noMenu));
  }

  dispose(): void {
    for (const off of this.unsub) off();
    this.unsub = [];
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    if (this.dialogTimer !== null) clearTimeout(this.dialogTimer);
  }

  onAction(cb: (a: HudAction) => void): void {
    this.onActionCb = cb;
  }

  setHearts(n: number, max = 3): void {
    this.hearts.textContent = "♥".repeat(Math.max(0, n)) + "♡".repeat(Math.max(0, max - n));
  }
  setStars(taken: number, total: number): void {
    this.stars.textContent = `★ ${taken}/${total}`;
  }
  setCoins(n: number): void {
    this.coins.textContent = `◉ ${n}`;
  }
  setBuddies(emojis: string): void {
    this.buddies.textContent = emojis;
    this.buddies.style.display = emojis ? "" : "none";
  }
  setMagnet(secondsLeft: number | null): void {
    this.magnet.style.display = secondsLeft !== null ? "" : "none";
    if (secondsLeft !== null) this.magnet.textContent = `🧲 ${secondsLeft}s`;
  }
  /** The story's "what to do now" line (null hides it). */
  setStory(text: string | null): void {
    if (text === this.storyText) return;
    this.storyText = text;
    this.storyPill.style.display = text ? "" : "none";
    if (!text) return;
    this.storyPill.textContent = text;
    // a little pop when there's something new to do
    this.storyPill.classList.remove("pop");
    void this.storyPill.offsetWidth;
    this.storyPill.classList.add("pop");
  }

  /** Puts the story line under whichever status pills are above it, and on phones the sticker row under all of them. */
  private layoutTop(): void {
    const top = document.getElementById("hud-top");
    if (!top) return;
    const rows = [...top.children].map((c) => c.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0);
    if (!rows.length) return;
    const root = document.documentElement.style;
    const bottom = Math.round(Math.max(...rows.map((r) => r.bottom)));
    root.setProperty("--hud-bottom", `${bottom}px`);
    let y: number;
    const two = document.body.classList.contains("two") && document.body.classList.contains("touch");
    if (window.matchMedia(two ? "(max-width: 1000px)" : "(max-width: 640px)").matches) {
      // phones (and two children on a small tablet): stickers right under the pills (see index.css), the story line under the stickers
      const bar = document.getElementById("sticker-bar");
      const barH = bar && bar.style.display !== "none" ? bar.offsetHeight : 0;
      y = bottom + 6 + (barH ? barH + 6 : 0);
    } else {
      // only the pills over the story line's own (left) side matter
      const w = Math.max(this.storyPill.offsetWidth, 200);
      y = Math.max(50, ...rows.filter((r) => r.left < 12 + w && r.right > 12).map((r) => r.bottom)) + 8;
    }
    root.setProperty("--story-top", `${Math.round(y)}px`);
  }

  /** The arrow at the edge of the screen pointing the way: x, y in pixels, angle in radians (0 = right). null hides it. */
  setStoryArrow(x: number | null, y = 0, angle = 0): void {
    const on = x !== null;
    if (on !== this.arrowOn) {
      this.arrowOn = on;
      this.storyArrow.style.display = on ? "" : "none";
    }
    if (on) this.storyArrow.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) translate(-50%, -50%) rotate(${angle.toFixed(3)}rad)`;
  }

  /** Fill in a story card (show it with showOverlay("story")); read it aloud when Read to me is on. */
  showStory(c: StoryCardView): void {
    el("story-art").textContent = c.art;
    el("story-kicker").textContent = c.kicker;
    el("story-title").textContent = c.title;
    const box = el("story-lines");
    box.replaceChildren(...c.lines.map((l) => {
      const p = document.createElement("p");
      p.textContent = l;
      return p;
    }));
    el("story-verse").textContent = c.verse;
    const row = el("story-lamps");
    row.replaceChildren(...Array.from({ length: 9 }, (_, k) => {
      const s = document.createElement("span");
      s.className = k < c.lit ? "lamp lit" : "lamp";
      s.textContent = "🪔";
      return s;
    }));
    row.setAttribute("aria-label", `${c.lit} of 9 lamps are home`);
    el("story-ok").textContent = c.go;
    if (this.reading) this.say(`${c.title}. ${c.lines.join(" ")} ${c.verse}`);
  }

  /** The story line on the title screen. */
  setTitleStory(text: string): void {
    const t = el("title-story");
    t.textContent = text;
    t.style.display = text ? "" : "none";
  }

  /** The delivery job in progress (null hides it). */
  setJob(text: string | null): void {
    this.job.style.display = text ? "" : "none";
    if (text) this.job.textContent = text;
  }
  setScore(n: number): void {
    this.score.textContent = `${n}`;
  }
  setLevel(name: string): void {
    this.level.textContent = name;
  }
  setTime(sec: number): void {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    this.time.textContent = `${m}:${s.toString().padStart(2, "0")}`;
  }
  setMuted(m: boolean): void {
    this.muteBtn.textContent = m ? "🔇" : "🔊";
  }
  setBest(n: number): void {
    el("title-best").textContent = n > 0 ? `Best score: ${n}` : "";
  }
  /** A leader's link: the big button says what it will start (null: Play, as always). */
  setSession(s: { icon: string; name: string } | null): void {
    const b = document.querySelector<HTMLElement>('#ov-title [data-action="play"]');
    if (!b) return;
    b.textContent = s ? `▶ Start: ${s.icon} ${s.name}` : "▶ Play";
    b.classList.toggle("session", s !== null);
  }
  showContinue(show: boolean, levelName: string): void {
    const b = el("btn-continue");
    b.style.display = show ? "" : "none";
    if (show) b.textContent = `▶ Continue: ${levelName}`;
  }

  /** Top bar + jump button only make sense during play. */
  setPlayingUi(playing: boolean): void {
    this.topbar.style.display = playing ? "" : "none";
    if (!playing) this.setStoryArrow(null);
    this.jumpBtn.style.display = playing ? "" : "none";
    this.photoBtn.style.display = playing ? "" : "none";
    this.readBtn.style.display = playing ? "" : "none";
    this.castlePill.style.display = playing && this.stickerList.length ? "" : "none";
    this.dailyPill.style.display = playing && this.daily ? "" : "none";
    this.mailPill.style.display = playing && this.mailTotal ? "" : "none";
    this.creationPill.style.display = playing && this.creatures.some((c) => c.steps.some((x) => x.done)) ? "" : "none";
    if (!playing) el("sticker-book").style.display = "none";
    document.body.classList.toggle("playing", playing);
    this.jump2Btn.style.display = playing ? "" : "none"; // (index.css shows it only for two on a touch screen)
    if (!playing) this.jumpHeld = this.jump2Held = false;
    this.stickerBar.style.display = playing ? "" : "none";
    this.bookBtn.style.display = playing && this.bookText ? "" : "none";
    if (!playing) {
      this.setCarUi(null);
      this.setTalk(false);
      this.dialog.classList.remove("show");
    }
  }

  /** Two children share this device: on a touch screen each half gets a stick and a jump button (index.css). */
  setTwo(on: boolean, star = false): void {
    document.body.classList.toggle("two", on);
    this.jump2Btn.textContent = star ? "☁️ CLOUD" : "⬆ JUMP";
    this.jump2Btn.setAttribute("aria-label", star ? "Helper Star: make a cloud" : "Player 2: jump");
    this.layoutTop();
    this.jump2Held = false;
  }

  /** Ride buttons: "in" = a kid is next to the car / boat, "out" = riding, null = hidden. */
  setCarUi(mode: "in" | "out" | null, icon = "🚗", label?: string): void {
    const key = mode ? mode + icon + (label ?? "") : null;
    if (key === this.carMode) return;
    this.carMode = key;
    this.carBtn.style.display = mode ? "" : "none";
    this.honkBtn.style.display = mode === "out" && !label ? "" : "none";
    // (you get in a car or a boat, and on a horse or a bike)
    const on = /🐴|🐎|🫏|🦙|🐉|🚲|🛴|🎠/u.test(icon);
    if (mode) this.carBtn.textContent = label ? `${icon} ${label}` : mode === "in" ? `${icon} Hop ${on ? "on" : "in"}` : `🚪 Hop ${on ? "off" : "out"}`;
  }

  /** Talk button: shown while a villager is within reach. */
  setTalk(show: boolean): void {
    if (show === this.talkShown) return;
    this.talkShown = show;
    this.talkBtn.style.display = show ? "" : "none";
  }

  /** The verse book button, e.g. "📖 1/3" (null hides it: no grown-up's verses are on). */
  setBook(text: string | null): void {
    this.bookText = text;
    if (text) this.bookBtn.textContent = text;
    this.bookBtn.style.display = text && document.body.classList.contains("playing") ? "" : "none";
  }

  /** Memory verse screen: show the verse to learn. `fromBook` adds a way back to the verse book. */
  showVerse(ref: string, text: string, fromBook = false): void {
    el("verse-back").style.display = fromBook ? "" : "none";
    el("verse-ref").textContent = ref;
    el("verse-text").textContent = text;
    el<HTMLTextAreaElement>("verse-input").value = "";
    el("verse-feedback").textContent = "";
    this.verseStage(false);
  }

  /** typing = true hides the verse and shows the box to type it in; false shows the verse again. */
  verseStage(typing: boolean, tiles = false): void {
    el("verse-text").style.display = typing || tiles ? "none" : "";
    el("verse-learn").style.display = typing || tiles ? "none" : "";
    el("verse-type").style.display = typing ? "" : "none";
    el("verse-tiles").style.display = tiles ? "" : "none";
    if (typing) el<HTMLTextAreaElement>("verse-input").focus();
  }

  verseInput(): string {
    return el<HTMLTextAreaElement>("verse-input").value;
  }

  /** After a wrong try: the verse with the words they got in green and the rest as blanks. */
  setVerseFeedback(note: string, words: { word: string; ok: boolean }[]): void {
    const box = el("verse-feedback");
    box.textContent = "";
    for (const w of words) {
      const span = document.createElement("span");
      span.className = w.ok ? "got" : "miss";
      span.textContent = w.ok ? w.word : "_".repeat(Math.max(3, w.word.length));
      box.append(span, " ");
    }
    const p = document.createElement("span");
    p.className = "note";
    p.textContent = note;
    box.append(p);
  }

  /** A villager's speech box (hides itself after a few seconds). */
  showDialog(name: string, text: string, ms = 5200): void {
    el("dialog-name").textContent = name;
    el("dialog-text").textContent = text;
    this.dialog.classList.add("show");
    if (this.reading) this.say(text);
    if (this.dialogTimer !== null) clearTimeout(this.dialogTimer);
    // long lines (a scroll's verse) stay up long enough to read
    const stay = Math.max(ms, Math.min(10000, 900 + text.length * 70));
    this.dialogTimer = window.setTimeout(() => this.dialog.classList.remove("show"), stay);
  }

  /** Sticker buttons (built once from the preset list). */
  buildStickers(labels: string[], cb: (i: number) => void): void {
    this.onStickerCb = cb;
    this.stickerBar.textContent = "";
    labels.forEach((label, i) => {
      const b = document.createElement("button");
      b.className = "sticker-btn";
      b.textContent = label;
      b.setAttribute("aria-label", `Sticker ${i + 1}`);
      const fn = (e: Event) => { e.preventDefault(); this.onStickerCb?.(i); };
      b.addEventListener("pointerdown", fn);
      this.unsub.push(() => b.removeEventListener("pointerdown", fn));
      this.stickerBar.appendChild(b);
    });
  }

  /** Gently pulses the button to press (a sticker by its index, -1 for JUMP), or none (null). */
  hintButton(i: number | null): void {
    this.stickerBar.querySelectorAll(".hint").forEach((b) => b.classList.remove("hint"));
    el("btn-jump").classList.remove("hint");
    if (i === null) return;
    (i < 0 ? el("btn-jump") : this.stickerBar.children[i])?.classList.add("hint");
  }

  /** Outfit color swatches on the title screen. */
  buildOutfits(colors: number[], selected: number, cb: (i: number) => void): void {
    this.buildChoices("outfits", colors.length, selected, cb, (b, i) => {
      b.style.background = `#${colors[i].toString(16).padStart(6, "0")}`;
      b.setAttribute("aria-label", `Outfit ${i + 1}`);
    });
  }

  /** Hat buttons on the title screen. */
  buildHats(labels: string[], selected: number, cb: (i: number) => void): void {
    this.buildChoices("hats", labels.length, selected, cb, (b, i) => {
      b.textContent = labels[i];
      b.classList.add("hat");
      b.setAttribute("aria-label", labels[i] === "🚫" ? "No hat" : `Hat ${i + 1}`);
      // ("no hat" comes first in the row, though it is the newest in the list)
      if (labels[i] === "🚫") b.style.order = "-1";
    });
  }

  /** Skin-tone swatches on the dress-up screen. */
  buildSkins(colors: number[], selected: number, cb: (i: number) => void): void {
    this.buildChoices("skins", colors.length, selected, cb, (b, i) => {
      b.style.background = `#${colors[i].toString(16).padStart(6, "0")}`;
      b.setAttribute("aria-label", `Skin tone ${i + 1}`);
    });
  }

  /** Pet buttons on the dress-up screen. */
  buildPets(labels: string[], selected: number, cb: (i: number) => void): void {
    this.buildChoices("pets", labels.length, selected, cb, (b, i) => {
      b.textContent = labels[i];
      b.classList.add("hat");
      b.setAttribute("aria-label", i === 0 ? "No pet" : `Pet ${i}`);
    });
  }

  /** A row of color swatches (hair colors). */
  buildColors(boxId: string, colors: number[], selected: number, cb: (i: number) => void): void {
    this.buildChoices(boxId, colors.length, selected, cb, (b, i) => {
      b.style.background = `#${colors[i].toString(16).padStart(6, "0")}`;
      b.setAttribute("aria-label", `Color ${i + 1}`);
    });
  }

  /** A row of emoji or word buttons (clothes, glasses, hair styles). */
  buildLabels(boxId: string, labels: string[], selected: number, cb: (i: number) => void, wordy = false): void {
    this.buildChoices(boxId, labels.length, selected, cb, (b, i) => {
      b.textContent = labels[i];
      b.classList.add(wordy ? "word" : "hat");
      b.setAttribute("aria-label", labels[i]);
    });
  }

  /** Highlight the chosen swatch in a choice row ("outfits" / "skins" / "hats" / "pets"). */
  /** Gifts that aren't theirs yet: a little badge with the Shine Level or the price (null: theirs). */
  setLocks(boxId: string, badge: (i: number) => string | null): void {
    el(boxId).querySelectorAll<HTMLElement>(".swatch").forEach((b, i) => {
      if (!b.querySelector(".ic")) {
        const ic = document.createElement("span");
        ic.className = "ic";
        ic.textContent = b.textContent;
        b.replaceChildren(ic);
      }
      const t = badge(i);
      b.classList.toggle("locked", !!t);
      if (t) b.dataset.lock = t; else delete b.dataset.lock;
    });
  }

  /** The garden line on the title screen ("" hides it). */
  titleGarden(text: string): void {
    const e = el("title-garden");
    e.textContent = text;
    e.style.display = text ? "" : "none";
  }

  /** A line on the dress-up screen (how to get a locked gift). */
  dressTip(text: string): void {
    el("dress-tip").textContent = text;
  }

  /** Read a message out loud, if Read to me is on. */
  readAloud(text: string): void {
    if (this.reading) this.say(text);
  }

  setChoice(boxId: string, selected: number): void {
    el(boxId).querySelectorAll(".swatch").forEach((b, i) => b.classList.toggle("on", i === selected));
  }

  private buildChoices(boxId: string, count: number, selected: number, cb: (i: number) => void,
    decorate: (b: HTMLButtonElement, i: number) => void): void {
    const box = el(boxId);
    box.textContent = "";
    for (let i = 0; i < count; i++) {
      const b = document.createElement("button");
      b.className = "swatch" + (i === selected ? " on" : "");
      decorate(b, i);
      const fn = (e: Event) => { e.preventDefault(); unfocus(e); cb(i); };
      b.addEventListener("click", fn);
      this.unsub.push(() => b.removeEventListener("click", fn));
      box.appendChild(b);
    }
  }
  setKidName(name: string): void {
    el("kid-name").textContent = `Hi, ${name}!`;
  }
  setEasy(on: boolean): void {
    el("btn-easy").textContent = on ? "🧸 Easy mode: ON" : "🔥 Easy mode: OFF";
  }
  setGraphics(pref: "auto" | "uhd" | "best" | "simple", tier: "uhd" | "best" | "simple"): void {
    el("btn-gfx").textContent = pref === "auto" ? `✨ Graphics: Auto (${tier === "uhd" ? "Ultra HD" : tier})` : pref === "uhd" ? "💎 Graphics: Ultra HD" : pref === "best" ? "✨ Graphics: Best" : "🐢 Graphics: Simple (for older devices)";
  }
  setOnlineStatus(text: string): void {
    el("online-status").textContent = text;
  }
  joinCode(): string {
    return el<HTMLInputElement>("join-code").value;
  }
  /** Room code pill during online play (null hides it). */
  setRoom(text: string | null): void {
    this.room.style.display = text ? "" : "none";
    if (text) this.room.textContent = text;
  }

  /** Is this overlay the one on screen? */
  overlayShown(name: OverlayName): boolean {
    return document.getElementById(OVERLAY_IDS[name])?.style.display !== "none";
  }

  showOverlay(name: OverlayName | null): void {
    for (const [key, id] of Object.entries(OVERLAY_IDS)) {
      document.getElementById(id)!.style.display = key === name ? "flex" : "none";
    }
  }

  fillClear(starsTaken: number, starsTotal: number, timeSec: number, bonus: number, total: number): void {
    el("clear-stars").textContent = `★ ${starsTaken}/${starsTotal}`;
    el("clear-time").textContent = `Time ${Math.floor(timeSec)}s`;
    el("clear-bonus").textContent = `Time bonus +${bonus}`;
    el("clear-total").textContent = `${total}`;
  }
  fillGameOver(score: number, best: number): void {
    el("go-score").textContent = `${score}`;
    el("go-best").textContent = `${best}`;
  }
  fillWin(score: number, best: number): void {
    el("win-score").textContent = `${score}`;
    el("win-best").textContent = `${best}`;
  }

  /** Hide and seek's counting screen (null hides it). */
  showSeek(big: string | null, small = "", clear = false, little = false): void {
    const box = document.getElementById("seek-count");
    if (!box) return;
    box.classList.toggle("show", big !== null);
    // (clear: big words over the game, which stays in view, as on Sports Day)
    if (big !== null) { box.classList.toggle("clear", clear); box.classList.toggle("little", little); } // (little: out of the players' way)
    if (big === null) return;
    el("seek-big").textContent = big;
    el("seek-small").textContent = small;
  }

  /** The derby's lap and place, one for each child playing (null: put it away). */
  setRace(rows: { lap: number; laps: number; place: number }[] | null): void {
    const box = el("race-hud");
    document.body.classList.toggle("racing", rows !== null);
    document.body.classList.toggle("race-two", rows !== null && rows.length > 1);
    if (!rows) return;
    const text = rows.map((r) => `${["🥇 1st", "🥈 2nd", "🥉 3rd", "4th"][r.place - 1]}|Lap ${r.lap} of ${r.laps}`);
    if (box.dataset.now === text.join("/")) return;
    box.dataset.now = text.join("/");
    box.replaceChildren(...text.map((t) => { const d = document.createElement("div"), b = document.createElement("b"), s = document.createElement("span"); [b.textContent, s.textContent] = t.split("|"); d.append(b, s); return d; }));
  }

  /** The last few messages shown (newest last), for tests. */
  readonly toastLog: string[] = [];

  /** During a party game only the game itself talks; anything else waits until it is over (the newest one). */
  private quiet = false;
  private held: string | null = null;
  setQuiet(on: boolean): void {
    if (on === this.quiet) return;
    this.quiet = on;
    if (on || !this.held) return;
    const text = this.held;
    this.held = null;
    window.setTimeout(() => { if (!this.quiet && !this.toastShowing && document.body.classList.contains("playing")) this.showToast(text); }, 7000);
  }

  showToast(text: string, party = false): void {
    if (this.quiet && !party) { this.held = text; return; }
    this.toastLog.push(text);
    if (this.toastLog.length > 20) this.toastLog.shift();
    this.toast.textContent = text;
    if (this.reading) this.say(text);
    this.toast.classList.add("show");
    if (this.toastTimer !== null) clearTimeout(this.toastTimer);
    // long messages stay up long enough to read (about 14 letters a second), up to 8 s
    const ms = Math.min(8000, Math.max(2200, 900 + text.length * 70));
    this.toastTimer = window.setTimeout(() => this.toast.classList.remove("show"), ms);
  }

  /** The castle sticker counter in the top bar (null hides it). */
  setCastleStickers(list: { icon: string; name: string; got: boolean }[] | null): void {
    this.castlePill.style.display = list ? "" : "none";
    if (!list) { this.stickerList = []; return; }
    this.stickerList = list;
    this.castlePill.textContent = `🏰 ${list.filter((x) => x.got).length}/${list.length}`;
  }

  /** A message is up on screen right now. */
  get toastShowing(): boolean { return this.toast.classList.contains("show"); }

  /** Today's challenge in the top bar (null hides it). */
  setDaily(d: { list: { icon: string; text: string; why?: string; yay?: string; need: number; have: number }[]; surprise: string; stars: number; kind?: { icon: string; text: string; done: boolean } | null } | null): void {
    this.daily = d;
    this.dailyPill.style.display = d ? "" : "none";
    if (!d) return;
    const done = d.list.filter((t) => t.have >= t.need).length;
    this.dailyPill.textContent = `📅 ${done}/${d.list.length}`;
    this.dailyPill.classList.toggle("all", done === d.list.length);
  }

  // ── the Creation Book (creation.ts) ──
  private creatures: { id: string; icon: string; name: string; where: string; secret: string; kind: string; steps: { step: "meet" | "watch" | "friend"; done: boolean }[] }[] = [];
  /** The creatures, and what has been done with each; the 🐾 shows once there is one in the book. */
  setCreation(list: Hud["creatures"]): void {
    this.creatures = list;
    const met = list.filter((c) => c.steps.some((x) => x.done)).length;
    this.creationPill.style.display = met && document.body.classList.contains("playing") ? "" : "none";
    this.creationPill.textContent = `🐾 ${met}`;
  }
  /** The book: a page of creatures; tap one to see what it taught you, or where to look. */
  openCreation(open?: string): void {
    const list = this.creatures, met = list.filter((c) => c.steps.some((x) => x.done)).length, whole = list.filter((c) => c.steps.every((x) => x.done)).length;
    el("sticker-title").textContent = "🐾 My Creation Book";
    el("sticker-count").textContent = `${met} of ${list.length} met${whole ? ` · ${whole} whole ${whole === 1 ? "page" : "pages"} 🌟` : ""}`;
    const verse = document.createElement("p");
    verse.className = "creation-verse";
    verse.textContent = '"But ask now the beasts, and they shall teach thee; and the fowls of the air, and they shall tell thee." (Job 12:7)';
    const card = document.createElement("div");
    card.className = "creature-card";
    card.id = "creature-card";
    const show = (id: string): void => {
      const c = list.find((o) => o.id === id);
      if (!c) return;
      const known = c.steps.some((x) => x.done), learned = c.steps.find((x) => x.step === "watch")?.done || (known && !c.steps.some((x) => x.step === "watch"));
      const icon = document.createElement("span"), words = document.createElement("div"), h = document.createElement("b"), fact = document.createElement("p"), ul = document.createElement("ul");
      icon.className = known ? "big" : "big far";
      icon.textContent = c.icon;
      h.textContent = c.name;
      fact.textContent = learned ? `💡 ${c.secret}` : `📍 ${c.where}`;
      const todo = { meet: "Meet it", watch: "Stand still near it, and watch quietly", friend: c.kind };
      ul.append(...c.steps.map((x) => { const li = document.createElement("li"); li.className = x.done ? "done" : ""; li.textContent = `${{ meet: "👀", watch: "🤫", friend: "💛" }[x.step]} ${todo[x.step]}${x.done ? " ✓" : ""}`; return li; }));
      words.append(h, fact, ul);
      card.replaceChildren(icon, words);
      card.classList.add("show");
      grid.querySelectorAll(".on").forEach((b) => b.classList.remove("on"));
      grid.querySelector(`[data-creature="${id}"]`)?.classList.add("on");
      if (this.reading) this.say(`${c.name}. ${learned ? c.secret : c.where}`);
    };
    const grid = el("sticker-grid");
    grid.replaceChildren(verse, card, ...list.map((c) => {
      const b = document.createElement("button"), big = document.createElement("span"), marks = document.createElement("span");
      const known = c.steps.some((x) => x.done);
      b.type = "button";
      b.className = `sticker creature${known ? " got" : ""}${c.steps.every((x) => x.done) ? " whole" : ""}`;
      b.dataset.creature = c.id;
      big.className = "big";
      big.textContent = c.icon;
      marks.className = "marks";
      marks.append(...c.steps.map((x) => { const i = document.createElement("i"); i.className = x.done ? "done" : ""; i.textContent = { meet: "👀", watch: "🤫", friend: "💛" }[x.step]; return i; }));
      b.append(big, c.name, marks);
      b.setAttribute("aria-label", `${c.name}: ${c.steps.filter((x) => x.done).length} of ${c.steps.length} done`);
      b.addEventListener("click", (e) => { e.preventDefault(); show(c.id); card.scrollIntoView({ block: "nearest", behavior: "smooth" }); });
      return b;
    }));
    // (to begin with: one that is nearly done, or the first to look for)
    const next = open ?? (list.find((c) => c.steps.some((x) => x.done) && !c.steps.every((x) => x.done)) ?? list.find((c) => !c.steps.some((x) => x.done)) ?? list[0])?.id;
    if (next) show(next);
    el("sticker-book").style.display = "";
  }

  /** The 📬 in the top bar: shown once there are letters, with how many are new. */
  setMail(unread: number, total: number): void {
    this.mailTotal = total;
    this.mailPill.style.display = total ? "" : "none";
    this.mailPill.textContent = unread ? `📬 ${unread}` : "📬";
    this.mailPill.classList.toggle("new", unread > 0);
  }

  /** What happens when 📬 is tapped. */
  onMail(cb: () => void): void {
    this.onMailCb = cb;
  }

  /** The letters card: newest first; tap one to hear it. */
  openMail(list: { from: string; text: string; isNew: boolean; reply: string | null }[], onReply: (i: number, em: string) => void = () => {}): void {
    el("sticker-title").textContent = "📬 My Letters";
    el("sticker-count").textContent = list.length
      ? "Letters from your friends on the island. Tap a letter to hear it."
      : "No letters yet. Be kind to someone, and a letter may come!";
    const ul = document.createElement("ul");
    ul.className = "letter-list";
    list.forEach((l, i) => {
      const li = document.createElement("li");
      li.className = l.isNew ? "new" : "";
      const from = document.createElement("div");
      from.className = "from";
      from.textContent = `${l.isNew ? "🆕 " : ""}✉️ From ${l.from}`;
      const text = document.createElement("div");
      text.className = "text";
      text.textContent = l.text;
      // write back with a sticker (no typing)
      const row = document.createElement("div");
      row.className = "reply";
      const drawReply = (r: string | null) => {
        if (r) { row.textContent = `💌 You wrote back: ${r}`; return; }
        row.replaceChildren(Object.assign(document.createElement("span"), { textContent: "Write back:" }), ...["❤️", "😊", "🌟"].map((em) => {
          const b = document.createElement("button");
          b.type = "button";
          b.textContent = em;
          b.setAttribute("aria-label", `Write back ${em}`);
          b.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); onReply(i, em); drawReply(em); });
          return b;
        }));
      };
      drawReply(l.reply);
      li.append(from, text, row);
      li.addEventListener("click", (e) => { e.preventDefault(); e.stopPropagation(); this.readAloud(l.text); });
      ul.append(li);
    });
    el("sticker-grid").replaceChildren(ul);
    el("sticker-book").style.display = "";
  }

  /** The challenge card: today's three things, ticked off, and today's surprise. */
  openDaily(): void {
    const d = this.daily;
    if (!d) return;
    el("sticker-title").textContent = "📅 Today's Challenge";
    const done = d.list.filter((t) => t.have >= t.need).length;
    el("sticker-count").textContent = done === d.list.length ? "All done today! Come back tomorrow for a new one! ⭐" : "Three little adventures on Adventure Island today. A new story every day!";
    const ul = document.createElement("ul");
    ul.className = "daily-list";
    for (const t of d.list) {
      const li = document.createElement("li");
      const ok = t.have >= t.need;
      li.className = ok ? "done" : "";
      const big = document.createElement("span");
      big.className = "big";
      big.textContent = ok ? "✅" : t.icon;
      const txt = document.createElement("span");
      txt.className = "what";
      txt.textContent = t.text;
      // the little story behind it (and how it ended)
      const story = ok ? t.yay : t.why;
      if (story) { const w = document.createElement("small"); w.textContent = story; txt.append(w); }
      li.append(big, txt);
      if (t.need > 1) {
        const c = document.createElement("span");
        c.className = "count";
        c.textContent = `${Math.min(t.have, t.need)} / ${t.need}`;
        li.append(c);
      }
      ul.append(li);
    }
    const sp = document.createElement("p");
    sp.className = "daily-surprise";
    sp.textContent = d.surprise;
    // today's kindness (not one of the three: a kind thing to do as well)
    const kd = document.createElement("p");
    kd.className = `daily-kind${d.kind?.done ? " done" : ""}`;
    kd.textContent = d.kind ? `💛 Today's kindness: ${d.kind.done ? "✅" : d.kind.icon} ${d.kind.text}${d.kind.done ? " Done! Thank you!" : ""}` : "";
    const st = document.createElement("p");
    st.className = "daily-stars";
    st.textContent = d.stars ? `⭐ Daily Stars: ${d.stars}` : "Finish all three to earn a Daily Star!";
    el("sticker-grid").replaceChildren(ul, ...(d.kind ? [kd] : []), sp, st);
    el("sticker-book").style.display = "";
  }

  /** A new sticker: a little gold badge pops up at the bottom for a few seconds. */
  popSticker(icon: string, name: string, n: number, total: number): void {
    this.stickerPop.textContent = `${icon} New castle sticker: ${name}! (${n} of ${total})`;
    this.stickerPop.classList.add("show");
    if (this.stickerTimer !== null) clearTimeout(this.stickerTimer);
    this.stickerTimer = window.setTimeout(() => this.stickerPop.classList.remove("show"), 3500);
  }

  private openStickerBook(): void {
    el("sticker-title").textContent = "🏰 Sunny Castle Sticker Book";
    const got = this.stickerList.filter((x) => x.got).length;
    el("sticker-count").textContent = got === this.stickerList.length
      ? `All ${got} stickers! You're a Royal Explorer of Sunny Castle! 🏆`
      : `${got} of ${this.stickerList.length} stickers. Explore the castle to find the rest!`;
    const grid = el("sticker-grid");
    grid.replaceChildren(...this.stickerList.map((x) => {
      const d = document.createElement("div");
      d.className = x.got ? "sticker got" : "sticker";
      const big = document.createElement("span");
      big.className = "big";
      big.textContent = x.icon;
      d.append(big, x.name);
      d.title = x.name;
      return d;
    }));
    // every sticker: a button for the certificate
    if (got === this.stickerList.length && this.onCertificate) {
      const b = document.createElement("button");
      b.className = "big-btn primary sticker-cert";
      b.textContent = "🏆 Show my certificate";
      b.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        el("sticker-book").style.display = "none";
        this.onCertificate?.();
      });
      grid.append(b);
    }
    el("sticker-book").style.display = "";
  }

  /** Read to me: on/off (remembered on this device). */
  private setReading(on: boolean): void {
    this.reading = on;
    this.readBtn.classList.toggle("on", on);
    try { localStorage.setItem("game.readAloud", on ? "1" : "0"); } catch { /* private mode */ }
    if (!on) try { speechSynthesis.cancel(); } catch { /* no speech */ }
  }

  /** Speak a message with a voice that runs on the device (never one that sends text away). */
  private say(text: string): void {
    try {
      const synth = window.speechSynthesis;
      if (!synth) return;
      const voices = synth.getVoices().filter((v) => v.localService && /^en/i.test(v.lang));
      if (!voices.length) return;
      const voice = voices.find((v) => /samantha|karen|moira|tessa|serena|female/i.test(v.name)) ?? voices[0];
      const words = text.replace(/\p{Extended_Pictographic}|\uFE0F|\u200D|♥/gu, "").replace(/\s+/g, " ").trim();
      if (!words) return;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(words);
      u.voice = voice;
      u.lang = voice.lang;
      u.rate = 0.92;
      u.pitch = 1.1;
      synth.speak(u);
    } catch { /* no speech on this device */ }
  }

  flashHurt(): void {
    const f = el("hurt-flash");
    f.classList.remove("show");
    void f.offsetWidth; // restart the CSS animation
    f.classList.add("show");
  }
}
