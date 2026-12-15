"""Design 107: gold frame blades, red needle spikes and a stack of ten gold chevrons on black
(reference "esport template/images/172_1063412531237997631.jpg", 717 x 980 px).

Measured, not traced (scratchpad d107/: spec.json, clean.py, chev.py). checks/fit_shapes.py fitted every flat-colour region of
the left half with exact straight lines (max error 0.6 px, no curves: the art is all straight-edged); clean.py then
joined collinear sides, closed the 0.3-0.9 unit flattened corners and needle tips to where their two sides meet,
pushed sides cut by the panel border out past it (left edge, top, and the grey mock-up hem bar from y 950 px, which
is not drawn), and shifted x by +0.07 (mirror axis measured at x 358.0 px = 49.93 units by flip difference).
  colours   black #000000 (base), gold #f9b819, red #ae1216 (medians)
  gold      the top frame (outer and inner arm joined at the shoulder, running down to needle tips), the lower
            side blade with its claw notch
  red       the side spike with the elbow, the inner V needle, the hem spike
  chevrons  ten full-width V needles (drawn whole, no seam), their top and bottom edges fitted per chevron on
            x 250-350 px (max error 0.5 px); they come as identical copies 1, 1, 2, 2, 2, 2 (slopes and thickness
            averaged per copy group: thickness 2.45 -> 2.94 units, slopes steepening), centres stepping 4.7 units
Not drawn: the "BACKGROUND .eps vector" box (masked before measuring), the grey hem bar.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d107.json")) as _f:
    _D = json.load(_f)

_C107 = ["#000000", "#f9b819", "#ae1216", "#ffffff"]


@el(107, "Black with gold frame and chevron stack", PA, "panel", colors=_C107, role="a", mirror=True, z=1,
    texture=["none", 0, 0])
def _(k):
    for P in _D["yellow"]:
        k.poly(np.array(P))


@el("107b", "Gold chevron stack", PA, "panel", role="a", mirror=False, z=2)
def _(k):
    for P in _D["chev"]:
        k.poly(np.array(P))


@el("107c", "Red needle spikes", PA, "panel", role="b", mirror=True, z=0)
def _(k):
    for P in _D["red"]:
        k.poly(np.array(P))
