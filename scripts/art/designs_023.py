"""Design 23: white jersey with dark-brown and tan shattered side blades over a fine grey streak texture.

Reference: Downloads/esport template/images/021_676173331598208053.jpg (2821 x 4096 px), mirrored about the centre
(tan masks match their mirror image at IoU 0.994; the dark one at 0.90 only because of the lettering and logos,
which are masked out and never measured). Every number is a measurement of the reference, converted to panel
units (x*100/2821, y*125/4096):

  colours   base white #ffffff, streaks #e6e6e6 (grey 230), dark brown #3f2210, tan #a57c52 (region means)
  blades    checks/fit_shapes.py on a 1378 x 2000 copy, left half: 7 dark regions, and the tan fitted as tan and
            dark together (2 regions) so it lies under the dark with no gap; straight sides meeting at sharp
            corners, worst fit 0.6 px, near-collinear corners within 0.08 units merged. Where the tan outline runs
            along a dark side it is put exactly on that side (same corners), so no tan shows past the dark; sides
            touching the panel edge run on past it along their own line (ref_data/d023.json)
  texture   an exact repeat (2D autocorrelation 0.99 at lattice vectors u = (765.6, 456.0) px and
            w = (-766.1, 455.9) px): rectangle period 1531.7 x 911.9 px holding two cells. One averaged cell
            (every copy of the repeat over the plain background folded together) was unrolled along w (the
            stripe direction, 30.8 degrees, period 891.3 px): 18 stripe slots 43.53 px apart, never touching.
            Each slot's grey (threshold 242.5, half-way between 230 and 255) traced on the averaged cell and
            smoothed along its length (sigma 5 px); the seven slots whose grey runs on endlessly are cut one
            period long with a 24 px run-on whose shape is the start moved one period on, so copies overlap on
            the very same edge (ref_data/d023tex.json, cell px with the origin on the panel centre).
            The square tile holds four cells (1531.7 x 1823.8 px = 54.30 x 55.66 units); drawn 54.97 units square,
            so the repeat is 1.2 % wider and 1.2 % shorter than measured (a square tile can't hold it exactly).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import pat, T, TX

_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DIR, "d023.json")) as _f:
    _D23 = json.load(_f)

_C23 = ["#ffffff", "#3f2210", "#a57c52", "#3f2210"]
_PX_U = 100 / 2821, 125 / 4096
_L23 = float(np.sqrt(1531.7 * _PX_U[0] * 2 * 911.9 * _PX_U[1]))  # 54.97 panel units per tile


@pat("d023-streaks", "Swelling diagonal streaks", TX, "diagonal streaks stripes taper swell lines brush", scale=round(_L23 / 100, 4))
def _():
    with open(os.path.join(_DIR, "d023tex.json")) as f:
        tex = json.load(f)
    Px, Py = tex["Px"], tex["Py"]
    k = T()
    # the four cells of the tile: the cell itself, moved by u, by the vertical period, and by both
    for ox, oy in ((0, 0), (Px / 2, Py / 2), (0, Py), (Px / 2, 1.5 * Py)):
        for R in tex["cell"]:
            Q = (np.asarray(R, float) + [ox, oy]) / [Px / 100, 2 * Py / 100]
            c = Q.mean(0)
            Q = Q - np.floor(c / 100) * 100  # keep each outline's centre inside the tile
            k.poly(Q)
    return k


@el(23, "Brown shattered blades on grey streaks", SH, "panel", colors=_C23, role="a", mirror=True, z=3,
    texture=["es-tx-d023-streaks", round(_L23 / 100, 4), 1.0, "#e6e6e6"])
def _(k):
    for P in _D23["dark"]:
        k.poly(P)


@el("023b", "Tan blade bands", SH, "panel", role="b", mirror=True, z=2)
def _(k):
    for P in _D23["tan"]:
        k.poly(P)
