# Polo shirt (Tripo, part split) -> `public/models/polo.glb`

> Replaced on 2027-01-01: the app's file is now a collar on the shared body, built by `../collars` (see its README).
> Running the steps below would overwrite it with the old full shirt.

Layout: **Men R-Neck T-Shirt** (front / back / left_sleeve / right_sleeve pattern PNGs). Same pipeline as
`../tee/build_tee.py` (v2 path); this README lists only what is polo-specific.

    PY=~/.agents/skills/image-to-svg/.venv/bin/python
    node ../tee/decode.mjs <tripo export>.glb work           # meshopt -> raw arrays
    $PY -I build_polo.py work <preset dir> ../../../public/models/polo.glb
    $PY -I ../thumb.py ../../../public/models/polo.glb ../../../public/models/thumbs/polo.png

Meshes: `front_body`, `back_body`, `left_sleeve` (+X), `right_sleeve` (-X), `collar` (collar + stand + all 3 buttons).
Lining marked with `_INSIDE`. UV (0,0) = top-left of the part's PNG, flipY false.

## Tripo parts -> meshes (sorted by position, not by number)
| Tripo part | goes to |
|---|---|
| front body (outside + lining + hem fold) | front_body |
| outer placket flap | front_body (fabric); its two fused buttons are cut out on a circle (`BTN_R` 8.8 mm) -> collar |
| back body, back yoke outside, back yoke lining | back_body (the yoke is not in the layout) |
| fold-down collar (top, under collar, stand, top button) | collar |
| sleeve outside / lining / cuff band, per side | that sleeve (cuff band printed, mapped down to the cuff fold) |

## Seams
- **Side and shoulder seams**: Tripo's front/back split already sits on the sewn join (checked against the side-seam
  crease: within ~3 mm). Re-cut on smooth curves (side z = cubic(y), shoulder z = cubic(x)) where the curve fits
  (`SEAM_TOL` 3 mm).
- **Outside vs lining**: above the hem each body piece is two separate sheets (outer = further from the axis); the
  front's sheets join round the placket slit, so the placket box is decided by a ray test along -z.
- **Hem**: the bottom isn't level (front ~5 cm lower than the back). The fold is cut `HEM_LINE` 3 mm above the bottom
  edge measured per angle (Fourier fit), so the outside print reaches the hem edge; the turned-up band mirrors it.
- **Collar**: both borders (leaf edge on the outside, neck seam inside) re-cut on a Fourier curve of the angle round
  the neck where it fits; the front window (+-20 deg, stand ends meeting at the placket) uses a quadratic per half.
- **Armholes**: Tripo's armhole seam, upper part (down to 5 cm below the armhole centre, `ARM_LOW` 0.05) re-cut on a
  smooth curve where it fits (`ARM_FIT_TOL` 6 mm, so the +X back armhole has no notch); the underarm keeps Tripo's line.

## Placket
The outside cloth folds into the placket slit. Hidden slit cloth (not front-visible) is left out of the harmonic
solve, and over the placket the UV is a smooth function of (x, y) fitted to the visible cloth around it (`PK_BLEND`
2 cm), so a design runs straight across the flap edge. The free cloth at the very top of the placket (between the
stand's ends) gets the same fit; near the collar each column is squeezed so the fitted collar border lands on the
pattern's neck curve (`NECK_INSET` 6 px, over `NECK_BAND` 120 px), so the print under the collar's V continues onto
the neck area instead of being clamped to the edge.

## Edges stay inside the piece (round 2)
- Pinned panel outlines sit `EDGE_INSET` 3 px inside the pattern; the neck run `NECK_EDGE_INSET` 10 px (under the
  collar, seen at grazing angles, where texture mipmaps reach further). Sleeve Coons boundary uses the 3 px inset too.
- Lining UVs are snapped `LINING_INSET` 8 px inside; outer UVs past the edge go 3 px inside. Faces whose corners are
  in the piece but whose edges bridge a concave bit of the outline (cuff corner, neck curve) are pulled further in.
- Checked with a texture that is bright magenta outside each piece: no magenta in the offline renders or in three.js.

## Sleeves (round 2)
- Underarm seam fix: the seam copies belong to the +n side (phi just above 0); they were given u = 1, so every face
  along the underarm seam spanned the whole pattern width (a squeezed streak). The tee script has the same line
  (`phi[cp] = 2 * np.pi; phi[og] = 0`) and its GLB shows the same ~150-210 seam-spanning faces per sleeve.
- Coons values are kept on the sleeve edges and on the lower sleeve (`SLEEVE_HARM_FROM` 0.45, cuff side); the part
  near the armhole is re-solved as a harmonic map (positive cotan weights), then fit3d with flip rejection.
  Sleeve flips 666 -> ~180, faces with anisotropy > 3: 3300 -> ~1800, p99 anisotropy 90 -> 17. `SLEEVE_HARM=0` = old.
- Sleeve lining fit3d keeps the seam points pinned, so lining faces don't straddle the seam either.

Env flags: `PLACKET_FIX=0`, `PLACKET_HIDE=0`, `STOP=labels|fb|collar DUMP=x.npz` (stop and dump labels),
`DUMPF=x.npz` (dump everything before writing), the inset/sleeve flags above, plus the tee's `UV_FIT`, `ARM_SMOOTH`, `ARM_FIT_TOL`, `SLEEVE_V`.


## Straight print map and clean seams (2027-01-01, the installed build)

`../tee/straight_uv.py` replaces the map of the built GLB, without any Tripo inputs. Run it on the model as first built, never on its own output:

    git show 8196c93:./public/models/polo.glb > old.glb
    $PY open_collar.py old.glb open.glb                      # the open collar, see below
    $PY ../tee/straight_uv.py open.glb <preset png dir> public/models/polo.glb lip
    $PY -I ../thumb.py public/models/polo.glb public/models/thumbs/polo.png

Rows are level heights on the body and cuts parallel to the cuff on the sleeves; logos keep their shape in the middle of
every panel; stripes meet at the side and shoulder seams; the small teeth along the seams are gone. Check with
`../shot.mjs` (designs stripe, grid, flat). Known limit: vertical lines still bend a little where a deep fold crosses them.

## Open collar (2027-01-01, from the owner's photo)

`open_collar.py` cuts the closed collar and placket out of the built GLB and lays new smooth pieces on the shirt: stand,
fold and leaves as one surface over three curves (neck seam, fold, leaf edge), and two placket strips that fall apart in
a V. These are in `collar`, so they take the collar colour. The two buttons and the stitching are in a sixth mesh,
`buttons`, which no layout part paints, so it stays white. All sizes are the constants at the top of the script.

The joint (owner: the collar tip must land on the strip's inner top corner, no strip edge showing between them): the stand runs behind the strip, the fold closes over the strip's top edge and the leaf comes down in front of it (`GRIP`). The
cloth stays closed under the strips up to `SLIT`, so nothing shows through from behind. Zoom in on it from TopBack too.
