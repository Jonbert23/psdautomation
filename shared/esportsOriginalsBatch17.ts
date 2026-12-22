import type { OriginalDesign } from "./esportsOriginals";
import type { RecipeLayer } from "./designTemplates";
import { mirrored } from "./originalLayers";
import { band, brush, leaf, map, placeArt, run, shape, solid, spine, stroke, through } from "./penArt";
import type { PenPath, Pt } from "./penPath";

/**
 * Original designs, batch 17 (2026-12-16): designs drawn with the Pen. Their artwork is Pen geometry (shared/penArt:
 * brush-tapered ribbons, even-width lines) placed as Pen shape layers, plus library patterns for texture. The owner
 * asked for a design "by just using the pentool and shape" and allowed the existing patterns and backgrounds.
 * Each has a record in docs/design-library/originals/O###.json.
 */

/** Panel space the art is drawn in: the body panel is 0.8 as wide as tall. */
const W = 800;
const H = 1000;

/** A Pen layer from art drawn in panel space. */
function pen(name: string, path: PenPath, fill: string, extra: Partial<RecipeLayer> = {}): RecipeLayer {
  const a = placeArt(path, W, H);
  if (!a) throw new Error(`empty pen art: ${name}`);
  return { name, path: a.d, box: a.box, fill, ...extra };
}
/** The same Pen layer and its mirror about the centre line (side pieces are drawn once, rule 10). */
const pair = (name: string, path: PenPath, fill: string, extra: Partial<RecipeLayer> = {}) =>
  mirrored(pen(name, path, fill, extra)).map((l, i) => ({ ...l, name: `${name} ${i ? "right" : "left"}` }));

const shift = (k: [number, number][], dx: number, dy: number): [number, number][] => k.map(([x, y]) => [x + dx, y + dy]);
const blade = (k: [number, number][], w: number, peak = 0.3) => stroke(spine(through(k)), leaf(w, peak, 0.8), 64);

/* ---------- O052 Cyan Crescent Surge ---------- */

const NAVY = "#0a1226";
const CYAN = "#22c3ee";
const ROYAL = "#1e3a8a";
const WHITE = "#ffffff";

// The hero: three blades fanning up out of the hem and sweeping to the sides (left side; mirrored), with a broad
// royal sweep behind them.
const BACK: [number, number][] = [[150, 1045], [60, 880], [40, 690], [85, 420]];
const B1: [number, number][] = [[250, 1045], [150, 900], [108, 720], [140, 500]];
const B2: [number, number][] = [[345, 1045], [262, 920], [214, 770], [222, 585]];
const B3: [number, number][] = [[425, 1045], [360, 950], [318, 860], [312, 755]];

/** A thin white highlight along a blade's inner edge, for a crisp rim. */
const rim = (k: [number, number][], w: number) => {
  const s = spine(through(k));
  const prof = leaf(w, 0.3, 0.8);
  const inner = map(s, (u) => prof(u) * 0.7);
  const t = (u: number) => w * 0.09 * Math.pow(Math.sin(Math.PI * u), 0.9);
  return solid(shape([run(48, (k2) => { const u = 0.08 + 0.84 * k2; const p = inner(u, -1); const n = s.normal(u); return { x: p.x - n.x * t(u), y: p.y - n.y * t(u) }; }), run(48, (k2) => { const u = 0.92 - 0.84 * k2; const p = inner(u, -1); const n = s.normal(u); return { x: p.x + n.x * t(u), y: p.y + n.y * t(u) }; })]));
};

function cyanCrescentSurge(): RecipeLayer[] {
  // Hem: one panel across the bottom, its top edge a shallow smooth arch, with a cyan line above it.
  const hem = solid(shape([[{ x: 0, y: H }, { x: 0, y: 952 }], run(24, (t) => ({ x: t * W, y: 952 + 34 * Math.sin(Math.PI * t) })), [{ x: W, y: 952 }, { x: W, y: H }]]));
  const hemLine = solid(shape([run(24, (t) => ({ x: t * W, y: 938 + 34 * Math.sin(Math.PI * t) })), run(24, (t) => ({ x: (1 - t) * W, y: 945 + 34 * Math.sin(Math.PI * (1 - t)) }))]));
  // Centre: two chevrons rising from the hem between the blade bases.
  const chevW = band([{ x: 352, y: 905 }, { x: 400, y: 946 }, { x: 448, y: 905 }], 9);
  const chevC = band([{ x: 360, y: 872 }, { x: 400, y: 906 }, { x: 440, y: 872 }], 6);

  // Transition: three bold brush slashes running up and out from above the inner blades toward the sides.
  const slashes: PenPath = (
    [
      [[362, 780], [326, 728], [290, 688], 22],
      [[374, 732], [342, 690], [310, 660], 17],
      [[382, 690], [356, 658], [330, 636], 12],
    ] as [[number, number], [number, number], [number, number], number][]
  ).map(([a, b, c, w]) => stroke(spine(through([a, b, c])), brush(w, 1.05), 40, 0.06));

  // Line frame: a cyan rail from the shoulder seam down the chest side to the blade tip, a white hairline inside it.
  const rail: Pt[] = [{ x: 300, y: 0 }, { x: 172, y: 112 }, { x: 172, y: 420 }, { x: 142, y: 478 }];
  const hair: Pt[] = [{ x: 334, y: 0 }, { x: 196, y: 121 }, { x: 196, y: 398 }];
  // Accents: two small chevrons under the shoulder, pointing down.
  const chevrons: PenPath = [0, 1].map((i) => band([{ x: 104, y: 196 + i * 30 }, { x: 124, y: 214 + i * 30 }, { x: 144, y: 196 + i * 30 }], 7));

  return [
    // Texture: a faint hex mesh all over, and a cyan halftone rising from the hem.
    { name: "White hex mesh", pattern: "es-tx-d009-hex", ink: WHITE, opacity: 0.06, box: [0, 0, 1, 1] },
    { name: "Cyan halftone rise", pattern: "es-tx-d106-dots", ink: CYAN, opacity: 0.34, box: [0, 0.45, 1, 0.55], fade: ["opacity", 270] },
    // Hero, back to front: royal sweep and shadows, cyan blades, white rims.
    ...pair("Royal side sweep", [blade(BACK, 150, 0.34)], ROYAL),
    ...pair("Royal blade shadows", [blade(shift(B1, 14, 18), 108), blade(shift(B2, 12, 16), 86), blade(shift(B3, 10, 14), 60, 0.35)], ROYAL),
    ...pair("Cyan blades", [blade(B1, 108), blade(B2, 86), blade(B3, 60, 0.35)], CYAN),
    ...pair("White blade rims", [rim(B1, 108), rim(B2, 86), rim(B3, 60)], WHITE, { opacity: 0.9 }),
    ...pair("Cyan speed slashes", slashes, CYAN),
    pen("Royal hem", [hem], ROYAL),
    pen("Cyan hem line", [hemLine], CYAN),
    pen("White hem chevron", [chevW], WHITE),
    pen("Cyan hem chevron", [chevC], CYAN),
    // Frame and accents.
    ...pair("Cyan frame rail", [band(rail, 6)], CYAN),
    ...pair("White frame hairline", [band(hair, 3)], WHITE, { opacity: 0.45 }),
    ...pair("Cyan shoulder chevrons", chevrons, CYAN),
  ];
}

export const ORIGINALS_BATCH_17: OriginalDesign[] = [
  {
    id: "O052",
    name: "Cyan Crescent Surge",
    group: "Blades & claws",
    colors: [NAVY, CYAN, ROYAL, WHITE],
    type: "angular",
    layers: cyanCrescentSurge(),
    madeFor: ["esports", "basketball", "volleyball", "football", "running-cycling"],
  },
];
