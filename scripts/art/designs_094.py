"""Design 94: mid-blue and cyan sweeps curling round a navy corner, with a navy crescent and pale needle on royal blue
(reference "esport template/images/148_938437641105044092.jpg", 376 x 626 px). Nothing to leave out (no lettering).

Asymmetric, flat colours only (no texture). Measured in scratchpad d094/ (prep.py, fit_shapes_d094.py, pack.py):
Lab-nearest flat colours (medians) royal #014eb7 (base), navy #03265c, mid blue #0f82f0, cyan #35c7fb,
light cyan #90e2fb, pale #c9ebf8; specks under 30 px (edge pixels read as a third colour) joined to their
neighbours. Layers bottom to top: navy, mid, cyan, light, pale; each is fitted from its own colour plus the
higher layers' colours within 3 px, so it runs under them and no seam can show. Needle tails past the 50% edge
are kept by their Lab coverage (> 0.3). Every outline is smooth fitted Beziers (organic, curve tol 1.2 px): the
376 px JPEG's edges ripple, so long edges are averaged along their length with sigma 8 px (6 px for the thin
needles) while tips keep 2 px, and at the panel frame each edge runs on along its own tangent and is clipped
exactly to the frame (fit_shapes_d094.py).
  navy   the big right corner (wrapping the cyan needle) and the upper-left crescent
  mid    the wide sweep from the top edge down to the right and bottom edges
  cyan   the inner sweep (top to the right edge) and the needle inside the navy corner
  light  the needle along the cyan's left edge, ending in the mid blue
  pale   the long needle from the left-centre down to the bottom edge
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from vectorkit import clip_rect

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d094.json")) as _f:
    _D = json.load(_f)
_C94 = ["#014eb7", "#0f82f0", "#03265c", "#ffffff"]


def _outline(r):
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / 0.25)))
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
    return np.array(pts)


def _draw(k, regs):
    for r in regs:
        P = clip_rect(_outline(r), 0, 0, 100, 125)
        if P is not None:
            k.poly(P)


@el(94, "Blue sweeps round a navy corner", BL, "panel", colors=_C94, texture=["none", 0, 0], role="a", mirror=False, z=2)
def _(k):
    _draw(k, _D["mid"])


@el("094b", "Navy corner and crescent", BL, "panel", role="b", mirror=False, z=1)
def _(k):
    _draw(k, _D["navy"])


@el("094c", "Cyan inner sweep and needle", BL, "panel", role="#35c7fb", mirror=False, z=3)
def _(k):
    _draw(k, _D["cyan"])


@el("094d", "Light cyan needle", BL, "panel", role="#90e2fb", mirror=False, z=4)
def _(k):
    _draw(k, _D["light"])


@el("094e", "Pale needle", BL, "panel", role="#c9ebf8", mirror=False, z=5)
def _(k):
    _draw(k, _D["pale"])
