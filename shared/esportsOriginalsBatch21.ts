import type { OriginalDesign } from "./esportsOriginals";
import type { RecipeLayer } from "./designTemplates";
import { bentPoly, mirrorX, moved, pen, shards, yoke, yokeLine, type XY } from "./penKit";
import type { PenSub } from "./penPath";

/**
 * Original designs, batch 21 (2026-12-16): the first design after the study of ~140 professional sublimation
 * designs (skill pen-jersey-designs, design-patterns.md). Archetype "side flames"; motion up and inward; a full-body
 * tonal ground; three tones on the hero (shadow, rim, body); tips break into shards; halftone dissolves up from the
 * hem; the chest is the vase-shaped space the flames leave.
 */

/* ---------- O058 Crimson Shard Rise ---------- */

const WHITE = "#ffffff";
const CRIMSON = "#c8102e";
const RIM = "#ff5a6e";
const CHARCOAL = "#1f2328";

function crimsonShardRise(): RecipeLayer[] {
  // Left flame panel: rises out of the hem and the side seam with three tongues leaning inward, tips stepping
  // up toward the shoulder; the tongues stay outside the number zone (x < 230 above y 650).
  const corners: XY[] = [[-60, 1080], [300, 1080], [292, 660], [205, 785], [226, 470], [140, 615], [178, 300], [80, 452], [-60, 200]];
  const bends = [0, 34, -16, 38, -16, 36, -14, 22, 0];
  const flame = bentPoly(corners, bends);
  const both = (s: PenSub) => [s, mirrorX(s)];
  // Shards breaking off each tip, flying on up and inward, smaller as they go.
  const tips: [XY, number, number, number][] = [
    [[178, 300], 58, 6, 34],
    [[226, 470], 88, 5, 28],
    [[292, 660], 96, 4, 26],
  ];
  const shardSet = tips.flatMap(([t, dir, n, size], i) => shards(t, dir, n, size, 16, i ? 14 : 30, 11 + i * 7, 0.2));
  // A darker second set of flames inside each crimson body, lower and further out: flame within flame, for depth.
  const inner = moved(flame, -70, 170);
  return [
    // Ground: a light charcoal hex all over (tone on tone).
    { name: "Charcoal hex ground", pattern: "es-tx-d024-hex", ink: CHARCOAL, opacity: 0.07, box: [0, 0, 1, 1] },
    // Halftone dissolving up from the hem between the flames.
    { name: "Crimson halftone rise", pattern: "es-tx-d106-dots", ink: CRIMSON, opacity: 0.75, size: 0.55, box: [0.25, 0.76, 0.5, 0.24], fade: ["opacity", 270] },
    // Hero, back to front: charcoal shadow offset, light-red rim, crimson body (three tones).
    pen("Flame shadows", both(moved(flame, 14, 12)), { fill: CHARCOAL }),
    pen("Flame rims", both(flame), { fill: RIM }),
    pen("Crimson flames", both(moved(flame, -6, 6)), { fill: CRIMSON }),
    pen("Inner flame rims", both(moved(inner, 4, -4)), { fill: RIM, opacity: 0.6 }),
    pen("Inner flames", both(inner), { fill: "#8e0a20" }),
    pen("Shards", shardSet.flatMap(both), { fill: CRIMSON }),
    // Frame: charcoal yoke with a crimson arch line.
    pen("Charcoal yoke", [yoke(125, 85)], { fill: CHARCOAL }),
    pen("Crimson yoke line", [yokeLine(125, 85, 8)], { fill: CRIMSON }),
  ];
}

export const ORIGINALS_BATCH_21: OriginalDesign[] = [
  {
    id: "O058",
    name: "Crimson Shard Rise",
    group: "Original designs",
    colors: [WHITE, CRIMSON, CHARCOAL, CHARCOAL],
    type: "condensed",
    layers: crimsonShardRise(),
    madeFor: ["volleyball", "basketball", "football", "esports", "school", "events"],
  },
];
