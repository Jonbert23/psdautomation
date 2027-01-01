# long-sleeve (round-neck long-sleeve jersey)

Builds `desktop/public/models/long-sleeve.glb` from the decoded Tripo parts.

    PY=~/.agents/skills/image-to-svg/.venv/bin/python
    $PY -I build_long_sleeve.py <work dir with decoded parts> <preset dir> desktop/public/models/long-sleeve.glb
    $PY -I ../thumb.py desktop/public/models/long-sleeve.glb desktop/public/models/thumbs/long-sleeve.png

Uses `../tee/glb.py` and `../tee/load.py` (read-only) and `uvsolve.py` (this folder). Layout: "Women V-Neck Long Sleeve".
A build takes about 12-15 minutes (SLIM solves for 4 panels).

- Meshes: front_body, back_body, left_sleeve (+X), right_sleeve (-X), collar. Inside layers carry `_INSIDE`.
- Side panels are not separate meshes: the front/back split is the side-panel/back stitch line (polynomial fit,
  z ~ 0); there is no real side seam under the arm, so the panels belong to front_body.
- The pattern's V neckline is mapped onto the model's round neck edge (owner decision).
- Underarm seam: one Dijkstra path along the phi = 0 line from the cuff edge to the armhole (it bridges the gaps in
  the armpit crease), opened on the outside AND on the lining, so each sleeve layer is a disk.
- UV of every panel (round 2): `uvsolve.solve_cs`
  1. Tripo's welded walls leave small tunnels (handles) and holes in each panel. Holes get virtual fans; the faces
     that cut the tunnels are found by growing a disk face by face (they go to the lining label).
  2. The disk border goes on a circle at the angles of the pattern-outline targets; a clamped-cotan Tutte map onto
     that circle cannot fold.
  3. SLIM (symmetric Dirichlet) with springs pulling the outline points onto the pattern outline; every step stops
     before a face turns over, so the map stays fold-free; then a snap moves outline points onto their target where
     that is safe, and the tee's 3D refit (h 0.008) runs with fold rejection.
  4. If the outline is still off (mean > 0.5 px) a few faces block every SLIM step: SLIM runs again and lets the
     blocking faces go (at most 15, then as many as needed); a local untangle then re-folds what it can.
- The outline is pinned INSET (3) px inside the pattern's alpha edge, so texture filtering never shows the canvas
  outside the piece at a seam.
- Cuff rows (as the tee's SLEEVE_V=cuff): below 10 cm from the cuff the pattern rows follow the cuff at one px/m
  scale all round (geodesic distance), blended into the solved map up to 24 cm; moves that would fold are dropped.
- Lining UVs are copied from the nearest outside point per seam side. At write time any face spanning more than 30% of
  the canvas (a lining corner next to the underarm seam, a tunnel-strip or island point) gets, for each odd corner, a
  copy of the nearest outside point whose UV agrees with the cloth around the face.
- Collar: constant geodesic width from the top fold (COLLAR_W_OUT 0.038 m, COLLAR_W_IN 0.048 m).

Env switches (debug): DEBUG_SIDES, DEBUG_LABELS, COLLAR_DBG, SOLVER=harmonic (old linear map), SLIM_IT (default 150),
DUMP=<dir> (save each panel's solver input; DUMP_ONLY=1 stops after dumping), INSET, CUFF_ROWS=0, CUFF_G0/G1,
RELTRIG / RELEASE / RELMAX (uvsolve release pass).

## Straight print map (2026-12-31, the installed build)

The solved map above bent straight lines: the V neckline was forced onto the round neck (a peak on the chest), and the
blended cuff rows were ragged. `straight_uv.py` replaces the UVs of the built GLB, without any Tripo inputs:

    git show 8196c93:public/models/long-sleeve.glb > /tmp/first.glb     # the model as first built
    $PY straight_uv.py /tmp/first.glb <preset dir> desktop/public/models/long-sleeve.glb

- Rows are level heights on the body and rings round the arm; columns are distances round the smoothed body. Nothing
  depends on the mesh or its folds. It also gives stray faces back to their part, fills pinholes and smooths the seams.
- Check with stripes, a grid and one flat colour per part in the app's own 3D panel, from all four sides.

## Last step: smooth folds and sewn hems (2027-01-01, the installed build)

The model before this step is kept as `../sources/long-sleeve.glb`. Always start from that file, never from the installed one:

    cd ../collars && $PY neck.py whole ../sources/long-sleeve.glb ../../../public/models/long-sleeve.glb

The side panel stitch lines on the front are smoothed away with the folds. What it does is in `../collars/README.md` ("Shirts with their own collar").
