"""Design 109: red-to-orange blade stripes on a vignetted charcoal honeycomb, a grey gradient yoke with two orange
zigzag lines (reference "esport template/images/176_880313058412982033.jpg", 417 x 626 px). Left out: "JERSEY
VECTOR" (the honeycomb and vignette are continued under it).

Mirror-symmetric about pixel column 208 (left/right mean difference 7 levels, all JPEG/hex noise); everything is
measured on the left half. Pixel-centre coordinates -> panel units: (x + .5) 100/417, (y + .5) 125/626.
Scratch scripts: scratchpad d109/s/. Numbers in ref_data/d109.json.
  stripes   8 straight-sided shapes (two zigzag lines on the yoke, six blades on the side). Every side is a
            least-squares line through sub-pixel edge crossings of a stripe-membership field (R - 1.6 G), rms
            0.10-0.46 px per side; corners where neighbouring lines meet; ends at the image border run on past it.
            Needle tips: the sides fade into the background before they meet, so each tip is placed where the
            stripe's centre-line contrast ends (scratch tips.py) and the sides run straight to it.
  colours   red #fb0901, orange #fa7a14 (medians of the brightest pixels), black fade.
            Per stripe two linear ramps fitted to its pixels (robust least squares, clipped 0-1):
              orange share w = (G/R) / 0.49   (rms 0.11-0.13)      brightness f = R / 252   (rms 0.09-0.23)
            drawn as 10 stacked orange steps (role b) clipped to the stripes where w >= (i - .5)/10, then 12 stacked
            black steps where 1 - f >= (i - .5)/12; each step's opacity makes the stack reach i/n. Stripes are cut
            as ear-clipped triangles (one piece each step), so no cut leaves a zero-width bridge.
  yoke      grey shield: top-left edge, a steep side and a slant to the centre point (50, 54.75), three fitted
            lines (rms 0.19 px each, blue-channel edge with a local mid-level threshold). Grey depends on x only:
            level 26 up to x 9.4, then 31 + 1.864 (x - 12.11) to 102 at the centre (column medians) -> 14 opaque
            steps of fixed grey, each from its x to the centre.
  honeycomb flat-top cells: column pitch 3.8805, row 4.0717 units (lattice fit to the cell centres, 16.182 x
            20.391 px), a column centred at x 51.82 with a cell at y 3.91; lines 1.0 units (coverage 0.457 matches
            the reference's 0.458). Tile: 10 column pairs x 19 rows (77.61 x 77.36 units -> 77.49, 0.2 % stretch).
            Colours at the vignette peak: cells #2a3034 (base), lines #6a3717.
  vignette  line brightness g = exp(-(|x - 50| / 29.57)^2.232 - ((y - 60.55) / 46.42)^2) (robust fit to 4164 blocks,
            rms 0.24 in log) -> 14 stacked black steps outside nested level curves (equal steps in g).
  check     IoU stripes 0.855, grey 0.803 (render resized to the reference); background brightness per block
            within 7 levels on average. 52 pieces (the fades need the steps).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import TX, T, pat

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d109.json")) as _f:
    _D = json.load(_f)

_C109 = ["#2a3034", "#fb0901", "#fa7a14", "#ffffff"]
_ST = _D["stripes"]


# ───────── honeycomb tile ─────────
_HX = _D["hex"]
_NXP, _NYR = 10, 19
_TILE = round((_NXP * 2 * _HX["col"] + _NYR * _HX["row"]) / 2, 4)


@pat("d109-hex", "Brown honeycomb lines (design 109)", TX, "honeycomb hex hexagon mesh lines flat esports",
     scale=round(_TILE / 100, 5))
def _():
    """Flat-top cells, 10 column pairs across and 19 rows down the tile. Tile (0, 0) sits on the panel centre, so
    the measured cell (x0, y0) is wrapped into the tile from there. Each cell owns its top side and its two upper
    slants, each an even band run on 0.3 w past its ends so three bands close each joint."""
    k = T()
    cw = 100 / (2 * _NXP)          # one column step, tile units
    rh = 100 / _NYR                # one row
    w = cw / 0.75                  # cell width (flat-top: columns are 3/4 of a width apart)
    lw = _HX["lw"] / _TILE * 100
    e = 0.3 * lw
    cx0 = ((_HX["x0"] - 50) / _TILE * 100) % (2 * cw)
    cy0 = ((_HX["y0"] - 62.5) / _TILE * 100) % rh
    for c in range(-1, 2 * _NXP + 1):
        xc = cx0 + c * cw
        for r in range(-1, _NYR + 1):
            yc = cy0 + r * rh + (rh / 2) * (c % 2)
            if not (0 <= xc < 100 and 0 <= yc < 100):
                continue
            V = {"l": (xc - w / 2, yc), "tl": (xc - w / 4, yc - rh / 2), "tr": (xc + w / 4, yc - rh / 2), "r": (xc + w / 2, yc)}
            for p, q in ((V["tl"], V["tr"]), (V["l"], V["tl"]), (V["tr"], V["r"])):
                p, q = np.array(p), np.array(q)
                d = (q - p) / np.linalg.norm(q - p)
                nn = np.array([-d[1], d[0]]) * lw / 2
                a, b = p - d * e, q + d * e
                k.poly([a + nn, b + nn, b - nn, a - nn])
    return k


# ───────── helpers ─────────
def _clip(P, a, b, c):
    """Part of polygon P where a x + b y >= c (Sutherland-Hodgman, one half-plane)."""
    P = np.asarray(P, float)
    out = []
    n = len(P)
    for i in range(n):
        p, q = P[i - 1], P[i]
        fp, fq = a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out)


def _area(P):
    return 0.5 * abs(np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]))


def _triangles(P):
    """Ear-clipping triangulation of a simple polygon (so a half-plane cut of each part is convex: no zero-width
    bridges). The parts go into one piece, whose single outline fill joins them without seams."""
    P = [np.asarray(p, float) for p in P]
    if 0.5 * sum(P[i - 1][0] * P[i][1] - P[i][0] * P[i - 1][1] for i in range(len(P))) < 0:
        P = P[::-1]
    out = []

    def inside(p, a, b, c):
        d1 = np.cross(b - a, p - a); d2 = np.cross(c - b, p - b); d3 = np.cross(a - c, p - c)
        return d1 >= -1e-12 and d2 >= -1e-12 and d3 >= -1e-12
    while len(P) > 3:
        n = len(P)
        for i in range(n):
            a, b, c = P[i - 1], P[i], P[(i + 1) % n]
            if np.cross(b - a, c - b) <= 1e-12:
                continue
            if any(inside(P[j], a, b, c) for j in range(n) if j not in (i - 1 if i else n - 1, i, (i + 1) % n)):
                continue
            out.append(np.array([a, b, c]))
            del P[i]
            break
        else:
            raise ValueError("no ear")
    out.append(np.array(P))
    return out


def _stack(n):
    """Opacity of step i (1..n) so that the stack reaches i / n."""
    return [1.0 if i == n else round(1 - (1 - i / n) / (1 - (i - 1) / n), 4) for i in range(1, n + 1)]


# ───────── vignette: black outside nested level curves of the measured brightness falloff ─────────
_VG = _D["vignette"]


def _vig_half(T):
    """Outside the curve (|x-50|/ax)^ex + ((y-y0)/ay)^2 = T, within the padded panel. Cut at y0 into an upper and a
    lower polygon (one piece, so the cut has no seam). Each: the panel corners on its side, then the curve's right
    half out from the cut and its left half back (meeting on the axis where the curve closes inside the panel)."""
    ax, y0, ay, ex = _VG["ax"], _VG["y0"], _VG["ay"], _VG["ex"]
    out = []
    for ye in (-1.0, 126.0):
        sgn = -1 if ye < y0 else 1
        y_end = y0 + sgn * ay * np.sqrt(T)
        closes = (y_end - ye) * sgn < 0          # the curve meets the axis inside the panel
        y_stop = y_end if closes else ye
        ys = np.linspace(y0, y_stop, 400)[:-1] if closes else np.linspace(y0, y_stop, 400)
        ds = ax * np.clip(T - ((ys - y0) / ay) ** 2, 0, None) ** (1 / ex)
        Rc = np.c_[np.minimum(50 + ds, 101), ys]
        Lc = np.c_[np.maximum(50 - ds, -1), ys][::-1]
        mid = [[50.0, y_end]] if closes else []
        P = np.vstack([[[-1, y0], [-1, ye], [101, ye], [101, y0]], Rc, *([mid] if mid else []), Lc])
        if sgn < 0:
            P = P[::-1]
        out.append(P)
    return out


_NV = 14   # step i darkens where 1 - g >= (i - .5) / _NV, stacked so the darkness reaches i / _NV
for _i, _op in enumerate(_stack(_NV), 1):
    el(f"109v{_i:02d}", "Vignette darkening the honeycomb", TX, "panel", role="#000000", mirror=False, z=_i,
       opacity=None if _op >= 1 else _op)(
        lambda k, T=float(-np.log(1 - (_i - 0.5) / _NV)): [k.poly(P) for P in _vig_half(T)])


# ───────── grey yoke ─────────
_YK = np.array(_D["yoke"], float)
_YG = _D["yoke_grey"]


def _yoke():
    s_ = (_YK[-1][1] - _YK[-2][1]) / (_YK[-1][0] - _YK[-2][0])
    # the tip on the axis, then 0.3 units on along the mirrored slant (the copy covers the same), up the overlap
    return np.vstack([_YK, [[50.3, _YK[-1][1] - 0.3 * s_], [50.3, -1.0]]])


def _grey_x(level):
    """Where the yoke's grey reaches this level (grey = b + slope (x - u0) beyond the flat dark part)."""
    return _YG["u0"] + (level - _YG["b"]) / _YG["slope"]


_NY = 14
_DY = (102 - _YG["lo"]) / _NY

el("109y", "Grey gradient yoke", PA, "panel", role="#1a1a1a", mirror=True, z=20)(lambda k: k.poly(_yoke()))
for _i in range(1, _NY + 1):
    _lv = _YG["lo"] + _i * _DY
    _hexg = "#%02x%02x%02x" % ((int(round(_lv)),) * 3)
    el(f"109y{_i:02d}", "Grey gradient yoke", PA, "panel", role=_hexg, mirror=True, z=20 + _i)(
        lambda k, x0=_grey_x(_lv - _DY / 2): k.poly(_clip(_yoke(), 1, 0, x0)))


# ───────── stripes ─────────
def _stripes():
    return {n: np.array(s["pts"], float) for n, s in _ST.items()}


@el(109, "Red-orange blades on a charcoal honeycomb", BL, "panel", colors=_C109, role="a", mirror=True, z=40,
    texture=["es-tx-d109-hex", round(_TILE / 100, 5), 1.0, "#6a3717"])
def _(k):
    for P in _stripes().values():
        k.poly(P)


def _ramp_pieces(k, key, level, invert):
    """Each stripe clipped to where its linear ramp passes `level` (ramp >= level, or 1 - ramp >= level)."""
    for n, P in _stripes().items():
        c0, cx, cy = _ST[n][key]
        for Tr in _triangles(P):
            if invert:   # 1 - (c0 + cx x + cy y) >= level  <=>  -cx x - cy y >= level - 1 + c0
                Q = _clip(Tr, -cx, -cy, level - 1 + c0)
            else:
                Q = _clip(Tr, cx, cy, level - c0)
            if len(Q) >= 3 and _area(Q) > 1e-4:
                k.poly(Q)


_NO = 10
for _i, _op in enumerate(_stack(_NO), 1):
    el(f"109o{_i:02d}", "Orange glow along the blades", BL, "panel", role="b", mirror=True, z=40 + _i,
       opacity=None if _op >= 1 else _op)(lambda k, lv=(_i - 0.5) / _NO: _ramp_pieces(k, "orange", lv, False))
_NF = 12
for _i, _op in enumerate(_stack(_NF), 1):
    el(f"109f{_i:02d}", "Blades fading to black", BL, "panel", role="#000000", mirror=True, z=60 + _i,
       opacity=None if _op >= 1 else _op)(lambda k, lv=(_i - 0.5) / _NF: _ramp_pieces(k, "fade", lv, True))
