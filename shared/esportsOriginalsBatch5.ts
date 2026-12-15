import type { OriginalDesign } from "./esportsOriginals";
import { mirrored } from "./originalLayers";

/**
 * Original designs, batch 5 of the 2026-12-15 run (O008-O027), made with the originals process in
 * docs/design-library/README.md. Each has a record in docs/design-library/originals/O###.json.
 */
export const ORIGINALS_BATCH_5: OriginalDesign[] = [
  {
    // STY-001 mint claws turned upside down so they climb from the hem, with a deep-teal offset echo (UNQ-006), on
    // graphite with triangle mosaic + faint grunge. Style pass: angular HUD yoke line with shoulder struts and tick rows,
    // mint hairline chevrons rising from the hem over a mint halftone (COMP-001, PAT-001, COL-002, UNQ-009).
    id: "O024",
    name: "Mint Claw Ascent",
    group: "Original designs",
    colors: ["#0c1113", "#3fe0c0", "#14463f", "#ffffff"],
    type: "angular",
    layers: [
      {"pattern": "es-tx-d045-tri", "ink": "#ffffff", "opacity": 0.05, "box": [0, 0, 1, 1]},
      {"pattern": "es-tx-d017-grunge", "ink": "#ffffff", "opacity": 0.035, "box": [0, 0, 1, 1]},
      {"pattern": "es-tx-d106-dots", "ink": "#3fe0c0", "opacity": 0.16, "box": [0.15, 0.6, 0.7, 0.4], "fade": ["opacity", 270]},
      {"shape": "es-ref-065d", "box": [0.2, 0.66, 0.6, 0.32], "fill": "#14463f"},
      {"shape": "es-ref-065d", "box": [0.2, 0.64, 0.6, 0.32], "fill": "#3fe0c0"},
      {"shape": "rect", "box": [0.06, 0.0325, 0.24, 0.005], "fill": "#3fe0c0"},
      {"shape": "rect", "box": [0.7, 0.0325, 0.24, 0.005], "fill": "#3fe0c0", "flip": true},
      {"shape": "rect", "box": [0.2882, 0.0725, 0.2236, 0.005], "fill": "#3fe0c0", "rotation": 26.57},
      {"shape": "rect", "box": [0.4882, 0.0725, 0.2236, 0.005], "fill": "#3fe0c0", "rotation": -26.57, "flip": true},
      {"shape": "rect", "box": [0.1269, 0.035, 0.0062, 0.105], "fill": "#3fe0c0"},
      {"shape": "rect", "box": [0.8669, 0.035, 0.0062, 0.105], "fill": "#3fe0c0", "flip": true},
      {"shape": "rect", "box": [0.3271, 0.0668, 0.0239, 0.0064], "fill": "#14463f", "rotation": 70.43},
      {"shape": "rect", "box": [0.649, 0.0668, 0.0239, 0.0064], "fill": "#14463f", "rotation": -70.43, "flip": true},
      {"shape": "rect", "box": [0.3571, 0.0788, 0.0239, 0.0064], "fill": "#14463f", "rotation": 70.43},
      {"shape": "rect", "box": [0.619, 0.0788, 0.0239, 0.0064], "fill": "#14463f", "rotation": -70.43, "flip": true},
      {"shape": "rect", "box": [0.3871, 0.0908, 0.0239, 0.0064], "fill": "#14463f", "rotation": 70.43},
      {"shape": "rect", "box": [0.589, 0.0908, 0.0239, 0.0064], "fill": "#14463f", "rotation": -70.43, "flip": true},
      {"shape": "rect", "box": [0.4171, 0.1028, 0.0239, 0.0064], "fill": "#14463f", "rotation": 70.43},
      {"shape": "rect", "box": [0.559, 0.1028, 0.0239, 0.0064], "fill": "#14463f", "rotation": -70.43, "flip": true},
      {"shape": "rect", "box": [0.4471, 0.1148, 0.0239, 0.0064], "fill": "#14463f", "rotation": 70.43},
      {"shape": "rect", "box": [0.529, 0.1148, 0.0239, 0.0064], "fill": "#14463f", "rotation": -70.43, "flip": true},
      {"shape": "es-ref-063", "box": [-0.01, 0.06, 0.42, 0.97], "fill": "#14463f", "rotation": 180, "flip": true},
      {"shape": "es-ref-063", "box": [0.59, 0.06, 0.42, 0.97], "fill": "#14463f", "rotation": -180},
      {"shape": "es-ref-063", "box": [-0.04, 0.03, 0.42, 0.97], "fill": "#3fe0c0", "rotation": 180, "flip": true},
      {"shape": "es-ref-063", "box": [0.62, 0.03, 0.42, 0.97], "fill": "#3fe0c0", "rotation": -180},
    ],
  },
  {
    // STY-002 navy tribal blades on a red offset rim. Style pass: taller blades, navy/red chevron yoke with shoulder
    // speed lines, side-seam piping, three hem V echoes, halftone at collar and hem (COMP-001, COMP-006, COL-021, PAT-001).
    id: "O025",
    name: "Navy Blade Redline",
    group: "Original designs",
    colors: ["#f4f5f7", "#14244a", "#d3202e", "#14244a"],
    type: "condensed",
    layers: [
      {"pattern": "es-tx-d057-pines", "ink": "#14244a", "opacity": 0.045, "box": [0, 0, 1, 1]},
      {"pattern": "es-tx-d106-dots", "ink": "#14244a", "opacity": 0.14, "box": [0, 0.6, 1, 0.4], "fade": ["opacity", 270]},
      {"shape": "rect", "box": [0.14, 0.5, 0.13, 0.4], "pattern": "es-tx-d010-hatch", "ink": "#14244a", "opacity": 0.35, "size": 0.3, "fade": ["opacity", 270]},
      {"shape": "rect", "box": [0.73, 0.5, 0.13, 0.4], "pattern": "es-tx-d010-hatch", "ink": "#14244a", "opacity": 0.35, "size": 0.3, "fade": ["opacity", 270], "flip": true},
      {"shape": "rect", "box": [0.0378, 0.0665, 0.2344, 0.0032], "fill": "#14244a", "rotation": 11.1},
      {"shape": "rect", "box": [0.7278, 0.0665, 0.2344, 0.0032], "fill": "#14244a", "rotation": -11.1, "flip": true},
      {"shape": "rect", "box": [0.0383, 0.0845, 0.1834, 0.0032], "fill": "#14244a", "rotation": 11.1},
      {"shape": "rect", "box": [0.7783, 0.0845, 0.1834, 0.0032], "fill": "#14244a", "rotation": -11.1, "flip": true},
      {"shape": "rect", "box": [0.0388, 0.1026, 0.1325, 0.0032], "fill": "#14244a", "rotation": 11.1},
      {"shape": "rect", "box": [0.8287, 0.1026, 0.1325, 0.0032], "fill": "#14244a", "rotation": -11.1, "flip": true},
      {"pattern": "es-tx-d106-dots", "ink": "#14244a", "opacity": 0.1, "box": [0, 0, 1, 0.3], "fade": ["opacity", 90]},
      {"shape": "rect", "box": [0.0356, 0.0335, 0.4687, 0.005], "fill": "#14244a", "rotation": 11.07},
      {"shape": "rect", "box": [0.4957, 0.0335, 0.4687, 0.005], "fill": "#14244a", "rotation": -11.07, "flip": true},
      {"shape": "rect", "box": [0.0356, 0.0564, 0.4687, 0.0032], "fill": "#d3202e", "rotation": 11.07},
      {"shape": "rect", "box": [0.4957, 0.0564, 0.4687, 0.0032], "fill": "#d3202e", "rotation": -11.07, "flip": true},
      {"shape": "rect", "box": [0.1519, 0.3, 0.0062, 0.7], "fill": "#14244a"},
      {"shape": "rect", "box": [0.8419, 0.3, 0.0062, 0.7], "fill": "#14244a", "flip": true},
      {"shape": "rect", "box": [0.1702, 0.3, 0.0035, 0.7], "fill": "#d3202e"},
      {"shape": "rect", "box": [0.8263, 0.3, 0.0035, 0.7], "fill": "#d3202e", "flip": true},
      {"shape": "es-ref-065b", "box": [0.35, 0.72, 0.3, 0.0555], "fill": "#d3202e"},
      {"shape": "es-ref-065b", "box": [0.38, 0.78, 0.24, 0.0444], "fill": "#14244a"},
      {"shape": "es-ref-065b", "box": [0.41, 0.84, 0.18, 0.0333], "fill": "#d3202e"},
      {"shape": "es-ref-068", "box": [0.032, 0.335, 0.33, 0.65], "fill": "#d3202e"},
      {"shape": "es-ref-068", "box": [0.638, 0.335, 0.33, 0.65], "fill": "#d3202e", "flip": true},
      {"shape": "es-ref-068", "box": [0.02, 0.36, 0.33, 0.65], "fill": "#14244a"},
      {"shape": "es-ref-068", "box": [0.65, 0.36, 0.33, 0.65], "fill": "#14244a", "flip": true},
    ],
  },
  {
    // STY-008 one orange-and-rust sweep curling out of the lower corner, now larger, with two stroked contour echoes
    // above it, a white highlight needle, curved needle rails at the opposite shoulder and side, orange halftone and
    // faint grunge over hex (COMP-007, COL-002, PAT-001, PAT-014).
    id: "O026",
    name: "Blaze Arc Drift",
    group: "Original designs",
    colors: ["#f6f4f1", "#ff5a1f", "#8a2a0c", "#1a1a1a"],
    type: "wide",
    layers: [
      {"pattern": "es-tx-d040-hex", "ink": "#000000", "opacity": 0.035, "box": [0, 0, 1, 1]},
      {"pattern": "es-tx-d017-grunge", "ink": "#8a2a0c", "opacity": 0.035, "box": [0, 0, 1, 1]},
      {"pattern": "es-tx-d106-dots", "ink": "#ff5a1f", "opacity": 0.24, "box": [0, 0.4, 1, 0.6], "fade": ["opacity", 270]},
      {"shape": "es-ref-094b", "box": [0, 0.47, 0.95, 0.6], "fill": "#8a2a0c", "rotation": 180},
      {"shape": "es-ref-094c", "box": [0, 0.41, 0.85, 0.64], "fill": "#ff5a1f", "rotation": 180},
      {"shape": "es-ref-094c", "box": [0, 0.375, 0.85, 0.64], "fill": "#00000000", "stroke": ["#ff5a1f", 0.0075], "rotation": 180},
      {"shape": "es-ref-094c", "box": [0, 0.34, 0.85, 0.64], "fill": "#00000000", "stroke": ["#8a2a0c", 0.005], "rotation": 180, "opacity": 0.7},
      {"shape": "es-ref-094e", "box": [0.18, 0.55, 0.3, 0.45], "fill": "#ffffff", "rotation": 180, "opacity": 0.85},
      {"shape": "es-ref-094e", "box": [0.8, 0.14, 0.07, 0.42], "fill": "#ff5a1f"},
      {"shape": "es-ref-094e", "box": [0.835, 0.2, 0.05, 0.36], "fill": "#8a2a0c", "opacity": 0.8},
      {"shape": "es-ref-094d", "box": [0.77, -0.03, 0.17, 0.21], "fill": "#ff5a1f"},
      {"shape": "es-ref-094e", "box": [0.82, -0.01, 0.12, 0.21], "fill": "#8a2a0c"},
    ],
  },
  {
    // STY-021 owner's standard: flat magenta drips rising from the hem as tall columns with plum offset and white
    // gloss, yoke arc + chest verticals + stepped side brackets, hatch blocks and halftone over the drips, pale
    // grunge all over, plum sparkles (COMP-004, COL-001, PAT-008, UNQ-006).
    id: "O027",
    name: "Magenta Drip Cascade",
    group: "Original designs",
    colors: ["#ffffff", "#e0198a", "#7a0a4a", "#1a1020"],
    type: "brush",
    layers: [
      {"pattern": "es-tx-d017-grunge", "ink": "#e0198a", "opacity": 0.07, "box": [0, 0, 1, 1]},
      {"pattern": "es-tx-d106-dots", "ink": "#e0198a", "opacity": 0.22, "box": [0, 0.48, 1, 0.52], "fade": ["opacity", 270]},
      {"shape": "rect", "box": [0.14, 0.47, 0.1, 0.28], "pattern": "es-tx-d010-hatch", "ink": "#e0198a", "opacity": 0.9, "size": 0.45, "fade": ["opacity", 270]},
      {"shape": "rect", "box": [0.76, 0.47, 0.1, 0.28], "pattern": "es-tx-d010-hatch", "ink": "#e0198a", "opacity": 0.9, "size": 0.45, "fade": ["opacity", 270], "flip": true},
      {"shape": "ellipse", "box": [-0.5, 0.055, 2.0, 1.5], "fill": "#00000000", "stroke": ["#e0198a", 0.00331]},
      {"shape": "rect", "box": [0.2769, 0.11, 0.0062, 0.69], "fill": "#e0198a"},
      {"shape": "rect", "box": [0.7169, 0.11, 0.0062, 0.69], "fill": "#e0198a", "flip": true},
      {"shape": "rect", "box": [0.0447, 0.3625, 0.1406, 0.005], "fill": "#e0198a", "rotation": 38.5},
      {"shape": "rect", "box": [0.8147, 0.3625, 0.1406, 0.005], "fill": "#e0198a", "rotation": -38.5, "flip": true},
      {"shape": "rect", "box": [0.1669, 0.4, 0.0062, 0.22], "fill": "#e0198a"},
      {"shape": "rect", "box": [0.8269, 0.4, 0.0062, 0.22], "fill": "#e0198a", "flip": true},
      {"shape": "es-ref-080", "box": [-0.01, 0.635, 1, 0.4], "fill": "#7a0a4a", "rotation": 180},
      {"shape": "es-ref-080", "box": [0, 0.625, 1, 0.4], "fill": "#e0198a", "rotation": 180},
      {"shape": "es-ref-080h", "box": [0.01, 0.644, 0.99, 0.381], "fill": "#ffffff", "rotation": 180},
      {"shape": "es-ref-092c", "box": [0.12, 0.15, 0.76, 0.3], "fill": "#7a0a4a"},
    ],
  },
];

void mirrored;
