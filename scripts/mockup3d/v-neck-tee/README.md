# V-neck tee (Tripo, part split) -> `public/models/v-neck-tee.glb`

Model id `v-neck-tee`. Source: the owner's Tripo image-to-model generation of a plain V-neck tee (parts on,
12 parts), decoded with `../tee/decode.mjs`. Layout: **Men R-Neck T-Shirt** (round-neck pattern, set-in sleeves);
the model's V neckline is pinned onto the pattern's neck curve, the V point onto its centre-front neck point.

## Rebuild

    PY=~/.agents/skills/image-to-svg/.venv/bin/python
    node ../tee/decode.mjs <tripo export>.glb work
    $PY -I build_v-neck-tee.py work "<user data>/catalog-presets/<Men R-Neck preset>" ../../../public/models/v-neck-tee.glb
    $PY -I ../thumb.py ../../../public/models/v-neck-tee.glb ../../../public/models/thumbs/v-neck-tee.png

It imports `glb.py` and `load.py` from `../tee` (read only). `STOP=fold|collar|arm|sleeve DEBUG_GLB=x.glb` writes one
mesh per label (with flat colour PNGs next to it) at that stage and exits.

## Tripo parts -> meshes

| Tripo part | Label | Mesh |
|---|---|---|
| body outside front / back | FRONT / BACK | `front_body` / `back_body` |
| body lining front / back | FRONT_IN / BACK_IN (`_INSIDE` = 1) | `front_body` / `back_body` |
| hem fold band | outer wall -> panels; turned-up wall -> HEM_F / HEM_B (mirrored print) | `front_body` / `back_body` |
| V rib collar (both walls) | COL | `collar` |
| sleeve outside / lining | SL_OUT / SL_IN (`_INSIDE` = 1 on the lining) | `left_sleeve` (+X), `right_sleeve` (-X) |
| cuff fold band | outer wall -> sleeve outside, inner wall -> sleeve lining | sleeves |

Parts are recognised by where they sit (size, centroid, normal direction), not by Tripo's numbering.

## Seams (every part edge on a stitch line of the model)

- **Folds** (collar, hem, cuff): the fold line is where the cloth faces neither of its two walls (each wall's facing
  direction is read 3-8 mm in from its seam). The hem and cuff panels end on their fold, so the pattern's bottom edge /
  sleeve hem row lands on the fold, and the turned-up wall copies the UV of the outer wall right in front of it (a mirror
  at the fold, no streaks).
- **Collar**: both seams (outside and lining) are level lines of a smooth geodesic distance (heat method) from the top
  fold. Tripo's stitch row tapers (about 40 mm-units deep at the back, 33.5 down the V sides, 30 at the point), so the
  width is a slowly varying function of the angle round the neck (median of Tripo's border distance per 5 deg,
  Gaussian-smoothed 12 deg; `COLLAR_W_OUT` / `COLLAR_W_IN` force a constant width). Near the V point the distance is
  measured to each straight fold branch extended past the tip, so the outer seam keeps a sharp mitred V instead of
  rounding off (`MITRE_R1` / `MITRE_R2`).
- **Side and shoulder seams**: each run of Tripo's front/back border is re-cut on z = polynomial(y) (side, degree 5)
  or z = polynomial(x) (shoulder, degree 3), so the cut follows the real surface over folds. Side seams then follow the
  sewn crease itself: per 6 mm band of height the sharpest cloth fold within 12 mm of the border fit is found and the
  polynomial refitted through those points (`SEAM_CREASE`; moved the seam up to 6.5 mm near the hem, where Tripo's
  border had drifted off the crease). Checked side-on against tex=0: seam on the crease to about 2 mm. The red
  slivers seen from straight behind at the waist are the front panel wrapping past the silhouette: the seam is on the
  crease there, so they stay.
- **Armholes**: upper armhole re-cut on a Fourier curve of the angle round the armhole plane (as the tee). Lower down
  Tripo's line runs over an overhanging lip at the back armhole: sleeve patches cut off by the lip-edge crease go back
  to the body, a curve-shortening flow (`BORDER_SMOOTH` 40) takes out coarse teeth, and then every armhole border run
  (outside and lining) is smoothed as a 1-D curve, Gaussian along its arclength (`SNAKE_SIGMA` 6 mm, ends eased back
  to the raw line where they meet other seams), and re-cut on the signed distance to that curve in the surface
  (tangent x normal, only on cloth facing the curve's way). One pass only: a second pass or a wider sigma fragments
  the back panel at the lip.
- **Sleeves**: opened along the underarm with a plane through the sleeve axis and the armpit (the longest zero-line
  piece within 2 cm of the armpit is kept; a 3-vertex piece nearer to it once won), then mapped with the sewn Coons
  patch (`map_sleeve_cyl`). Seam copies (+n side) sit at angle 0, originals at 2 pi (round 1 had them swapped, so seam
  faces spanned the whole pattern). The outside fit3d never mixes points whose u differs by over half the pattern.
- **Sleeve lining**: copied from the 6 nearest outside points on the same side of the opened seam (angle unwrapped
  over the lining's own opened mesh; wider same-side search near the seam); lining more than 7 mm from the outside
  (up inside the armhole) is filled by a harmonic extension; seam points pinned in its fit3d; points just outside the
  sleeve piece are pulled onto it. Faces with a u-span over 0.5: 0 on all four sleeve layers.
- **Body panels**: cotan harmonic maps (positive clamped weights) on the raw surface. Ear faces left on a concave
  pattern edge by the seam re-cuts go to the piece across the seam (`EARS`); flipped faces are repaired by moving
  their free points (best of a few candidate spots) and by local Tutte re-solves (`UNTANGLE`); fit3d (h 0.008) skips
  neighbours on the far side of a fold (normal check) and eases back any point whose fit would flip a face.
  Flips: front 271 -> 30 (0.03% of faces), back 521 -> 88 (0.12%), together under 0.003% of the panel area: all
  sub-mm slivers along the re-cut armhole seam.

## Known limits

- The pattern's U neck is pulled into a V: horizontal stripes bend up near the V point (inherent to this layout).
- Tripo modelled the sleeve underarm with almost no length (the cuff touches the body at the armpit), so the pattern's
  sleeve side edges are squeezed into the armpit. Outside it reads cleanly; looking up inside the sleeve, the lining
  shows a small compressed patch (about 1 cm) where the underarm seam meets the cuff fold.
- Face count is 429k (slightly over the ~400k guide) because the seam re-cuts split faces; file 12.5 MB.


## Straight print map and clean seams (2027-01-01, the installed build)

`../tee/straight_uv.py` replaces the map of the built GLB, without any Tripo inputs. Run it on the model as first built, never on its own output:

    git show 8196c93:./public/models/v-neck-tee.glb > old.glb
    $PY ../tee/straight_uv.py old.glb <preset png dir> public/models/v-neck-tee.glb

Rows are level heights on the body and cuts parallel to the cuff on the sleeves; logos keep their shape in the middle of
every panel; stripes meet at the side and shoulder seams; the small teeth along the seams are gone. Check with
`../shot.mjs` (designs stripe, grid, flat). Known limit: vertical lines still bend a little where a deep fold crosses them.
