import type { RecipeLayer } from "./designTemplates";
import type { OriginalDesign } from "./esportsOriginals";
import { mirrored } from "./originalLayers";

/** O032: a thin straight line from (x1, y1) to (x2, y2), panel fractions, as a rotated rect `t` (fraction of width) thick. */
function v_line(x1: number, y1: number, x2: number, y2: number, fill: string, t = 0.006, opacity?: number): RecipeLayer {
  const dx = (x2 - x1) * 100;
  const dy = (y2 - y1) * 125;
  const len = Math.hypot(dx, dy) / 100;
  const h = (t * 100) / 125;
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const rotation = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { shape: "rect", box: [cx - len / 2, cy - h / 2, len, h], fill, ...(rotation ? { rotation } : {}), ...(opacity !== undefined ? { opacity } : {}) };
}

/**
 * O032: a flat plate whose one long edge runs from (x1, y1) to (x2, y2) and which reaches `depth` (fraction of width)
 * away from it, below the edge when `below`, else above. A rotated rect, so its corners stay exact.
 */
function v_plate(x1: number, y1: number, x2: number, y2: number, depth: number, below: boolean, extra: Partial<RecipeLayer>): RecipeLayer {
  const ax = x1 * 100, ay = y1 * 125, bx = x2 * 100, by = y2 * 125;
  const dx = bx - ax, dy = by - ay;
  const len = Math.hypot(dx, dy);
  // unit normal pointing down (positive y) in panel units
  let nx = -dy / len, ny = dx / len;
  if (ny < 0) { nx = -nx; ny = -ny; }
  const s = below ? 1 : -1;
  const d = depth * 100;
  const cx = (ax + bx) / 2 + (s * nx * d) / 2;
  const cy = (ay + by) / 2 + (s * ny * d) / 2;
  const rotation = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { shape: "rect", box: [cx / 100 - len / 200, cy / 125 - d / 250, len / 100, d / 125], rotation, ...extra };
}

/** O032: a small diamond centred at (x, y), `d` wide. */
function v_diamond(x: number, y: number, d: number, fill: string): RecipeLayer {
  const a = d / Math.SQRT2;
  return { shape: "rect", box: [x - a / 2, y - (a * 0.8) / 2, a, a * 0.8], fill, rotation: 45 };
}

/** O032: a polyline through points, as line segments. */
function v_path(pts: [number, number][], fill: string, t: number, opacity?: number): RecipeLayer[] {
  const out: RecipeLayer[] = [];
  for (let i = 1; i < pts.length; i++) out.push(v_line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], fill, t, opacity));
  return out;
}

// O032 palette: gunmetal base, steel plates, hazard yellow trim, white lettering.
const V_GUN = "#1d2226";
const V_STEEL = "#4a545d";
const V_HAZ = "#ffd60a";
// Chevron echoes in the centre lane, steel stepping down towards the base.
const V_CHEV = ["#434c54", "#363e45", "#2b3237"];

// The vent trim (upload element) is placed in this box; the plates follow its blade line.
const V_TRIM: [number, number, number, number] = [0, 0.4, 1, 0.62];
// Hero plate edge, a gap under the trim's blade: (0, 0.43) to (0.295, 0.688), slope shared with the shoulder plates.
const V_K = (0.688 - 0.43) / 0.295;
// The trim blade's upper edge: (0, 0.40) to (0.332, 0.648).
const V_U = 0.248 / 0.332;
const V_GAP = 0.014;

/**
 * Original designs, batch 10 of the 2026-12-15 run (O031-O033), made with the originals process in
 * docs/design-library/README.md. Each has a record in docs/design-library/originals/O###.json.
 */
export const ORIGINALS_BATCH_10: OriginalDesign[] = [
  {
    // STY-003 armour on gunmetal: two big steel hip plates rise from the hem to y 0.43 at the sides under a hazard
    // blade trim with vents (owner upload element), mirrored by steel shoulder plates on the same slope (COMP single
    // shared angle); R127 twill inside the plates, R126 scratches over the body (PAT-007); stepped side brackets and
    // chest verticals into the plates (COMP-001), echo lines and halftone above the plate edge (PAT-008).
    id: "O032",
    name: "Gunmetal Vent Vanguard",
    group: "Yokes & armour",
    colors: [V_GUN, V_HAZ, V_STEEL, "#ffffff"],
    type: "military",
    layers: [
      // all-over scratches (R126 upload background), tone-on-tone
      { shape: "es-up-b-mxob5erw-7b8q39", box: [0, 0, 1, 1], fill: "#3b444c", opacity: 0.6 },
      // halftone above the hip plates
      { shape: "rect", pattern: "es-tx-d106-dots", ink: V_HAZ, opacity: 0.2, box: [0, 0.42, 1, 0.58], fade: ["opacity", 270] },
      // chevron echoes inside the centre lane, above the trim's V
      // (solid steps from steel towards the base, so the arms join without an opacity seam; a diamond fills each apex)
      ...V_CHEV.flatMap((c, i) => [
        ...mirrored(v_line(0.345, 0.4 + 0.768 * 0.62 - (i + 1) * 0.045, 0.5, 0.4 + 0.946 * 0.62 - (i + 1) * 0.045, c, 0.012)),
        v_diamond(0.5, 0.4 + 0.946 * 0.62 - (i + 1) * 0.045, 0.016, c),
      ]),
      // steel plates: hip plates under the blade, shoulder plates on the mirrored slope
      ...mirrored(v_plate(-0.05, 0.43 - 0.05 * V_K, 0.295, 0.688, 0.9, true, { fill: V_STEEL })),
      ...mirrored({ shape: "rect", box: [0, 0.688, 0.295, 0.312], fill: V_STEEL }),
      ...mirrored(v_plate(-0.05, 0.26 + 0.05 * V_K, 0.31, 0.26 - 0.31 * V_K, 0.5, false, { fill: V_STEEL })),
      // twill inside the plates (R127 upload pattern)
      ...mirrored({ shape: "rect", box: [0, 0.4, 0.295, 0.6], pattern: "es-up-p-mxob4lpk-aee6lk", ink: V_GUN, opacity: 0.45, size: 0.025 }),
      ...mirrored(v_plate(-0.05, 0.26 + 0.05 * V_K, 0.31, 0.26 - 0.31 * V_K, 0.5, false, { pattern: "es-up-p-mxob4lpk-aee6lk", ink: V_GUN, opacity: 0.45, size: 0.025 })),
      // echo lines above the blade, fading upward (a speed-line block between the side and the chest vertical)
      ...[1, 2, 3, 4].flatMap((k) => mirrored(v_line(0, 0.4 - k * 0.024, 0.27, 0.4 + 0.27 * V_U - k * 0.024, V_HAZ, 0.005, 0.75 - k * 0.15))),
      // split hairlines in the base colour across the plates
      ...mirrored(v_line(-0.05, 0.53 - 0.05 * V_K, 0.25, 0.53 + 0.25 * V_K, V_GUN, 0.006)),
      ...mirrored(v_line(-0.05, 0.19 + 0.05 * V_K, 0.22, 0.19 - 0.22 * V_K, V_GUN, 0.006)),
      // vent blade trim (upload element), hazard
      { shape: "es-up-e-mxoar4bq-iuokvx", box: V_TRIM, fill: V_HAZ },
      // shoulder rim line
      ...mirrored(v_line(0, 0.26 + V_GAP + 0.004, 0.31, 0.26 - 0.31 * V_K + V_GAP + 0.004, V_HAZ, 0.006)),
      // stepped side brackets and chest verticals
      ...v_path([[0.14, 0.34], [0.19, 0.34 + 0.05 * V_K], [0.19, 0.43 + 0.19 * V_K - V_GAP]], V_HAZ, 0.006).flatMap((l) => mirrored(l)),
      ...mirrored(v_line(0.27, 0.26 - 0.27 * V_K + V_GAP + 0.012, 0.27, 0.43 + 0.27 * V_K - V_GAP, V_HAZ, 0.006)),
      // accents
      ...mirrored(v_diamond(0.27, 0.265, 0.022, V_HAZ)),
      ...mirrored(v_diamond(0.19, 0.34 + 0.05 * V_K, 0.018, V_HAZ)),
      ...[0.09, 0.12, 0.15].flatMap((x) => mirrored(v_diamond(x, 0.26 + V_GAP + 0.004 - x * V_K - 0.035, 0.012, V_HAZ))),
    ],
  },
];
