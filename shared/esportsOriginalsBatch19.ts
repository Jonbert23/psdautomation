import type { OriginalDesign } from "./esportsOriginals";
import type { RecipeLayer } from "./designTemplates";
import { gradientPen, pen, ribbon, sideOf, slash, yoke, yokeLine, type Cubic } from "./penKit";

/**
 * Original designs, batch 19 (2026-12-16): an original drawn with the Pen after the three measured recreations
 * (O053–O055), using what they taught: a ribbon sweep with even pinstripes (81), sharp slanted slashes with
 * horizontal cuts (82), gradient fades placed at exact points (82, 83) and an all-over line texture (83).
 * Every shape is drawn with as few Pen points as it needs (owner rule 32): a ribbon is four points with fitted
 * handles, a slash is four corners. Built with shared/penKit (skill: .claude/skills/pen-jersey-designs).
 */

/* ---------- O056 Emerald Arc Strike ---------- */

const DEEP = "#08301f";
const EMERALD = "#0f8a57";
const MINT = "#3fd394";
const GOLD = "#f4b41a";
const WHITE = "#ffffff";

function emeraldArcStrike(): RecipeLayer[] {
  // The sweep: one long curve from beyond the right shoulder down across the hem (normals point up-left).
  const S: Cubic = [[920, -40], [690, 250], [680, 700], [320, 1080]];
  // Emerald field below the sweep (same carried-past curve as the ribbons, so the gaps stay even).
  const field = sideOf(S, [[1100, 1300], [1100, -300]]);
  // Left slashes rising at 50 degrees out of the side edge (they start beyond it, rule 34), tips cut level (as in
  // 82), shorter toward the hem. The white slash is solid at the edge and fades out toward its tip.
  const goldSlashes = [slash(-60, 700, 370, 30), slash(-60, 780, 350, 30), slash(-60, 860, 350, 30), slash(-60, 940, 310, 30)];
  const whiteSlash = [slash(-60, 620, 470, 10)];
  return [
    // Texture: faint topographic lines all over, mint halftone rising at the lower left.
    { name: "Topo lines", pattern: "es-tx-d021-topo", ink: WHITE, opacity: 0.06, box: [0, 0, 1, 1] },
    { name: "Mint halftone", pattern: "es-tx-d106-dots", ink: MINT, opacity: 0.18, box: [0, 0.55, 0.6, 0.45], fade: ["opacity", 300] },
    pen("Emerald field", [field], { fill: EMERALD }),
    // Mint glow inside the field along the sweep, fading into the emerald (one shape, one gradient).
    gradientPen("Mint glow", [ribbon(S, -6, -150, -6, -190)], MINT, `${MINT}00`, 40, [640, 470], [760, 560]),
    // The ribbon group above the sweep: dark gap, gold ribbon, two white pinstripes.
    pen("Gold ribbon", [ribbon(S, 16, 58, 18, 72)], { fill: GOLD }),
    pen("White pinstripes", [ribbon(S, 74, 82, 90, 100), ribbon(S, 94, 99, 116, 123)], { fill: WHITE }),
    // A gold hairline further out, one even width: the line frame of the sweep.
    pen("Gold hairline", [ribbon(S, 112, 118, 140, 146)], { fill: GOLD }),
    pen("Dark yoke", [yoke(150, 110)], { fill: "#04160e" }),
    pen("Gold yoke line", [yokeLine(150, 110, 12)], { fill: GOLD }),
    pen("Gold slashes", goldSlashes, { fill: GOLD }),
    gradientPen("White slash", whiteSlash, WHITE, `${WHITE}00`, -50, [100, 430], [242, 260]),
  ];
}

export const ORIGINALS_BATCH_19: OriginalDesign[] = [
  {
    id: "O056",
    name: "Emerald Arc Strike",
    group: "Original designs",
    colors: [DEEP, GOLD, EMERALD, WHITE],
    type: "condensed",
    layers: emeraldArcStrike(),
    madeFor: ["basketball", "volleyball", "football", "running-cycling", "school", "events"],
  },
];
