import type { OriginalDesign } from "./esportsOriginals";
import type { RecipeLayer } from "./designTemplates";
import { bentPoly, gradientPen, pen, poly, type XY } from "./penKit";

/**
 * Original designs, batch 22 (2026-12-16): the second design planned from the Pinterest study (design-patterns.md).
 * Uniform type PE / school (clean, no grunge). Archetype "shoulder V" answered by a hem chevron (opposed shoulder and
 * hem graphics). Every band is a parallel copy of one V line, so the stripes stay evenly spaced.
 */

/* ---------- O059 Royal Crest Chevron ---------- */

const WHITE = "#ffffff";
const ROYAL = "#1d4ed8";
const NAVY = "#0b1f4d";
const GOLD = "#f2b705";

/** The band between two vertical offsets (a above b) of a V or Λ line across the panel: from beyond the left edge at
 * y = edge to the centre at y = tip and out beyond the right edge. Arms bow by `bow`. 6 points. */
function vBand(edge: number, tip: number, a: number, b: number, bow: number) {
  const L = -40, R = 840, C = 400;
  const ps: XY[] = [[L, edge + a], [C, tip + a], [R, edge + a], [R, edge + b], [C, tip + b], [L, edge + b]];
  return bentPoly(ps, [bow, bow, 0, -bow, -bow, 0]);
}

function royalCrestChevron(): RecipeLayer[] {
  // Shoulder chevron (Λ): from the collar (y 30) down to the underarms (y 170), so the bands sit above and beside
  // the name, never behind it.
  const V = (a: number, b: number) => vBand(170, 30, a, b, -10);
  // Hem chevron (Λ): edges at y 1000, tip at y 840: the V answered from below, pointing up.
  const A = (a: number, b: number) => vBand(1000, 840, a, b, -14);
  // A fade at the hem, solid royal at the bottom fading out by y 700.
  // The glow is a plain block; the gradient alone makes its top edge, so no hard line shows.
  const hemGlow = [poly([[-40, 600], [840, 600], [840, 1060], [-40, 1060]])];
  // Ghost echo: two wide chevrons behind the chest at very low opacity (texture-level, lettering stays clear).
  const ghost = [vBand(760, 520, 0, 70, -12), vBand(760, 520, 110, 150, -12)];
  return [
    // Ground: fine navy weave all over (tone on tone).
    { name: "Navy weave ground", pattern: "es-tx-d064-weave-a", ink: NAVY, opacity: 0.05, size: 0.3, box: [0, 0, 1, 1] },
    // Transition under the V: royal halftone, solid under the yoke, dissolving toward the chest.
    { name: "Royal halftone", pattern: "es-tx-d106-dots", ink: ROYAL, opacity: 0.3, size: 0.32, box: [0, 0.1, 1, 0.26], fade: ["opacity", 90] },
    pen("Ghost chevrons", ghost, { fill: ROYAL, opacity: 0.07 }),
    gradientPen("Royal hem glow", hemGlow, ROYAL, "#1d4ed800", 270, [400, 1000], [400, 690]),
    // Hem chevron, bottom up: navy block, gold band, royal band, navy pinline.
    pen("Navy hem chevron", [A(0, 200)], { fill: NAVY }),
    pen("Gold hem band", [A(-22, -8)], { fill: GOLD }),
    pen("Royal hem band", [A(-64, -30)], { fill: ROYAL }),
    pen("Navy hem pinline", [A(-76, -71)], { fill: NAVY }),
    // Shoulder V, top down: navy yoke, gold band, royal band, navy pinline.
    pen("Navy yoke", [V(-200, 0)], { fill: NAVY }),
    pen("Gold V band", [V(8, 22)], { fill: GOLD }),
    pen("Royal V band", [V(30, 64)], { fill: ROYAL }),
    pen("Navy V pinline", [V(71, 76)], { fill: NAVY }),
  ];
}

export const ORIGINALS_BATCH_22: OriginalDesign[] = [
  {
    id: "O059",
    name: "Royal Crest Chevron",
    group: "Original designs",
    colors: [WHITE, ROYAL, GOLD, NAVY],
    type: "classic",
    layers: royalCrestChevron(),
    madeFor: ["school", "fitness", "volleyball", "football", "events"],
  },
];
