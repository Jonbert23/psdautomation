"""Design 36: violet arch with a tribal triangle pattern, lavender frame lines and magenta side wedges (the user's
reference 048_849984129707972958.jpg, 459 x 626 px).

Every number is measured on the reference (ref_data/d036.json, reference px unless marked). The design's mirror axis
is x = 229.1 px (the frame lines, both sides: 229.03-229.12; the arch line's halves agree within 0.04 units), placed on the panel
centre: X = (x - 229.1) 100/459 + 50, Y = y 125/626.
  pattern   two alternating row types, both measured by template matching (68 and 61 matches, rms 0.05 / 0.19 px):
            row B (inverted triangles, interlaced zigzag band, upright triangles) repeats every 31.96 px across,
            row A (inverted triangles, zigzag line, upright triangles) every 33.84 px; both every 52.55 px down,
            B from y 27.49 to 51.24, A from 51.24 to 80.04 (the dark horizontal lines' centres, row profiles).
            Each row's motif is ONE averaged cell (30 repeats; row A also mirror-symmetrised about its measured axis,
            correlation 0.92; row B is not mirror-symmetric) cut at the dark-line coverage of the reference (37 %
            / 34 %) and fitted with straight edges and sharp corners (fit_shapes.py, worst 0.6 px at 4x).
            Drawn as textures on a #45207e base: the light ground cells (#7b56b3) of each row type, then row A's
            dark triangle rings and their light centres. A texture tile must be square, so each row type's tile
            holds whole repeats: 7 pairs of rows tall and 10 (A) or, in a 2-pair tile, 3 (B) repeats across; the
            down repeat is the measured 52.55 px and the across repeat is stretched 0.38 % (A) / 0.46 % (B), so a
            motif sits within 1 px of its measured place at the panel's side edges.
  fade      the ground and the pattern fade together, straight down: full above y 109.25 px, gone at 411.45 px
            (linear, rms 0.014); drawn as 16 steps of the base #4e258b over it.
  frame     lavender #e3b5fe lines 7.38 px wide: a diagonal from the side edge to a notch, back up, then nearly
            straight down to the hem (three straight centre lines, rms 0.03-0.27 px, mitred corners where they meet)
  arch      not a circle (best circle rms 1.9 px): each half is one cubic X(Y) in panel units fitted to 291 ridge
            points tracked down both halves (rms 0.18 px, max 0.78 px); it leaves the top edge at x 169 / 289 px and
            the side edge at y 41 units; a thin lavender line 0.7 px
  panels    lavender #af60dd side panels with the same pattern in #9444c2 lines, bounded by the arch, a straight
            edge beside the frame line and a straight lower edge; magenta #9213a3 wedges under them, fading along
            -75 deg (px) from full at s = -329.0 to nothing at s = -540.4 (linear, 12 opacity steps).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import TX, T, pat

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d036.json")) as _f:
    _D = json.load(_f)

_AX = _D["axis_px"]
_SX, _SY = 100 / _D["size"][0], 125 / _D["size"][1]
_K = _D["colors"]


def _w_units(d):
    """A line w px wide (across direction d, px) measured across it in panel units."""
    d = np.asarray(d, float)
    n = np.array([-d[1], d[0]])
    du = np.array([d[0] * _SX, d[1] * _SY])
    du /= np.hypot(*du)
    return abs(np.array([n[0] * _SX, n[1] * _SY]) @ np.array([-du[1], du[0]]))


# one width for the whole frame line: the measured 7.38 px across the long diagonal and the long upright, in panel
# units (1.586 and 1.607), averaged
_W = _D["thick"]["width_px"] * (_w_units(_D["thick"]["diag"][1]) + _w_units(_D["thick"]["vert"][1])) / 2


def _u(P):
    P = np.asarray(P, float)
    return np.c_[(P[..., 0] - _AX) * _SX + 50, P[..., 1] * _SY]


def _uline(L):
    """A measured line (point, direction in px) in panel units."""
    c = _u(np.array([L[0]]))[0]
    d = np.array(L[1]) * [_SX, _SY]
    return c, d / np.hypot(*d)


def _meet(a, b):
    (p, t), (q, s) = a, b
    k = np.linalg.solve(np.array([t, -s]).T, q - p)
    return p + k[0] * t


def _area(P):
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


def _clip(P, n, c):
    """The parts of the simple polygon P where n.p >= c (crossings paired along the cut line: clean pieces)."""
    P = np.asarray(P, float)
    f = P @ n - c
    f[np.abs(f) < 1e-9] = 1e-9
    if (f >= 0).all():
        return [P]
    if (f < 0).all():
        return []
    d = np.array([-n[1], n[0]])
    nodes, xs = [], []
    for i in range(len(P)):
        a, b, fa, fb = P[i], P[(i + 1) % len(P)], f[i], f[(i + 1) % len(P)]
        nodes.append([a, None])
        if (fa >= 0) != (fb >= 0):
            q = a + (b - a) * (fa / (fa - fb))
            nodes.append([q, len(xs)])
            xs.append(dict(node=len(nodes) - 1, t=float(q @ d), enter=fa < 0))
    order = sorted(range(len(xs)), key=lambda j: xs[j]["t"])
    partner = {}
    for k in range(0, len(order), 2):
        partner[order[k]], partner[order[k + 1]] = order[k + 1], order[k]
    seen, out = set(), []
    for j0 in range(len(xs)):
        if not xs[j0]["enter"] or j0 in seen:
            continue
        poly, j = [], j0
        while True:
            seen.add(j)
            i = xs[j]["node"]
            poly.append(nodes[i][0])
            i = (i + 1) % len(nodes)
            while nodes[i][1] is None:
                poly.append(nodes[i][0])
                i = (i + 1) % len(nodes)
            poly.append(nodes[i][0])
            j = partner[nodes[i][1]]
            if j == j0:
                break
        Q = np.array(poly)
        if abs(_area(Q)) > 1e-5:
            out.append(Q)
    return out


def _clip_convex(P, Z):
    """P clipped to the convex polygon Z (counter-clockwise or not)."""
    s = 1.0 if _area(Z) > 0 else -1.0
    parts = [np.asarray(P, float)]
    for a, b in zip(Z, np.roll(Z, -1, 0)):
        e = b - a
        n = s * np.array([-e[1], e[0]])
        if np.hypot(*n) < 1e-9:
            continue
        parts = [q for p in parts for q in _clip(p, n, n @ a)]
        if not parts:
            break
    return parts


# ───────── the pattern cells ─────────
_C = _D["cells"]
_PV = (_C["A"]["py"] + _C["B"]["py"]) / 2 * _SY  # one row pair, panel units (52.55 px)
_TILE = {"A": (7 * _PV, 10), "B": (2 * _PV, 3)}  # tile size (units, square) and repeats across it


def _tile_polys(name, kind):
    """One tile's worth of a row type's cells, in tile units (origin at the panel centre, as the app lays tiles)."""
    c = _C[name]
    size, nx = _TILE[name]
    rows = int(round(size / _PV))
    px = size / nx  # the across repeat in units (stretched a fraction of a percent to fit the tile)
    fx = px / c["px"]  # cells stretched with the repeat so neighbours meet without a gap
    x0 = 50 + (c["x0"] - _AX) * _SX
    y0 = c["y0"] * _SY
    out = []
    for i in range(nx):
        for j in range(rows):
            ox = ((x0 + i * px - 50) % size) / size * 100
            oy = ((y0 + j * _PV - 62.5) % size) / size * 100
            for P in c[kind]:
                P = np.array(P, float)
                out.append(np.c_[ox + P[:, 0] * fx / size * 100, oy + P[:, 1] * _SY / size * 100])
    return out


def _make_tile(pid, label, name, kind):
    @pat(pid, label, TX, "tribal triangle zigzag band rows geometric esports", scale=_TILE[name][0] / 100)
    def _():
        k = T()
        for P in _tile_polys(name, kind):
            k.poly(P)
        return k


_make_tile("d036-rowa", "Tribal zigzag rows, ground", "A", "light")
_make_tile("d036-rowb", "Tribal interlace rows, ground", "B", "light")
_make_tile("d036-rowa-rings", "Tribal zigzag rows, triangle rings", "A", "islands")
_make_tile("d036-rowa-eyes", "Tribal zigzag rows, triangle centres", "A", "inner")


def _cells_at_measured(kind_list):
    """The cells at their measured places on the reference (for the side panels): {kind: [polygons, units]}."""
    out = {k: [] for k in kind_list}
    for name in ("A", "B"):
        c = _C[name]
        for j in range(-1, 9):
            for i in range(-9, 9):
                ox, oy = c["x0"] + i * c["px"], c["y0"] + j * c["py"]
                for k in kind_list:
                    for P in c.get(k, []):
                        out[k].append(_u(np.array(P, float) + [ox, oy]))
    return out


# ───────── frame lines, arch, panels, wedges ─────────
_DG, _VT, _NT = (_uline(_D["thick"][k]) for k in ("diag", "vert", "notch"))
_K1, _K2 = _meet(_DG, _NT), _meet(_NT, _VT)


def _frame():
    """The lavender line (left side): diagonal from past the side edge, notch, then down past the hem; mitred."""
    p0 = _K1 + _DG[1] * ((-3 - _K1[0]) / _DG[1][0])          # where the diagonal is 3 units outside the edge
    p3 = _K2 + _VT[1] * ((128 - _K2[1]) / _VT[1][1])          # past the hem
    P = [p0, _K1, _K2, p3]
    w = _W / 2

    def off(a, b, s):
        d = (b - a) / np.hypot(*(b - a))
        n = np.array([-d[1], d[0]]) * s * w
        return a + n, d

    L, R = [], []
    for s, side in ((1, L), (-1, R)):
        lines = [off(P[i], P[i + 1], s) for i in range(3)]
        side.append(lines[0][0])
        for i in range(2):
            side.append(_meet(lines[i], lines[i + 1]))
        side.append(P[3] + (lines[2][0] - P[2]))
    return np.vstack([L, R[::-1]])


_AP = np.array(_D["arc_poly"])  # the arch line's left half: X = cubic(Y), panel units
_Y_EDGE = min(r.real for r in np.roots(_AP - [0, 0, 0, -1]) if abs(r.imag) < 1e-9 and r.real > 0)  # X = -1


def _arch(y0, y1, n=300):
    Y = np.linspace(y0, y1, n)
    return np.c_[np.polyval(_AP, Y), Y]


def _arc():
    """The thin arch line, left half (from above the top edge to past the side edge), one even width."""
    w = _D["arc_width_px"] * np.sqrt(_SX * _SY) / 2
    C = _arch(-1.5, _Y_EDGE)
    d = np.gradient(C, axis=0)
    d /= np.hypot(*d.T)[:, None]
    N = np.c_[-d[:, 1], d[:, 0]]
    return np.vstack([C + N * w, (C - N * w)[::-1]])


_E = {k: _uline(v) for k, v in _D["edges"].items()}


def _side_panel():
    """Left panel: below the arch line, left of edge E1, above edge E2, out past the side edge."""
    c, d = _E["E1"]
    from scipy.optimize import brentq
    f = lambda Y: np.polyval(_AP, Y) - (c[0] + d[0] * (Y - c[1]) / d[1])  # noqa: E731
    yt = brentq(f, 0.0, _Y_EDGE)
    arc = _arch(yt, _Y_EDGE, 200)
    corner = _meet(_E["E1"], _E["E2"])
    e2 = _E["E2"]
    low = e2[0] + e2[1] * ((-1 - e2[0][0]) / e2[1][0])
    return np.vstack([arc, low, corner])


def _wedge():
    """Left magenta wedge: below E3, left of E4, down past the hem."""
    k = _meet(_E["E3"], _E["E4"])
    e3, e4 = _E["E3"], _E["E4"]
    left = e3[0] + e3[1] * ((-1 - e3[0][0]) / e3[1][0])
    bot = e4[0] + e4[1] * ((128 - e4[0][1]) / e4[1][1])
    return np.array([k, bot, [-1, 128], left])


def _steps(P, n, c0, c1, N):
    """Nested opacity steps of a linear fade on P: alpha = (n.p - c0) / (c1 - c0); [(opacity, polygons)]."""
    out = []
    for m in range(1, N + 1):
        c = c0 + (m - 0.5) / N * (c1 - c0)
        sg = 1.0 if c1 > c0 else -1.0
        out.append((1.0 / (N + 1 - m), _clip(P, n * sg, c * sg)))
    return out


# the base fade over the pattern: alpha 0 at y 109.25 px, 1 at 411.45 px (straight down)
_GF = _D["ground_fade"]
_OVER = _steps(np.array([[-1, -1], [101, -1], [101, 126], [-1, 126]], float), np.array([0.0, 1.0]),
               _GF["y1"] * _SY, _GF["y0"] * _SY, 16)
# the magenta fade along its measured direction (px): s = d . p_px
_MG = _D["magenta"]
_md = np.array(_MG["dir"])
_mn = np.array([_md[0] / _SX, _md[1] / _SY])
_moff = _md[0] * (_AX - 50 / _SX)
_WEDGE = _steps(_wedge(), _mn, _MG["s0"] - _moff, _MG["s1"] - _moff, 12)
_PANEL = _side_panel()
_PANELS = [_PANEL, np.c_[100 - _PANEL[:, 0], _PANEL[:, 1]][::-1]]
_PC = _cells_at_measured(["light", "islands", "inner"])
_TS = [["es-tx-d036-rowa", _TILE["A"][0] / 100, 1.0, _K["ground"]], ["es-tx-d036-rowb", _TILE["B"][0] / 100, 1.0, _K["ground"]],
       ["es-tx-d036-rowa-rings", _TILE["A"][0] / 100, 1.0, _K["line"]], ["es-tx-d036-rowa-eyes", _TILE["A"][0] / 100, 1.0, _K["ground"]]]


@el(36, "Violet arch with tribal triangles", PA, "panel", colors=[_K["line"], _K["light"], _K["magenta"], "#ffffff"],
    role="a", z=51, mirror=True, texture=_TS)
def _(k):
    k.poly(_frame())


@el("036r", "Arch line", PA, "panel", role="a", z=50, mirror=True)
def _(k):
    k.poly(_arc())


def _make_over(m, op, polys):
    @el("036f%02d" % m, "Pattern fade step %d" % m, PA, "panel", role=_K["base"], z=m, mirror=False, opacity=round(op, 4))
    def _(k):
        for P in polys:
            k.poly(P)


for _m, (_op, _ps) in enumerate(_OVER, 1):
    if _ps:
        _make_over(_m, _op, _ps)


@el("036p", "Lavender side panels", PA, "panel", role=_K["panel_line"], z=20, mirror=True)
def _(k):
    k.poly(_PANEL)


def _make_panel_pattern(key, label, kind, col, z):
    @el(key, label, PA, "panel", role=col, z=z, mirror=False)
    def _(k):
        for Z in _PANELS:
            lo, hi = Z.min(0) - 2, Z.max(0) + 2
            for P in _PC[kind]:
                if (P.max(0) < lo).any() or (P.min(0) > hi).any():
                    continue
                for Q in _clip_convex(P, Z):
                    k.poly(Q)


_make_panel_pattern("036pg", "Side panel pattern ground", "light", _K["panel"], 21)
_make_panel_pattern("036pr", "Side panel triangle rings", "islands", _K["panel_line"], 22)
_make_panel_pattern("036pe", "Side panel triangle centres", "inner", _K["panel"], 23)


def _make_wedge(m, op, polys):
    @el("036w%02d" % m, "Magenta wedge fade %d" % m, PA, "panel", role="b", z=30 + m, mirror=True, opacity=round(op, 4))
    def _(k):
        for P in polys:
            k.poly(P)


for _m, (_op, _ps) in enumerate(_WEDGE, 1):
    if _ps:
        _make_wedge(_m, _op, _ps)
