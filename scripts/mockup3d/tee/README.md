# Crew-neck tee (Tripo, part split) -> `public/models/crew-neck-tee.glb`

v1 notes first; the current model (v2) is described at the end.

Source: Tripo text-to-model (HD v3.5, untextured, `generate_parts` balanced), model id
`01a2baf4-6137-74a7-b2df-86cb4bb015c7` in the owner's Tripo account. Tripo returns 6 parts: body outside,
body lining, two sleeves (outside + lining folded at the cuff), hem band, collar.

The build pins every panel to the **Men R-Neck T-Shirt** layout's pattern pieces (its preset PNGs), so a design on
that layout's canvas lands on the shirt where it is on the canvas:

| Mesh | Layout part | How its UV is made |
|---|---|---|
| `front_body` | Front body | harmonic map; neckline, shoulders, armholes, side seams and hem pinned to `front.png`'s outline |
| `back_body` | Back body | same, `back.png`, seen from behind |
| `left_sleeve` (+X, wearer's left) | Left sleeve | opened along the underarm; armhole -> cap curve, cuff -> bottom edge, seen from outside |
| `right_sleeve` (-X) | Right sleeve | same with `right_sleeve.png` |
| `collar` | trim | u round the neck (seam at the back), v top to bottom |

The lining and the hem band take the UV of the nearest outside points, so the inside shows the same design.
UV (0,0) is the canvas's top-left: in three.js use `texture.flipY = false`. Units metres, Y up, front +Z, 0.75 m tall.

## Rebuild

```
PY=~/.agents/skills/image-to-svg/.venv/bin/python
mkdir -p work
node decode.mjs <tripo export>.glb work                     # meshopt + quantization -> raw arrays
$PY -I build_tee.py work "<garment-customizer>/catalog-presets/prf_mxif75nu_7ewe27" out.glb
```

Env flags: `SMOOTH_POS=n` (Taubin rounds that take Tripo's crinkle noise off, default 8), `NO_LINING=1`,
`DEBUG_LABELS=labels.glb` (one mesh per part label, for checking the splits).
Another layout: pass its preset folder (it needs front/back/left_sleeve/right_sleeve PNGs).

## Current model: v2 (2026-12-28)

Tripo image-to-model (HD v3.5 detailed, untextured, parts balanced, face_limit 400000) from the owner's front photo
of a plain crew-neck tee; task `01a2bb4b-bc45-74f8-b07c-d9004c98b5b4`, model `01a2bb4d-5d61-7a56-a867-84ced66e7b37`.
It replaced v1, whose folds looked fake. Rebuild:

    PY=~/.agents/skills/image-to-svg/.venv/bin/python
    $PY -I build_tee.py <decoded v2 dir> "<user data>/catalog-presets/prf_mxif75nu_7ewe27" crew-neck-tee.glb

`build_tee.py` detects v2 by its 8 Tripo parts. v1 (6 parts) still rebuilds byte-identical. For v2 it:

- sorts the parts into the v1 labels and splits outside from lining by pairing each point with the facing wall;
- moves the dropped-shoulder sleeve seam to a set-in armhole (`ARM_X` 0.24, `PIT_Y` 0.15) and maps each sleeve
  by unwrapping it round its axis (the sleeve is welded to the torso to the cuff, so there is no underarm seam);
- cuts the hem band on one clean line 1.5 cm-units up (`HEM_LINE` 0.015); the band mirrors the design at the
  hem line (copying the panel's last row smeared into vertical streaks);
- re-cuts the collar seam on a smooth curve: a rib collar is one even width, so each seam is placed at a
  constant distance along the cloth from the collar's top fold (outside `COLLAR_W_OUT` 0.027, just above the
  stitch row; lining `COLLAR_W_IN` 0.046), then smoothed with a 6-harmonic fit of its height round the neck axis
  (`COLLAR_K`). Tripo's own border wanders (2.8-4.0 outside, 3.7-5.3 inside), and a fixed height offset from it
  spilled the collar colour onto the body at the back and cut into the collar at the front. Faces are sided by
  distance along the cloth from each seam; small leftover islands take their neighbours' label. (A stitch-row
  detector, `COLLAR_STITCH=1`, exists but picks a later roughness rise; off.)
- solves the body maps with cotan weights on the raw surface (no graph smoothing: `UV_ROUNDS` 0, `UV_SMOOTH` 0;
  graph smoothing on this unevenly spaced mesh made every printed line wobble), then refits every UV as a
  Gaussian-weighted local linear function of 3D position (`fit3d`, `UV_FIT` 0.008; pattern edges pinned, sleeve
  u wraps round), outside and inside layers alike;
- skips position smoothing (`SMOOTH_POS` 0), which would blur the stitches.

Check changes with a ring and stripe test texture, not text: wobble and streaks show up there first.
`LOOPDBG=1` prints which labels border any extra boundary loop on a panel.

### Seams follow the model's stitch lines (2026-12-28)

Every part edge on v2 sits on a sewn seam of the Tripo model (owner: "the part partition follows every stitch line").

- **Sleeves:** the old set-in armhole step (`ARM_X` 0.24) moved body cloth into the sleeves and made the sleeve colour
  spread onto the front and back. It is now off by default (`ARM_X=9`); the sleeve border is Tripo's own armhole seam.
  Its upper half (shoulder, front, back) is re-cut on a smooth Fourier curve of the angle round the armhole's best-fit
  plane, outside and lining apart (`ARM_SMOOTH=1`, `ARM_FIT_TOL` 0.003, `ARM_LOW` 0). The underarm keeps Tripo's line:
  smoothing it made white spikes under the left cuff.
- **Side seams:** front/back are split on the side-seam crease (sharpest fold per height near each side, cubic fit),
  not on the computed torso middle. The crease drifts up to ~18 mm toward the back near the armpit. Above the crease
  the split eases back to the middle over 5 cm (shoulder seam). `SIDE_SEAM=0` restores the old split.
- Where the sleeve lining touches a body panel's armhole, `map_body` counts it as armhole; `runs_of` cleans up to 400
  tiny runs.
- Check with flat colours per part (e.g. red front, blue back, white sleeves) against the plain render (`tex=0`).

### Inside print strength (2026-12-28)

v2 meshes carry a vertex attribute `_INSIDE` (1 = lining, 0 = outside, hem band and collar). `Mockup3D.tsx`
(`fadeInside`, `INSIDE_PRINT_OPACITY` 0.35) blends the print toward white fabric there, so the inside shows the
design at 35%. v1 has no attribute and is unchanged.

### Sleeve map sewn like the pattern (2026-12-28)

Owner: a straight band drawn near the sleeve hem came out slanted and uneven in 3D. Two causes: v was a fraction
from armhole to cuff (pattern cap height and 3D sleeve length differ per angle), and u spread the cuff over the
pattern's full width though the hem is narrower than the underarm. Now (`SLEEVE_V=cuff`, default) a Coons patch from
the four pattern edges: underarm seam = the slanted side edges, cuff = the hem row (last full-width row), armhole =
the cap curve. Height above the cuff uses one px-per-metre scale all round near the cuff (s = a q + (1 - a) q^3),
easing into the cap at the armhole. `SLEEVE_V=frac` restores the old map.

## Underarm seam copies (fixed 2026-12-28)

`map_sleeve_cyl` opens each sleeve at the underarm seam by duplicating the seam vertices. The copies must take
u = 0 and the originals u = 1 (`phi[cp] = 0; phi[og] = 2π`). With the two swapped, every face along the seam
stretched across the whole sleeve pattern: a squeezed streak down the underarm and inside the cuff (≈140–200
faces per sleeve). Check after any sleeve change: no sleeve face (outside or lining) may have a u-span over 0.5.


## Straight print map and clean seams (2027-01-01, the installed build)

`straight_uv.py` replaces the map of the built GLB, without any Tripo inputs. Run it on the model as first built, never on its own output:

    git show 8196c93:./public/models/crew-neck-tee.glb > old.glb
    $PY straight_uv.py old.glb <preset png dir> public/models/crew-neck-tee.glb

Rows are level heights on the body and cuts parallel to the cuff on the sleeves; logos keep their shape in the middle of
every panel; stripes meet at the side and shoulder seams; the small teeth along the seams are gone. Check with
`../shot.mjs` (designs stripe, grid, flat). Known limit: vertical lines still bend a little where a deep fold crosses them.
