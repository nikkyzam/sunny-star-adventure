/**
 * paint.ts — the art corner's painting pad. Pressing E at the easel opens a big white canvas with
 * fat crayons in ten colours, a rainbow brush, three brush sizes and "start again". "Done" hangs the
 * picture on the easel in the world.
 *
 * Child safety: nothing is uploaded. The picture is kept on this device only (so it's still on the
 * easel next time), and there's no saving or sharing from here.
 */
import { storage } from "./storage";

const SIZE = 256;
const COLOURS = ["#222222", "#e84a5f", "#ff9f43", "#ffd93d", "#3fbf6b", "#2fd3c4", "#2f80ed", "#8a5cf6", "#ff6bb5", "#8a5a32"];
const BRUSH = [4, 9, 18];
const KEY = "painting";

export interface PaintHooks {
  opened(): void;
  /** Done: the finished picture (or null if they closed it without painting a stroke). */
  closed(picture: HTMLCanvasElement | null): void;
  sfx(id: "ui" | "pop"): void;
}

export class PaintPad {
  open = false;
  /** The picture (also drawn on the easel). */
  readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly root: HTMLDivElement;
  private colour = COLOURS[1];
  private rainbow = false;
  private hue = 0;
  private size = BRUSH[1];
  private strokes = 0;
  private last: { x: number; y: number } | null = null;

  constructor(private readonly hooks: PaintHooks) {
    this.canvas = document.createElement("canvas");
    this.canvas.width = this.canvas.height = SIZE;
    this.ctx = this.canvas.getContext("2d")!;
    this.wipe();
    // the last picture painted on this device
    const saved = storage.get<string | null>(KEY, null);
    if (saved) {
      const img = new Image();
      img.onload = () => { this.ctx.drawImage(img, 0, 0, SIZE, SIZE); this.onChange?.(); };
      img.src = saved;
    }

    const host = document.getElementById("ov-title")?.parentElement ?? document.body;
    this.root = document.createElement("div");
    this.root.className = "overlay paint-overlay";
    this.root.id = "ov-paint";
    this.root.style.display = "none";
    this.root.innerHTML = `
      <div class="panel paint-panel">
        <h2>Paint a picture 🎨</h2>
        <div class="paint-row">
          <div class="paint-colours">
            ${COLOURS.map((c, i) => `<button class="paint-swatch${i === 1 ? " on" : ""}" data-paint="c${i}" style="background:${c}" aria-label="colour ${i + 1}"></button>`).join("")}
            <button class="paint-swatch rainbow" data-paint="rainbow" aria-label="rainbow"></button>
          </div>
          <div class="paint-sheet"></div>
          <div class="paint-sizes">
            ${BRUSH.map((s, i) => `<button class="paint-size${i === 1 ? " on" : ""}" data-paint="s${i}" aria-label="brush ${i + 1}"><span style="width:${s + 4}px;height:${s + 4}px"></span></button>`).join("")}
            <button class="paint-size" data-paint="clear" aria-label="start again">🧽</button>
          </div>
        </div>
        <div class="btn-row"><button class="big-btn primary" data-paint="done">✔ Done</button></div>
      </div>`;
    host.append(this.root);
    const sheet = this.root.querySelector(".paint-sheet") as HTMLDivElement;
    this.canvas.className = "paint-canvas";
    sheet.append(this.canvas);

    this.root.addEventListener("click", (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>("[data-paint]");
      if (!b) return;
      e.preventDefault();
      b.blur();
      const what = b.dataset.paint!;
      if (what === "done") { this.close(); return; }
      if (what === "clear") { this.wipe(); this.strokes++; this.hooks.sfx("pop"); return; }
      if (what === "rainbow" || what.startsWith("c")) {
        this.rainbow = what === "rainbow";
        if (!this.rainbow) this.colour = COLOURS[Number(what.slice(1))];
        this.root.querySelectorAll(".paint-swatch").forEach((s) => s.classList.toggle("on", s === b));
      } else if (what.startsWith("s")) {
        this.size = BRUSH[Number(what.slice(1))];
        this.root.querySelectorAll(".paint-size").forEach((s) => s.classList.toggle("on", s === b));
      }
      this.hooks.sfx("ui");
    });
    const at = (e: PointerEvent) => {
      const r = this.canvas.getBoundingClientRect();
      return { x: ((e.clientX - r.left) / r.width) * SIZE, y: ((e.clientY - r.top) / r.height) * SIZE };
    };
    this.canvas.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      e.stopPropagation();
      this.canvas.setPointerCapture(e.pointerId);
      this.last = at(e);
      this.dab(this.last, this.last);
      this.strokes++;
    });
    this.canvas.addEventListener("pointermove", (e) => {
      if (!this.last) return;
      e.preventDefault();
      const p = at(e);
      this.dab(this.last, p);
      this.last = p;
    });
    const up = () => { this.last = null; };
    this.canvas.addEventListener("pointerup", up);
    this.canvas.addEventListener("pointercancel", up);
    // keys typed while painting don't move the kid or send stickers
    this.root.addEventListener("keydown", (e) => { if (e.key !== "Escape") e.stopPropagation(); });
  }

  /** Called when the picture changes (the easel's texture refreshes). */
  onChange: (() => void) | null = null;

  show(): void {
    if (this.open) return;
    this.open = true;
    this.strokes = 0;
    this.root.style.display = "flex";
    this.hooks.opened();
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    this.root.style.display = "none";
    const painted = this.strokes > 0;
    if (painted) {
      storage.set(KEY, this.canvas.toDataURL("image/png"));
      this.onChange?.();
    }
    this.hooks.closed(painted ? this.canvas : null);
  }

  /** A painted line from a to b (for tests too). */
  dab(a: { x: number; y: number }, b: { x: number; y: number }): void {
    const c = this.ctx;
    if (this.rainbow) this.hue = (this.hue + Math.hypot(b.x - a.x, b.y - a.y) * 1.5 + 4) % 360;
    c.strokeStyle = this.rainbow ? `hsl(${this.hue}, 90%, 55%)` : this.colour;
    c.lineWidth = this.size;
    c.lineCap = "round";
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(a.x, a.y);
    c.lineTo(b.x + 0.01, b.y);
    c.stroke();
  }

  private wipe(): void {
    this.ctx.fillStyle = "#fffdf6";
    this.ctx.fillRect(0, 0, SIZE, SIZE);
  }
}
