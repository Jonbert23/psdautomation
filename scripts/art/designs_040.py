"""Design 40: white honeycomb top over a royal blue hem, broken by a burst of dark blue, sky blue and white shards
(reference "esport template/images/057_1043216701187551853.jpg", 409 x 626 px). Asymmetric: drawn whole,
mirror=False everywhere. Every number is measured on the reference's pixels and mapped to panel units by
x * 100/409, y * 125/626. Scratch scripts: scratchpad d040/.

  colours    white #ffffff (base), royal blue #13129c (median of the eroded blue), sky blue #2ba9e3 (median 43,169,227,
             nudged to the shards' clean interiors), honeycomb lines #c9c9c9
  shards     checks/fit_shapes.py on the flat colours (nearest palette colour, straight sides, sharp corners; worst fit
             0.6 px): blue 25 regions, sky blue and white islands. Painted in nesting order: every region is drawn
             after the regions it lies inside (point-in-outline tests), so islands sit on what surrounds them; one
             piece per colour and nesting level. The white ground itself is the base colour (not drawn).
  honeycomb  pointy-top cell lines, lattice from the autocorrelation (8 cells 193.23 px, 8 rows 167.50 px: pitch
             24.153 px = 5.905 units, row 20.937 px = 4.181 units), template correlation 0.937 at 1.5 px lines
             (0.33 units); cells centred at x 10.4 px in the rows at y 22.0 + 41.87 j px. Line contrast in the white
             (95th percentile per 20 rows): 41 levels at the top, falling linearly to nothing by y ~300 px: a band
             centred on the top edge, one tile (58.79 units) each way. Tile 10 x 14 cells (pitch and row within 0.45 %),
             anchored on the cell at x 49.8, y 21.1 units.
  fitting    checks/fit_shapes_d040.py (a copy that never fits curves: every side is straight). Sky blue regions whose
             own mean colour is purple-grey (JPEG blends along blue/white edges) and white specks under 10 px^2 are
             dropped; sky blue is drawn 0.1 units larger under the royal blue beside it (no seam); sides along the
             image border are pushed 0.5 units past the panel edge.
  check      IoU white 0.977, royal blue 0.958, sky blue 0.770 (thin slivers: the misses are their 1 px edges);
             honeycomb darkness per 20 rows within 0.6 levels of the reference.
"""
import json
import os

import cv2
import numpy as np

from elements import *  # noqa: F401,F403
from patterns import T, TX, pat

_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DIR, "d040.json")) as _f:
    _D = json.load(_f)

_C40 = ["#ffffff", "#13129c", "#2ba9e3", "#13129c"]
_COL = {"dark": "a", "light": "b", "white": "m"}
_MIN_AREA = {"dark": 0.0, "light": 0.0, "white": 0.49}   # units^2 (10 px^2): smaller white specks are JPEG fringes
_GROW = 0.1   # units: sky blue is drawn this much larger, under the royal blue beside it, so their shared edge has no gap


def _is_sky(hexcol):
    """A sky-blue region by its own mean colour; the purple-grey slivers along blue/white edges are JPEG blends."""
    r, g = int(hexcol[1:3], 16), int(hexcol[3:5], 16)
    return r < 100 and g > 125

# ── honeycomb ──
_HEX_L = 58.79
_NX, _NY = 10, 14
_ANCHOR = (2.5428 + 8 * 5.9054, 4.393 + 4 * 4.1807)   # a cell centre in a measured row (cells off the seam)
_BAND = 0.0                                           # the fade's centre: the top edge


@pat("d040-hex", "Grey honeycomb lines", TX, "honeycomb hex hexagon mesh lines", scale=round(_HEX_L / 100, 5))
def _():
    k = T()
    w, r = 100 / _NX, 100 / _NY
    R = r / 1.5
    lw = 0.33 / _HEX_L * 100
    e = 0.3 * lw
    oy = _BAND - _HEX_L / 2                          # a band texture's tiles start half a tile above its centre
    ax = ((_ANCHOR[0] - 50) / _HEX_L * 100) % w
    ay = ((_ANCHOR[1] - oy) / _HEX_L * 100) % 100
    for j in range(_NY):
        cy = ay + j * r
        shift = 0 if j % 2 == 0 else w / 2
        for i in range(_NX):
            cx = ax + i * w + shift
            V = {"t": (cx, cy - R), "ur": (cx + w / 2, cy - R / 2), "ll": (cx - w / 2, cy + R / 2), "ul": (cx - w / 2, cy - R / 2)}
            for p, q in ((V["ul"], V["t"]), (V["t"], V["ur"]), (V["ll"], V["ul"])):
                p, q = np.array(p), np.array(q)
                d = (q - p) / np.linalg.norm(q - p)
                nv = np.array([-d[1], d[0]]) * lw / 2
                a0, b0 = p - d * e, q + d * e
                k.poly([a0 + nv, b0 + nv, b0 - nv, a0 - nv])
    return k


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


def _grow(P, d):
    """Polygon P pushed out by d (mitred, the mitre capped at 2 d so needle tips grow by at most 2 d)."""
    P = np.asarray(P, float)
    a = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
    s = 1.0 if a > 0 else -1.0
    e0 = P - np.roll(P, 1, 0)
    e1 = np.roll(P, -1, 0) - P
    n0 = np.c_[e0[:, 1], -e0[:, 0]] / (np.hypot(*e0.T)[:, None] + 1e-12) * s
    n1 = np.c_[e1[:, 1], -e1[:, 0]] / (np.hypot(*e1.T)[:, None] + 1e-12) * s
    m = n0 + n1
    m /= np.hypot(*m.T)[:, None] + 1e-12
    cos = np.clip((m * n1).sum(1), 0.5, 1.0)
    return P + m * (d / cos)[:, None]


def _inner_point(P):
    """A point well inside polygon P (the deepest pixel of its mask at 20 px per unit)."""
    s = 20
    x0, y0 = P.min(0) - 1
    Q = (P - [x0, y0]) * s
    w, h = int(Q[:, 0].max()) + 3, int(Q[:, 1].max()) + 3
    m = np.zeros((h, w), np.uint8)
    cv2.fillPoly(m, [np.round(Q * 16).astype(np.int32)], 1, shift=4)
    dt = cv2.distanceTransform(m, cv2.DIST_L2, 3)
    yy, xx = np.unravel_index(np.argmax(dt), dt.shape)
    return np.array([xx / s + x0, yy / s + y0])


def _regions():
    regs = []
    for name in ("dark", "light", "white"):
        for r in _D[name]:
            if r["hole"] or r["area"] < _MIN_AREA[name] or (name == "light" and not _is_sky(r["colour"])):
                continue
            P = _outline(r)
            # sides fitted along the image border stop a hair inside it: put them out past the panel edge
            for c, lo, hi in ((0, 0.0, 100.0), (1, 0.0, 125.0)):
                P[P[:, c] < lo + 0.3, c] = lo - 0.5
                P[P[:, c] > hi - 0.3, c] = hi + 0.5
            regs.append(dict(name=name, P=P, area=r["area"]))
    base = max((r for r in regs if r["name"] == "white"), key=lambda r: r["area"])
    regs = [r for r in regs if r is not base]
    for r in regs:
        p = _inner_point(r["P"])
        r["depth"] = sum(1 for o in regs if o is not r and o["area"] > r["area"]
                         and cv2.pointPolygonTest(o["P"].astype(np.float32), (float(p[0]), float(p[1])), False) > 0)
    return regs


_REGS = _regions()
_LEVELS = sorted({(r["depth"], r["name"]) for r in _REGS})
_NAMES = {"dark": "Royal blue shards", "light": "Sky blue shards", "white": "White shard gaps"}

for _i, (_dep, _name) in enumerate(_LEVELS):
    def _mk(dep, name):
        def draw(k):
            for r in _REGS:
                if r["depth"] == dep and r["name"] == name:
                    k.poly(_grow(r["P"], _GROW) if name == "light" else r["P"])
        return draw
    _kw = dict(colors=_C40, texture=["es-tx-d040-hex", round(_HEX_L / 100, 5), 1.0, "#c9c9c9", _BAND, 1]) if _i == 0 else {}
    el(40 if _i == 0 else f"040{chr(97 + _i)}", "Blue shard burst on white honeycomb" if _i == 0 else f"{_NAMES[_name]} (level {_dep})",
       SH, "panel", role=_COL[_name], mirror=False, z=1 + 3 * _dep + ("light", "dark", "white").index(_name), **_kw)(_mk(_dep, _name))
