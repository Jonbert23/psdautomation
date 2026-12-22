import type { OriginalDesign } from "./esportsOriginals";
import type { RecipeLayer } from "./designTemplates";
import { star } from "./basicShapes";
import { hole, placeArt, solid } from "./penArt";
import { pathBounds, type PenPath, type Pt } from "./penPath";
import { bezSub, regionPath, type Fit } from "./recreate";
import { FIT_81, FIT_82, FIT_83, LATTICE_81, WAVES_83 } from "./recreationFits";

/**
 * Original designs, batch 18 (2026-12-16): recreations of the owner's reference designs, rebuilt by measurement
 * (owner rule 17) with only the Pen, shapes, patterns and backgrounds (rule 31). Each colour edge was measured at
 * sub-pixel accuracy and fitted as Pen curves (scripts/library/recreate/fit.py -> shared/recreationFits.ts); fades
 * are one shape with a gradient (rule 7); stars are exact stars at their measured centre, size and turn.
 */

const W = 800;
const H = 1000;

function pen(name: string, path: PenPath, extra: Partial<RecipeLayer>): RecipeLayer {
  const a = placeArt(path, W, H);
  if (!a) throw new Error(`empty pen art: ${name}`);
  return { name, path: a.d, box: a.box, ...extra };
}
/** Fitted regions of one colour (optionally only some of them) as one Pen layer. */
const fitted = (fit: Fit, region: string, name: string, extra: Partial<RecipeLayer>, keep?: (r: { area: number; hole?: boolean }, i: number) => boolean) =>
  pen(name, regionPath(fit, region, keep), extra);

/** Reference pixels to panel units. */
const px = (rw: number, rh: number) => ([x, y]: [number, number]): Pt => ({ x: (x * W) / rw, y: (y * H) / rh });
const quad = (to: (p: [number, number]) => Pt, ps: [number, number][]) => solid({ closed: true, points: ps.map(to) });

/* ---------- O053 Crimson Dome Slash Rush (reference 82, 736 x 1056 px) ---------- */

function crimsonDomeSlash(): RecipeLayer[] {
  const RED = "#ac0b01";
  const NAVY = "#012754";
  const to = px(736, 1056);
  // The fading red band lies on the navy triangle's edge, from A (right edge) toward B (bottom edge), 43 px wide.
  const A: [number, number] = [736, 551];
  const B: [number, number] = [169, 1056];
  const L = Math.hypot(B[0] - A[0], B[1] - A[1]);
  const d = [(B[0] - A[0]) / L, (B[1] - A[1]) / L];
  const n = [-d[1], d[0]]; // toward the upper left
  const at = (t: number, s: number): [number, number] => [A[0] + d[0] * t + n[0] * s, A[1] + d[1] * t + n[1] * s];
  const band = (t0: number, t1: number) => quad(to, [at(t0, 0), at(t1, 0), at(t1, 43.3), at(t0, 43.3)]);
  // The small navy stroke: solid at its lower end, fading out toward the upper right.
  const u = [0.683, -0.73];
  const s0: [number, number] = [182, 688];
  const s1: [number, number] = [206, 697];
  const along = (p: [number, number], t: number): [number, number] => [p[0] + u[0] * t, p[1] + u[1] * t];
  const stroke = (t0: number, t1: number) => quad(to, [along(s0, t0), along(s1, t0), along(s1, t1), along(s0, t1)]);
  return [
    fitted(FIT_82, "red", "Red dome and slashes", { fill: RED }, (_, i) => i !== 4 && i !== 6),
    fitted(FIT_82, "navy", "Navy corner and stripe", { fill: NAVY }, (_, i) => i < 2),
    pen("Red band", [band(-80, 222)], { fill: RED }),
    pen("Red band fade", [band(218, 620)], { gradient: [`${RED}00`, RED, -37.8] }),
    pen("Navy stroke", [stroke(0, 87)], { fill: NAVY }),
    pen("Navy stroke fade", [stroke(83, 240)], { gradient: [NAVY, `${NAVY}00`, -43] }),
  ];
}

/* ---------- O054 Navy Star Ribbon Sweep (reference 81, 736 x 1003 px) ---------- */

/** The four stars on the red ribbon: centre, outer radius and turn as measured (panel units). */
const STARS_81 = [
  { cx: 674.45, cy: 578.14, R: 22.5, rot: 1.0385 },
  { cx: 614.41, cy: 674.45, R: 31, rot: 0.9599 },
  { cx: 553.94, cy: 768.71, R: 36.5, rot: 0.9425 },
  { cx: 484.41, cy: 861.41, R: 38, rot: 0.95 },
];

function navyStarRibbon(): RecipeLayer[] {
  return [
    // The reference's own star lattice, measured and drawn with the Pen (no library pattern matched it), then a
    // white cover with the field cut out, so the lines stay inside the field.
    pen("Star lattice", LATTICE_81.map((p) => { const s = { closed: true, points: p.pts.map(([x, y]) => ({ x, y })) }; return p.hole ? hole(s) : solid(s); }), { fill: "#e3e3e3" }),
    pen("Lattice cover", [solid({ closed: true, points: [{ x: -2, y: -2 }, { x: 802, y: -2 }, { x: 802, y: 1002 }, { x: -2, y: 1002 }] }), ...regionPath(FIT_81, "texture").map((s) => hole(s))], { fill: "#ffffff" }),
    fitted(FIT_81, "navy", "Navy ribbons", { fill: "#002c45" }),
    fitted(FIT_81, "red", "Red ribbon", { fill: "#fe0000" }, (r) => !r.hole),
    pen("White stars", STARS_81.map((s) => star(5, s.R, s.R * 0.42, s.rot, s.cx, s.cy)), { fill: "#ffffff" }),
  ];
}

/* ---------- O055 Azure Wave Volt (reference 83, 736 x 1064 px) ---------- */

/**
 * Where two measured points fall along a gradient across this path's box (the renderer spreads a gradient over the
 * box's extent along its angle): the span that puts the gradient's start colour at p0 and its end colour at p1.
 */
function spanFor(path: PenPath, angleDeg: number, p0: [number, number], p1: [number, number]): [number, number] {
  const b = pathBounds(path)!;
  const a = (angleDeg * Math.PI) / 180;
  const u = [Math.cos(a), Math.sin(a)];
  const len = Math.abs(b.w * u[0]) + Math.abs(b.h * u[1]);
  const t = ([x, y]: [number, number]) => ((x - (b.x + b.w / 2)) * u[0] + (y - (b.y + b.h / 2)) * u[1]) / len + 0.5;
  return [Math.round(t(p0) * 1e4) / 1e4, Math.round(t(p1) * 1e4) / 1e4];
}
function gradientPen(name: string, path: PenPath, from: string, to: string, angle: number, p0: [number, number], p1: [number, number]): RecipeLayer {
  return pen(name, path, { gradient: [from, to, angle, spanFor(path, angle, p0, p1)] });
}

function azureWaveVolt(): RecipeLayer[] {
  const WHITE = "#fdfdfd";
  const BLUE = "#0aa0ed";
  const big = (r: { area: number }) => r.area >= 200;
  // The wave lines: each measured line as one even band with few Pen points (both edges fitted as curves,
  // waves.py); the right half is the mirror image, as in the reference.
  const waves: PenPath = [];
  for (const bz of WAVES_83.bands as number[][][]) {
    waves.push(solid(bezSub(bz)));
    const m = 2 * WAVES_83.half;
    waves.push(solid(bezSub(bz.map((e) => e.map((v, j) => (j % 2 === 0 ? m - v : v))))));
  }
  const tl = regionPath(FIT_83, "fadeTL"), bl = regionPath(FIT_83, "fadeBL");
  return [
    pen("Wave lines", waves, { fill: "#3fb7f5" }),
    // White swooshes fitted together with the fades they run into, so only real edges carry Pen points; the fades
    // and the band lie over them.
    fitted(FIT_83, "white", "White swooshes", { fill: WHITE }),
    // Measured fades (plane fit over the fade's pixels): white at the first point, blue at the second. Opaque, with the
    // plain blue beside them: in the reference these swooshes lie over the waves.
    gradientPen("Upper fade", tl, WHITE, BLUE, 33.1, [105.7, 68.9], [308.5, 201.1]),
    gradientPen("Lower fade", bl, WHITE, BLUE, -33.1, [105.7, 931.1], [308.5, 798.9]),
    // One band: translucent where it crosses the blue at the top, solid yellow from its measured end point down.
    gradientPen("Yellow band", regionPath(FIT_83, "band"), "#c9e27a00", "#fff100", 90, [0, 205], [0, 705]),
    fitted(FIT_83, "light", "Light blue swooshes", { fill: "#68c5e7" }, (r, i) => big(r) && i !== 2 && i !== 4 && i !== 9),
  ];
}

export const ORIGINALS_BATCH_18: OriginalDesign[] = [
  {
    id: "O053",
    name: "Crimson Dome Slash Rush",
    group: "Original designs",
    colors: ["#ffffff", "#ac0b01", "#012754", "#012754"],
    type: "condensed",
    layers: crimsonDomeSlash(),
    madeFor: ["basketball", "volleyball", "football", "running-cycling", "school", "events"],
  },
  {
    id: "O054",
    name: "Navy Star Ribbon Sweep",
    group: "Original designs",
    colors: ["#ffffff", "#fe0000", "#002c45", "#002c45"],
    type: "classic",
    layers: navyStarRibbon(),
    madeFor: ["basketball", "volleyball", "football", "running-cycling", "school", "events"],
  },
  {
    id: "O055",
    name: "Azure Wave Volt",
    group: "Original designs",
    colors: ["#0aa0ed", "#fff100", "#fdfdfd", "#0b2a4a"],
    type: "wide",
    layers: azureWaveVolt(),
    madeFor: ["volleyball", "basketball", "running-cycling", "football", "school", "events"],
  },
];
