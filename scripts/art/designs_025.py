"""Design 25: black barcode-striped jersey with a sky-blue honeycomb yoke, blue blades, a blue glow rising from the hem
through a lit honeycomb, and grey tech plates on the sides (reference "esport template/images/024_969470257290941743.jpg",
436 x 626 px). Mirrored about x 218 px (flip correlation 0.91 at zero shift, lower at +-0.5 px). The "W" logo, "LOGO
CLUB" and "SPONSOR" are not drawn (masked out while measuring). Every number is measured on the reference's pixels and
mapped to panel units by x * 100/436, y * 125/626. Scratch scripts: scratchpad d025/ (fit_d025.py, lat2.py, lw.py,
bars2.py ...).

  colours   black #030305 (k-means), barcode stripes #131416 (median bright columns 18), sky blue #25a4e7 (yoke, blades),
            dark blue #2287bd (the two wedges on the yoke), grey plates #888385 with dark bars #6b696b (k-means of the
            plates), glow = the sky blue.
  shapes    yoke + blades (4 regions), the wedges (2) and the plates (4): checks/fit_shapes.py (copied as fit_d025.py with
            the mirror cut put exactly on the axis so the black centre notch keeps its edge), organic, worst fit 0.60 px.
            The glow and the body honeycomb were painted out before fitting (they are not shapes).
  dark bars per plate: dark-grey components (below 121 grey) measured across the divider direction: start/end offsets
            and their left ends (ref_data "bars"); drawn as bands parallel to the plate's dividers from that left end to
            past the plate, clipped to the plate.
  body hex  pointy-top honeycomb lines, Fourier fit of the three fundamentals over the body: pitch 17.221 px, row 14.837 px
            (3.9498 x 2.9627 units), a cell centre on the axis in every other row (row through y 305.94 px has an edge on
            the axis; phase consistency 0.03 rad). Lines 1.68 px across (area of the averaged profile) = 0.385 units; drawn 0.40 (see _band).
            Line colour falls off with height (averaged peaks of the vertical edges, per 40 px of height): drawn as four
            bands split along the lattice (each edge belongs to the band its middle is in), no lines below y 112 units
            where they vanish into the glow. In the pocket between the long blade and the lower blade they are dim
            (36,40,42). Nothing outside the blades (the barcode only, as measured).
  yoke hex  a finer, flatter honeycomb on the blue: pitch 14.715 px, row 10.27 px, a cell centre at (25.2, 18.92) px;
            lines barely lighter (peak (43,172,240) on (36,166,234), 2.2 px blurred): the lettering colour at 8%.
  glow      in the cells, the green channel rises from 17 at y 300 px to 150 at the hem (rows every 6 px, hex lines left out
            by percentile); coverage f(y) = (G - 17) / 147, drawn as vertical tapered stripes 0.5 units apart whose width
            is f(y) of that (they read as the reference's striped glow; see _glow for the fit). Its left side is the measured glow edge (x 136 px
            at y 452 to 149 px at y 572, a straight line), running under the lower blade from there.
  barcode   the reference's black carries irregular vertical stripes (bright runs 2-7 px, dark runs 3-15 px, 39% bright):
            my own run sequence with those statistics, mirrored, as a tile one panel wide.
"""
import json
import os

import cv2
import numpy as np

from elements import *  # noqa: F401,F403
from patterns import T, TX, pat

_W, _H = 436, 626
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d025.json")) as _f:
    _D = json.load(_f)
_C25 = ["#030305", "#25a4e7", "#2287bd", "#f5f5f5"]


def _u(P):
    return np.asarray(P, float) * [100 / _W, 125 / _H]


def _uy(y):
    return y * 125 / _H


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
    P = np.array(pts)
    # the fit closes shapes along the image border: run those sides out past the panel edges
    P[P[:, 0] < 0.4, 0] = -1.5
    P[P[:, 1] < 0.4, 1] = -1.5
    P[P[:, 1] > 124.6, 1] = 126.5
    return P


def _shapes(layer):
    return [_outline(r) for r in _D["fit"][layer] if not r["hole"]]


def _clip_half(P, n, c):
    """Sutherland-Hodgman: keep n.p >= c."""
    out = []
    P = np.asarray(P, float)
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = p @ n - c, q @ n - c
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out)


def _clip_convex(P, C):
    """P clipped to the convex polygon C (counter-clockwise or not)."""
    C = np.asarray(C, float)
    a = 0.5 * np.sum(C[:, 0] * np.roll(C[:, 1], -1) - np.roll(C[:, 0], -1) * C[:, 1])
    if a < 0:
        C = C[::-1]
    for i in range(len(C)):
        p, q = C[i - 1], C[i]
        d = q - p
        n = np.array([-d[1], d[0]])  # inward for a counter-clockwise ring in y-down coordinates? test below
        P = _clip_half(P, n, n @ p) if len(P) else P
    return P


# ───────── masks of where the body honeycomb runs (from the fitted blades) ─────────
_S, _O = 20, 2.0  # raster px per unit, origin offset (units)


def _raster(polys, w=54, h=130):
    m = np.zeros((h * _S, w * _S), np.uint8)
    for P in polys:
        cv2.fillPoly(m, [np.round((np.asarray(P) + _O) * _S * 16).astype(np.int32)], 1, cv2.LINE_8, shift=4)
    return m


def _masks():
    blue_polys = _shapes("blue")
    blue = _raster(blue_polys)
    wall = blue.copy()
    yoke = blue_polys[0]  # the yoke with the long blade; its lowest point is the blade's tip
    tip = yoke[np.argmax(yoke[:, 1])]
    # the lower blade: the region whose top is nearest the long blade's outer side
    low = min(blue_polys[1:], key=lambda P: np.hypot(*(P[np.argmin(P[:, 1])] - [11, 63])))
    top = low[np.argmin(low[:, 1])]
    # the outer blade's lower tip (the region reaching furthest down among those that start at the top-left)
    outer = min(blue_polys[1:], key=lambda P: np.hypot(*(P[np.argmin(P[:, 1])] - [0, 25])))
    near = outer[np.argmax(outer[:, 1])]
    wall[:, : int((0.05 + _O) * _S)] = 1  # nothing runs round the panel's edges
    wall[: int((0.05 + _O) * _S)] = 1
    wall[int((124.95 + _O) * _S):] = 1

    def seg(a, b):
        cv2.line(wall, tuple(np.round((np.asarray(a) + _O) * _S).astype(int)), tuple(np.round((np.asarray(b) + _O) * _S).astype(int)), 1, 3)

    seg(top, near)
    # across the pocket under the long blade: level with its tip, out to the lower blade
    row = low[(np.abs(low[:, 1] - tip[1]) < 0.6)]
    xl = row[:, 0].max() if len(row) else tip[0] - 12
    seg((xl - 0.3, tip[1]), tip)
    from scipy import ndimage
    lab, _ = ndimage.label(wall == 0)
    body = lab == lab[int((60 + _O) * _S), int((45 + _O) * _S)]
    pocket = lab == lab[int((tip[1] - 3 + _O) * _S), int((tip[0] - 4 + _O) * _S)]
    pocket &= ~body
    # each region runs 0.6 units in under the blades (never across a dam), so cut line ends stay hidden
    k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(0.6 * _S) + 1,) * 2)
    grow = lambda r: (r | (cv2.dilate(r.astype(np.uint8), k).astype(bool) & (blue > 0)))  # noqa: E731
    return body, pocket, grow(body) | grow(pocket), blue > 0


def _inside(M, P):
    ij = np.round((np.asarray(P) + _O) * _S).astype(int)
    ok = (ij[:, 0] >= 0) & (ij[:, 1] >= 0) & (ij[:, 0] < M.shape[1]) & (ij[:, 1] < M.shape[0])
    out = np.zeros(len(ij), bool)
    out[ok] = M[ij[ok, 1], ij[ok, 0]]
    return out


_GRID = np.array([[i, j] for i in range(-8, 9) for j in range(-8, 9)], float) * 0.1


def _band(k, a, b, w, ext_a, ext_b):
    """An even band along a-b. The app's paths keep 0.1 units, so the offset between the band's two long sides is
    a vector on that 0.1 grid (closest to w across the band, least along it): both sides then round the same way
    and every band keeps its width exactly after writing (ends a hair slanted, hidden in the joints)."""
    d = (b - a) / np.linalg.norm(b - a)
    n = np.array([-d[1], d[0]])
    score = np.abs(_GRID @ n - w) + 0.15 * np.abs(_GRID @ d)
    v = _GRID[np.argmin(score)]
    if v @ n < 0:
        v = -v
    a0, b0 = a - d * ext_a, b + d * ext_b
    k.poly([a0 + v / 2, b0 + v / 2, b0 - v / 2, a0 - v / 2])


def _hex_edges(p, h, cx0, cy0, x_lo, x_hi, y_lo, y_hi):
    """Pointy-top honeycomb edges (each once: a cell's two upper slants and its left side), row j centred at
    cy0 + j h, centres at cx0 + (i + j/2) p."""
    out = []
    j0, j1 = int(np.floor((y_lo - cy0) / h)) - 1, int(np.ceil((y_hi - cy0) / h)) + 1
    for j in range(j0, j1 + 1):
        cy = cy0 + j * h
        off = (j % 2) * p / 2
        i0, i1 = int(np.floor((x_lo - cx0 - off) / p)) - 1, int(np.ceil((x_hi - cx0 - off) / p)) + 1
        for i in range(i0, i1 + 1):
            cx = cx0 + off + i * p
            top, ul, ur, ll = (np.array(v) for v in ([cx, cy - 2 * h / 3], [cx - p / 2, cy - h / 3], [cx + p / 2, cy - h / 3], [cx - p / 2, cy + h / 3]))
            out += [(ul, top), (top, ur), (ll, ul)]
    return out


def _draw_lines(k, edges, M, w, keep=lambda m: True):
    """Each edge clipped to mask M (sampled every 0.02 units); whole edges run on 0.3 w past their ends to close the
    joints; an edge cut by the mask ends square where it leaves it (always under a blade)."""
    e = 0.3 * w
    for a, b in edges:
        if not keep((a + b) / 2):
            continue
        L = np.linalg.norm(b - a)
        t = np.linspace(0, 1, max(3, int(L / 0.02)))
        ins = _inside(M, a + (b - a) * t[:, None])
        if not ins.any():
            continue
        if ins.all():
            _band(k, a, b, w, e, e)
            continue
        idx = np.flatnonzero(np.diff(np.r_[0, ins.astype(int), 0]))
        for s, f in zip(idx[::2], idx[1::2] - 1):
            if (t[f] - t[s]) * L < 0.25:
                continue
            _band(k, a + (b - a) * t[s], a + (b - a) * t[f], w, e if s == 0 else 0, e if f == len(t) - 1 else 0)


_M = None


def _m():
    global _M
    if _M is None:
        _M = _masks()
    return _M


# body honeycomb (units): a vertical edge on the axis in the row through y 61.090
_BP, _BH = 17.221 * 100 / _W, 14.837 * 125 / _H
_BY0 = _uy(305.94)
_BLW = 0.40
# bands: (top edge of the band in rows from _BY0, colour); each edge goes to the band its middle falls in
_BANDS = [(-30, "#5c6469"), (_uy(300), "#4e6674"), (_uy(400), "#33698a"), (_uy(480), "#2a85b6"), (_uy(560), None)]


def _body_lines(k, band):
    body, pocket, M, _ = _m()
    y0 = _BANDS[band][0]
    y1 = _BANDS[band + 1][0]
    # snap the band limits to the joint rows at the tops of the vertical edges (cy - h/3): no edge is cut and a
    # band ends on a zigzag, not on hanging vertical stubs
    snap = lambda y: _BY0 - _BH / 3 + np.round((y - _BY0 + _BH / 3) / _BH) * _BH  # noqa: E731
    y0, y1 = snap(y0), snap(y1)
    E = _hex_edges(_BP, _BH, 50 + _BP / 2, _BY0, -2, 50.5, -2, 127)
    keep = lambda c: y0 <= c[1] < y1 and _inside(body, [c])[0]  # noqa: E731
    _draw_lines(k, E, M, _BLW, keep)


def _pocket_lines(k):
    body, pocket, M, _ = _m()
    E = _hex_edges(_BP, _BH, 50 + _BP / 2, _BY0, -2, 50.5, -2, 127)
    _draw_lines(k, E, M, _BLW, lambda c: _inside(pocket, [c])[0])


# yoke honeycomb (units)
_YP, _YH = 14.715 * 100 / _W, 10.27 * 125 / _H
_YC = _u([25.2, 18.92])


def _yoke_lines(k):
    _, _, _, blue = _m()
    kk = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * int(0.25 * _S) + 1,) * 2)
    inner = cv2.erode(blue.astype(np.uint8), kk).astype(bool)
    inner[int((60 + _O) * _S):] = False  # the lower blades carry no honeycomb in the reference
    E = _hex_edges(_YP, _YH, _YC[0], _YC[1], -2, 50.2, -2, 127)
    _draw_lines(k, E, inner, 0.4)


# glow: vertical tapered stripes, width f(y) of the 0.9-unit spacing, left of the measured edge line clipped off
_GF = np.array(_D["glow_f"], float)
_GP = 0.5


def _glow(k):
    """Stripe centres on the 0.05 grid and widths odd tenths at the corner rows, so the written stripes keep their
    measured widths exactly: f(y) piecewise straight through f 0 at y 300 px, 0.2 at 410 px, 0.6 at 525 px (tuned against the mean colour per row, lines included) and
    1.0 at the panel's bottom edge (measured 0.07 / 0.39 / 0.74 / 0.887 at 350 / 450 / 560 / 600 px; fits 0.10 /
    0.38 / 0.75 / 0.887)."""
    rows = [(_uy(300), 0.0), (_uy(410), 0.1), (_uy(525), 0.3), (126.5, 0.5)]
    yu = np.round(np.array([r[0] for r in rows]), 1)
    hw = np.array([r[1] for r in rows]) / 2
    a, b = _u([136, 452]), _u([149, 572])  # the glow's left edge, measured; on under the blade below its kink
    lo = _u([[149, 572], [140, 640]])
    def right_of(P, p0, p1):
        d = p1 - p0
        n = np.array([d[1], -d[0]])
        if n[0] < 0:
            n = -n
        return _clip_half(P, n, n @ p0)
    for kx in range(0, int(17 / _GP)):
        cx = 50 - (kx + 0.5) * _GP  # no stripe on the axis: the mirrored half continues the spacing
        # one piece per straight stretch (the writer merges nearly straight corners, so each keeps its own)
        for i in range(len(yu) - 1):
            P = np.array([[cx - hw[i], yu[i]], [cx - hw[i + 1], yu[i + 1]], [cx + hw[i + 1], yu[i + 1]], [cx + hw[i], yu[i]]])
            P = P[np.r_[True, np.hypot(*np.diff(P, axis=0).T) > 1e-9]]
            top = _clip_half(right_of(P, a, b), np.array([0, -1.0]), -lo[0][1])
            bot = _clip_half(right_of(P, lo[0], lo[1]), np.array([0, 1.0]), lo[0][1])
            for Q in (top, bot):
                if len(Q) >= 3 and abs(0.5 * np.sum(Q[:, 0] * np.roll(Q[:, 1], -1) - np.roll(Q[:, 0], -1) * Q[:, 1])) > 1e-3:
                    k.poly(Q)


@pat("d025-barcode", "Irregular vertical barcode stripes", TX, "barcode vertical stripes lines irregular dark esports", scale=1.0)
def _():
    """Runs measured on the reference's black (px): bright 2-7 (mostly 3-6), dark mostly 3-6 with one in four 7-15;
    in units (x 0.2294 a px). Mirrored about the tile's x 0 (the panel centre) and x 50 (the panel edges)."""
    k = T()
    r = np.random.default_rng(2501)
    x = 0.0
    while x < 50:
        dark = r.uniform(0.7, 1.4) if r.random() < 0.75 else r.uniform(1.6, 3.4)
        bright = r.uniform(0.5, 1.5)
        x0, x1 = x + dark, min(x + dark + bright, 50)
        if x1 - x0 > 0.3:
            for a, b in ((x0, x1), (100 - x1, 100 - x0)):
                k.poly([[a, -1], [b, -1], [b, 101], [a, 101]])
        x = x + dark + bright
    return k


@el(25, "Sky blue yoke and blades on black honeycomb", BL, "panel", colors=_C25, role="a", mirror=True, z=6,
    texture=["es-tx-d025-barcode", 1.0, 1.0, "#131416"])
def _(k):
    for P in _shapes("blue"):
        k.poly(P)


@el("025y", "Fine honeycomb on the yoke", TX, "panel", role="l", mirror=True, z=7, opacity=0.08)
def _(k):
    _yoke_lines(k)


@el("025d", "Dark blue wedges on the yoke", BL, "panel", role="b", mirror=True, z=8)
def _(k):
    for P in _shapes("dblue"):
        k.poly(P)


@el("025g", "Blue glow rising from the hem", TX, "panel", role="a", mirror=True, z=1)
def _(k):
    _glow(k)


@el("025h", "Honeycomb lines, upper chest", TX, "panel", role=_BANDS[0][1], mirror=True, z=2)
def _(k):
    _body_lines(k, 0)


@el("025i", "Honeycomb lines, mid chest", TX, "panel", role=_BANDS[1][1], mirror=True, z=2)
def _(k):
    _body_lines(k, 1)


@el("025j", "Honeycomb lines, lit by the glow", TX, "panel", role=_BANDS[2][1], mirror=True, z=2)
def _(k):
    _body_lines(k, 2)


@el("025k", "Honeycomb lines, low in the glow", TX, "panel", role=_BANDS[3][1], mirror=True, z=2)
def _(k):
    _body_lines(k, 3)


@el("025p", "Dim honeycomb in the side pockets", TX, "panel", role="#24282a", mirror=True, z=2)
def _(k):
    _pocket_lines(k)


@el("025q", "Grey tech plates", PA, "panel", role="#888385", mirror=True, z=9)
def _(k):
    for P in _shapes("grey"):
        k.poly(P)


@el("025r", "Dark bars on the plates", HU, "panel", role="#6b696b", mirror=True, z=10)
def _(k):
    plates = _shapes("grey")
    for b in _D["bars"]:
        C = plates[b["plate"]]
        hull = cv2.convexHull(np.round(C * 1000).astype(np.int64)).reshape(-1, 2) / 1000.0
        u, n = np.array(b["u"]), np.array(b["n"])
        # a band between n.p = t0 and t1, from x = xl rightwards well past the plate
        far = 40
        def at(t, x):  # the point on line n.p = t with that x
            # p = x e_x + s u ; n.p = t  -> s = (t - n_x x) / (n.u) ... u is along the band, solve for y instead
            return np.array([x, (t - n[0] * x) / n[1]])
        Q = np.array([at(b["t0"], b["xl"]), at(b["t0"], b["xl"] + far), at(b["t1"], b["xl"] + far), at(b["t1"], b["xl"])])
        R = _clip_convex(Q, hull)
        if len(R) >= 3:
            k.poly(R)
