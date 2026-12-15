"""Design 20: white shirt with slanted red and blue halftone streaks over a fine grey ring field and soft grey
halftone streaks.

Reference "esport template/images/016_1065382855652869458.jpg" (418 x 626 px), not symmetric. The lettering box
(x 123-290, y 147-195 px) is masked; lattice rows that cross it are bridged with linearly interpolated dots.

Measured (pixels of the reference):
- base white 254; rings: concentric circles round (301.55, 164.46), radius 34.52 + k * 10.4312 (48 fitted rings,
  residual under 0.2 px), line darkness 18.7 grey.px across the ring -> 1.2 px wide at grey 240 (renders 19).
- halftones: every streak is one hex lattice of base vectors a0 = (5.50, 0.335), a1 = (2.945, -5.26) (a 60 degree
  lattice squashed 1.13 in x) at scale 1.0, 0.758 (red 0.7566) or 0.5074 (blue fine streaks); grey streaks 1.19 and
  1.56. Dot centres are the snapped lattice sites (phase fitted per streak), radii come from each site's ink area
  (Voronoi cell), median-smoothed twice over the six lattice neighbours, then scaled so the streaks' mean colour
  matches (blue x0.777, red x0.90 in area). Ink colours fitted on the slightly blurred dot cover: blue
  (20, 14, 123), red (169, 49, 49), grey 229.
Data: ref_data/d020.json (dots as x, y, r in reference pixels).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_W, _H = 418.0, 626.0
_SX, _SY = 100 / _W, 125 / _H
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d020.json")) as _f:
    _D = json.load(_f)

_C20 = ["#fefefe", "#a93131", "#140e7b", "#140e7b"]


def _dots(k, dots):
    for x, y, r in dots:
        n = 24
        t = np.linspace(0, 2 * np.pi, n, endpoint=False)
        k.poly(np.c_[(x + r * np.cos(t)) * _SX, (y + r * np.sin(t)) * _SY])


def _rings(k):
    R = _D["rings"]
    cx, cy, w = R["cx"], R["cy"], R["width"] / 2
    corners = [(-6, -6), (_W + 6, -6), (-6, _H + 6), (_W + 6, _H + 6)]
    rmax = max(np.hypot(cx - a, cy - b) for a, b in corners)
    t = np.radians(np.arange(0, 360, 0.25))
    j = 0
    while True:
        r = R["r0"] + j * R["step"]
        j += 1
        if r - w > rmax:
            break
        # samples about 4 px apart: short enough to be read as one smooth curve, not as polygon corners
        dt = min(np.radians(3.0), 4.0 / r)
        th = np.arange(0, 2 * np.pi, dt)
        x, y = cx + r * np.cos(th), cy + r * np.sin(th)
        inside = (x > -4) & (x < _W + 4) & (y > -4) & (y < _H + 4)
        if inside.all():
            # whole ring: a keyhole (outer round, back along the inner edge)
            a = np.r_[th, 2 * np.pi]
            P = np.r_[np.c_[cx + (r + w) * np.cos(a), cy + (r + w) * np.sin(a)],
                      np.c_[cx + (r - w) * np.cos(a[::-1]), cy + (r - w) * np.sin(a[::-1])]]
            k.poly(P * [_SX, _SY])
            continue
        if not inside.any():
            continue
        # arcs: runs of the ring inside the slightly enlarged panel, each as a band
        s = int(np.argmin(inside))  # start the scan at an outside sample so runs never wrap
        idx = np.r_[s:len(th), 0:s]
        run = []
        for i in list(idx) + [s]:
            if inside[i] and i != s:
                run.append(i)
            elif run:
                a0, a1 = th[run[0]] - dt, th[run[-1]] + dt
                if a1 < a0:
                    a1 += 2 * np.pi
                a = np.linspace(a0, a1, max(2, int(np.ceil((a1 - a0) / dt)) + 1))
                P = np.r_[np.c_[cx + (r + w) * np.cos(a), cy + (r + w) * np.sin(a)],
                          np.c_[cx + (r - w) * np.cos(a[::-1]), cy + (r - w) * np.sin(a[::-1])]]
                k.poly(P * [_SX, _SY])
                run = []


@el(20, "White with red and blue halftone streaks", HU, "panel", colors=_C20, role="a", mirror=False, z=4,
    texture=["none", 0, 0])
def _d020(k):
    """Red halftone streaks."""
    _dots(k, _D["red"])


@el("020b", "Blue halftone streaks", HU, "panel", role="b", mirror=False, z=3)
def _d020b(k):
    _dots(k, _D["blue"])


@el("020g", "Soft grey halftone streaks", HU, "panel", role="#e5e5e5", mirror=False, z=2)
def _d020g(k):
    _dots(k, _D["grey"])


@el("020r", "Fine grey ring lines", HU, "panel", role="#f0f0f0", mirror=False, z=1)
def _d020r(k):
    _rings(k)
