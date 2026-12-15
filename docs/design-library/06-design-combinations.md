# 6. Design combinations (generated)

Effective combinations of existing elements and patterns.

Generated from `techniques/combinations.jsonl` and the reference records; edit those, not this file.

21 techniques; 34 observations from references.

## COMBO-001 · Side blades + chest-lit tone-on-tone hex + one hot accent on dark

**Principle.** Mirrored blades in one hot accent over a near-black hex mesh that is brightened behind the chest and darkened at the edges. The glow puts the light where the number goes, the blades frame it, and the single accent keeps the palette disciplined: our most reliable esports combination.

**How, with our assets.** Layers bottom to top: base #000000-#2a3034; hex mesh 10-20 levels lighter (es-tx-d109-hex, es-tx-d084-hex, es-tx-d009-hex) at z1; radial glow as 8-14 nested opacity steps centred at about (0.5, 0.35) (es-ref-109v01.., es-ref-084h0..h7, es-ref-009h0..h7); optional grey yoke with a downward point at (0.5, 0.44) (es-ref-109y); mirrored accent blades x 0-0.5 (es-ref-109, es-ref-084, es-ref-009); small white claws or edge lines last. Accent: orange, red, green or gold; supports in a darker tone of it.

**When.** Any aggressive or tech brief on a dark kit; swap the accent per team.

**Avoid.** Glow brighter than the blades; two accents of equal weight; glow centred below y 0.52 (it lights the hem instead of the chest).

**Seen in.** R009, R084, R089, R109, R113, R024, R025, R039, R015, R077

**Assets.** `es-ref-109`, `es-ref-109y`, `es-tx-d109-hex`, `es-ref-084`, `es-ref-084h0`, `es-tx-d084-hex`, `es-ref-009`, `es-ref-009h0`, `es-tx-d009-hex`, `es-ref-089`

## COMBO-002 · Dark yoke + thin bright edge accent + plain light chest

**Principle.** A dark yoke and side bands on a white or light body, with a thin saturated accent running exactly along the dark/light boundary. The accent reads against both fields, so it defines the shape with very little colour, and the light chest stays clean for dark lettering.

**How, with our assets.** White base with a faint tone-on-tone texture (es-ref-075t #e5e5e5, es-tx-d012-hex). Dark yoke and side frame piece, mirrored, x 0-0.5 (es-ref-075, es-ref-064, es-ref-070), inner edge outside x 0.2-0.8 below y 0.23. Accent strip or blade on the boundary at a higher z (es-ref-083d red blade, es-ref-064b red lines, es-ref-075g / es-ref-075o zigzag bands). Optional flat grey offset shadow under the dark frame (es-ref-083f, es-ref-070g, about 0.06 of the panel down).

**When.** Clean, technical and racing kits; neutral team colours plus one accent.

**Avoid.** Accent wider than the dark band it rides on. An accent placed inside the light field away from the boundary loses its job.

**Seen in.** R075, R083, R084, R064, R070, R012, R053, R087

**Assets.** `es-ref-075`, `es-ref-075g`, `es-ref-083d`, `es-ref-083b`, `es-ref-083f`, `es-ref-064`, `es-ref-064b`, `es-ref-070`, `es-ref-070g`

## COMBO-003 · Hard geometry against organic texture

**Principle.** Crisp straight-edged shapes set beside or over a soft irregular texture (marble, topo, grunge, swirl) in the same colour family. Each makes the other read more clearly by contrast of form, so the design gets tension without a second hue.

**How, with our assets.** Keep the two in separate zones or separate layers: rigid bar field in the body + topo only in the side panels (es-ref-115b + es-ref-115t0 at 0.12); hard white blades over a liquid marble field (es-ref-102 over es-ref-102c); clean black frame over a maze or grunge lower body (es-ref-053 over es-tx-d053-maze); clean star outlines over spray grunge (es-ref-038 over es-ref-038b); stepped panels over a star lattice (es-ref-014). Organic layer lower in contrast than the hard layer; hard layer drawn last.

**When.** Any style that risks looking either sterile (geometric) or messy (organic).

**Avoid.** Organic texture at the same contrast as the hard shapes (they merge). Our organic textures are chunkier than the references, so keep them faint.

**Seen in.** R014, R034, R038, R050, R053, R078, R085, R095, R102, R115, R116

**Assets.** `es-ref-115b`, `es-ref-115t0`, `es-ref-102`, `es-ref-102c`, `es-ref-053`, `es-tx-d053-maze`, `es-ref-038`, `es-ref-038b`, `es-ref-014`, `es-tx-d014-star-lattice`

## COMBO-004 · Three textures by zone

**Principle.** A different faint texture in each zone (yoke, chest, hem, or each colour field), all at low strength, makes large areas feel finished and tells zones apart as different materials without adding colour.

**How, with our assets.** Pick three textures from different families and give each one zone: maze at the yoke, hatch at the chest, swirl at the hem (es-tx-d034-maze, es-tx-d034-hatch, es-tx-d034-swirl); honeycomb top, arrow streams middle, pinstripes everywhere (es-tx-d118-hex, es-tx-d118-swell-stripes); ornament top, brush middle, halftone bottom (es-ref-103 family). Strength 2-14 % on light bases, 10-20 levels off the base on dark. Zone borders follow existing frame edges.

**When.** Monochrome or two-colour kits that need richness; frames with large empty fields.

**Avoid.** Any texture above about 15 % in the number box. Three textures of the same family (three meshes) read as one muddle.

**Seen in.** R027, R034, R091, R097, R103, R118, R071

**Assets.** `es-tx-d034-maze`, `es-tx-d034-hatch`, `es-tx-d034-swirl`, `es-tx-d118-hex`, `es-tx-d118-swell-stripes`, `es-ref-097x`, `es-ref-097n`

## COMBO-005 · Crisp hairlines over soft single-hue fades

**Principle.** Soft alpha fades of one accent on a dark base (the blurred layer) under crisp white or bright hairlines (the sharp layer). Two depth planes with one hue give a deep, technical look with almost no ink.

**How, with our assets.** Base navy or black; accent shapes built as nested opacity steps (es-ref-056 levels, es-ref-066 alpha arcs, es-ref-110g01..g20, es-ref-101e00..e12); hairlines on top at full value (es-ref-056w X lines, es-ref-065d hairlines that swell into chevrons, es-ref-110l0 lattice). Fades vanish before x 0.2-0.8, y 0.30-0.52, or stay below 0.1 opacity there.

**When.** Dark, technical, premium kits; single-colour teams.

**Avoid.** Fades with fewer than about 8 steps (banding). Hairlines thinner than about 0.8 % of the panel width.

**Seen in.** R056, R066, R101, R110, R059, R065

**Assets.** `es-ref-056`, `es-ref-056w`, `es-ref-066`, `es-ref-110`, `es-ref-110l0`, `es-ref-110g01`, `es-ref-101e12`, `es-ref-065d`

## COMBO-006 · Close-value block + bright line colour

**Principle.** Large blocks only slightly lighter or darker than the base (purple on navy, navy on black), with a bright contrasting colour used only in thin lines. The blocks give structure quietly; the line colour does all the drawing.

**How, with our assets.** Base #012754 or #000000; block piece 10-30 levels off the base (es-ref-101 purple #373a71 hexagon yoke, es-ref-098 navy claw panels #02182f, es-ref-003b arch). Bright line colour on the block edges at a higher z (es-ref-101c yellow chevron bar, es-ref-098b bright blue strips, es-ref-003c gold arch lines, es-ref-036 lavender lines). Line colour share under 8 %.

**When.** Premium, clean and club-crest kits; complementary pairs (purple + yellow, navy + gold, navy + cyan).

**Avoid.** Blocks too close to the base to see on screen (under about 10 levels). Line colour used for fills.

**Seen in.** R101, R107, R098, R003, R036, R082

**Assets.** `es-ref-101`, `es-ref-101c`, `es-ref-098`, `es-ref-098b`, `es-ref-003b`, `es-ref-003c`, `es-ref-036`

## COMBO-007 · Precise frame over a grunge base

**Principle.** Clean, precise frame lines or slash units laid over a distressed body. The order of the frame stands out against the noise, so the kit reads both engineered and worn.

**How, with our assets.** Grunge or graffiti field first, darker tone of the colour it sits on, densest at the hem (es-ref-116k black on red, es-ref-053d3, es-ref-047g graffiti, es-ref-104w cells). Frame on top with one shared angle (es-ref-116 shield and es-ref-116c slash units at 52 deg, es-ref-053 black shield frame, es-ref-047 black pointed yoke). Number box: grunge cover under 5 %, no frame lines.

**When.** Street, raw and urban briefs; red/black, monochrome and two-tone kits.

**Avoid.** Grunge on top of the frame (the frame loses its edge). Grunge as the only interest (R111).

**Seen in.** R053, R116, R047, R104, R072, R026, R043

**Assets.** `es-ref-116`, `es-ref-116c`, `es-ref-116k`, `es-ref-053`, `es-tx-d053-maze`, `es-ref-047`, `es-ref-047g`, `es-ref-104`, `es-ref-104w`

- 2026-12-15: O015: O015: es-ref-116c in the base colour (lime) over a black frame: lines appear only on the frame, never on the chest.

## COMBO-008 · Ornament ground + aggressive foreground, separated by value

**Principle.** A traditional ornament or textile pattern as a low-contrast ground, with sharp claws, HUD bars or blades in the foreground. Heritage and aggression (or heritage and tech) combine without clashing because they never share a value range, or are kept apart by a clear margin.

**How, with our assets.** Ornament on the base layer, 20-50 levels off the base (es-ref-117b grey batik #363636 on #020202, es-ref-042p tribal triangles on sky, es-tx-d036-rowa). Foreground in a saturated accent (es-ref-117 red shoulders and claws, es-ref-042 navy HUD band x 0-1, y 0.21-0.52). Clear margin of about 12 px (0.012 of the panel) where pattern meets the foreground (es-ref-042g). Fade the ornament out with base-colour steps toward the number (es-ref-036f01..f16).

**When.** Regional and cultural teams that still want an esports look.

**Avoid.** Ornament and foreground at similar value. Ornament crossing the number at full strength.

**Seen in.** R117, R042, R036, R096, R103, R121, R133

**Assets.** `es-ref-117`, `es-ref-117b`, `es-ref-042`, `es-ref-042p`, `es-ref-042g`, `es-tx-d036-rowa`, `es-ref-096f1`

- 2026-12-14: R121 (upload): the reverse also works: ornament as the hero, a soft splash a value step below it.
- 2026-12-15: R133 (upload): a very light grey cloud-scroll ornament on white under a black ink dragon confirms that ornament and a busy hero coexist when they sit at opposite ends of the value scale.

## COMBO-009 · Metallic banded blades + radial mesh glow

**Principle.** Blades shaded as metal or faceted planes (flat light and dark bands along the blade) sit over a mesh that glows behind the focal point. The shading gives the hero volume and the glow gives it a stage: premium and focused.

**How, with our assets.** Mesh at full strength behind the chest, fading on an ellipse in 8-12 steps (es-ref-089g00..g11, es-ref-084h0..h7). Blades in base gold or orange with 10-16 highlight bands and 10 shadow bands along the axis (es-ref-089a00.., es-ref-089d00..), or faceted warm tones (es-ref-084 light orange, es-ref-084d rust). Light speed-line fans as accents (es-ref-089s).

**When.** Gold, orange and silver heroes on black; premium and championship kits.

**Avoid.** Banding coarser than about 10 steps looks striped. Glow and blades both at maximum brightness.

**Seen in.** R084, R089, R061, R109, R027, R045

**Assets.** `es-ref-089`, `es-ref-089a00`, `es-ref-089g00`, `es-ref-089s`, `es-ref-084`, `es-ref-084d`, `es-ref-084h0`, `es-ref-061g`, `es-ref-061e`

## COMBO-010 · Corner mass + open opposite corner + pale tone-on-tone mesh

**Principle.** One large asymmetric mass (sweep, shard burst, bolt) anchored in a corner or along a diagonal, an equally large plain area opposite, and a faint mesh tying both together. The diagonal counterweight gives motion while the plain area takes the lettering.

**How, with our assets.** Base white or charcoal with a tone-on-tone mesh (es-tx-d018-honeycomb, es-tx-d040-hex, es-tx-d061-hex, es-tx-d046-bars). Hero unmirrored: es-ref-018 or es-ref-035 sweeps, es-ref-040 shard mass below a slanted edge, es-ref-061g bolt from the lower centre to top right, es-ref-094b corner. The open side must contain x 0.2-0.8, y 0.13-0.52 or the hero passes behind it at low contrast. Optional radial mesh glow at the mass end (es-ref-046wh1..).

**When.** Fast, clean briefs; teams that want asymmetry; light or dark bases.

**Avoid.** Masses in two opposite corners (no open area). A second motif on the open side.

**Seen in.** R018, R035, R040, R046, R061, R090, R094, R099, R038

**Assets.** `es-ref-018`, `es-tx-d018-honeycomb`, `es-ref-035`, `es-ref-040`, `es-tx-d040-hex`, `es-ref-061g`, `es-ref-094b`, `es-tx-d046-bars`

## COMBO-011 · Shoulder blades answered by hem blades, with halftone at both ends

**Principle.** Shapes pointing down from the shoulders and up from the hem pinch toward a calm waist band, and halftone or texture fades add weight at the same ends. Two opposed groups frame the space between them, which is where the number sits.

**How, with our assets.** Upper group from the collar, box y 0-0.41 (es-ref-068b, es-ref-039 horns, es-ref-113b chevron); lower group from the hem, box y 0.37-1.0 (es-ref-068, es-ref-039y fangs, es-ref-113, es-ref-102 spikes). Halftone fades shrinking toward the middle (es-ref-031d01..d16 from both ends, es-ref-063b from the collar, es-ref-068f). The two groups never enter x 0.2-0.8 between y 0.30 and 0.52 except as needle tips.

**When.** Two-ink kits; aggressive kits that need a very clean number; light or dark bases.

**Avoid.** Upper and lower groups of equal size and colour (no hierarchy). Fangs reaching into the number box.

**Seen in.** R031, R039, R057, R068, R102, R113, R063

**Assets.** `es-ref-068`, `es-ref-068b`, `es-ref-031`, `es-ref-031d01`, `es-ref-039`, `es-ref-039y`, `es-ref-113`, `es-ref-113b`, `es-ref-063b`

## COMBO-012 · Smooth outline with sharp inserts

**Principle.** A main shape drawn with smooth cubic curves holds sharp-cornered claws, steps or forks inside or along it, in one colour. Contrast of form replaces contrast of colour: curves look smoother and points look sharper next to each other.

**How, with our assets.** Smooth crest or panel first (es-ref-112u white crest sheet, es-ref-014 curved black panels, es-ref-032w smooth band), then sharp inserts in the same colour (es-ref-112c claws x 0.25-0.43, y 0.32-0.73, mirrored; pixel steps in es-ref-014; a soft fork es-ref-014a as the single curved accent). Two colours total is enough.

**When.** Clean two-tone kits; crest designs; navy/white, black/white.

**Avoid.** Inserts that cross the number box (R112's claws sit beside it). Mixing many curve radii.

**Seen in.** R112, R014, R032, R105

**Assets.** `es-ref-112u`, `es-ref-112c`, `es-ref-014`, `es-ref-014a`

## COMBO-013 · Colour-swapped split + one translucent texture across both halves

**Principle.** The panel splits at x 0.5 into black and white (or two values); each half carries the same graphic with its colours swapped, and one texture at fixed opacity runs over both. The split gives drama; the shared texture and mirrored graphic keep it one design.

**How, with our assets.** Half rectangle as the second field (es-ref-073k, es-ref-058b). Swapped twins: es-ref-073b black on white half, es-ref-073w white on black half; outline versus solid twin (es-ref-058e / es-ref-058). Shared texture at a single opacity that works on both values (es-ref-073d grey dots at 0.302, es-ref-073h at 0.604). Accent colour (red) only in thin lines across both halves. The number sits across the split, so numerals need an outline in the opposite value.

**When.** Bold, technical and 'yin-yang' briefs; black/white plus one accent.

**Avoid.** A texture tuned for one half only (disappears on the other). Heavy graphics touching the split line inside the number box.

**Seen in.** R073, R058, R055, R091, R113, R076

**Assets.** `es-ref-073b`, `es-ref-073w`, `es-ref-073d`, `es-ref-073h`, `es-ref-058`, `es-ref-058e`

## COMBO-014 · Chevron spine + framing arms

**Principle.** A stack of identical chevrons down the centre line below the number, with arms or blades framing it from the sides. The spine gives an axis pointing down; the arms close the frame; together they make a strong symmetric layout that leaves the chest above the stack free.

**How, with our assets.** Side frame arms mirrored x 0-0.45 (es-ref-107, es-ref-065 talons). Chevron stack x 0.27-0.73, from y 0.47-0.55 to the hem (es-ref-107b ten V needles; es-ref-065d hairlines swelling into chevrons; es-ref-101e00..e12 fading in from y 0.49). A darker echo just outside the arms (es-ref-107c). Chevrons start below the number (y >= 0.52) or fade in from 0 there.

**When.** Symmetric aggressive and premium kits; gold/red on black, white/red on black.

**Avoid.** Chevrons starting inside the number box at full strength. Spine and arms in different angle families.

**Seen in.** R056, R059, R065, R101, R107, R024

**Assets.** `es-ref-107`, `es-ref-107b`, `es-ref-107c`, `es-ref-065`, `es-ref-065d`, `es-ref-101e12`, `es-ref-059`, `es-ref-024w`

## COMBO-015 · Heritage stripes + street texture

**Principle.** Classic stripes, bars or pinstripes combined with a modern rough layer (graffiti print, glitch ends, grunge wash, maze glyph columns). Heritage order and street energy balance each other.

**How, with our assets.** Stripe structure on top: es-ref-047 bars and black hex yoke (bars break at y 0.25-0.46), es-ref-016 gold pinstripe groups with two-ended fades, es-ref-086 glitch stripes with combed needle ends. Street layer below at low contrast: es-ref-047g grey graffiti, es-tx-d016-maze columns, es-tx-d086-dots, es-ref-111g grunge wash fading up from y 0.33.

**When.** Retro-modern and lifestyle kits; football clubs moving toward esports.

**Avoid.** Street layer at the same contrast as the stripes. Our grunge alone on simple stripes reads blotchy (R111).

**Seen in.** R047, R016, R086, R111

**Assets.** `es-ref-047`, `es-ref-047g`, `es-ref-016`, `es-tx-d016-maze`, `es-ref-086`, `es-tx-d086-dots`, `es-ref-111`

## COMBO-016 · Glowing shield: lit texture inside a dark frame

**Principle.** The same mesh runs across the whole panel, near-invisible outside the shield and glowing inside it. One texture, two visibilities: the shield is defined by light rather than by an outline, and the number sits in the lit area.

**How, with our assets.** Mesh at 5-15 levels off the base everywhere (es-tx-d019-hex, es-tx-d087-hex). Inside the shield, 8-12 nested opacity steps of a lighter mesh colour (es-ref-019p01..p11, es-ref-087h00..h11). Frame on top (es-ref-019 white claw frame with grey drop edge es-ref-019b; es-ref-087 black chest panel). Monochrome or one accent.

**When.** Dark monochrome and stealth kits; crest-centred designs.

**Avoid.** Glow reaching the panel edge (no frame contrast). A glow that reads as a hard column (R025's hem glow).

**Seen in.** R019, R087, R110, R025, R027

**Assets.** `es-ref-019`, `es-ref-019p01`, `es-ref-019b`, `es-tx-d019-hex`, `es-ref-087`, `es-ref-087h00`, `es-tx-d087-hex`

## COMBO-017 · Grey ladder + one hot accent in small sharp shapes over a textured ground

**Principle.** Four close greys or a charcoal body carry the panel, a rough or camo ground adds surface, and one saturated colour appears only in small sharp shapes (slashes, claw rips, edge lines). Scarcity makes the accent read strongest.

**How, with our assets.** Base #1d181a-#bababa with a low-key ground (shard camo, es-ref-033b shards, es-ref-048c grunge, es-ref-077h0 hex cloud, es-ref-118b streams). Accent shapes only: es-ref-026 red slash lines with es-ref-026g gold, es-ref-033 yellow claw slashes, es-ref-048b red collar arc and rips, es-ref-118f8 fire-graded flames. Accent share 5-15 %; muted tint of the accent allowed in the texture (olive for yellow, es-ref-033 family).

**When.** Raw, dark, aggressive kits; templates whose accent will be recoloured.

**Avoid.** Accent spread into large fills. Camo ground at full contrast (it fights the slashes).

**Seen in.** R026, R033, R048, R077, R116, R117, R118, R113, R119

**Assets.** `es-ref-026`, `es-ref-026g`, `es-ref-033`, `es-ref-048b`, `es-ref-077`, `es-ref-077h0`, `es-ref-118`, `es-ref-118f8`

- 2026-12-14: R119 (upload): confirmed on a radial shard burst with dry-brush grunge, the accent limited to two diagonal corners.

## COMBO-018 · Geometric texture on top, organic texture below

**Principle.** The panel is split by height between two texture languages: a geometric one (cubes, mesh, maze) at the top and an organic one (camo outlines, brush, swirl) at the bottom, never overlapping. The change of material reads as design without adding colour.

**How, with our assets.** Top: es-ref-071h0 olive cubes (step 1 from y 0, fading down), es-tx-d055-cubes or es-tx-d034-maze. Bottom from about y 0.37: es-ref-071d camo outlines at 0.75, or es-tx-d034-swirl. The handover band at y 0.3-0.5 is the calmest; speed wedges or frame pieces (es-ref-071, es-ref-071b) on top.

**When.** Dark textured kits without a big hero; military, street and training looks.

**Avoid.** Both textures meeting at full strength in the number box. Two organic or two geometric textures.

**Seen in.** R071, R017, R103, R034

**Assets.** `es-ref-071h0`, `es-ref-071d`, `es-ref-071`, `es-tx-d055-cubes`, `es-tx-d034-swirl`, `es-tx-d034-maze`

## COMBO-019 · Halftone ground + solid claws in two inks

**Principle.** One solid hero (claws, a sweep) in one ink with a halftone fade in the same or the second ink. The dots supply all middle values, so two inks give a full design; the solid hero gives the dots something to orbit.

**How, with our assets.** Base white or black. Solid hero: es-ref-031 black claws (mirrored x 0-0.47), es-ref-063 yellow shoulder blocks, es-ref-090 white claw on red sweep. Halftone: es-ref-031d01..d16 at collar and hem, es-ref-063b fading down to y 0.47, es-ref-090d streaks along the hero direction. Dots cleared from x 0.2-0.8, y 0.30-0.52.

**When.** Budget two-colour prints; retro, comic or raw kits.

**Avoid.** Halftone without a solid hero. Dot size large enough to break numeral edges.

**Seen in.** R031, R063, R090, R020, R052, R069

**Assets.** `es-ref-031`, `es-ref-031d01`, `es-ref-063`, `es-ref-063b`, `es-ref-090`, `es-ref-090d`, `es-ref-020`

- 2026-12-15: O014: O014: one cyan ink for both the solid hood and the halftone floor; the navy base supplies the second value.

## COMBO-020 · Hero + offset echo on a flat field

**Principle.** The hero is repeated as a flat offset copy (drop shadow, darker echo needles, a lighter copy shifted) in a second value. It adds depth and a layered look without gradients or texture, which suits flat two-colour designs.

**How, with our assets.** Echo copy of the hero piece at a fixed offset of about 0.01-0.06 of the panel, below it in z: es-ref-107c red needles just outside the gold es-ref-107; es-ref-083f grey bars under es-ref-083d; es-ref-070g grey frames moved straight down; es-ref-004b tan swirl shadows; es-ref-019b grey under white; es-ref-114b lavender copy under the purple pour. Echo colour: base at 0.27, a darker tone of the hero, or light grey on white.

**When.** Flat, clean kits; any style where texture is not wanted.

**Avoid.** Offsets in different directions for different pieces. Echo colour as strong as the hero.

**Seen in.** R107, R083, R070, R004, R019, R114, R054, R093, R078

**Assets.** `es-ref-107`, `es-ref-107c`, `es-ref-083d`, `es-ref-083f`, `es-ref-070`, `es-ref-070g`, `es-ref-004b`, `es-ref-019b`, `es-ref-114b`

## COMBO-021 · Hem burst + fine line field with a halo gap

**Principle.** A loud burst rising from the hem sits on a fine line field (herringbone, chevron lines, stripes) with a plain halo band between them. The gap keeps the two from merging, so the burst reads as an object in front of a surface.

**How, with our assets.** Line field across the panel (es-ref-067h chevron lines, es-ref-099w, es-tx-d010-hatch). Halo: a base-colour copy of the burst outline enlarged by about 0.01-0.012 of the panel (es-ref-067e white band; clear margin es-ref-042g). Burst on top (es-ref-067, translucent shards es-ref-067g at 0.545). Burst top edge stays below y 0.52 in x 0.2-0.8.

**When.** Light-base kits with a strong hero; shard, flame or sweep heroes.

**Avoid.** Line field at higher contrast than the burst. No halo, so lines run into the burst edge.

**Seen in.** R067, R042, R099, R010

**Assets.** `es-ref-067`, `es-ref-067e`, `es-ref-067h`, `es-ref-067g`, `es-ref-042g`, `es-ref-099`

## Observations from references

Every technique an analyst recorded for this category, by reference.

- **R014** Curves against squares: Smooth curved panels and forks are paired with square steps and straight blades, so each makes the other look sharper.
- **R025** Blue frame, black mesh, grey plates: A saturated cool frame around a black mesh chest, with neutral grey hardware: a balanced tech palette where only one colour is saturated.
- **R027** Monochrome value-only palette: Black, white and greys only; hierarchy comes entirely from value steps and texture, which suits any team colour added later.
- **R027** Three textures by zone: Each field gets its own very faint texture (pinstripes, honeycomb, checker) at 2 to 14 percent, so large areas feel finished and zones are told apart without adding colour.
- **R034** Three textures by zone: Three different faint textures in separate horizontal bands (maze at the yoke, hatch at the chest, swirl at the hem) give each zone its own surface on one colour.
- **R035** Shadow streaks inside the hero: Darker streaks of the hero colour inside the main mass give it depth and direction without a new hue.
- **R038** Hard geometry versus organic texture: Crisp straight-sided outlines on top of spray grunge, so each makes the other look stronger.
- **R039** Thin dark rim on bright shapes: A 1 px dark rim around the white and yellow shapes separates them from the textured ground.
- **R042** Heritage pattern with tech bars: A tribal textile pattern on the ground under sharp HUD bars: old and new languages layered, kept apart by a clear margin.
- **R045** Monochrome value-only palette: Black, greys and silver only; hierarchy comes from value and shading alone.
- **R047** Heritage stripes over street texture: Classic racing stripes on top of a graffiti print combine heritage order with street energy.
- **R050** Soft grunge versus hard geometry: Round brush strokes under straight bars and sharp outlined tiles: the contrast of handmade and machined marks carries the design instead of colour contrast.
- **R053** Clean frame over grunge base: Precise black frame lines sit over a distressed lower body, so the order of the frame stands out against the noise.
- **R056** Hairlines over soft fades: Crisp white hairlines over soft navy fades give one sharp and one blurred layer, so depth reads without extra colours.
- **R065** Lines cutting a stripe: Where each hairline crosses a red stripe, a black band cuts the stripe, so lines and stripe weave together.
- **R071** Geometric top, organic bottom: Isometric cubes fill the top and camo outlines fill the bottom, so two texture languages share the panel without overlapping.
- **R078** Soft grunge versus hard geometry: Organic contour lines on the open ground are set against hard angular graffiti inside the disc; each texture makes the other read more clearly.
- **R085** Soft grunge versus hard geometry: Ragged organic cracks are set against crisp straight-edged sawtooth blades.
- **R091** Three textures by zone: Each colour field gets its own texture (network on black, crystals on white, plain blue), so the zones read as different materials.
- **R095** Soft grunge versus hard geometry: Clean snapped-angle bars above are set against ragged brush shards below in the same white.
- **R102** Hard geometry versus organic texture: Hard straight-edged blades over a soft irregular field make both read more clearly by contrast of form.
- **R103** Three textures by zone: A fine ornament on top, raw brush texture in the middle and a print halftone at the bottom stack three textures by zone, each in its own band.
- **R107** Gold frame with red echo needles: Dark red needles run parallel to and just outside the gold frame arms, like an offset echo, so the frame looks layered and deeper.
- **R108** Bar cluster repeat at the hem: A smaller cluster of the same bars near the hem echoes the main cluster and closes the diagonal.
- **R112** Smooth outline with sharp inserts: Smooth cubic curves for the main shape and sharp cornered claws inside contrast in form while sharing one colour.
- **R114** Density gradient instead of colour gradient: The amount of marble falls off across the body, so the eye reads a fade without any colour blending.
- **R115** Hard geometry versus organic texture: A rigid bar field in the centre and free contour lines on the sides give contrast of form in one colour family.
- **R116** Soft grunge versus hard geometry: Clean straight technical lines are roughened by a dense scratch layer, so the design reads both engineered and worn.
- **R117** Ornament with aggressive blades: A traditional ornament in the background and sharp claws in the foreground mix heritage and aggression, kept apart by value.
- **R118** Three textures by zone: Honeycomb at the top, arrow streams through the middle and pinstripes everywhere are kept to their own zones and values.
- **R119** Grey ladder + one hot accent in small sharp shapes over a textured ground: Shards and grunge in greys carry the energy; a few small yellow shapes on the diagonal give it a direction.
- **R121** Ornament ground + aggressive foreground, separated by value: Here the reverse: the ornament is the hero and the soft splash sits a value step below it, so they never compete.
- **R133** Ornament ground + aggressive foreground, separated by value: Pale ornament and black dragon sit at opposite ends of the value scale, so two busy layers stay readable.
- **R136** Strict mesh under free flame shapes: A strict honeycomb under free flame shapes and flowing lines sets order against energy.
