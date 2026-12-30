/**
 * tv.ts — playing on a games console's browser (Edge on Xbox) and on a television:
 *  - painted textures: an Xbox was seen (a photo of a real one, December 2026) drawing everything we paint on a
 *    canvas as black or not at all: the ground, faces, signs, name tags. There the paint is read back into plain
 *    memory first and handed over as numbers, like the textures that come from files, which drew properly.
 *    A small test at the start does the same for any other device with the fault.
 *  - "back": the B button (or a phone's back button) left the page in the middle of a game. Now it pauses.
 *  - a television often cuts off the edges of the picture: the buttons keep away from them.
 */
const query = new URLSearchParams(location.search);
/** An Xbox (or ?tv=1, to look at it on a computer). */
export const onXbox = /\bXbox\b/i.test(navigator.userAgent) || query.has("tv");

/** Paint a canvas, hand it to the graphics chip the usual way, and see whether it arrives. */
function paintArrives(gl: WebGL2RenderingContext): boolean {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const x = c.getContext("2d");
  if (!x) return true;
  x.fillStyle = "#40c080";
  x.fillRect(0, 0, 512, 512);
  const tex = gl.createTexture(), fb = gl.createFramebuffer(), px = new Uint8Array(4);
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, 512, 512);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, c);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  gl.readPixels(256, 256, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.bindTexture(gl.TEXTURE_2D, null);
  gl.deleteFramebuffer(fb);
  gl.deleteTexture(tex);
  return px[1] > 100;
}

/** Call with the game's graphics context before anything is painted. Returns true if paint is being copied by hand. */
export function mendPaint(ctx: WebGLRenderingContext | WebGL2RenderingContext): boolean {
  if (!(ctx instanceof WebGL2RenderingContext)) return false;
  let ok = true;
  try { ok = paintArrives(ctx); } catch { /* can't tell: leave it */ }
  if (ok && !onXbox && !query.has("copypaint")) return false;
  // canvases kept in ordinary memory, where they can be read back
  const proto = HTMLCanvasElement.prototype as unknown as { getContext: (this: HTMLCanvasElement, id: string, o?: object) => unknown; __soft?: boolean };
  if (!proto.__soft) {
    const real = proto.getContext;
    proto.getContext = function (id, o) { return id === "2d" ? real.call(this, id, { willReadFrequently: true, ...o }) : real.call(this, id, o); };
    proto.__soft = true;
  }
  const plain = (a: unknown): unknown => {
    if (!(a instanceof HTMLCanvasElement) || !a.width || !a.height) return a;
    return a.getContext("2d")?.getImageData(0, 0, a.width, a.height) ?? a;
  };
  const gl = ctx as unknown as Record<string, (...a: unknown[]) => void>;
  for (const f of ["texImage2D", "texSubImage2D"]) {
    const real = gl[f].bind(ctx);
    gl[f] = (...a) => real(...a.map(plain));
  }
  return true;
}

/**
 * "Back" doesn't throw a child out of their game. In play it pauses; on the title screen a console's first press
 * only asks, and the second one leaves. `back` does what the press should do and says whether to stay.
 */
export function guardBack(back: () => boolean): { arm(): void; dispose(): void } {
  const mine = () => (history.state as { sls?: boolean } | null)?.sls === true;
  const arm = () => { if (!mine()) history.pushState({ ...(history.state as object | null), sls: true }, ""); };
  const hash = location.hash;
  const pop = () => {
    if (mine() || location.hash !== hash) return;
    if (back()) arm(); else history.back();
  };
  window.addEventListener("popstate", pop);
  return { arm, dispose: () => window.removeEventListener("popstate", pop) };
}

/**
 * A console gives no way to see why a page closed. So on one, the game notes every few seconds (on the device
 * only) where it is; if the page then vanishes without saying goodbye, the next title screen says so in one
 * small line, to be photographed. Returns that line, or "".
 */
const NOTE = "game.blackbox";
export function blackBox(where: () => string): string {
  if (!onXbox) return "";
  let line = "";
  try {
    const was = JSON.parse(localStorage.getItem(NOTE) ?? "null") as { s: number; at: string; mb: number; bye: boolean } | null;
    if (was && !was.bye) line = `Last time the game stopped suddenly after ${was.s} s (${was.at}${was.mb ? `, ${was.mb} MB` : ""})`;
  } catch { /* nothing noted */ }
  const from = performance.now();
  const note = (bye: boolean) => {
    const heap = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 0;
    try { localStorage.setItem(NOTE, JSON.stringify({ s: Math.round((performance.now() - from) / 1000), at: where(), mb: Math.round(heap / 1048576), bye })); } catch { /* storage unavailable */ }
  };
  note(false);
  window.setInterval(() => note(false), 3000);
  window.addEventListener("pagehide", () => note(true));
  return line;
}
