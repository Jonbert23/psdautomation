import type { OriginalDesign } from "./esportsOriginals";
import type { RecipeLayer } from "./designTemplates";
import { gradientPen, pen, ribbon, sideOf, slash, spike, yoke, yokeLine, type Cubic, type XY } from "./penKit";

/**
 * Original designs, batch 20 (2026-12-16): a Pen-kit original (skill: .claude/skills/pen-jersey-designs). Light base
 * for contrast with O056; one arch spine carries the hero, accents grow out of the side seams, every ribbon crosses
 * both seams (owner rules 32–34).
 */

/* ---------- O057 Violet Ember Arc ---------- */

const ICE = "#f2f4f8";
const PURPLE = "#4b1fa8";
const EMBER = "#ff6a13";
const CHARCOAL = "#1c1a2b";

function violetEmberArc(): RecipeLayer[] {
  // The arch: from beyond the left seam low on the body, peaking under the number, out beyond the right seam.
  // Travelling left to right, positive offsets go down (into the dome), negative ones up.
  const A: Cubic = [[-120, 930], [240, 620], [560, 620], [920, 930]];
  const dome = sideOf(A, [[1100, 1300], [-300, 1300]]);
  // Flame spikes rising out of the dome at both sides, through the ribbons, into the space beside the number: three
  // separate spikes with gaps (overlapping ones of one colour merge into a slab), the outer one running through the
  // seam. Bases are buried in the dome, so they grow from it (rule 34). Right side mirrors the left.
  const L: [XY, XY, XY][] = [[[40, 920], [172, 920], [150, 400]], [[196, 920], [278, 920], [206, 530]], [[298, 920], [356, 920], [266, 705]]];
  const mirror = ([x, y]: XY): XY => [800 - x, y];
  const spikes = [...L.map(([a, b, c]) => spike(a, b, c, 16)), ...L.map(([a, b, c]) => spike(mirror(b), mirror(a), mirror(c), 16))];
  // One thin ember slash out of the left seam above the spikes, solid there, fading toward its tip.
  const emberSlash = [slash(-80, 340, 360, 14, 22)];
  return [
    // Texture: faint charcoal hex mesh all over.
    { name: "Charcoal hex mesh", pattern: "es-tx-d009-hex", ink: CHARCOAL, opacity: 0.05, box: [0, 0, 1, 1] },
    pen("Purple dome and spikes", [dome, ...spikes], { fill: PURPLE }),
    // Violet glow inside the dome along its arch, fading down into the purple.
    gradientPen("Violet glow", [ribbon(A, 4, 120, 4, 120)], "#9b7bff", "#9b7bff00", 90, [400, 700], [400, 800]),
    // The ribbon group above the arch: ice gap, ember band, two charcoal pinstripes, ember hairline.
    pen("Ember band", [ribbon(A, -14, -44, -14, -44)], { fill: EMBER }),
    pen("Charcoal pinstripes", [ribbon(A, -52, -58, -52, -58), ribbon(A, -64, -68, -64, -68)], { fill: CHARCOAL }),
    pen("Ember hairline", [ribbon(A, -80, -84, -80, -84)], { fill: EMBER }),
    gradientPen("Ember slash", emberSlash, EMBER, `${EMBER}00`, -22, [100, 268], [254, 205]),
    pen("Charcoal yoke", [yoke(140, 100)], { fill: CHARCOAL }),
    pen("Ember yoke line", [yokeLine(140, 100, 10)], { fill: EMBER }),
  ];
}

export const ORIGINALS_BATCH_20: OriginalDesign[] = [
  {
    id: "O057",
    name: "Violet Ember Arc",
    group: "Original designs",
    colors: [ICE, EMBER, PURPLE, CHARCOAL],
    type: "condensed",
    layers: violetEmberArc(),
    madeFor: ["basketball", "volleyball", "football", "running-cycling", "school", "events"],
  },
];
