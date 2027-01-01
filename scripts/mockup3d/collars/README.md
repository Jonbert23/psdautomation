# Collars on one shared shirt body

Every collar here is a small file (5 to 10 MB) laid on `public/models/shirt-body.glb`, which is the cleaned crew neck
without its neck. Fix the body once and all of them are fixed. Raglan, long sleeve and the older V-neck keep their own full files.

`public/models/crew-neck-tee.glb` is the SOURCE: the body and every collar are cut from it. The app itself doesn't load it.

    PY=~/.agents/skills/image-to-svg/.venv/bin/python
    M=../../../public/models
    $PY neck.py body $M/crew-neck-tee.glb $M/shirt-body.glb           # rebuild all collars after this
    $PY neck.py <id> $M/crew-neck-tee.glb $M/<file>.glb
    $PY -I ../thumb.py $M/<file>.glb $M/thumbs/<model id>.png --body $M/shirt-body.glb

| id for neck.py | guide | file | model id in the app |
| --- | --- | --- | --- |
| crew-neck | C01 | crew-neck.glb | crew-neck-tee |
| classic-v | C02 | classic-v.glb | classic-v |
| crossover-v | C03 | crossover-v.glb | crossover-v |
| v-insert | C04 | v-insert.glb | v-insert |
| angular-v | C07 | angular-v.glb | angular-v |
| mandarin | C09 | mandarin.glb | mandarin |
| open-polo | C10 | open-polo.glb | open-polo |
| v-polo | C11 | v-polo.glb | v-polo |
| zip-polo | C12 | zip-polo.glb | zip-polo |
| polo | own open shape, approved by the owner (not C13) | polo.glb | polo |
| chinese | C14 | chinese-collar.glb | chinese-collar |
| angular-polo | C15 | angular-polo.glb | angular-polo |

`neck.py` holds the parts (cloth, rib band, neck tape, stitches, camera) and C03; `shapes.py` holds the other collars with
their measured lines. A new one: measure its edges, add a function and a line in `COLLARS`/`BACK`, then a
`collar("<id>", "<label>")` line in `src/studio/mockup3d/models.ts`.

Meshes in a collar file: `front_neck`, `back_neck` (cloth round the neck, painted with the front's and the back's design),
`collar` (the collar colour; its UVs are in metres, which the app uses for the fine ribs), and when needed `accent` (piping
and insert panels; the user's second colour `design.collarAccent`, else the front's background colour), `metal` (zip) and `buttons` (white buttons and stitches).

The reel maker joins collar and body into one file (`promo-reel/auto/shirt.mjs`), because reels lay whole pieces flat.

Shapes come from the owner's collar guide (ONIC 12 collars v23). `View` turns a pixel of a close-up into a ray of the app's
own front camera, so measure the photo's lines (edges per row) and the front view matches it.

Learned on the first one:
- Body and neck are cut along one line (`zone`) with the same points and UVs, so the join can't be seen.
- Evening out the cloth may only move points in and out. Moving them sideways drags the print and straight lines wobble.
- Some faces under the shoulders are marked outside but look inward (`faces_out` leaves them out).
- The facing inside the neck is laid on the lining, and the lining is cut back behind it; otherwise one pokes through the other.
- Check with flat, stripe and grid pictures (`../shot.mjs`), also from above and from behind.
- Owner, on the first try: "consistent line and thickness, no wobble lines, see the reference properly". So: fit each measured
  line with `fair` (bends one way only), give the band one width, cut ends flat, keep the piping below a thin rim on both
  faces, make depth a plain curve, and end the neck tape level. Compare with the photo side by side before showing it.

Learned on the other eleven:
- Look from behind and above too: gaps between lining and band only show there (they look white, cloth backs aren't drawn).
- `N.z` (the surface inside the opening) is only good above y = .62. Lower down use the cloth itself, or parts float off it.
- A band that ends in a point must also get thinner there (`tip`), and its hem shorter than the band is wide.
- Standing collars: front and back are one surface (`stand`), with the height read from the photo all the way round.

## Dotted curve round the collar? Look at the paint order first

The edges match. A dotted line where pieces meet appeared on every repaint (and went away on the next camera move) because the artwork was uploaded in the middle of drawing, which breaks edge smoothing on Metal. `Mockup3D.tsx` uploads with `renderer.initTexture` before `render`. Test pictures taken after a view button is pressed do not show this; take one straight after a repaint, at 1x scale, in Electron.

## Proportions: Classic V is the measure

Owner, 2027-01-01: most collars had "too wide collar opening, specially the V insert, chinese and mandarin", and the polos were
"too flat"; "check the Classic-V since it has perfect collar proportion". So Classic V wins over the guide photos:
- Opening: about 150 mm at its widest, like Classic V (stands 158). `classic_edges()` is shared; the V insert uses it as it is.
- Polos stand up 12 mm higher than a flat band (`rise`), fold over a soft roll (`ROLL`), and the leaf stands off the shirt.
- Never change classic-v.glb: a rebuild must stay byte-identical.
- Look at every change from five sides, in grey (black hides faults), from an empty temp folder:
  `node view.mjs <out.png> <folder with the glbs and shirt-body.glb> <id,id> grey front,q,side,top,back 1`

### Mandarin and Chinese collar: the owner's own reference

Reviewed twice on 2027-01-01. The owner sent a close-up of a standing collar; the first try copied its outline but lay on the
chest: "should look like this, not flat". So `stand` builds these two standing, in metres, not from photo pixels:
- It sits on the crew neck's own line, high at the throat (a lower neckline made it look flat again).
- It rises from the seam about 35 mm, in a soft flare that turns upright (`surf`), tilted forward with the neck (`TILT`), and
  leans in most at the sides. That hollow shape gives the dark-to-light shading; a flat band can't.
- The opening is small and round (third review: "wide opening"): `narrower` draws the shirt's neck hole in by 9 mm a side, the
  print stays straight; the rim is 154 mm wide, seam 182. `HIGH` is lowest at the sides, or the opening turns into a wide V.
- Compare with the reference at the same shirt height, both widths as a share of it (rim .18, seam .22).
- The rim is one plain curve that domes gently behind; the free front edge turns a round corner (`CORNER`).
- Smooth cloth, not rib (UVs .5), with stitches along the edge and the seam.
- The Mandarin never has a zip ("for mandarin collar no zip"); the Chinese collar does.
- Judge it from the side first: the front must stand away from the chest.

## Two colours, and a design in the angular panel

Every model with an `accent` mesh names it in `models.ts` (`second`: Piping, Insert or Panel) and the preview offers its colour.
The angular collars (`panelArt`) can also show a design there (`design.collarPanel`): the front's artwork running on, or a
picture with a size and a height. `run_on` gives that panel the front's own UVs, continued past the seam (under 1 mm off), so
both use one set. In `Mockup3D.tsx` the panel may only take the front's texture after it has been painted once; before that its
canvas has another size and the whole front turns black. Check with `TRIM=... PIC=... node ../shot.mjs`.

The settings live in `CollarBar.tsx`: one button per part with what it wears now, and an editor for the open part only (owner:
"think of a better UI/UX", 2027-01-01: three stacked rows of repeated swatches took the shirt's room). A click on the collar or the
panel on the shirt opens the same editor, and `stageTools.ts` brings the camera close while it is open.

## The body's hems and the fabric

`neck.py body <crew-neck-tee.glb> <shirt-body.glb>` also sews the hems (`hems.py`): the bottom and both cuffs. The model's own
hems had lumpy stitches moulded in, so the cloth below a line 2 to 4.6 cm above each edge is cut off and laid new on a smooth
surface fitted to the old one: a folded band and two rows of real stitches (mesh `stitches`, cream thread). Row heights are in
`BODY` and `SLEEVE`, the grooves in `relief`. Rules that matter: the new cloth starts on exactly the cut points; folds above it
spread and fade on the way down (`settle`), never straight stripes; front and back end on one shared point per side seam; the
print is a fitted sheet, so stripes stay straight. The neck cut is not touched, so collars need no rebuild.

Before the neck is cut and the hems are sewn, `folds.py` cleans the cloth: bumps and torn fold edges shorter than `WAVE` go, the big
folds stay. Order matters: `mend` closes two tunnels in the right armpit where cloth ran into lining (they showed as white flecks) ->
smooth, straighten the seam lines, re-lay folded-over knots -> `reprint` -> a fine groove along the seams, lining kept under the cloth.
Smoothing slides points sideways, so without `reprint` every straight line in a design turns ragged: plain-colour pictures do NOT show
this, always look at stripe and grid too. `even` may only touch upright lines at the sides; on level lines it makes waves.
Nothing moves round the neck or at the hem edges. Try a body without installing it: `BODY=<file> node shot.mjs` (stripe, grid, flat);
armpits: `view.mjs` views al, ar, bl, br, ap, aq, bp, bq, a1, a2, a4.

The knit is drawn by the app (`src/studio/mockup3d/knit.ts`), on every shirt, at one real size: bead size is `KNIT_TILE`,
strength is `SHADE` there and `KNIT_DEPTH` in Mockup3D.tsx. It averages out to flat cloth, so colours don't change.

Zoom checks: `view.mjs` views hf, hs, hb, sz, sl (bottom), cf, co, cb, cu, uu (cuffs); `COLOR=#2f8f78 BIG=1 node shot.mjs`.

## Shirts with their own collar (raglan, long sleeve)

`python neck.py whole <shirt.glb> <out.glb>` gives a whole shirt the same folds and hems as the shared body (about 1.5 minutes).
Sources: `../sources/`. Differences from the shared body:
- `folds.Openings` holds the cloth still at the shirt's own collar and hems; `folds.plug` closes pinholes first.
- `folds.calm` evens the print with a wider fit that ignores outliers; without it stripes fray beside the raglan seams. It fades out at the side seams so front and back keep meeting.
- Try pictures with `shot.mjs <tag> <glb> flat,grid,stripe Front,Back,Left,Right <model id>`, and look at the cuff and armpit close up with `view.mjs` (lc lo lb lu lr, ap aq bp bq cu).

`neck.underlay` (shared body only) lays a narrow strip of cloth under the line where the collar piece joins, so nothing shines through.

## The same 12 collars on the raglan and the long sleeve (`dress.py`)
The collar files are shared with the T-shirt and never change. Each other shirt has its own body (`<shirt>-body.glb`) and its own cloth round each collar (`necks/<shirt>/<collar>.glb`: `front_neck`, `back_neck`, on the raglan also `left_neck`, `right_neck`, and `accent` on the angular collars, whose panel print runs on from that shirt's front). The app drops the T-shirt's cloth from the collar file and uses these.

    python dress.py body  ../../../public/models/raglan-tee.glb ../../../public/models/raglan-body.glb
    python dress.py necks ../../../public/models/raglan-tee.glb ../../../public/models/necks/raglan
    (the same with long-sleeve.glb, long-sleeve-body.glb, necks/long-sleeve)

About a minute for everything. Run it again after any change to a collar, to `shirt-body.glb`, or to the whole shirts. `raglan-tee.glb` and `long-sleeve.glb` stay: they are the source here, and the reels use them.

What went wrong on the way, so check these again:
- Move the cloth first, then measure where the neck piece ends. Measured before the move, the long sleeve's back had open slits.
- Neighbouring points must move together (`ease`), and distances must have no steps, or the cloth gets specks and notches.
- The T-shirt's shoulder seam is in every collar's cloth; `heal` takes it out.
- The print under a new collar is one smooth sheet solved over the whole neck (`Print`). Patching it point by point frays thin lines.
- Look at the grid print from the front, the top and behind. Plain colour and stripes hide most of this.
- A new folder under `models/` must be allowed in `electron/main.ts` (`app-library://model/`), or it works in dev and fails in the installed app.
- The long sleeve's own shoulders were too bulky (straight slope, hard corner at the armhole). `ease(..., shoulders=True)` gives it the T-shirt's shoulders and sleeve tops, fading out between the heights in `SHOULDER`. Only the long sleeve needs it; the raglan already matches. The whole `long-sleeve.glb`, which the reels use, still has the old shoulders.
