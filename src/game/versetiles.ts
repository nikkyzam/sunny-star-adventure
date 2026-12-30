/**
 * versetiles.ts — "Put the words in order": a memory verse built from word tiles instead of typed. For
 * children who can't type yet, and for a game controller, which can't type at all.
 *
 * A few words are shown at a time, mixed up; tap the one that comes next. A wrong one only wobbles: there
 * is nothing to lose. Building a verse opens the way like typing it does, but it isn't ticked off as known
 * by heart (boot.ts), so what parents and teachers see stays true.
 */
const SHOW = 6;

/** "The" and "the" are the same word to a child, and so are "God;" and "God". */
const same = (a: string, b: string): boolean => { const k = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}]/gu, ""); return k(a) === k(b); };

export function startTiles(text: string, sound: (right: boolean) => void, done: () => void): void {
  const said = document.getElementById("verse-said")!, box = document.getElementById("verse-words")!;
  const words = text.trim().split(/\s+/);
  let at = 0;
  said.textContent = "…";
  const deal = (): void => {
    const next = words.slice(at, at + SHOW), order = next.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const k = Math.floor(Math.random() * (i + 1)); [order[i], order[k]] = [order[k], order[i]]; }
    const end = at + next.length;
    box.replaceChildren(...order.map((i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "word-tile";
      b.textContent = next[i];
      b.addEventListener("click", (e) => {
        e.preventDefault();
        // (the same word twice in a verse: either tile will do)
        if (b.disabled || !same(b.textContent ?? "", words[at])) {
          if (!b.disabled) { sound(false); b.classList.remove("no"); void b.offsetWidth; b.classList.add("no"); }
          return;
        }
        b.disabled = true;
        at++;
        said.textContent = words.slice(0, at).join(" ") + (at < words.length ? " …" : "");
        sound(true);
        if (at >= words.length) done();
        else if (at >= end) deal();
      });
      return b;
    }));
  };
  deal();
}
