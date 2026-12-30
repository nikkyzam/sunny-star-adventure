/**
 * shineui.ts — the Shine Level on screen (shine.ts): a ✨ pill in the top bar with a little bar that
 * fills, a line on the title screen saying what the next gift is, a celebration card when a level is
 * reached ("tap to wear it!"), and the Shine book: every gift, and the Treasure Shop.
 */

import type { Gift, LevelUp } from "./shine";

const $ = (id: string) => document.getElementById(id) as HTMLElement;

export interface ShineView {
  level: number;
  title: string;
  into: number;
  need: number;
  next: Gift | undefined;
  coins: number;
  gifts: { gift: Gift; has: boolean; wearing: boolean }[];
  verse: string;
  /** What the kid has done so far (counted on this device). */
  stats: { icon: string; n: number; of?: number; label: string }[];
  /** The kid's friends by name (best friends first), with what the kid knows about each. */
  friends: ShineFriend[];
}

/** A friend's card: their favourite thing (once they've told you), games together, letters, home. */
export interface ShineFriend {
  name: string;
  best: boolean;
  fav: string | null;
  games: number;
  last: string | null;
  letters: number;
  home: string | null;
  birthday: boolean;
}

export class ShineUi {
  private pill = $("hud-shine");
  private titleBtn = $("title-shine");
  private pop = $("shine-pop");
  private book = $("shine-book");
  private popTimer: number | null = null;
  private popGift: Gift | undefined;
  /** Which shop button was tapped once (a second tap buys: no buying by accident). */
  private armed = "";
  /** Whose friend card is open. */
  private friendOpen = "";
  private readonly off: (() => void)[] = [];

  constructor(
    private readonly view: () => ShineView,
    private readonly wear: (g: Gift) => void,
    private readonly buy: (g: Gift) => boolean,
    private readonly speak: (text: string) => void = () => {},
  ) {
    const on = (e: HTMLElement, fn: (ev: Event) => void) => {
      e.addEventListener("click", fn);
      this.off.push(() => e.removeEventListener("click", fn));
    };
    on(this.pill, (e) => { e.preventDefault(); e.stopPropagation(); this.open(); });
    on(this.titleBtn, (e) => { e.preventDefault(); e.stopPropagation(); this.open(); });
    on($("shine-close"), (e) => { e.preventDefault(); e.stopPropagation(); this.close(); });
    on(this.book, (e) => { if (e.target === e.currentTarget) this.close(); });
    on(this.pop, (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (this.popGift) this.wear(this.popGift);
      this.hidePop();
    });
  }

  /** The pill and the title line. */
  set(p: { level: number; title: string; into: number; need: number; next: Gift | undefined }): void {
    const pct = Math.max(0, Math.min(100, Math.round((p.into / Math.max(1, p.need)) * 100)));
    this.pill.textContent = `✨ ${p.level}`;
    this.pill.style.setProperty("--p", `${pct}%`);
    this.pill.setAttribute("aria-label", `Shine Level ${p.level}: ${p.title}`);
    const left = p.need - p.into;
    // (short on the button, whose colour fills up to the next gift; the whole of it for a screen reader, and in the book)
    this.titleBtn.textContent = `✨ Shine Level ${p.level}`;
    this.titleBtn.setAttribute("aria-label", p.next ? `Shine Level ${p.level}: ${left} more coins to ${p.next.name}` : `Shine Level ${p.level}: ${p.title}`);
    this.titleBtn.style.setProperty("--p", `${pct}%`);
  }

  /** A new level: the celebration card (tap it to wear the gift). */
  celebrate(up: LevelUp): void {
    this.popGift = up.gift;
    this.pop.replaceChildren();
    const h = document.createElement("div");
    h.className = "shine-pop-title";
    h.textContent = `✨ Shine Level ${up.level}: ${up.title}!`;
    this.pop.append(h);
    if (up.gift) {
      const g = document.createElement("div");
      g.className = "shine-pop-gift";
      g.textContent = `🎁 ${up.gift.icon} ${up.gift.name}! Tap to wear it`;
      this.pop.append(g);
    }
    const v = document.createElement("div");
    v.className = "shine-pop-verse";
    v.textContent = up.verse;
    this.pop.append(v);
    this.pop.classList.add("show");
    if (this.popTimer !== null) clearTimeout(this.popTimer);
    this.popTimer = window.setTimeout(() => this.hidePop(), 9000);
  }

  private hidePop(): void {
    this.pop.classList.remove("show");
    this.popGift = undefined;
  }

  get isOpen(): boolean { return this.book.style.display !== "none"; }

  open(): void {
    this.armed = "";
    this.friendOpen = "";
    this.render();
    this.book.style.display = "";
  }

  close(): void {
    this.book.style.display = "none";
  }

  private render(): void {
    const v = this.view();
    $("shine-title").textContent = `✨ Shine Level ${v.level}: ${v.title}`;
    const pct = Math.max(0, Math.min(100, (v.into / Math.max(1, v.need)) * 100));
    $("shine-fill").style.width = `${pct}%`;
    $("shine-bar-text").textContent = `${v.into} / ${v.need}`;
    $("shine-sub").textContent = v.next
      ? `${v.need - v.into} more coins to Level ${v.next.level ?? v.level + 1} and your next gift: ${v.next.icon} ${v.next.name}! Every coin you earn makes you shine brighter, and spending coins never takes your shine away.`
      : `Every coin you earn makes you shine brighter. Spending coins never takes your shine away.`;
    const cell = (x: ShineView["gifts"][number], shop: boolean) => {
      const b = document.createElement("button");
      const key = `${x.gift.kind}:${x.gift.index}`;
      b.className = `sticker shine-gift${x.has ? " got" : ""}${x.wearing ? " wearing" : ""}`;
      const big = document.createElement("span");
      big.className = "big";
      big.textContent = x.gift.icon;
      const name = document.createElement("span");
      name.className = "shine-name";
      name.textContent = x.gift.name;
      const tag = document.createElement("span");
      tag.className = "shine-tag";
      if (x.wearing) tag.textContent = "✔ Wearing";
      else if (x.has) tag.textContent = x.gift.kind === "pet" ? "Tap: come along!" : "Tap to wear";
      else if (!shop) tag.textContent = `🔒 Level ${x.gift.level}`;
      else if (this.armed === key) tag.textContent = `Tap again: buy for ◉ ${x.gift.price}`;
      else tag.textContent = v.coins >= (x.gift.price ?? 0) ? `◉ ${x.gift.price}` : `◉ ${x.gift.price} (${(x.gift.price ?? 0) - v.coins} more)`;
      if (shop && !x.has) b.classList.add(v.coins >= (x.gift.price ?? 0) ? "afford" : "save");
      if (this.armed === key) b.classList.add("armed");
      b.append(big, name, tag);
      b.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (x.has) { this.wear(x.gift); this.render(); return; }
        if (!shop) return;
        if ((x.gift.price ?? 0) > v.coins) { this.armed = ""; this.render(); return; }
        if (this.armed !== key) { this.armed = key; this.render(); return; }
        this.armed = "";
        if (this.buy(x.gift)) this.render();
      });
      return b;
    };
    $("shine-stats").replaceChildren(...v.stats.map((st) => {
      const c = document.createElement("span");
      c.className = `shine-stat${st.n ? "" : " zero"}`;
      const b = document.createElement("b");
      b.textContent = st.of ? `${st.n}/${st.of}` : `${st.n}`;
      c.append(`${st.icon} `, b, ` ${st.label}`);
      return c;
    }));
    // my friends: a chip each (best friends first), or how to make one; tap a friend for their card
    const fr = v.friends.slice(0, 60);
    $("shine-friends").replaceChildren(...(fr.length ? fr.map((f) => {
      const c = document.createElement("button");
      c.type = "button";
      c.className = `shine-stat friend${f.best ? " best" : ""}${this.friendOpen === f.name ? " open" : ""}`;
      c.textContent = `${f.best ? "💖" : "❤️"} ${f.name}`;
      c.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        this.friendOpen = this.friendOpen === f.name ? "" : f.name;
        this.render();
        if (this.friendOpen) this.speak($("shine-friend-card").textContent ?? "");
      });
      return c;
    }) : [Object.assign(document.createElement("span"), { className: "shine-stat zero", textContent: "Say ❤️ to a villager to make a friend!" })]));
    if (v.friends.length > fr.length) $("shine-friends").append(Object.assign(document.createElement("span"), { className: "shine-stat zero", textContent: `+${v.friends.length - fr.length} more` }));
    const card = $("shine-friend-card"), open = fr.find((f) => f.name === this.friendOpen);
    if (open) {
      const rows = [
        open.fav ? `😊 Loves ${open.fav}.` : "😊 Loves ❓ Talk to them to find out!",
        ...(open.birthday ? ["🎂 It's their birthday today!"] : []),
        open.games ? `🎮 ${open.games} ${open.games === 1 ? "game" : "games"} together${open.last ? `. Last time: ${open.last}.` : "."}` : "🎮 No games yet. Play hide and seek, Catch me or Copy me together!",
        ...(open.letters ? [`📬 ${open.letters} ${open.letters === 1 ? "letter" : "letters"} from them.`] : []),
        ...(open.home ? [`🏡 Lives ${/Island|Peak|Mountain/.test(open.home) ? "on" : /Beach|Base|Resort|Castle|Ark/.test(open.home) ? "at" : "in"} ${open.home}.`] : []),
      ];
      const who = Object.assign(document.createElement("div"), { className: "who", textContent: `${open.best ? "💖 Best friend" : "❤️ Friend"}: ${open.name}. ` });
      card.replaceChildren(who, ...rows.map((r) => Object.assign(document.createElement("div"), { className: "row", textContent: `${r} ` })));
      card.style.display = "";
    } else {
      card.replaceChildren();
      card.style.display = "none";
    }
    $("shine-gifts").replaceChildren(...v.gifts.filter((x) => x.gift.level).map((x) => cell(x, false)));
    $("shine-shop").replaceChildren(...v.gifts.filter((x) => x.gift.price).map((x) => cell(x, true)));
    $("shine-coins").textContent = `· you have ◉ ${v.coins}`;
    $("shine-verse").textContent = v.verse;
  }

  dispose(): void {
    for (const f of this.off) f();
    if (this.popTimer !== null) clearTimeout(this.popTimer);
  }
}
