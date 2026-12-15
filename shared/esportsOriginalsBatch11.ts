import type { OriginalDesign } from "./esportsOriginals";
import type { RecipeLayer } from "./designTemplates";

/**
 * Original designs, batch 11 of the 2026-12-15 run (O031-O033), made with the originals process in
 * docs/design-library/README.md. Each has a record in docs/design-library/originals/O###.json.
 */

/** A thin line from (x1, y1) to (x2, y2) in panel fractions, one even width (t, as a fraction of the panel height). */
function line(x1: number, y1: number, x2: number, y2: number, fill: string, t = 0.005): RecipeLayer {
  const dx = (x2 - x1) * 100;
  const dy = (y2 - y1) * 125;
  const len = Math.hypot(dx, dy) / 100;
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const rotation = Math.round((Math.atan2(dy, dx) * 180) / Math.PI * 100) / 100;
  return { shape: "rect", box: [cx - len / 2, cy - t / 2, len, t], fill, ...(rotation ? { rotation } : {}) };
}

/** The same line and its mirror about x 0.5. */
function lines(x1: number, y1: number, x2: number, y2: number, fill: string, t = 0.005): RecipeLayer[] {
  return [line(x1, y1, x2, y2, fill, t), line(1 - x1, y1, 1 - x2, y2, fill, t)];
}

/** A dot (circle) of diameter d (fraction of the panel width) centred at (x, y). */
function dot(x: number, y: number, d: number, fill: string): RecipeLayer {
  return { shape: "ellipse", box: [x - d / 2, y - (d * 0.8) / 2, d, d * 0.8], fill };
}

/** A square diamond of width d centred at (x, y). */
function diamond(x: number, y: number, d: number, fill: string): RecipeLayer {
  return { shape: "rect", box: [x - d / 2, y - (d * 0.8) / 2, d, d * 0.8], fill, rotation: 45 };
}

const CREAM = "#f7f2e3";
const RED = "#e4232d";
const INK = "#141414";
const FORKS = "es-up-e-mxob1nlu-34if4v";

export const ORIGINALS_BATCH_11: OriginalDesign[] = [
  {
    // STY-012 halftone pop on newsprint cream: the owner's uploaded fork blades (White and Blue Grunge Shards)
    // recoloured as a black key plate with a misregistered red plate under it, a smaller red fork row inside, rising
    // out of a red halftone dissolve at the hem; V yoke, dot-tipped chest rails and stepped side brackets, uploaded
    // grunge-halftone blocks as the transition, uploaded dot screen all over (COMP-004, COMP-001, PAT-008, PAT-007, COL-023, UNQ-006).
    id: "O033",
    name: "Scarlet Fork Press",
    group: "Halftone & pop",
    colors: [CREAM, RED, INK, INK],
    type: "college",
    layers: [
      // All-over texture: the owner's halftone dot screen, faint.
      { pattern: "es-up-p-mxo8ojpg-i509pq", ink: INK, opacity: 0.05, box: [0, 0, 1, 1] },
      // Collar halftone haze falling from the yoke.
      { pattern: "es-tx-d106-dots", ink: INK, opacity: 0.12, box: [0, 0, 1, 0.2], fade: ["opacity", 90] },
      // Transition blocks at the sides: uploaded grunge halftone, fading upward.
      { shape: "rect", box: [0.14, 0.33, 0.09, 0.3], pattern: "es-up-p-mxob2vjq-54ks5x", ink: INK, opacity: 0.75, fade: ["opacity", 270] },
      { shape: "rect", box: [0.77, 0.33, 0.09, 0.3], pattern: "es-up-p-mxob2vjq-54ks5x", ink: INK, opacity: 0.75, fade: ["opacity", 270], flip: true },
      // Red halftone dissolve rising from the hem.
      { shape: "es-ref-073d", box: [0, 0.45, 0.5, 0.653], fill: RED, rotation: 180, flip: true },
      { shape: "es-ref-073d", box: [0.5, 0.45, 0.5, 0.653], fill: RED, rotation: 180 },
      { shape: "rect", box: [0, 0.9, 1, 0.1], fill: RED },
      // Frame: V yoke (black + red), chest rails with dot terminals, stepped side brackets.
      ...lines(0, 0.034, 0.5, 0.082, RED, 0.004),
      ...lines(0, 0.052, 0.5, 0.1, INK),
      { shape: "rect", box: [0.2519, 0.075, 0.00625, 0.53], fill: INK },
      { shape: "rect", box: [0.7419, 0.075, 0.00625, 0.53], fill: INK },
      dot(0.255, 0.61, 0.022, INK),
      dot(0.745, 0.61, 0.022, INK),
      ...lines(0.135, 0.33, 0.185, 0.38, INK),
      { shape: "rect", box: [0.1819, 0.38, 0.00625, 0.2], fill: INK },
      { shape: "rect", box: [0.8119, 0.38, 0.00625, 0.2], fill: INK },
      // Hero: inner red fork row with a black offset, then the big black forks over a misregistered red plate.
      { shape: FORKS, box: [0.215, 0.635, 0.6, 0.48], fill: INK },
      { shape: FORKS, box: [0.2, 0.625, 0.6, 0.48], fill: RED },
      { shape: FORKS, box: [0.072, 0.392, 0.88, 0.74], fill: RED },
      { shape: FORKS, box: [0.06, 0.38, 0.88, 0.74], fill: INK },
      // Accents: diamond trios at the shoulders, red-offset black.
      diamond(0.115, 0.2, 0.022, RED),
      diamond(0.11, 0.196, 0.022, INK),
      diamond(0.885, 0.2, 0.022, RED),
      diamond(0.89, 0.196, 0.022, INK),
      dot(0.15, 0.235, 0.01, INK),
      dot(0.85, 0.235, 0.01, INK),
    ],
  },
];
