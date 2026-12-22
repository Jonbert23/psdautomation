# 3. Pattern techniques (generated)

How patterns are arranged, layered, scaled and distributed.

Generated from `techniques/patterns.jsonl` and the reference records; edit those, not this file.

25 techniques; 191 observations from references.

## PAT-001 · Tone-on-tone base texture

**Principle.** A repeat pattern printed only a few value steps away from its own base colour reads as fabric, not as a graphic, so it fills large plain areas without competing with the hero or the lettering. It is the default surface of the library: most references carry one.

**How, with our assets.** Put the pattern on the base layer (bottom of the stack, z below every shape) over the full panel [0, 0, 1, 1] and leave `size` unset so the catalogue scale applies. Two ways to set strength. (a) Full opacity with an ink 10 to 25 levels (of 255) from the base: es-tx-d113-hex #2a2627 on #1d191a (scale 0.27113); es-tx-d118-swell-stripes #050505 on #121212 (0.2053); es-tx-d045-tri #1d1d1d with es-tx-d045-hex #111111 on #020202 (0.49732); es-tx-d030-honeycomb #35341d on near-black (0.2234); es-tx-d088-plus #325255 on #1b3638 (0.20005); es-tx-star-lattice #052854 on navy (0.2346); on light grounds es-tx-d014-star-lattice #e6e6e6 on white (0.52575), es-tx-d076-honeycomb #dbdbdb (0.57775), es-tx-d057-pines #e0dbdd (0.83), es-tx-pinstripes-fine #faf1d0 on cream #ebe2be (0.09418). (b) Pure white or black ink at low opacity: es-tx-d055-cubes white 0.06 with es-tx-d055-cubetops white 0.025 on black; es-tx-d061-hex white 0.04. The app's generic fallback is white at 0.09 on a dark base and black at 0.07 on a light one; treat those as upper limits for a mesh that runs behind the number. Keep the line width of the pattern near 0.2 to 0.4 panel units so it stays below the lettering stroke.

**When.** Every style; especially large plain areas (black bodies, white fields) that would look empty, and any design that must carry a name and number over the texture.

**Avoid.** Contrast above about 30 levels, or a lighter ink on a mid tone, turns the texture into a second graphic that fights the hero and the number (R030, a weak rebuild, puts a full-opacity olive honeycomb under yellow stripes and circuit plates and reads busy). Do not stack two tone-on-tone patterns of the same scale; they make moire instead of richness. On pale colours a white ink vanishes: shift the ink a few levels darker instead.

**Seen in.** R003, R004, R005, R006, R014, R030, R032, R045, R051, R054, R055, R057, R060, R061, R075, R076, R078, R084, R088, R096, R098, R105, R109, R113, R117, R118, R129

**Assets.** `es-tx-d113-hex`, `es-tx-d118-swell-stripes`, `es-tx-d045-tri`, `es-tx-d045-hex`, `es-tx-d014-star-lattice`, `es-tx-d076-honeycomb`, `es-tx-d055-cubes`, `es-tx-d055-cubetops`, `es-tx-star-lattice`, `es-tx-d088-plus`, `es-tx-d057-pines`, `es-tx-pinstripes-fine`

- 2026-12-15: O016: es-tx-d021-topo at 0.06 opacity fading downward echoes the liquid field without spots.
- 2026-12-15: O019: es-tx-pinstripes-fine at 0.05 on cream, and cream pinstripes at 0.16 inside the burgundy hem hoop.
- 2026-12-15: O021: O021: es-tx-d088-plus in the accent at 0.06 on navy gives a screen grid without touching legibility.
- 2026-12-15: O022: O022: es-tx-pinstripes-fine black 0.03 on ivory gives a cloth feel with no visible pattern.
- 2026-12-15: O024: O024: es-tx-d045-tri in white at 0.05 on #0c1113 reads as fabric and is a fresh alternative to hex mesh under blades.
- 2026-12-15: O030: O030: es-tx-d053-maze platinum at 0.05 drawn above the masks keeps the texture continuous over the base-colour cover rects.
- 2026-12-15: R129 (upload): warm light grey #ebe9e7 dry-brush on white at about 24 % coverage stays one value step off the base, so it fills the whole panel under a two-ink hero without competing.
- 2026-12-16: O046: O046: the owner's hatched facet background (es-up-b-mxoipfua-ssuwro) at 0.07 in emerald, over a boxless pine streak texture at 0.035 for the sleeves.
- 2026-12-16: O049: O049: es-tx-d5-tri-outline at 0.035 in rose gold on wine is just visible as a deco lattice.

## PAT-002 · Collar-down texture fade

**Principle.** A texture that is strongest at the collar and gone before the number gives the top of the kit surface and leaves the chest calm, with no visible border between textured and plain ground.

**How, with our assets.** Use the texture tuple's band form [pattern, scale, opacity, ink, centre, tiles] with the band centre at or near the collar: the app builds two boxes exactly one tile band tall that fade out upward and downward from the centre. The fade reaches tiles x scale x 0.8 of the panel height below the centre. Recorded settings: es-tx-d018-honeycomb scale 0.117, ink #d3dcde, centre 0, 6.07 tiles (gone by y 0.57); es-tx-d040-hex scale 0.5879, #c9c9c9, centre 0, 1 tile (gone by y 0.47); es-tx-d118-hex scale 0.1156, #4e4e4e, centre 25 units, 4 tiles (peak y 0.20, gone by y 0.57); es-tx-d021-topo scale 1.0 at full opacity with centre 0 and 0.856 tiles, layered over a flat copy at 0.26. For a fade that is crisp at the top then dies within a short distance, cover the texture with a base-colour solid band rising in opacity (es-tx-d039-solid scale 0.46 at centre 99.8, and 0.88 at centre 122, over es-tx-d039-hex) or with 16 stacked full-width base-colour pieces at opacity steps of 1/16 (es-ref-036f01 to es-ref-036f16). Shaped versions use opacity-step pieces: es-ref-071h0 to h5 (cubes 1.0 down to 0.15), es-ref-110l0 to l6, es-ref-063b (halftone shrinking to nothing by y 0.51).

**When.** Light or dark bodies where the hero sits low (burst, hem-rise, claws from below) and the upper chest needs some surface; pairs naturally with a hem-rising graphic.

**Avoid.** The front number sits at y 0.30 to 0.52: a fade whose reach passes y 0.45 at more than half strength puts texture inside the digits. With tone-on-tone ink a residue under the name (y 0.13 to 0.23) is acceptable; with a contrasting ink it is not. Do not start a strong fade exactly at y 0 on a design whose collar already carries a heavy yoke: the texture is then hidden where it is strongest.

**Seen in.** R018, R021, R028, R036, R039, R040, R063, R071, R073, R092, R110, R118

**Assets.** `es-tx-d018-honeycomb`, `es-tx-d040-hex`, `es-tx-d118-hex`, `es-tx-d039-hex`, `es-tx-d039-solid`, `es-tx-d021-topo`, `es-ref-036f01`, `es-ref-036f16`, `es-ref-071h0`, `es-ref-063b`, `es-ref-110l0`

## PAT-003 · Hem-rising texture fade

**Principle.** Texture that grows toward the hem adds visual weight low on the body, grounds the design and keeps the chest marks clean; the base reads heavier at the bottom, which is how a garment is expected to hang.

**How, with our assets.** Band tuple with the centre at the hem (125 units): only the upper half of the band is on the panel, fading out upward over tiles x scale x 0.8 of the height. Recorded settings: es-tx-d012-hex scale 0.65791, #d5d5d5 on white, centre 125, 1.2962 tiles (visible from y 0.32, full at the hem); es-tx-d106-dots scale 0.022256, #201617, centre 118.3, 15 tiles (from y 0.68); es-tx-d017-grunge scale 0.5, #bebebe, centre 115, 0.84 tiles; es-tx-d034-swirl stacked twice at centre 125, 0.9 tiles at opacity 1.0 and 1.2 tiles at 0.5, so cover rises in two overlapping steps. Shaped or stepped versions: es-ref-101e00 to e12 (13 stacked steps fading a chevron lane in below the hexagon point), es-ref-044p0 to p3 (cube field at 0.3, 0.6, 0.83, 1.0, stepped along rhombus edges), es-ref-029d (dot area rising row by row from y 0.62), es-ref-103d (hex dots growing linearly from y 0.44), es-ref-110h01 to h11 (grid lines whose opacity is set by their height).

**When.** Designs with a calm upper chest and a hero at the shoulders or collar; light bodies that need weight at the bottom; under a hem-rise graphic to extend it.

**Avoid.** A hem band that starts above y 0.52 at visible strength runs into the bottom of the number. On the back the number reaches y 0.62, so keep the visible start below that on designs that print the same texture front and back. Do not combine a hem-rising fade and a collar-down fade of the same pattern and ink: the panel then reads as an evenly textured field with a hole, not as two intentional zones (use different patterns, as R110 does).

**Seen in.** R012, R017, R029, R034, R044, R101, R103, R106, R110, R111

**Assets.** `es-tx-d012-hex`, `es-tx-d106-dots`, `es-tx-d017-grunge`, `es-tx-d034-swirl`, `es-ref-101e00`, `es-ref-101e12`, `es-ref-044p0`, `es-ref-044p3`, `es-ref-029d`, `es-ref-103d`, `es-ref-110h01`

- 2026-12-14: O002: halftone dots (es-tx-d106-dots) rising over y 0.52-1.0 at opacity 0.3 gave a soft hem glow that stays clear of the number.
- 2026-12-15: O011: O011: violet hex at 0.22 plus violet halftone at 0.28, both fading up from the hem, glow under the bolts on a near-black base.
- 2026-12-15: O012: O012: es-tx-d024-hex at 0.05 from y 0.55 fading up grounds the bolt fans without a solid hem shape.
- 2026-12-15: O018: es-tx-d056-rings at 0.14 fading upward from y 0.55 behind a hem hero reads as glow on #0b1030.
- 2026-12-15: O020: O020: es-tx-d016-maze in gold at 0.12 inside a hem rect with an opacity fade is a barely visible glow between the bolts; it enriches the hem without a second motif.
- 2026-12-15: O028: O028: es-ref-069t triangle halftone at 0.07 silver, turned to rise from y 0.46, plus an unturned copy at 0.06 from the collar, gives top light and a transition without round dots.

## PAT-004 · Focal glow in a lattice

**Principle.** One lattice drawn twice, a base-ink copy everywhere and a lighter copy that peaks at one point and fades away, makes the texture itself act as a light source; the eye goes to the brightest cells, so the glow places the focal point without any extra shape.

**How, with our assets.** Bottom: the lattice in an ink near the base at full strength over the whole panel. Above it: the same pattern, same scale and same phase, in a lighter ink, limited to a band or ellipse. Vertical glow by the band tuple: es-tx-honeycomb-fine scale 0.2257, #8c969a, centre 50.75 units, 2 tiles; es-tx-d024-hex scale 0.86936 black at 1.0 then #7c7c7c centre 38.43, 0.38 tiles; es-tx-d084-hex scale 0.11638, #e6e1d9 at 0.75, centre 79, 2.578 tiles; es-tx-d087-hex scale 0.2321, #bdbdbd, centre 29.05, 1.12 tiles (a band that fades in and out). Elliptical or point glows need stacked opacity pieces of the lattice, 7 to 12 steps, each a smaller ellipse: es-ref-009h0 to h7, es-ref-015h1 to h9, es-ref-019p01 to p11, es-ref-046wh1 to wh7, es-ref-084h0 to h7, es-ref-087h00 to h11. Inverse form: brighten the whole lattice and darken toward the edges with 14 to 20 nested base-colour vignette steps (es-ref-109v01 to v14 over es-tx-d109-hex, brown #6a3717 on charcoal). A glow from below the hem lights a dark body upward (es-ref-089g00 to g11 under es-ref-089h).

**When.** Dark bases with a mesh (black, navy, charcoal); behind the V point of a yoke, behind a sponsor or crest, inside a dark chest panel; esports and tech-HUD looks.

**Avoid.** A bright glow centred inside the number zone (y 0.30 to 0.52) lowers the digits' contrast: keep the peak line contrast under about 25 % of the number's, or centre the glow just above or below the digits (R087 peaks at y 0.50 inside a dark panel and stays at #3a3a3a on black). Two copies out of phase double the lattice and look like an error; never rescale or shift the glow copy. One glow per colour field at most.

**Seen in.** R002, R009, R015, R017, R019, R024, R025, R046, R084, R087, R089, R104, R109

**Assets.** `es-tx-honeycomb-fine`, `es-tx-d024-hex`, `es-tx-d084-hex`, `es-tx-d087-hex`, `es-tx-d109-hex`, `es-ref-009h0`, `es-ref-087h00`, `es-ref-087h11`, `es-ref-089g00`, `es-ref-109v01`, `es-ref-046wh1`, `es-ref-084h0`

- 2026-12-14: O004: six nested ellipses of es-tx-d113-hex, opacity 0.06 rising to 0.18 at the centre (0.5, 0.36), read clearly behind the number on #0a1412; steps of 0.05-0.08 were too faint.

## PAT-005 · Layered base texture stack

**Principle.** Two or three weak textures at different scales read as one rich material, where a single strong texture would read as a pattern; each layer stays under the noticing threshold and the combination gives depth.

**How, with our assets.** Order the tuple list bottom to top: coarse or irregular layer first, a stripe grain next, a fine mesh on top. Recorded stacks: es-tx-swell-bands #f2f2f2 (0.20625) then es-tx-honeycomb in the base white (0.2257) to knock the bands into hex dashes, then es-tx-honeycomb-fine #8c969a as a chest band; es-tx-d009-bars #0f375b (0.20631) then es-tx-d009-hex (0.11844) in the base navy; es-tx-d019-stripes #1f1f1f (0.245248) then es-tx-d019-hex black at 0.32; es-tx-d024-stripes #141414 (0.22408) then es-tx-d024-hex black (0.86936); es-tx-d061-grunge black 0.2, es-tx-d061-pins black 0.1, es-tx-d061-hex white 0.04; es-tx-d010-tiger #383838 under es-tx-d010-hatch black at 0.65; es-tx-d118-swell-stripes then es-tx-d118-hex. The knock-out trick: drawing the top lattice in the exact base colour cuts the layer below into pieces without adding any new colour. Keep the scale ratio between layers at about 2 or more so they do not beat against each other.

**When.** Dark premium bodies (carbon, charcoal, navy) and plain white bodies that need more than one surface; tech, aggressive-blade and fire looks.

**Avoid.** More than three layers, or layers at the same scale, produce moire and mud. Every layer must stay low: if one layer is visible from arm's length, it is no longer a base. The stack goes under everything; never let a stack layer sit above a hero shape.

**Seen in.** R002, R009, R010, R015, R019, R024, R061, R064, R118

**Assets.** `es-tx-swell-bands`, `es-tx-honeycomb`, `es-tx-honeycomb-fine`, `es-tx-d009-bars`, `es-tx-d009-hex`, `es-tx-d019-stripes`, `es-tx-d019-hex`, `es-tx-d024-stripes`, `es-tx-d024-hex`, `es-tx-d061-grunge`, `es-tx-d061-pins`, `es-tx-d061-hex`, `es-tx-d010-tiger`, `es-tx-d010-hatch`

## PAT-006 · One pattern language across zones

**Principle.** Repeating the same pattern in every zone but changing its key (ink, value, opacity or scale) ties frame, body and accents into one cloth while still separating them; the zones contrast in value but agree in language.

**How, with our assets.** Choose one pattern, then give each colour field its own version: lighter key in side panels (es-ref-036pg, #9444c2 on #af60dd beside the body's es-tx-d036-rowa); black in the side panels and light grey in the chest (es-ref-053z with es-tx-d053-maze #cdcdcd); inverted ink across a split (es-ref-058c dark on grey, es-ref-058d grey on dark); a neutral ink at partial opacity over both halves so it reads light on white and dark on black (es-ref-073d #595959 at 0.302); the opposite ink on the opposite field (es-tx-d055-cubes white 0.06 on black, es-ref-055b black 0.09 on the white yoke); the same cell texture on a dark corner and a light body (es-ref-093d, es-ref-093f); per-field scale (es-ref-046wh1 3.9-unit cells on white, es-ref-046rh1 2.6 on red, es-ref-046bh1 2.5 on black); a smaller pitch inside the accent (es-ref-015q1, 2.2 units, against 3.9 on the base); near-invisible outside and glowing inside a shield (es-tx-d019-hex at 0.32 outside, es-ref-019p01 inside). Light and dark versions of one camo language also count (es-ref-041p on white, es-ref-041r on navy).

**When.** Split-field, framed-shield and side-frame layouts, where two or three colour fields must read as parts of one kit.

**Avoid.** Changing the pattern and the key at once breaks the link; change one variable. Keep the phase continuous where two zones meet, or the join shows as a seam. Scale changes smaller than about 30 % look like a mistake rather than a choice.

**Seen in.** R015, R019, R036, R041, R042, R046, R053, R055, R058, R073, R093

**Assets.** `es-tx-d036-rowa`, `es-ref-036pg`, `es-tx-d053-maze`, `es-ref-053z`, `es-ref-058c`, `es-ref-058d`, `es-ref-073d`, `es-tx-d055-cubes`, `es-ref-055b`, `es-ref-046wh1`, `es-ref-015q1`, `es-ref-019p01`, `es-ref-041p`, `es-ref-041r`

## PAT-007 · Texture clipped into a shape or confined to frames

**Principle.** Putting a loud or detailed texture only inside one silhouette or inside the frame zones contains its energy: the shape gains a material, the rest of the kit stays calm, and the lettering area is protected by construction.

**How, with our assets.** In the app a recipe layer may name a library shape and a pattern together; the pattern is drawn inside that shape's outline in `ink`. Leave `size` unset so the cells keep the panel-wide pitch (the app scales the catalogue value by the box's shorter side); an explicit `size` is relative to the box and will enlarge the cells in small shapes. Alternatives: lay the texture over the panel and cover the outside with base-colour pieces above it (es-ref-012w, plain white margins beside es-tx-d012-hex; es-ref-056m, a black cover beside the es-tx-d056-rings fields); or use a library piece that already holds the clipped texture (es-ref-078w graffiti in a disc, es-ref-096f1 batik in yoke and side panels, es-ref-047h15 hex rings in the yoke, es-ref-030t circuit inside plates, es-ref-099h herringbone in a navy blade, es-ref-027c honeycomb in black fangs, es-ref-104w graffiti inside side panels within a 2.6-unit base-colour border, es-ref-053z maze in side panels, es-ref-115t0 topo in side panels). Frame zones that suit this: side panels x 0 to 0.2 and 0.8 to 1, the yoke above y 0.12, and the hem below y 0.62.

**When.** Side-frames and framed-shield layouts; graffiti, batik, camo or circuit fills that would be too loud as an allover; large solid hero shapes that look flat.

**Avoid.** A shape with a busy fill that crosses the number area (x 0.2 to 0.8, y 0.30 to 0.52) defeats the purpose. Leave a solid border in the shape colour or base colour (R104 uses 2.6 units) so the fill does not touch the outline and the edge stays clean. Small shapes need a finer pattern, not the same tile enlarged.

**Seen in.** R007, R012, R026, R027, R030, R047, R053, R056, R078, R082, R096, R099, R104, R115, R136

**Assets.** `es-ref-012w`, `es-ref-056m`, `es-ref-078w`, `es-ref-096f1`, `es-ref-047h15`, `es-ref-030t`, `es-ref-099h`, `es-ref-027c`, `es-ref-104w`, `es-ref-053z`, `es-ref-115t0`, `es-tx-d012-hex`, `es-tx-d056-rings`

- 2026-12-15: O009: O009: two patterns clipped into the same shield, one fading down from the collar and one up from the base, light it from both ends and leave the number band darkest.
- 2026-12-15: O015: O015: es-tx-d081-graffiti inside es-ref-053 at #3a3a3a on #151515 keeps all glyphs inside the frame zones.
- 2026-12-15: O017: Clipping a textile pattern into a rotated rect (h 0.13) with a darker fill underneath makes a woven strip; frame it with rule pairs to hide the clip edge.
- 2026-12-15: O029: O029: fair-isle rows (es-ref-006db) confined to a madder band with saffron rules above and below; tiling the piece four times keeps it seamless across the width.
- 2026-12-15: R136 (upload): a regular gold dot grid clipped inside gold-outlined flame shapes tints large shapes while keeping the accent light.
- 2026-12-15: O032: O032: the R127 twill (es-up-p-mxob4lpk-aee6lk, size 0.025, base-colour ink at 0.45) confined to the steel plates makes them read as a separate material from the scratched body.
- 2026-12-15: O033: O033: the uploaded grunge-halftone repeat (es-up-p-mxob2vjq-54ks5x) inside narrow side rects at x 0.14-0.23, faded upward at 0.75, reads as print grit above the fork tips.

## PAT-008 · Coverage-graded halftone fade

**Principle.** Dots whose size follows a smooth density map give a print-native fade between two flat colours: no blend, no transparency, crisp edges at any print size, and the comic or screen-print character of the dot becomes part of the style.

**How, with our assets.** Set a density envelope first (linear by row, radial, or a smoothed noise map), then size the dots on one lattice from it. Lattice: square or staggered, often turned 30 to 45 deg (es-tx-d106-dots at 30 deg, pitch 0.276 units; es-ref-031d01 to d16 45 deg grid, 1.7 units; es-ref-068c to f 45 deg, 2.4 units). Directions seen: shrinking from the collar to nothing by y 0.51 (es-ref-063b, 3.2-unit pitch, dots up to 2.35) or by y 0.64 (es-ref-073d); growing toward the hem (es-ref-029d, es-ref-103d hex dots, es-tx-d106-dots band from y 0.68); shrinking toward the chest from both collar and hem (es-tx-d056-rings, hex rings at 0.45 opacity, bands at y 0 and 127 units); cloud-shaped (es-ref-068c to f in four tones #f6f6f6 to #e4e4e4). Refinements: shrink radius and darkness together for a lighter, smoother tail (es-ref-031d01 to d16, 16 steps); use hexagons or triangles instead of dots so the screen also reads as a mesh (es-ref-077h0 to h3 at 0.33, 0.55, 0.72, 0.9; es-ref-069t); streak the density along one angle so the dissolve reads as speed (es-ref-090d, 58 deg); place dots along noise level lines for smoke trails (es-ref-095d1); white holes carry the screen into a mass (es-ref-074d). The app's pattern fade has a size mode as well as opacity, which shrinks cells along the fade angle.

**When.** Halftone-pop and grunge styles, edges of colour masses, hem and collar weighting, and any fade that must survive sublimation without banding.

**Avoid.** Pick one lattice for the whole panel: separate halftone fields on different lattices read as noise (R031 keeps three fields on one grid). Dots larger than about 2.5 units at full strength inside the number zone break the digits' edges. On a light ground the smallest dots must be dropped, not left as specks.

**Seen in.** R020, R029, R031, R038, R052, R056, R063, R068, R069, R073, R074, R077, R090, R092, R095, R103, R104, R106

**Assets.** `es-tx-d106-dots`, `es-tx-d056-rings`, `es-ref-063b`, `es-ref-073d`, `es-ref-029d`, `es-ref-103d`, `es-ref-031d01`, `es-ref-077h0`, `es-ref-069t`, `es-ref-090d`, `es-ref-095d1`, `es-ref-068c`, `es-ref-074d`

- 2026-12-15: O009: O009 style pass: amber dots at 0.2 clipped into the shield and faded up from its base answer the collar-down honeycomb.
- 2026-12-15: O013: O013: es-tx-d106-dots in the accent at 0.3 over y 0.42-0.82, fading up, bridges the burst and the light chest.
- 2026-12-15: O014: O014: es-ref-063b rotated 180 in a box at y 0.60-1.00 leaves only the smallest dots near y 0.62, under the back number.
- 2026-12-15: O015: O015: es-tx-d106-dots in black at 0.14 rising from the hem on acid lime gives a print-shop fade under the scratches.
- 2026-12-15: O027: O027: es-tx-d106-dots in the accent at 0.14, faded upward over y 0.52-0.65, softens the hard top of a flat band on white.
- 2026-12-15: O027: O027 style pass: halftone over the lower half plus hatch blocks fading upward bridge the hero and the calm area.
- 2026-12-15: O029: O029: terracotta halftone at 0.2 faded upward over y 0.44-0.72 softens a hard sawtooth edge on a light base; the box must reach the tooth valleys.
- 2026-12-15: O030: O030: es-tx-d106-dots amethyst at 0.55 fading up from the hem shows only in the open valley (tower masks cover the rest): a glow behind the sunburst.
- 2026-12-15: O031: O031: the uploaded grunge-halftone repeat es-up-p-mxob2vjq-54ks5x in the accent at 0.6, faded upward over y 0.5-1.0, works better between ragged hero shapes than fine dots, which turn to haze.
- 2026-12-15: O032: O032: a faint yellow halftone fading upward from the hem to y 0.42 plus four yellow speed lines parallel to the plate edge bridge the armour and the dark chest.
- 2026-12-15: O033: O033: es-ref-073d rotated 180 degrees in the accent at its native aspect makes a hem dissolve of round dots growing into a solid band; the tiniest dots may sit behind the number bottom.
- 2026-12-16: O046: O046: es-ref-073d flipped vertically (flip + rotation 180) at 0.55 in the accent makes a hem-rising dot field that the shard peak cuts into.
- 2026-12-16: O048: O048: es-ref-029d in orange at 0.35 from y 0.50 fills the dark gap between the plates; at higher opacity its top edge reads as a hard line.

## PAT-009 · Seamless joins: tile-aligned boxes and patterns on the axis

**Principle.** A repeat pattern only reads as fabric when no seam shows: where two boxes, two halves or two pieces of the same texture meet, the cells must continue exactly, otherwise the join reads as a printing fault.

**How, with our assets.** (1) Split a texture only along tile boundaries: the band tuple builds two boxes each exactly one tile band tall with size 1/tiles, so the cells line up across the centre line. Hand-built splits must do the same: box heights an integer number of tiles, starting on a tile edge. (2) Leave `size` unset when the same pattern appears in boxes of different sizes; the app then keeps the absolute pitch. (3) Centre the repeat on the panel axis so the mirrored halves meet on a cell or a line: es-tx-d084-screen has a line on the axis, es-tx-d088-plus has a mark on the axis, es-tx-star-lattice has a star on the axis, es-tx-d009-bars and es-tx-d046-bars are mirror-symmetric about the centre, es-ref-029d has a dot column on the axis, es-tx-d118-swell-stripes swell widest either side of the centre line. (4) Keep one lattice and one phase for every field of the same texture (es-ref-031d01 to d16 share one grid; es-ref-090d and es-ref-090g share one lattice; es-tx-d076-honeycomb is a seamless 57.8-unit tile placed at a fixed phase). (5) The swelling-stripe tiles es-tx-swell-bands, es-tx-d009-bars, es-tx-d084-screen and es-tx-d118-swell-stripes all repeat every about 20.6 units (scale 0.205 to 0.206), so they can be swapped or layered without a phase clash. (6) When another template already uses the same pattern, angle and size, the app turns the surface by 15 deg steps; set an explicit angle if a specific direction matters.

**When.** Every design with a texture; most critical on symmetric designs, banded fades, and textures continued from front to back or into side panels.

**Avoid.** Rotating a tile to angles other than multiples of its symmetry (60 deg for hex, 90 deg for grids) can show the tile edge. Scaling a texture up inside a small piece by giving it an explicit size breaks the match with the same texture outside. Do not cut a stripe field at an arbitrary height and restart it below.

**Seen in.** R002, R003, R007, R009, R029, R031, R046, R076, R084, R088, R090, R118

**Assets.** `es-tx-d084-screen`, `es-tx-d088-plus`, `es-tx-star-lattice`, `es-tx-d009-bars`, `es-tx-d046-bars`, `es-tx-swell-bands`, `es-tx-d118-swell-stripes`, `es-tx-d076-honeycomb`, `es-ref-029d`

- 2026-12-15: O023: O023: patterns are tiled from the box centre at a scale of the box's shorter side; to brighten one zone of a pattern, repeat it with the same full-panel box and mask it with a base-colour rect.
- 2026-12-15: O023: O023 style pass: a pattern-filled shape centred on the panel with its short side equal to the panel width tiles in phase with a full-panel layer. A base-colour mask is easier still.

## PAT-010 · Stepped opacity stack for shaped fades

**Principle.** When a fade must follow a shape, an ellipse or an angle the vertical band cannot give, a stack of nested copies at rising opacity builds a smooth fade from flat pieces, and it prints the same at every size.

**How, with our assets.** Make n copies of the texture or cover (8 to 16 is enough; up to 32 for a long fade), each a slightly smaller or shorter region, with opacity k/n (es-ref-036f01 at 0.0625 up to es-ref-036f16 at 1.0) or growing linearly from a small start (es-ref-016g01 to g17, 0.031 per step). Two variants: fade the texture itself (es-ref-087h00 to h11, es-ref-101e00 to e12) or fade a base-colour cover over a texture that stays put (es-ref-099f0 to f9 white steps over a tread pattern; es-ref-036f01 to f16; es-tx-d039-solid as a rising solid). The cover variant keeps the texture's line weights untouched and is easier to tune. Apply a line screen per step when steps show as bands (R115 does so over es-ref-115f0 and up).

**When.** Elliptical glows, fades that follow a shield or V edge, side-panel fades, diagonal fades, and fades inside one piece.

**Avoid.** Too few steps (fewer than about 6 over 30 units) show as stripes. Keep every step's outline parallel to the previous one, or the fade wobbles. The steps add many layers: reserve this for the one fade that matters.

**Seen in.** R016, R036, R044, R053, R087, R097, R099, R101, R110, R115

**Assets.** `es-ref-036f01`, `es-ref-036f16`, `es-ref-016g01`, `es-ref-087h00`, `es-ref-101e00`, `es-ref-099f0`, `es-tx-d039-solid`, `es-ref-115f0`, `es-ref-097x`

## PAT-011 · Line-width fade

**Principle.** A field of parallel lines that thin to points, or bars that step from wide to hairline, fades a colour into the base with nothing but flat shapes; it reads as speed and prints with crisp edges.

**How, with our assets.** Draw parallel stripes whose width falls along their length: chest pinstripes es-ref-075v (pitch 1.29 units, 0.5 wide, tapering to points over about 25 units, #c8c8c8 on white); diagonal pinstripes es-ref-086d (each a trapezoid, full then tapering to nothing); side-panel lines es-ref-055f (12 black lines about 1.4 units apart at the hem, tapering out by y 0.50); stepped spindles es-ref-011p (1.7, then 1.0, then two 0.17-unit hairlines). The reverse also works: stripes that thicken step by step until they merge into solid (R003's arch fade), and base-colour horizontal bands that thin row by row to dissolve a graphic into a plain area (es-ref-043c scan-line fade, row pitch about 1.3 units). For a fade at a bar's end, break the end into hatch lines whose coverage falls along the bar (es-ref-108cl1).

**When.** Stripe-classic, tech-HUD and speed looks; fades under the collar, at a side panel's top or bottom, at the ends of sashes and bars.

**Avoid.** Lines that taper unevenly look like a rendering fault; keep the taper linear and the same on every line. Fine tapering lines thinner than about 0.15 units disappear in print. Do not run tapering lines into the number zone at full width.

**Seen in.** R003, R011, R043, R055, R075, R076, R086, R108

**Assets.** `es-ref-075v`, `es-ref-086d`, `es-ref-055f`, `es-ref-011p`, `es-ref-043c`, `es-ref-108cl1`

- 2026-12-15: O019: Hoop heights 0.115, 0.05, 0.026, 0.013, 0.006, 0.003 with gaps 0.03 down to 0.013: halving each step reads as a clean width fade.
- 2026-12-15: O019: A second width fade in the side lanes (0.03 down to 0.002 from y 0.60 to 0.38) carries the hoop rhythm up beside the number.
- 2026-12-16: O049: O049: the owner's scanline band (es-up-e-mxoifxak-03in9x) at 0.6 in dusky rose gives a line-density fade at the hem.

## PAT-012 · Vertical speed grain

**Principle.** A fine vertical stripe field with slowly swelling or irregular widths adds a fabric grain and a sense of speed to a large field; it is the quietest texture that still reads as deliberate.

**How, with our assets.** Swelling pinstripes and bars, all on a repeat of about 20.6 units (catalogue scale about 0.206): es-tx-swell-bands #f2f2f2 on white; es-tx-d084-screen (pitch 2.06 units, widths 0.3 to 1.6 in a 10-line cycle, a line on the axis) as #f3f2ef on white or #181715 on black; es-tx-d118-swell-stripes #050505 on #121212; es-tx-d009-bars #0f375b on #082947. Barcode fields with irregular widths: es-tx-d019-stripes (scale 0.245248, #1f1f1f on black), es-tx-d025-barcode (scale 1.0, #131416 on black, no visible repeat). Even fine stripes: es-tx-d061-pins (black at 0.1), es-tx-d064-pins, es-tx-pinstripes-fine (scale 0.09418), es-tx-d046-bars (#ededed on #fcfcfc). For a slanted field inside a colour, rotate a few degrees (es-ref-076p at 0.2 dx/dy). Usually the bottom layer under a mesh (see the layered stack).

**When.** Dark esports bodies, white bodies that look empty, side panels and outer black areas; under a honeycomb to make carbon or panelled fabric.

**Avoid.** Stripes that are visible from a distance compete with real stripe graphics and with the vertical strokes of the number. Do not mix two vertical grains of different periods in one field.

**Seen in.** R002, R009, R015, R019, R024, R025, R027, R046, R061, R064, R076, R084, R118, R128

**Assets.** `es-tx-swell-bands`, `es-tx-d084-screen`, `es-tx-d118-swell-stripes`, `es-tx-d009-bars`, `es-tx-d019-stripes`, `es-tx-d025-barcode`, `es-tx-d061-pins`, `es-tx-pinstripes-fine`, `es-tx-d046-bars`, `es-ref-076p`

- 2026-12-15: R128 (upload): an even white pinstripe field at about 50 % coverage (pitch about 0.0057 of the width) clipped into one outer strip reads as a lighter tint panel of the base, a third value from two inks.

## PAT-013 · Carbon fibre surface

**Principle.** Fine stripes, a diagonal twill and large soft slanted bars stacked in near-black read as carbon fibre, the material language of motorsport and premium gaming gear, without any colour.

**How, with our assets.** Recorded recipe, bottom to top: es-tx-d064-pins scale 0.034779, ink #2a2a2a at 1.0 on #030303; es-tx-d064-weave-a, -b and -c scale 0.767, black at 0.12 each (three nested bar sizes give soft edges to the slanted shading bars); es-tx-d064-twill scale 0.064, black at 0.4 at about -48 deg. A lighter version: es-tx-d024-stripes #141414 cut by es-tx-d024-hex in black. For a carbon panel inside a coloured blade use a fine herringbone strip (es-ref-099h).

**When.** Black or charcoal bodies in premium, motorsport and tech looks; under a grey yoke and a single bright frame colour.

**Avoid.** On anything lighter than about #303030 the bars read as stripes, not as sheen. Do not add a honeycomb on top of the full carbon recipe; it is already three scales deep.

**Seen in.** R024, R064, R099, R122, R127

**Assets.** `es-tx-d064-pins`, `es-tx-d064-weave-a`, `es-tx-d064-weave-b`, `es-tx-d064-weave-c`, `es-tx-d064-twill`, `es-tx-d024-stripes`, `es-tx-d024-hex`, `es-ref-099h`

- 2026-12-14: R122 (upload): carbon weave as about 14,000 tiny repeats in charcoal on black, with broad diagonal light bands over it.
- 2026-12-15: O008: O008: carbon twill at 0.07 white inside a charcoal plate (no fill on the pattern layer) gives surface without lightening the plate.
- 2026-12-15: O012: O012: es-tx-d024-stripes at 0.035 white alone is enough carbon grain on #111210; honeycomb added only at collar and hem.
- 2026-12-15: O020: O020: es-tx-d064-twill white 0.05 over the whole panel gives a premium carbon surface on black without competing with gold.
- 2026-12-15: O028: O028: boxless es-tx-d024-stripes at 0.035 white over everything grains the grey steps too and reaches the sleeves.
- 2026-12-15: R127 (upload): a carbon-like twill built from only two layers, broad charcoal 45-degree grunge bands cut by fine vertical base-black bars (pitch about 0.004 of the width), with the diagonal flipped between front and back.
- 2026-12-16: O048: O048: es-tx-d064-twill boxless at 0.035 white plus the owner's scratch background at 0.05 keeps the near-black body alive.

## PAT-014 · Ghost echo of the hero in the texture

**Principle.** Repeating the hero's shape faintly inside the background texture ties ground and graphic together and extends the hero across the panel without adding a single new colour.

**How, with our assets.** Three ways. (a) Let the base texture stop inside echo shapes, so plain copies of the hero appear in the ground (R004: es-tx-pinstripes-fine stops inside the ghost swirls es-ref-004). (b) Draw the hero motif again in the texture ink as pale columns or a lower stack (es-ref-008g grey chevron columns, phase-offset from the blue band es-ref-008o; es-ref-059t chevron hatch at 0.45 lower on the spine). (c) Darken the line field only inside large faint copies of the hero shapes (es-ref-067d, darker lines inside faint triangles echoing the shard burst). Plain streaks cut through a mesh also work as light beams (es-ref-018w).

**When.** Designs with one strong motif (chevron, swirl, burst) and a plain ground; ornamental and shard-burst styles.

**Avoid.** The echo must stay at tone-on-tone strength; at more than about 15 % contrast it becomes a second hero. Do not place an echo in the number zone at full size.

**Seen in.** R004, R008, R015, R018, R059, R067, R132

**Assets.** `es-tx-pinstripes-fine`, `es-ref-004`, `es-ref-008g`, `es-ref-008o`, `es-ref-059t`, `es-ref-067d`, `es-ref-018w`

- 2026-12-15: O026: O026: the hero sweep drawn again with a transparent fill and a 0.0075 stroke, shifted up 0.035 and 0.07, reads as motion lines leaving the sweep.
- 2026-12-15: R132 (upload): the koru spirals inside the yellow dragon are repeated large and tone on tone (#002820 on #001c17) across the whole ground, so the hero looks grown from the surface.

## PAT-015 · Clear margin round graphics

**Principle.** Stopping the background texture a fixed small distance short of every main shape gives each graphic a clean halo, so busy ground never touches the hero's edge and the silhouette stays sharp.

**How, with our assets.** Offset the texture's edge from the hero outline by a constant: about 0.6 units (es-ref-067h stops 0.62 units short of every shard) to 2.6 units (R042 stops the tribal ground 12.5 px of a 459 px panel short of the bars; es-ref-104w sits inside a 2.6-unit base-colour border). With the app's layers the simplest build is a base-colour copy of the hero shape, grown by the margin, drawn above the texture and below the hero. Related: keep halftone and graffiti out from under blades (es-ref-068c to f stop at the blades), leave the seam column empty on a split (es-ref-073d), and end grunge strokes inside a panel rather than along its edge (es-ref-072r).

**When.** Busy textures (tribal, herringbone, graffiti, halftone) behind sharp heroes; any design where the hero's outline must read from a distance.

**Avoid.** An uneven margin looks like a misregistration; keep it constant. Too wide a margin (more than about 4 units) reads as an outline of its own.

**Seen in.** R037, R042, R067, R068, R072, R073, R104

**Assets.** `es-ref-067h`, `es-ref-042p`, `es-ref-104w`, `es-ref-068c`, `es-ref-073d`, `es-ref-072r`

## PAT-016 · Different texture per zone

**Principle.** Giving each zone its own texture, differing in kind, scale or direction, separates the zones as materials and makes each read more clearly by contrast; hard geometry beside an organic texture is the strongest pairing.

**How, with our assets.** At most three zones, each with one texture, separated by real shape edges or by fades. Recorded combinations: maze at the yoke, hatch across the chest, swirl at the hem (es-tx-d034-maze at centre 12 units, 0.72 tiles; es-tx-d034-hatch at centre 34, 0.34 tiles; es-tx-d034-swirl at the hem); pinstripe above, triangle pinwheel below (R027: es-ref-027u1 and es-ref-027k); crisp cubes at the top, organic camo low (es-ref-071h0 and es-ref-071d); bar triangles in the body, topo in the side panels (es-ref-115b and es-ref-115t0); a chevron lattice fading out from the top and a grid fading in at the hem (es-ref-110l0 and es-ref-110h11); a textile ornament top over a plus-grid body (es-ref-088f with es-tx-d088-plus); a curved ring field under straight streaks (es-ref-020r); triangles inside a dividing line, hatching outside (R005).

**When.** Split-field, yoke and side-frame layouts; designs that need visual variety without more colours.

**Avoid.** Two textures meeting with no edge or fade between them look like a mistake. Three textures at similar strength fight; let one lead. Keep the number zone in the calmest of the zones.

**Seen in.** R005, R020, R027, R034, R071, R086, R088, R110, R115

**Assets.** `es-tx-d034-maze`, `es-tx-d034-hatch`, `es-tx-d034-swirl`, `es-ref-027u1`, `es-ref-027k`, `es-ref-071h0`, `es-ref-071d`, `es-ref-115b`, `es-ref-115t0`, `es-ref-110l0`, `es-ref-110h11`, `es-ref-088f`, `es-tx-d088-plus`, `es-ref-020r`

## PAT-017 · Wear overlay in the base colour

**Principle.** Scratches, specks and flecks drawn in the base colour (or a near-base grey) over the graphics make them look printed and worn without adding a colour; the wear is a top layer that unifies everything under it.

**How, with our assets.** Top of the stack, above heroes. Cover 3 to 8 % of the area, denser where the design wants grit (top edge, lower outer sides) and sparse in the chest: es-tx-d081-specks scale 1.0 in #020202 over es-tx-d081-graffiti (7.8 % of the bright glyphs); es-ref-043d base-grey scratches at about 5.5 %; es-ref-044s stripe-yellow scratches at 70 %, 20 % cover at the top and 7 % elsewhere; es-ref-113s dark grey on black, dense at the top; es-ref-116k black on red and grey on black, 0.2 to 21 % by area; es-ref-077s with a measured direction mix (60 % near horizontal); es-ref-052g0 to g4, one fleck layer per palette colour scattered over the other colours. Thin drips and drops (es-ref-074f) add a second, much finer detail scale over soft masses.

**When.** Grunge-distressed, aggressive-blade and fire styles; flat vector heroes that look too clean.

**Avoid.** Wear in a contrasting colour reads as dirt, not as print wear. Specks inside the number zone at more than about 3 % cover break the digits' edges. All scratches at one angle look like a pattern; use a mix of directions.

**Seen in.** R022, R043, R044, R052, R069, R074, R077, R081, R113, R116, R125

**Assets.** `es-tx-d081-specks`, `es-ref-043d`, `es-ref-044s`, `es-ref-113s`, `es-ref-116k`, `es-ref-077s`, `es-ref-052g0`, `es-ref-074f`, `es-ref-069s`

- 2026-12-15: O015: O015: es-ref-116k at 0.5 in near-black on lime below y 0.64 wears the hem without touching the back number.
- 2026-12-15: R125 (upload): silver scratches in the base colour over white and black strokes distress both without adding an ink.
- 2026-12-15: O031: O031: the owner's scratch-grunge background (es-up-b-mxob0b3g-1ff7bz) in black at 0.08 over a light concrete base is a wear layer that never fights the lettering.

## PAT-018 · Grunge distributed from one edge

**Principle.** Dry-brush and grunge read as intentional when their density has a direction, thick at one edge and thinning into the calm area, rather than spread evenly; the gradient of wear also carries the eye.

**How, with our assets.** Choose the source edge, then grade cover and mark size away from it: from the shoulders downward (es-ref-022s, dry-brush streaks stretched 8:1, cover from a measured map); growing toward the hem (es-ref-111l00 and its steps, cover 0.38 rising to 0.72 from y 0.33, chips growing to 7-unit blobs; es-ref-116k heaviest on the lower outer sides); round a focal point (es-ref-050d brush strokes on orbits round the swirl centre; es-ref-048c light brush masses as halos round each set of claw rips); along a direction field (es-ref-103c cyan slivers fanning out from the mandala). Pattern tiles that can carry it with a band tuple: es-tx-d017-grunge (scale 0.5, #bebebe, centre 115, 0.84 tiles) and es-tx-d061-grunge (scale 0.5, black at 0.2, allover). A tinted wash of the stripe colour under white grunge makes the marks read as peeling paint (es-ref-111g over the wash).

**When.** Grunge-distressed and raw aggressive looks; worn heritage stripes; giving claw rips a torn context.

**Avoid.** Our generated organic textures are chunkier and more regular than the references (R111, R116 rebuilds are good but not excellent); keep marks small at the thin end and vary their size. Even, all-over grunge at high cover reads as dirty fabric. Keep the chest window (x 0.2 to 0.8, y 0.13 to 0.52) at the lowest density.

**Seen in.** R021, R022, R033, R048, R050, R072, R103, R111, R116, R123

**Assets.** `es-tx-d017-grunge`, `es-tx-d061-grunge`, `es-ref-022s`, `es-ref-111l00`, `es-ref-111g`, `es-ref-116k`, `es-ref-050d`, `es-ref-048c`, `es-ref-103c`, `es-ref-021g`

- 2026-12-15: R123 (upload): black splatter is densest in the top outer corner and thins toward a gold sash that closes it with a hard straight edge.

## PAT-019 · Allover pattern as the design

**Principle.** When one repeat pattern carries the whole design, the bands, stripes or focal areas can be drawn by the pattern itself (a colour switch, a density change) instead of by outlines, so the kit reads as one printed cloth.

**How, with our assets.** Cover the panel with one pattern at an even density and no clumps, then make the structure by switching its ink inside chosen areas: es-tx-d081-graffiti (scale 1.0) as #1b1b1b on black outside and white or cyan inside the bands (es-ref-081w, es-ref-081c), with es-tx-d081-specks on top. Other carriers: es-tx-d100-swell, -fan, -halo and -dot (scale 0.408, #bfeba6 and #347928 on green, about half the area light); es-tx-d5-tri-bands #e0cbad with es-tx-d5-tri-outline #fae5c7 (scale 0.8895); es-tx-d016-maze (scale 0.57112, #3a3a3a on black) confined to three straight-edged columns 14 units wide at x 0.214, 0.5 and 0.786 so it reads as stripes from a distance; es-ref-106 spike-comb chevrons in black on purple; es-ref-037c shard lines in #93c6c7 on #66999a; es-ref-047g graffiti in #cccccc on white at about 52 % cover.

**When.** Pattern-allover style, heritage prints, graffiti kits, cultural motif prints, and designs without a single hero.

**Avoid.** The pattern must stay low enough in contrast at the number zone for lettering to read: R081 and R047 keep the field within about 25 levels of the base or at light grey on white. Clumps or a visible tile repeat ruin the cloth effect. Colour-switch bands that cross the number zone at high contrast cut the digits; route them above or beside it.

**Seen in.** R005, R016, R037, R047, R081, R100, R106

**Assets.** `es-tx-d081-graffiti`, `es-tx-d081-specks`, `es-ref-081w`, `es-ref-081c`, `es-tx-d100-fan`, `es-tx-d100-swell`, `es-tx-d100-halo`, `es-tx-d100-dot`, `es-tx-d5-tri-bands`, `es-tx-d5-tri-outline`, `es-tx-d016-maze`, `es-ref-106`, `es-ref-037c`, `es-ref-047g`

- 2026-12-15: O023: O023: es-tx-d057-pines at size 1.0 is a ready-made deco fabric; at 0.08 coral on navy it is visible but leaves the number fully legible.

## PAT-020 · Depth from flat pattern geometry

**Principle.** Isometric cubes, folded hatches and faceted fields create a 3D surface from flat lines or tones alone; the depth comes from direction or value changes between faces, so no gradient or shading colour is needed.

**How, with our assets.** Cube lattices: es-tx-d055-cubes (scale 0.53, white at 0.06) with es-tx-d055-cubetops (white at 0.025) for a barely visible lit top face; es-tx-d098-cubes (scale 0.42881, #333333 on black, dots at the junctions); es-ref-071h0 to h5 olive cubes with two bars per face. Stripe direction per face: es-ref-044p0 to p3, each rhombus face striped vertical, 30 deg falling or 30 deg rising, bright yellow on gold. Folded hatch: es-ref-051h, six faces of one dash hatch, each at its own angle, meeting at a vertex (#1d6631 at 0.49 on dark green). Faceted fields: es-ref-032f1 to f4, low-poly facets as white and black overlays at 3 to 16 % on navy; es-ref-091b crystal pyramids with one lit grey face. Shaded cells over a fade: es-ref-108s1 to s4 at 20 to 50 %.

**When.** Tech-HUD and premium dark bodies (cube grids), yellow or gold bodies (stripe-direction cubes), bands and panels that need depth.

**Avoid.** A cube grid at more than about 0.1 opacity on black becomes an op-art pattern that fights the hero. Facets in more than about four tones read as a separate illustration. Faces must keep a consistent light direction.

**Seen in.** R032, R044, R051, R055, R071, R091, R098, R108

**Assets.** `es-tx-d055-cubes`, `es-tx-d055-cubetops`, `es-tx-d098-cubes`, `es-ref-071h0`, `es-ref-044p0`, `es-ref-051h`, `es-ref-032f2`, `es-ref-091b`, `es-ref-108s4`

## PAT-021 · Low-key organic field

**Principle.** Topo contours, marble, camo, vines and animal stripes held within a narrow value range give a dark or light body organic depth and a theme (terrain, liquid, wild) while staying a surface, not a picture.

**How, with our assets.** Keep every tone of the field within about 25 levels of the base, or at light share under about 30 %: es-tx-d021-topo (scale 1.0, #464646 on black, one flat layer at 0.26 plus a collar-down band at full strength, 0.856 tiles); es-tx-d032-vines (scale 0.5, #181818 on black, 30 to 35 % cover); es-tx-d010-tiger (scale 0.5, #383838) knocked back by es-tx-d010-hatch black at 0.65; camo in four near-black tones in measured shares (es-ref-071m, black 22, base 29, grey 38, light grey 15 %); marble with light share 0.06 to 0.27 (es-ref-102c); topo #b3b0b8 on white at about 12 % line cover (es-ref-078t). A directional organic field can carry the composition when it is concentrated along one edge (es-ref-114 marble poured from the right edge and the hem).

**When.** Camo-organic and grunge styles, dark bodies that need a theme, light bodies that need a quiet natural surface; beside hard geometric heroes.

**Avoid.** Our generated organic textures are chunkier and more regular than the references (R049 and R032 are weak rebuilds; R080, R102, R114 good but not excellent): use them at low contrast where the irregularity matters least. Organic fields at high contrast compete with lettering everywhere because they have no calm area; add one with a fade or a cover.

**Seen in.** R010, R021, R026, R032, R071, R078, R080, R102, R114, R115

**Assets.** `es-tx-d021-topo`, `es-tx-d032-vines`, `es-tx-d010-tiger`, `es-tx-d010-hatch`, `es-ref-071m`, `es-ref-102c`, `es-ref-078t`, `es-ref-114`, `es-ref-080m`

- 2026-12-15: O016: es-ref-080m stretched into a low band (box h ~0.44) reads as flowing strata; es-ref-102c's solid blobs read as stains when cropped.

## PAT-022 · Directional line field

**Principle.** When all the lines of a texture share one direction, or change direction smoothly, the ground itself carries motion: diagonal streaks add speed, converging lines add perspective, and an angle that bends toward the waist shapes the body.

**How, with our assets.** Diagonal streaks at one angle: es-tx-d023-streaks (scale 0.5497, #e6e6e6 on white, 30.8 deg, never touching). Lines parallel to a sash repeat its angle at low contrast (es-ref-086d). A flow field: es-ref-060b streamlines in #e6e6e6 on white. Angle-shifting fan: es-ref-082s, stripes fanning from 73 deg at the top to 40 deg at the waist and back. Converging speed lines to one vanishing point: es-ref-089s. Side-panel stripes descending outward, opposite the hero's inward direction: es-ref-028t at 24 deg. Herringbone that flips direction each column: es-ref-067h (slope 0.512, columns 22 units, groups checkered dark and faint). Mirrored crossing stripe sets that darken along the centre in a V: es-ref-053s at 7 % black.

**When.** Sweep-flow, shard-burst and speed-led designs; side panels; plain light bodies that need motion.

**Avoid.** A line field whose direction conflicts with the hero's motion splits the eye; align it with the hero or set it exactly opposite as a counter-move. Strong diagonals through the number zone slant the reading of the digits; keep them faint there.

**Seen in.** R023, R028, R053, R055, R060, R067, R082, R086, R089, R120, R134

**Assets.** `es-tx-d023-streaks`, `es-ref-086d`, `es-ref-060b`, `es-ref-082s`, `es-ref-089s`, `es-ref-028t`, `es-ref-067h`, `es-ref-053s`

- 2026-12-14: R120 (upload): see-through hairlines (straight criss-cross plus looping contours) over solid splashes add detail without changing the value plan.
- 2026-12-15: O022: O022: es-ref-059s hatch at 0.31 x 0.28 per side keeps the lines about 0.8% wide; smaller boxes would drop below print width.
- 2026-12-15: O022: O022 style pass: a 0.65 es-tx-d010-hatch block that fades upward at each side is the transition from the calm chest into the hatched pyramid.
- 2026-12-15: O030: O030: a sunburst of rect rays whose ends lie on an ellipse (rx 0.42, ry 0.175) with alternating 0.85/0.45 opacity reads as rays, not a fan blob; keep angles within 20-160 degrees.
- 2026-12-15: R134 (upload): every brush stroke shares one slant of about 60 deg, rising toward the centre line, which turns a chaotic grunge field into one direction of speed.

## PAT-023 · Tech detail fields

**Principle.** Small regular marks, such as plus grids, LED dot rows, circuit traces and node networks, read as a screen or a machine at a fine scale; placed in narrow frames or a dark field they add the tech-HUD theme without a large graphic.

**How, with our assets.** Plus-mark grid on the whole body: es-tx-d088-plus (scale 0.20005, #325255 on #1b3638, one mark on the axis). Graph-paper grain on a light zone: es-ref-088d (#f1f1f1 on white). LED rows inside thin dark rails: es-ref-070d (white dots 0.57 units, 0.97 apart, 28 per column), es-ref-083c (white squares in two rows). Circuit traces with pads only inside plate interiors: es-ref-030t (dim olive, runs at 0, 17.5, 45 and 90 deg, never crossing). Node network in the accent colour, never touching the bright band: es-ref-091e. Diamond net behind the number in a pale tint of the base: es-ref-097n (two line families at +-53 deg, 7 units apart, lines 0.4). Cube grid with junction dots: es-tx-d098-cubes.

**When.** Tech-HUD and geometric-panel styles; inside side rails, plates and frames; dark fields that need structure.

**Avoid.** Tech marks scattered without a lattice look random rather than engineered. Bright LED rows belong in frames, not across the chest. A circuit that crosses frame outlines clashes with them (R030 keeps traces inside the plates).

**Seen in.** R030, R070, R083, R088, R091, R097, R098, R135

**Assets.** `es-tx-d088-plus`, `es-ref-088d`, `es-ref-070d`, `es-ref-083c`, `es-ref-030t`, `es-ref-091e`, `es-ref-097n`, `es-tx-d098-cubes`

- 2026-12-15: O021: O021: R088's HUD bar column at 0.05 x 0.25 and 0.6 opacity fills the mid-side gap between brackets as a quiet detail field.
- 2026-12-15: O021: O021 style pass: es-ref-073d turned 180 degrees, at 0.14 and 0.505 wide per half (no centre gap), is a rising dot field. At 0.3 the dots were too heavy.
- 2026-12-15: R135 (upload): #0c0c0c chamfered panels and a small hatch block on #000000 give a machined depth that shows only up close.

## PAT-024 · Textile ornament rows fading before the number

**Principle.** Heritage and cultural ornament (tribal rows, batik, fair-isle, lattices of stars) reads as woven cloth when it repeats in rows in a tone of the base, and keeps the kit readable when it ends above the number area.

**How, with our assets.** Lay the ornament as rows across the full width in the base hue family: es-tx-d036-rowa (scale 0.7345) alternating with es-tx-d036-rowb (scale 0.20986) in #7b56b3, with es-tx-d036-rowa-rings #45207e and es-tx-d036-rowa-eyes on #45207e, fading out downward in 16 base-colour steps (es-ref-036f01 to f16) before about y 0.66; es-tx-d057-pines #e0dbdd on white; es-tx-d014-star-lattice and es-tx-star-lattice as tiled lattices; es-ref-117b batik lattice #363636 on black at about 33 % cover, rows offset by 4.75 units; es-ref-096s faint floral stripes #0b4266 on #073559 down the body with the loud version es-ref-096f1 kept to the yoke and side panels. Turn the ground pattern a quarter for the dark corners (es-ref-042t) to link them to the light field.

**When.** Ornamental and heritage styles, cultural or regional team identities, yokes and upper bodies.

**Avoid.** Full-strength ornament through the number zone makes the digits unreadable; fade it or drop it to near-base tones there. Ornament in a contrasting colour across the whole kit stops being cloth and becomes the hero; then it needs a calm area of its own.

**Seen in.** R003, R006, R014, R036, R042, R054, R057, R096, R117, R121

**Assets.** `es-tx-d036-rowa`, `es-tx-d036-rowb`, `es-tx-d036-rowa-rings`, `es-tx-d036-rowa-eyes`, `es-ref-036f01`, `es-tx-d057-pines`, `es-tx-d014-star-lattice`, `es-tx-star-lattice`, `es-ref-117b`, `es-ref-096s`, `es-ref-096f1`, `es-ref-042t`

- 2026-12-14: R121 (upload): the ornament ends at the yoke border at mid-chest; below it only a one-step charcoal splash.
- 2026-12-15: O017: es-tx-d036-rowa plus -rings at size 2.42 in a 0.13-high box gives three clean rows.
- 2026-12-15: O017: A faded echo of the ornament rows (0.35, fade up, h 0.10) above a framed band is the transition from busy hem to calm chest; keep its high end faint where it passes the back number.

## PAT-025 · Phase-offset rhythm

**Principle.** Shifting identical columns or rows by a fixed step makes their features line up into diagonals, zigzags or waves; the pattern gains movement and a larger-scale shape while staying built from one simple repeat.

**How, with our assets.** Repeat one column or row and move each copy by a constant phase: es-ref-011p (stepped spindle columns 2.55 units apart, centres stepping 1 unit down per column for four columns and back up for four, forming a zigzag); es-ref-106 (chevron columns 12.9 units apart, each 10 units lower than its left neighbour); es-ref-067h (herringbone columns flipping direction, groups alternating dark and faint like a checker); es-ref-117b (every other row shifted 4.75 units); es-ref-008g (a ghost column of the hero band, phase-offset from it).

**When.** Navy, black or purple bodies that need movement without curves; allover chevron and fang patterns; stripe-classic designs given a modern twist.

**Avoid.** Irregular offsets read as noise; keep the step constant and the sequence symmetric about the axis when the design is mirrored. A phase step close to half the repeat flickers.

**Seen in.** R008, R011, R067, R106, R117

**Assets.** `es-ref-011p`, `es-ref-106`, `es-ref-067h`, `es-ref-117b`, `es-ref-008g`

## Observations from references

Every technique an analyst recorded for this category, by reference.

- **R002** Chest-centred texture fade: The visible honeycomb is strongest at chest height and fades out toward collar and hem, so the texture supports the chest rather than covering the whole panel evenly.
- **R002** Knock-out mesh over bands: A base-coloured hex mesh is drawn over a faint stripe field, breaking the stripes into hex dashes; two simple patterns combine into one richer surface without new colours.
- **R003** Tapering pinstripe fade: A gradient is drawn as parallel stripes that get thicker step by step until they merge into solid, giving a print-safe fade with crisp edges.
- **R003** Tone-on-tone base texture: The lattice uses two neighbouring blues, so it reads as surface richness rather than as a second graphic.
- **R004** Ghost shapes in the texture: The background pattern simply stops inside echo shapes, so faint copies of the hero appear in the ground without any new colour.
- **R005** Texture change across an edge: Inside and outside a dividing line carry different textures (triangles inside, hatching outside), so the line separates two materials.
- **R005** Tone-on-tone allover repeat: One geometric repeat covers the body in tones a few levels apart, so it reads as fabric and still carries lettering.
- **R006** Tone-on-tone base texture: The background stitches sit only a few levels darker than the cream, adding fabric texture without competing with the band.
- **R007** Texture inside a solid shape: A fine herringbone sits only inside the stripes, between rails, so the stripes look like woven tape and the white stays clean.
- **R008** Hero motif echoed as ghost columns: The same ornament appears again in pale grey in background columns, so the texture is tied to the hero.
- **R009** Chest-centred texture fade: A lighter copy of the hex mesh glows behind the chest and fades outward, putting the texture where the eye rests.
- **R009** Layered base texture stack: A fine hex mesh is laid over a vertical bar texture in the same hue family, giving two scales of detail in the base.
- **R010** Animal stripe under a hatch screen: A grey tiger texture is darkened by a fine diagonal hatch over it, so the texture reads as a subtle surface inside a dark field.
- **R011** Phase-shifted columns form waves: Identical columns are shifted up and down in steps across the panel, so their features line up into zigzag waves.
- **R011** Stepped-width bar fade: Bars step from wide to medium to hairline along their length, implying a fade with only flat shapes.
- **R012** Hem-rising texture fade: The honeycomb starts invisible at mid-chest and reaches full strength at the hem, putting texture where it adds weight and keeping it off the marks.
- **R013** Disintegrating colour edge: A solid colour area breaks into small needles whose density falls off with distance, so the edge dissolves into the base like shattering paint.
- **R014** Tone-on-tone base texture: A geometric star lattice in light grey on white adds detail at low contrast.
- **R015** Chest-centred texture fade: The honeycomb glows strongest behind the chest and dies out toward the edges.
- **R015** Scaled texture echo in the accent: The base honeycomb is repeated inside the accent shapes at a smaller pitch with its own glow, tying hero and ground together.
- **R016** Glyph maze columns: A dense maze of small glyph-like strokes is confined to straight-edged columns, so it reads as a striped fabric up close and as stripes far away.
- **R017** Low-poly line network: Straight white lines between irregular vertices form a wire mesh, fading out from the collar.
- **R017** Mesh transition band: A honeycomb appears only in a horizontal band, fading in and out, marking the change from calm top to busy bottom.
- **R018** Collar-down texture fade: The honeycomb is strongest at the top and fades out by mid body, texturing only the light area.
- **R019** Barcode stripe field: Vertical stripes of irregular widths in a repeat read as a barcode and add speed to a dark base.
- **R019** One lattice, two visibilities: The same honeycomb is almost invisible on the surround and glowing on the panel, so the panel looks lit from inside.
- **R020** Coverage-graded halftone: Each streak fades by shrinking its dots toward the ends, a print-native fade with no blends.
- **R020** Curved field under straight marks: A concentric ring field under straight diagonal streaks adds a second direction, so the background is not static.
- **R021** Topographic contour base: A contour-map texture in low-contrast grey on black gives organic depth and a tactical, terrain feel.
- **R022** Dry-brush drips from the top: Vertical dry-brush streaks hang from the shoulders and thin out downward, adding a raw, painted texture.
- **R023** Brushed diagonal streaks: Broken grey streaks at one angle give the white a fast brushed surface.
- **R024** Carbon stripe and mesh base: Fine vertical stripes cut by a dark honeycomb read as carbon fibre; a modulated stripe width adds slow movement.
- **R024** Chest-centred texture fade: Light honeycomb lines glow only in the chest V and fade out above and below.
- **R025** Barcode stripe field: Irregular vertical stripes in near-black give the outer base a grain without a visible repeat.
- **R025** Mesh lit by a glow: The honeycomb line colour shifts toward the glow colour where the glow is, so the mesh seems lit by it.
- **R026** Low-key pattern on dark base: Camo built from black, charcoal and one mid grey stays within a narrow value range, so it reads as surface rather than as a second graphic.
- **R026** Texture confined to frames: The camo is clipped inside the side panels only, so texture adds grit without touching the area that has to stay readable.
- **R027** Texture inside a solid shape: Honeycomb is drawn only inside the black shapes in a slightly lighter grey, adding surface while the silhouette stays solid.
- **R028** Collar-down texture fade: The diamond lines fade toward the hem in stepped colour pieces, busy at the chest and calm where the number sits.
- **R028** Concentric target lines: Concentric diamonds centred at chest height make a focal target without any extra shapes.
- **R029** Hem-rising texture fade: Halftone dots grow row by row toward the hem, fading the accent colour into the base at the bottom.
- **R030** Circuit fill inside frames: Fine circuit traces with pads fill only the dark interiors of outlined plates, adding machine detail where it cannot clash with the frames.
- **R030** Tone-on-tone base texture: Honeycomb in a dark olive just above the base value covers the ground and stays behind every accent.
- **R031** Double-variable halftone fade: Dot radius and dot darkness both fall together, so the fade is smoother and lighter at its end than size alone could give.
- **R031** One grid, several fields: All three halftone fields share one dot lattice, so separate fade areas still read as one surface.
- **R032** Low-poly facet field: Facets in several close tones of one colour, drawn as faint light and dark overlays, give a crystal surface that stays calm.
- **R032** Tone-on-tone base texture: Dark grey vines on black cover a third of the field but stay within a few value steps of the base.
- **R033** Layered grunge stack: Shards, grunge chips, halftone and rings stacked in close greys, so each layer adds surface but none becomes a graphic.
- **R034** Hem-rising texture fade: Two overlapping bands of one texture tile make its cover rise toward the hem, a fade without a gradient.
- **R036** Collar-down texture fade: The ornament fades out in straight steps toward the waist, rich at the shoulders and calm where the number sits.
- **R036** Same pattern, lighter key in panels: The side panels repeat the body pattern in lighter tones, so the frame reads as part of the same cloth.
- **R037** Even-density allover texture: One texture spread at an even density over the whole panel with no focal clumps, so it reads as cloth rather than graphic.
- **R037** Mixed-mark shard texture: Three kinds of marks (lines, hatched blocks, solid shards) in one ink combine into a richer texture than any one alone.
- **R038** Coverage-graded halftone: A solid mass breaks into dots at its edge, with light dots inside and dark dots outside, so the edge fades in both directions.
- **R039** Collar-down texture fade: The honeycomb is crisp at the chest and fades before the lower plates, so texture and calm share one ground.
- **R040** Collar-down texture fade: The honeycomb is visible at the collar and gone before the burst, so the white field has surface without clashing with the shards.
- **R041** Light and dark versions of one camo: The same shard camo language in a high key on white and a low key on navy, so the two fields contrast but match.
- **R042** Clear margin round a graphic: The pattern stops a fixed distance short of the bars, so busy ground never touches the main shapes.
- **R042** Same pattern, turned on dark fields: The dark corners carry the ground pattern turned a quarter and tone-on-tone, which links them to the light field.
- **R043** Scan-line fade: Horizontal base-colour stripes that thin out row by row dissolve a graphic field into the plain area above, a fade made of hard lines.
- **R043** Scratch wear overlay: Scratches in the base colour over the graphics make them look worn without adding a colour.
- **R044** Hem-rising texture fade: The cube pattern is full at the hem and steps down in opacity toward the chest, stepped along the rhombus edges.
- **R044** Stripe-direction cubes: Isometric cubes made only of stripes whose direction changes per face, so depth appears without a shading colour.
- **R045** Tone-on-tone base texture: A mosaic one step above black covers the panel and only shows up close.
- **R046** Per-field pattern scale: Each colour field gets its own mesh scale and line colour, which separates fields while keeping one pattern language.
- **R046** Radial texture glow: A honeycomb that fades out from a soft centre in each field, so texture lights up one spot instead of covering everything.
- **R047** Gradient-stroke outlines: Large outline shapes whose stroke shades from light to dark give the dark yoke a lit look.
- **R047** Light graffiti allover print: An angular graffiti print in light grey on white covers the body at about half cover, energetic but readable under lettering.
- **R048** Brush halo behind accents: Light dry-brush masses sit around each set of rips, so the rips look torn through the surface rather than stuck on.
- **R049** Scattered spray particles: Small pale teardrops scattered over the open area carry motion from the main graphic into the calm space.
- **R050** Generated dry-brush grunge: Brush strokes with blunt heads and tapering tails, some split into bristles, laid on orbits until each area reaches a target coverage.
- **R050** Stepped diagonal-cut stripe bands: One set of vertical bars is cut at 45 deg in three places, making three stair-stepped bands. Order from the bars, motion from the cuts.
- **R051** Folded multi-direction hatch: One dash hatch is split into faces meeting at a vertex, each face with its own dash angle, so a flat tone-on-tone texture reads as a folded surface.
- **R051** Tone-on-tone base texture: Texture dashes sit only one or two value steps above the base, giving surface without competing with the blades.
- **R052** Coverage-graded halftone: Halftone dots grow and shrink with local ink coverage, making a print-style transition between two flat colours.
- **R052** Multi-colour grunge flecks: Flecks in every palette colour scattered over other colours distress all edges evenly.
- **R053** Mirrored crossing stripes: A translucent stripe set and its mirror cross to make a faint chevron lattice, darker where they overlap at the centre.
- **R053** Same pattern, two values: One maze language appears as black in the side panels and light grey in the chest, tying frame and field together.
- **R054** Tone-on-tone base texture: Tribal bands only a few values above black fill the background with ornament that never fights the hero.
- **R055** Tapering line fade: Parallel lines that thin to nothing create a fade inside a flat colour without a gradient.
- **R055** Tone-on-tone base texture: An isometric cube grid at 2.5 to 9 percent strength textures both the black body and the white yoke in the opposite ink.
- **R056** Edge halftone fade: A halftone shrinks from full size at the collar and hem to nothing toward the chest, adding texture only at the edges.
- **R057** Accent crack network: A jagged crack network in the accent colour on the base turns a plain area into a broken, shattered surface.
- **R057** Tone-on-tone base texture: A light grey ornament pattern on white gives surface to a large light field without lowering its brightness.
- **R058** Inverted texture across a split: One texture is printed dark-on-grey on one half and grey-on-dark on the other, so the split is visible in the texture too.
- **R058** Warped dash field: Diagonal dash stripes broken by wavy lines and holes form a moire-like field that suggests motion.
- **R059** Ghost echo hatch: A faint hatch repeats the hero chevron shape lower down at low strength, extending the spine without new elements.
- **R060** Directional flow field: All texture strokes follow one smooth direction field, so the panel streams in one direction like wind or water.
- **R060** Tone-on-tone base texture: A pale grey texture on white adds depth to a light kit without lowering legibility.
- **R061** Layered base texture stack: Grunge clouds, pinstripes and a hex mesh, each at very low strength, combine into one rich dark surface.
- **R063** Collar-falling halftone fade: Halftone dots shrink row by row from the collar until they vanish at mid chest.
- **R064** Carbon fibre weave: Pinstripes, diagonal twill and large soft slanted bars stack into a carbon-fibre surface on black.
- **R064** Layered base texture stack: Several low-strength textures combined give one rich surface.
- **R067** Checkered herringbone lines: Thin line groups that flip direction each column and alternate dark and faint make a woven, rhythmic field.
- **R067** Ghost echo hatch: Faint versions of the hero shapes appear in the background lines, extending the burst without adding colour.
- **R068** Coverage-graded halftone: Halftone dot size follows a smooth coverage field, giving a soft cloud of texture.
- **R069** Directional scratch grunge: Thin tapering scratches in a measured mix of directions add wear without a dominant angle.
- **R069** Geometric halftone fade: A tessellation of triangles scaled by a smooth size field creates a halftone fade out of shapes other than dots.
- **R071** Collar-down texture fade: A crisp cube pattern is strongest at the collar and fades out by mid chest in opacity steps.
- **R071** Low-key camo on dark base: Camo tones only a few levels apart on near black make a worn ground that never competes with the graphics.
- **R072** Brushed panel grunge: Brighter brush strokes at one angle over a dark fill turn a flat side panel into a worn material.
- **R072** Distressed chevron repeat: A vertical repeat of downward chevron bands, distressed with specks, fills the centre with rhythm while staying light.
- **R073** Collar-falling halftone fade: Dots shrink row by row from the collar until they vanish above the number zone.
- **R073** Opacity texture across a split: One neutral texture at partial opacity sits over both halves and reads light on white and dark on black, tying them together.
- **R074** Halftone-edged masses: Each mass fades into the base through a dot screen whose dots grow toward the edge, and white holes carry the screen into the mass. The outline is soft without any gradient fill.
- **R074** Splatter drips over soft masses: Thin drips, drops and specks sit on top of the large soft masses, adding a second, much finer detail scale.
- **R075** Tapering pinstripe fade: Chest pinstripes narrow evenly to points over about 25 units, so the stripe field fades without any gradient or transparency.
- **R075** Tone-on-tone base texture: A pale grey geometric network on white adds surface interest at very low contrast.
- **R076** Slanted pinstripe field: Thin dark stripes slanted at a slight angle inside a coloured field add speed; under a fade they disappear smoothly into the dark hem.
- **R076** Tone-on-tone base texture: A grey honeycomb on white keeps the light half from looking empty while staying far below the contrast of the graphics.
- **R077** Coverage-graded halftone: Hexagon size grows with the local colour cover, so the cloud fades from a dense centre to scattered small cells at the rim.
- **R077** Hexagon halftone cloud: A halftone made of hexagons instead of dots, shaped as a soft cloud, so the screen reads as both a fade and a tech mesh.
- **R078** Texture inside a solid shape: A loud graffiti fill is clipped to one shape, so the energy is contained and the rest of the jersey stays calm.
- **R078** Tone-on-tone base texture: Fine grey topo contours on white give the open ground a soft organic surface at low contrast.
- **R079** Faint shard line field: Chained zigzag lines a few levels above black fill the dark centre with a cracked texture that is only seen up close.
- **R080** Liquid marble body field: Warped noise cut into two tints with rounded ends and thin marbling strokes gives a poured, liquid surface.
- **R081** Colour-switch pattern bands: One allover pattern changes colour inside chosen bands, so the stripes are drawn by the pattern itself and no outline is needed.
- **R081** Low-key pattern on dark base: The full-panel pattern is only a few levels above black, so it reads as surface while the bright bands carry the design.
- **R082** Angle-shifting stripe fan: Stripes change angle and pitch from top to waist, bending a flat field toward the centre without curves.
- **R082** Low-key pattern on dark base: The full composition is grey only a few levels above black, so the jersey reads as black with an embossed pattern.
- **R083** LED dot rows: Rows of tiny white squares inside dark columns read as lights or perforations and add tech detail at a fine scale.
- **R084** Radial texture glow: A mesh on a dark field is shown at full strength at one point and fades out on an ellipse, so the texture itself acts as a light source.
- **R084** Tone-on-tone base texture: A fine vertical stripe screen in near-base tones covers both the black and the white fields, giving fabric grain.
- **R085** Lava crack overlay: Branching crack veins with drips and flecks in a mid accent tone cross both the dark ground and the blades.
- **R086** Scanline dot rows: Horizontal lines and zigzag dot rows in light grey give the white ground a digital screen texture.
- **R086** Tapering pinstripe fade: Grey pinstripes narrow to nothing at their ends, so lines fade without transparency.
- **R087** Chest-centred texture fade: The honeycomb on white rises from nothing and fades out again, forming a band that never touches the collar or the panel edge.
- **R087** Radial texture glow: A honeycomb inside the dark chest panel is strongest behind the number and fades away above and below, lighting the panel from inside.
- **R088** Plus-mark grid field: Small plus marks on a regular lattice in a tint of the base read as a screen grid at low contrast.
- **R088** Textile geometric top: A light top zone carries a grey geometric repeat (squares, diamonds, chevrons) over a fine grid, distinct from the dark body.
- **R089** Radial texture glow: A honeycomb lit from a point below the hem fades out upward, giving the body a light source and leaving the upper chest dark.
- **R090** Coverage-graded halftone: Dot size follows a measured density envelope, giving a print-style transition from colour to black.
- **R090** Streaked halftone dissolve: Halftone dots grow and shrink along streaks at one angle, so a solid shape breaks up into speed streaks rather than fading evenly.
- **R091** Faceted crystal fill: Three-faced pyramids with a lit grey face and two light blue faces fill a band, giving flat art a 3D glassy depth.
- **R091** Molecule network field: Dots of three sizes joined by straight lines, with no crossings, fill a dark field like a network graph.
- **R092** Collar-falling halftone fade: A light halftone is densest at the collar and scatters out by mid-body, reading as smoke or atmosphere.
- **R093** Density-faded cell texture: Rounded cells shrink and thin out across a field, so the texture fades into flat colour without a gradient.
- **R093** Same texture in both fields: The same cell texture appears on the dark corner and the light body, in tone-on-tone colours, tying the split together.
- **R095** Smoke-trail halftone: Halftone dots follow winding level lines of a noise field, so the dots form drifting trails instead of an even screen.
- **R096** Texture confined to frames: The busy batik is kept to the yoke and side panels outside a black frame, so the body stays calm.
- **R096** Tone-on-tone base texture: Faint floral stripes in a navy only slightly lighter than the base carry the theme into the body without contrast.
- **R097** Diamond net centre: Two families of fine crossing lines in a pale tint of the base run down the middle, like a sports net behind the number.
- **R097** Downward-fading tone-on-tone pattern: Honeycomb side panels go from white at the top to dark slate at the hem, so texture and weight build toward the bottom.
- **R098** Tone-on-tone base texture: A fine grey line pattern sits on the black base at low contrast; it fills the open centre without competing with the panels.
- **R099** Pattern fade to plain base: A bold pattern fades linearly to the base colour across the panel, giving texture on one end and a calm area on the other.
- **R099** Texture inside a solid shape: A fine herringbone is clipped inside the navy blade so a large solid area gains a surface.
- **R100** Illustrative print as body field: A drawn motif print (here crashing waves) fills the whole body in two tones of the base hue, giving identity without a hero graphic.
- **R101** Hem-rising texture fade: A fine pattern rises from invisible to full strength over the lower half, so it begins quietly below the main graphic.
- **R102** Liquid marble body field: A two-tone marble covers the whole body at low light share, giving an organic surface without any focal graphic.
- **R103** Coverage-graded halftone: A halftone whose dots grow row by row adds weight at the hem and works as a gradient in its own right.
- **R103** Directional dry-brush splashes: Tapered brush slivers follow one direction field so the raw texture still reads as motion away from the hero.
- **R104** Diagonal halftone swaths: Narrow swaths of dots run at one diagonal across the calm centre, adding motion without covering it.
- **R104** Pattern clipped inside a bordered zone: A loud fill is clipped inside a shape with a solid border of the base colour, which keeps its edge clean.
- **R105** Shard scatter over gradient: Small black shards scattered on a gradient make the smooth fade gritty and explosive.
- **R105** Tone-on-tone base texture: Fine dark wave lines on a near-black base give texture that only shows up close.
- **R106** Spike-comb chevrons: Each chevron is a row of thin parallel spikes on a V, so the pattern has both an arrow shape and a sharp comb texture.
- **R108** Hatched fade on bar ends: Bar ends dissolve into parallel hatch lines whose coverage falls along the bar, a print-style fade with hard lines.
- **R108** Shaded cell field over fade: A lattice of small cells with shading inside each cell lies over the fade, adding an armour or scale texture.
- **R109** Radial texture glow: The base pattern is brightest at the chest and darkens toward all edges, focusing the eye and lifting the number area.
- **R110** Hem-rising texture fade: A simple line grid appears gradually as the field darkens, keeping a texture where the colour gets quiet.
- **R110** Mirrored texture fades top and bottom: One pattern fades out from the top and a different one fades in at the bottom, leaving a clean band in the middle.
- **R111** Grunge growing toward the hem: Distress marks become larger and denser toward the hem, keeping the chest cleaner.
- **R111** Tinted wash under grunge: A translucent tint of the stripe colour sits under white grunge, so the marks read as peeling paint over a coloured ground.
- **R113** Scratch wear overlay: Fine scratches over the dark body give it wear and depth, weighted toward the top.
- **R113** Tone-on-tone base texture: A fine hex mesh in a near-black tone on the black body adds texture without changing its value.
- **R114** Liquid marble pour from one edge: Marble is concentrated along one edge and the hem and thins out across the body, so the organic field has direction and leaves open space.
- **R115** Bar-built triangles: Triangles drawn only with parallel vertical bars whose ends step, so the pattern is light and technical and keeps one line width.
- **R115** Topo lines in side panels: Contour lines fill the side panels and fade in and out, adding an organic texture beside the hard geometry.
- **R116** Scratch wear overlay: Scratches and specks in black on the colour and grey on the black wear the surface without changing either base.
- **R117** Tone-on-tone ornament lattice: A detailed cultural ornament is printed in a grey close to the black base, so it adds richness without competing with the accent.
- **R118** Arrow-mark streams: Small arrowhead marks on a lattice form streams that read as weave texture and as direction at once.
- **R118** Tone-on-tone base texture: Swelling near-black pinstripes on charcoal add depth without changing the base value.
- **R119** Accent-tinted texture and neutrals: Hollow yellow rings scatter behind the yellow strokes, bridging the accent into the grey texture.
- **R120** Directional line field: Fine see-through hairlines laid over the splashes add speed and detail in a colour that is already in the palette.
- **R121** Textile ornament rows fading before the number: The ornament stops at the yoke's lower border; below it only a one-step tone-on-tone splash remains.
- **R122** Carbon fibre surface: A fine diagonal weave in charcoal on black gives the shield a technical finish without adding contrast.
- **R123** Grunge distributed from one edge: The splatter is thick in the corner and thins toward the sash, so it reads as a deliberate spray rather than noise.
- **R124** Geometric halftone fade: A triangle tessellation scaled by a density field fades the collar and hem texture out before the number.
- **R125** Scan-line fade: Base-colour stripes that thin row by row dissolve a graphic field into the plain area above.
- **R125** Wear overlay in the base colour: Silver scratches over the strokes make them look printed and worn.
- **R126** Tone-on-tone hex mesh in the spine: Charcoal hexagon outlines on black give the calm spine a surface without contrast.
- **R127** Twill from two crossing line systems: Diagonal charcoal bands cut by fine vertical black lines make a twill-like weave with no single woven tile.
- **R128** Vertical speed grain: A fine, even white pinstripe field fills one side strip and reads as a lighter panel at distance and as grain up close.
- **R129** Tone-on-tone base texture: Light warm grey dry-brush on white fills the base with a rough surface one value step from white.
- **R132** Ghost echo of the hero in the texture: The background swirls repeat the spirals inside the dragon, faintly, in a near-base green.
- **R133** Tone-on-tone base texture: The cloud-scroll ornament is very light grey on white, visible only as a tint, so it fills the ground without fighting the hero.
- **R134** Directional brush field: Every stroke shares one slant of about 60 deg, which turns the chaos into one direction of speed.
- **R135** Tech detail fields: Near-black chamfered panels and a hatch block on black add a machined depth that shows only up close.
- **R136** Texture clipped into a shape: The gold dot grid sits only inside the outlined flame shapes, so the shapes read as tinted rather than solid.
- **R137** Halftone inside the accent: A dark red dot screen inside the red arch gives depth tone-on-tone without a new colour.
- **R138** Tone-on-tone pinstripe field: Alternating black and charcoal vertical bands make a field texture using only two near-identical darks.
