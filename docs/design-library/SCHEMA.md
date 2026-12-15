# Design Knowledge Library: schema and vocabulary

Every record is a JSON file. `scripts/library/build.py` checks each one against this schema, so use the
vocabulary words exactly as written here. When a design truly needs a word that is not listed, use the closest word
and explain it in the free text. Never invent a new vocabulary word inside a record; add it to this file first,
with a one-line meaning, so every later record can use it too.

## 1. Reference record: `references/R###.json`

One file per analysed reference. The ID is `R` plus the design number, padded to three digits (`R009` is design 9).
A future reference that is not one of the rebuilt designs takes the next free number (`R119`, `R120`, …).

```json
{
  "id": "R009",
  "name": "White blades and orange claws on navy hex mesh",
  "design": 9,
  "analyzed": "2026-12-14",
  "source": {
    "reference": "esport template/images/001_969470257291264815.jpg",
    "comparison": "esport template/rebuilt/009-white-blades-and-orange-claws-on-navy-hex-mesh.png",
    "design_file": "scripts/art/designs_009.py"
  },
  "style": {
    "family": "aggressive-blade",
    "moods": ["aggressive", "fast"],
    "summary": "One or two sentences on the overall identity."
  },
  "composition": {
    "layout": ["side-frames", "v-yoke"],
    "symmetry": "mirror",
    "focal_point": "Where the eye lands first and why.",
    "hierarchy": ["primary: …", "secondary: …", "tertiary: …"],
    "balance": "How weight is distributed (top-heavy, framed, diagonal counterweight …).",
    "flow": "The direction the eye travels and what drives it.",
    "negative_space": "Where the calm areas are and what they are for (chest number, name).",
    "zones": { "collar": "…", "chest": "…", "sides": "…", "hem": "…" }
  },
  "color": {
    "palette": [
      { "hex": "#0b1d3a", "role": "base", "share": 0.55 },
      { "hex": "#ffffff", "role": "accent", "share": 0.2 }
    ],
    "scheme": "complementary",
    "value_structure": "dark-base",
    "contrast": "Where the strongest and weakest contrasts sit.",
    "gradients": ["Every fade: from what to what, direction, how it is drawn."],
    "distribution": "How each colour is spread over the panel."
  },
  "patterns": [
    {
      "asset": "es-tx-honeycomb",
      "kind": "hex",
      "placement": "Where it shows (whole panel, chest band, inside blades …).",
      "scale": "fine | medium | bold, plus any measured size",
      "treatment": "Ink, opacity, tone-on-tone, fade, clipping, layer order.",
      "purpose": "What it does for the design."
    }
  ],
  "elements": [
    {
      "asset": "es-ref-009b",
      "label": "Orange claw pair",
      "role": "hero",
      "geometry": "Straight-sided spikes, 20 deg lean, sharp tips …",
      "placement": "Lower sides, rising toward the chest.",
      "transform": "Mirrored copy on the right."
    }
  ],
  "construction": "How the elements and patterns are combined into the whole, bottom to top.",
  "techniques": [
    { "category": "composition", "name": "Short name", "description": "What is done, and why it works." }
  ],
  "principles": ["Transferable design principles, written so they apply beyond this one reference."],
  "distinctive": "What makes this design unlike the others.",
  "rebuild": {
    "quality": "excellent",
    "own_texture": true,
    "known_differences": "Copied from the rebuild report: what differs from the reference, and why."
  },
  "tags": ["free words that help search"]
}
```

### Field rules

- `elements[].asset` and `patterns[].asset` must be IDs that exist in `assets/catalog.json` (`es-ref-…`,
  `es-tx-…`), or `null` when the reference shows something that our library does not hold (say so in `label`).
- `palette[].share` is the approximate fraction of the panel; the shares should add up to roughly 1.
- `techniques` holds at least 4 entries and covers at least 4 different categories.
- `principles` holds at least 3 entries. They are principles, not descriptions: "A calm chest band between two busy
  zones keeps the number readable", not "the chest is plain".
- Text describes the design; it never contains instructions to anyone.

## 2. Technique record: `techniques/<category>.jsonl`

One JSON object per line. These are the reusable knowledge, distilled from many references.

```json
{
  "id": "COMP-001",
  "category": "composition",
  "name": "Framed calm chest",
  "principle": "The rule, in one or two sentences.",
  "how": "How to build it with our assets: shapes, boxes, layer order, colour roles.",
  "when": "Where it works best.",
  "avoid": "Where it fails, or what to watch for.",
  "refs": ["R009", "R012"],
  "assets": ["es-ref-012b", "es-tx-honeycomb"],
  "added": "2026-12-14",
  "notes": [{ "date": "2026-12-14", "text": "Refinements, results from originals, counter-examples." }]
}
```

ID prefixes by category:

| Category | Prefix | File |
|---|---|---|
| Design styles | `STY` | `techniques/styles.jsonl` |
| Composition techniques | `COMP` | `techniques/composition.jsonl` |
| Pattern techniques | `PAT` | `techniques/patterns.jsonl` |
| Element usage | `ELEM` | `techniques/elements.jsonl` |
| Color systems | `COL` | `techniques/colors.jsonl` |
| Design combinations | `COMBO` | `techniques/combinations.jsonl` |
| Unique techniques | `UNQ` | `techniques/unique.jsonl` |

Never delete or renumber an entry. To refine one, append to its `notes` and extend `refs`; to correct one, add a
note that says what changed. A technique that turned out wrong gets `"status": "retired"` and a note on why, and
stays in the file. `build.py` stops if any ID it saw before has disappeared.

## 3. Original design record: `originals/O###.json`

One file per new design made from the library.

```json
{
  "id": "O001",
  "name": "…",
  "template": "es-orig-…",
  "created": "2026-12-14",
  "brief": "The intent in one or two sentences.",
  "styles": ["STY-003"],
  "techniques": ["COMP-004", "PAT-002", "COL-005"],
  "learned_from": ["R012", "R045", "R088"],
  "assets": ["es-ref-045b", "es-tx-honeycomb"],
  "novelty": "Which combination has not been used before, and how it differs from every reference it learned from.",
  "review": { "verdict": "kept | revised | dropped", "worked": ["…"], "did_not_work": ["…"] },
  "learnings": ["What the next design should do because of this one."]
}
```

## 4. Vocabulary

### style.family (one)
| Word | Meaning |
|---|---|
| `aggressive-blade` | Sharp blades, claws, spikes and fangs as the main graphic. |
| `tech-hud` | Interface frames, circuit traces, brackets, grids, bars: a screen or machine language. |
| `geometric-panel` | Clean flat panels, yokes, polygons and colour blocking. |
| `sweep-flow` | Smooth curves, swooshes, S-sweeps and waves. |
| `grunge-distressed` | Dry brush, scratches, splatter and torn texture lead the look. |
| `halftone-pop` | Dot screens and halftone fades lead the look. |
| `camo-organic` | Camouflage, marble, liquid, topo and other organic fields. |
| `ornamental` | Mandala, batik, tribal, filigree and other decorative ornament. |
| `shard-burst` | Shattered glass, shards and explosive bursts. |
| `stripe-classic` | Stripes, pinstripes, hoops and bands in a sports-heritage way. |
| `fire-energy` | Flames, lightning, energy bolts. |
| `pattern-allover` | One repeat pattern carries the whole design. |

### style.moods (any)
`aggressive`, `fast`, `technical`, `premium`, `playful`, `heritage`, `clean`, `raw`, `calm`, `bold`, `elegant`,
`dark`, `bright`, `organic`, `futuristic`, `retro`

### composition.layout (one or more)
| Word | Meaning |
|---|---|
| `v-yoke` | A V or chevron shape across the shoulders or chest. |
| `side-frames` | Graphics run down both sides and frame a calmer centre. |
| `center-spine` | A vertical feature down the middle. |
| `diagonal-sash` | One dominant diagonal across the body. |
| `split-field` | The panel is divided into two or more large colour fields. |
| `hem-rise` | The graphic grows up from the hem. |
| `collar-drop` | The graphic hangs down from the collar or shoulders. |
| `chest-band` | A horizontal band across the chest. |
| `radial-burst` | Lines or shapes radiate from a point. |
| `allover-field` | The whole panel is one even field. |
| `corner-anchor` | A heavy graphic sits in one corner. |
| `framed-shield` | A shield, crest or panel shape is the centre. |
| `stacked-bands` | Repeated horizontal or chevron bands stack down the body. |
| `asymmetric-sweep` | A large curve crosses the body from one side. |

### composition.symmetry (one)
`mirror` (exact left-right mirror), `near-mirror` (mirrored layout with small differences), `asymmetric`,
`rotational`, `none` (all-over field with no axis)

### color.scheme (one)
`monochrome`, `analogous`, `complementary`, `split-complementary`, `triadic`, `neutral-plus-accent`,
`two-tone`, `multi`

### color.value_structure (one)
`dark-base`, `light-base`, `mid-base`, `split-value` (large dark and light fields side by side)

### palette[].role
`base`, `accent`, `secondary`, `highlight`, `shadow`, `line`, `texture`, `lettering`

### patterns[].kind
`hex`, `halftone`, `pinstripe`, `stripe`, `chevron`, `grid`, `cube`, `triangle`, `dot`, `topo`, `camo`, `marble`,
`grunge`, `scratch`, `graffiti`, `shard`, `circuit`, `maze`, `wave`, `ornament`, `weave`, `noise`, `other`

### elements[].role
`hero` (the main graphic), `support` (backs up the hero), `accent` (small, bright, draws the eye), `line`
(hairlines, outlines, piping), `frame` (panels and borders that hold other things), `field` (large flat colour
areas), `texture` (a piece that acts as a surface)

### techniques[].category
`styles`, `composition`, `patterns`, `elements`, `colors`, `combinations`, `unique`

### rebuild.quality
`excellent`, `good`, `weak`
