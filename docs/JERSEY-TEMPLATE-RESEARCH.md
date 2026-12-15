# Jersey template research and plan

> **Removed 2026-12-11:** the assets and templates this document describes were deleted from the app. It is kept as research only. See `docs/ASSET-LIBRARY.md`.

December 2026. Why the Studio templates and element library look the way they do.

## What was studied

About 1,100 jersey designs:

- **Magnific:** 726 results across the searches "jersey background pattern", "sublimation jersey design" and "esports jersey pattern".
- **Pinterest:** about 360 pins across "sublimation jersey design" and "basketball jersey design sublimation".

They were reviewed as contact sheets of 128 at a time. Nothing was copied: the study looked at how designs are built, not at any single design.

## What jersey designs are made of

Almost every design is the same stack of four layers:

1. **A body graphic.** One large shape sets the look.
2. **A treatment.** The graphic is drawn solid, as a two-colour gradient, filled with a pattern, as an outline over a tint, or as an echo (offset copy behind it).
3. **A base.** The panel colour is flat, faded top to bottom, faded diagonally, or dissolved with halftone dots.
4. **A texture and trim.** A tone-on-tone pattern at low strength, plus small trim such as a collar band, hem stripes, side pipes, a number ring, chest lines, shoulder bars or a corner tag.

How common each family of body graphic was, most common first:

| Family | Typical graphics |
|---|---|
| Esports / angular | Shards, spikes from the hem, twin blades, fangs, shoulder wings, claw slashes, halo rays, tech panels, glitch bars, pixel dissolve, arrow stacks |
| Grunge & paint | Torn splits, dry-brush sashes, paint splashes and splatter, scratches |
| Fades | Bottom-up gradients, halftone dissolves, diagonal fades |
| Waves & curves | Wave splits, swooshes, ribbons, corner sweeps, scalloped hems, liquid/marble, topographic lines |
| Classic kits | Yokes, V yokes, hoops, sashes, halves, side panels, chevrons, chest bands, pinstripes |
| Nature & wild | Mountains, flames, tiger/zebra/leopard/snake prints |

## What the app was missing, and what changed

### Shapes

Before, the library only had badges and thin bands. Added 27 panel graphics in `shared/graphics.ts`, shown in **Elements → Shapes**:

Spikes, Shards, Twin blades, Torn split, Mountains, Flames, Brush sash, Paint splash, Lightning split, Claw slashes, V yoke, Halo rays, Tech panel, Slash trio, Wave split, Arrow stack, Corner sweep, Glitch bars, Tiger sides, Double swoosh, Shoulder wings, Big diamond, Fangs, Steps, Scallop hem, Pixel fade, Ribbon wave.

Each one is a recolourable path, so it can also take a gradient, a pattern, or an outline.

### Patterns

**Added 6**, all common in sublimation designs:

- Brush strokes
- Splatter
- Shards
- Digital camo
- Circuit
- Facets (low-poly)

**Removed 15** that suit party or kids' prints rather than kits, or that print as noise:

- Ice cream, Cherries, Mushrooms, Smileys, Music notes, Card suits, Dice, Sprinkles, Lanterns, Butterflies, Cactus, Pixel hearts, Bunting
- Grain and Dust (these print as dirt)

Old designs that used a removed pattern still draw exactly as before, because each layer keeps its own tile.

The library now has 234 patterns. The uniqueness test still passes: no two patterns look alike, even shifted, mirrored, turned or resized.

### Templates

**Before:** the templates were 15 layouts repeated in different colourways, which is why so many looked identical.

**Now:** there are 342 templates. Each one is one of 38 body graphics combined with a treatment, a base, a trim, a texture and a colourway:

- Any two templates on the same graphic differ in at least two of treatment, trim, base and mirroring.
- With colours stripped away, no two templates draw the same front.
- Every pattern in the library appears in at least one template, so browsing the panel also checks the patterns.

All three rules are enforced in `tests/designTemplates.test.ts`.

## Known limits and next ideas

- **No real flip on layers.** Mirrored graphics are made by rewriting the path, using `mirrorPath`.
- **Linear gradients only.** Radial glows, which are common behind numbers, would need a new gradient kind.
- **Pattern size inside small shapes.** Pattern size is relative to the layer's shorter side, so a pattern inside a thin shape gets small. Templates compensate for this, but a user adding a pattern to a thin shape will see it shrink. A panel-relative size option would fix that.
- **No hand-drawn art.** Mascots, ornate filigree and Maori/tribal art need drawn artwork, or the vector extractor run on an uploaded image. Procedural shapes can't produce them.
