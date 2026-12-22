import type { OriginalDesign } from "./esportsOriginals";
import type { RecipeLayer } from "./designTemplates";
import { mirrored } from "./originalLayers";

/**
 * Original designs, batch 16 of the 2026-12-16 run (O050-O051; O052-O053 dropped when the owner asked for 5), made with the originals process in
 * docs/design-library/README.md. Each has a record in docs/design-library/originals/O###.json.
 */

/** A thin line from (x1, y1) to (x2, y2) in panel fractions, one even width (t, as a fraction of the panel height). */
function line(x1: number, y1: number, x2: number, y2: number, fill: string, t = 0.005, opacity?: number): RecipeLayer {
  const dx = (x2 - x1) * 100;
  const dy = (y2 - y1) * 125;
  const len = Math.hypot(dx, dy) / 100;
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const rotation = Math.round(((Math.atan2(dy, dx) * 180) / Math.PI) * 100) / 100;
  return {
    shape: "rect",
    box: [cx - len / 2, cy - t / 2, len, t],
    fill,
    ...(rotation ? { rotation } : {}),
    ...(opacity !== undefined ? { opacity } : {}),
  };
}

/** The same line and its mirror about x 0.5. */
function lines(x1: number, y1: number, x2: number, y2: number, fill: string, t = 0.005, opacity?: number): RecipeLayer[] {
  return [line(x1, y1, x2, y2, fill, t, opacity), line(1 - x1, y1, 1 - x2, y2, fill, t, opacity)];
}

/** A vertical rail at x from y1 to y2 and its mirror (width w as a fraction of the panel width). */
function rails(x: number, y1: number, y2: number, fill: string, w = 0.00625, opacity?: number): RecipeLayer[] {
  const o = opacity !== undefined ? { opacity } : {};
  return [
    { shape: "rect", box: [x - w / 2, y1, w, y2 - y1], fill, ...o },
    { shape: "rect", box: [1 - x - w / 2, y1, w, y2 - y1], fill, ...o },
  ];
}

/** A dot (circle) of diameter d (fraction of the panel width) centred at (x, y). */
function dot(x: number, y: number, d: number, fill: string): RecipeLayer {
  return { shape: "ellipse", box: [x - d / 2, y - (d * 0.8) / 2, d, d * 0.8], fill };
}

/** A ring (stroked circle) of diameter d centred at (x, y). */
function ring(x: number, y: number, d: number, stroke: string, t = 0.004): RecipeLayer {
  return { shape: "ellipse", box: [x - d / 2, y - (d * 0.8) / 2, d, d * 0.8], fill: "#00000000", stroke: [stroke, t] };
}

/** A square diamond of width d centred at (x, y). */
function diamond(x: number, y: number, d: number, fill: string): RecipeLayer {
  return { shape: "rect", box: [x - d / 2, y - (d * 0.8) / 2, d, d * 0.8], fill, rotation: 45 };
}

/** A big stroked ellipse: an arc across the panel. */
function arc(box: [number, number, number, number], stroke: string, t = 0.005, opacity?: number): RecipeLayer {
  return { shape: "ellipse", box, fill: "#00000000", stroke: [stroke, t], ...(opacity !== undefined ? { opacity } : {}) };
}

// ---------------------------------------------------------------------------------------------------------------
// O050 Teal Breaker Shoreline (fishing & outdoor)
const SAND = "#f2ede1";
const TEAL = "#0f6b72";
const TEAL_LT = "#4f9ea3";
const CORAL = "#ef6a43";
const NAVY = "#13293d";
const WAVE = "es-ref-049";
const WAVE_L: [number, number, number, number] = [0.11, 0.575, 0.56, 0.46];
const WAVE_R: [number, number, number, number] = [0.33, 0.575, 0.56, 0.46];

// O051 Lime Ladder Gauntlet (esports)
const ONYX = "#0b0e0c";
const LIME = "#b6f03c";
const MOSS = "#3f6a14";
const WHITE = "#ffffff";

/** O051: a chevron ladder (R138's dissolve) on a side pillar: V notches whose bars thin out upward. */
function ladder(x: number, w: number, yBottom: number, steps: number, pitch: number, fill: string): RecipeLayer[] {
  const out: RecipeLayer[] = [];
  for (let i = 0; i < steps; i++) {
    const y = yBottom - i * pitch;
    const t = 0.016 * (1 - i / steps) + 0.004;
    out.push(...[line(x, y - 0.018, x + w / 2, y, fill, t), line(x + w / 2, y, x + w, y - 0.018, fill, t)]);
  }
  return out;
}

export const ORIGINALS_BATCH_16: OriginalDesign[] = [
  {
    // STY-021 flat illustrated accent for fishing and outdoor kits: a flat teal great-wave hem (es-ref-049) turned
    // into a mirrored pair whose big curls break at the sides, on a coral offset rim, with a sand contour line inside
    // as the flat gloss and the owner's koru swirl repeat as the water's grain; topo map all over, teal halftone spray
    // and ripple lines above the waves, arc yoke, rails ending in float rings, stepped brackets
    // (COMP-004, COMP-001, PAT-008, PAT-010, COL-001, UNQ-006).
    id: "O050",
    name: "Teal Breaker Shoreline",
    group: "Waves & flow",
    colors: [SAND, TEAL, CORAL, NAVY],
    type: "wide",
    madeFor: ["fishing-outdoor"],
    layers: [
      // All-over texture: a faint topographic map.
      { pattern: "es-tx-d021-topo", ink: TEAL, opacity: 0.05 },
      // Spray: teal halftone rising above the waves.
      { pattern: "es-tx-d106-dots", ink: TEAL, opacity: 0.22, box: [0, 0.5, 1, 0.5], fade: ["opacity", 270] },
      // Ripple lines at the sides, shorter and fainter going up.
      ...lines(0.14, 0.555, 0.215, 0.555, TEAL, 0.005, 0.9),
      ...lines(0.14, 0.53, 0.2, 0.53, TEAL, 0.005, 0.7),
      ...lines(0.14, 0.505, 0.185, 0.505, TEAL, 0.005, 0.5),
      ...lines(0.14, 0.48, 0.17, 0.48, TEAL, 0.005, 0.32),
      // Frame: double arc yoke, chest rails with float rings, stepped side brackets.
      arc([-0.45, 0.06, 1.9, 1.6], TEAL, 0.005),
      arc([-0.45, 0.078, 1.9, 1.6], CORAL, 0.003),
      ...rails(0.255, 0.115, 0.585, TEAL),
      ring(0.255, 0.6, 0.026, TEAL, 0.005),
      ring(0.745, 0.6, 0.026, TEAL, 0.005),
      ...lines(0.135, 0.33, 0.185, 0.39, TEAL),
      ...rails(0.185, 0.39, 0.5, TEAL),
      // Hero: coral rim under the teal waves.
      { shape: WAVE, box: [WAVE_L[0], WAVE_L[1] - 0.022, WAVE_L[2], WAVE_L[3]], fill: CORAL, flip: true },
      { shape: WAVE, box: [WAVE_R[0], WAVE_R[1] - 0.022, WAVE_R[2], WAVE_R[3]], fill: CORAL },
      // Deep water: a teal hem band under the centre hides the small curls' coral rims.
      { shape: "rect", box: [0.25, 0.83, 0.5, 0.17], fill: TEAL },
      { shape: WAVE, box: WAVE_L, fill: TEAL, flip: true },
      { shape: WAVE, box: WAVE_R, fill: TEAL },
      // Water grain: the owner's koru swirl repeat, lighter teal, inside the waves.
      { shape: WAVE, box: WAVE_L, flip: true, pattern: "es-up-p-mxoiixxu-i6rv11", ink: TEAL_LT, opacity: 0.35, size: 0.07 },
      { shape: WAVE, box: WAVE_R, pattern: "es-up-p-mxoiixxu-i6rv11", ink: TEAL_LT, opacity: 0.35, size: 0.07 },
      // Flat gloss: sand foam dashes on the water, coral double line at the hem.
      ...lines(0.4, 0.865, 0.47, 0.865, SAND, 0.006),
      ...lines(0.3, 0.9, 0.36, 0.9, SAND, 0.006),
      ...lines(0.44, 0.92, 0.48, 0.92, SAND, 0.006),
      { shape: "rect", box: [0, 0.955, 1, 0.008], fill: CORAL },
      { shape: "rect", box: [0, 0.972, 1, 0.004], fill: CORAL },
      // Accents: rising bubble rings beside the number, coral diamonds at the shoulders.
      ring(0.2, 0.42, 0.022, TEAL),
      ring(0.188, 0.385, 0.015, TEAL),
      ring(0.198, 0.357, 0.01, TEAL),
      ring(0.8, 0.42, 0.022, TEAL),
      ring(0.812, 0.385, 0.015, TEAL),
      ring(0.802, 0.357, 0.01, TEAL),
      diamond(0.12, 0.2, 0.02, CORAL),
      diamond(0.88, 0.2, 0.02, CORAL),
    ],
  },
  {
    // STY-001 aggressive blade frame on onyx hex mesh: lime hem blades (es-ref-113) on a moss offset shadow; behind
    // them side pillars dissolve upward as chevron ladders (R138's notch fade moved from the centre to the sides);
    // the owner's long teal blade lines (upload) recoloured as the white needle frame; HUD rails with a gap, V yoke
    // (COMP-004, COMP-001, PAT-002, COL-001, UNQ-010).
    id: "O051",
    name: "Lime Ladder Gauntlet",
    group: "Blades & claws",
    colors: [ONYX, LIME, MOSS, WHITE],
    type: "angular",
    madeFor: ["esports"],
    layers: [
      { pattern: "es-tx-d113-hex", ink: WHITE, opacity: 0.045 },
      // Lime glow rising from the hem.
      { pattern: "es-tx-d106-dots", ink: LIME, opacity: 0.16, box: [0, 0.62, 1, 0.38], fade: ["opacity", 270] },
      // Transition: side pillars dissolving upward into chevron ladders.
      ...ladder(0.15, 0.07, 0.86, 9, 0.034, MOSS),
      ...ladder(0.78, 0.07, 0.86, 9, 0.034, MOSS),
      // Grit: the owner's scratch grunge, lime and faint.
      { shape: "es-up-b-mxoim248-yfdi9c", box: [0, 0, 1, 1], fill: LIME, opacity: 0.07 },
      // Needle frame: white stepped brackets down from the armholes.
      ...lines(0.135, 0.33, 0.19, 0.4, WHITE, 0.005, 0.7),
      ...rails(0.19, 0.4, 0.62, WHITE, 0.00625, 0.7),
      // Frame: V yoke, HUD rails broken by a gap.
      ...lines(0.0, 0.03, 0.5, 0.098, LIME, 0.005),
      ...rails(0.255, 0.11, 0.3, LIME),
      ...rails(0.255, 0.33, 0.6, LIME, 0.00625, 0.45),
      // Hero: lime blades rising from the hem on a moss shadow.
      ...mirrored({ shape: "es-ref-113", box: [0.075, 0.575, 0.36, 0.45], fill: MOSS }),
      ...mirrored({ shape: "es-ref-113", box: [0.06, 0.56, 0.36, 0.45], fill: LIME }),
      ...mirrored({ shape: "es-ref-113", box: [0.06, 0.56, 0.36, 0.45], pattern: "es-tx-d113-hex", ink: MOSS, opacity: 0.35 }),
      // Accents: white diamonds at the shoulders, chevron trio at the hem centre.
      diamond(0.115, 0.19, 0.02, WHITE),
      diamond(0.885, 0.19, 0.02, WHITE),
      dot(0.15, 0.225, 0.009, LIME),
      dot(0.85, 0.225, 0.009, LIME),
      ...lines(0.46, 0.86, 0.5, 0.835, LIME, 0.008),
      ...lines(0.46, 0.89, 0.5, 0.865, LIME, 0.006),
      ...lines(0.46, 0.92, 0.5, 0.895, LIME, 0.004),
    ],
  },
];
