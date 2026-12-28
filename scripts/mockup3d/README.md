# 3D mockup models

Turns a raw AI-generated shirt model (Tripo GLB: one mesh, millions of triangles, jumbled UV islands) into an
app-ready GLB with one mesh per garment part and a UV map per part, so each part's design canvas can be painted
onto it live.

Output: `public/models/quarter-zip-shirt.glb` (from "blue striped shirt 3d model.glb").

| Mesh | Layout part | UV map |
|---|---|---|
| `front_body` | Front body | planar, seen from the front |
| `back_body` | Back body | planar, seen from behind (designs read left to right) |
| `left_sleeve` | Left sleeve (wearer's left, +X) | sewn sleeve: armhole = top edge (cap shape), cuff = bottom, underarm seam = left/right edges, seen from outside. Use `RepeatWrapping` on U. |
| `right_sleeve` | Right sleeve (-X) | same |
| `collar` | (trim colour) | unrolled from the right front edge round the back to the left front edge |

Y is up, the front faces +Z, units are metres (0.75 m tall). UV (0,0) is the top-left of the canvas, so in
three.js set `texture.flipY = false`. Each mesh holds the outside and the lining of the cloth shell; both take
the design, like sublimated fabric. The GLB's `extras.shuzee` repeats this.

## Rebuilding (Python with numpy, scipy, Pillow; run with `-I`)

```
PY=~/.agents/skills/image-to-svg/.venv/bin/python
mkdir work
$PY -I load.py . "<source>.glb" work        # unpack positions/normals/uv/indices + base colour
$PY -I weld.py work                         # weld UV-split vertices
$PY -I segment.py . work                    # part labels (rules.py) + the side-seam table
$PY -I build.py . work out.glb 0.001 6      # reduce (1 mm cells), smooth, cut at seams, UVs, write
```

`rules.py` holds the seam measurements for this model (armhole curve, neckline plane, shoulder ridge). A
different model needs them re-measured: render it (`view.py`), zoom into the armhole and neck, and update the
numbers.
