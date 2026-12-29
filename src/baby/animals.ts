/**
 * animals.ts — Baby Play's own characters, drawn by this code (no emoji, no pictures to download):
 * eight round-faced farm friends and a little fish. Big eyes, soft cheeks, simple shapes: the kind
 * of faces babies like to look at.
 */

export type AnimalKind = "cow" | "dog" | "cat" | "sheep" | "chick" | "pig" | "frog" | "bunny";

export const ANIMALS: { kind: AnimalKind; name: string; says: string; notes: number[] }[] = [
  { kind: "cow", name: "Cow", says: "Moo!", notes: [0, 0] },
  { kind: "dog", name: "Dog", says: "Woof woof!", notes: [4, 4] },
  { kind: "cat", name: "Cat", says: "Meow!", notes: [7, 5] },
  { kind: "sheep", name: "Sheep", says: "Baa!", notes: [3, 2] },
  { kind: "chick", name: "Chick", says: "Cheep cheep!", notes: [9, 9] },
  { kind: "pig", name: "Pig", says: "Oink oink!", notes: [1, 2] },
  { kind: "frog", name: "Frog", says: "Ribbit!", notes: [2, 6] },
  { kind: "bunny", name: "Bunny", says: "Hop hop!", notes: [5, 8] },
];

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

function blob(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0): void {
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.fillStyle = fill;
  c.fill();
}

/** A soft shaded ball: the base of every head. */
function head(c: Ctx, r: number, light: string, dark: string, rx = 1, ry = 1): void {
  const g = c.createRadialGradient(-r * 0.3, -r * 0.35, r * 0.1, 0, 0, r * 1.15);
  g.addColorStop(0, light);
  g.addColorStop(1, dark);
  c.beginPath();
  c.ellipse(0, 0, r * rx, r * ry, 0, 0, TAU);
  c.fillStyle = g;
  c.fill();
}

/** Two big friendly eyes with a shine; `blink` 0..1 closes them. */
function eyes(c: Ctx, r: number, dx: number, y: number, size: number, blink: number): void {
  for (const s of [-1, 1]) {
    const x = s * dx * r, ey = y * r, er = size * r;
    if (blink > 0.6) {
      c.beginPath();
      c.arc(x, ey - er * 0.2, er * 0.9, 0.15 * Math.PI, 0.85 * Math.PI);
      c.strokeStyle = "#3a2a2a";
      c.lineWidth = Math.max(1.5, r * 0.05);
      c.lineCap = "round";
      c.stroke();
      continue;
    }
    blob(c, x, ey, er, er * (1 - blink * 0.6), "#33272b");
    blob(c, x - er * 0.3, ey - er * 0.35, er * 0.36, er * 0.36, "#ffffff");
    blob(c, x + er * 0.3, ey + er * 0.3, er * 0.16, er * 0.16, "rgba(255,255,255,0.8)");
  }
}

function cheeks(c: Ctx, r: number, dx: number, y: number, col = "rgba(255,120,150,0.42)"): void {
  blob(c, -dx * r, y * r, r * 0.17, r * 0.12, col);
  blob(c, dx * r, y * r, r * 0.17, r * 0.12, col);
}

/** A little smile; `open` 0..1 opens the mouth (when they "talk"). */
function smile(c: Ctx, r: number, y: number, w: number, open: number): void {
  c.lineWidth = Math.max(1.5, r * 0.05);
  c.lineCap = "round";
  c.strokeStyle = "#5a3640";
  if (open > 0.15) {
    c.beginPath();
    c.ellipse(0, y * r + r * 0.05, w * r * 0.8, r * 0.16 * open + r * 0.03, 0, 0, TAU);
    c.fillStyle = "#8a3d4a";
    c.fill();
    blob(c, 0, y * r + r * 0.1 * open + r * 0.04, w * r * 0.5, r * 0.07 * open, "#ff8fa3");
  } else {
    c.beginPath();
    c.arc(0, y * r - r * 0.06, w * r, 0.15 * Math.PI, 0.85 * Math.PI);
    c.stroke();
  }
}

/**
 * Draw an animal's head centred at x, y with radius about r. `blink` 0..1, `open` 0..1 (mouth),
 * `tilt` radians.
 */
export function drawAnimal(c: Ctx, kind: AnimalKind, x: number, y: number, r: number, blink = 0, open = 0, tilt = 0): void {
  c.save();
  c.translate(x, y);
  c.rotate(tilt);
  switch (kind) {
    case "cow": {
      // horns and ears
      for (const s of [-1, 1]) {
        c.save(); c.scale(s, 1);
        blob(c, r * 0.5, -r * 0.92, r * 0.1, r * 0.22, "#f3e3c2", 0.35);
        blob(c, r * 0.98, -r * 0.42, r * 0.3, r * 0.17, "#f6f1ea", -0.35);
        blob(c, r * 0.98, -r * 0.42, r * 0.18, r * 0.09, "#f7b3c0", -0.35);
        c.restore();
      }
      head(c, r, "#ffffff", "#e9e2da", 1, 0.95);
      // a patch over one eye
      c.save();
      c.beginPath(); c.ellipse(0, 0, r, r * 0.95, 0, 0, TAU); c.clip();
      blob(c, r * 0.55, -r * 0.5, r * 0.5, r * 0.42, "#4a3b3b", 0.4);
      blob(c, -r * 0.8, -r * 0.75, r * 0.3, r * 0.25, "#4a3b3b", -0.4);
      c.restore();
      eyes(c, r, 0.4, -0.18, 0.14, blink);
      blob(c, 0, r * 0.45, r * 0.62, r * 0.4, "#ffc4cf");
      blob(c, -r * 0.24, r * 0.38, r * 0.07, r * 0.1, "#d9808f");
      blob(c, r * 0.24, r * 0.38, r * 0.07, r * 0.1, "#d9808f");
      smile(c, r, 0.6, 0.2, open);
      break;
    }
    case "dog": {
      for (const s of [-1, 1]) {
        c.save(); c.scale(s, 1);
        blob(c, r * 0.9, -r * 0.05, r * 0.3, r * 0.62, "#8a5a3a", -0.25);
        c.restore();
      }
      head(c, r, "#f6cf9a", "#e0a868", 0.95, 0.95);
      blob(c, r * 0.42, -r * 0.2, r * 0.3, r * 0.34, "#c98a55");
      eyes(c, r, 0.4, -0.18, 0.14, blink);
      blob(c, 0, r * 0.38, r * 0.48, r * 0.38, "#fff3df");
      blob(c, 0, r * 0.2, r * 0.17, r * 0.12, "#3a2a2a");
      cheeks(c, r, 0.66, 0.25);
      smile(c, r, 0.48, 0.2, open);
      if (open > 0.15) blob(c, 0, r * 0.7, r * 0.13, r * 0.16 * open, "#ff7f95");
      break;
    }
    case "cat": {
      for (const s of [-1, 1]) {
        c.save(); c.scale(s, 1);
        c.beginPath(); c.moveTo(r * 0.3, -r * 0.75); c.lineTo(r * 0.86, -r * 1.22); c.lineTo(r * 0.98, -r * 0.42); c.closePath();
        c.fillStyle = "#f2a14a"; c.fill();
        c.beginPath(); c.moveTo(r * 0.5, -r * 0.76); c.lineTo(r * 0.8, -r * 1.03); c.lineTo(r * 0.87, -r * 0.58); c.closePath();
        c.fillStyle = "#ffc9d2"; c.fill();
        c.restore();
      }
      head(c, r, "#ffc87a", "#f09a3e", 1, 0.9);
      // forehead stripes
      c.strokeStyle = "#d97a25"; c.lineWidth = r * 0.07; c.lineCap = "round";
      for (const dx of [-0.2, 0, 0.2]) { c.beginPath(); c.moveTo(dx * r, -r * 0.82); c.lineTo(dx * r * 0.9, -r * 0.58); c.stroke(); }
      eyes(c, r, 0.4, -0.12, 0.15, blink);
      blob(c, 0, r * 0.32, r * 0.42, r * 0.3, "#fff3e0");
      c.beginPath(); c.moveTo(-r * 0.09, r * 0.16); c.lineTo(r * 0.09, r * 0.16); c.lineTo(0, r * 0.27); c.closePath();
      c.fillStyle = "#ff8fa3"; c.fill();
      c.strokeStyle = "rgba(90,54,64,0.55)"; c.lineWidth = Math.max(1, r * 0.025);
      for (const s of [-1, 1]) for (const a of [-0.12, 0.1]) { c.beginPath(); c.moveTo(s * r * 0.45, r * 0.3); c.lineTo(s * r * 1.05, r * (0.3 + a)); c.stroke(); }
      cheeks(c, r, 0.62, 0.22);
      smile(c, r, 0.42, 0.16, open);
      break;
    }
    case "sheep": {
      // a ring of wool
      for (let i = 0; i < 12; i++) {
        const a = (i / 12) * TAU;
        blob(c, Math.cos(a) * r * 0.82, Math.sin(a) * r * 0.78 - r * 0.05, r * 0.36, r * 0.36, i % 2 ? "#ffffff" : "#f4f1ec");
      }
      for (const s of [-1, 1]) blob(c, s * r * 0.86, -r * 0.05, r * 0.26, r * 0.14, "#e9c9a8", s * 0.5);
      head(c, r * 0.72, "#fbe3c8", "#eecba6", 1, 1.02);
      blob(c, 0, -r * 0.7, r * 0.42, r * 0.3, "#ffffff");
      blob(c, -r * 0.3, -r * 0.62, r * 0.26, r * 0.22, "#ffffff");
      blob(c, r * 0.3, -r * 0.62, r * 0.26, r * 0.22, "#ffffff");
      eyes(c, r, 0.3, -0.1, 0.12, blink);
      blob(c, 0, r * 0.2, r * 0.09, r * 0.06, "#c98a7a");
      cheeks(c, r, 0.46, 0.2);
      smile(c, r, 0.36, 0.14, open);
      break;
    }
    case "chick": {
      // a tuft
      c.strokeStyle = "#f5b921"; c.lineWidth = r * 0.09; c.lineCap = "round";
      for (const dx of [-0.14, 0, 0.14]) { c.beginPath(); c.moveTo(0, -r * 0.9); c.quadraticCurveTo(dx * r * 2, -r * 1.2, dx * r * 2.4, -r * 1.3); c.stroke(); }
      head(c, r, "#fff2a0", "#ffd23d");
      eyes(c, r, 0.36, -0.15, 0.13, blink);
      cheeks(c, r, 0.62, 0.15, "rgba(255,140,90,0.45)");
      // the beak opens
      const o = open * r * 0.14;
      c.fillStyle = "#ff9a2e";
      c.beginPath(); c.moveTo(-r * 0.2, r * 0.14); c.lineTo(r * 0.2, r * 0.14); c.lineTo(0, r * 0.3 - o * 0.2); c.closePath(); c.fill();
      c.fillStyle = "#f07f12";
      c.beginPath(); c.moveTo(-r * 0.16, r * 0.17 + o); c.lineTo(r * 0.16, r * 0.17 + o); c.lineTo(0, r * 0.36 + o); c.closePath(); c.fill();
      break;
    }
    case "pig": {
      for (const s of [-1, 1]) {
        c.save(); c.scale(s, 1);
        c.beginPath(); c.moveTo(r * 0.35, -r * 0.8); c.quadraticCurveTo(r * 0.95, -r * 1.2, r * 0.95, -r * 0.45); c.closePath();
        c.fillStyle = "#f58fa8"; c.fill();
        c.restore();
      }
      head(c, r, "#ffd0dc", "#ffa6bd");
      eyes(c, r, 0.4, -0.2, 0.13, blink);
      blob(c, 0, r * 0.24, r * 0.38, r * 0.27, "#ff93ad");
      blob(c, -r * 0.14, r * 0.24, r * 0.07, r * 0.11, "#c95f7c");
      blob(c, r * 0.14, r * 0.24, r * 0.07, r * 0.11, "#c95f7c");
      cheeks(c, r, 0.68, 0.2, "rgba(255,90,130,0.35)");
      smile(c, r, 0.62, 0.17, open);
      break;
    }
    case "frog": {
      for (const s of [-1, 1]) blob(c, s * r * 0.5, -r * 0.72, r * 0.34, r * 0.34, "#7fd25a");
      head(c, r, "#a6ea78", "#62bf43", 1.08, 0.86);
      for (const s of [-1, 1]) {
        blob(c, s * r * 0.5, -r * 0.74, r * 0.24, r * 0.24, "#ffffff");
        if (blink > 0.6) blob(c, s * r * 0.5, -r * 0.74, r * 0.24, r * 0.24, "#7fd25a");
        else { blob(c, s * r * 0.5, -r * 0.72, r * 0.14, r * 0.14 * (1 - blink * 0.6), "#33272b"); blob(c, s * r * 0.5 - r * 0.05, -r * 0.78, r * 0.05, r * 0.05, "#fff"); }
      }
      cheeks(c, r, 0.72, 0.12, "rgba(255,130,130,0.45)");
      // a wide smile
      c.strokeStyle = "#2f6f25"; c.lineWidth = Math.max(1.5, r * 0.06); c.lineCap = "round";
      if (open > 0.15) { blob(c, 0, r * 0.22, r * 0.5, r * 0.12 + r * 0.16 * open, "#b33a4c"); blob(c, 0, r * 0.3 + r * 0.1 * open, r * 0.3, r * 0.08 * open + r * 0.02, "#ff8fa3"); }
      else { c.beginPath(); c.arc(0, -r * 0.1, r * 0.62, 0.2 * Math.PI, 0.8 * Math.PI); c.stroke(); }
      blob(c, -r * 0.08, -r * 0.08, r * 0.025, r * 0.025, "#2f6f25");
      blob(c, r * 0.08, -r * 0.08, r * 0.025, r * 0.025, "#2f6f25");
      break;
    }
    case "bunny": {
      for (const s of [-1, 1]) {
        c.save(); c.rotate(s * 0.2);
        blob(c, s * r * 0.34, -r * 1.25, r * 0.24, r * 0.62, "#f4eeee");
        blob(c, s * r * 0.34, -r * 1.22, r * 0.12, r * 0.44, "#ffc4d0");
        c.restore();
      }
      head(c, r, "#ffffff", "#ebe3e3", 0.96, 0.92);
      eyes(c, r, 0.38, -0.15, 0.14, blink);
      blob(c, -r * 0.18, r * 0.36, r * 0.22, r * 0.18, "#ffffff");
      blob(c, r * 0.18, r * 0.36, r * 0.22, r * 0.18, "#ffffff");
      blob(c, 0, r * 0.2, r * 0.1, r * 0.07, "#ff8fa3");
      // two front teeth
      c.fillStyle = "#ffffff"; c.strokeStyle = "rgba(90,54,64,0.4)"; c.lineWidth = 1;
      c.beginPath(); c.rect(-r * 0.1, r * 0.46, r * 0.1, r * 0.14 + open * r * 0.05); c.rect(0, r * 0.46, r * 0.1, r * 0.14 + open * r * 0.05); c.fill(); c.stroke();
      cheeks(c, r, 0.64, 0.22);
      break;
    }
  }
  c.restore();
}

export const FISH_COLOURS: [string, string, string][] = [
  ["#ffb347", "#ff7a3d", "#fff3d6"],
  ["#6fd3ff", "#2f9be0", "#e7f8ff"],
  ["#ff9ecf", "#f0609f", "#ffe8f3"],
  ["#b9f27c", "#5cc04a", "#f2ffe0"],
  ["#c9a8ff", "#8f6be8", "#f1e8ff"],
  ["#ffe066", "#f5b921", "#fffbe0"],
];

/** A round little fish facing right (dir −1 turns it round); `wag` swings the tail. */
export function drawFish(c: Ctx, x: number, y: number, r: number, col: number, dir: number, wag: number, spin = 0, blink = 0): void {
  const [light, dark, belly] = FISH_COLOURS[col % FISH_COLOURS.length];
  c.save();
  c.translate(x, y);
  c.rotate(spin);
  c.scale(dir, 1);
  // the tail
  c.save();
  c.translate(-r * 0.85, 0);
  c.rotate(wag * 0.45);
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(-r * 0.5, -r * 0.2, -r * 0.8, -r * 0.6); c.quadraticCurveTo(-r * 0.55, 0, -r * 0.8, r * 0.6); c.quadraticCurveTo(-r * 0.5, r * 0.2, 0, 0);
  c.fillStyle = dark; c.fill();
  c.restore();
  // a top fin
  c.beginPath(); c.moveTo(-r * 0.35, -r * 0.6); c.quadraticCurveTo(0, -r * 1.15, r * 0.35, -r * 0.62); c.closePath();
  c.fillStyle = dark; c.fill();
  // the body
  const g = c.createRadialGradient(r * 0.1, -r * 0.3, r * 0.1, 0, 0, r * 1.1);
  g.addColorStop(0, light); g.addColorStop(1, dark);
  c.beginPath(); c.ellipse(0, 0, r, r * 0.74, 0, 0, TAU); c.fillStyle = g; c.fill();
  c.save();
  c.beginPath(); c.ellipse(0, 0, r, r * 0.74, 0, 0, TAU); c.clip();
  blob(c, r * 0.1, r * 0.55, r * 0.9, r * 0.4, belly);
  c.globalAlpha = 0.35;
  blob(c, -r * 0.25, 0, r * 0.09, r * 0.8, "#ffffff");
  blob(c, -r * 0.55, 0, r * 0.07, r * 0.8, "#ffffff");
  c.restore();
  // a side fin
  c.beginPath(); c.ellipse(-r * 0.05, r * 0.2, r * 0.26, r * 0.14, 0.5 + wag * 0.2, 0, TAU); c.fillStyle = dark; c.fill();
  // the face
  const ex = r * 0.5, ey = -r * 0.14, er = r * 0.2;
  blob(c, ex, ey, er, er, "#ffffff");
  if (blink > 0.6) blob(c, ex, ey, er, er, light);
  else { blob(c, ex + er * 0.15, ey, er * 0.6, er * 0.6, "#33272b"); blob(c, ex, ey - er * 0.25, er * 0.22, er * 0.22, "#ffffff"); }
  blob(c, r * 0.5, r * 0.22, r * 0.13, r * 0.09, "rgba(255,120,150,0.5)");
  c.beginPath(); c.arc(r * 0.78, r * 0.12, r * 0.14, 0.2 * Math.PI, 0.9 * Math.PI);
  c.strokeStyle = "#5a3640"; c.lineWidth = Math.max(1.2, r * 0.05); c.lineCap = "round"; c.stroke();
  c.restore();
}

/** A five-point star with soft round points. */
export function starPath(c: Ctx, x: number, y: number, r: number, rot = 0): void {
  c.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = rot - Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 ? r * 0.5 : r;
    const px = x + Math.cos(a) * rr, py = y + Math.sin(a) * rr;
    if (i) c.lineTo(px, py); else c.moveTo(px, py);
  }
  c.closePath();
}

export function heartPath(c: Ctx, x: number, y: number, r: number): void {
  c.beginPath();
  c.moveTo(x, y + r * 0.9);
  c.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.7, y - r * 1.1, x, y - r * 0.35);
  c.bezierCurveTo(x + r * 0.7, y - r * 1.1, x + r * 1.5, y - r * 0.1, x, y + r * 0.9);
  c.closePath();
}
