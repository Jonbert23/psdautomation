# Magnific → Asset review

Turns Magnific vector SVGs (`images_generate_svg`, 375 credits each) into library assets in Admin > Asset review.

1. Write `spec.json`: `[{id, kind: element|pattern|background, label, group, madeFor: [...], note, url, size?}]`
   (`size` = pattern motif size in its tile, default 0.46).
2. `~/.agents/skills/image-to-svg/.venv/bin/python -I batch.py spec.json WORKDIR`
   - downloads into WORKDIR/dl;
   - renders each SVG exactly in headless Chrome (`render.mjs`, which needs the jersey-originals `cdp.mjs`);
   - `flatten.py` re-fits the ink as one smooth, even-odd colour and crops it tight;
   - `tile.py` turns pattern motifs into seamless half-drop tiles;
   - writes WORKDIR/items.json and report.json. The pixel check ignores a 1 px edge band; it passes under 1%.
3. `python -I ../review.py submit WORKDIR/items.json --id bYYYYMMDD-mN --title "…"`

Flattening merges Magnific's stacked white cut-outs exactly, because it works from the render, and needs no extra packages.
