# 5. Color systems (generated)

Colour combinations, contrast, gradients and colour distribution.

Generated from `techniques/colors.jsonl` and the reference records; edit those, not this file.

25 techniques; 142 observations from references.

## COL-001 · Neutral structure plus one saturated accent

**Principle.** Black, white and greys carry the layout and one saturated hue does all the colour work; a single accent reads strongest when it is scarce and placed on edges and focal shapes. This is the most common system in the references (46 of 117) and it lets the team colour be swapped later.

**How, with our assets.** Give the neutrals 80-95 % of the panel and the accent 5-20 %, never more than about 0.38. Put the accent only on boundaries, edge lines, needles and one focal mass, never as the base. Examples: R113 #1d191a 0.45, #bababa 0.30, #fe000a 0.13, #ffffff 0.06; R055 #0c0c0c 0.56, #ffffff 0.26, #f20463 0.18; R060 #ffffff 0.69, #e6e6e6 0.27, #22ade2 0.04; R086 #fcfcfc 0.62, greys, navy #1e2e62 0.20. Textures stay neutral (#1b1b1b on #020202, #e6e6e6 on #ffffff).

**When.** Almost any style; esports kits where the client colour is not fixed; designs whose structure is already strong in value.

**Avoid.** A second saturated hue or an accent-coloured texture dilutes the system. An accent share above about 0.4 turns it into a two-tone scheme and the accent loses its pull.

**Seen in.** R010, R012, R014, R015, R016, R021, R026, R029, R033, R048, R053, R055, R057, R060, R063, R064, R065, R070, R073, R077, R081, R082, R083, R086, R089, R090, R092, R105, R113, R117, R118, R127, R131

**Assets.** `es-ref-113`, `es-ref-113c`, `es-ref-055`, `es-ref-086`, `es-ref-064b`, `es-ref-117`

- 2026-12-15: O013: O013: fuchsia #e8177d with charcoal #1d1a1f on #f1eff0; charcoal both letters the kit and gives the burst its dark step.
- 2026-12-15: O021: O021: ice blue #9fdcff on navy #0a1220 with white lettering; the accent is light enough that thin HUD lines still read.
- 2026-12-15: R127 (upload): black and charcoal about 89 %, orange about 8 % carrying all the colour, white about 3 % at the collar and one hem line.
- 2026-12-15: R131 (upload): with only maroon #6d000d (0.38) on black, the low hero-to-base contrast reads as a premium dark print; lettering in a third colour would dominate easily.
- 2026-12-15: O031: O031: concrete, black and one cobalt: black carries the hero and lettering, cobalt only shadows, stripes and small marks.
- 2026-12-15: O032: O032: gunmetal and steel with one hazard yellow; yellow only on trims, lines and small accents keeps a flat three-colour armour read.

## COL-002 · Single-hue value ladder

**Principle.** One hue at three to eight values gives full hierarchy from value alone and keeps the design unified; the lightest step is kept for the hero or for thin needles and edges, the darkest for one focal mass or the frame.

**How, with our assets.** Pick one hue and space its values evenly from near-black to near-white; assign base to a dark or mid step and keep the extreme light step under about 10 % of the panel. Examples: R094 #03265c, #014eb7 (base 0.40), #0f82f0, #35c7fb, #90e2fb, #c9ebf8 (light needles only); R098 #000000, #02182f, #0b3a6e bars, #108ad2 edge only; R028 #020621 to #def5fd in eight blues; R037 #66999a base, #93c6c7 texture, #ffffff 0.05. Warm ladders work the same way: R004 #280b01, #5a1e10, #c7b492, #ebe2be, #faf1d0.

**When.** Clean, technical or calm designs; sweep-flow designs whose motion comes from value; any kit that must read as one colour.

**Avoid.** Steps closer than about 25 grey levels merge. Using the lightest value for background motifs flattens the hierarchy (R049 kept the middle value for motifs and is a weak rebuild).

**Seen in.** R002, R004, R006, R018, R028, R037, R041, R049, R052, R076, R085, R094, R098, R102, R110, R114, R115

**Assets.** `es-ref-094`, `es-ref-094b`, `es-ref-094c`, `es-ref-094d`, `es-ref-094e`, `es-ref-098`, `es-ref-098m`, `es-ref-098b`, `es-ref-052`

- 2026-12-15: O016: Base #eef1ea, marble #d6e0d2 and #a9bda4, rule #6f8f6c: two field steps plus one darker line step is enough on a light base.
- 2026-12-15: O026: O026: rust #8a2a0c under blaze orange #ff5a1f gives a two-step ladder that reads as one sweep on off-white.
- 2026-12-16: O046: O046: near-white, pale green tint, emerald and pine: one green ladder, the darkest step for lettering and shard rims.

## COL-003 · Opacity-step fade

**Principle.** Every gradient is built as nested flat copies of one colour at computed opacities, each cut by a straight line across the fade, so fades stay exact in flat vector print files and can follow any direction or shape.

**How, with our assets.** For an N-step linear fade, stack N copies of the fading colour over the full colour; copy i covers the region beyond its cut line at opacity 1/(N+1-i), so the stack reads in even steps (R056: 20 levels; R079: 32 layers at 1/(33-q); R103: 26 steel rectangles from y_k to the hem at 1/(27-k)). Use 16-32 steps for large areas, 8-12 for small shapes. Clip the stack to the shape it shades. Library pieces built this way: es-ref-016g01 (32 gold steps), es-ref-051s00 (18 steps), es-ref-056L01, es-ref-103f01, es-ref-105g01, es-ref-110g01, es-ref-112g01, es-ref-115g00, es-ref-076n01.

**When.** All fades in the library: hem fades, glows, blade gradients, pattern fades.

**Avoid.** Fewer than about 12 steps over a large area shows banding at close range; R099 and R108 needed 39-40 pieces to look smooth. Cut lines must all be parallel (or concentric for radial fades) or the steps show.

**Seen in.** R009, R016, R017, R024, R035, R036, R051, R053, R056, R066, R076, R079, R097, R099, R103, R104, R105, R108, R109, R110, R112, R115

**Assets.** `es-ref-016g01`, `es-ref-051s00`, `es-ref-056L01`, `es-ref-079p01`, `es-ref-103f01`, `es-ref-105g01`, `es-ref-110g01`, `es-ref-112g01`, `es-ref-115g00`, `es-ref-076n01`

## COL-004 · Split-value panel with the accent on the seam

**Principle.** Large dark and light fields side by side give the strongest structure possible; the accent placed only on the seam between them reads against both fields at once.

**How, with our assets.** Divide the panel into big black and white (or navy and white) fields, roughly 0.3-0.55 each, then run the accent as edge lines, blades or one mass along the boundary. Examples: R070 #ffffff 0.55, #010101 0.32, #fb0202 0.08; R083 #ffffff 0.52, #020101 0.30, #f0090a 0.09 on the boundary only; R009 #082947 0.48, #fefefe 0.32, #df7f0e 0.08. Put the number on whichever field gives it the stronger contrast and keep the seam out of x 0.2-0.8 at y 0.30-0.52, or make the seam pass behind the whole number box.

**When.** Split-field, diagonal-sash and side-frame layouts; esports kits that must read from a distance.

**Avoid.** A seam through the middle of the number splits the digits across two grounds. Texture of the same strength on both fields flattens the split.

**Seen in.** R009, R010, R018, R019, R024, R027, R046, R055, R064, R070, R073, R075, R076, R083, R084, R087, R088, R093, R112, R113, R116, R117

**Assets.** `es-ref-070`, `es-ref-083d`, `es-ref-009`, `es-ref-009o`, `es-ref-073`

## COL-005 · Monochrome value-only palette

**Principle.** Black, white and a few greys only: all hierarchy is value, contrast and texture do the work, and the design accepts any team accent later without a clash.

**How, with our assets.** Use 3-8 neutral steps with clear jobs: base, one or two texture greys close to the base, a mid grey for support shapes, white (or black) for the hero. R024 #000000 0.42, #141414 texture, #414141, #7c7c7c, #b5b5b5, #e5e5e5, #ffffff 0.14; R087 #000000, #2e2e2e, #474747, #636363 as accents, #ffffff 0.28; R069 #000000 0.66, #323232, #cacaca, #fefefe 0.04 for the hero only.

**When.** Stealth and premium looks; templates whose accent is added per team; grunge and texture-led designs.

**Avoid.** Without one clear lightest or darkest hero value the design reads grey and flat. Steps closer than about 20 levels merge.

**Seen in.** R019, R022, R024, R027, R031, R043, R045, R047, R058, R059, R069, R087, R104, R120, R133

**Assets.** `es-ref-024`, `es-ref-024l`, `es-ref-024s`, `es-ref-087`, `es-ref-069w`, `es-ref-019`

- 2026-12-14: R120 (upload): with no hue at all, the lightest value acts as the accent when it is used only for the smallest things.
- 2026-12-15: O012: O012: four greys with a faint olive cast (#25271f to #b3b6a6) on #111210 still read as monochrome and give the kit a material feel.
- 2026-12-15: O028: O028: 14 steps from #151515 to #ebebeb on #0a0a0a, each about 8-30 levels apart, read as an even ladder; only the four smallest centre steps go above #a0a0a0.
- 2026-12-15: R133 (upload): white, #d5d5d6, #99999c and near-black only; smoke ribbons read as turning from two flat greys plus a black edge stroke on the shadow side.

## COL-006 · Red, black and white racing triad

**Principle.** Black, one pure red and white, each in a fixed role, give the classic motorsport punch: black for structure, red for the mass or edges, white for highlights or the field.

**How, with our assets.** Choose the base (black #000000-#030303 or white #fdfdfd) and give red 0.08-0.38 of the panel: R065 #000000 0.70, #fb0200 0.20, #fbfbfb 0.10; R077 #030202 0.66, #fd0101 0.18, #ffffff 0.10 for edges; R090 adds a dark grey slab #4d4d4d as a fourth step. Pure red (#fb0202, #fe000a, #e40001) reads best; a darker red (#ab2e32, #460102) can be a shadow facet.

**When.** Aggressive-blade and racing designs; high-contrast kits that must work in two or three inks.

**Avoid.** Red and white touching without a black gap vibrate and lose the edge; leave a base-colour gap (ELEM-007). Red behind the number cuts its contrast in half compared with black or white.

**Seen in.** R015, R046, R064, R065, R070, R077, R083, R090, R113, R116, R117, R126, R137

**Assets.** `es-ref-065`, `es-ref-077`, `es-ref-077w`, `es-ref-090`, `es-ref-070`, `es-ref-117`

- 2026-12-15: R126 (upload): the racing triad plus a silver #bababa light field (about 27 %) that keeps red and white for the sharp shapes.
- 2026-12-15: R137 (upload): black top field, pure red hem field and a single white pinline on their boundary, white kept to about 1% of the panel.

## COL-007 · Hem-falling fade

**Principle.** The body darkens toward the hem (or is lit from the collar), which weights the jersey low, calms the bottom edge and lets the bright graphics high up float on the darkest ground.

**How, with our assets.** Lay a base-colour opacity-step stack (COL-003) from mid height to the hem: R076 royal #0664ef to navy #021d48 in 20 steps; R103 deep blue #060a6c at y 38 to steel #336799 at y 109 in 26 steps; R051 green blades darken into #0a3433 from y 34 to y 124 in 18 steps; R110 shield to navy from y 46.5 to 114 in 16 steps. A collar-lit version fades white to the base from collar to waist (R112, es-ref-112g01). A dark halftone fading in toward the hem is the dot version (R106).

**When.** Bright shoulder or yoke graphics; designs that feel top-heavy or unanchored.

**Avoid.** Starting the fade above the number box puts the digits on a changing ground; begin below y 0.52 on the front or accept a ground that varies by less than about 20 levels across the box.

**Seen in.** R017, R039, R051, R059, R076, R079, R097, R103, R106, R110, R112

**Assets.** `es-ref-076n01`, `es-ref-103f01`, `es-ref-051s00`, `es-ref-110g01`, `es-ref-112g01`

## COL-008 · Hem-rising fade or glow

**Principle.** Colour or light building from the hem upward frames the bottom, repeats the top colour at the hem and balances a heavy yoke, while the middle stays quiet for the lettering.

**How, with our assets.** Fade the accent in from about mid height to full at the hem: R066 cyan #00f6e7 side bands over navy #01142c from zero at mid height to full at the hem; R105 blue over black from y 71.6 to the hem in 20 steps (es-ref-105g01); R115 teal #268e97 from opacity 0 at y 19 to full at y 121 (es-ref-115g00); R025 blue glow from y 60 to the hem drawn as tapered stripes 0.5 units apart. R016 fades gold pinstripes in from both the hem and the collar, gone 23.5 units in, so colour frames top and bottom.

**When.** Designs with a solid accent yoke that need an answer at the bottom; dark kits that need light low down.

**Avoid.** A glow that rises into the number box lights the digits unevenly. R025's glow reads as a hard column in the rebuild: soften the side edges of a rising glow.

**Seen in.** R012, R016, R025, R029, R036, R066, R101, R105, R115

**Assets.** `es-ref-105g01`, `es-ref-115g00`, `es-ref-025g`, `es-ref-016g01`, `es-ref-066`

- 2026-12-14: O006: a hem glow in the accent at about 0.22 opacity ties stripe ends together on black.
- 2026-12-15: O014: O014: es-tx-d039-solid as a pattern with an opacity fade (cyan 0.14 from the hem) gives a glow without a gradient fill.
- 2026-12-15: O018: The rising glow comes from the hero itself (royal blue mandala) plus a halftone behind it, no gradient fill needed.

## COL-009 · Centre glow behind the focal area

**Principle.** A soft elliptical glow, usually made by brightening a pattern's lines or the base toward one point, lifts the chest or the focal shape and pushes the dark frames forward without adding a shape.

**How, with our assets.** Raise the opacity of the pattern lines (or a lighter base copy) on an ellipse centred near (0.5, 0.42-0.51) and fall off toward the edges in 7-14 steps: R009 light hex lines #2f6c9f in 8 steps, sigma about 24 units; R019 white hex lines, 12 steps peaking at the axis y 49; R104 base glow black to #3d3d3d on an ellipse about 37 x 44 units in 20 nested ellipses (es-ref-104g19); R089 hex brightness falling as (1 - r)^1.61 in #efb94d. Keep the glow low in contrast (pattern lines only) where it sits behind the number.

**When.** Dark-base esports kits with honeycomb or grid textures; designs whose chest feels dead.

**Avoid.** A glow centred on the number box must stay faint (line contrast only) or it competes with the digits. Off-centre glows need a reason, such as a focal shape (R046 places one per field).

**Seen in.** R009, R015, R019, R046, R084, R087, R089, R104, R109, R118

**Assets.** `es-ref-009h0`, `es-ref-019p01`, `es-ref-104g19`, `es-tx-d009-hex`, `es-tx-honeycomb`

- 2026-12-15: O009: O009: interior #251c0d on #0b0a09 is the smallest step that still reads as a separate crest.

## COL-010 · Gradient inside each shape along its own axis

**Principle.** Ramping colour along and across each blade or flame makes it look lit or hot from within while the background stays flat; the shapes carry all the colour movement.

**How, with our assets.** Fill the shape with the start colour and stack opacity steps of the end colour cut square to the shape's own direction: R079 cyan #0abcec to purple #7e3d95 in 32 layers (es-ref-079p01); R109 red #fb0901 to orange #fa7a14 along the length (10 steps) and to black toward the edge (12 steps, es-ref-109f01); R118 12 measured colours from #db1316 to #e39816 as bands across each flame (es-ref-118f0 to es-ref-118f8); R018 each blue shape its own linear fade in bands every 2 RGB levels.

**When.** Fire-energy and blade designs; gradient accents on a dark base.

**Avoid.** Different directions on neighbouring shapes look random unless they share one light source. Avoid gradients inside thin lines; they read as uneven colour.

**Seen in.** R018, R039, R044, R053, R079, R109, R112, R118

**Assets.** `es-ref-079`, `es-ref-079p01`, `es-ref-109`, `es-ref-109f01`, `es-ref-118f0`, `es-ref-118f8`

## COL-011 · Metallic shading from flat bands

**Principle.** Metal (gold, silver, chrome) reads from a base tone plus a light and a dark tone placed as lit and shadow sides, or as many flat bands along the shape; it prints as vector but looks polished.

**How, with our assets.** Two-tone: light gold #fdeb9c over dark gold #a67d3b as lit and shadow sides (R061, es-ref-061g over es-ref-061e). Banded: base gold #f0a000 under 16 cream #fff5dc bands (0.062 steps) and 10 brown #5a3c0a bands (0.076), cut square to the blade axis (R089, es-ref-089). Chrome: 24 grey bands from #1e1e1e to #fefefe across a sweep, each halved by a faint veil (R027, es-ref-027s150). Silver fading from #f5f5f5 at the inner edge to black at the panel edge in 22 steps (R045, es-ref-045s10).

**When.** Premium, trophy and heritage looks; one metallic hero on a black or navy base.

**Avoid.** Metallic shading on everything looks cheap; keep it to the hero. Flat yellow is not gold: it needs the shadow tone.

**Seen in.** R027, R039, R044, R045, R061, R089

**Assets.** `es-ref-061g`, `es-ref-061e`, `es-ref-089`, `es-ref-027s150`, `es-ref-045s10`, `es-ref-044w14`

- 2026-12-15: O010: O010: eleven copies of one sweep shifted 0.0035 each, near-black to white to mid steel, read as polished chrome on the garment.
- 2026-12-15: O020: O020: champagne #e6c98f over bronze #6b4c24 with black between them reads as metal; the darker the bronze, the more the light edge pops.
- 2026-12-15: O020: O020 style pass: carry the hero's light and shadow pair into the frame lines (champagne line over a bronze line) so the frame reads as the same metal.

## COL-012 · Metallic hairline on a dark or cool palette

**Principle.** A thin warm gold line on black, navy or an all-blue palette adds a premium accent with almost no area and keeps the strong value contrast of the main pair intact.

**How, with our assets.** Keep gold to lines 0.6-2 px wide, edge traces, hatched columns and small lower masses, 1-14 % of the panel: R010 #e7b13a 0.05 on a black/white split; R042 #d1b689 0.01 on blues; R026 #f1c575 beside red on charcoal; R003 #d99d34 0.14 on navy #001c41 in thin lines and hatched columns; R016 #b17f4a pinstripes on black.

**When.** Premium, heritage and club looks; finishing a neutral or cool scheme.

**Avoid.** Large gold areas lose the metallic effect and read as mustard. Gold next to yellow accents muddies both.

**Seen in.** R003, R010, R016, R026, R042, R136

**Assets.** `es-ref-010g`, `es-ref-042i`, `es-ref-026g`, `es-ref-003c`, `es-ref-016`

- 2026-12-15: O030: O030: deep plum #251033 with platinum #d3dae4 lines and an amethyst #7c4fa3 inner line; white lettering reads cleanly with the app's plum outline.
- 2026-12-15: R136 (upload): gold at about 3% of the panel, used only as outlines, contour hairlines and a dot fill on black, beside solid white flames that carry the hero.
- 2026-12-16: O049: O049: rose gold hairlines on deep wine, dusky rose for the band, ivory lettering: one metal colour does all the drawing.

## COL-013 · Close-value fields with one bright line colour

**Principle.** When the block colours are close in value the structure is quiet, so a single bright line colour does all the drawing; many busy layers can stack and still read as one calm surface.

**How, with our assets.** Choose two or three fields within about 30 levels of each other and one bright colour used only in thin lines and small bars: R101 purple #373a71 0.50 on navy #012754 0.40 with yellow #fccb04 0.10 in lines; R058 #030303 and #282828 split with white carrying all the contrast; R088 deep teal #1b3638 with green #74ee7b 0.04 in lines; R082 #020202 and #1b1b1b with teal #4bb5b0 at the side edges. A very narrow light version stacks seven greys between #f3f3f3 and #c5c5c5 (R050).

**When.** Tech-hud and geometric-panel designs; patterned bases that must stay calm behind the number.

**Avoid.** If the bright colour also fills shapes, the quiet structure is lost. Lettering on close-value fields needs the bright colour or white to read.

**Seen in.** R050, R058, R082, R088, R101, R107

**Assets.** `es-ref-101`, `es-ref-101d`, `es-ref-088`, `es-ref-058`, `es-ref-082`

## COL-014 · Mid-tone base with dark and light graphics

**Principle.** A mid-value base (teal, grey, royal) lets a near-black and a white graphic contrast with it equally, giving three clear value levels and twice the graphic vocabulary of a dark or light base.

**How, with our assets.** Base at a mid value, 0.4-0.78 of the panel; one dark colour and white as the two graphic colours: R034 #51cbca with #24292b frames 0.20 and #f3fdfd 0.08; R043 #cacaca with #fefefe 0.24 and #1d191a 0.17; R106 purple #8017ec with #201617 and #ffffff; R095 #12a3a7 with white and tints of teal for the dots.

**When.** Bright team colours as base; designs that want both black and white lettering options.

**Avoid.** Mid-tone texture inks on a mid-tone base vanish; texture must be a tint or shade of the base, clearly lighter or darker. A mid base leaves no calm area unless the number gets an outline (R106 has no calm area).

**Seen in.** R017, R034, R037, R043, R095, R097, R100, R102, R106, R125

**Assets.** `es-ref-034`, `es-ref-034b`, `es-ref-095`, `es-ref-106`

- 2026-12-15: R125 (upload): a silver #c9c9c9 base carries white and black strokes in equal shares (about 14 % each).

## COL-015 · Accent-tinted texture and neutrals

**Principle.** Texture lines and neutrals take a dull, dark or light version of the accent hue, so the background belongs to the accent's family instead of looking cold beside it, and the texture never competes with the accent.

**How, with our assets.** Mix the texture ink from the accent toward the base: olive #8a8462 and #6c5714 rings for a yellow #f7db46 accent (R033); warm greys #a99895, #bfaeab for a red #ba1f23 accent (R067); #6a3717 hex lines for red-orange blades (R109); olive #9cab77 lines on dark grunge (R071); teal tints #1d7c81 and #d9f3f3 for teal dots (R095); a darker tone of red and of black for grunge (R116). A honeycomb that shifts from #5c6469 to #2a85b6 down the chest ties the texture to the glow (R025).

**When.** Any design with an all-over or zone texture next to a saturated accent.

**Avoid.** The tint must stay low in contrast against the base (about 10-30 levels); a texture in the full accent colour reads as a second hero.

**Seen in.** R025, R030, R033, R067, R071, R095, R109, R116, R119

**Assets.** `es-ref-033k`, `es-ref-067`, `es-ref-109`, `es-ref-071c`, `es-tx-d109-hex`, `es-tx-d061-grunge`

- 2026-12-14: R119 (upload): hollow accent-colour rings scattered behind the accent strokes bridge the colour into the texture.
- 2026-12-15: O023: O023: coral #ff7a5c tints the pattern at 0.08 on the body and 0.45 in the bands; white lettering, the number outline picks up the coral.

## COL-016 · Dot, width and density fades instead of opacity

**Principle.** Tone can change by geometry instead of transparency: dot size, line width or mark density grows or shrinks across the panel, which keeps every mark a solid ink and suits screen-printing and two-ink designs.

**How, with our assets.** Halftone: a square or staggered lattice whose dot diameter falls linearly row by row until it vanishes (R063 pitch 3.2 units, d = 10.76 - 0.5j px, gone at y 64; R073 pitch 3.07 units, gone at y 80, one #595959 layer at 0.302 over both halves). Width: stripes widening toward the hem at a fixed pitch (R028), lines narrowing evenly to points (R075, R086), scan-line rows whose strokes grow 1 to 10 px (R043). Density: hexagon cells scaled by the square root of cover (R077), triangles of a tessellation scaled about their centres (R069), halftone edges where dots grow toward a mass edge (R038, R074).

**When.** Halftone-pop and two-ink designs; fades over flat colours where opacity would create new tints.

**Avoid.** Dots under about 0.5 px at the light end drop out in print; stop the field where they would get that small. Coarse lattices behind the number break the digits' edges.

**Seen in.** R011, R013, R020, R028, R029, R031, R038, R043, R055, R063, R068, R069, R073, R074, R075, R077, R086, R090, R092, R103, R106, R124

**Assets.** `es-ref-063`, `es-ref-073`, `es-ref-031`, `es-ref-069`, `es-ref-074`, `es-ref-020`, `es-tx-d106-dots`, `es-tx-d086-dots`

- 2026-12-15: R124 (upload): original vector of R069 confirms the triangle halftone fade is drawn by triangle size alone, full at the collar, gone by y 0.45 and back at the lower centre.

## COL-017 · Faceted tone steps

**Principle.** Two or three flat tints of one hue placed as facets, layers or a lighter tint behind a darker one give a sculpted, bevelled or foreground-background look without any gradient.

**How, with our assets.** Split a shape into faces in light, mid and dark of one hue: R084 orange #e6a14a, centre #c45520, rust #a84321 (es-ref-084, es-ref-084d, es-ref-084e); R085 black to grey to orange #f1702c to yellow #fcd151 as stacked layers for a hot rim. For depth between layers, put a lighter tint behind and the stronger tint on top: R080 #e76b90 over #f6e0ec; R074 #cccccc over #e6e6e6; R114 #4d3485 over #cecbe7.

**When.** V blades, flames, marble and splash designs; single-hue palettes that need a foreground and background.

**Avoid.** Facets must follow one light direction. Tints closer than about 20 levels do not separate.

**Seen in.** R061, R064, R074, R080, R084, R085, R114

**Assets.** `es-ref-084`, `es-ref-084d`, `es-ref-084e`, `es-ref-085d`, `es-ref-114b`, `es-ref-114`

## COL-018 · Grey ladder with one hot accent

**Principle.** Several close greys build a dark, tone-on-tone field and one saturated colour carries every focal shape; the low-contrast ground makes the accent the only loud thing on the panel.

**How, with our assets.** Four close greys spaced 10-25 levels apart for base, shadow, texture and support, then one hot colour at 0.07-0.12: R033 #1b1b1c, #2b2c2f, #383a3e, #525459 with yellow #f7db46 0.07; R048 #bababa, #cacaca, #000000 with red #f9020a 0.08; R118 #121212, #262626, #4a4a4a, #7c7c7c with fire #e56c0c and #db1316; R026 #020202, #1d181a, #4d4e55 with red #f30506 and gold #f1c575.

**When.** Camo, grunge and stealth designs with a single bright hero.

**Avoid.** If the accent also appears in texture at full strength, the focus scatters. A light grey ladder with a light accent (yellow on pale grey) loses the contrast.

**Seen in.** R026, R033, R048, R118, R119

**Assets.** `es-ref-033`, `es-ref-048b`, `es-ref-118f8`, `es-ref-026`

- 2026-12-14: R119 (upload): five greys within 25% lightness plus lemon yellow #fddb3b at about 4% of the panel; the yellow stays out of the centre.
- 2026-12-16: O048: O048: near-black, steel and one hot orange; white only for lettering and rivets.

## COL-019 · Single-colour alpha glow

**Principle.** All coloured shapes are one accent at different opacities over a dark base, so every fade and shape seems to come from one light source and emerge out of the dark.

**How, with our assets.** Choose one accent and draw every graphic as that colour at a measured alpha, built from opacity steps: R056 navy #04215e over #010103, chevron arms fading toward their ends from peaks 0.93 to 0.69 (es-ref-056L01); R066 cyan #00f6e7 over #01142c with alpha 0.05 + 0.0044y on the yoke and bands fading in to full at the hem (es-ref-066). Add crisp white hairlines on top for structure (es-ref-056w).

**When.** Dark tech and tribal designs; glow and neon looks with one colour.

**Avoid.** A second hue breaks the single-light illusion. Alphas below about 0.1 vanish on the print; keep the faintest visible steps above that.

**Seen in.** R056, R066

**Assets.** `es-ref-056`, `es-ref-056L01`, `es-ref-056w`, `es-ref-066`

## COL-020 · Analogous hue family

**Principle.** Neighbouring hues (violet to magenta, navy to cyan, yellow to orange) give variety through hue, value and saturation while staying unified; black or white supplies the hard contrast.

**How, with our assets.** Pick two to four hues within about 60 degrees and spread them over value: R036 #45207e base, #7b56b3, #9444c2, #af60dd, #9213a3, #e3b5fe lines; R096 navy #073559, #067a93, cyan #03afc2 with black and white edges; R044 #fac113, #ffef05, #fff700, #f8b11a with black only for contrast; R107 #f9b819 lead with #ae1216 as a darker second accent on black.

**When.** Calm, ornamental or flame designs; teams with two neighbouring colours.

**Avoid.** Without one clearly darker or lighter colour the family flattens; add black, white or a very deep step. Equal shares of every hue read as indecision.

**Seen in.** R036, R040, R044, R051, R079, R096, R100, R103, R107, R109, R130, R134

**Assets.** `es-ref-036`, `es-ref-036p`, `es-ref-096`, `es-ref-096c`, `es-ref-044`, `es-ref-107`

- 2026-12-15: O018: Navy #0b1030, halo #18215e, royal #2f56d9: one blue family, white lettering.
- 2026-12-15: O029: O029: ivory, terracotta, saffron, madder and umber read as one warm earth family; saffron carries the line work and accents, umber the lettering.
- 2026-12-15: R130 (upload): gold #ffaa00 tongues inset in orange #ff8b00 on black give an inner-glow step with two flat neighbouring hues (about 0.14 and 0.46 of the panel).
- 2026-12-15: R134 (upload): orange, red-orange, red and maroon with the darkest step reserved for the hero head, so value alone finds the focal point in an all-warm panel.

## COL-021 · Heritage club palettes

**Principle.** Classic club and national pairs (gold on navy, royal and gold, red, white and blue) read as traditional and premium when the brighter colour is kept to thin lines and small masses on a large dark or white ground.

**How, with our assets.** Gold on navy: #001c41 and #052854 with #d99d34 0.14 in lines and lower masses (R003); #1d2c48 and #0b172e with #fbb52c 0.18 (R093). Royal and gold: #120e6f and #020785 on white with #ddd164 0.03 as piping (R008). Red, white and blue: navy #01014b base, white structure 0.22, red #fd0102 0.06 in thin shapes (R011); or white base with #a93131 and #140e7b at 0.08 each (R020); flag stripe set #1f2d4a, #fe0000, #0f8fc0 grouped in one place, rest neutral (R099).

**When.** Stripe-classic and heritage designs; football and club briefs.

**Avoid.** Red and blue in equal large areas look like a flag, not a kit. Keep the third colour to one place.

**Seen in.** R003, R008, R011, R020, R093, R099

**Assets.** `es-ref-003c`, `es-ref-008p`, `es-ref-011r`, `es-ref-093`, `es-ref-099`

- 2026-12-15: O025: O025: navy for mass, red only as a 0.012-0.025 offset rim and one thin collar V, white field: reads heritage and sharp.
- 2026-12-15: O025: O025 style pass: red stays on edges and lines only (rims, piping, yoke, V echoes); navy carries every mass.

## COL-022 · Warm neutral ground with one muted accent

**Principle.** A cream or warm-white ground with one muted accent (teal, tan, brown) and black only as line reads as vintage and calm; every tone feels printed on paper.

**How, with our assets.** Base cream #e8d2b4 to #fef9ec at 0.5-0.7, textures one or two steps off the base (#e0cbad, #fae5c7), one accent at about 0.12-0.26: R005 teal #066665; R007 tan #cab8a0 on #ffffff with #040200 lines; R023 dark brown #3f2210 with tan #a57c52 on white; R006 near-black green #0c1908 stitches with sage #818974 and #abb29e.

**When.** Retro, heritage and knit designs; football and lifestyle briefs rather than esports.

**Avoid.** Saturated accents or pure black masses break the vintage tone. Too little value contrast between accent and cream leaves the number weak.

**Seen in.** R004, R005, R006, R007, R023

**Assets.** `es-ref-005`, `es-ref-007`, `es-ref-023`, `es-ref-023b`, `es-ref-004`

- 2026-12-15: O017: Espresso #1d1714 with rust #c4562e and a light rust #e39a6a for the ring centres; cream lettering #f1e6d3.
- 2026-12-15: O019: Cream #f3ecdc with burgundy #7a1f33 and deep burgundy lettering #5a1426.
- 2026-12-15: O022: O022: ivory #efe9dc, emerald #0f5e46 and a brass #b08d4a inner line, with near-black green lettering; brass only as a hairline beside emerald.

## COL-023 · High-contrast two-ink palette

**Principle.** Two inks only, usually a saturated warm accent on near-black, give maximum contrast and a strong identity, and all range comes from shape, line weight and dot density.

**How, with our assets.** Base near-black #010100-#0a0901 at 0.5-0.72 and one accent at 0.27-0.40: R062 #f4ad0c 0.28; R063 #fff000 0.27 (mid grey only for texture); R116 #e42027 0.38 with darker tones of each ink for grunge; R029 #1dcb14 with white. Light versions: R038 #013332 on #ffffff; R112 #013298 with white and one tint #7f98cb. Make tone with halftones (COL-016) instead of new colours.

**When.** Low-cost printing, bold esports kits, halftone-pop and grunge designs.

**Avoid.** Yellow on black needs dark olive tints for texture, not mid greys, or the texture looks dirty (R030 is a weak rebuild). Without a calm area the two inks fight the number.

**Seen in.** R029, R030, R038, R062, R063, R111, R112, R116

**Assets.** `es-ref-062`, `es-ref-063`, `es-ref-116`, `es-ref-029`, `es-ref-112u`

- 2026-12-15: O033: O033: black and red on newsprint cream (#f7f2e3) is enough for a full pop look when the red appears as solid, offset plate and dots.

## COL-024 · Small complementary spark

**Principle.** A small share of the complement of the main hue, often under 10 % and sometimes under 1 %, gives sparks of contrast that read strongly without changing the scheme.

**How, with our assets.** Keep the complement to claws, edges or single lines: R009 orange #df7f0e 0.08 on navy #082947 and white; R078 orange #c36a54 0.01 inside a purple #1f0642 field; R013 yellow #f6f83c 0.06 on blue #3d41c7 blade edges; R101 yellow #fccb04 on navy and purple. Darken the complement slightly along its length (R009 claws to #cd640d) to sit it in the light.

**When.** Cool dark palettes that need a focal point; one-hue designs that feel flat.

**Avoid.** Above about 0.15 share the complement fights the base for dominance. Never put it behind the number.

**Seen in.** R009, R013, R078, R093, R101, R108

**Assets.** `es-ref-009o`, `es-ref-009r`, `es-ref-078`, `es-ref-013y`, `es-ref-101d`

## COL-025 · Colour-swapped halves

**Principle.** Mirroring the layout but exchanging black and white (or accent and neutral) between the halves keeps symmetry of form while the colour becomes asymmetric; a constant accent or one texture across both halves ties them together.

**How, with our assets.** Build the left half, mirror it, and swap the two neutrals on the right: R073 #ffffff and #000000 at 0.42 each with red #e1090b unchanged on both halves and one dot halftone #595959 at 0.302 over both (es-ref-073); R058 black dashes on grey left and grey dashes on black right. Small marks in swapped colours (accent on white, white on accent) link zones (R092).

**When.** Split-field and split-value designs; esports kits that want asymmetry without losing balance.

**Avoid.** The number box straddles the seam, so the digits need an outline or a colour that reads on both halves. A texture must be mid grey at partial opacity to read on both.

**Seen in.** R058, R073, R092

**Assets.** `es-ref-073`, `es-ref-073b`, `es-ref-058`, `es-ref-092c`, `es-ref-092d`

## Observations from references

Every technique an analyst recorded for this category, by reference.

- **R002** Tint-shade blade pair: One hue in a mid shade and a pale tint, on a white base, with a near-black line as the only contrast: a one-hue palette that still has three readable values.
- **R003** Gold on navy heritage pair: Metallic gold kept to thin lines and lower masses on deep navy reads as premium and traditional.
- **R004** Single warm hue ladder: Every colour is a step on one brown-to-cream ladder, so the design feels unified and vintage.
- **R005** Single accent on warm neutral: One saturated accent on a warm cream ground, used sparingly, reads as vintage and calm.
- **R006** Inverted ghost of the motif: In the break the same motif continues in faded, inverted tones, so the band stays continuous in rhythm while the area goes calm.
- **R007** Single accent on warm neutral: One warm tan on white, with black only as line, keeps a restrained heritage tone.
- **R008** Royal and gold accent pair: Deep blue with a small amount of muted yellow on white reads as classic club colours.
- **R009** Complementary accent on navy: Orange against navy is a complementary pair; a small amount of orange on a large navy and white field reads strongly.
- **R010** Gold line on black and white: A metallic gold kept to thin lines on a black-and-white split looks premium and keeps the strong value contrast intact.
- **R011** Red, white and blue club palette: Navy base, white structure and a little red read as a national or classic club palette; red stays in small thin shapes.
- **R012** Neutral plus one cool accent: A neutral black and white palette lifted by one cool blue-grey mid tone, clean and technical.
- **R013** Black-yellow hazard accent: Black with yellow is the highest-contrast pair; kept to blade edges, it signals energy without flooding a pale design.
- **R014** Neutral plus one cool accent: A neutral black-and-white frame lifted by one soft cool colour kept to a few shapes.
- **R015** Red, black and white racing palette: Black base, red masses and thin white lines: the classic motorsport triad with maximum contrast.
- **R016** Hem-rising gradient fade: An accent fades in from the hem (and here also from the collar), so colour frames the top and bottom and the middle stays quiet.
- **R017** Top-down colour to white fade: The base colour is solid at the top and fades through a neutral grey to white at the hem, so colour sits high and the lower detail reads on a light ground.
- **R018** Banded per-shape fade: Each shape has its own linear fade cut into flat bands, so a stack of one-hue shapes separates by gradient direction rather than by colour.
- **R018** Single-hue value ladder: Every colour is a step of one blue from near white to deep navy, so the design is unified and the motion comes from value alone.
- **R019** Monochrome value-only palette: Black, white and two greys only; contrast and texture do all the work, and the design takes any accent later.
- **R020** Red, white and blue club palette: Deep blue and brick red on white in equal small amounts, a national palette kept light.
- **R021** Single accent on dark base: One mid purple on black with white only as line keeps the dark mood and gives one clear accent.
- **R022** Stealth grey ladder: Five evenly spaced grey levels from black, with the lightest used only in small shapes, give a tone-on-tone stealth look.
- **R023** Earth tone pair: Dark brown with tan on white reads as earthy and natural, an unusual palette for sport that stands out.
- **R024** Stealth grey ladder: Black, four greys and white in even steps build depth by value alone; the lightest values sit at the lower sides.
- **R025** Hem glow up the chest: The accent colour rises as a glow from the hem into the dark chest, repeating the top colour at the bottom and lighting the mark area from below.
- **R027** Banded chrome shading: A metal look built from many flat grey bands that follow the curve of a sweep, lightest on top, so it prints as vector but reads as a smooth gradient.
- **R028** Single-hue value ladder: One blue hue used at five values from pale ice to near-black; contrast comes from value alone and the palette stays unified.
- **R029** Neutral split plus one accent: A three-colour palette of pure black, white and one strong hue gives maximal contrast and a clear hierarchy.
- **R030** Black and yellow hazard pair: Near-black with pure yellow gives the strongest value contrast available with one hue; dark olive tints of the yellow supply the textures.
- **R031** Monochrome value-only palette: White, black and greys only; all hierarchy is value, which suits any team accent added later.
- **R032** Neutral plus one cool accent: Black, greys and white carry most of the panel, and one deep navy takes a single large field.
- **R033** Grey ladder with one hot accent: Four close greys carry the field and one saturated yellow carries every focal shape.
- **R033** Muted accent tint in texture: Rings and dots in a dull olive version of the yellow tie the texture to the accent without competing with it.
- **R034** Mid-tone base with dark and light frame: A mid-value turquoise base lets both a near-black and a white frame colour contrast with it equally.
- **R036** Analogous purple family: Violet, lavender and magenta from one hue family give contrast through value and saturation while staying unified.
- **R036** Hem-rising gradient fade: Accent wedges at the lower sides fade upward to nothing, so colour builds toward the hem corners.
- **R037** Single-hue value ladder: Mid teal, light teal and white: one hue at three values gives a soft, unified look.
- **R038** Two-colour print palette: One dark colour on white, with all tone made by dot and fleck density, like screen printing.
- **R039** Banded plane shading: Flat bands following a colour plane give the fangs and plates a lit, rendered look while staying vector.
- **R039** Hem-darkening base: The ground darkens toward the hem, grounding the design and making the bright horns and fangs float above.
- **R040** Two blues on white: A deep and a light blue on white: the light blue bridges the value jump between the deep blue and the white.
- **R041** Single-hue value ladder: Eight blues from near-white to navy; all hierarchy comes from value.
- **R042** Gold hairline on cool palette: A thin warm gold line on an all-blue palette adds a premium accent with almost no area.
- **R043** Mid-tone base with dark and light frame: A mid grey base with both white and black graphics gives three value levels, each contrasting equally.
- **R044** Analogous yellows with black: Several close yellows give a rich surface, and black alone supplies contrast.
- **R044** Banded plane shading: Side wedges shaded as one colour plane in many flat bands, from deep gold to bright yellow.
- **R045** Edge-fading metallic: Silver brightest at its inner edge and fading into black at the panel edge, so shapes glow from the centre outward.
- **R046** Red, black and white racing palette: Saturated red with black on white: the strongest classic sports triad, each colour holding its own field.
- **R047** Monochrome value-only palette: White, light grey, mid grey and black; hierarchy comes only from value.
- **R048** Grey ladder with one hot accent: Mid grey and black carry the design; red appears only in small, sharp shapes.
- **R049** Single-hue value ladder: Teal, pale teal and white: one hue at three values, with the middle value kept for background motifs.
- **R050** Narrow-value monochrome: Seven greys between #f3f3f3 and #c5c5c5. With no strong contrast anywhere, many busy layers can stack and still read as one calm surface.
- **R051** Hem-falling gradient fade: Bright side blades stay flat high up and darken linearly into the base colour toward the hem, so the shape dissolves rather than ends.
- **R052** Single-hue value ladder: Five steps of one blue from near-white to navy carry the whole design; the darkest step is used sparingly as the focal mass.
- **R053** Corner gradient fade: Orange corners fade into white along straight cut lines, so the accent is strongest at the edges and dissolves inward.
- **R054** Warm accent on neutral dark: One warm, desaturated accent (peach) on black with white as the only other light tone reads premium rather than loud.
- **R055** Neutral split plus one accent: Black and white split the panel, and one saturated pink does all the colour work at the boundaries.
- **R056** Single-colour alpha glow: All blue shapes are one navy at varying opacity over black, so every fade and shape belongs to one light source.
- **R057** Neutral split plus one accent: White and black carry the structure; a single hot pink marks every edge and texture.
- **R058** Near-black value split: Two very close dark values make a split that is clear but quiet, letting white carry all the contrast.
- **R059** Top-lit fade to black: Grey light is strongest at the collar and steps down to black toward the hem, like a lit screen.
- **R060** Sparse accent on light neutral: A single saturated colour under 5 percent of the panel is enough when the rest is white and pale grey.
- **R061** Two-tone metallic accent: A light and a dark gold act as lit and shadow sides of the same shapes, suggesting metal without gradients.
- **R062** High-contrast two-tone: A warm saturated accent on near black gives maximum contrast with only two inks, which also suits low-cost printing.
- **R063** High-contrast two-tone: Yellow on black with only a mid grey texture keeps maximum contrast on the hero shapes.
- **R064** Neutral split plus one accent: Grey and black carry the structure; red does all the colour work in thin lines and one hem mass.
- **R065** High-contrast three-ink: Black, red and white only, each at full saturation and value, for maximum punch.
- **R066** Hem-rising gradient fade: Side bands fade in from nothing at mid height to full colour at the hem, so the kit brightens toward the bottom.
- **R066** Single-colour alpha glow: All graphics are one cyan at linear alphas over navy, so the shapes seem to emerge from the dark.
- **R067** Warm-tinted neutrals: The background lines are warm greys (#a99895, #bfaeab) tinted toward the red, so the neutral field belongs to the accent instead of looking cold beside it.
- **R068** Ghost and solid versions: The same blade language is used in a pale neutral at the top and the saturated accent at the bottom, so one shape family gives two weights.
- **R069** Grey ladder with white peak: Black, dark grey, light grey and a small amount of white form a value ladder; white is kept for the hero only.
- **R070** Red, black and white racing palette: Black, white and a pure red in clear roles: black for structure, red for edges and blades, white for the field.
- **R071** Muted accent tint in texture: An olive green used only in thin lines and outlines ties the dark grunge together; white is kept for the hero wedges.
- **R072** Light centre, dark accent frame: Light greys in the centre and a dark saturated red at the sides give a clear frame and a soft field.
- **R073** Colour-swapped mirror: The right half mirrors the left with black and white exchanged, while the accent keeps its colour on both halves.
- **R074** Two-step tint layering: A lighter tint sits behind and a darker tint on top, which gives depth with only one hue.
- **R075** Accent pair on black: Two saturated accents are kept thin and placed only on black, where their contrast is highest and they read as light lines.
- **R076** Hem-falling gradient fade: The body colour deepens from a bright mid-tone to near-black navy at the hem, weighting the jersey low and calming the bottom edge.
- **R077** Red-white on black triad: Black base, one saturated red and white highlights; red gives the mass, white gives the edges.
- **R078** Tiny complement inside a dark field: A small share of warm orange (under 1 %) inside the cool purple field gives sparks of contrast without changing the scheme.
- **R079** Hem-falling gradient fade: The bright cyan end sits high and the darker purple end at the hem, so the blades dim downward and the brightness leads the eye up.
- **R079** Two-hue gradient blade: Each blade is filled with one linear gradient between two neighbouring hues (cyan to purple), so the accents arrive together as one colour story.
- **R080** Two-step tint layering: A strong pink over a pale tint of the same pink on white keeps one hue but gives a clear foreground and background.
- **R081** Neutral plus one cool accent: White and one saturated cyan share the bright glyphs on a black and grey ground; the accent is never used alone.
- **R082** Neutral plus one cool accent: Black and near-black carry the whole pattern; one muted teal-cyan is used only at the side edges.
- **R083** Red-white on black triad: White ground, black frame and one saturated red; red sits only on the boundary between black and white.
- **R084** Faceted warm tone steps: Light orange, deep orange and rust are used as flat facets on one blade, giving a sculpted, bevelled look without gradients.
- **R085** Single warm hue ladder: Yellow, orange, crack orange and brown step one warm hue from light to dark, with greys for depth.
- **R086** Neutral plus one cool accent: Only navy carries colour; greys and white make up everything else, which keeps the sash dominant.
- **R087** Monochrome value-only palette: Three greys (#2e2e2e, #474747, #636363) step up from black as accents, so the design is fully monochrome but still layered.
- **R088** Neon accent on a deep tint: A bright green is used only as thin lines on a deep teal of a neighbouring hue, so it glows without taking area.
- **R089** Metallic banded gradient: Gold blades shift between a base gold, a cream highlight and a brown shadow along their own axis, which reads as polished metal.
- **R090** Red-white on black triad: Black base, one saturated red field and a white hero; a dark grey slab adds a fourth value step.
- **R092** Single accent on white: One cool, saturated colour on white, with only a pale grey for texture, keeps the design light and fresh.
- **R093** Gold on navy heritage pair: Warm yellow on navy, with light grey and white, gives a classic club palette with strong contrast.
- **R094** Single-hue value ladder: Six flat values of one blue, from navy to pale, are the whole palette; light needles give highlights without white.
- **R095** Two-tone with tinted texture: Teal and white carry the design; the dot textures use a light and a dark tint of teal and a grey, never a new hue.
- **R096** Analogous cool palette with black frame: Navy, teal and cyan sit next to each other on the wheel; black and white give the edges.
- **R097** Hem-falling gradient fade: The side panels darken toward the hem along a slight tilt, grounding the jersey.
- **R098** Single-hue value ladder: One hue in three values (navy fill, mid bars, bright edge) gives depth and hierarchy without a second colour.
- **R099** Flag-colour stripe set: Navy, red and a light blue are grouped only in the stripe set and the rest stays neutral, so the colours read as one signature.
- **R100** Two-tone hue with warm accent: Dark and light green carry the body; a warm yellow is the only contrasting hue and marks the structure.
- **R101** Close-value colour blocking with bright line accent: Two dark colours of similar value form the blocks; one bright colour is used only for thin lines, so the structure reads through the lines.
- **R102** Single-hue value ladder: Royal blue and light blue form one hue family; white is the only extra value and marks the hero.
- **R103** Hem-falling gradient fade: The base shifts from deep to lighter steel down the body, so the top graphic sits on the darkest ground.
- **R104** Radial centre glow: The base lightens in a soft ellipse at the centre, which lifts the chest and makes the dark frames read in front.
- **R105** Hem-rising gradient fade: The accent colour fades in from the base toward the hem, balancing a solid accent at the top.
- **R106** Halftone hem darkening: A dark halftone fades in toward the hem and settles the bottom of a bright field.
- **R107** Bright lead, dark second accent: A bright accent carries the heroes and a darker second accent sits beside it, adding depth without competing.
- **R108** Cross-bar colour fade: The background fades across the bar direction through three colours (red, cyan, navy), so each bar crosses a different colour.
- **R109** Glowing blade gradient: Blades ramp from red to orange along their length and fade to black toward the edge, so they look lit from the centre.
- **R109** Warm-tinted texture lines: The pattern lines take a dark version of the accent hue, so the background belongs to the same family as the blades.
- **R110** Hem-falling gradient fade: The shield darkens to the base colour toward the hem, merging the shape into the frame at the bottom.
- **R111** Crossing fades: Two fades run in opposite directions (wash fading down in one colour, marks growing down in the other), so the panel changes character from top to bottom.
- **R112** Collar-lit interior fade: The interior fades from white at the collar to the base at the waist, so the shape looks lit from above and the top glows.
- **R113** Neutral split plus one accent: Black, grey and white carry most of the panel; one saturated red is kept to the hem corners and thin needles.
- **R114** Offset shadow layer: A lighter tint of the main colour sits under it, shifted slightly, so each ribbon has a soft shadow and the layer can spread on its own.
- **R115** Hem-rising gradient fade: The body turns from white at the top to teal at the hem, giving weight to the bottom.
- **R116** Strict two-colour palette: Only red and black are used, with the grunge drawn in a darker tone of each; the design gets all its range from shape and line weight.
- **R117** Neutral body with one hot accent: Black and dark grey carry the body; one saturated red takes the frame and claws.
- **R118** Banded fire gradient: Flames are filled with a stepped ramp from red at the base to amber at the tips, drawn as flat bands across each flame's own direction.
- **R119** Grey ladder with one hot accent: Five greys within 25% lightness build all the structure; one lemon yellow at about 4% of the panel is the only colour, so it reads instantly.
- **R120** Monochrome value-only palette: Four greys from 3% to 73% lightness; the light end is kept for lines, flecks and marks only.
- **R121** Two warm-cool accents on black: Gold for the ornament and a darker blue for its structure: complementary hues kept apart by black keylines so neither muddies the other.
- **R122** Split depth with one dark tint: A dark red #9a0000 blade beside the pure red adds depth in two flat steps instead of a gradient.
- **R123** Warm analogous pair on a mid-tone base: Gold on maroon is a warm pair; black carries the structure so gold can stay thin and bright.
- **R124** Grey ladder with a white peak: Black, charcoal, silver and a touch of white; white is kept for the hero only.
- **R125** Mid-tone base with dark and light graphics: A silver base gives black and white strokes equal contrast and equal weight.
- **R126** Red, black and white racing triad with silver: Black for structure, red for the loud hem mass, white for sharp claws, silver as a quiet light field.
- **R127** Neutral structure plus one saturated accent: Black and charcoal carry the layout and orange does all the colour work, with white only at the collar and one hem line.
- **R128** Two inks on a mid-tone base: Royal blue and white only (black just for the plate); tone variation comes from stripe density rather than new colours.
- **R129** High-contrast two-ink palette: Navy and white only, plus a near-white grey for texture; all detail comes from shape.
- **R130** Analogous hue family: Orange and gold on black: two neighbouring warm hues give an inner-glow step without a gradient.
- **R131** Close-value two-tone: Maroon on black at low contrast gives a dark, premium look; the design is read up close rather than from afar.
- **R132** High-contrast two-ink palette: Lemon yellow on a near-black green, with a second green only for texture.
- **R133** Monochrome value-only palette: White, two greys and black only; all hierarchy comes from value, so the black dragon leads and the pale ornament recedes.
- **R134** Analogous hue family: Orange, red-orange, red and maroon only (plus grey and white), so the whole panel reads as one hot field with value doing the hierarchy.
- **R135** Low-contrast cool second colour: Navy on black is kept dark so it works as a cool shadow colour that supports the crimson without competing.
- **R136** Metallic hairline on a dark palette: Gold at about 3% of the panel, in lines and dots only, gives the accent without heaviness.
- **R137** Red, black and white racing triad: Black for structure, pure red for the mass and white only as one pinline give the motorsport punch.
- **R138** Two blacks plus one red: Black and charcoal carry the whole field; a single pure red does all the work of emphasis.
