# Design Knowledge Library

What this library is: the design knowledge learned from every jersey reference we have rebuilt, organised so that new,
original designs can be made from our own assets. It grows with every new reference and every new design, and it never
loses what it already knows.

**Sources.** Only the references we rebuilt by measurement (designs 2–118, see `INDEX.md`) and the designs made from
the library. The older Pinterest research in `docs/esports-kb` and `docs/sublimation-kb` is not used: the owner judged
the designs made from it a failure.

## What is where

| File | What it holds | Edited by hand? |
|---|---|---|
| `SCHEMA.md` | The record formats and the fixed vocabulary. | Yes, to add a word. |
| `references/R###.json` | One analysis per reference: style, composition, colour, patterns, elements, construction, techniques, principles. | Yes |
| `techniques/<category>.jsonl` | The distilled, reusable techniques in seven categories. | Yes, append only |
| `originals/O###.json` | One record per original design: what it learned from, what it tried, what worked. | Yes |
| `assets/catalog.json`, `ASSETS.md` | Every shape and pattern we own: the only materials a design may use. | No (generated) |
| `INDEX.md` | All references in one table, plus how often each style, layout and scheme appears. | No (generated) |
| `01-design-styles.md` … `07-unique-techniques.md` | The seven categories as readable documents, with the evidence from references. | No (generated) |
| `ORIGINALS.md`, `library.json` | Originals as a document; everything as one JSON file. | No (generated) |

Build and check everything with:

```
cd desktop && ~/.agents/skills/image-to-svg/.venv/bin/python -I scripts/library/build.py          # check + write
cd desktop && ~/.agents/skills/image-to-svg/.venv/bin/python -I scripts/library/build.py --check  # check only
```

The build refuses to write when a record breaks the schema, names an asset we do not own, or when any ID it has seen
before has disappeared (`.known-ids`).

## Adding a new reference

1. Rebuild it as usual (`scripts/art/designs_NNN.py`, measured, own textures), so its shapes and patterns join the
   asset library.
2. Run the library build once, so the catalogue lists the new assets.
3. Write `references/R###.json` (next free number) following `SCHEMA.md`. Reuse existing technique names when the idea
   is the same.
4. Fold what it taught into `techniques/`: extend `refs` and add a dated note to the techniques it confirms or
   refines; add a new technique only for a genuinely new idea. Never delete or renumber.
5. Run the build.

## Studying every uploaded design (EPS or SVG)

Every design uploaded on the Import designs page is studied and added here; nothing uploaded is left unlearned.

1. **Name.** The app names each upload after its style when it is imported (`shared/vectorImport/styleName.ts`:
   main colour, accent and motif, e.g. "Charcoal and Yellow Grunge Shards"). When studying, check the name against
   the artwork; to change it, close the app and run `uploads.py rename ID NAME`.
2. **List.** `python -I scripts/library/uploads.py` shows the uploads no reference covers yet (it reads the app's
   `imported-library.json`; `--file PATH` reads one copied from another computer).
3. **Look.** `uploads.py study ID OUTDIR` renders the front, back and full artwork at true proportions and prints the
   layers, colours and palette shares. Zoom into the details before writing anything.
4. **Record.** Write `references/R###.json` (next free number) with `source.upload` set to the upload's id, so the
   list marks it studied. Upload pieces are not catalogue assets: use `null` assets and say so in the label.
5. **Fold in** the lessons as notes on the techniques they confirm; add a technique only for a new idea. Run the build.

## Making an original design

1. **Review.** Read `INDEX.md` and the seven category documents. Read `ORIGINALS.md` for what earlier originals
   learned.
2. **Choose.** Pick one style (STY) and the techniques that fit it: one composition, one or two pattern techniques,
   one colour system, and at most one unique technique as the memorable idea.
3. **Find a new combination.** Check `ORIGINALS.md` and the references: the combination of hero element, layout,
   pattern placement and colour system must not match any reference or earlier original. Learn from three or more
   references; never rebuild one.
4. **Compose from our assets only.** Use shapes and patterns from `ASSETS.md` (and `rect`/`ellipse`). Allowed:
   move, scale, rotate, mirror, recolour, crop by box, combine, layer, repeat. Not allowed: new artwork, stock
   graphics, traced or copied marks.
5. **Check quality.** Clean edges, even lines, seamless pattern joins, a calm area for the name and number, no piece
   cut awkwardly by the panel edge. Look at it in the app at full size and zoomed in.
6. **Record.** Write `originals/O###.json`: techniques, references learned from, assets, what is new, what worked and
   what did not. Add the lessons as notes on the techniques used. Run the build.

## Design language, in short

These are the rules every original follows. They are distilled from the references and refined by the originals;
the full reasoning is in the category documents.

- Keep the chest readable: the number and the name need strong value contrast. Calm means the number reads, not
  that the body is empty.
- Richly styled, never sparse (owner's standard, 2026-12-15): a big hero, a thin line frame in the design's own
  language, transition detail where hero meets chest, an all-over faint texture, and small accents. Every layer
  still earns its place and serves one clear hero.
- Texture is tone-on-tone and subordinate; it never fights the hero for attention.
- Mirror by default; break symmetry on purpose and only with a strong counterweight.
- Value structure first, hue second: decide which areas are dark and light before picking colours.
- Design for the garment, not the rectangle: below the armholes only about x 0.14–0.86 of the panel shows, and the
  back number reaches y 0.62. Check every original in the app, front and back.
- Never keep two pieces of one reference in their original relationship; that rebuilds the reference.
