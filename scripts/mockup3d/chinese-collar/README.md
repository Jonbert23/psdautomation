# Chinese collar (mandarin stand collar, short front zip)

> Replaced on 2027-01-01: the app's file is now a collar on the shared body, built by `../collars` (see its README).
> Running the steps below would overwrite it with the old full shirt.

`build_chinese_collar.py` turns the Tripo part-split model into `public/models/chinese-collar.glb`, using the "Men R-Neck T-Shirt" layout. It reuses `../tee/glb.py` and `../tee/load.py`.

```
PY=~/.agents/skills/image-to-svg/.venv/bin/python
$PY -I build_chinese_collar.py <work dir with pN_P/N/I.f64> <preset dir with front/back/left_sleeve/right_sleeve.png> public/models/chinese-collar.glb
$PY -I ../thumb.py public/models/chinese-collar.glb public/models/thumbs/chinese-collar.png
```

A build takes about 30 s. At the end it prints a quality table per piece: turned-over faces, points more than 1.5 px off the pattern piece, and faces spanning more than half the canvas in u.

## Meshes

| mesh | what it holds | UV |
|---|---|---|
| front_body | body front below the stand collar, both halves of the zip opening, front lining (`_INSIDE`=1), front half of the hem band | front.png; neck run on the pattern neck curve, zip edges down the centre line |
| back_body | back, back lining, back half of the hem band | back.png |
| left_sleeve (+X) / right_sleeve | sleeve outside, its lining, cuff band | sewn disk map (below) |
| collar | stand collar (outside, binding, inside) + zip teeth, pull, tape | angle × height (plain trim colour) |

## Seams

- **Front/back:** the side-seam groove is found by RANSAC and tracked down the side, ending at the hem-band notch. The shoulder seam comes from crease detection and is blended in above the armpit.
- **Collar/body:** Fourier K=6 fit to Tripo's own collar border. **Zip:** planar cuts at the placket edges, with a depth test for the outer layer.
- **Armholes:** Tripo's armhole border, Fourier-smoothed where the curve fits. **Hem:** Fourier K=4 cut; the UV is mirrored at the hem line.
- **Underarm:** a plane cut through the sleeve axis and the armpit. Only the stretch of the line that runs from the armhole through the cuff fold is opened. Any stretch that ends up as a closed slit is sewn shut again.

## UV method

- **Body panels:** cotan harmonic map with the edge pinned to the pattern outline, then fit3d (h 0.008).
- **Flip rejection:**
  - Faces the fit turns over go back to the harmonic solution, fading out over 2 rings.
  - Slivers within 2 rings of the panel edge are moved to their 1-ring kernel centre with a small LP. This is done on body panels only; on sleeves it roughened the cuff line.
- **Sleeve outside and lining:** each is its own disk.
  - The edge is pinned to the piece outline by arc length: armhole to the cap, underarm to the side edges, cuff fold to the hem row.
  - The lining's cuff fold takes the outside's UV.
  - The inside is a harmonic map with positive weights taken from a smoothed copy of the geometry (`SLEEVE_SMOOTH_W`, default 60). The mesh itself is not changed.
  - Holes are capped for the solve.
  - Then fit3d and flip rejection.
- **Balanced corners** (`SLEEVE_CORNER=balanced`, the default):
  - Tripo's cuff band runs up into the armpit, so the 3D underarm seam is only 6–12 mm-units long, against the piece's 540 px side edges.
  - Each side edge therefore carries on up the armhole from the armpit (173 and 183 mm-units) until its px per unit matches the cap's.
  - `=seam` keeps the strict seam-only corners, which squeeze the piece's lower corners into the armpit.
- **Off-piece points:** points the fit pushes off the piece go back to the harmonic solution. Points still more than 1.5 px outside after that (concave outline stretches) move to the nearest piece pixel. The final moves are p99 ≤ 10 px and max 14 px.
- **Shared vertices:** a vertex shared by two layers whose UVs disagree is split in the GLB.

Env knobs: `COLLAR_SEAM`, `COLLAR_K`, `COLLAR_FRONT_GAP`, `HEM_K`, `SH_BLEND`, `SEAM_BELOW_PIT`, `UV_FIT`, `SLEEVE_MAP` (disk|cyl), `SLEEVE_CORNER`, `SLEEVE_BASE`, `SLEEVE_SMOOTH_W`, `UNTANGLE` (restore|none), `NO_CLAMP`, `DEBUG_NPZ`, `QDBG`, `FLIPNPZ`.

## Known limits

- **Turned-over faces left** (front 69, back 78, sleeves about 1%):
  - They were already turned over in the harmonic map.
  - They are slivers on cut lines and the mesh's own fold-overs, almost all within 2 rings of a panel edge.
  - Each is a median 0.1–0.2 of a typical face in size.
- **Body linings** use nearest-outside copy plus fit3d, as the tee does. 2.8% / 1.1% of their faces are turned over, and up to 14 px are moved onto the piece. They are only seen through the neck and hem.
- **Underarm convergence:** the print converges mildly where the side edges meet the short underarm seam. Tripo's geometry has no real underarm there.


## Straight print map and clean seams (2027-01-01, the installed build)

`../tee/straight_uv.py` replaces the map of the built GLB, without any Tripo inputs. Run it on the model as first built, never on its own output:

    git show 8196c93:./public/models/chinese-collar.glb > old.glb
    $PY ../tee/straight_uv.py old.glb <preset png dir> public/models/chinese-collar.glb

Rows are level heights on the body and cuts parallel to the cuff on the sleeves; logos keep their shape in the middle of
every panel; stripes meet at the side and shoulder seams; the small teeth along the seams are gone. Check with
`../shot.mjs` (designs stripe, grid, flat). Known limit: vertical lines still bend a little where a deep fold crosses them.
