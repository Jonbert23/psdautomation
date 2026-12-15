"""Design 70: white jersey with a black top yoke, angular red bars and slashes, black side rails with white dot
lines and light grey shadow frames (reference "esport template/images/106_709105903869246902.jpg", 740 x 1109 px).

Measured, not traced (scratchpad d070/: spec.json, lab.py, dots). Panel units = x * 100/740, y * 125/1109.
  colours   white #ffffff (55%), black #010101 (32%), red #fb0202 (median of solid red), light grey #e2e2e2.
  mirror    flip difference lowest at -1 px (3.48 vs 4.94 at 0, 4.40 at -2): axis at x 368.95 px, so every fitted
            point is moved +0.142 units to put the axis on x 50; pieces crossing it are cut at x 50.
  shapes    checks/fit_shapes.py, straight sides only (corner 28 deg), every corner where its two fitted lines meet:
            red 4 regions (diagonal blade + bar, centre bar, two rails with their slashes), black 3 (yoke, two side
            rails), light grey 4 (the centre shadow bar, three side frames); the
            "EPS VECTOR SPORT BACKGROUND" logo is inpainted (columns continued through 220-520 x 232-326 px).
            Anti-aliasing slivers (< 10 units^2, pink or dark) are left out.
  shadow    the grey chevron under the red blade and bar is that red shape moved 63.75 px (7.19 units) straight down
            (shift scanned in 0.25 px steps against the grey left visible between red and black).
  dots      two columns of 28 white dots in the black rails: x 61.43 px from y 431.6 px and x 73.6 px from y 781.9 px,
            7.20 px apart (centroids of every dot, spread under 0.1 px), 4.2 px across (14 px area).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_W, _H = 740, 1109
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d070.json")) as _f:
    _D = json.load(_f)
_C70 = ["#ffffff", "#fb0202", "#010101", "#010101"]
_DX = 50 - _D["axis_px"] * 100 / _W  # +0.142: the measured axis onto x 50


def _clip_axis(P):
    """Keep the part of a polygon left of the axis (x <= 50)."""
    out = []
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = 50 - p[0], 50 - q[0]
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out)


def _outline(r, step=0.25):
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
    P = np.array(pts) + [_DX, 0]
    P[P[:, 0] < 0.2, 0] = -1.0  # sides that run along the left border go just past it
    P[P[:, 1] < 0.2, 1] = -1.0  # and along the top
    return _clip_axis(P)


def _draw(k, layer, dy=0.0):
    for r in _D["fit"][layer]:
        if not r["hole"]:
            k.poly(_outline(r) + [0, dy])


@el(70, "White with black yoke and red angular rails", PA, "panel", colors=_C70, role="a", mirror=True, z=3,
    texture=["none", 0, 0])
def _(k):
    _draw(k, "red")


@el("070k", "Black yoke and side rails", PA, "panel", role="b", mirror=True, z=2)
def _(k):
    _draw(k, "black")


@el("070g", "Light grey shadow frames", PA, "panel", role="#e2e2e2", mirror=True, z=1)
def _(k):
    _draw(k, "grey")
    # the shadow of the red blade and bar: the red shape itself moved 63.75 px down (best overlap with the grey
    # that shows between the red and the black; no sideways shift: the tips and bar ends line up in x)
    r0 = _D["fit"]["red"][0]
    k.poly(_outline(r0) + [0, _D["shadow_dy_px"] * 125 / _H])


@el("070d", "White dot lines in the rails", HU, "panel", role="m", mirror=True, z=4)
def _(k):
    d = _D["dots"]
    rx, ry = d["diam_px"] / 2 * 100 / _W, d["diam_px"] / 2 * 125 / _H
    t = np.linspace(0, 2 * np.pi, 20, endpoint=False)
    for x0, y0 in d["cols"]:
        for i in range(d["n"]):
            cx, cy = x0 * 100 / _W + _DX, (y0 + i * d["step_px"]) * 125 / _H
            k.poly(np.c_[cx + rx * np.cos(t), cy + ry * np.sin(t)])
