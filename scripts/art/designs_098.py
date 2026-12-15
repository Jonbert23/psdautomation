"""Design 98: navy side panels with bright blue edge strips and two claw notches, blue diagonal bars, on a black
field of grey cube-line pattern (reference "esport template/images/156_658651514288926519.jpg", 905 x 1200 px).

Measured, not traced (scratchpad d098/: clean.py, polyfit.py, shapes.py, t1.py-t6.py). All numbers are in the
reference's pixel-index coordinates (ref_data/d098.json); _u maps them to panel units ((x + .5) 100/905,
(y + .5) 125/1200). Mirrored about x 452.0 (flip-difference minimum of the navy and the bright masks; the right half
is a pixel mirror of the left). Not drawn: the "EPS BACKGROUND VECTOR" box (blanked before measuring).
  colours   black #000000 (base), navy #02182f, bars #0b3a6e, bright strips #108ad2, pattern #333333 (medians)
  shapes    every side is a straight line fitted by trimmed least squares to the sub-pixel colour edge (rms 0.0-0.4 px
            for the strips and bars, 0.15 px for the panel's vertical edge, 0.55-1.3 px where the panel meets the
            black through its soft shadow); corners are where neighbouring lines meet:
            navy panel: the top slant, the edge x 243.2 with two black notches (tips at (92.1, 603.0) and
            (80.3, 863.7)); bright strips: a blade down the top slant into the edge, the notches' upper and lower
            sides, the hem; bars: three slanted bars ending at x 202.5 and a fourth that runs into a spike at x 215.5
  cubes     a rhombille line pattern (the "tumbling cubes"): 6-line junctions on the lattice (48.35, 0), (24.175, 41.3)
            (folded-average sharpness over the open black, 0.05 px steps), one at (4.7, 30.4) (phase correlation with
            the drawn pattern), each joined to the centres of its six triangles; lines 1.0 px (profile integral
            over the dots' grey, 1.15 px, eased to match the field's mean grey 6.2), dots r 3.45 px at the junctions and 2.05 px at the triangle centres (half-height
            radius). Tile: 8 x 5 rectangular periods (386.8 x 413 px = 42.74 x 43.02 units), drawn square at
            42.88 units (0.33 % either way).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import GE, T, pat

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d098.json")) as _f:
    _D = json.load(_f)

_S = _D["shapes"]
_COL = _D["colours"]
_C98 = [_COL["black"], _COL["navy"], _COL["bright"], _COL["lettering"]]
_W, _H = _D["size"]


def _u(P):
    P = np.asarray(P, float).reshape(-1, 2)
    return np.c_[(P[:, 0] + 0.5) * 100 / _W, (P[:, 1] + 0.5) * 125 / _H]


# ── the cube pattern ──
_CB = _D["cubes"]
_A1, _A2 = np.array(_CB["a1"], float), np.array(_CB["a2"], float)
_PW, _PH = _CB["nx"] * _A1[0], _CB["ny"] * 2 * _A2[1]          # the tile in px (386.8 x 413.0)
_TILE = ((_PW * 100 / _W) + (_PH * 125 / _H)) / 2              # 42.88 units
_KX, _KY = 100 / _PW, 100 / _PH                                # px -> tile units


def _disc(c, r, n=16):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False) + np.pi / n
    return np.c_[c[0] + r * np.cos(t), c[1] + r * np.sin(t)]


def _seg(p, q, w):
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = (q - p) / np.linalg.norm(q - p)
    n = np.array([-d[1], d[0]]) * w / 2
    return np.array([p + n, q + n, q - n, p - n])


@pat("d098-cubes", "Grey tumbling-cube lines with dots", GE,
     "cube tumbling blocks rhombille hex lines dots grid tech esports", scale=round(_TILE / 100, 5))
def _():
    """One tile = 8 x 5 rectangular periods of the pattern in px, mapped onto the tile. Tile (0, 0) is the panel centre
    (px (452.0, 599.5)); every 6-line junction in the tile owns its six lines (to its triangles' centres) and the
    dots of its up and down triangle centres."""
    k = T()
    centre = np.array([_D["axis"], 62.5 * _H / 125 - 0.5])
    o = np.array(_CB["origin"], float) - centre
    M = np.array([_A1, _A2]).T
    nbr = [(_A1 + _A2) / 3, (2 * _A2 - _A1) / 3, (_A2 - 2 * _A1) / 3, -(_A1 + _A2) / 3, (_A1 - 2 * _A2) / 3, (2 * _A1 - _A2) / 3]
    w = _CB["line"]
    sc = np.array([_KX, _KY])
    seen = set()
    for i in range(-40, 40):
        for j in range(-40, 40):
            B = o + i * _A1 + j * _A2
            t = np.array([B[0] % _PW, B[1] % _PH])
            key = (round(t[0], 3), round(t[1], 3))
            if key in seen or not (abs(B[0]) < 3 * _PW and abs(B[1]) < 3 * _PH):
                continue
            seen.add(key)
            for d in nbr:
                k.poly(_seg(t, t + d, w) * sc)
            k.poly(_disc(t, _CB["r_big"]) * sc)
            for d in nbr[:2]:
                k.poly(_disc(t + d, _CB["r_small"]) * sc)
    assert len(seen) == _CB["nx"] * _CB["ny"] * 2, len(seen)
    return k


@el(98, "Navy claw panels with blue strips on cube grid", PA, "panel", colors=_C98, role="a", mirror=True, z=1,
    texture=["es-tx-d098-cubes", round(_TILE / 100, 5), 1.0, _CB["ink"]])
def _(k):
    k.poly(_u(_S["navy"]))


@el("098m", "Blue diagonal bars on the panels", PA, "panel", role=_COL["mid"], mirror=True, z=2)
def _(k):
    for n in ("M1", "M2", "M3", "M4"):
        k.poly(_u(_S[n]))


@el("098b", "Bright blue edge strips and claw blades", PA, "panel", role="b", mirror=True, z=3)
def _(k):
    for n in ("B1", "B2", "B3"):
        k.poly(_u(_S[n]))
