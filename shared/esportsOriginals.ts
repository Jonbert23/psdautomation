import type { RecipeLayer } from "./designTemplates";
import type { MadeForId } from "./madeFor";

/**
 * Original esports designs, composed from the Design Knowledge Library (docs/design-library). Each is built only from
 * shapes (`es-ref-…`) and patterns (`es-tx-…`) we already own: placed, scaled, rotated, mirrored, recoloured, cropped
 * by box and layered. No new artwork. Each has a record in docs/design-library/originals/O###.json naming the
 * techniques it uses and the references it learned from.
 *
 * Layers are listed bottom to top and drawn on the front; the back is the front seen from behind. Keep the centre
 * calm where the app sets the lettering: front team name at y 0.13–0.23 and number at 0.30–0.52 (x 0.2–0.8); back name
 * at 0.11–0.19 and number at 0.24–0.62.
 */
export interface OriginalDesign {
  /** The library record, e.g. "O001". */
  id: string;
  name: string;
  /** Template group in the library. */
  group: string;
  /** Base, accent, second accent, lettering. */
  colors: [string, string, string, string];
  /** A lettering family from esportsTemplates' TYPE. */
  type: string;
  layers: RecipeLayer[];
  /** The kinds of jersey it suits (the template picker's "Made for" filter). Default: esports. */
  madeFor?: MadeForId[];
}

export { mirrored } from "./originalLayers";

export const ORIGINAL_DESIGNS_FIRST: OriginalDesign[] = [
  {
    id: "O001",
    name: "Copper Circuit Cage",
    group: "Original designs",
    colors: ["#121519", "#c8773a", "#262d34", "#ffffff"],
    type: "tech",
    layers: [{"pattern": "es-tx-d098-cubes", "ink": "#ffffff", "opacity": 0.07, "box": [0, 0, 1, 0.62], "fade": ["opacity", 90]}, {"shape": "es-ref-116c", "box": [0.06, 0.1744, 0.403, 0.8256], "fill": "#262d34"}, {"shape": "es-ref-116c", "box": [0.537, 0.1744, 0.403, 0.8256], "fill": "#262d34", "flip": true}, {"shape": "es-ref-084", "box": [-0.0023, 0.1728, 0.5023, 0.8277], "fill": "#1b2026"}, {"shape": "es-ref-084", "box": [0.5, 0.1728, 0.5023, 0.8277], "fill": "#1b2026", "flip": true}, {"shape": "es-ref-101c", "box": [0.224, 0.0256, 0.552, 0.0944], "fill": "#c8773a"}, {"shape": "es-ref-083b", "box": [0.118, 0.276, 0.289, 0.6952], "fill": "#c8773a"}, {"shape": "es-ref-083b", "box": [0.593, 0.276, 0.289, 0.6952], "fill": "#c8773a", "flip": true}],
  },
  {
    id: "O002",
    name: "Violet Talon Rise",
    group: "Original designs",
    colors: ["#eceef1", "#6a2fd1", "#1c1530", "#1c1530"],
    type: "angular",
    layers: [{"pattern": "es-tx-d106-dots", "ink": "#6a2fd1", "opacity": 0.3, "box": [0, 0.52, 1, 0.48], "fade": ["opacity", 270]}, {"shape": "es-ref-089s", "box": [-0.007, 0.6048, 0.317, 0.4112], "fill": "#1c1530"}, {"shape": "es-ref-089s", "box": [0.69, 0.6048, 0.317, 0.4112], "fill": "#1c1530", "flip": true}, {"shape": "es-ref-107b", "box": [0.268, 0.6396, 0.464, 0.4664], "fill": "#6a2fd1", "rotation": 180}, {"shape": "es-ref-113c", "box": [-0.01, 0.0472, 0.337, 0.9336], "fill": "#6a2fd1"}, {"shape": "es-ref-113c", "box": [0.673, 0.0472, 0.337, 0.9336], "fill": "#6a2fd1", "flip": true}],
  },
  {
    id: "O003",
    name: "Carbon Diagonal Strike",
    group: "Original designs",
    colors: ["#f3f3f1", "#d8141c", "#151515", "#151515"],
    type: "condensed",
    layers: [{"pattern": "es-tx-d010-hatch", "ink": "#000000", "opacity": 0.05, "box": [0, 0, 1, 1], "size": 0.12}, {"shape": "es-ref-089s", "box": [-0.02, 0.0, 0.4, 0.3], "fill": "#d8141c", "flip": true, "rotation": 180}, {"shape": "rect", "box": [-0.35, 0.75, 1.7, 0.6], "fill": "#151515", "rotation": -16}, {"shape": "rect", "box": [-0.35, 0.75, 1.7, 0.6], "pattern": "es-tx-d024-stripes", "ink": "#ffffff", "opacity": 0.08, "size": 0.05, "rotation": -16}, {"shape": "rect", "box": [-0.35, 0.714, 1.7, 0.016], "fill": "#d8141c", "rotation": -16}, {"shape": "rect", "box": [-0.35, 0.693, 1.7, 0.006], "fill": "#d8141c", "rotation": -16}],
  },
  {
    id: "O004",
    name: "Emerald Honeycomb Lane",
    group: "Original designs",
    colors: ["#0a1412", "#1fd18a", "#12302a", "#ffffff"],
    type: "wide",
    layers: [{"pattern": "es-tx-d113-hex", "ink": "#ffffff", "opacity": 0.035, "box": [0, 0, 1, 1], "size": 0.16}, {"pattern": "es-tx-d113-hex", "ink": "#1fd18a", "opacity": 0.06, "box": [-0.15000000000000002, -0.10800000000000004, 1.3, 0.936], "size": 0.1730769230769231, "shape": "ellipse"}, {"pattern": "es-tx-d113-hex", "ink": "#1fd18a", "opacity": 0.08, "box": [-0.025000000000000022, -0.01800000000000007, 1.05, 0.7560000000000001], "size": 0.21428571428571425, "shape": "ellipse"}, {"pattern": "es-tx-d113-hex", "ink": "#1fd18a", "opacity": 0.1, "box": [0.07500000000000001, 0.05399999999999994, 0.85, 0.6120000000000001], "size": 0.2647058823529411, "shape": "ellipse"}, {"pattern": "es-tx-d113-hex", "ink": "#1fd18a", "opacity": 0.13, "box": [0.16999999999999998, 0.12239999999999998, 0.66, 0.4752], "size": 0.34090909090909094, "shape": "ellipse"}, {"pattern": "es-tx-d113-hex", "ink": "#1fd18a", "opacity": 0.16, "box": [0.26, 0.18719999999999998, 0.48, 0.3456], "size": 0.46875, "shape": "ellipse"}, {"pattern": "es-tx-d113-hex", "ink": "#1fd18a", "opacity": 0.18, "box": [0.33999999999999997, 0.24479999999999996, 0.32, 0.23040000000000002], "size": 0.703125, "shape": "ellipse"}, {"shape": "es-ref-101b", "box": [0.08, 0.2648, 0.355, 0.7352], "fill": "#12302a"}, {"shape": "es-ref-101b", "box": [0.565, 0.2648, 0.355, 0.7352], "fill": "#12302a", "flip": true}, {"shape": "es-ref-098b", "box": [0.065, 0.2262, 0.175, 0.8056], "fill": "#1fd18a"}, {"shape": "es-ref-098b", "box": [0.76, 0.2262, 0.175, 0.8056], "fill": "#1fd18a", "flip": true}],
  },
];

// Later originals live in their own files (one per batch), listed after the first ones.
import { ORIGINALS_BATCH_1 } from "./esportsOriginalsBatch1";
import { ORIGINALS_BATCH_2 } from "./esportsOriginalsBatch2";
import { ORIGINALS_BATCH_3 } from "./esportsOriginalsBatch3";
import { ORIGINALS_BATCH_4 } from "./esportsOriginalsBatch4";
import { ORIGINALS_BATCH_5 } from "./esportsOriginalsBatch5";
import { ORIGINALS_BATCH_6 } from "./esportsOriginalsBatch6";
import { ORIGINALS_BATCH_7 } from "./esportsOriginalsBatch7";
import { ORIGINALS_BATCH_8 } from "./esportsOriginalsBatch8";
import { ORIGINALS_BATCH_9 } from "./esportsOriginalsBatch9";
import { ORIGINALS_BATCH_10 } from "./esportsOriginalsBatch10";
import { ORIGINALS_BATCH_11 } from "./esportsOriginalsBatch11";
import { ORIGINALS_BATCH_12 } from "./esportsOriginalsBatch12";
import { ORIGINALS_BATCH_13 } from "./esportsOriginalsBatch13";
import { ORIGINALS_BATCH_14 } from "./esportsOriginalsBatch14";
import { ORIGINALS_BATCH_15 } from "./esportsOriginalsBatch15";
import { ORIGINALS_BATCH_16 } from "./esportsOriginalsBatch16";
import { ORIGINALS_BATCH_17 } from "./esportsOriginalsBatch17";
import { ORIGINALS_BATCH_18 } from "./esportsOriginalsBatch18";
import { ORIGINALS_BATCH_19 } from "./esportsOriginalsBatch19";
import { ORIGINALS_BATCH_20 } from "./esportsOriginalsBatch20";
import { ORIGINALS_BATCH_21 } from "./esportsOriginalsBatch21";
import { ORIGINALS_BATCH_22 } from "./esportsOriginalsBatch22";

export const ORIGINAL_DESIGNS: OriginalDesign[] = [...ORIGINAL_DESIGNS_FIRST, ...ORIGINALS_BATCH_1, ...ORIGINALS_BATCH_2, ...ORIGINALS_BATCH_3, ...ORIGINALS_BATCH_4, ...ORIGINALS_BATCH_5, ...ORIGINALS_BATCH_6, ...ORIGINALS_BATCH_7, ...ORIGINALS_BATCH_8, ...ORIGINALS_BATCH_9, ...ORIGINALS_BATCH_10, ...ORIGINALS_BATCH_11, ...ORIGINALS_BATCH_12, ...ORIGINALS_BATCH_13, ...ORIGINALS_BATCH_14, ...ORIGINALS_BATCH_15, ...ORIGINALS_BATCH_16, ...ORIGINALS_BATCH_17, ...ORIGINALS_BATCH_18, ...ORIGINALS_BATCH_19, ...ORIGINALS_BATCH_20, ...ORIGINALS_BATCH_21, ...ORIGINALS_BATCH_22];
