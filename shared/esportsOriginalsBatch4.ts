import type { RecipeLayer } from "./designTemplates";
import type { OriginalDesign } from "./esportsOriginals";
import { mirrored } from "./originalLayers";

/** A thin straight line from (x1, y1) to (x2, y2), panel fractions, as a rotated rect `t` (fraction of width) thick. */
function line(x1: number, y1: number, x2: number, y2: number, fill: string, t = 0.006, opacity?: number): RecipeLayer {
  const dx = (x2 - x1) * 100;
  const dy = (y2 - y1) * 125;
  const len = Math.hypot(dx, dy) / 100;
  const h = (t * 100) / 125;
  const cx = (x1 + x2) / 2;
  const cy = (y1 + y2) / 2;
  const rotation = (Math.atan2(dy, dx) * 180) / Math.PI;
  return { shape: "rect", box: [cx - len / 2, cy - h / 2, len, h], fill, ...(rotation ? { rotation } : {}), ...(opacity !== undefined ? { opacity } : {}) };
}

/** An outline ellipse (centre and radii as panel fractions), a line `t` (fraction of width) thick. */
function ring(cx: number, cy: number, rx: number, ry: number, colour: string, t = 0.006, opacity?: number): RecipeLayer {
  const sw = (t * 100) / Math.min(rx * 200, ry * 250);
  return { shape: "ellipse", box: [cx - rx, cy - ry, rx * 2, ry * 2], fill: "#00000000", stroke: [colour, sw], ...(opacity !== undefined ? { opacity } : {}) };
}

/** A small diamond (a square turned 45 degrees) centred at (x, y), `d` wide. */
function diamond(x: number, y: number, d: number, fill: string): RecipeLayer {
  const a = d / Math.SQRT2;
  return { shape: "rect", box: [x - a / 2, y - (a * 0.8) / 2, a, a * 0.8], fill, rotation: 45 };
}

/**
 * Original designs, batch 4 of the 2026-12-15 run (O008-O027), made with the originals process in
 * docs/design-library/README.md. Each has a record in docs/design-library/originals/O###.json.
 */
export const ORIGINALS_BATCH_4: OriginalDesign[] = [
  {
    // STY-006 black and gold: a mirrored pair of champagne lightning bolts rises from both hem corners to y 0.35 (COMP-004),
    // lit gold over an offset bronze shadow copy (COL-011, UNQ-006). Style pass: a gold-over-bronze double arc across the
    // shoulders, double pinline verticals at x 0.27 into the bolts and stepped side brackets (COMP-001); slanted speed
    // stripes at the sides and a gold halftone rising into the calm chest (PAT-003); faint gold maze over carbon twill
    // everywhere (PAT-013); three gold stars at each shoulder.
    id: "O020",
    name: "Champagne Bolt Throne",
    group: "Original designs",
    colors: ["#0d0d0e", "#e6c98f", "#6b4c24", "#f4ead2"],
    type: "classic",
    layers: [
      { pattern: "es-tx-d064-twill", ink: "#ffffff", opacity: 0.05, box: [0, 0, 1, 1] },
      { pattern: "es-tx-d016-maze", ink: "#e6c98f", opacity: 0.035, box: [0, 0, 1, 1] },
      { shape: "rect", pattern: "es-tx-d016-maze", ink: "#e6c98f", opacity: 0.14, box: [0, 0.55, 1, 0.45], fade: ["opacity", 270] },
      { shape: "rect", pattern: "es-tx-d106-dots", ink: "#e6c98f", opacity: 0.3, box: [0.14, 0.5, 0.72, 0.5], fade: ["opacity", 270] },
      ...mirrored({ shape: "es-ref-028t", box: [0.14, 0.4, 0.14, 0.3], fill: "#e6c98f", opacity: 0.45 }),
      ring(0.5, 0.62, 0.62, 0.54, "#6b4c24", 0.005),
      ring(0.5, 0.608, 0.62, 0.54, "#e6c98f", 0.005),
      ...mirrored(line(0.265, 0.13, 0.265, 0.8, "#6b4c24", 0.004)),
      ...mirrored(line(0.275, 0.12, 0.275, 0.8, "#e6c98f", 0.005)),
      ...mirrored(line(0.14, 0.29, 0.2, 0.345, "#e6c98f", 0.005)),
      ...mirrored(line(0.2, 0.345, 0.2, 0.62, "#e6c98f", 0.005)),
      ...mirrored({ shape: "es-ref-061e", box: [0.1, 0.35, 0.4, 0.65], fill: "#6b4c24", flip: true }),
      ...mirrored({ shape: "es-ref-061g", box: [0.095, 0.34, 0.4, 0.65], fill: "#e6c98f", flip: true }),
      ...mirrored({ shape: "es-ref-055h", box: [0.165, 0.17, 0.045, 0.1], fill: "#e6c98f" }),
    ],
  },
  {
    // STY-007 tech HUD: four corner brackets frame the chest like a camera viewfinder (COMP-019, COMP-001), the hem pair
    // enlarged to y 0.56. Style pass: an angular HUD collar line with 45-degree ends, 45-degree rails into broken
    // verticals at x 0.255, stepped side brackets; slanted stripes and a rising dot field as transition (PAT-023);
    // plus grid and faint hex mesh everywhere (PAT-001); chevron marks at the hem. One ice blue on navy (COL-001).
    id: "O021",
    name: "Ice Bracket Scope",
    group: "Original designs",
    colors: ["#0a1220", "#9fdcff", "#1b2a40", "#ffffff"],
    type: "tech",
    layers: [
      { pattern: "es-tx-d088-plus", ink: "#9fdcff", opacity: 0.06, box: [0, 0, 1, 1] },
      { pattern: "es-tx-d009-hex", ink: "#9fdcff", opacity: 0.03, box: [0, 0, 1, 1] },
      ...mirrored({ shape: "es-ref-073d", box: [0, 0.46, 0.505, 0.54], fill: "#9fdcff", opacity: 0.14, rotation: 180, flip: true }),
      ...mirrored({ shape: "es-ref-028t", box: [0.14, 0.42, 0.12, 0.22], fill: "#9fdcff", opacity: 0.25 }),
      line(0.32, 0.095, 0.68, 0.095, "#9fdcff", 0.005),
      ...mirrored(line(0.26, 0.04, 0.32, 0.095, "#9fdcff", 0.005)),
      ...mirrored(line(0.205, 0.215, 0.255, 0.26, "#9fdcff", 0.005)),
      ...mirrored(line(0.255, 0.26, 0.255, 0.4, "#9fdcff", 0.005)),
      ...mirrored(line(0.255, 0.43, 0.255, 0.6, "#9fdcff", 0.005, 0.6)),
      ...mirrored(line(0.14, 0.3, 0.175, 0.335, "#9fdcff", 0.005)),
      ...mirrored(line(0.175, 0.335, 0.175, 0.36, "#9fdcff", 0.005)),
      { shape: "es-ref-073b", box: [0.09, 0.0, 0.22, 0.34], fill: "#9fdcff" },
      { shape: "es-ref-073w", box: [0.69, 0.0, 0.22, 0.34], fill: "#9fdcff" },
      { shape: "es-ref-073w", box: [0.13, 0.56, 0.27, 0.42], fill: "#9fdcff", rotation: 180 },
      { shape: "es-ref-073b", box: [0.6, 0.56, 0.27, 0.42], fill: "#9fdcff", rotation: 180 },
      ...mirrored({ shape: "es-ref-088h", box: [0.15, 0.37, 0.05, 0.25], fill: "#9fdcff", opacity: 0.6 }),
      ...mirrored({ shape: "es-ref-028d1", box: [0.4, 0.85, 0.1, 0.045], fill: "#9fdcff" }),
      ...mirrored({ shape: "es-ref-028d1", box: [0.42, 0.9, 0.08, 0.036], fill: "#9fdcff", opacity: 0.5 }),
    ],
  },
  {
    // STY-017 art deco line-only on ivory (UNQ-015): a hatched emerald sunray pyramid rises at the hem to y 0.64 under a
    // brass roof line, answered by a soft hatched V at the collar (COMP-006, PAT-022). Style pass: emerald-and-brass
    // double pillars at x 0.27 with brass diamond finials, stepped brass side brackets with diamond ends, an emerald
    // edge line; hatch blocks and dots fading up the sides and above the pyramid; faint emerald star lattice over
    // pinstripes everywhere (PAT-001); warm neutral ground with one muted accent (COL-022).
    id: "O022",
    name: "Emerald Deco Gate",
    group: "Original designs",
    colors: ["#efe9dc", "#0f5e46", "#b08d4a", "#13241e"],
    type: "classic",
    layers: [
      { pattern: "es-tx-pinstripes-fine", ink: "#000000", opacity: 0.04, box: [0, 0, 1, 1] },
      { pattern: "es-tx-star-lattice", ink: "#0f5e46", opacity: 0.035, box: [0, 0, 1, 1] },
      ...mirrored({ shape: "rect", pattern: "es-tx-d010-hatch", ink: "#0f5e46", opacity: 0.65, box: [0.14, 0.42, 0.1, 0.58], fade: ["opacity", 270] }),
      { shape: "rect", pattern: "es-tx-d106-dots", ink: "#0f5e46", opacity: 0.16, box: [0.24, 0.5, 0.52, 0.5], fade: ["opacity", 270] },
      ...mirrored({ shape: "es-ref-059s", box: [0.0, 0.0, 0.5, 0.11], fill: "#0f5e46", opacity: 0.55 }),
      ...mirrored(line(0.27, 0.105, 0.27, 0.88, "#0f5e46", 0.006)),
      ...mirrored(line(0.285, 0.115, 0.285, 0.86, "#b08d4a", 0.003)),
      ...mirrored(line(0.14, 0.31, 0.195, 0.31, "#b08d4a", 0.005)),
      ...mirrored(line(0.195, 0.31, 0.195, 0.66, "#b08d4a", 0.005)),
      ...mirrored(line(0.155, 0.33, 0.155, 0.72, "#0f5e46", 0.006)),
      ...mirrored({ shape: "es-ref-059s", box: [0.14, 0.64, 0.36, 0.36], fill: "#0f5e46", rotation: 180, flip: true }),
      ...mirrored(line(0.1, 1.0, 0.5, 0.605, "#b08d4a", 0.005)),
      ...mirrored(diamond(0.2775, 0.1, 0.022, "#b08d4a")),
      ...mirrored(diamond(0.195, 0.29, 0.018, "#0f5e46")),
      ...mirrored(diamond(0.195, 0.68, 0.018, "#b08d4a")),
    ],
  },
  {
    // STY-019 all-over repeat (PAT-019): a deco pine-arch fabric in coral, tone-on-tone over the body (COMP-018). Style
    // pass: the bright fabric now fills everything outside an arched window (a base-colour ellipse mask) whose U rises
    // from y 0.655 at the centre to the armholes, edged by a coral arc and two fading echo arcs; verticals at x 0.27 from
    // the collar rule to the arc, stepped side brackets, a bright collar strip, coral diamonds. Bright and faint layers
    // share one full-panel box so the tiles line up (PAT-009, COL-015).
    id: "O023",
    name: "Coral Arch Weave",
    group: "Original designs",
    colors: ["#1c2230", "#ff7a5c", "#2a3345", "#ffffff"],
    type: "wide",
    layers: [
      { pattern: "es-tx-d057-pines", ink: "#ff7a5c", opacity: 0.45, box: [0, 0, 1, 1], size: 1.0 },
      { shape: "ellipse", fill: "#1c2230", box: [-0.1, -1.392, 1.2, 2.048] },
      { shape: "rect", pattern: "es-tx-d057-pines", ink: "#ff7a5c", opacity: 0.4, box: [0, 0, 1, 0.096], size: 8.33 },
      { pattern: "es-tx-d057-pines", ink: "#ff7a5c", opacity: 0.08, box: [0, 0, 1, 1], size: 1.0 },
      ring(0.5, -0.368, 0.6, 1.024, "#ff7a5c", 0.007),
      ring(0.5, -0.398, 0.6, 1.024, "#ff7a5c", 0.004, 0.45),
      ring(0.5, -0.428, 0.6, 1.024, "#ff7a5c", 0.003, 0.2),
      { shape: "rect", fill: "#ff7a5c", box: [0, 0.092, 1, 0.006] },
      ...mirrored(line(0.27, 0.098, 0.27, 0.578, "#ff7a5c", 0.005)),
      ...mirrored(line(0.14, 0.3, 0.19, 0.345, "#ff7a5c", 0.005)),
      ...mirrored(line(0.19, 0.345, 0.19, 0.51, "#ff7a5c", 0.005)),
      ...mirrored(diamond(0.205, 0.27, 0.02, "#ff7a5c")),
      ...mirrored(diamond(0.17, 0.06, 0.016, "#ff7a5c")),
    ],
  },
];
