"""Design 63: black jersey with yellow shoulder blocks, a double collar line, long yellow claws and a grey halftone
that fades out down the chest (reference "esport template/images/093_920212136346220974.jpg", 458 x 626 px).

Mirrored: the yellow mask's flip difference is smallest about x 228.5 px (flip IoU 0.958 there, the rest is
anti-aliasing at the needle tips). Units: x * 100/458, y * 125/626.

  colours   black #000000, yellow #fff000 (eroded median), halftone grey #5f5f5f (dot centres).
  shapes    every yellow region of the left half fitted with checks/fit_shapes_d063.py (fit_shapes, except that a
            gently bending side is ONE cubic when within 1.6 px, and is split into two lines only where it turns by
            more than 8 degrees; spec: blur 0.5, curve_tol 1.0, kink 8, kink_ratio 0.8): ref_data/d063.json, 38
            straight sides, 18 curves. At drawing time blunted corners (a straight side under 1 unit) are dropped
            and their neighbours run on to meet, short near-straight end caps become lines, and vertices on the
            panel border run on 1 unit past it. Mask IoU at 800 x 1000: yellow 0.916, black 0.963.
  halftone  a staggered lattice, measured from 400 dot components (scratchpad d063/dots2.py): columns every
            14.78 px, rows every 14.77 px from row 0 at y 10.83 px; even rows have a dot on the centre line, odd
            rows sit half a pitch over. The dots are round in the reference's pixels, their diameter falls linearly
            down the rows, d = 10.763 - 0.5 j px (j = row; fit residual under 0.33 px), so they vanish at row 21
            (y 321 px, 64 units). Drawn as ellipses (round in reference pixels) written exactly on the 0.1 grid
            (the method of design 29); dots hidden wholly under yellow are left out.
"""
import json
import os

import cv2
import numpy as np

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, os.environ.get("D063_FIT", "d063.json"))) as _f:
    _D = json.load(_f)

_C63 = ["#000000", "#fff000", "#5f5f5f", "#ffffff"]
_W, _H = 458, 626
_SX, _SY = 100 / _W, 125 / _H


def _bez(s, step=0.25):
    p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
    n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3


_LO, _HI = np.array([0.0, 0.0]), np.array([100.0, 125.0])


def _on_border(p, e=0.35):
    return (p[0] < _LO[0] + e) or (p[0] > _HI[0] - e) or (p[1] < _LO[1] + e) or (p[1] > _HI[1] - e)


def _bleed(P):
    """Vertices on the panel border run on 1 unit past it along their inner side's direction (design 61)."""
    P = P.copy()
    n = len(P)
    onb = np.array([_on_border(p) for p in P])
    Q = P.copy()
    for i in np.nonzero(onb)[0]:
        a, b = P[i - 1], P[(i + 1) % n]
        inner = [q for q, f in ((a, onb[i - 1]), (b, onb[(i + 1) % n])) if not f]
        p = P[i]
        if len(inner) == 1:
            d = p - inner[0]
            L = np.hypot(*d)
            if L > 1e-6:
                d = d / L
                ts = []
                for ax in (0, 1):
                    if abs(d[ax]) > 1e-6:
                        for lim in (_LO[ax] - 1, _HI[ax] + 1):
                            t = (lim - p[ax]) / d[ax]
                            if t > 0:
                                ts.append(t)
                t = min(ts) if ts else 0
                if t < 6:
                    Q[i] = p + d * t
                    continue
        q = p.copy()
        for ax in (0, 1):
            if p[ax] < _LO[ax] + 0.35:
                q[ax] = _LO[ax] - 1
            elif p[ax] > _HI[ax] - 0.35:
                q[ax] = _HI[ax] + 1
        Q[i] = q
    return Q


def _end_tangent(s, at_end):
    """Point and unit direction of a segment's line at one end (pointing along the segment)."""
    if s[0] == "L":
        a, b = np.array(s[1], float), np.array(s[2], float)
        d = b - a
        return (b if at_end else a), d / np.linalg.norm(d)
    p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
    d = (p3 - c2) if at_end else (c1 - p0)
    return (p3 if at_end else p0), d / (np.linalg.norm(d) + 1e-12)


def _sharpen(segs, short=1.0):
    """A blunted corner (a straight side under 1 unit, JPEG blur at a corner): dropped, its two neighbours run on
    along their own end directions to where they meet, so the corner is exact. Curve ends move with their control."""
    segs = [list(s) for s in segs]
    for i, s in enumerate(segs):  # a curve straight within 0.2 units, or a short one (an end cap under 3.5 units) within 0.5, is a line
        if s[0] == "C":
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            d = (p3 - p0) / np.linalg.norm(p3 - p0)
            off = max(abs(d[0] * (c - p0)[1] - d[1] * (c - p0)[0]) for c in (c1, c2)) * 0.75  # a cubic's bulge is 3/4 of its controls'
            if off < 0.2 or (off < 0.5 and np.linalg.norm(p3 - p0) < 3.5):
                segs[i] = ["L", s[1], s[4], s[5]]
    j = 0
    while j < len(segs) and len(segs) > 3:
        s = segs[j]
        n = len(segs)
        L = np.linalg.norm(np.array(s[-2], float) - np.array(s[1], float))
        if s[0] == "L" and L < short:
            A, B = segs[j - 1], segs[(j + 1) % n]
            pa, da = _end_tangent(A, True)
            pb, db = _end_tangent(B, False)
            M = np.array([da, -db]).T
            if abs(np.linalg.det(M)) > 1e-6:
                t = np.linalg.solve(M, pb - pa)
                q = pa + t[0] * da
                if t[0] > -0.2 and t[1] < 0.2 and np.linalg.norm(q - (pa + pb) / 2) < 1.2:
                    if A[0] == "L":
                        A[2] = q.tolist()
                    else:
                        A[3] = (np.array(A[3]) + q - pa).tolist(); A[4] = q.tolist()
                    if B[0] == "L":
                        B[1] = q.tolist()
                    else:
                        B[2] = (np.array(B[2]) + q - pb).tolist(); B[1] = q.tolist()
                    del segs[j]
                    continue
        j += 1
    return segs


def _ring(r):
    pts = []
    for s in _sharpen(r["segs"]):
        pts.extend([s[1]] if s[0] == "L" else _bez(s).tolist())
    return _bleed(np.array(pts, float))


def _yellow():
    return [_ring(r) for r in _D["y"] if not r["hole"]]


@el(63, "Black with yellow claws and halftone", SH, "panel", colors=_C63, role="a", mirror=True, z=10,
    texture=["none", 0, 0])
def _(k):
    """Yellow shoulder blocks, collar lines, side blocks and claws (left half)."""
    for P in _yellow():
        k.poly(P)


# ── halftone dots, written exactly on the 0.1 grid (copied from design 29) ──

def _unit_area():
    t = np.linspace(0, 1, 400, endpoint=False)[:, None]
    up = (1 - t) ** 3 * [1, 0] + 3 * (1 - t) ** 2 * t * [1, 4 / 3] + 3 * (1 - t) * t ** 2 * [-1, 4 / 3] + t ** 3 * [-1, 0]
    P = np.vstack([up, up[::-1] * [1, -1]])
    return 0.5 * abs(np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]))


def _writes_exactly(y, a, b):
    import re

    from vectorkit import Ink, exact_paths
    x = 30.0
    k = Ink(100, 125, px=1400)
    k.poly(_dot_ring(x, y, a, b))
    got = [float(v) for v in re.findall(r"-?\d+(?:\.\d+)?", exact_paths(k) or "")]
    c = 4 / 3 * a
    want = [x, y - b, x + c, y - b, x + c, y + b, x, y + b, x - c, y + b, x - c, y - b, x, y - b]
    return len(got) == 14 and np.allclose(got, want, atol=0.011)


def _row_dot(yc, rx, ry):
    ua = _unit_area()
    A = np.pi * rx * ry
    cands = []
    for y in (np.floor(yc * 20) / 20, np.ceil(yc * 20) / 20):
        half = abs(y * 10 - round(y * 10)) > 0.25
        for n in range(0, 14):
            b = n * 0.1 + (0.05 if half else 0.0)
            if b < 0.04:
                continue
            for m in range(1, 20):
                a = m * 0.075
                err = abs(np.log(ua * a * b / A)) + 2.0 * abs(np.log((a / b) / (rx / ry))) + abs(y - yc)
                cands.append((err, y, a, b))
    for _, y, a, b in sorted(cands):
        if _writes_exactly(y, a, b):
            return y, a, b
    raise ValueError("no exact dot")


def _half_curve(x, y, rx, ry, s):
    t = np.linspace(0, 1, 24, endpoint=False)[:, None]
    p0, c1, c2, p3 = (np.array(v) for v in ([x, y - ry], [x + s * 4 / 3 * rx, y - ry], [x + s * 4 / 3 * rx, y + ry], [x, y + ry]))
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3


def _dot_ring(x, y, a, b):
    right = _half_curve(x, y, a, b, 1)
    left = _half_curve(x, y, a, b, -1)
    return np.vstack([right, [[x, y + b]], left[1:][::-1]])


_PX, _PY, _Y0, _CX = 14.78, 14.77, 10.83, 229.0  # pitches, row 0 and centre line, continuous reference pixels


def _dots():
    """Left half and centre column: (cx, cy, rx, ry) in panel units."""
    polys = [P.astype(np.float32) for P in _yellow()]
    out = []
    for j in range(-1, 22):
        d = 10.763 - 0.5 * j
        if d < 1.0:
            continue
        yc = (_Y0 + _PY * j) * _SY
        rx, ry = d / 2 * _SX, d / 2 * _SY
        off = 0.0 if j % 2 == 0 else 0.5
        for i in range(0, 20):
            xc = (_CX - _PX * (i + off)) * _SX
            if xc + rx < -0.2 or yc + ry < -0.2:
                continue
            t = np.linspace(0, 2 * np.pi, 16, endpoint=False)
            ring = np.c_[xc + rx * np.cos(t), yc + ry * np.sin(t)]
            hidden = any(all(cv2.pointPolygonTest(P, (float(x), float(y)), False) > 0 for x, y in ring) for P in polys)
            if not hidden:
                out.append((xc, yc, rx, ry))
    return out


@el("063b", "Grey halftone fading down the chest", HU, "panel", role="b", mirror=True, z=2)
def _(k):
    rows = {}
    for xc, yc, rx, ry in _dots():
        if yc not in rows:
            rows[yc] = _row_dot(yc, rx, ry)
        y, a, b = rows[yc]
        x = round(xc * 10) / 10
        k.poly(_dot_ring(x, y, a, b))
