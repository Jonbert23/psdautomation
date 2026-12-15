import type { RecipeLayer } from "./designTemplates";
import type { OriginalDesign } from "./esportsOriginals";
import { mirrored } from "./originalLayers";

/**
 * Original designs, batch 9 of the 2026-12-15 run (O031-O033), made with the originals process in
 * docs/design-library/README.md. Each has a record in docs/design-library/originals/O###.json.
 */

// Panel units: the panel is 100 x 125, so a line of t units is t/100 of the width or t/125 of the height.
/** A straight line from (x1, y1) to (x2, y2) in panel fractions, t units thick, as one rotated rect. */
function line(x1: number, y1: number, x2: number, y2: number, fill: string, t = 0.55, opacity = 1): RecipeLayer {
  const dx = (x2 - x1) * 100;
  const dy = (y2 - y1) * 125;
  const len = Math.hypot(dx, dy) + t; // square ends overlap at joints
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const w = len / 100;
  const h = t / 125;
  const rotation = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { shape: "rect", box: [cx - w / 2, cy - h / 2, w, h], fill, rotation, ...(opacity < 1 ? { opacity } : {}) };
}

/** A vertical line broken like a spray stencil: segments with small bridges between them. */
function stencilLine(x: number, y0: number, y1: number, fill: string, seg = 0.075, gap = 0.012, t = 0.55): RecipeLayer[] {
  const out: RecipeLayer[] = [];
  for (let y = y0; y < y1 - 0.005; y += seg + gap) out.push(line(x, y, x, Math.min(y + seg, y1), fill, t));
  return out;
}

/** A diamond: a square rect turned 45 degrees, s units across its side. */
function diamond(cx: number, cy: number, s: number, fill: string): RecipeLayer {
  const w = s / 100;
  const h = s / 125;
  return { shape: "rect", box: [cx - w / 2, cy - h / 2, w, h], fill, rotation: 45 };
}

/** A tape X: two crossed bars, s units long. */
function tapeX(cx: number, cy: number, s: number, fill: string, t = 0.9): RecipeLayer[] {
  const dx = s / 2 / 100 / Math.SQRT2;
  const dy = s / 2 / 125 / Math.SQRT2;
  return [line(cx - dx, cy - dy, cx + dx, cy + dy, fill, t), line(cx - dx, cy + dy, cx + dx, cy - dy, fill, t)];
}

// O031 palette: raw concrete, cobalt spray, worn grey, black ink.
const CONCRETE = "#e4e0d8";
const COBALT = "#2a4dff";
const GREY = "#9a958c";
const INK = "#161616";

const BRUSH = "es-up-b-mxo8w2d8-o7im0c"; // owner's upload: black brush flame slashes (R136)
const SCRATCH = "es-up-b-mxob0b3g-1ff7bz"; // owner's upload: scratch and fleck grunge
const SPLOTCH = "es-up-b-mxoipft9-zpdawn"; // owner's upload: torn grunge splotches

export const ORIGINALS_BATCH_9: OriginalDesign[] = [
  {
    // STY-013 Raw grunge: a black dry-brush burst (the owner's flame-slash upload, flipped and mirrored) erupts from the
    // centre hem and fans up to the sides (to y ~0.45) over a crisp cobalt offset shadow (COMP-004, UNQ-006); a
    // spray-stencil frame (broken verticals at x 0.27/0.73, angled yoke, stepped side brackets) (COMP-001); the owner's
    // cobalt grunge-halftone stripes, torn grey splotches and hatch blocks rise into the chest (PAT-008); the owner's
    // scratch grunge all over (PAT-017); cobalt tape X marks and diamonds; concrete, black and one cobalt (COL-001).
    id: "O031",
    name: "Cobalt Brush Underpass",
    group: "Grunge & texture",
    colors: [CONCRETE, COBALT, GREY, INK],
    type: "military",
    layers: [
      // All-over: scratch grunge and a breath of specks.
      { name: "Black scratch grunge", shape: SCRATCH, fill: INK, opacity: 0.08 },
      { name: "Grey specks rising", pattern: "es-tx-d081-specks", ink: INK, opacity: 0.12, box: [0, 0.45, 1, 0.55], fade: ["opacity", 270] },
      // Transition: torn splotches and hatch blocks above the burst.
      { name: "Grey torn splotches", shape: SPLOTCH, box: [0, 0.4, 1, 0.6], fill: GREY, opacity: 0.5 },
      { name: "Cobalt grunge halftone rising", shape: "rect", box: [0, 0.5, 1, 0.5], pattern: "es-up-p-mxob2vjq-54ks5x", ink: COBALT, opacity: 0.6, fade: ["opacity", 270] },
      ...mirrored({ name: "Black hatch block", shape: "es-ref-017k", box: [0.165, 0.47, 0.07, 0.13], fill: INK, opacity: 0.6 }),
      // Frame: stencil yoke, broken verticals, stepped side brackets.
      line(0.27, 0.095, 0.73, 0.095, INK),
      line(0.27, 0.095, 0.12, 0.035, INK),
      line(0.73, 0.095, 0.88, 0.035, INK),
      ...stencilLine(0.27, 0.095, 0.6, INK),
      ...stencilLine(0.73, 0.095, 0.6, INK),
      line(0.16, 0.34, 0.16, 0.42, INK),
      line(0.16, 0.42, 0.2, 0.46, INK),
      line(0.2, 0.46, 0.2, 0.62, INK),
      line(0.84, 0.34, 0.84, 0.42, INK),
      line(0.84, 0.42, 0.8, 0.46, INK),
      line(0.8, 0.46, 0.8, 0.62, INK),
      // Hero: cobalt offset shadow, then the black brush burst.
      ...mirrored({ name: "Cobalt brush shadow", shape: BRUSH, box: [0.012, 0.465, 0.5, 0.6], fill: COBALT, flip: true }),
      ...mirrored({ name: "Black brush burst", shape: BRUSH, box: [0, 0.445, 0.5, 0.6], fill: INK, flip: true }),
      // Accents: cobalt tape X at the shoulders, diamond pairs beside the number.
      ...tapeX(0.2, 0.25, 4.5, COBALT),
      ...tapeX(0.8, 0.25, 4.5, COBALT),
      diamond(0.225, 0.36, 1.6, COBALT),
      diamond(0.225, 0.395, 1.0, COBALT),
      diamond(0.775, 0.36, 1.6, COBALT),
      diamond(0.775, 0.395, 1.0, COBALT),
    ],
  },
];
