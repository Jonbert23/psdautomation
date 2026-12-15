# Art checks

Run these after any change to the drawings or to `vectorkit.py`, using the image-to-svg venv python
(`~/.agents/skills/image-to-svg/.venv/bin/python -I`). The last argument of each script is this folder, so it can
import `wobble_lib`.

- `fidelity.py ART.ts OUT.json <this dir> N [ids]` compares every vector against its drawing (run it from
  `scripts/art/`). Aim for a median mean-distance of about 0.3 px. Pass ids to also write overlays to
  `<this dir>/cmp/fid_<id>.png`.
- `sheetw.py ART.ts OUT.png id,id,... <this dir>` renders large zooms. Look at thin lines here before saying done.
- `grid.py ART.ts OUT.png ids CELL <this dir>` renders a grid. `tiles.py ART.ts OUT.png <this dir>` renders the patterns.
- `wobble.py ART.ts OUT.json` ranks pieces by curvature roughness. High scores are mostly intentional brush or camo
  art; check them by eye.
- `ba.py OLD.ts NEW.ts OUT.png ids <this dir>` renders before/after.

All renders use the non-zero fill rule, like the app's canvas.
