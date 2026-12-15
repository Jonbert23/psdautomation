# 1. Design styles (generated)

Overall visual identity and aesthetics.

Generated from `techniques/styles.jsonl` and the reference records; edit those, not this file.

22 techniques; 44 observations from references.

## STY-001 · Aggressive blade frame on a dark textured base

**Principle.** Straight or curved blades with needle tips run down both sides and up from the hem, pointing at the chest, on a near-black base that carries a tone-on-tone mesh. The blades are the only bright, saturated mass, so they read fast and aggressive while the centre stays dark and calm for white lettering.

**How, with our assets.** Base #000000-#2a3034 with a hex mesh 10-20 levels lighter (es-tx-d109-hex, es-tx-d113-hex, es-tx-d009-hex, es-tx-honeycomb) at z1-2, optionally lit behind the chest by 8-14 nested opacity steps (es-ref-009h0..h7, es-ref-109v01..v14). Hero blade piece mirrored in box x 0-0.5 (es-ref-109, es-ref-009, es-ref-084) or narrower side blades x 0-0.33 (es-ref-051, es-ref-089, es-ref-113). Keep solid blade mass outside x 0.2-0.8 between y 0.13 and 0.52; only needle tips may enter it. One saturated accent (orange, red, green, gold, cyan) for the blades, a darker echo of it or a grey ladder for support pieces, white only for small claws or edge lines.

**When.** The default esports look; any team colour, dark kits, teams that want speed and aggression.

**Avoid.** Two saturated colours of equal weight in the blades; mesh brighter than about 20 levels above the base (it starts to fight the number); blade bodies crossing the number box. Several rebuilds (R022, R026, R077) used generated grunge or camo that reads rounder than the reference, so prefer the clean hex meshes for this style.

**Seen in.** R009, R022, R024, R025, R039, R051, R063, R065, R077, R079, R084, R089, R105, R107, R109, R113, R019, R026, R055, R122

**Assets.** `es-ref-109`, `es-ref-009`, `es-ref-084`, `es-ref-051`, `es-ref-089`, `es-ref-113`, `es-tx-d109-hex`, `es-tx-d113-hex`, `es-tx-d009-hex`, `es-tx-honeycomb`

- 2026-12-14: R122 (upload): a two-ink version (red plus a dark red step, grey wings) over carbon weave.

## STY-002 · Light-base blade frame

**Principle.** The blade frame of STY-001 inverted: a white or pale base with blades in one saturated hue, sometimes paired with pale grey shoulder blades. The white field itself becomes the calm chest, so the design reads clean and bright while keeping the aggressive silhouette.

**How, with our assets.** White base with a very pale tone-on-tone texture (#e6e6e6-#f2f2f2: es-tx-honeycomb, es-tx-d012-hex, es-tx-d057-pines). Hero blades from the hem, mirrored, box about x 0-0.31, y 0.42-1.0 (es-ref-068) or full-side frame x 0-0.5 (es-ref-002, es-ref-044); answer them with pale grey shoulder blades from the collar, box y 0-0.41 (es-ref-068b). Add one dark line colour (#0d0e10) for needle lines along the inner blade edges (es-ref-002c style) or black secondary blades (es-ref-057).

**When.** Home kits, bright and clean briefs, teams with one strong colour (blue, red, pink, yellow).

**Avoid.** Mid-value accents on white lose the edge; the blade hue must be at least as dark as royal blue or pure red. Black and a saturated hue at equal weight turns busy (R057 shard shoulders). Grey grunge on white reads blotchy with our textures (R072).

**Seen in.** R002, R044, R057, R068, R072, R031, R012, R023

**Assets.** `es-ref-068`, `es-ref-068b`, `es-ref-002`, `es-ref-002b`, `es-ref-044`, `es-ref-057`, `es-tx-d012-hex`, `es-tx-honeycomb`

## STY-003 · Armour panels and flat colour blocking

**Principle.** Large straight-sided panels with exact sharp corners, in two or three flat colours, read as armour plating. Detail comes from the cut lines and from thin bands inside the panels, not from texture, so the design stays legible at any size.

**How, with our assets.** Mirrored panel piece covering the yoke and sides, box x 0-0.5 (es-ref-029, es-ref-062, es-ref-070, es-ref-075), inner edge stepping back to leave x 0.25-0.75 open from y 0.13 to 0.52. Split bands inside the panel with base-colour hairlines (es-ref-029c). Every corner is a line intersection; one shared slope for all diagonals (see COMP single shared angle). Small rhythmic details per side, one only: rivet dots (es-ref-070d), comb teeth (es-ref-034b), dot rows (es-ref-083c).

**When.** Clean technical kits, two-colour clubs, designs that must print cleanly with no fades.

**Avoid.** Rounded corners or mixed slopes break the armour read. More than three flat colours without a value plan becomes a flag. Panels that meet in the chest (R100, R106) leave no calm area.

**Seen in.** R012, R014, R029, R062, R064, R070, R075, R083, R113, R034, R127

**Assets.** `es-ref-029`, `es-ref-029c`, `es-ref-062`, `es-ref-070`, `es-ref-075`, `es-ref-012`, `es-ref-034`, `es-ref-083b`

- 2026-12-15: R127 (upload): charcoal shoulder plates with stepped inner edges and wide black outlines read as armour over a textured black body, capped by orange corners and a white collar band.

## STY-004 · Shield and crest body

**Principle.** A frame cuts the calm centre into a recognisable silhouette (shield, hexagon, pointed arch, crest), so the empty area itself becomes the focal shape and the number sits inside a badge.

**How, with our assets.** Draw the frame as the dark or bright surround and leave the shield as the remainder: es-ref-019 (claw frame), es-ref-028n (navy shield with es-ref-028b rim), es-ref-101 (hexagon yoke, point at y 0.50), es-ref-110 (sky shield), es-ref-112u (crest outline sheet), es-ref-003b (arch). The shield interior must cover x 0.2-0.8, y 0.13-0.52; its point or base sits at y 0.55-0.75. Light the inside: a texture at higher opacity inside than outside (es-ref-019p01..p11 glow over es-tx-d019-hex), or a collar-lit fade (es-ref-110g01..g20).

**When.** Premium, club-crest and heritage briefs; any colour; works on dark and mid bases.

**Avoid.** A shield narrower than 0.6 of the panel squeezes the number. Busy texture inside the shield (instead of a glow or fade) defeats the point. Lettering must not touch the shield rim.

**Seen in.** R003, R019, R027, R028, R053, R087, R097, R101, R110, R112, R025, R048

**Assets.** `es-ref-019`, `es-ref-019p01`, `es-ref-028n`, `es-ref-028b`, `es-ref-101`, `es-ref-110`, `es-ref-112u`, `es-ref-003b`, `es-tx-d019-hex`

## STY-005 · Stealth monochrome value ladder

**Principle.** Black, four or five greys and white only, with the lightest value kept to small shapes or edges. Hierarchy comes from value alone, so the kit reads dark, controlled and premium, and any team colour can later replace one grey.

**How, with our assets.** Base #000000-#121212; mesh or stripe field at #141414-#1f1f1f (es-tx-d024-stripes + es-tx-d024-hex, es-tx-d019-stripes, es-tx-d045-tri). Hero in a mid grey #414141-#7c7c7c (es-ref-024, es-ref-022, es-ref-045), a lighter inlay (es-ref-024l, es-ref-022c #b3b3b3) low on the sides, white only on claw tips, bolts or a frame (es-ref-019, es-ref-058). Even steps: 0x14, 0x33, 0x66, 0xb3, 0xff.

**When.** Dark, stealth, 'blackout' kits; templates that will be recoloured per team.

**Avoid.** Steps closer than about 15 levels vanish in print. Using white in large areas turns it into a split-value design. Needs a strong silhouette; a monochrome sweep with weak shapes looks unfinished.

**Seen in.** R019, R022, R024, R027, R045, R058, R059, R069, R087, R104, R120, R124

**Assets.** `es-ref-024`, `es-ref-024l`, `es-ref-022`, `es-ref-022c`, `es-ref-045`, `es-ref-058`, `es-ref-019`, `es-tx-d024-hex`, `es-tx-d024-stripes`, `es-tx-d045-tri`

- 2026-12-14: R120 (upload): an ink-splash marble in four greys (3% to 73% lightness) stays stealthy; the lightest grey is kept for lines, flecks and marks.
- 2026-12-15: R124 (upload): black, charcoal, silver and about 1 % white; the white is kept for the two crescents only.

## STY-006 · Black and gold metallic premium

**Principle.** Black or charcoal with one gold, drawn as a metal through narrow light and dark bands (cream highlight, mid gold, brown shadow), reads expensive and restrained. Few shapes are needed because the metal treatment carries the interest.

**How, with our assets.** Base #000000-#343434 with a faint fine texture (es-tx-d061-pins 0.1, es-tx-d061-hex 0.04, es-tx-d016-maze). Gold #f0a000-#d99d34 blades or bolts (es-ref-089, es-ref-061g over es-ref-061e, es-ref-107) with banded shading along the blade axis (es-ref-089a00..a15 cream, es-ref-089d00..d09 brown) or a two-tone lit and shadow pair (light #fdeb9c over dark #a67d3b). Optional radial glow of the mesh behind the chest (es-ref-089g00..g11). Second accent, if any, is a darker red echo outside the gold (es-ref-107c).

**When.** Premium, championship, VIP and anniversary kits.

**Avoid.** Bright yellow instead of muted gold reads cheap. More than one gold shape family competes. Flat gold without any light and shadow banding looks like mustard.

**Seen in.** R016, R061, R089, R107, R003, R010

**Assets.** `es-ref-089`, `es-ref-089a00`, `es-ref-089g00`, `es-ref-061g`, `es-ref-061e`, `es-ref-107`, `es-ref-107c`, `es-ref-016`, `es-tx-d061-pins`, `es-tx-d016-maze`

## STY-007 · Tech HUD line system

**Principle.** Interface marks (columns of bars, brackets, plus signs, chevrons, dot rows, 45 deg cut ends) arranged on one strict angle set read as a screen or machine. Because each mark is thin, the system adds a lot of detail with little ink.

**How, with our assets.** Narrow instrument columns on the outer 0.1-0.28 of each side (es-ref-088 with es-ref-088h, es-ref-083b circuit columns, es-ref-103w ladder). One angle set for every line: 0/45/90 deg (es-ref-073b, es-ref-073w) or one slope (es-ref-059 at 0.938). Line groups at opacity 1.0 / 0.7 / 0.45 / 0.2 for depth (es-ref-059). Grid or plus texture as the base (es-tx-d088-plus, es-tx-d098-cubes). One accent colour for the brightest lines.

**When.** Tech, gaming-hardware and futuristic briefs; teal, green, cyan or red on dark or split kits.

**Avoid.** Mixing free curves into the line system breaks it. HUD marks inside the number box clutter it. Circuit plates drawn as an illustration (R030 robot head) were our weakest rebuilds.

**Seen in.** R017, R042, R059, R073, R083, R088, R098, R108, R116, R056, R030, R128, R135

**Assets.** `es-ref-088`, `es-ref-088h`, `es-ref-083b`, `es-ref-073b`, `es-ref-073w`, `es-ref-059`, `es-ref-098`, `es-tx-d088-plus`, `es-tx-d098-cubes`

- 2026-12-15: R128 (upload): a whole tech kit can live in one side strip: white 0/45/90 deg circuit traces with chamfered jogs, two hex plates and 45 deg rung groups on royal blue, with the other 60 % of the panel left plain.
- 2026-12-15: R135 (upload): thick crimson 45 deg circuit bands forming a W yoke and hooked side columns, with matching hairline frames, ticks and '01'/'10' digits, on black.

## STY-008 · Asymmetric sweep on a light base

**Principle.** One large smooth curve or arc group crosses the body from one side, in one hue family on a white or pale base, leaving an open opposite corner. The sweep gives direction and speed while the open corner holds the lettering.

**How, with our assets.** Hero sweep in one piece, not mirrored: es-ref-018 (full panel), es-ref-035, es-ref-094b + es-ref-094c (corner mass x 0.23-1.0, y 0-0.61), es-ref-099 arcs (x 0.35-1.0). Stack flat values dark to light bottom to top (es-ref-094..094e). Base white or mid hue with a faint tone-on-tone mesh (es-tx-d018-honeycomb, es-tx-d040-hex). The sweep may cross the number box only as a low-contrast band; its strongest edge passes below y 0.52 or outside x 0.2-0.8.

**When.** Clean, fast, elegant briefs; one-colour teams; designs that should feel calm but moving.

**Avoid.** Two sweeps in competing directions. A dark sweep straight behind the number. Smear or fade effects need many steps (R099 used about 40) to look smooth.

**Seen in.** R018, R035, R046, R060, R093, R094, R099, R041

**Assets.** `es-ref-018`, `es-ref-035`, `es-ref-094b`, `es-ref-094c`, `es-ref-099`, `es-ref-099r`, `es-tx-d018-honeycomb`, `es-tx-d040-hex`

## STY-009 · Mirrored wings and chrome sweeps

**Principle.** Smooth curves mirrored down both sides, shaded like polished metal (a narrow bright rim beside a dark edge), frame the chest as wings. The symmetry calms the curves; the chrome shading makes them premium.

**How, with our assets.** Mirrored sweep piece box x 0-0.38/0.5 (es-ref-027, es-ref-015, es-ref-011). Chrome: 20-24 stacked flat grey bands following the curve, lightest on top (es-ref-027s150 family), or black overlays at 4-47 % fading toward the panel edge (es-ref-045 family). Horns at the shoulders and fangs pointing at the chest turn the wing into a creature (es-ref-027). Base mesh tone-on-tone (es-tx-honeycomb, es-ref-015h1).

**When.** Premium and aggressive kits that need curves instead of blades; silver, red or white heroes.

**Avoid.** Chrome shading with fewer than about 12 bands looks striped. Wings that meet in the centre close the chest.

**Seen in.** R011, R015, R027, R112, R045

**Assets.** `es-ref-027`, `es-ref-015`, `es-ref-011`, `es-ref-112c`, `es-tx-honeycomb`

## STY-010 · Edge-strike lightning

**Principle.** Stepped zigzag bolts root at the outer edges, the hem or a corner and strike inward, so they frame the chest instead of crossing it. Zigzag edges read as electric energy; on light bases a hot edge colour sells it, on dark bases plain grey or silver is enough.

**How, with our assets.** Bolt pieces es-ref-058 (split, x 0.62-1.0, with outline twin es-ref-058e), es-ref-061g over es-ref-061e (corner strike, x 0.35-1.0), es-ref-045 (mirrored silver bolts), es-ref-022 (grey blades), es-ref-013 with yellow edge es-ref-013y. Bolts enter from x < 0.2 or x > 0.8, or from below y 0.55; any part crossing the number box is a thin line, not a mass. Dark base with a triangle or hex mosaic (es-tx-d045-tri, es-tx-d061-hex).

**When.** Energy, power and 'storm' names; dark kits; single-accent schemes.

**Avoid.** A bolt through the middle of the number. Too many bolts (more than two per side) turn into noise. Lavender or pastel bases need the hot edge or the bolts look soft (R013).

**Seen in.** R013, R022, R045, R058, R061, R072, R085

**Assets.** `es-ref-058`, `es-ref-058e`, `es-ref-061g`, `es-ref-061e`, `es-ref-045`, `es-ref-022`, `es-ref-013`, `es-ref-013y`, `es-tx-d045-tri`

## STY-011 · Shard burst

**Principle.** Broken-glass shards burst from the hem, a side or a point below the chest, with sharp straight edges and translucent secondary shards. It reads as impact and speed; the burst's top edge doubles as the boundary of the calm area.

**How, with our assets.** Hem-rising shard mass with a slanted top edge, from about y 0.26 at one side to y 0.48 at the other (es-ref-067, es-ref-040), translucent dark shards over it at 0.5-0.55 opacity (es-ref-067g) for two extra tones, a light halo band between shards and the line field (es-ref-067e). Side version: mirrored shattered blades x 0-0.29 (es-ref-023). Radial version: shards converging on a point below the chest at about (0.51, 0.47) (es-ref-033). Ground: fine lines or a pale hex (es-tx-d040-hex, es-tx-d023-streaks).

**When.** Impact, breakout and 'shatter' briefs; light bases with one strong hue; asymmetric kits.

**Avoid.** Shards reaching above y 0.30 in the centre. A radial burst centred inside the number box. Generated crystal bands (R091) read tidier than the reference.

**Seen in.** R023, R033, R040, R067, R091, R095, R041, R119

**Assets.** `es-ref-067`, `es-ref-067g`, `es-ref-067e`, `es-ref-040`, `es-ref-023`, `es-ref-033`, `es-tx-d040-hex`, `es-tx-d023-streaks`

- 2026-12-14: R119 (upload): a burst can be off-centre (x 0.45, y 0.45) and still frame the number, as long as the point the shards meet stays flat.

## STY-012 · Halftone pop

**Principle.** Dot screens carry the tone: shapes made of dot clusters, dot fades that shrink to nothing before the number, or claws over a halftone ground. Two inks are enough, because dot size supplies every middle value.

**How, with our assets.** Dot pieces graded by row or by a density envelope: es-ref-031d01..d16 (radius and darkness both vary), es-ref-063b (gone by y 0.47), es-ref-073d (gone by y 0.64), es-ref-090d (streaked at 58 deg), es-tx-d106-dots (30 deg screen). Shapes built only of dots: es-ref-020, es-ref-020b. Pair with one solid hero (black claws es-ref-031, white claw es-ref-090) so the dots have a counterpart. Dots in the number box are allowed only at the smallest sizes or not at all.

**When.** Retro, comic and print-shop looks; playful or raw kits; light bases with black or red.

**Avoid.** Dots large enough to break the edge of a numeral. Halftone in more than two zones without a solid hero turns into fog.

**Seen in.** R020, R031, R052, R063, R069, R090, R092, R106

**Assets.** `es-ref-031`, `es-ref-031d01`, `es-ref-063`, `es-ref-063b`, `es-ref-090`, `es-ref-090d`, `es-ref-020`, `es-ref-020b`, `es-tx-d106-dots`

## STY-013 · Raw grunge and street

**Principle.** Dry brush, scratches, graffiti glyphs and specks lead the look. Grunge works best laid over a precise structure and printed as a darker tone of whatever colour it lands on, so the design stays readable while looking worn.

**How, with our assets.** Structure first: zone silhouettes or frames (es-ref-104, es-ref-116 shield and slash frames, es-ref-053). Then grunge clipped to zones, in the next darker tone: es-ref-116k black on red, es-ref-104w graffiti cells inside black zones, es-tx-d081-graffiti at #1b1b1b on #020202, es-tx-d081-specks, es-ref-038b masses with es-ref-038d halftone. Denser and larger toward the hem and the lower sides (es-ref-116k cover 0.2-21 %). Keep the number box with grunge cover below about 5 %.

**When.** Street, urban and raw briefs; monochrome templates that take a team accent later.

**Avoid.** Our generated grunge and graffiti are chunkier and rounder than the references (R050, R071, R078, R081, R111); avoid using them as the only interest. Grunge over the lettering zone.

**Seen in.** R021, R038, R043, R048, R050, R052, R071, R078, R081, R104, R116, R047, R134

**Assets.** `es-ref-104`, `es-ref-104w`, `es-ref-116`, `es-ref-116k`, `es-ref-038b`, `es-tx-d081-graffiti`, `es-tx-d081-specks`, `es-tx-d061-grunge`

- 2026-12-15: R134 (upload): a hot orange dry-brush field with pale grey torn patches and white specks, where the hero itself is made of the same brush shards, only maroon.

## STY-014 · Organic minimal: marble, liquid and pale camo

**Principle.** One hue in two values (or two close greys on white) with only an organic field (marble, liquid pour, splatter camo) looks calm and premium; the hero is small or absent. A small value range lets the field read as a textured colour rather than as a graphic.

**How, with our assets.** Field: es-ref-102c (light blue liquid marble, full panel), es-ref-114 pour on x 0.45-1.0 with a lighter offset copy es-ref-114b under it, es-ref-074b pale under es-ref-074 grey with white veins es-ref-074e on top. Values within about 40 levels of the base for full-panel fields. Optional small hard hero at the sides (es-ref-102 white blades, x 0-0.16, y 0.19-0.74). Density fall-off instead of colour fade toward the calm side (R114).

**When.** Calm, elegant and lifestyle kits; women's and training wear; pastel or single-hue teams.

**Avoid.** Our marble and camo are blobbier than the references (R074, R080, R102, R114); keep them low-contrast where the blobs show less. A full-contrast organic field kills the number.

**Seen in.** R074, R080, R102, R114, R041, R010, R120

**Assets.** `es-ref-102c`, `es-ref-102`, `es-ref-114`, `es-ref-114b`, `es-ref-074`, `es-ref-074e`, `es-ref-041`

- 2026-12-14: R120 (upload): a dark, high-contrast variant of the marble look: black ground, bold grey splashes, white flecks at the splash edges.

## STY-015 · Heritage textile ornament

**Principle.** A textile motif (fair-isle, folk chevron, tribal rows, batik, star lattice) in one hue ladder reads as craft and tradition rather than speed. It sits on the upper body or the side zones as a tone-on-tone print, kept off the lettering by a fade or a clear margin.

**How, with our assets.** Ornament as ground: es-tx-d036-rowa / rowb faded down by base-colour steps es-ref-036f01..f16; es-ref-096f1 batik clipped to yoke and sides inside the frame es-ref-096; es-ref-117b grey #363636 on #020202 under a red hero; es-tx-star-lattice #052854 on #001c41. Ornament as a band: es-ref-008o chevron band down the centre, cut at y 0.41-0.54, or es-ref-006da stitches with a faded copy behind the sponsor (es-ref-006g). Keep a margin of at least 0.1 of the panel between loud ornament and lettering (es-ref-042g).

**When.** Retro, football-heritage, regional and cultural-identity briefs.

**Avoid.** Our generated acanthus (R054) and batik motifs (R096) are larger and simpler than the references. Full-contrast ornament behind the number. Mixing two ornament languages.

**Seen in.** R003, R004, R006, R008, R036, R042, R096, R117, R054, R121, R132

**Assets.** `es-tx-d036-rowa`, `es-tx-d036-rowb`, `es-ref-096f1`, `es-ref-117b`, `es-ref-008o`, `es-ref-006da`, `es-tx-star-lattice`, `es-ref-042p`

- 2026-12-14: R121 (upload): a Polynesian-style gold yoke with black keylines on blue arcs; the ornament is held in the yoke and the body stays black.
- 2026-12-15: R132 (upload): Polynesian koru ornament used at two scales, as the hero's interior fill and as a bold background field, gives a regional identity on a near-black green.

## STY-016 · Smooth tribal arcs and mandala hero

**Principle.** Ornament promoted to the hero: smooth curling tribal arcs with needle tips, or a mandala at the collar, drawn in one bright accent on a dark ground. It sits between ornament and blade: organic and decorative, but still pointed and directional.

**How, with our assets.** Tribal arcs as alpha steps of one accent: es-ref-066 (#00f6e7 on #01142c, fading toward the chest) or solid blades es-ref-068. Mandala at the collar, box y 0-0.39, nested layers es-ref-103 with navy silhouette, halftone splashes es-ref-103d below. The ornament touches the name zone (y 0.13-0.23) only at low opacity; strongest at shoulders and hem.

**When.** Island, regional and spiritual names; cyan, teal or gold on navy or black.

**Avoid.** A mandala large enough to sit behind the number. Mixing tribal arcs with straight HUD lines without a margin.

**Seen in.** R066, R068, R103, R036, R130, R137

**Assets.** `es-ref-066`, `es-ref-068`, `es-ref-103`, `es-ref-103w`

- 2026-12-15: R130 (upload): a whole dragon drawn as smooth tribal arcs with needle tips in orange and gold on black; tribal drawing keeps a figurative creature consistent with blade-style kits.
- 2026-12-15: R137 (upload): thin red and charcoal hot-rod pinstripe curls with needle tips on a calm black upper body, echoing a solid red hem mass below.

## STY-017 · Art deco and line-only

**Principle.** Straight thin lines only (stepped chevrons, rays, cap bars, double lines, a medallion), mirrored left-right and often top-bottom, give a 1920s or luxury feel with almost no ink. With no fills, the jersey colour stays dominant.

**How, with our assets.** Grey #1b1b1b on black for low-key deco (es-ref-082c chevrons, es-ref-082v double lines x 0.14-0.87, es-ref-082d medallion); bright accent strips at the sides (cyan #4bb5b0). Line-only aggressive variant: gold needles over a darker red echo (es-ref-107, es-ref-107b, es-ref-107c). Hairline structure on navy fades: es-ref-056w X lines. Four-way mirror gives an hourglass waist at y 0.45-0.6.

**When.** Premium, gala, black-tie and 'classic' briefs; dark kits.

**Avoid.** A medallion inside the number box. Lines thinner than about 0.8 % of the panel width disappear in sublimation. Too many line families.

**Seen in.** R082, R107, R056, R065

**Assets.** `es-ref-082c`, `es-ref-082v`, `es-ref-082d`, `es-ref-107`, `es-ref-107b`, `es-ref-107c`, `es-ref-056w`

## STY-018 · Heritage stripes

**Principle.** Vertical or diagonal stripes, pinstripes and H or chevron yokes in a sports-heritage way. Stripes give an ordered, classic base; a modern finish comes from fades, broken stripes, glitch ends or a worn texture laid on them.

**How, with our assets.** Stripe pieces es-ref-007 (H with chevron yoke, black outlines), es-ref-016 (gold pinstripe groups, fades from hem and collar, maze columns es-tx-d016-maze), es-ref-086 (navy glitch stripes with combed needle ends es-ref-086d), es-ref-111 (sky stripes with grunge wash es-ref-111g), es-ref-047 (bars breaking at y 0.25-0.46 for the sponsor). Break or fade the stripes across the number box or keep them at low contrast there.

**When.** Football and heritage clubs, retro briefs, training tops.

**Avoid.** High-contrast stripes running straight through the number. Grunge alone as the modern twist (R111 reads blotchy with our grunge).

**Seen in.** R007, R016, R047, R086, R111, R008, R123

**Assets.** `es-ref-007`, `es-ref-016`, `es-ref-086`, `es-ref-111`, `es-ref-047`, `es-tx-d016-maze`, `es-tx-pinstripes-fine`

- 2026-12-15: R123 (upload): a double gold pinstripe sash on maroon gives the heritage diagonal stripe, made aggressive by grunge on one side of it only.

## STY-019 · All-over repeat pattern

**Principle.** One repeat pattern carries the whole design, with at most a thin frame or a few bands. It reads as a printed fabric; legibility depends entirely on the pattern being even and close in value to the base.

**How, with our assets.** Pattern at full panel: es-tx-d5-tri-bands with es-tx-d5-tri-outline (cream), es-ref-037c fine lines (teal), es-tx-d081-graffiti with white bands es-ref-081w, es-ref-106 fang chevrons with es-tx-d106-dots. Value within about 15-30 levels of the base across the number box; brighter only in bands, frames or below y 0.6.

**When.** Retro and fashion kits, training wear, fan shirts.

**Avoid.** Pattern-only designs leave no calm area (R106, R100); the number then needs its own outline. A darker ink kills lettering (R037).

**Seen in.** R005, R037, R081, R106, R060, R074

**Assets.** `es-tx-d5-tri-bands`, `es-tx-d5-tri-outline`, `es-ref-037c`, `es-tx-d081-graffiti`, `es-ref-081w`, `es-ref-106`, `es-tx-d106-dots`

## STY-020 · Creature from abstract parts

**Principle.** Fangs, horns, loops and a zigzag placed in face positions make the jersey read as a creature without drawing one. It gives a mascot character cheaply, using only abstract blade shapes.

**How, with our assets.** Fangs hanging from the yoke (es-ref-105, box y 0-0.27, or es-ref-039y yellow fangs from below), horns at the shoulders (es-ref-039, es-ref-027), loop 'eyes' at the sides (es-ref-105l, x 0-0.16, y 0.43-0.87), zigzag 'grin' (es-ref-105z, x 0.25-0.75, y 0.45-0.55). Keep the mouth below y 0.52 or make it a thin line so the number stays clear.

**When.** Mascot names (wolves, dragons, beasts); playful-aggressive kits.

**Avoid.** Literal drawn creatures (R032 dragon, R030 robot) were our weakest rebuilds; use only abstract parts. A grin across the number.

**Seen in.** R105, R039, R027

**Assets.** `es-ref-105`, `es-ref-105z`, `es-ref-105l`, `es-ref-039`, `es-ref-039y`, `es-ref-027`

## STY-021 · Flat illustrated accent

**Principle.** One flat colour with negative white shapes for gloss, tongues or sparkle, and no shading: cartoon flames, paint drips, outlined flat graphics. It reads friendly and bold, and is cheap to print.

**How, with our assets.** Flat hero: es-ref-092 flames rising from the hem (y 0.4-1.0) with sparkles es-ref-092c/092d and a halftone haze es-ref-092b; es-ref-080 drip from the collar (y 0-0.62) with gloss cut-outs es-ref-080h; es-ref-007 outlined flat graphics where every colour edge gets a black outline. Keep hero edges outside the number box or behind it at low contrast.

**When.** Playful, youth, casual and fan kits; one bright colour on white.

**Avoid.** A drip or flame crossing the name. Adding gradients to these shapes loses the style.

**Seen in.** R092, R080, R007

**Assets.** `es-ref-092`, `es-ref-080`, `es-ref-080h`, `es-ref-007`

## STY-022 · Illustrated theme motif (caution)

**Principle.** A figurative scene (wave, wheel, robot, dragon) replaces abstract shapes and gives the kit a literal theme. It only works confined to one zone; in our library these heroes are our own drawings, not the reference's, and they were the weakest rebuilds.

**How, with our assets.** Use the layout and palette of these references, not their heroes: corner-anchored hero at the hem (R049 wave x 0-1, below y 0.5), edge-cropped emblem centred outside the panel edge (es-ref-049w), split-field plate layout (es-ref-030p). Replace the figurative hero with an abstract blade or sweep from the library.

**When.** Only for briefs that insist on a theme; take composition and colour from them.

**Avoid.** Using es-ref-030, es-ref-032 or es-ref-049 heroes as the main graphic of an original.

**Seen in.** R030, R032, R049, R129, R133

**Assets.** `es-ref-049w`, `es-ref-030p`, `es-ref-032w`

- 2026-12-15: R129 (upload): a literal mascot head (navy and white panther) cropped by the side and hem on a pale grunge field; the hero is a drawing the library does not hold, so only its layout (head in one upper side, strands sweeping to the hem, open opposite lower quarter) transfers.
- 2026-12-15: R133 (upload): a full hand-inked Eastern dragon works as the hero when the palette is cut to white, two greys and black, so the drawing carries the theme without colour noise.

## Observations from references

Every technique an analyst recorded for this category, by reference.

- **R004** Carved wood-grain swirl: Thick tapering S-curves stacked like wood grain or smoke give an organic, hand-carved look far from the usual sharp blades.
- **R006** Knit stitch simulation: Every motif is built from square stitch cells on a strict grid, so the print reads as a knitted sweater.
- **R007** Outlined flat cartoon style: Every colour edge gets a black outline, so flat fills read as a clean illustrated graphic.
- **R008** Folk chevron ornament: Nested chevrons with diamonds and fans, cut with flat corners, read as woven textile border rather than as speed graphics.
- **R013** Lightning zigzag blades: Blades with stepped zigzag edges read as lightning bolts; edged in a hot yellow they read as electric energy.
- **R016** Black and gold luxury: Black with a muted bronze gold and nothing else reads as premium and restrained.
- **R020** Shapes made only of dots: The hero shapes have no outline and no fill; they exist only as halftone dot clusters, which reads as print, pop and speed.
- **R022** Lightning zigzag blades: Blades with stepped zigzag edges read as lightning; in greys they read as dark, controlled energy.
- **R049** Illustrated theme motif: A figurative scene (wave, wheel) replaces abstract shapes, giving the kit a clear theme.
- **R054** Engraved ornament: Flat-colour leaves with black hatching on their shaded side imitate metal engraving or tattoo line work, giving depth without gradients.
- **R058** Edge-strike lightning: Lightning bolts root at the outer edges and strike inward, framing the chest instead of crossing it.
- **R061** Edge-strike lightning: Lightning enters from the hem and exits at a corner, so it frames rather than crosses the chest.
- **R062** Two-colour flat cut: The whole design is one accent colour cut into angular pieces on a dark base; no texture, no gradients.
- **R063** Two-colour flat cut: The hero is one flat colour with no internal shading; the cut shapes carry everything.
- **R066** Smooth tribal arcs: Tribal-style curling arcs with smooth, organic edges instead of sharp blades.
- **R068** Smooth tribal arcs: Tribal flame blades with smooth curves and needle tips.
- **R074** Pale monochrome camo field: Two close greys on white build a camo field with a very small value range, so the jersey reads as textured white rather than as grey.
- **R080** Glossy paint drip: A paint or icing drip falls from the collar, with flat white highlights for gloss and round bulbs at every tip.
- **R081** Street graffiti glyph field: Angular hooks, zigzags and chevrons packed with even gaps cover the panel like a tagged wall.
- **R082** Art Deco line work: Stepped chevrons, converging rays, cap bars and a central medallion built only from straight grey lines give a 1920s deco look.
- **R092** Flat cartoon flames: Fire is drawn as one flat colour with hooked tongues and negative white tongues inside, with no shading.
- **R094** Flat untextured sweep: No textures at all: smooth flat bands carry the design, which reads clean and calm.
- **R096** Cultural textile ornament: Batik flowers, fronds and waves give the jersey a regional textile identity rather than a sports-graphic one.
- **R104** Greyscale street-art: Only black, white and greys, with graffiti cells, specks and dots, for a raw urban identity that takes any team colour as a later accent.
- **R111** Distressed heritage stripes: Classic vertical stripes are worn with grunge, giving a heritage base a raw, modern finish.
- **R114** Single-hue organic minimal: One hue in two values on white with only an organic texture gives a calm, premium look without any sharp graphics.
- **R120** Stealth monochrome value ladder: Black, two greys and light grey lines: no hue at all, so the design reads by value only and stays stealthy.
- **R121** Heritage textile ornament: Rows of triangles, dotted diamonds and leaf fronds in gold with black keylines give a crafted, heritage look.
- **R122** Aggressive blade frame on a dark textured base: Red curved blades frame a black carbon shield; the classic esports jersey structure, done with very few colours.
- **R123** Diagonal sash with a grunge corner: One crisp double pinstripe crossing the body divides a worn corner from a clean field, a heritage sash made aggressive by the wear on one side only.
- **R124** Stealth monochrome with halftone: No hue at all: value steps, a geometric halftone and wear carry the whole design.
- **R126** Aggressive blade frame on a dark textured base: Claws, hooks and needle spikes on all sides close on a black hex spine, the classic esports structure in three inks.
- **R127** Armour panels and flat colour blocking: Big straight-sided outlined plates at the shoulders read as armour over a textured body.
- **R128** Tech HUD line system: Every trace follows a 0/45/90 deg angle set with chamfered ends and rung groups, so a few white lines read as a circuit board.
- **R129** Illustrated theme motif (caution): A literal mascot head replaces abstract blades; the theme is unmistakable but the hero is a drawing our library does not hold.
- **R130** Illustrated theme motif (caution): A full-panel dragon replaces abstract blades; it gives a literal theme but leaves no calm area.
- **R130** Smooth tribal arcs and mandala hero: Every part of the dragon is drawn as smooth tribal arcs with needle tips, so the creature also reads as ornament.
- **R131** Smooth tribal arcs and mandala hero: The eagle is ornament promoted to hero: smooth arcs with needle tips, mirrored like a crest.
- **R132** Heritage textile ornament: Polynesian koru spirals carry both the hero's interior and the background, giving a regional, crafted identity.
- **R133** Illustrated creature over ornament: A detailed ink dragon is the hero, set on a faint heritage ornament ground; the creature carries the aggression while the ornament sets the culture.
- **R134** Raw grunge and street: Dry-brush strokes, torn patches and speckle carry the surface, and the hero is made from the same rough marks.
- **R135** Tech HUD line system: Bands, hairline frames, ticks and digits in one 45 deg vocabulary read as an interface or circuit board.
- **R136** Black and gold metallic premium: Gold used only as hairlines and dots on black keeps the premium feel; white flames add the energy.
- **R137** Hot-rod pinstripe flourishes: Thin curling lines that taper to points, in the manner of custom-car pinstriping, decorate the calm black field above a solid red mass.
