"""Design 101: purple hexagon yoke over navy, yellow frame lines, chevron lane fading in (reference 165, 2855 x 4096).

Every edge is a straight line fitted on the reference's own pixels (full resolution, sub-pixel edge samples, rms
0.005-0.011 units per edge, see ref_data/d101.json); each vertex is where two fitted lines meet. Mirrored about the
centre (the image is symmetric about x 1427.5, the column that matches its mirror best).
  purple #373a71  hexagon yoke with its two hanging needles, the lane frame (bands from the side + the strip down
                  to the hem), upper and lower side panels
  yellow #fccb04  top chevron bar + short bar, two diagonal stripes, the frame line (hem band, side band, two needles)
  chevron lane    purple chevrons on navy between the strips: the strip edge x = 0.12219 y + 20.248 (envelope of the
                  chevron gaps, rms 0.3 px); period 77.0 px down (2.350 u), arms slope 0.6349 u/u (32.4 deg),
                  each stripe 44.7 px (1.364 u) tall; stripe centre at the axis y = 0.922 + 2.350 k;
                  opacity rises linearly with height from 0 at y 61.04 to 1 at y 106.87 (fit resid 0.03), drawn as
                  12 equal steps (each stacked from its top to the hem) and full strength below
  base navy #012754
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_C101 = ["#012754", "#373a71", "#fccb04", "#ffffff"]
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d101.json")) as _f:
    _G = json.load(_f)


def _full(pts):
    """Left half closed at the axis -> the whole symmetric outline (one ring, no seam at the centre)."""
    P = np.array(pts, float)
    on = np.isclose(P[:, 0], 50.0)
    i = int(np.where(on)[0][0])
    C = np.roll(P, -i - 1, 0)  # a chain from one axis point to the other
    R = C[::-1].copy()
    R[:, 0] = 100 - R[:, 0]
    return np.vstack([C, R[1:-1]])


def _clip(P, a, b, c):
    """Keep the part of convex polygon P where a*x + b*y <= c (Sutherland-Hodgman, one half-plane)."""
    out = []
    n = len(P)
    for i in range(n):
        p, q = P[i], P[(i + 1) % n]
        fp, fq = a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c
        if fp <= 0:
            out.append(p)
        if fp * fq < 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out)


_PER, _SL, _TH, _Y0 = 2.3499, 0.6349, 1.364, 0.9216
_FA, _FB = 0.12219, 20.248             # strip edge x = _FA * y + _FB (left side)
_R0, _R1 = _G["ramp"]["y0"], _G["ramp"]["y1"]
_NB = 12


def _chevrons(k, ya, yb):
    """Chevron stripes inside the lane, between heights ya and yb."""
    for j in range(0, 70):
        yc = _Y0 + _PER * j
        if yc - _TH - _SL * 26.0 > yb + 0.1:
            break
        for s in (-1, 1):  # left arm, right arm (each a parallelogram from the axis outwards)
            xe = 50 + s * 26.0
            P = np.array([[50, yc - _TH / 2], [xe, yc - _TH / 2 - _SL * 26.0], [xe, yc + _TH / 2 - _SL * 26.0], [50, yc + _TH / 2]], float)
            P = _clip(P, 0, -1, -ya)
            if len(P) < 3:
                continue
            P = _clip(P, 0, 1, yb)
            if len(P) < 3:
                continue
            # inside the lane: x >= _FA y + _FB (left)  /  x <= 100 - (_FA y + _FB) (right)
            P = _clip(P, -1, _FA, -_FB) if s < 0 else _clip(P, 1, _FA, 100 - _FB)
            if len(P) >= 3 and abs(np.cross(P[1] - P[0], P[2] - P[0])) > 1e-6:
                k.poly(P)


@el(101, "Purple hexagon yoke with yellow frame lines", PA, "panel", colors=_C101, role="a", mirror=False, z=20,
    texture=["none", 0, 0])
def _(k):
    k.poly(_full(_G["hex"]["pts"]))


@el("101b", "Purple lane frames and side panels", PA, "panel", role="a", mirror=True, z=20)
def _(k):
    for n in ("frame", "q1", "q2"):
        k.poly(_G[n]["pts"])


@el("101c", "Yellow top chevron bar", BL, "panel", role="b", mirror=False, z=21)
def _(k):
    k.poly(_full(_G["y1"]["pts"]))


@el("101d", "Yellow bars, stripes and frame line", BL, "panel", role="b", mirror=True, z=21)
def _(k):
    for n in ("y2", "y3", "y4", "y5"):
        k.poly(_G[n]["pts"])


def _band(i):
    """Step i covers from its top down to the hem, stacked over the steps above it, so no two steps share an edge
    (no seam): its own opacity o_i makes the stack reach the ramp value t_i = (i + 0.5) / _NB at the step's middle,
    1 - (1 - t_i) / (1 - t_(i-1)); the last step (below _R1) makes it fully opaque."""
    h = (_R1 - _R0) / _NB
    t = [(j + 0.5) / _NB for j in range(_NB)] + [1.0]
    prev = t[i - 1] if i else 0.0
    return _R0 + i * h, 125.0, round(1 - (1 - t[i]) / (1 - prev), 4)


for _i in range(_NB + 1):
    _ya, _yb, _op = _band(_i)

    @el(f"101e{_i:02d}", "Chevron lane step", HU, "panel", role="a", mirror=False, z=1 + _i, opacity=None if _op >= 1 else _op)
    def _(k, _ya=_ya, _yb=_yb):
        _chevrons(k, _ya, _yb)
