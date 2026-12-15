# Recreating designs #1–50 from the studio's assets

> **Removed 2026-12-11:** the assets and templates this document describes were deleted from the app. It is kept as research only. See `docs/ASSET-LIBRARY.md`.

We recreated the first 50 designs studied in [`analysis-001-060.md`](analysis-001-060.md) as Studio templates. Each was built from library patterns and shapes. The question was whether the library already had enough to make them.

**Where they are:** Studio → Design → Templates → **Study recreations**. There are 50 templates, `study-001` to `study-050`, each named `#n Name`. Applying one replaces the design's layers; Ctrl+Z undoes it.

**Source:** `shared/studyTemplates.ts`. Each template lists its layers in order, bottom to top: the pattern, the ink colour, the size, the angle, any fade, and any shape with its box. Because they're explicit layers, every layer stays editable after you apply a template.

## Short answer: the old library was not enough

- **7 of 50** could be made from the assets that already existed: #24, #26, #36, #37, #38, #39, #49.
- **43 of 50** needed at least one new asset. We added **28 pattern tiles** and **16 graphic shapes** to the library, so they are reusable in any design, not only in these templates.
- **Match level:** 39 close and 11 partial. We judged each one side by side against the reference thumbnail at template size. *Close* means the same motif, layout, palette and density at a glance. *Partial* means it is recognisably the design, but a stated difference remains, listed below.
- **Three references are missing:** #26, #38 and #49 had no image left on the source site. They were built from the written analysis alone and are marked partial.

Library totals: patterns 258 → **286**, shapes 74 → **90**.

## New assets

### Pattern tiles (28, in `shared/patternLibrary.ts`)

| Group | Tiles |
|---|---|
| Texture | Scrawled stars, Hatched facets, Crumpled facets, Jagged camo, Camo flecks |
| Grunge & paint | Torn fragments, Chunky brush, Feather streaks, Vein cracks, Brush scrapes, Scribble strokes |
| Esports & tech | Zigzag wires, Line web, Web triangles |
| Dots & circles | Hex dots, Hex dot clusters |
| Stripes & lines | Striped arrowheads, Line bundle zigzag, Hatched zigzag, Notched stripes, Arrow columns |
| Geometric | Hatched cubes, Pixel diamonds |
| World | Ikat chevrons |
| Waves & curves | Pebble islands, Pebble contours, Tangle lines, Smoke swirls |

All 28 pass the library's look-alike test, which checks that no two patterns match when shifted, mirrored, turned or resized. Pebble islands and Pebble contours share a field, so the rings sit around the islands when both are used at the same size.

### Graphic shapes (16, in `shared/graphics.ts`)

Glitch seam, Long blades, Spike storm, Lightning blades, Chevron line peak, Hex bracket frames, Maze pipes, Arch pillars, Organic cells, Dot trail, Spike rows, Bolt wings, Spike burst, Chevron peak, Wide blades, Triangle totem.

Spike storm, Lightning blades and Chevron line yoke were made during tuning. The final recipes use Spike burst and Wide blades instead, but those three stay in the library as usable shapes.

Each is in a shape group, and every shape takes a pattern fill, a stroke and mirroring like the existing ones.

## Design by design

| # | Asset | Template | Match | Existing assets used | New assets used | What's still different |
|---|---|---|---|---|---|---|
| 1 | F1164-222 | Crushed foil teal | close | — | Scrawled stars | — |
| 2 | F60438-2089 | Offset grunge strike | close | Dot hem fade, Triangle | Glitch seam, Long blades | — |
| 3 | F1100-94 | Carbon felt | close | Scratches | Scrawled stars | — |
| 4 | F29096-4495 | Paper fold mint | close | — | Hatched facets | — |
| 5 | F8829-2742 | Spike crown magenta | partial | — | Spike burst, Wide blades | Reads as a burst from the centre; the reference's spikes are longer and sweep in from the edges. |
| 6 | P740208-2143 | Teal meander frame | close | Asanoha, Hexagon outlines, Triangle | Chevron line peak, Hex bracket frames | — |
| 7 | P932583-56 | Wireframe glass | close | — | Web triangles, Zigzag wires | — |
| 8 | F60438-2082 | Half and half dissolve | close | Dot hem fade | Glitch seam | — |
| 9 | F8829-2739 | Lightning blades | close | — | Wide blades, Long blades | — |
| 10 | F29096-3472 | Torn paint camo | close | Camo, Eroded grunge | Torn fragments | — |
| 11 | F29096-1262 | Smeared zigzag | close | — | Ikat chevrons | — |
| 12 | P740208-2093 | Twin strike V | close | — | Hex dots, Zigzag wires, Bolt wings | — |
| 13 | F29096-3606 | Painted wall | partial | — | Chunky brush, Brush scrapes | Brush marks are cleaner and more even than the reference's dry, textured strokes. |
| 14 | P945009-479 | Chunky key maze | partial | — | Maze pipes | The pipes run on a square grid; the reference curls them in bigger, looser spirals. |
| 15 | F29096-5410 | Feather columns | close | Fade | Line bundle zigzag | — |
| 16 | P803529-88 | Faceted metal | close | — | Crumpled facets, Hatched facets | — |
| 17 | P740208-2300 | Labyrinth towers | close | Maze, Checker | Hex dots, Pebble contours, Organic cells, Arch pillars | — |
| 18 | F29096-5984 | Hex snakeskin | close | Snake scales | Hex dots | — |
| 19 | F29096-3508 | Brushed bar shards | close | Stripes | Chunky brush, Torn fragments | — |
| 20 | P622752-477 | Pinstripe arrows | close | — | Striped arrowheads | — |
| 21 | F60438-2088 | Blade X with dot trail | close | — | Wide blades, Long blades, Dot trail | — |
| 22 | F29096-5940 | Neon pebbles | close | — | Pebble islands, Pebble contours | — |
| 23 | P740208-680 | Crossed lines | close | — | Line web, Web triangles | — |
| 24 | P1157961-911 | Stair hem fade | close | Fade, Maze | — | — |
| 25 | P1157961-848 | Line-bundle zigzag | close | — | Line bundle zigzag | — |
| 26 | P1279831-114 | Crimson dash fade | partial | Staggered dashes, Slash streaks | — | No reference image left to check against; built from the written analysis. |
| 27 | F29096-3607 | Burgundy dry brush | close | — | Feather streaks, Torn fragments | — |
| 28 | F29096-3509 | Cyan vein splash | close | Splatter | Vein cracks | — |
| 29 | P569214-834 | Soft ikat zigzag | close | — | Ikat chevrons | — |
| 30 | F29096-5823 | Pixel ikat | partial | Pixel rain | Pixel diamonds | Each pixel can only take the layer colour, so the multicoloured mosaic inside each diamond is one tone. |
| 31 | P1157961-874 | Silk marble | partial | Liquid marble | Smoke swirls | Swirls read as separate curls; true marbling needs a dense flow-field texture. |
| 32 | F60438-2084 | Cool blades | close | — | Wide blades, Long blades | — |
| 33 | F60438-2091 | Chromatic glitch seam | close | Dot hem fade | Glitch seam | — |
| 34 | P1279831-192 | Rising teeth | close | Stipple | Spike rows | — |
| 35 | F29096-3752 | Contour shards | close | Topographic, Triangle | Torn fragments, Chunky brush, Vein cracks | — |
| 36 | F29096-1260 | Splinter forest | close | Splinter camo, Stipple | — | — |
| 37 | F1035-3031 | Herringbone fade | close | Fade, Herringbone | — | — |
| 38 | F29096-1466 | Lightning stars | partial | Shards, Triangle dissolve, Burst, Star | — | No reference image left to check against; built from the written analysis. |
| 39 | F1164-502 | Diamond halftone band | close | Checker | — | — |
| 40 | P1087816-768 | Cube-star totem | partial | Linen, Tumbling blocks | Triangle totem, Hex bracket frames | The interlaced cube-star ornament is simplified to cubes, triangles and brackets. |
| 41 | P1338692-1288 | Hatched chevron rows | close | — | Hatched zigzag | — |
| 42 | P622752-706 | Sawtooth stripes | close | — | Notched stripes | — |
| 43 | F29096-4720 | Wiring tangle | close | — | Tangle lines | — |
| 44 | P1338692-1098 | Outline chevron columns | partial | Pinstripes | Arrow columns, Striped arrowheads | The reference stacks big filled arrow blocks; ours combine outlined arrows with striped arrowheads. |
| 45 | F29096-3814 | Vertical brush blues | close | — | Brush scrapes | — |
| 46 | F29096-1394 | Dot hex clusters | close | — | Hex dot clusters | — |
| 47 | P1279831-58 | Hatched cubes | close | — | Hatched cubes | — |
| 48 | F29096-6031 | Neon grass flow | partial | — | Scribble strokes, Tangle lines | Scribbles sit in separate patches; the reference packs long overlapping hatched strokes. |
| 49 | P740208-3118 | Folk band frame | partial | Mudcloth, Eroded grunge, Mecha frame | — | No reference image left to check against; built from the written analysis. |
| 50 | F29096-1253 | Volt camo | close | — | Jagged camo, Camo flecks | — |

Plain filled rectangles and ellipses aren't counted as assets in the table.

## What the library still can't do

These limits explain most of the partial matches:

- **One colour per pattern layer.** The multicoloured pixel mosaic of #30 needs one layer per colour, and the layers don't line up pixel for pixel.
- **No flow-field textures.** Real marbling (#31) and long overlapping hand strokes (#13, #48) are approximated with separate marks.
- **Interlaced ornaments** such as the cube-star totem in #40 are simplified to stacked triangles and frames.
- **Logos, crests and sponsor text** in the references are left out on purpose. The templates keep the usual TEAM and 23 text slots instead.

## How it was checked

- A side-by-side sheet showed each reference thumbnail next to the template rendered by the app's own `renderArtwork`. Recipes and assets were tuned over several passes.
- Tests:
  - `tests/designTemplates.test.ts` checks that there are 50 study templates, numbered 1–50, and that each applies to a layout and passes `validateDesign`. Applying throws if a recipe names a missing shape or pattern.
  - The existing check that no two templates are the same design in other colours still passes with the study templates included.
- `npx vitest run`: 120/120 pass. Both type checks pass, except a pre-existing error in `electron/supportVideos.ts`. `vite build` and `npm run test:e2e` pass.
