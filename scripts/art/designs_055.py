"""Design 55: pink chevron fan and zigzag lines over black isometric cubes (reference
"esport template/images/079_687713805646386731.jpg", 436 x 626 px). The "JERSEY VECTOR" box is left out.

Mirrored about x 217.5 px (stars, blades and pink pieces measured both sides: centres 217.5-217.55; pink mask vs.
its mirror IoU 0.966 at offset 0). Pixel centres map to panel units by ((x + 0.5) * 100/436, (y + 0.5) * 125/626).
Every number below is in ref_data/d055.json (scratch scripts: scratchpad d055/).
  shapes     checks/fit_shapes.py on the flat colours (nearest of black #0c0c0c, pink, white; straight sides, sharp
             corners, worst fit 0.6 px): the white top (one region down to the pink fan), two white blades, the
             pink fan (4 regions); fan pieces are cut exactly at the seam plus the mirror of their last 0.3 units
  zigzag     the pink zigzag line rebuilt as one stroke: 8 straight runs, each centreline and width measured from
             perpendicular profiles every 1 % of its length (centre rms 0.03-0.08 px; widths 4.5-7.0 px, linear
             along each run, joined at the vertices), round caps at the 4 hairpins, mitres at the 3 corners,
             needle ends; drawn in reference px and mapped to units
  zone       the striped pink side panel: two lines fitted to its convex outline (rms 0.32 px for the diagonal),
             meeting at 13.95 / 92.24 units
  stripes    12 black lines, each traced row by row (sub-pixel darkness centroids) and fitted: bottom x 6.33 + 5.961 i
             px, slope 0.00251 + 0.00526 i + 0.00023 i^2 (px/px), width at the hem 0.97 + 0.233 i px (darkness sum),
             tapering linearly to nothing at y 315 px (the fitted zero heights of the lines: median 315)
  stars      three 5-point stars fitted as models (centre, size; shared shape: inner radius 0.50, x squash 0.975,
             black outline 1.03 px, pink inner star 0.42): centres x 33.0 px, y 477.35 / 518.0 / 562.98,
             outer radius 13.96 / 16.81 / 19.59 px
  texture    my own isometric cube grid (not traced): cube lattice from the autocorrelation of the reference
             (58 px across = 13.30 units, rows 44 px = 8.79 units); 4 cubes x 6 rows per tile (53.0 units, within
             0.5 %), every face ruled 6 x 6 along its two edge directions (1.10 units, the reference's fine pitch
             5.1 px = 1.17 units). White lines on the black (base); on the white top the same lattice as black
             lines clipped to the white region (a texture sits under every piece, so the top carries its own).
  colours    black #0c0c0c, pink #f20463 (median of the eroded pink), white #ffffff
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import T, TX, pat

_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DIR, "d055.json")) as _f:
    _D = json.load(_f)

_C55 = ["#030303", "#f20463", "#ffffff", "#ffffff"]

# ── cube grid ──
_L = 53.0            # tile size in units: 4 cubes across, 6 rows down
_NC, _NR, _NS = 4, 6, 6
_LW = 0.35           # line width, units (about a third of the 1.10-unit ruling, as in the reference)
_TEX_OP = 0.06       # white lines on the black (calibrated on the body mean and spread)
_TOP_OP = 0.09       # black lines on the white top (calibrated on the top mean)
_DY = -0.5           # cube rows sit 0.5 units above the panel centre (lattice phase fitted to the reference)
_FACE_OP = 0.025     # top faces lighter: +3.7 levels over the side faces in the low-passed reference (face model fit, r 0.64)


def _cube_lines(cx, cy, w, r):
    """The ruled faces of one cube (centre cx, cy; width w; row step r): list of (p, q) segments."""
    H = r * 4 / 3
    Tp, R1, C, L1 = np.array([0, -H / 2]), np.array([w / 2, -H / 4]), np.array([0, 0]), np.array([-w / 2, -H / 4])
    B, L2, R2 = np.array([0, H / 2]), np.array([-w / 2, H / 4]), np.array([w / 2, H / 4])
    o = np.array([cx, cy], float)
    segs = []
    for O, u, v in ((L1, Tp - L1, C - L1), (L1, C - L1, L2 - L1), (C, R1 - C, B - C)):
        for k in range(_NS + 1):
            f = k / _NS
            segs.append((o + O + f * u, o + O + f * u + v))
            segs.append((o + O + f * v, o + O + f * v + u))
    return segs


def _quad(p, q, w):
    d = (q - p) / np.linalg.norm(q - p)
    n = np.array([-d[1], d[0]]) * w / 2
    e = d * w * 0.3
    a, b = p - e, q + e
    return [a + n, b + n, b - n, a - n]


@pat("d055-cubes", "Ruled isometric cubes", TX, "isometric cubes grid lines 3d boxes esports", scale=round(_L / 100, 4))
def _():
    k = T()
    w, r = 100 / _NC, 100 / _NR
    lw = _LW / _L * 100
    seen = set()
    for j in range(_NR):
        for i in range(_NC):
            for p, q in _cube_lines(i * w + ((j + 1) % 2) * w / 2, j * r + _DY / _L * 100, w, r):
                kk = tuple(sorted([tuple(np.round(p, 3)), tuple(np.round(q, 3))]))
                if kk in seen:
                    continue
                seen.add(kk)
                k.poly(_quad(p, q, lw))
    return k


@pat("d055-cubetops", "Isometric cube tops", TX, "isometric cubes tops rhombus 3d boxes esports", scale=round(_L / 100, 4))
def _():
    k = T()
    w, r = 100 / _NC, 100 / _NR
    H = r * 4 / 3
    for j in range(_NR):
        for i in range(_NC):
            cx, cy = i * w + ((j + 1) % 2) * w / 2, j * r + _DY / _L * 100
            k.poly([[cx, cy - H / 2], [cx + w / 2, cy - H / 4], [cx, cy], [cx - w / 2, cy - H / 4]])
    return k


def _clip_seg(p, q, P):
    """Parts of segment p-q inside polygon P (even-odd), as (a, b) pairs."""
    P = np.asarray(P, float)
    A, Bv = P, np.roll(P, -1, 0)
    d = q - p
    ts = [0.0, 1.0]
    for a, b in zip(A, Bv):
        e = b - a
        den = d[0] * e[1] - d[1] * e[0]
        if abs(den) < 1e-12:
            continue
        t = ((a[0] - p[0]) * e[1] - (a[1] - p[1]) * e[0]) / den
        s = ((a[0] - p[0]) * d[1] - (a[1] - p[1]) * d[0]) / den
        if 0 < t < 1 and 0 <= s <= 1:
            ts.append(t)
    ts = sorted(ts)
    out = []
    for t0, t1 in zip(ts, ts[1:]):
        if t1 - t0 < 1e-6:
            continue
        m = p + d * (t0 + t1) / 2
        x, y = m
        inside = False
        for a, b in zip(A, Bv):
            if (a[1] > y) != (b[1] > y) and x < a[0] + (y - a[1]) * (b[0] - a[0]) / (b[1] - a[1]):
                inside = not inside
        if inside:
            out.append((p + d * t0, p + d * t1))
    return out


def _clip_convex(P, Q):
    """Polygon P clipped by convex polygon Q (Sutherland-Hodgman)."""
    P = [np.asarray(p, float) for p in P]
    Q = np.asarray(Q, float)
    s = np.sign(0.5 * np.sum(Q[:, 0] * np.roll(Q[:, 1], -1) - np.roll(Q[:, 0], -1) * Q[:, 1]))
    for a, b in zip(Q, np.roll(Q, -1, 0)):
        def side(p):
            return s * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]))
        out = []
        for i in range(len(P)):
            p, q = P[i], P[(i + 1) % len(P)]
            fp, fq = side(p), side(q)
            if fp >= 0:
                out.append(p)
            if (fp >= 0) != (fq >= 0):
                out.append(p + (q - p) * fp / (fp - fq))
        P = out
        if len(P) < 3:
            return None
    return np.array(P)


def _half(P, a, b, c):
    """The part of polygon P with a x + b y + c >= 0 (one half-plane, Sutherland-Hodgman)."""
    P = np.asarray(P, float)
    out = []
    for i in range(len(P)):
        p, q = P[i], P[(i + 1) % len(P)]
        fp, fq = a * p[0] + b * p[1] + c, a * q[0] + b * q[1] + c
        if fp >= 0:
            out.append(p)
        if (fp >= 0) != (fq >= 0):
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out) if len(out) >= 3 else None


def _seam(k, P):
    """Draw P's left half up to the seam exactly, plus the mirror of its last 0.3 units: the overlap with the
    mirrored copy then lies inside the mirrored shape (no hairline at the seam, no bump past either edge)."""
    L = _half(P, -1, 0, 50.0)
    if L is None:
        return
    k.poly(L)
    S = _half(L, 1, 0, -49.7)
    if S is not None and np.ptp(S[:, 0]) > 0.01:
        k.poly(np.c_[100 - S[:, 0], S[:, 1]][::-1])


_TOP_HALF = _half(_D["light"][0], -1, 0, 50.0)   # the see-through grid stops at the seam (no double layer)


@el(55, "Pink chevron fan on black cubes", BL, "panel", colors=_C55, role="b", mirror=True, z=1,
    texture=[["es-tx-d055-cubetops", round(_L / 100, 4), _FACE_OP, "#ffffff"],
             ["es-tx-d055-cubes", round(_L / 100, 4), _TEX_OP, "#ffffff"]])
def _(k):
    _seam(k, _D["light"][0])


@el("055b", "Cube grid on the white top", BL, "panel", role="#000000", mirror=True, z=2, opacity=_TOP_OP)
def _(k):
    w, r = _L / _NC, _L / _NR
    seen = set()
    for j in range(-8, 2):
        for i in range(-5, 1):
            cx, cy = 50 + i * w + ((j + 1) % 2) * w / 2, 62.5 + _DY + j * r
            if cy > 40 or cx < -w:
                continue
            for p, q in _cube_lines(cx, cy, w, r):
                kk = tuple(sorted([tuple(np.round(p, 3)), tuple(np.round(q, 3))]))
                if kk in seen:
                    continue
                seen.add(kk)
                for a, b in _clip_seg(p, q, _TOP_HALF):
                    Q = _half(_quad(a, b, _LW), -1, 0, 50.0) if np.linalg.norm(b - a) > 0.05 else None
                    if Q is not None:
                        k.poly(Q)


@el("055c", "Pink chevron fan and zigzag", BL, "panel", role="a", mirror=True, z=3)
def _(k):
    for P in _D["pink"]:
        _seam(k, P)
    # the zigzag: one stroke rebuilt from its runs (see the docstring), trapezoids + round hairpins + mitres
    for P in _D["zig"]:
        k.poly(P)


@el("055d", "White blades", BL, "panel", role="b", mirror=True, z=3)
def _(k):
    for P in _D["light"][1:]:
        k.poly(P)


_ZONE = np.array(_D["zone"], float)


@el("055e", "Pink striped side panel", PA, "panel", role="a", mirror=True, z=4)
def _(k):
    k.poly(_ZONE)


@el("055f", "Fanned black stripe lines", PA, "panel", role="m", mirror=True, z=5)
def _(k):
    for P in _D["lines"]:
        Q = _clip_convex(P, _ZONE)
        if Q is not None:
            k.poly(Q)


@el("055g", "Star outlines", MA, "panel", role="m", mirror=True, z=6)
def _(k):
    for s in _D["stars"]:
        k.poly(s["outline"])


@el("055h", "White stars", MA, "panel", role="b", mirror=True, z=7)
def _(k):
    for s in _D["stars"]:
        k.poly(s["white"])


@el("055i", "Pink star centres", MA, "panel", role="a", mirror=True, z=8)
def _(k):
    for s in _D["stars"]:
        k.poly(s["pink"])
