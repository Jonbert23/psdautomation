# Raglan tee mockup model

`build_raglan.py` turns the Tripo part-split raglan T-shirt into `public/models/raglan-tee.glb`, mapped to the layout
"Men R-Neck Cupsleeve Raglan T-shirt". It reuses `../tee/glb.py` and `../tee/load.py` (not edited).

    PY=~/.agents/skills/image-to-svg/.venv/bin/python
    $PY -I build_raglan.py <decoded Tripo dir> <preset png dir> desktop/public/models/raglan-tee.glb
    $PY -I ../thumb.py desktop/public/models/raglan-tee.glb desktop/public/models/thumbs/raglan-tee.png

Meshes: front_body, back_body, left_sleeve (-X: the layout's Left sleeve piece fits this arm, long back raglan at image-left), right_sleeve (+X), collar (rib, both walls).
Each body/sleeve mesh holds its outside, its inside layer (`_INSIDE` = 1, UV copied from the nearest outside point)
and, for the bodies, the folded hem band (UV mirrored at the hem line). UV (0,0) = top-left of the part PNG.

Steps (see the docstring): weld + fix winding to Tripo's normals; outside/lining by partner wall and distance from a
body/arm skeleton, islands relabelled; Tripo labels; side seams on the crease; raglan seams on smooth fitted curves
with an along-cloth underarm path; hem and collar re-cut on Fourier curves; stray pieces relabelled; sleeves opened
along the underarm; harmonic maps with pinned pattern edges + 3D fit (h 0.008), no graph smoothing.

Debug env: STOP_AFTER=labels (label GLB), LOOPDBG, RUNDBG, OPENDBG; tune RAG_*, HEM_K, COLLAR_K, COLLAR_W_OUT/IN, UV_FIT.

Round 2 (2026-12-28): pinned outlines inset 3.5 px inside the alpha plus a final snap of any stray UV (magenta-outside
test clean); sleeves = Coons patch with a real-distance-from-the-cuff height (tee's SLEEVE_V=cuff rule) on a mean-value
harmonic u, then fit3d with fold-aware neighbours and flip rejection, then untangle; back raglans = front fit's shape
with a fitted offset (RAG_BACK_PRIOR); partner wall must lie behind the cloth; seam ears peeled; panel holes closed
for the solve; sleeve lining sides flooded from the cut, seam points pinned. Debug: FLIPDBG, UNTANGLE=0, HARM_W=cot.

Round 3 (2026-12-28): the black wedges beside the back neck were sleeve cloth squeezed into the pattern's edge (the
Coons height came from distance-to-the-top, which flattens where both raglans and the neck close round the cap), not
collar faces (collar label checked: only the rib, radius <= 10.6 cm round the neck). Fix: s = q + (a-1)(q - 3q^3 + 2q^4)
(slope a at the cuff, slope 1 at the top, SLEEVE_AMAX 1.6), q smoothed (SLEEVE_SMOOTH 60 sweeps), and the Coons map
hands over to the plain fold-free harmonic map between q 0.12 and 0.45 (SLEEVE_BLEND0/1), which also takes the waves
out of the cap stripes. Hem: the outside panel now runs down to 3 mm above the bottom fold (HEM_LINE_OUT, like the
tee's hem line), so the pattern edge sits in the fold instead of on the band's stitch line. Topology tools added but off
by default, because each made the sleeves worse on this mesh: CLEAN=1 (fan-fill holes, cut handles found by non-disk
balls), OPEN_K/OPEN_LABELS (label opening of the underarm shreds), COLLAPSE=1 (collapse sub-0.01 mm edges). The
build prints the panel topology (euler, holes, handles) for each run.

Known limits: Tripo's mesh has small tunnels through the cloth (welded shell genus ~57, not 3); they leave a few holes
in the panels and most of the remaining turned faces (bodies 0.62 % front / 1.90 % back, at the underarm raglans;
sleeves 0.30 / 0.76 %). The hem band's UV is mirrored on purpose. ~414k faces, 11.9 MB.
Panel topology (euler, holes, handles): front -5/4/1, back -5/2/2, -X sleeve -4/3/1, +X sleeve -11/6/3.

## Round 4 (2027-01-01): clean seams and straight lines

`straight_uv.py` works on the finished model, so it needs no Tripo export. Run it on the round 3 file, never on its own output:

    git show <commit with the round 3 model>:./public/models/raglan-tee.glb > old.glb
    $PY straight_uv.py old.glb <preset png dir> public/models/raglan-tee.glb

It splits triangles exactly along smooth curves, so seams have no steps:
- Raglan seams: one curve per side, measured across the cloth; in the armpit the seam runs in the crease. The old seam's ridge and the shoulder folds under the front seam are evened out (up to 6 mm).
- Collar: cut on its own crease, so no collar colour is left on the sleeves or the front.
- Map: level rows on the body and planar cuts round the sleeves, as in `../long-sleeve/straight_uv.py`.

Check with `shot.mjs` (designs `stripe`, `grid`, `flat`). Known limits: front and back stripes at the same canvas height
meet 1.5 to 3 cm apart at the side seam, because the back pattern piece is taller; vertical lines stretch where the
front turns in beside the armpit.

The map stays 0.2% inside the canvas on every side: the outermost canvas pixels are half empty and drew a light hairline along the side seam on dark designs.

## Last step: smooth folds and sewn hems (2027-01-01, the installed build)

The model before this step is kept as `../sources/raglan-tee.glb`. Always start from that file, never from the installed one:

    cd ../collars && $PY neck.py whole ../sources/raglan-tee.glb ../../../public/models/raglan-tee.glb

The armpit seam comes down to 4 mm above the cuff here, so the sleeve is continued inside (`hems.gusset`) and the body joined to the new cuff (`hems.join_armpit`). What it does is in `../collars/README.md` ("Shirts with their own collar").
