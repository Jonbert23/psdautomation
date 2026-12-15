# Studio asset library

**Status, 2026-12-11:** the old library (302 patterns, 100 shapes, 12 basic shapes, 1,100 templates) was deleted at the owner's request because it produced weak designs. It is being rebuilt one "Made for" category at a time. The first is **Esports & gaming**, built from the 391-pin study in `docs/esports-kb/` (see `SYNTHESIS.md`).

## Esports & gaming (all tagged `madeFor: ["esports"]`)

| What | Count | File |
|---|---|---|
| Elements (shapes) | 111 | `shared/esportsLibrary.ts` (blades, yokes, sashes, flames, shards, colour blocks), `shared/esportsMore.ts` (placeholder logos, name plates, number backdrops, HUD marks, arrows, wings, bands, grunge, clusters) |
| Patterns | 121 | the same two files: 100+ original repeat tiles plus built-in kinds (halftone fades, gradients, stripes, camo, metallic) |
| Templates | 136 | `shared/esportsTemplates.ts` |
| Placeholder logos | 26 of the 111 elements | 6 crests and 20 frame-and-emblem badges (`es-crest-*`, `es-logo-*`) |

Geometry helpers (rings with correct hole winding, beziers, tapered ribbons, seeded randomness, `fitPath`) are in `shared/esportsGeometry.ts`. Every outline is fitted to its 0–100 box, so nothing spills past a layer's edges.

### Templates

- **Each template has its own structure.** It has its own main graphic in its own place, a supporting piece no other template pairs with it, and its own background texture. `tests/esportsLibrary.test.ts` fails if two templates share a main graphic and placement, a set of pieces, or a texture.
- **Front:** the team logo on the wearer's left chest, a sponsor logo on the other side, and "TEAM NAME" under them. Each logo has a halo in the base colour so it reads on any graphic. Every fourth template puts the name on a plate.
- **Back:** its own layout. The front's graphics carry round from the other side, as on a sublimated kit; anything in the name and number area is faded, and the player's name always has an outline.
- **Sleeves:** the background texture and washes, plus a cuff.
- **Lettering:** each template sets fonts for the team name, number and player name. The fonts are bundled through `@fontsource` (all OFL 1.1, except Permanent Marker, which is Apache 2.0): Russo One, Orbitron, Audiowide, Black Ops One, Teko, Saira Stencil One, Graduate, Pirata One, Permanent Marker and Chakra Petch, alongside the existing Bebas Neue, Anton and Oswald.
- **Whole library used:** a test checks that every esports element and pattern appears in at least one template.
- **Palettes:** 18 palettes from the research families: Inferno, Ice, Toxic, Royal violet, Gold reserve, Arctic, Ember, Abyss, Synthwave, Crimson, Volt, Blood on bone, Cobalt, Monochrome, Amethyst, Heritage green, Blaze and Heritage maroon.

### Engine additions (`shared/designTemplates.ts`)

`DesignTemplate` gained `back` (back layers), `type` (fonts), `crest` (team logo), `sponsor` (sponsor logo) and `plate` (name plate). `templatePart` takes the panel's aspect ratio, and `applyTemplate` takes a per-part map of aspect ratios, so logos stay round on the real panels. Templates without these fields still work as before.

The Templates panel shows each template's front and back side by side (`src/studio/editor/TemplateBrowser.tsx`).

## Rules for adding assets

- **Original only:** never trace a reference; use no real team, sponsor or brand names or logos; use placeholders.
- **One-sided shapes:** draw symmetric graphics as one side in a tight box, and place a mirrored copy (`flip: true`) for the other side. Never draw a shape with a large empty middle.
- **Reference-led:** when the owner gives reference photos, draw new assets that match them, not generic reuses.
- **Tests:** `tests/elements.test.ts`, `tests/designTemplates.test.ts` and `tests/esportsLibrary.test.ts`.

**Saved designs are not affected** by library changes: each layer stores its own outline and pattern.

## Studied set (designs 1–100)

`shared/esportsArt.ts` is generated. To change it, edit `scripts/art/elements.py` or `patterns.py`, then run:

    ~/.agents/skills/image-to-svg/.venv/bin/python -I scripts/art/build.py [preview.html]

How the art is made:
- Every element and texture is drawn as an original high-resolution ink mask; nothing is traced from the references.
- The image-to-svg skill's contour pipeline vectorizes each mask.
- `vectorkit.py` rebuilds the result as smooth cubic curves: real corners (blade tips, block corners) stay sharp, everything between them is smoothed, and pattern tiles are clipped so they repeat without seams.
