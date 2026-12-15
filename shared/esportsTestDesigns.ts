import { mirrored, type OriginalDesign } from "./esportsOriginals";

/**
 * Test designs (2026-12-14): originals made from the Design Knowledge Library (docs/design-library/originals O005-O007)
 * the same way as O001-O004, each with one of the new combined elements (`es-set-…`, a whole motif as one element) as
 * its hero, to check that templates generate from them. They sit in their own "Test designs" group.
 *
 * Layers bottom to top, drawn on the front; the back is the front seen from behind. The chest stays calm where the app
 * sets the lettering (front name y 0.13-0.23, number 0.30-0.52, x 0.2-0.8; back number to y 0.62), and side pieces sit
 * inside x 0.14-0.86, the part of the panel that shows below the armholes.
 */
export const TEST_DESIGNS_GROUP = "Test designs";

export const TEST_DESIGNS: OriginalDesign[] = [
  {
    // STY-008 asymmetric sweep: one needle crosses under the number, its faint echo below it (ELEM-014), a fan as the
    // counterweight in the opposite top corner (COMP-007), a navy that falls darker to the hem (COL-007).
    id: "O005",
    name: "Cobalt Needle Rush",
    group: TEST_DESIGNS_GROUP,
    colors: ["#0b1424", "#2f6fd6", "#060b15", "#ffffff"],
    type: "wide",
    layers: [
      { pattern: "es-tx-d084-screen", ink: "#ffffff", opacity: 0.045, box: [0, 0, 1, 1] },
      { shape: "es-set-105g01", fill: "#04080f", opacity: 0.85 },
      { shape: "es-set-018nd00", box: [0, 0.7, 1, 0.3], opacity: 0.28 },
      { shape: "es-set-018nd00", box: [0.02, 0.64, 0.98, 0.33] },
      { shape: "es-set-017l00", box: [0.03, 0.0, 0.29, 0.42], fill: "#2f6fd6", opacity: 0.85, rotation: 180, flip: true },
    ],
  },
  {
    // STY-006 black and gold: gold pinstripe columns frame the chest (COMP-001) and fade out where the number sits,
    // a gold hex halftone drops from the collar (COMP-016), a low gold glow rises at the hem (COL-008).
    id: "O006",
    name: "Gold Pinstripe Crown",
    group: TEST_DESIGNS_GROUP,
    colors: ["#0c0c0d", "#d9a441", "#1c1c1e", "#ffffff"],
    type: "classic",
    layers: [
      { pattern: "es-tx-d061-pins", ink: "#ffffff", opacity: 0.05, box: [0, 0, 1, 1] },
      { shape: "es-set-105g01", fill: "#d9a441", opacity: 0.22 },
      { shape: "es-set-077h0", box: [0.03, 0, 0.94, 0.12], fill: "#d9a441", opacity: 0.35 },
      ...mirrored({ shape: "es-set-016g01", box: [0.1, 0, 0.26, 0.99], fill: "#d9a441" }),
    ],
  },
  {
    // STY-002 light base: teal side panels moved in to the visible body (COMP-001), a teal chevron lattice at the
    // collar (COMP-016), a charcoal chevron lane rising at the hem (COMP-004), one accent plus charcoal (COL-001).
    id: "O007",
    name: "Teal Chevron Lane",
    group: TEST_DESIGNS_GROUP,
    colors: ["#f3f5f5", "#0f8f8a", "#1d2426", "#1d2426"],
    type: "angular",
    layers: [
      { pattern: "es-tx-honeycomb", ink: "#000000", opacity: 0.045, box: [0, 0, 1, 1] },
      { shape: "es-set-110l0", box: [0, 0, 1, 0.3], fill: "#0f8f8a", opacity: 0.3 },
      ...mirrored({ shape: "es-set-017s00", box: [0.08, 0.56, 0.2, 0.44], fill: "#0f8f8a" }),
      { shape: "es-set-101e00", box: [0.32, 0.66, 0.36, 0.34], fill: "#1d2426", opacity: 0.85 },
    ],
  },
];
