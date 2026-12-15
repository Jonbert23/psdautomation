"""Design 12: white shirt with angular black side panels, blue-grey shadow strips, a dotted black side insert, a
shoulder bar ending in speed hatching, and a honeycomb that fades in from mid-chest to the hem.

Reference "esport template/images/004_1065382855645658620.jpg" (1334 x 2000 px), mirrored about x 666.5 px (black
666.5, grey 666.25 by mirror fits). Not drawn: the polo collar mock-up (black collar points, grey neck, zip), the
"EPS VECTOR" lettering and the FREEPIK watermarks (closed over before measuring).

Measured, not traced (scratchpad d012/: clean.py, lines.py, hatch.py, hexcell.py, hexbound.py). All numbers are in the
reference's pixel-index coordinates (ref_data/d012.json); _p12 maps them to panel units ((x + .5) 100/1334,
(y + .5) 125/2000).
  colours   black #000000, blue-grey #97abb6 (median of the strips), white base; honeycomb lines #d5d5d5 at the hem
  edges     every side of every shape is a straight line, fitted by trimmed least squares to the sub-pixel edge
            (black sides rms 0.04-0.18 px, grey 0.1-0.9 px over 30-840 points); corners are where two lines meet.
            black: the big upper panel (4 sides + panel edges), the dotted insert (a parallelogram, vertical sides
            x 50.92 / 183.5), the lower panel (vertical inner side x 52.5, a cut to the hem, slanted outer side)
            grey: a strip down the upper panel's edge with the shoulder bar, a strip under the panel's long diagonal,
            a strip beside the lower panel; each runs on under the black (drawn below it)
  hatch     7 strokes 36.2 x 3.35 px along (-0.6255, 0.7805), centres every (11.568, -3.51) from (374.55, 173.12);
            the bar ends 3.3 px before the first stroke's centre line (profile across the strokes)
  dots      4 x 4 white dots r 4.65 px: x 78.285 + 25.067 i, y 1088.47 - 31.43 i + 35.585 j (centroids, spread 0.05 px)
  honeycomb pointy-top cells, centres every 39.846 px across and 35.13 px down (autocorrelation peaks at 10-16
            repeats), alternate rows shifted half a cell; tip 23.34, half side 11.79 (fitted edges of the averaged
            cell from 217 repeats), lines 3.75 px (4.08 by area over peak, eased to match the
            reference's mean line darkness, which the blur-flattened peak overstates); one centre at (665.887, 1578.79). Line contrast grows linearly
            down the shirt, 0.0309 grey levels a px from nothing at y 635 to 42 at the hem (side midpoints of every
            row): the texture's fade band, full at the hem. Tile: 22 cells across x 30 rows (65.71 x 65.87 units,
            drawn as one square of 65.79: 0.12% each way). The cells show only inside a clip: x 236.5 down to
            y 1096.5, a side parallel to the insert's lower edge (x = 935 - 0.637 y) out to (183.7, 1179.4), then
            x = 0.19 y - 40.4 to the hem (lower envelope of the leftmost line pixels); outside it the base is
            painted plain.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import TX, T, pat

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d012.json")) as _f:
    _D12 = json.load(_f)

_C12 = ["#ffffff", "#000000", "#97abb6", "#000000"]
_W, _H = 1334.0, 2000.0
_L = {k: (np.array(v["c"], float), np.array(v["d"], float)) for k, v in _D12["lines"].items()}


def _p12(P):
    P = np.asarray(P, float).reshape(-1, 2)
    return np.c_[(P[:, 0] + 0.5) * 100 / _W, (P[:, 1] + 0.5) * 125 / _H]


def _x(a, b):
    """Where two measured lines meet (px)."""
    (p, u), (q, v) = (_L[a] if isinstance(a, str) else a), (_L[b] if isinstance(b, str) else b)
    t = np.linalg.solve(np.array([u, -v]).T, q - p)
    return p + t[0] * u


def _at_y(name, y):
    p, u = _L[name]
    return p + u * (y - p[1]) / u[1]


def _at_x(name, x):
    p, u = _L[name]
    return p + u * (x - p[0]) / u[0]


def _vline(x):
    return (np.array([x, 0.0]), np.array([0.0, 1.0]))


# ── black ──
def _black_upper():
    return [[-20, -20], _at_y("A_top_right", -20), _x("A_top_right", "A_lower"), _x("A_lower", "A_side"),
            _x("A_side", "A_diag"), _at_x("A_diag", -20)]


def _black_insert():
    return [_x("B_left", "B_top"), _x("B_top", "B_right"), _x("B_right", "B_bot"), _x("B_bot", "B_left")]


def _black_lower():
    return [_x("C_tipleft", "C_right"), _at_y("C_right", 2030), [-20, 2030], _at_x("C_cut", -20),
            _x("C_cut", "C_left"), _x("C_left", "C_tipleft")]


# ── grey (each runs on under the black) ──
def _grey_strip():
    top = _at_y("A_top_right", -20)
    return [_at_y("G_strip_out", -20), _x("G_strip_out", "A_lower"), _x("A_top_right", "A_lower"), top - [10, 0]]


def _grey_bar():
    hd = _D12["hatch"]
    d = np.array(hd["dir"], float)
    d /= np.linalg.norm(d)
    n = np.array([d[1], -d[0]])
    end = (np.array(hd["c0"]) + n * hd["bar_end_u"], d)
    p, u = _L["G_strip_out"]
    left = (p - [8, 0], u)  # inside the strip
    return [_x(left, "G_bar_top"), _x("G_bar_top", end), _x(end, "G_bar_bot"), _x("G_bar_bot", left)]


def _grey_mid():
    return [_x("G_mid_top", "G_mid_out"), _at_x("G_mid_out", -20), [-20, 860], _at_y("G_mid_top", 430)]


def _grey_lower():
    return [_x("G_low_tipleft", "G_low_right"), _at_y("G_low_right", 2030), [200, 2030], [150, 1400],
            _x("G_low_tipleft", "C_right")]


def _hatch():
    hd = _D12["hatch"]
    d = np.array(hd["dir"], float)
    d /= np.linalg.norm(d)
    n = np.array([d[1], -d[0]])
    e = np.array(hd["step"], float)
    e /= np.linalg.norm(e)  # the row of strokes: their ends are cut along it
    s = (hd["w"] / 2) / abs(e @ n)
    out = []
    for i in range(hd["n"]):
        c = np.array(hd["c0"]) + i * np.array(hd["step"])
        a, b = c - d * hd["len"] / 2, c + d * hd["len"] / 2
        out.append([a - e * s, a + e * s, b + e * s, b - e * s])
    return out


def _dots():
    dd = _D12["dots"]
    t = np.linspace(0, 2 * np.pi, 48, endpoint=False)
    out = []
    for i in range(dd["cols"]):
        for j in range(dd["rows"]):
            c = np.array([dd["x0"] + dd["dx"] * i, dd["y0"] + dd["dy_col"] * i + dd["dy_row"] * j])
            out.append(c + dd["r"] * np.c_[np.cos(t), np.sin(t)])
    return out


# ── honeycomb ──
_HX = _D12["hex"]
_HPX, _HROW, _HR, _HS, _HW = _HX["px"], _HX["row"], _HX["R"], _HX["h"], _HX["w"]
_NCX, _NRY = 22, 30
_TW = _NCX * _HPX * 100 / _W           # 65.71 units
_TH = _NRY * _HROW * 125 / _H          # 65.87 units
_TILE = (_TW + _TH) / 2                # 65.79 units
_Y_FADE0 = (_HX["fade_zero_y"] + 0.5) * 125 / _H  # 39.72 units: no lines above
_NB = (125 - _Y_FADE0) / _TILE         # the fade band: full at the hem (y 125), nothing at _Y_FADE0
_HINK = "#%02x%02x%02x" % ((round(255 - _HX["contrast_per_px"] * (1999.5 - _HX["fade_zero_y"])),) * 3)


@pat("d012-hex", "Honeycomb outlines (design 12)", TX, "honeycomb hex hexagon mesh lines esports", scale=_TILE / 100)
def _():
    """Pointy-top cells, 22 across and 30 rows down the tile, drawn in the reference's pixels and mapped onto the
    tile. The tile's origin (the app puts it at the fade band's centre, x on the panel centre) is the pixel point
    (666.0, y0); every cell owns its left side and its two upper slants, each an even band run on 0.3 w past its
    ends so three bands close each joint."""
    k = T()
    y0 = (125 - _NB * _TILE / 2) * _H / 125 - 0.5
    cx0, cy0 = _HX["centre"]
    ox = cx0 - 666.0
    oy = (cy0 - y0) % (2 * _HROW)  # an unshifted row's centre, below the origin
    sx, sy = 100 / (_NCX * _HPX), 100 / (_NRY * _HROW)
    e = 0.3 * _HW
    for r in range(-1, _NRY + 1):
        yc = oy + (r - 0) * _HROW
        shift = (_HPX / 2) * (r % 2)
        for i in range(-1, _NCX + 1):
            xc = ox + i * _HPX + shift
            if not (0 <= xc < _NCX * _HPX and 0 <= yc < _NRY * _HROW):
                continue
            V = {"t": (xc, yc - _HR), "ur": (xc + _HPX / 2, yc - _HS), "ul": (xc - _HPX / 2, yc - _HS), "ll": (xc - _HPX / 2, yc + _HS)}
            for p, q in ((V["ul"], V["t"]), (V["t"], V["ur"]), (V["ll"], V["ul"])):
                p, q = np.array(p), np.array(q)
                d = (q - p) / np.linalg.norm(q - p)
                nn = np.array([-d[1], d[0]]) * _HW / 2
                a, b = p - d * e, q + d * e
                k.poly(np.array([a + nn, b + nn, b - nn, a - nn]) * [sx, sy])
    return k


def _hex_clip_outside():
    """The plain white outside the honeycomb's clip (left half)."""
    c = _HX["clip"]
    k0, b0 = c["slant"]
    bot = [k0 * 2040 + b0, 2040]
    return _p12([[-20, -20], [c["x_top"], -20], [c["x_top"], c["top_knee_y"]], c["knee"], bot, [-20, 2040]])


@el(12, "White honeycomb with black side panels", PA, "panel", colors=_C12, role="a", mirror=True, z=4,
    texture=["es-tx-d012-hex", round(_TILE / 100, 5), 1.0, _HINK, 125, round(_NB, 4)])
def _(k):
    for P in (_black_upper(), _black_insert(), _black_lower()):
        k.poly(_p12(P))


@el("012w", "Plain white margins beside the honeycomb", PA, "panel", role="m", mirror=True, z=1)
def _(k):
    k.poly(_hex_clip_outside())


@el("012g", "Blue-grey shadow strips and shoulder bar", PA, "panel", role="b", mirror=True, z=2)
def _(k):
    for P in (_grey_strip(), _grey_bar(), _grey_mid(), _grey_lower()):
        k.poly(_p12(P))


@el("012h", "Speed hatching on the shoulder bar", HU, "panel", role="b", mirror=True, z=2)
def _(k):
    for P in _hatch():
        k.poly(_p12(P))


@el("012d", "White dot grid on the side insert", HU, "panel", role="m", mirror=True, z=5)
def _(k):
    for P in _dots():
        k.poly(_p12(P))
