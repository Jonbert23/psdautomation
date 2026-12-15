import type { RecipeLayer } from "./designTemplates";
import type { OriginalDesign } from "./esportsOriginals";
import { mirrored } from "./originalLayers";

/** O030: a thin straight line from (x1, y1) to (x2, y2), panel fractions, as a rotated rect `t` (fraction of width) thick. */
function c_line(x1: number, y1: number, x2: number, y2: number, fill: string, t = 0.006, opacity?: number): RecipeLayer {
  const dx = (x2 - x1) * 100;
  const dy = (y2 - y1) * 125;
  const len = Math.hypot(dx, dy) / 100;
  const h = (t * 100) / 125;
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const rotation = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { shape: "rect", box: [cx - len / 2, cy - h / 2, len, h], fill, ...(rotation ? { rotation } : {}), ...(opacity !== undefined ? { opacity } : {}) };
}

/** O030: an outline ellipse (centre and radii as panel fractions), a line `t` (fraction of width) thick. */
function c_ring(cx: number, cy: number, rx: number, ry: number, colour: string, t = 0.006, opacity?: number): RecipeLayer {
  const sw = (t * 100) / Math.min(rx * 200, ry * 250);
  return { shape: "ellipse", box: [cx - rx, cy - ry, rx * 2, ry * 2], fill: "#00000000", stroke: [colour, sw], ...(opacity !== undefined ? { opacity } : {}) };
}

/** O030: a small diamond centred at (x, y), `d` wide. */
function c_diamond(x: number, y: number, d: number, fill: string): RecipeLayer {
  const a = d / Math.SQRT2;
  return { shape: "rect", box: [x - a / 2, y - (a * 0.8) / 2, a, a * 0.8], fill, rotation: 45 };
}

/** O030: a polyline through points, as line segments. */
function c_path(pts: [number, number][], fill: string, t: number, opacity?: number): RecipeLayer[] {
  const out: RecipeLayer[] = [];
  for (let i = 1; i < pts.length; i++) out.push(c_line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], fill, t, opacity));
  return out;
}

/** O030: vertical flutes (thin lines) every `gap` from x0 to x1, from y0 to y1. */
function c_flutes(x0: number, x1: number, y0: number, y1: number, gap: number, fill: string, t: number, opacity: number): RecipeLayer[] {
  const out: RecipeLayer[] = [];
  for (let x = x0; x <= x1 + 1e-6; x += gap) out.push(c_line(x, y0, x, y1, fill, t, opacity));
  return out;
}

/** O030: sunburst rays from (cx, cy) between radius r0 and an ellipse (rx, ry), angles in degrees above horizontal. */
function c_rays(cx: number, cy: number, r0: number, rx: number, ry: number, from: number, to: number, step: number, fill: string, t: number): RecipeLayer[] {
  const out: RecipeLayer[] = [];
  let k = 0;
  for (let a = from; a <= to + 1e-6; a += step, k++) {
    const r = (a * Math.PI) / 180;
    const c = Math.cos(r);
    const s = Math.sin(r);
    // the ray reaches the ellipse (in panel units) at scale f
    const ux = c * 100;
    const uy = s * 100;
    const f = 1 / Math.hypot(ux / (rx * 100), uy / (ry * 125));
    const x0 = cx + (c * r0 * 100) / 100;
    const y0 = cy - (s * r0 * 100) / 125;
    const x1 = cx + (ux * f) / 100;
    const y1 = cy - (uy * f) / 125;
    out.push(c_line(x0, y0, x1, y1, fill, t, k % 2 ? 0.45 : 0.85));
  }
  return out;
}

// O030 palette
const C_PLUM = "#251033";
const C_PLAT = "#d3dae4";
const C_AMET = "#7c4fa3";

// Stepped skyline (left half), from the edge to the centre.
const C_SKY: [number, number][] = [
  [0.1, 0.37], [0.205, 0.37], [0.205, 0.63], [0.29, 0.63], [0.29, 0.7], [0.37, 0.7], [0.37, 0.78], [0.5, 0.78],
];
// Inner echo of the skyline, 0.018 inside each step.
const C_SKY_IN: [number, number][] = [
  [0.1, 0.385], [0.187, 0.385], [0.187, 0.645], [0.272, 0.645], [0.272, 0.715], [0.352, 0.715], [0.352, 0.795], [0.5, 0.795],
];

/**
 * Original designs, batch 8 of the 2026-12-15 run (O028-O030), made with the originals process in
 * docs/design-library/README.md. Each has a record in docs/design-library/originals/O###.json.
 */
export const ORIGINALS_BATCH_8: OriginalDesign[] = [
  {
    // STY-017 art deco, line-only on deep plum: a platinum sunburst rises behind a stepped setback skyline that climbs
    // from a low centre (y 0.78) to tall spires at the sides (y 0.37), drawn as platinum outlines with an amethyst inner
    // echo and window pinstripes (UNQ-015, COMP-004); stepped deco yoke, x 0.27 pillars into the towers (COMP-001);
    // amethyst halftone and echo steps above the skyline, faint stepped maze all over (PAT-013, PAT-008); COL jewel
    // base with a cool metal accent.
    id: "O030",
    name: "Platinum Skyline Dawn",
    group: "Original designs",
    colors: [C_PLUM, C_PLAT, C_AMET, "#ffffff"],
    type: "classic",
    layers: [
      { shape: "rect", pattern: "es-tx-d106-dots", ink: C_AMET, opacity: 0.55, box: [0, 0.42, 1, 0.58], fade: ["opacity", 270] },
      // sunburst behind the skyline
      ...c_rays(0.5, 0.8, 0.12, 0.42, 0.175, 20, 160, 7, C_PLAT, 0.006),
      c_ring(0.5, 0.8, 0.075, 0.06, C_PLAT, 0.007),
      c_ring(0.5, 0.8, 0.1, 0.08, C_AMET, 0.004),
      // tower masks (base colour), then window pinstripes inside
      ...mirrored({ shape: "rect", box: [0, 0.37, 0.205, 0.63], fill: C_PLUM }),
      ...mirrored({ shape: "rect", box: [0.2, 0.63, 0.09, 0.37], fill: C_PLUM }),
      ...mirrored({ shape: "rect", box: [0.285, 0.7, 0.085, 0.3], fill: C_PLUM }),
      { shape: "rect", box: [0.365, 0.78, 0.27, 0.22], fill: C_PLUM },
      // fluted towers: dense platinum lines, brighter towards the sun
      ...c_flutes(0.145, 0.175, 0.405, 1.0, 0.015, C_PLAT, 0.0045, 0.35).flatMap((l) => mirrored(l)),
      ...c_flutes(0.205, 0.26, 0.665, 1.0, 0.0137, C_PLAT, 0.0045, 0.45).flatMap((l) => mirrored(l)),
      ...c_flutes(0.29, 0.34, 0.735, 1.0, 0.0125, C_PLAT, 0.0045, 0.55).flatMap((l) => mirrored(l)),
      ...c_flutes(0.37, 0.4875, 0.815, 1.0, 0.0125, C_PLAT, 0.0045, 0.7).flatMap((l) => mirrored(l)),
      c_line(0.5, 0.815, 0.5, 1.0, C_PLAT, 0.0045, 0.7),
      // faint stepped-maze texture over everything, masks included
      { pattern: "es-tx-d053-maze", ink: C_PLAT, opacity: 0.05, box: [0, 0, 1, 1] },
      // skyline outline and inner echo
      ...c_path(C_SKY, C_PLAT, 0.007).flatMap((l) => mirrored(l)),
      ...c_path(C_SKY_IN, C_AMET, 0.004).flatMap((l) => mirrored(l)),
      // deco cap-bar ladder between spire and pillar, brightening towards the skyline
      ...[0.43, 0.46, 0.49, 0.52, 0.55, 0.58].flatMap((y, i) => mirrored(c_line(0.215, y, 0.243, y, C_AMET, 0.005, 0.25 + i * 0.12))),
      // pillars from the yoke into the towers
      ...mirrored(c_line(0.255, 0.095, 0.255, 0.63, C_PLAT, 0.005)),
      ...mirrored(c_line(0.268, 0.105, 0.268, 0.6, C_AMET, 0.003)),
      // stepped deco yoke (double line)
      ...c_path([[0.0, 0.055], [0.17, 0.055], [0.17, 0.075], [0.33, 0.075], [0.33, 0.09], [0.5, 0.09]], C_PLAT, 0.005).flatMap((l) => mirrored(l)),
      ...c_path([[0.0, 0.04], [0.185, 0.04], [0.185, 0.06], [0.345, 0.06], [0.345, 0.075], [0.5, 0.075]], C_AMET, 0.003).flatMap((l) => mirrored(l)),
      // finials and accents
      ...mirrored(c_diamond(0.255, 0.095, 0.024, C_PLAT)),
      ...mirrored(c_diamond(0.1525, 0.37, 0.026, C_PLAT)),
      ...mirrored(c_line(0.1525, 0.3, 0.1525, 0.37, C_PLAT, 0.004)),
      ...mirrored(c_diamond(0.1525, 0.3, 0.014, C_PLAT)),
      ...mirrored(c_diamond(0.17, 0.055, 0.018, C_PLAT)),
      ...mirrored(c_diamond(0.33, 0.075, 0.018, C_PLAT)),
      c_diamond(0.5, 0.715, 0.022, C_PLAT),
      ...mirrored(c_diamond(0.205, 0.15, 0.016, C_PLAT)),
      ...mirrored(c_diamond(0.205, 0.18, 0.012, C_AMET)),
      ...mirrored(c_diamond(0.205, 0.205, 0.009, C_AMET)),
    ],
  },
];
