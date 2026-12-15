"""Design 67: white jersey with a red shard explosion rising from the lower left, translucent dark shards over it,
and a background of thin warm-grey chevron lines in checkered groups
(reference "esport template/images/102_1099441327816326500.jpg", 629 x 893 px). Asymmetric (mirror=False).

Measured (scratch scripts in scratchpad d067/: m1-m9.py, clean.py, soft.py, tools/polyfit.py):
  colours   flat interiors: white #fdfdfd, red #ba1f23, red under the dark shards #791515, dark shards on white
            #977c79. The dark shards are ONE translucent layer: solving a*C + (1-a)*under for both backgrounds gives
            C = #42110b at a = 0.545 (R/G/B agree within 0.01), so they are drawn once with that opacity.
  shards    each pixel unmixed into red cover r and dark-layer cover g (nearest of white/red blends under the
            translucent layer, 101 x 101 grid; median residual 3.5 RGB), r > 0.5 and g > 0.5 (g opened 5 px to drop
            the dark rims along red edges, nothing above y 440 px where only lines are), then every region fitted as an exact sharp polygon
            (approxPolyDP 1.6 px for the corners, each side refitted as a least-squares line without its rounded
            ends, sides meeting at their exact intersection, collinear sides merged, needle tips run on along
            their bisector while the reference still shows the colour): ref_data/d067.json "red" (silhouette of
            red + dark red) and "gray" (silhouette of the translucent layer). 99% of each outline within 1.6 px.
  halo      the line field stops about 4 px (0.62 units) short of every shard: a white band round them.
  lines     chevron columns: line direction flips at x = 30.8 + 139.5 i px (valleys at even i, peaks at odd i,
            structure-tensor angle per 6 px column); slope 0.512 px/px (shear search, 4 columns agree);
            lines at u = -10.3 + 126.3 m + 8.7 j px (j 0-13; u is the line's height at a peak), so groups of
            seven lines; line thickness about 3 px vertically (0.42 units). The groups are checkered: dark where
            group + column is even, faint otherwise (line depth ~45-100 vs ~10-30 in every column);
            dark groups darker below u 200 px.
  ghosts    the reference also has a few large faint shard shapes in the upper line field where the lines are
            darker: drawn as my own seeded triangles (sizes 14-30 units), not copied.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import TX

_W, _H = 629, 893
_SX, _SY = 100 / _W, 125 / _H
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d067.json")) as _f:
    _D = json.load(_f)
_C67 = ["#fdfdfd", "#ba1f23", "#42110b", "#2b2b2b"]

_X0, _CW = 30.8, 139.5          # first valley and column width, px
_SL = 0.512                     # line slope, px/px
_U0, _UM, _UP = -10.3, 126.3, 8.7
_TH = 0.42                      # line thickness, units (vertical)
_ULOW = 200.0                   # dark groups below this u (px) are darker (line depth ~45 above, ~90 below)
_HALO = 0.62                    # white band round the shards, units


def _pts(r):
    P = np.array(r["pts"], float)
    # shapes closed along the panel border: run them out past it
    P[P[:, 0] < 0.5, 0] -= 1.5
    P[P[:, 0] > 99.5, 0] += 1.5
    P[P[:, 1] < 0.5, 1] -= 1.5
    P[P[:, 1] > 124.5, 1] += 1.5
    return P


def _tri(x):
    d = (x - _X0) % (2 * _CW)
    return np.minimum(d, 2 * _CW - d)


def _cols():
    """Column edges in px, from left border to right border."""
    e = [_X0 + _CW * i for i in range(-1, 6)]
    e = [x for x in e if 0 < x < _W]
    return [0.0] + e + [float(_W)]


def _strips():
    """(group parity + column parity, quad in units) for every line piece in every column."""
    out = []
    edges = _cols()
    for ci in range(len(edges) - 1):
        xa, xb = edges[ci], edges[ci + 1]
        c = int(np.floor(((xa + xb) / 2 - _X0) / _CW))
        for m in range(-3, 9):
            for j in range(14):
                u = _U0 + _UM * m + _UP * j
                ya = u + _SL * (_CW - _tri(xa))
                yb = u + _SL * (_CW - _tri(xb))
                if min(ya, yb) > _H + 4 or max(ya, yb) < -4:
                    continue
                q = 2 * m + (j >= 7)
                A = np.array([xa * _SX, ya * _SY]); B = np.array([xb * _SX, yb * _SY])
                h = np.array([0, _TH / 2])
                out.append(((q + c) % 2 == 0, np.array([A - h, B - h, B + h, A + h]), u))
    return out


def _clip(P, Q):
    """Sutherland-Hodgman: polygon P clipped to the convex polygon Q (counter-clockwise or not)."""
    Q = np.asarray(Q, float)
    sgn = np.sign(np.sum(Q[:, 0] * np.roll(Q[:, 1], -1) - np.roll(Q[:, 0], -1) * Q[:, 1]))
    out = [np.asarray(p, float) for p in P]
    for a, b in zip(Q, np.roll(Q, -1, 0)):
        if not out:
            break
        inp, out = out, []
        side = lambda p: sgn * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]))
        for i, p in enumerate(inp):
            s = inp[i - 1]
            sp, ss = side(p), side(s)
            if sp >= 0:
                if ss < 0:
                    out.append(s + (p - s) * (ss / (ss - sp)))
                out.append(p)
            elif ss >= 0:
                out.append(s + (p - s) * (ss / (ss - sp)))
    return np.array(out) if len(out) >= 3 else None


def _ghosts():
    """My own faint shard shapes over the upper line field (seeded)."""
    rng = np.random.default_rng(6707)
    G = []
    centres = [(14, 10), (44, 6), (78, 14), (30, 32), (62, 30), (90, 44), (50, 52)]
    for cx, cy in centres:
        L = rng.uniform(14, 30)
        th = rng.uniform(0, np.pi)
        w = L * rng.uniform(0.18, 0.32)
        d = np.array([np.cos(th), np.sin(th)]); n = np.array([-d[1], d[0]])
        c = np.array([cx, cy], float)
        G.append(np.array([c - d * L / 2 + n * w / 2, c + d * L / 2, c - d * L / 2 - n * w * 0.6]))
    return G


@el(67, "Red shard burst on grey chevron lines", SH, "panel", colors=_C67, role="a", mirror=False, z=4,
    texture=["none", 0, 0])
def _(k):
    for r in _D["red"]:
        if not r["hole"]:
            k.poly(_pts(r))


@el("067b", "Grey chevron lines, upper", TX, "panel", role="#bfaeab", mirror=False, z=1)
def _(k):
    for dark, P, u in _strips():
        if dark and u < _ULOW:
            k.poly(P)


@el("067h", "Grey chevron lines, lower", TX, "panel", role="#a99895", mirror=False, z=1)
def _(k):
    for dark, P, u in _strips():
        if dark and u >= _ULOW:
            k.poly(P)


@el("067c", "Faint chevron lines", TX, "panel", role="#f3eeec", mirror=False, z=1)
def _(k):
    for dark, P, u in _strips():
        if not dark:
            k.poly(P)


@el("067d", "Darker lines in faint shard shapes", TX, "panel", role="#9c8b88", mirror=False, z=2)
def _(k):
    G = _ghosts()
    for dark, P, u in _strips():
        if not dark:
            continue
        for g in G:
            c = _clip(P, g)
            if c is not None:
                k.poly(c)


@el("067e", "White band round the shards", SH, "panel", role="m", mirror=False, z=3)
def _(k):
    for name in ("red", "gray"):
        for r in _D[name]:
            if r["hole"]:  # the fit has no holes; slits open to the white outside
                continue
            P = _pts(r)
            k.poly(P)
            k.line(np.vstack([P, P[:1]]), 2 * _HALO)


@el("067g", "Translucent dark shards", SH, "panel", role="b", mirror=False, z=6, opacity=0.545)
def _(k):
    for r in _D["gray"]:
        if not r["hole"]:
            k.poly(_pts(r))
