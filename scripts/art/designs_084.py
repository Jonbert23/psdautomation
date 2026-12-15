"""Design 84: orange V blades with a rust band and a faceted centre point under a black yoke of fine stripes and a
glowing hex mesh; white body with the same stripes and a fading hex mesh (reference "esport template/images/
131_969470257290378239.jpg", 436 x 626 px). The crest, "LOGO CLUB" and "SPONSOR" are left out.

Mirrored about x 218.0 px (best mirror: column c <-> 435 - c). Panel units = x * 100/436, y * 125/626 (pixel i
spans i..i+1). Measured in scratchpad d084/ (fit_shapes_d084.py = checks/fit_shapes.py with a wider mirror margin,
run on the left half mirrored onto the right, so shapes that meet on the axis keep their true point there):
  colours   white #fcfcfa, black #030202, orange #e6a14a, centre orange #c45520, rust #a84321 (cluster centres)
  hidden    the black under "SPONSOR" is bounded by its measured edge, continued: the shallow edge
            y = 261.54 + 0.3109 (x - 109.5) px (fitted on x 103-116 left of the word and on the axis gap x 213-215;
            the two groups agree within 0.1 px), meeting the axis at y 295.27; the rust edge (quadratic in y, fitted
            on y 274-305) continues under it. The crest and "LOGO CLUB" sit on plain black.
  shapes    organic fits (smooth Bezier edges, corner 25 deg) on membership images where each pixel is a mix of the
            two flat colours that explain it best: orange + centre orange + rust as one shape (run 9 px on under the
            black so no seam can show), rust + centre orange as one shape over it, centre orange over that; the three
            black blades fitted apart (the white gaps between them are 1-2 px), the white chevron inside the
            orange. Corners between fitted pieces moved to where their end tangents meet; points on the axis kept.
  stripes   one line screen on both the black and the white: pitch 8.994 px (2.063 units; 48 lines, residual
            < 1 px), a line centred on the axis, widths repeating every 10 lines (px, medians of 4-5 periods):
            1.40 0.92 3.02 5.23 5.74 6.98 6.86 5.65 4.39 2.06; black lines #181715 on the black, #f3f2ef on white
  hex       pointy-top, column pitch 16.87 px, row pitch 14.59 px (template correlation fits), rows with a cell
            centred on the axis at y 0.854 + 29.19 k px on the black and 4.897 + 29.19 k on the white; lines 1.8 px.
            On the black: #988670 (75th percentile of line pixels at the glow, #908779, with its colour doubled
            back: 4:2:0 chroma halves it on 2 px lines), visibility 1 - r on an ellipse
            centred (218, 154.8) px, radii 144.5 x 154.9 px (least squares on 16 px block contrasts, rms 11.5 of
            122), as 8 opacity steps. On the white: #e6e1d9 at 0.75 (contrast 21 grey levels) at the V's point (y ~80 units), fading to nothing
            30 units below (block contrast 21 -> 0 between y 400 and 545 px): a texture band.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import T, TX, pat
from vectorkit import clip_rect

_W, _H = 436, 626
_SX, _SY = 100 / _W, 125 / _H
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d084.json")) as _f:
    _D = json.load(_f)
_C84 = ["#fcfcfa", "#e6a14a", "#a84321", "#030202"]


# ───────── fitted shapes ─────────
def _outline(r):
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / 0.2)))
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
    return np.array(pts)


def _clip_axis(P, X=50.0):
    out = []
    n = len(P)
    for i in range(n):
        a, b = P[i], P[(i + 1) % n]
        if a[0] <= X:
            out.append(a)
        if (a[0] <= X) != (b[0] <= X):
            out.append(a + (b - a) * (X - a[0]) / (b[0] - a[0]))
    return np.array(out)


def _sharp_axis(P, X=50.0, zone=1.4, reach=1.6):
    """Where an edge meets the axis, run it on straight to the axis: the last `zone` units of a fitted edge are
    rounded by the fit (the pixels there are blurred across the point), so they are replaced by the edge's own line,
    taken from the stretch just before them."""
    P = list(map(np.asarray, P))
    n = len(P)
    on = [i for i in range(n) if abs(P[i][0] - X) < 1e-6]
    drop, setp = set(), {}
    for i in on:
        for step in (1, -1):
            j = (i + step) % n
            if abs(P[j][0] - X) < 1e-6:
                continue  # this side runs along the axis
            walk = []
            while np.linalg.norm(P[j] - P[i]) < zone and len(walk) < n // 2:
                walk.append(j)
                j = (j + step) % n
            b, ia = P[j], (j + step) % n
            for _ in range(n):  # the guide stretch: from `zone` to `zone` + 0.8 units away
                if np.linalg.norm(P[ia] - P[i]) >= zone + 0.8:
                    break
                ia = (ia + step) % n
            d = b - P[ia]
            if abs(d[0]) < 1e-9:
                continue
            q = b + d * (X - b[0]) / d[0]
            if abs(q[1] - P[i][1]) < reach:
                drop.update(walk)
                setp[i] = q
    out = []
    for i in range(n):
        if i in drop:
            continue
        out.append(setp.get(i, P[i]))
    return np.array(out)


def _shape(r):
    P = _clip_axis(_outline(r))
    return _sharp_axis(P) if len(P) else P


def _draw(k, key):
    for r in _D[key]:
        P = _shape(r)
        if len(P) >= 3:
            k.poly(P)


# ───────── the black's lower edge (for clipping its stripes and hex) ─────────
def _black_full():
    L = _shape(_D["dark"][0])
    return L


def _bottom(xs):
    """Lowest y of the black yoke at each x (full width: the left half and its mirror)."""
    P = _black_full()
    P = np.vstack([P, P[:1]])
    out = []
    for x in xs:
        xm = x if x <= 50 else 100 - x
        ys = []
        for a, b in zip(P[:-1], P[1:]):
            if (a[0] - xm) * (b[0] - xm) <= 0 and a[0] != b[0]:
                ys.append(a[1] + (b[1] - a[1]) * (xm - a[0]) / (b[0] - a[0]))
        out.append(max(ys) if ys else -5.0)
    return np.array(out)


# ───────── line screen (stripes) ─────────
_PITCH = 8.994                                              # px
_WID = [1.40, 0.92, 3.02, 5.23, 5.74, 6.98, 6.86, 5.65, 4.39, 2.06]  # px, line k from the axis line (k mod 10)


@pat("d084-screen", "Swelling line screen", TX, "vertical lines stripes screen swell barcode esports", scale=round(10 * _PITCH * _SX / 100, 5))
def _():
    """Ten lines per repeat (10 x 8.994 px), the first centred on the tile's x 0 (the panel axis)."""
    k = T()
    for i, w in enumerate(_WID):
        c, h = i * 10.0, w / 2 / (10 * _PITCH) * 100
        for sh in (0, 100) if i == 0 else (0,):
            k.poly([[c - h + sh, -1], [c + h + sh, -1], [c + h + sh, 101], [c - h + sh, 101]])
    return k


# ───────── hex mesh ─────────
_HA, _HR = 16.866, 14.594        # px
_S = (9 * 3 * _HA * _SX + 16 * 4 * _HR * _SY) / 25  # square tile side (units): 3 columns x 4 rows, within 0.2%
_LW = 1.8 * (_SX + _SY) / 2      # line width, units


def _cell(cx, cy, A, R):
    """Pointy-top Voronoi cell of a lattice with column pitch A and row pitch R (offset rows)."""
    t = (A * A / 4 + R * R) / (2 * R)
    s = R - t
    h = A / 2
    return [(cx, cy - t), (cx + h, cy - s), (cx + h, cy + s), (cx, cy + t), (cx - h, cy + s), (cx - h, cy - s)]


def _edges(cx, cy, A, R):
    """The three sides a cell owns: its two upper slants and its left side."""
    V = _cell(cx, cy, A, R)
    return [(V[5], V[0]), (V[0], V[1]), (V[4], V[5])]


def _bar(p, q, w, ext):
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = (q - p) / np.linalg.norm(q - p)
    n = np.array([-d[1], d[0]]) * w / 2
    a, b = p - d * ext, q + d * ext
    return np.array([a + n, b + n, b - n, a - n])


@pat("d084-hex", "Hex mesh lines", TX, "honeycomb hex hexagon mesh lines esports", scale=round(_S / 100, 5))
def _():
    """3 x 4 cells per tile; a cell centred on the tile's x 0 in the rows at tile y -2.75 + 50 k (the white body's
    rows: 4.897 + 29.19 k px, one of them 0.32 units above the panel centre)."""
    k = T()
    A, R = 100 / 3, 25.0
    w = _LW / _S * 100
    for j in range(-1, 5):
        y = -2.75 + 25 * j
        sh = 0.0 if j % 2 == 0 else A / 2
        for i in range(-1, 4):
            for p, q in _edges(sh + i * A, y, A, R):
                k.poly(_bar(p, q, w, 0.3 * w))
    return k


# ───────── the pieces ─────────
@el(84, "Orange V blades on a black hex yoke", BL, "panel", colors=_C84, role="a", mirror=True, z=1,
    texture=[["es-tx-d084-screen", round(10 * _PITCH * _SX / 100, 5), 1.0, "#f3f2ef"],
             ["es-tx-d084-hex", round(_S / 100, 5), 0.75, "#e6e1d9", 79.0, round(30.0 / _S, 3)]])
def _(k):
    _draw(k, "ounion")


@el("084b", "Black yoke", BL, "panel", role="l", mirror=True, z=2)
def _(k):
    _draw(k, "dark")


@el("084c", "Fine stripes on the yoke", HU, "panel", role="#181715", mirror=False, z=3)
def _(k):
    xs_all = np.arange(-0.1, 100.15, 0.1)
    yb_all = _bottom(xs_all)
    p = _PITCH * _SX
    for j in range(-25, 26):
        w = _WID[j % 10] * _SX
        x0, x1 = 50 + j * p - w / 2, 50 + j * p + w / 2
        if x1 < 0 or x0 > 100:
            continue
        x0, x1 = max(x0, -0.1), min(x1, 100.1)
        xs = np.r_[x0, xs_all[(xs_all > x0) & (xs_all < x1)], x1]
        yb = _bottom(xs)
        k.poly(np.vstack([[[x0, -1], [x1, -1]], np.c_[xs, yb][::-1]]))


_HY0 = 0.854                      # px, a row with a cell centred on the axis (black)
_GC, _GRX, _GRY = 154.8 * _SY, 144.5 * _SX, 154.9 * _SY
_LEVELS = 8


def _hex_level(lv):
    def draw(k):
        A, R = _HA * _SX, _HR * _SY
        xs = np.arange(0, 50.05, 0.1)
        yb = _bottom(xs)
        lim = lambda x: np.interp(x, xs, yb) - _LW  # noqa: E731  (the line's end stays on the black)
        for j in range(-1, 24):
            cy = (_HY0 + j * _HR) * _SY
            sh = 0.0 if j % 2 == 0 else A / 2
            for i in range(-1, 16):
                cx = 50 - sh - i * A
                if cx < -A:
                    continue
                v = max(0.0, 1 - np.hypot((cx - 50) / _GRX, (cy - _GC) / _GRY))
                if v < 0.5 / _LEVELS or min(int(v * _LEVELS), _LEVELS - 1) != lv:
                    continue
                for p, q in _edges(cx, cy, A, R):
                    p, q = np.array(p), np.array(q)
                    if p[1] > lim(p[0]) and q[1] > lim(q[0]):
                        continue
                    if p[1] > lim(p[0]) or q[1] > lim(q[0]):  # shorten to the black's edge
                        a, b = (p, q) if p[1] <= lim(p[0]) else (q, p)
                        for _ in range(30):
                            m = (a + b) / 2
                            if m[1] <= lim(m[0]):
                                a = m
                            else:
                                b = m
                        p, q = (p, a) if p[1] <= lim(p[0]) else (a, q)
                    Q = clip_rect(_bar(p, q, _LW, 0.3 * _LW), -1, -1, 50.0, 126)
                    if Q is not None:
                        k.poly(Q)
    return draw


for _lv in range(_LEVELS):
    el(f"084h{_lv}", "Hex mesh glowing on the yoke", HU, "panel", role="#988670", mirror=True, z=4,
       opacity=round((_lv + 0.5) / _LEVELS, 3))(_hex_level(_lv))


@el("084d", "Rust band and centre facets", BL, "panel", role="b", mirror=True, z=5)
def _(k):
    _draw(k, "rm")


@el("084e", "Centre point facet", BL, "panel", role="#c45520", mirror=True, z=6)
def _(k):
    _draw(k, "morange")


@el("084f", "White chevron in the blade", BL, "panel", role="m", mirror=True, z=7)
def _(k):
    _draw(k, "chev")


@el("084g", "Black side blades", BL, "panel", role="l", mirror=True, z=8)
def _(k):
    _draw(k, "blades")
