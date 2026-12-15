# Recreating designs #51–150 from the studio's assets

> **Removed 2026-12-11:** the assets and templates this document describes were deleted from the app. It is kept as research only. See `docs/ASSET-LIBRARY.md`.

This continues [`RECREATION-001-050.md`](RECREATION-001-050.md). The 100 references come from [`analysis-001-060.md`](analysis-001-060.md), [`analysis-061-120.md`](analysis-061-120.md) and [`analysis-121-180.md`](analysis-121-180.md).

**Where they are:** Studio → Design → Templates → **Study recreations**, which now holds all 150. They are `study-051` to `study-150`, each named `#n Name`. The source is `shared/studyTemplates51.ts`; the helpers shared with #1–50 are in `shared/studyKit.ts`.

## Short answer: the library mostly was enough this time

- **68 of 100** were built from assets that already existed, including the 28 tiles and 16 shapes added for #1–50.
- **32 of 100** needed something new. We added **12 pattern tiles** and **1 graphic shape** to the library.
- **Match level:** 70 close and 30 partial, judged side by side against each reference thumbnail. Every partial lists its remaining difference in the table below.
- All 100 references were available; none are missing.

Library totals: patterns 286 → **298**, shapes 90 → **91**.

## New assets

| Asset | Kind | Group | Made for |
|---|---|---|---|
| Flow lines | tile | Waves & curves | #54, #146, #149 hair-fine flow fields (also #51, #58, #86, #94, #105, #144) |
| Flow ribbons | tile | Waves & curves | #58, #99, #131 wavy bands and zebra streaks (also #79, #96, #140, #149) |
| Outline shards | tile | Esports & tech | #72, #90, #66 outline-only splinters and stars |
| Capsules and crosses | tile | Esports & tech | #132 rounded dashes and plus signs |
| Trace bundles | tile | Esports & tech | #62 parallel traces turning at 45° |
| Drip bars | tile | Stripes & lines | #63, #113 columns broken into staggered segments |
| Reed weave | tile | Stripes & lines | #150 crossing brush bundles |
| Crooked zigzags | tile | Stripes & lines | #95 thick doodled zigzags |
| Nested diamonds | tile | Geometric | #88 hypnotic diamond rings, one centre per cell |
| Hex meander | tile | Geometric | #141, #106 hexagons with broken inner rings |
| Stretched cells | tile | Geometric | #127 a web of outlines around wide cells |
| Feather swirls | tile | Nature & animal | #147 small chevron feather clusters |
| Sphere grid | shape | Esports frames | #134 a grid of squares bulging towards the middle |

All 12 tiles pass the library's look-alike test. Nested diamonds first failed it, too close to Checker at 0.939 against a 0.85 limit. Its rings now have growing gaps and alternating weights.

## Design by design

| # | Asset | Template | Match | Existing assets used | New assets used | What's still different |
|---|---|---|---|---|---|---|
| 51 | F29096-4818 | Marbled facets | partial | Triangles | Flow lines | Each facet in the reference has its own line direction; here the lines run across the facets. |
| 52 | F29096-1521 | Leaf web | close | Palm fronds, Feathers, Line web | — | — |
| 53 | F29096-4729 | Crowd mosaic | partial | Pixel rain, Pixel diamonds | — | The mosaic runs in straight columns; the reference groups its squares into diagonal flame shapes. |
| 54 | F29096-5126 | Ember flow | close | Fade | Flow lines | — |
| 55 | F29096-3746 | Graffiti burst | partial | Splatter, Brush scrapes, Vein cracks, Slash streaks | — | Less dense than the reference, whose black cracked splash covers most of the panel. |
| 56 | F29096-4783 | Sponge blocks | partial | Stipple | — | The blocks are filled with even dots; the reference uses a soft sponge print that fades out. |
| 57 | P803529-908 | Line chevron columns | close | Pinstripes, Feather chevrons, Striped arrowheads | — | — |
| 58 | F29096-6140 | Contour bands | close | — | Flow ribbons, Flow lines | — |
| 59 | P1279831-145 | Stippled steps | close | Tumbling blocks, Hatched cubes, Stipple | — | — |
| 60 | P1279831-62 | Whisper shards | close | Facets, Hatched facets | — | — |
| 61 | F29096-5499 | Pinstripe chevrons | close | Chevron, Pinstripes | — | — |
| 62 | F29096-4693 | Gold traces | partial | — | Trace bundles | The trace rings repeat on a grid; the reference bundles wander and cover more of the panel. |
| 63 | F29096-4713 | Melting barcode | close | — | Drip bars | — |
| 64 | F29096-1506 | Pink echo shards | close | Splinter camo, Stipple | Outline shards | — |
| 65 | P1279831-177 | Warm hatched zigzag | close | Fade, Hatched zigzag | — | — |
| 66 | F29096-1387 | Grunge mix | close | Scribble hatch, Hatched facets, Splatter, Zigzag wires | Outline shards | — |
| 67 | F29096-3769 | Peeling wash | partial | Squiggles, Eroded grunge, Dry brush, Brush scrapes | — | Reads as drips over blotches rather than one continuous vertical wash. |
| 68 | F29096-3738 | Fluid splash | partial | Liquid marble, Smoke swirls, Splatter | — | The reference is one big swirl around the centre; the marble here repeats evenly. |
| 69 | P740208-1189 | Torn lattice reveal | close | Zigzag wires, Splatter, Asanoha, Torn split | — | — |
| 70 | P1279831-320 | Gradient chevron columns | close | Fade, Chevron, Pinstripes | — | — |
| 71 | F29096-1259 | Eroded stripes | close | Herringbone, Distressed stripes, Eroded grunge | — | — |
| 72 | F29096-1491 | Neon outline shards | close | Shards, Halftone fade | Outline shards | — |
| 73 | F29096-6109 | Lava blobs | close | Pebble islands, Topographic, Pebble contours | — | — |
| 74 | P740208-1637 | Paint over hex | close | Hexagon outlines, Dry brush, Splatter | — | — |
| 75 | P1157961-1058 | Ivory monogram | partial | Quatrefoils, Curved piping | — | The side strokes are bolder than the reference's thin red flame lines. |
| 76 | P622752-703 | Sawtooth columns | close | Chevron, Pinstripes | — | — |
| 77 | F29096-3725 | Signal smear | partial | Speed bars, Staggered dashes, Stipple | — | Built from crisp dashes; the reference smears and dithers its streaks. |
| 78 | P569214-824 | Hatched houndstooth | close | Houndstooth, Pinstripes | — | — |
| 79 | P1281906-1147 | Tribal sash swirl | close | Shark teeth, Stripe sash | Flow ribbons | — |
| 80 | P740208-822 | Bolt repeat | close | Lightning bolts, Pinstripes | — | — |
| 81 | F29096-1458 | Yellow splinter camo | close | Splinter camo, Halftone fade | Outline shards | — |
| 82 | F29096-3602 | Red palm brush | close | Shards, Palm fronds, Brush scrapes | — | — |
| 83 | F1117-87 | Red straw | close | Grass, Scratches | — | — |
| 84 | F29096-5376 | Grunge checker | close | Checker, Eroded grunge, Stipple | — | — |
| 85 | F29096-4751 | Cracked ice | close | Splinter camo, Vein cracks, Crackle | — | — |
| 86 | F29096-4568 | Woven hatch | close | Scribble hatch | Flow lines | — |
| 87 | F29096-4068 | Lime roller | close | Stripes, Brush sash, Torn fragments, Vein cracks | — | — |
| 88 | P1157961-804 | Hypnotic diamonds | close | Zigzag | Nested diamonds | — |
| 89 | P740208-2011 | Fern frame | partial | Feather chevrons, Chevron | — | The side prints are plain chevrons; the reference uses bolder tribal blocks and a single fern spine in the middle. |
| 90 | P1279831-387 | Coral outline stars | close | Scratches, Scrawled stars | Outline shards | — |
| 91 | F29096-4737 | Bold maze | close | Maze | — | — |
| 92 | P857053-674 | Faint pinstripe shards | close | Facets, Pinstripes | — | — |
| 93 | P711165-46 | Spike mandala | partial | Jagged camo, Kaleido burst, Spike burst | — | The mirrored spike lattice is simplified; the reference repeats its tattoo spikes four ways across the whole panel. |
| 94 | P1111325-5563 | Red contour facets | close | Facets, Topographic | Flow lines | — |
| 95 | F29096-1351 | Zigzag doodle | partial | — | Crooked zigzags | The zigzags gather in clusters; the reference runs long strokes edge to edge. |
| 96 | F29096-3743 | Aqua ribbons | partial | Liquid marble, Smoke swirls | Flow ribbons | The marble is calmer than the reference's tight liquid swirls. |
| 97 | P945009-496 | Navy blades | partial | Long blades, Wide blades, Lightning blades | — | The blades are straighter; the reference bends each one into a jagged lightning shape with a white bevel. |
| 98 | P740208-3005 | Aztec side frame | close | Chevron, Greek key | — | — |
| 99 | F29096-5789 | Neon zebra flow | close | — | Flow ribbons | — |
| 100 | F29096-3817 | Gold-rimmed blobs | partial | Pebble islands, Pebble contours | — | Gold lines are contours around the blobs rather than a tight rim on each one. |
| 101 | F29096-5764 | Jungle leaf camo | close | Grass, Palm fronds | — | — |
| 102 | F29096-5639 | Crackle brush | close | Chunky brush, Crackle | — | — |
| 103 | F29096-4681 | Cobble cells | close | Giraffe, Crackle | — | — |
| 104 | F29096-5664 | Hot camo | close | Digital camo, Jagged camo, Pin dots | — | — |
| 105 | F29096-5187 | Blue agate | close | Liquid marble, Smoke swirls | Flow lines | — |
| 106 | F29096-4770 | Gold hex rings | close | Honeycomb | Hex meander | — |
| 107 | P740208-3067 | Ethnic side ribbons | close | Triangles, Triangle grid, Chevron, Zigzag | — | — |
| 108 | P711165-239 | Orange mandala | partial | Aztec steps, Kilim hooks, Big diamond, Kaleido burst | — | The distressed tribal blocks of the reference's mandala are simplified to a diamond and a star. |
| 109 | P740208-1275 | Shard totem | partial | Dash dot, Kaleido burst, Triangle totem | — | The totem is cleaner and sparser than the reference's dense mirrored zigzag shards. |
| 110 | P803529-174 | Glossy chevron stack | partial | Armour chevrons, Chevron | — | No light-to-dark shine inside each chevron. |
| 111 | P740208-625 | Gold brush bands | close | Triangles, Triangle grid, Brush sash, Splatter | — | — |
| 112 | F29096-3744 | Flag grunge | close | Eroded grunge, Torn fragments, Splatter, Branches | — | — |
| 113 | F29096-4724 | Pixel glitch columns | close | Pixel rain, Glitch scanlines | Drip bars | — |
| 114 | P932583-326 | Corner doodle | partial | Facets, Line web, Pebble contours | Outline shards | The corner doodle sits in a hard-edged box; the reference's doodle trails off unevenly. |
| 115 | F29096-4365 | Mesh splinter camo | partial | Splinter camo, Athletic mesh | — | The mesh fills the whole panel instead of only the camo pieces. |
| 116 | F29096-4806 | Stepped signal | close | Offset bars, Staircase, Hatch marks | — | — |
| 117 | F29096-5281 | Glow zigzag | partial | Chevron, Zigzag hem fade, Zigzag | — | The bands step in flat tones; the reference glows smoothly from the white centre line. |
| 118 | F29096-4956 | Code squares | close | Pixel rain | — | — |
| 119 | F29096-3724 | Pool marble | close | Liquid marble | — | — |
| 120 | F29096-3552 | Maze spray | partial | Maze, Splatter, Stipple | — | The spray patches are solid; the reference sprays them as fine speckle. |
| 121 | F29096-5866 | Pyramid lattice | partial | Pyramids, Diamonds, Diamond outlines | — | The large diamonds are drawn over the studs; in the reference they emerge from the studs as a moiré. |
| 122 | P740208-1346 | Maze sashes | close | Eroded grunge, Maze, Seigaiha, Hatch marks, Brush sash, Splatter | — | — |
| 123 | F29096-4721 | Low-poly red | close | Triangles, Facets | — | — |
| 124 | P622752-832 | Pinstripe chevron cut | close | Pinstripes, Striped arrowheads | — | — |
| 125 | F53876-34022 | Red jewel shards | close | Shards, Facets | — | — |
| 126 | F29096-1563 | Drip painting | partial | Splatter, Vein cracks, Rice grains | — | Lighter than the reference, whose black drip network covers most of the white. |
| 127 | F29096-4754 | Stretched web | partial | Pebble islands | Stretched cells | The web is angular; the reference's red outlines are rounded and wrap each blue cell. |
| 128 | P1279831-186 | Zigzag rows | close | Fade, Zigzag | — | — |
| 129 | F29096-4653 | Dried earth | partial | Topographic, Crackle, Pebble contours | — | Contours are even lines; the reference erodes them into jagged earth shapes. |
| 130 | P740208-1355 | Wave sashes | close | Palm fronds, Maze, Seigaiha | — | — |
| 131 | F29096-5763 | Blue-orange streaks | close | Tiger stripes | Flow ribbons | — |
| 132 | F29096-1570 | Capsule particles | close | — | Capsules and crosses | — |
| 133 | F29096-1547 | Memphis confetti | close | Memphis | — | — |
| 134 | F1217-1221 | Sphere tunnel | partial | Radial glow | Sphere grid | The squares are one colour; the reference shifts them from yellow in the middle to blue at the rim. |
| 135 | F29096-3668 | Pink-edged chevrons | close | Marble, Chevron, Zigzag | — | — |
| 136 | P614920-107 | Dark X shards | close | Shards, Pinstripes, Diamond outlines | — | — |
| 137 | F1035-7419 | Halftone polygons | close | Facets, Triangles, Halftone fade | — | — |
| 138 | P1279831-152 | Dotted purple camo | close | Jagged camo, Pin dots | — | — |
| 139 | P803529-943 | Cream zigzag | close | Zigzag | — | — |
| 140 | F29096-4740 | Streak fade | partial | — | Flow ribbons | The streaks are thinner and fade out more evenly than the reference's bold yellow strands. |
| 141 | P609991-140 | Hex meander | close | — | Hex meander | — |
| 142 | P246995-812 | Mint dot trails | close | Palm fronds, Dotted lines, Dash dot | — | — |
| 143 | P1279831-23 | Dark kilim | close | Aztec steps, Kilim hooks | — | — |
| 144 | F29096-6061 | Leopard scribble | partial | Scribble hatch, Leaves, Leopard | Flow lines | Leopard spots spread evenly; the reference gathers them in patches over a busier grey scribble. |
| 145 | P983952-586 | Aztec star mandala | partial | Aztec steps, Kaleido burst | — | One star in the middle; the reference mirrors Aztec triangles across the whole panel. |
| 146 | F29096-1571 | Root lines | close | — | Flow lines | — |
| 147 | F29096-1453 | Feather swirls | close | — | Feather swirls | — |
| 148 | F29096-6110 | Ripped poster | close | Halftone fade, Torn sash | — | — |
| 149 | F29096-6149 | Vein bundles | close | — | Flow lines, Flow ribbons | — |
| 150 | F29096-1457 | Reed weave | close | — | Reed weave | — |

Plain filled rectangles and ellipses aren't counted as assets in the table.

## What still holds the partial ones back

- **Light and shading inside a shape.** The engine has no gradient within a single chevron, facet or square (#110, #117, #134), so glossy and glowing looks come out flat.
- **Pattern inside a pattern.** A pattern can't be clipped to another pattern's pieces. Mesh inside camo (#115) and lines running per facet (#51) end up covering the whole panel instead.
- **One-off compositions.** A single central swirl or mandala (#68, #93, #108, #145) gets approximated with repeating tiles and one shape.
- **Soft, sprayed texture.** Sponge and spray prints (#56, #120) come out as crisp dots and solid blobs.
- **Logos, crests and sponsor text** are left out on purpose. The templates keep the usual TEAM and 23 text slots.

## A pitfall worth knowing when writing recipes

- **Sizes are relative to the box.** A recipe's `size` is measured against the layer's own box, not the panel. A pattern inside a narrow side strip therefore needs a much larger size, roughly 1 for a strip 8–14% wide.
- **Bar tiles run vertically at angle 0.** Glitch scanlines, Speed bars and Staggered dashes all need `angle: 90` to run across the panel.

## How it was checked

- Each design went on a side-by-side sheet: the reference thumbnail next to the template drawn by the app's own `renderArtwork`. We checked and retuned all 100 in batches of eight.
- `tests/designTemplates.test.ts` now expects 150 study templates, numbered 1–150, and checks that each applies to a layout and passes `validateDesign`.
- `npx vitest run`: 120/120 pass. Both type checks pass, except a pre-existing error in `electron/supportVideos.ts`. `vite build` and `npm run test:e2e` pass.
- In the running app, the Study recreations group shows 150 templates with thumbnails.
