# 7. Unique techniques (generated)

Distinctive design approaches worth reusing.

Generated from `techniques/unique.jsonl` and the reference records; edit those, not this file.

20 techniques; 42 observations from references.

## UNQ-001 · Opacity-step fade

**Principle.** A soft fade, glow or metal shading can be built from nested flat copies of one shape at computed opacities, so a vector print file holds a smooth tone change with crisp edges.

**How, with our assets.** Take one clean shape and cut it into N bands along the fade direction with straight lines (or nested offsets for a glow). Stack the bands in one colour with opacity 1/(N+1-i) for band i, so the overlaps compound to an even ramp; 12-32 steps hide the banding (R053 uses 12, R076 20 at 0.05 steps, R079 and R097 32). Examples in the library: es-ref-076n01 to es-ref-076n20 (navy fade), es-ref-079p01 to es-ref-079p32 (purple blade fade), es-ref-097g00 to es-ref-097g31 (honeycomb panel fade), es-ref-035b01 to es-ref-035b17 (grey band fade), es-ref-053o00 to es-ref-053o15 (orange fade), es-ref-089a00 to es-ref-089a15 (gold metal light). Use one step set for every fade in a design (R053).

**When.** Glows behind texture, metallic blades, colour fades between fields, panels that dissolve toward the lettering.

**Avoid.** Fewer than about 12 steps shows bands at close range (R074-R097 notes). Fades on a texture already fading double the effect. Every fade needs a direction that serves the composition, not decoration.

**Seen in.** R009, R015, R017, R035, R051, R053, R056, R059, R066, R076, R079, R089, R097, R110, R112

**Assets.** `es-ref-076n01`, `es-ref-079p01`, `es-ref-097g00`, `es-ref-035b01`, `es-ref-053o00`, `es-ref-089a00`, `es-ref-110g01`

## UNQ-002 · One lattice, two visibilities

**Principle.** The same texture drawn near-invisible on the ground and lit inside one shape makes that shape glow as if lit from behind, and ties the hero to the field because both carry the same mesh.

**How, with our assets.** Lay one lattice twice: across the panel at one value step off the base (es-ref-019w00 fine grey hex lines on the white), and clipped to the hero shape at higher contrast, brightest at its centre (es-ref-019p01 to es-ref-019p11 glowing hex lines on the panel). Build the brightness with opacity steps (UNQ-001). Variants: a glow rising from the hem through the mesh (es-ref-025j, es-ref-025k), a mesh lit behind a V tip (es-ref-084h0 to es-ref-084h7), one honeycomb per colour field (R046), a vignette making the centre the brightest part (es-ref-109v01).

**When.** Shields, yokes and chest panels on dark bases; tech-hud and aggressive-blade designs.

**Avoid.** A glow peaking at the number height competes with the digits; peak it below y 0.53 or above the name. Two different lattices instead of one break the link.

**Seen in.** R015, R019, R024, R025, R046, R084, R087, R089, R109

**Assets.** `es-ref-019p01`, `es-ref-019w00`, `es-ref-025j`, `es-ref-084h0`, `es-ref-109v01`, `es-tx-d019-hex`, `es-tx-d084-hex`

## UNQ-003 · Ghost echo of the motif

**Principle.** A faded or inverted copy of the main motif placed in a calm area keeps the rhythm going where the motif must stop, and rewards a close look without disturbing the lettering.

**How, with our assets.** Repeat the hero motif at one value step from the ground, or opacity about 0.1: the fair-isle band continues behind the sponsor as faded stitches (es-ref-006g), grey copies of the chevron band frame the sides (es-ref-008g), the batik motif returns as a near-invisible floral stripe in the body (es-ref-096s), pinstripes stop inside swirl shapes so the swirls appear in the texture (R004).

**When.** Heritage, ornamental and textile designs; any design with a break for lettering (COMP-011).

**Avoid.** A ghost that is two or more value steps from the ground reads as a second motif and crowds the lettering.

**Seen in.** R004, R006, R008, R096

**Assets.** `es-ref-006g`, `es-ref-008g`, `es-ref-096s`, `es-ref-004b`

- 2026-12-15: O025: O025: three small copies of the collar V stacked at the hem centre (y 0.72-0.88), alternating red and navy, echo the yoke and fill the lower body below the back number.
- 2026-12-15: O029: O029: two zigzag echoes of the tooth border at 0.024 and 0.048 above it, alternating saffron and terracotta, act as the transition and as end points for the chest frame.
- 2026-12-15: O032: O032: three chevron echoes of the hem V in solid steps from steel to near-base fill the centre lane below the back number without competing with it.

## UNQ-004 · Dissolving stripe ends

**Principle.** A stripe that dissolves instead of ending with a straight cut reads as motion, glitch or spray, and lets a hard band fade into a calm area.

**How, with our assets.** Choose one ending per design: split each band into four needles tapering to points (es-ref-086 combed stripes); dissolve bar ends into hatch lines at 135 deg whose cover falls from about 0.93 to 0.15 (R108, es-ref-108lr bar set); run bright glyphs a few units past the band end (es-ref-081w); end the stripe in dry-brush grunge (es-ref-021g, es-ref-021j). Interleave two stripe sets shifted half a pitch so one set starts where the other dissolves (R086).

**When.** Stripe-classic, tech-hud and grunge designs; stripes that must stop before the lettering box.

**Avoid.** Mixing two ending types on one design. Needles that end inside the number area add noise behind the digits.

**Seen in.** R021, R081, R086, R108, R125

**Assets.** `es-ref-086`, `es-ref-108lr`, `es-ref-081w`, `es-ref-021g`, `es-ref-021j`

- 2026-12-15: R125 (upload): the zigzag stroke field dissolves upward through about two dozen thinning base-colour scan-line bands instead of ending at a cut.

## UNQ-005 · One sharp jog in a smooth line

**Principle.** A single sharp break in an otherwise straight or smooth line gives a calm design one point of energy and a natural focal point.

**How, with our assets.** Put one zigzag notch or stepped jog per line, mirrored on both sides: the lightning jog in a straight frame stripe (es-ref-072s, at about y 0.61), the notch in a large sweep's edge (es-ref-035), the stepped jog lines (es-ref-026g), the lightning notch in a contour line (es-ref-032n). Place the jog outside the lettering box, at the sides or the hem.

**When.** Sweep-flow, stripe and line designs that need one accent.

**Avoid.** Several jogs per line turn it into a zigzag and lose the surprise.

**Seen in.** R026, R032, R035, R072

**Assets.** `es-ref-072s`, `es-ref-035`, `es-ref-026g`, `es-ref-032n`

- 2026-12-15: O011: O011: a frame line with one sharp 45-degree jog under the name reads as lightning without drawing a bolt.

## UNQ-006 · Offset shadow copy

**Principle.** A lighter or darker copy of a shape shifted a small distance under it makes flat vector shapes look layered, like stickers on the surface, without any gradient.

**How, with our assets.** Duplicate the shape, recolour it one or two value steps from the ground, offset it about 0.5-1 % of the width down and to one side (R114 shifts 0.8 units down-left), and put it under the original. Library pieces: es-ref-114b (lavender layer under the purple pour), es-ref-083f and es-ref-070g (grey shadow bars and frames), es-ref-095g (grey offset outlines), es-ref-010s (stripe shadows). Use one offset direction for the whole design.

**When.** Motorsport and tech-hud liveries, stencil bars, marble and liquid pours.

**Avoid.** Shadows in different directions. Shadows darker than the shapes read as a second colour.

**Seen in.** R010, R070, R083, R095, R114

**Assets.** `es-ref-114b`, `es-ref-083f`, `es-ref-070g`, `es-ref-095g`, `es-ref-010s`

- 2026-12-15: O008: O008: a crimson copy of each plate shifted 0.025 outward reads as an armour rim, not a shadow.
- 2026-12-15: O012: O012: one dark offset copy (+0.018, +0.014) under a mid-grey bolt with a 0.006 light stroke is crisp; three or more copies smear.
- 2026-12-15: O020: O020: the shadow copy of R061's lightning is offset by 0.005 to the lower right of the lit copy, enough to show an edge at jersey scale.
- 2026-12-15: O024: O024: a copy shifted 0.03 down and inward in a deep tone of the accent gives needle-thin claws a visible rim on a near-black base.
- 2026-12-15: O027: O027: a darker copy of a flat drip shifted 0.015 down reads as a cartoon shadow; it shows only at drip ends and drops.
- 2026-12-15: O028: O028: a silver offset fill copy 0.007 above a stepped silhouette gives a crisp rim on every terrace; echo strokes at -0.04 (0.45) and -0.075 (0.2) under it add the fade upward.
- 2026-12-15: O031: O031: on a brush hero the accent copy shifted 0.012 x / 0.02 y reads as a spray edge on every slash; draw it under the black.
- 2026-12-15: O033: O033: the offset copy in the accent colour (not a darker shade) under a black shape reads as a misregistered print plate rather than a shadow.
- 2026-12-16: O048: O048: a steel copy of the plate offset 0.014 down and 0.005 out gives a machined edge; a larger offset reads as a separate stripe.
- 2026-12-16: O050: O050: a coral copy of each wave offset slightly up gives the rim.

## UNQ-007 · Clean margin round lines

**Principle.** Keeping the texture off a narrow strip beside each accent line or bar keeps the line crisp and makes it read as laid on top rather than mixed into the surface.

**How, with our assets.** Draw a plain base-colour strip 1-3 % of the width either side of the line, or clip the texture to a mask that stops short of the line: es-ref-010m (plain black beside the gold lines), es-ref-012w (plain white margins beside the honeycomb), es-ref-042g (clear margin around the HUD bars), es-ref-075h (white margins round the side stripes).

**When.** Thin accent lines or HUD bars over any texture.

**Avoid.** Margins wider than the line itself read as a second stripe.

**Seen in.** R010, R012, R042, R075

**Assets.** `es-ref-010m`, `es-ref-012w`, `es-ref-042g`, `es-ref-075h`

## UNQ-008 · Motion-smear staircase

**Principle.** A hard stepped shape swept sideways in fading copies reads as motion blur, which signals speed without adding a new shape.

**How, with our assets.** Sweep the shape outline along one direction in about 12 copies, each swept a shorter distance (a Minkowski sum with a segment), with opacity 1/(13-k) for copy k: es-ref-099n00 to es-ref-099n11. Keep the sharp original on top.

**When.** Motorsport and speed themes; one hero shape on a light base.

**Avoid.** Smearing several shapes in different directions. A smear across the lettering box blurs the number area.

**Seen in.** R099

**Assets.** `es-ref-099n00`, `es-ref-099n11`, `es-ref-099`

## UNQ-009 · Hairline-to-chevron step

**Principle.** Thin lines that widen across the panel and step into solid chevrons on the axis turn a fine line field into a bold arrow, linking detail and mass in one gesture.

**How, with our assets.** Run hairlines from both sides that thicken toward the centre and step into a stack of solid chevrons on the axis (es-ref-065d); where they cross a colour band, cut gaps in the band (es-ref-065b red V). Place the chevron stack below the number (R065 runs y 0.56-1).

**When.** Aggressive-blade and tech designs on dark bases.

**Avoid.** Hairlines too faint to read at a distance; the step must be obvious.

**Seen in.** R065

**Assets.** `es-ref-065d`, `es-ref-065b`, `es-ref-065`

- 2026-12-15: O024: O024: es-ref-065d in the accent at y 0.64-0.96 between side claws, with a darker copy 0.02 lower, turns the empty lower centre into a focal arrow.
- 2026-12-16: O049: O049: es-ref-065d's hairlines stepping into solid chevrons at the centre, enlarged to 1.04 x 0.55, are a full hero on their own.

## UNQ-010 · Phase-shifted repeat

**Principle.** Shifting each column of a repeat by a fixed step turns a static vertical pattern into diagonal waves or zigzag rows, adding motion without new shapes.

**How, with our assets.** Step each column by about one unit (1 % of the width) relative to its neighbour: es-ref-011p (stepped spindle bar columns forming zigzag rows), es-ref-106 (spike-comb chevrons in staggered columns giving a diagonal rhythm).

**When.** Pattern-allover and tech textures where the field must move.

**Avoid.** Steps so large that the waves read as a separate graphic behind the lettering.

**Seen in.** R011, R106

**Assets.** `es-ref-011p`, `es-ref-106`

- 2026-12-16: O051: O051: chevron ladders on the side pillars with bars thinning upward, a hard-edged fade with no gradient.

## UNQ-011 · Shapes built from one mark type

**Principle.** Drawing a shape only with a repeated mark (bars, dots, stripe direction) adds colour and form with very little weight, and makes the shape and the texture the same thing.

**How, with our assets.** Build triangles from parallel vertical bars about 0.4 % of the width with stepped ends (es-ref-115b); build streaks only from halftone dots (es-ref-020, es-ref-020b over es-ref-020g); build isometric cubes only from stripe direction (es-ref-044p0).

**When.** Halftone-pop, geometric and light designs where solid shapes would be too heavy.

**Avoid.** Marks too fine to print; a shape that also has a solid fill loses the idea.

**Seen in.** R020, R044, R115

**Assets.** `es-ref-115b`, `es-ref-020`, `es-ref-020b`, `es-ref-044p0`

## UNQ-012 · Width-modulated stripes

**Principle.** Stripes at a fixed pitch whose widths change give a gradient or a woven shimmer made from width alone, in one flat colour.

**How, with our assets.** Keep the pitch fixed and vary the stripe width: widening toward the hem as a quiet gradient (es-ref-028t), or swelling and shrinking in a 10-line cycle for a woven grain (es-tx-d084-screen). Related library textures: es-tx-swell-bands, es-tx-d118-swell-stripes, es-tx-d024-stripes.

**When.** Premium, heritage and carbon looks; a texture that needs to be quiet but not flat.

**Avoid.** Width cycles shorter than about five lines look like noise.

**Seen in.** R016, R028, R084

**Assets.** `es-ref-028t`, `es-tx-d084-screen`, `es-tx-swell-bands`, `es-tx-d118-swell-stripes`, `es-tx-d024-stripes`

## UNQ-013 · Mechanical detail rows

**Principle.** A small row of evenly spaced ticks, rungs, dots or bars reads as a seam, vent or rivet line, adding a precise, made-by-hand detail at very low visual cost.

**How, with our assets.** Place one row per design, aligned to an existing pitch or edge: ticks under the collar aligned with the chest stripe pitch (es-ref-075k), white rungs on a dark strip (es-ref-052r), white dot rows inside rails (es-ref-070d, es-ref-083c), black rungs across a red ladder (es-ref-015g), stepped repeat bars on the side (R029).

**When.** Motorsport, tech-hud and tailored heritage designs; also as a precise detail inside a raw grunge design (R052).

**Avoid.** More than one or two rows, which turns detail into texture. Rows that do not align to anything.

**Seen in.** R015, R029, R052, R070, R075, R083

**Assets.** `es-ref-075k`, `es-ref-052r`, `es-ref-070d`, `es-ref-083c`, `es-ref-015g`

- 2026-12-15: O012: O012: four short rungs on each frame rail beside the name turn plain rails into a ladder and give the stealth kit a precise detail.

## UNQ-014 · Implied creature face

**Principle.** Placing fangs, a grin and eye-like loops in face positions makes the jersey read as a mask without drawing a face, which gives a mascot feel using only abstract shapes.

**How, with our assets.** Fangs along the yoke (es-ref-105), a zigzag across the chest as a grin (es-ref-105z), loops on the sides as eyes (es-ref-105l). Horns from above and fangs from below give a jaw (R039: es-ref-039 horns, es-ref-039y fangs); horns and fangs round a silhouette give a creature crown (R027). For our lettering move the grin below the number or keep it at one value step from the base.

**When.** Aggressive and playful mascot looks.

**Avoid.** The grin in R105 sits at y 0.45-0.55, on the number. Too literal a face reads as a character illustration, which our library does not support well (R030, R049 weak).

**Seen in.** R027, R039, R105, R131

**Assets.** `es-ref-105`, `es-ref-105z`, `es-ref-105l`, `es-ref-039`, `es-ref-039y`

- 2026-12-15: R131 (upload): a counter-case where the creature face is drawn literally (eyes at x 0.33/0.67, y 0.13, beak on the axis); the mask effect is the same but stronger, and the face sits high enough to leave the chest centre readable only as feathers.

## UNQ-015 · Line-only design

**Principle.** A design built only from thin straight lines, with no fills or texture, reads light and fast on a dark base, and is distinctive among filled-panel designs.

**How, with our assets.** Use straight needles in one bright colour over a darker echo of the same lines (es-ref-107 gold frame, es-ref-107b chevron stack, es-ref-107c red needles); or grey light and white hairlines on black ordered by one angle (es-ref-059u, es-ref-059v). Keep stroke widths in two sizes at most.

**When.** Premium dark designs; minimal tech.

**Avoid.** Hairlines below about 0.5 % of the width disappear in print. Lines crossing the number area.

**Seen in.** R059, R062, R107

**Assets.** `es-ref-107`, `es-ref-107b`, `es-ref-107c`, `es-ref-059u`, `es-ref-059v`

- 2026-12-15: O022: O022: line-only on ivory works with two line families only: straight pillars and one hatch; a third family made it busy.
- 2026-12-15: O022: O022 style pass: line-only can still be rich. Pillars, steps, diamond finials and hatch blocks in two colours (emerald and brass) add structure without any fills.
- 2026-12-15: O030: O030: line-only can carry a bold hero on a dark base if lines are dense: fluted towers of 0.0045 lines every ~0.013 read as solid masses from afar.
- 2026-12-15: O030: O030: a stepped setback skyline built only from horizontal and vertical rect lines (platinum outline plus an amethyst inner line 0.018 inside) is a deco hero that frames the number from below and the sides.

## UNQ-016 · Halftone inside the accent

**Principle.** Putting halftone dots inside the accent or hero shape makes the shape itself fade or turn, so a flat bright shape gains depth and direction.

**How, with our assets.** Overlay dark dots on the accent so it fades toward its tip (es-ref-033k in the yellow hook). For a three-value ramp put grey dots and then black dots on the same sites (es-ref-090g under es-ref-090b in the claw); streak the dots along the slash direction for motion (es-ref-090d).

**When.** Halftone-pop and shard designs; accents that need depth without gradients.

**Avoid.** Dots in the lettering colour inside the lettering box.

**Seen in.** R033, R090, R119, R137

**Assets.** `es-ref-033k`, `es-ref-090g`, `es-ref-090b`, `es-ref-090d`

- 2026-12-14: R119 (upload): the halftone grid behind a claw is punched out of the claw itself, so the brightest shape carries the texture.
- 2026-12-15: O014: O014: es-ref-104d1 dot dashes in the base navy over the cyan hood shoulders read as halftone cut into the accent.
- 2026-12-15: R137 (upload): a dark red #ba0000 dot screen inside the pure red arch, densest at the axis, gives tone-on-tone depth with no new colour.

## UNQ-017 · Needle-density fade

**Principle.** A shattering fade can be drawn by changing the density of tiny triangles along a curve rather than their opacity, so the edge breaks into sharp needles instead of softening.

**How, with our assets.** Scatter small needle triangles along a falloff curve, dense at the solid edge and sparse away from it (es-ref-013u shattered yoke with es-ref-013v white shards).

**When.** Shard-burst and fire-energy designs; the lower edge of a yoke.

**Avoid.** Needles too fine to print; random scatter without a curve reads as dirt.

**Seen in.** R013

**Assets.** `es-ref-013u`, `es-ref-013v`

## UNQ-018 · Beam streaks through the mesh

**Principle.** Cutting plain, texture-free streaks through a textured field reads as beams of light running with the main motion, using subtraction instead of new shapes.

**How, with our assets.** Mask the honeycomb out in streak shapes that follow the angle of the hero streaks (es-ref-018w hard streak, es-ref-018v soft edge).

**When.** Sweep-flow and tech designs on textured light bases.

**Avoid.** Streaks at a different angle from the hero break the direction.

**Seen in.** R018

**Assets.** `es-ref-018w`, `es-ref-018v`

## UNQ-019 · Light change at an edge

**Principle.** Placing the lightest value exactly against the darkest edge, or lifting one zone a little above another, makes an edge read as a change of light rather than a line.

**How, with our assets.** Lift everything above a yoke edge with white at about 0.07 opacity (es-ref-024z) so the edge becomes a light step. Hug a dark corner's edge with the lightest band (es-ref-094c cyan sweep against the navy es-ref-094b).

**When.** Monochrome and stealth designs; sweeps round a dark corner (COMP-009).

**Avoid.** Lifts above about 0.1 opacity read as a grey wash.

**Seen in.** R024, R094

**Assets.** `es-ref-024z`, `es-ref-094c`, `es-ref-094b`

## UNQ-020 · Hard edge on a soft field

**Principle.** Closing a soft texture or cloud with one hard zigzag or notched edge gives a gentle surface an aggressive, defined outline.

**How, with our assets.** Close the bottom of a halftone cloud with a white sawtooth line (es-ref-077w under es-ref-077h0); cut claw notches into a panel edge instead of adding claw shapes (es-ref-098b); fold one dash hatch into faces meeting at a vertex so a flat field gets sharp facets (es-ref-051h with es-ref-051d).

**When.** Halftone, hatch and cloud textures used as heroes.

**Avoid.** Hard edges on every soft element; one is the accent.

**Seen in.** R051, R077, R098

**Assets.** `es-ref-077w`, `es-ref-077h0`, `es-ref-098b`, `es-ref-051h`, `es-ref-051d`

- 2026-12-15: O016: A double rule (0.006 + 0.0025 thick, 0.016 apart) gives the cut edge a finished, tailored look.

## Observations from references

Every technique an analyst recorded for this category, by reference.

- **R005** Stepped break shoulder bars: Parallel shoulder strips with a stepped Z cut add a small mechanical detail to an otherwise soft design.
- **R009** Opacity-step fade: Soft fades are built as nested copies at low opacity, so the shading prints as flat steps but reads as a gradient.
- **R010** Clean margin beside accent lines: The texture is kept off a narrow strip next to each gold line, so the line never touches busy texture and stays crisp.
- **R012** Texture clipped to the body: The honeycomb is masked to a clip that follows the side panels, so there is a clean white margin between pattern and panel.
- **R013** Needle-density fade: Fade drawn by tuning the density of tiny triangles to a measured falloff curve rather than by opacity.
- **R015** Opacity-step fade: Glows built from nested copies at stepped opacity, printing flat but reading as soft light.
- **R017** Grunge on the faded hem: A grey splinter texture is added only where the colour has faded to white, so the light area stays alive.
- **R018** Beam streaks through the mesh: Plain white streaks without honeycomb cross the textured white, reading as light beams in line with the blue streaks.
- **R024** Lifted top zone: Everything above the collar chevron is lightened slightly, so the chevron edge reads as a change of light, not just a shape.
- **R026** Stepped jog lines: Each slash line runs straight, jogs inward at a sharp corner and runs straight again, giving a stepped, electric path instead of a smooth curve.
- **R028** Widening stripe progression: Side stripes keep a fixed pitch but grow wider toward the hem, a quiet gradient made from width.
- **R029** Stepped repeat bars: Short bars repeated with an even offset step act like a gauge or vent on the side.
- **R033** Halftone inside the accent shape: Dark dots inside one yellow hook make the accent itself fade toward its tip.
- **R035** Notched sweep edge: A sharp zigzag notch interrupts the big sweep's smooth edge, giving one hard accent in a soft composition.
- **R035** Opacity-step fade: A shape fades to nothing along a straight direction, built from nested copies cut by straight lines, giving a smooth vector gradient.
- **R051** Opacity-step fade: Fades are built from stacked copies of a shape at chosen opacities so each band hits its target value; works in flat vector print files.
- **R052** Ladder rung strip: A row of short, evenly spaced white rungs on a dark strip adds a small mechanical detail inside a hand-torn collage.
- **R053** Opacity-step fade: All orange fades share one set of 12 opacity steps, each a region cut by a straight line.
- **R056** Opacity-step fade: Each alpha field is cut into 20 even levels stacked with opacity 1/(21 - i), so the fade is exact in flat vector.
- **R059** Opacity-step fade: The grey ground is built from 14 nested layers of one grey, each at a computed opacity, to approximate a smooth light.
- **R060** Cut-out tech marks in organic blades: Small white bars and chevrons cut into soft feather blades mix a tech detail into an organic flow.
- **R066** Opacity-step fade: Fades are nested opacity steps of the clean fitted shapes, so edges stay exact while the value changes.
- **R070** Motorsport rivet rails: Thin black side rails stepped at angles, carrying a column of small white dots and a red rail beside them, borrow the look of a race-car livery trim.
- **R075** Ticked collar line: A row of short ticks under the collar edge, aligned with the chest stripe pitch, works like a stitched seam and links the collar to the stripes.
- **R076** Opacity-step fade: A smooth fade is built from 20 copies of the shape at opacity steps of 0.05, each clipped to its band of heights, which prints as a gradient with crisp vector edges.
- **R077** Zigzag cut line under a texture: A white sawtooth line closes the bottom of the halftone cloud, giving a soft texture a hard, aggressive edge.
- **R079** Opacity-step fade: The gradient is built from 32 stacked purple layers whose opacities compound to an even fade, so a vector print file holds a smooth colour change.
- **R081** Ragged glyph band ends: Bright glyphs run past the band's end by a few units, so each band ends in a broken, sprayed edge instead of a straight cut.
- **R083** Snapped angle set: Every edge uses one of seven angles, so all shapes share slopes and the design reads as engineered.
- **R084** Cycled-width stripe screen: Stripe widths swell and shrink in a 10-line cycle at a fixed pitch, giving a woven, shimmering grain rather than flat pinstripes.
- **R085** Texture running across shape borders: The cracks run straight over both the ground and the blades, tying the layers together as one surface.
- **R086** Combed needle stripe ends: Each band splits into four needles that taper to points, so the stripes dissolve rather than end, which reads as a glitch or motion blur.
- **R089** Opacity-step fade: The metal shading and the glow are both built from stacked flat bands at fixed opacity steps, holding smooth tone changes in a vector file.
- **R090** Two-tone halftone step: The claw fades through grey dots topped by black dots on the same sites, giving a three-value halftone ramp from white to black.
- **R094** Lightest value on the darkest edge: The cyan band hugs the navy corner's edge, putting the highest contrast exactly where the curve turns.
- **R095** Snapped angle set: The top bars use only five edge angles, so the maze of bars reads as one deliberate system.
- **R097** Opacity-step fade: The panel fade is 32 stacked layers of the dark colour, with opacities chosen so the stack follows the measured lightness curve.
- **R099** Motion-smear staircase: A hard stepped shape is swept sideways with stacked opacity steps, so it reads as motion blur and implies speed.
- **R105** Implied creature face: Fangs at the top, a zigzag grin and eye-like loops are arranged so the front reads as a mask without drawing a face.
- **R107** Line-only design: The whole design is built from thin straight needles with no filled panels or texture, so it reads light and fast on a dark base.
- **R119** Halftone inside the accent: The halftone grid behind the lower claw is cut out of the claw itself, so the brightest shape carries the texture and sits in the surface instead of on it.
- **R131** Implied creature face: Eyes and a beak on the axis with spread feathers make the whole upper body a creature mask.
