"""Design 38: white jersey with dark green star outlines, two dark green grunge masses (top left, bottom right) that
break up into halftone dots, drips and splatter (reference "esport template/images/054_1087549010064037151.jpg",
697 x 980 px). Asymmetric (mirror=False). The logo and "SPONSOR SPORT" are masked out while measuring (boxes
x 300-395 / y 180-255 and x 195-505 / y 305-390 px) and not drawn. Scratch scripts: scratchpad d038/.
  colours   dark green #013332 (median), white #ffffff.
  stars     the outline bands (opening 9 px of the dark mask, minus the masses' cores) and the small solid star,
            fitted with checks/fit_shapes.py (straight sides, 155 lines + 8 short curves, worst 0.6 px); sides under
            the lettering are dropped so the bands end in their own lines. Where the measured edges are long, each
            is straight within 0.2-0.5 px (the stars are slightly irregular, so no regular-star model is used).
  masses    dark fraction field (bands and lettering inpainted) blurred 2 px outside the halftone zones and 6.5 px
            inside them (about half the screen pitch), the 0.5 level fitted organic (Beziers, worst 0.6 px).
  halftone  three zones (density of round dots); screen per zone from the dot centres: square lattice at 38.3 /
            37.4 / 39.1 deg, pitch 20.5 / 13.6 / 13.2 px (the reference's patches are pasted at varying phases, so
            one lattice per zone is my regular version). Per site the reference's mean darkness D over a disc of
            half the pitch: inside a mass a white dot r = p sqrt((1 - D) / pi), outside a dark dot r = p sqrt(D / pi)
            (dots under 1.2 px left out). Dots are true circles in the reference's pixels (24-gons).
  splatter  drips and big flecks (dark parts > 120 px outside masses, bands and zones) fitted organic; the small
            flecks are my own: the same count (74) and radii (1-6 px), placed at random (seed 38) with the measured
            fleck density around the masses' edges. Thin streaks are not drawn.
  fit       IoU at 8 px/unit (lettering boxes left out): dark 0.85, white 0.90.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d038.json")) as _f:
    _D = json.load(_f)
_W, _H = _D["W"], _D["H"]
_SC = np.array([100 / _W, 125 / _H])
_C38 = ["#ffffff", "#013332", "#0b5a55", "#013332"]


def _outline(segs):
    """A fitted region as one closed outline: straight sides exactly, curves sampled every ~0.25 units."""
    pts = []
    for s in segs:
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / 0.25)))
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
    P = np.array(pts)
    # shapes that meet the image border run on past the panel edge
    P[P[:, 0] < 0.4, 0] -= 1.5
    P[P[:, 0] > 99.6, 0] += 1.5
    P[P[:, 1] < 0.4, 1] -= 1.5
    P[P[:, 1] > 124.6, 1] += 1.5
    return P


def _dot(x, y, r, n=24):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.c_[x + r * np.cos(a), y + r * np.sin(a)] * _SC


@el(38, "Green star outlines with halftone grunge", SK, "panel", colors=_C38, role="a", mirror=False, z=4,
    texture=["none", 0, 0])
def _(k):
    for segs in _D["bands"]:
        k.poly(_outline(segs))


@el("038b", "Green grunge masses and drips", SK, "panel", role="a", mirror=False, z=1)
def _(k):
    for segs in _D["mass"] + _D["drips"]:
        k.poly(_outline(segs))


@el("038c", "White halftone dots in the masses", SK, "panel", role="m", mirror=False, z=2)
def _(k):
    for x, y, r in _D["white"]:
        k.poly(_dot(x, y, r))


@el("038d", "Green halftone dots and flecks", SK, "panel", role="a", mirror=False, z=3)
def _(k):
    for x, y, r in _D["dark"] + _D["splatter"]:
        k.poly(_dot(x, y, r))
