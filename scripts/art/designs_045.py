"""Design 45: silver lightning bolts and needle fans on a black triangle-and-hex mosaic
(reference 062_789537378455861602.jpg, 417 x 626).

Every number is a measurement of the reference (px, converted to panel units: x * 100/417, y * 125/626; pixel
index i has its centre at i + 0.5). Mirrored about x 208.5 (silver-mask agreement 97.5%, best of 205-213; the
background mosaic is mirrored too, correlation 0.93 about the same axis). "JERSEY BACKGROUND" is masked out.
  silver    checks/fit_shapes.py (straight sides meeting at sharp corners): 7 regions on the left half, the top
            bolt pair, the big zigzag with its two inner zigzags and two side wedges, the needle fan. The silver
            fades to black towards the panel edge; where the fade drops under the mosaic's grey the fitted edge is
            not the shape's edge, so those sides are dropped and the two real sides next to them run on, straight,
            past the panel edge (checked against the brightened reference). Short caps at needle tips are replaced
            by the point where the two long sides meet. Base #f5f5f5.
  shading   the silver's brightness, measured over each silver region as a smooth degree-4 polynomial field (robust least squares over the
            region less its edge pixels; mean error 8.8 grey levels), as 22 nested darkening steps of black from 245 down to 12 grey levels; each step
            is one smooth outline (level line of that field) clipped exactly to the silver shapes, run 0.08 units
            past their edges so no light rim shows.
  gap       the dark channel between the big zigzag and the inner zigzags (y 150-365 px): black, under the silver
            (fitted on the channel the silver closes, 13 px).
  mosaic    a rectangular repeat 69.2 x 124.4 px (lattice search: correlation 0.874 over the left half against
            0.79 for a pure hex lattice), averaged over every clean repeat of the left half at 0.25 px. In it:
            two pointy-top hex outlines (fitted: centre (36.0, 30.4) r 10.71 lw 1.76 px and (1.3, 91.4) r 10.41
            lw 1.27 px, 57% of the triangle grey) and 176 marks fitted jointly to the averaged cell (up/down
            equilateral triangles 1.5-12 px and dots up to 3.6 px; blurred model against the cell, correlation
            0.978; marks sitting on the hex lines dropped). Triangles #1d1d1d on #020202. 3 x 2 repeats make one
            square tile (49.78 x 49.69 units).
            The app lays the tile without mirroring, so the right half repeats instead of mirroring (the look,
            scale and density are the same).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import T, TX, pat

_SX, _SY = 100 / 417, 125 / 626
_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d045.json")) as _f:
    _D = json.load(_f)

_C45 = ["#020202", "#f5f5f5", "#1d1d1d", "#ffffff"]

# ───────── mosaic tile ─────────
_CELL = _D["cell"]
_CW, _CH = _CELL["P"] * _SX, _CELL["Q"] * _SY          # one repeat, units
_S = (3 * _CW + 2 * _CH) / 2                          # tile side: 3 repeats across, 2 down
_SC = round(_S / 100, 5)


def _tile_xy(P):
    """Cell px (relative to the measured origin) -> tile units (tile x 0 / y 0 on the panel centre)."""
    P = np.asarray(P, float)
    ux = (_CELL["ox"] + P[:, 0]) * _SX
    uy = (_CELL["oy"] + P[:, 1]) * _SY
    return np.c_[(ux - 50) / (3 * _CW) * 100, (uy - 62.5) / (2 * _CH) * 100]


def _mark(kind, cx, cy, s):
    if kind == "dot":
        a = np.linspace(0, 2 * np.pi, 8, endpoint=False) + np.pi / 8
        return np.c_[cx + s / 2 * np.cos(a), cy + s / 2 * np.sin(a)]
    r = s / np.sqrt(3)
    a = np.radians([-90, 30, 150]) if kind == "up" else np.radians([90, -30, -150])
    return np.c_[cx + r * np.cos(a), cy + r * np.sin(a)]


def _repeats(P):
    """One cell's mark in all 3 x 2 repeats of the tile (tile units)."""
    Q = _tile_xy(P)
    return [Q + [i * 100 / 3, j * 50] for i in range(3) for j in range(2)]


@pat("d045-tri", "Triangle mosaic", TX, "triangles mosaic tribal geometric dots esports", scale=_SC)
def _():
    """Design 45's mosaic: 176 triangles and dots per 69.2 x 124.4 px repeat, 3 x 2 repeats per tile."""
    k = T()
    for kind, cx, cy, s in _D["marks"]:
        for Q in _repeats(_mark(kind, cx, cy, s)):
            k.poly(Q)
    return k


@pat("d045-hex", "Mosaic hex outlines", TX, "hexagon outline mosaic geometric esports", scale=_SC)
def _():
    """The mosaic's two pointy-top hex outlines per repeat, each side one mitred band."""
    k = T()
    for cx, cy, r, lw, _amp, _bg in _D["hex"].values():
        a = np.radians(np.arange(7) * 60 - 90)
        Po = np.c_[cx + (r + lw / 2) * np.cos(a), cy + (r + lw / 2) * np.sin(a)]
        Pi = np.c_[cx + (r - lw / 2) * np.cos(a), cy + (r - lw / 2) * np.sin(a)]
        for i in range(6):
            for Q in _repeats([Po[i], Po[i + 1], Pi[i + 1], Pi[i]]):
                k.poly(Q)
    return k


# ───────── the pieces ─────────
_SILVER = [np.array(P) for P in _D["silver"]]


def _left(P):
    """Clip a polygon to the left half (x <= 50): the app adds the mirrored copy."""
    P = np.asarray(P, float)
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


@el(45, "Silver bolts on black triangle mosaic", SK, "panel", colors=_C45, role="a", mirror=True, z=3,
    texture=[["es-tx-d045-tri", _SC, 1.0, "#1d1d1d"],
             ["es-tx-d045-hex", _SC, 1.0, "#111111"]])
def _(k):
    for P in _SILVER:
        k.poly(_left(P))


@el("045g", "Dark channel inside the zigzag", SK, "panel", role="#000000", mirror=True, z=2)
def _(k):
    for P in _D["gap"]:
        k.poly(_left(P))


def _step(polys):
    def draw(k):
        for P in polys:
            Q = _left(P)
            if len(Q) >= 3:
                k.poly(Q)
    return draw


for _i, _L in enumerate(_D["shade"]):
    el(f"045s{_i:02d}", "Silver shading", SK, "panel", role="#000000", mirror=True, z=4,
       opacity=round(_L["alpha"], 4))(_step(_L["polys"]))
