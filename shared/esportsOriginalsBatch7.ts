import type { RecipeLayer } from "./designTemplates";
import type { OriginalDesign } from "./esportsOriginals";
import { mirrored } from "./originalLayers";

/**
 * Original designs, batch 7 of the 2026-12-15 run (O028-O030), made with the originals process in
 * docs/design-library/README.md. Each has a record in docs/design-library/originals/O###.json.
 */

// Line weights: the panel is 100 x 125 units, so 0.5 units is 0.005 of the width and 0.004 of the height.
const LW = 0.005;
const LH = 0.004;

/** A horizontal line from x0 to x1 at y (left side) and its mirror. */
const hLine = (x0: number, x1: number, y: number, fill: string, opacity = 1, h = LH): RecipeLayer[] =>
  mirrored({ shape: "rect", box: [x0, y - h / 2, x1 - x0, h], fill, ...(opacity < 1 ? { opacity } : {}) });

/** A vertical line at x from y0 to y1 (left side) and its mirror. */
const vLine = (x: number, y0: number, y1: number, fill: string, opacity = 1, w = LW): RecipeLayer[] =>
  mirrored({ shape: "rect", box: [x - w / 2, y0, w, y1 - y0], fill, ...(opacity < 1 ? { opacity } : {}) });

/** A diamond (square turned 45 degrees) centred at cx, cy, s wide. */
const diamond = (cx: number, cy: number, s: number, fill: string, opacity = 1): RecipeLayer => ({
  shape: "rect", box: [cx - s / 2, cy - (s * 0.8) / 2, s, s * 0.8], rotation: 45, fill, ...(opacity < 1 ? { opacity } : {}),
});

// O029: the blanket's top is a kilim tooth border: square diamonds 0.2 across, centred on the axis, peaks at y 0.62 and
// valleys at y 0.70, so its upper halves stand as teeth and the lower halves sink into the terracotta field.
const TOOTH = { w: 0.2, peak: 0.62, valley: 0.7 };
const TEETH = [0.1, 0.3, 0.5, 0.7, 0.9];
const GUL = [0.3, 0.5, 0.7]; // the outer teeth are mostly under the armhole cut

/** The y of the tooth border at x. */
const toothTop = (x: number) => {
  const d = Math.min(...TEETH.map((c) => Math.abs(x - c)));
  return TOOTH.peak + ((TOOTH.valley - TOOTH.peak) * d) / (TOOTH.w / 2);
};

/** The zigzag of the tooth border lifted by dy, as thin 45-degree lines. */
function toothEcho(dy: number, fill: string): RecipeLayer[] {
  const len = Math.hypot(TOOTH.w / 2, ((TOOTH.valley - TOOTH.peak) * 125) / 100) + LH;
  const my = (TOOTH.peak + TOOTH.valley) / 2 - dy;
  return TEETH.flatMap((c) => [-1, 1].map((side): RecipeLayer => {
    const mx = c + (side * TOOTH.w) / 4;
    return { shape: "rect", box: [mx - len / 2, my - LH / 2, len, LH], rotation: side * 45, fill };
  }));
}

const IVORY = "#f6efe1";
const TERRA = "#b8462a";
const SAFFRON = "#e2a12e";
const UMBER = "#2b1810";
const MADDER = "#6e2616";

export const ORIGINALS_BATCH_7: OriginalDesign[] = [
  {
    // STY-015 A terracotta blanket rises from the hem behind a kilim tooth border: a row of big diamonds whose upper
    // halves stand as teeth, each carrying a saffron-and-madder gul; below them a madder band of tiled fair-isle lozenge
    // rows and a hem stitch chain. Two zigzag echo lines, halftone and weft-dash blocks lift off the border; a
    // diamond-stitch yoke, chest selvedge lines and stepped side brackets frame the ivory chest over a faint star
    // lattice and grunge (COMP-004, PAT-007, PAT-008, COL-020, UNQ-003).
    id: "O029",
    name: "Terracotta Gul Rampart",
    group: "Tribal & ornament",
    colors: [IVORY, TERRA, SAFFRON, UMBER],
    type: "college",
    layers: [
      // All-over ground: folk star lattice plus a breath of grunge.
      { pattern: "es-tx-star-lattice", ink: TERRA, opacity: 0.035, box: [0, 0, 1, 1] },
      // Transition: halftone mist rising off the blanket.
      { pattern: "es-tx-d106-dots", ink: TERRA, opacity: 0.2, box: [0, 0.44, 1, 0.28], fade: ["opacity", 270] },
      // Weft-dash blocks at the sides, fading upward.
      ...[0, 1, 2, 3, 4, 5].flatMap((i) => hLine(0.165, 0.235 - i * 0.008, 0.535 - i * 0.02, TERRA, [1, 0.8, 0.6, 0.42, 0.28, 0.16][i])),
      // Echo lines of the tooth border.
      ...toothEcho(0.024, SAFFRON),
      ...toothEcho(0.048, TERRA),
      // The blanket: a terracotta field under a row of tooth diamonds.
      { shape: "rect", box: [0, TOOTH.valley, 1, 1 - TOOTH.valley], fill: TERRA },
      ...TEETH.map((c) => diamond(c, TOOTH.valley, TOOTH.w / Math.SQRT2, TERRA)),
      // Woven wear over everything, strongest where it lands on the terracotta.
      { pattern: "es-tx-d017-grunge", ink: MADDER, opacity: 0.045, box: [0, 0, 1, 1] },
      // A gul in every tooth.
      ...GUL.map((c) => diamond(c, TOOTH.valley, 0.08, SAFFRON)),
      ...GUL.map((c) => diamond(c, TOOTH.valley, 0.05, MADDER)),
      ...GUL.map((c) => diamond(c, TOOTH.valley, 0.016, IVORY)),
      // Madder band with tiled fair-isle lozenge rows.
      { shape: "rect", box: [0, 0.775, 1, 0.16], fill: MADDER },
      { shape: "rect", box: [0, 0.765, 1, LH], fill: SAFFRON },
      { shape: "rect", box: [0, 0.941, 1, LH], fill: SAFFRON },
      ...[0, 0.25, 0.5, 0.75].map((x): RecipeLayer => ({ shape: "es-ref-006db", box: [x, 0.783, 0.25, 0.144], fill: "#f1d9a8" })),
      // Hem stitch chain, bookending the yoke chain.
      ...Array.from({ length: 19 }, (_, i) => diamond(0.05 + i * 0.05, 0.968, 0.016, SAFFRON)),
      // Frame: yoke rule with a diamond stitch chain, chest selvedge lines, stepped side brackets.
      ...hLine(0.04, 0.315, 0.072, TERRA),
      ...[0.07, 0.12, 0.17, 0.22, 0.27].flatMap((x) => mirrored(diamond(x, 0.09, 0.018, SAFFRON))),
      ...vLine(0.268, 0.072, toothTop(0.268) - 0.048, TERRA),
      ...vLine(0.283, 0.1, toothTop(0.283) - 0.024, SAFFRON, 1, 0.003),
      ...hLine(0.13, 0.172, 0.355, TERRA),
      ...vLine(0.17, 0.353, toothTop(0.17) - 0.048, TERRA),
      // Accents beside the number.
      ...mirrored(diamond(0.165, 0.41, 0.032, SAFFRON)),
      ...mirrored(diamond(0.165, 0.378, 0.015, TERRA)),
      ...mirrored(diamond(0.165, 0.442, 0.015, TERRA)),
    ],
  },
];
