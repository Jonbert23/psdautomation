"""Design 9: white blades and orange claws on a navy hex mesh (reference 001_969470257291264815.jpg, 436 x 626).

Every number is a measurement of the reference (px, converted to panel units: x * 100/436, y * 125/626; pixel
index i has its centre at i + 0.5). Mirrored about x 218.0 (white-mask agreement 98.6%, best of 210-226). The crest,
"LOGO CLUB" and "SPONSOR" are masked out and never measured.
  shapes    checks/fit_shapes.py (straight sides meeting at sharp corners, a few Bezier curves at the collar):
            4 white regions (two of them the light-grey lines), 6 orange regions; ref_data/d009.json. Short caps
            left by the fit at needle tips and corners are replaced by the meeting point of the two sides.
  navy      base #082947 between light bars #0f375b: a 89.95 px repeat across (autocorrelation 0.916), mirror
            symmetric about the axis; bars (px from the axis, zero crossings of the folded column profile):
            |u| < 1.10, 7.98-10.15, 15.60-19.63, 24.72-29.79, 33.36-38.95 and 41.89-48.06 (around the half repeat)
  hex mesh  pointy-top hexagons, column pitch 17.169 px, row pitch 14.850 px (template correlation 0.63, regular in
            pixels), a vertical side on the axis in the rows at y 8.56 + 29.70 k px; lines ~1.1 px. Dark lines
            (the base colour) everywhere; light lines #2f6c9f (peak opacity 0.55: line contrast per 50 px block matches,
            correlation 0.98; 8 opacity steps) over them strongest at (axis, y 255 px), fading as a
            Gaussian, sigma 121 px down and 105 px across (fit rms 1.9 grey levels over 16 px blocks)
  white     #fefefe darkening towards the base colour by a = 0 at y 52 px, rising linearly to 0.1275 at y 415, then
            back to 0.057 at the hem (row medians), as 20 nested bands; the grey lines are a = 0.17 flat
  orange    #df7f0e; shoulder claws tinted (#ffbe3c, 0.47) to #eea324; the long claws darken down their length to
            #cd640d (y 285 -> 440 px, a 0.002 / px of #aa280c); the hem lines #bb5a17 (#8c2822, 0.43)
  rim       a dark edge round every orange claw, 2.3 px wide (colour profile away from the orange): black-navy 0.45
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import T, TX, pat

_W, _H = 436, 626
_SX, _SY = 100 / _W, 125 / _H
_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d009.json")) as _f:
    _D = json.load(_f)

_C9 = ["#082947", "#fefefe", "#df7f0e", "#ffffff"]


# ───────── fitted shapes: clean outlines ─────────

def _bez(s, step=0.2):
    p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
    n = max(6, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3


def _meet(a0, a1, b0, b1):
    d0, d1 = a1 - a0, b1 - b0
    A = np.array([d0, -d1]).T
    if abs(np.linalg.det(A)) < 1e-9:
        return None
    t = np.linalg.solve(A, b0 - a0)
    return a0 + t[0] * d0


# "SPONSOR" (masked when fitting, x 119-330, y 259-292 px): a blade cut off by the mask runs on under it to its tip
_SPON = (119 * _SX, 259 * _SY, 330 * _SX, 292 * _SY)


def _clean(segs):
    """Segments as [kind, points]: shift to pixel centres, then replace short caps (one to three short segments)
    between two long sides by the point where those sides meet: sharp needle tips and corners. A curved side
    keeps its shape; its end moves to the meeting point along its own end tangent."""
    off = np.array([0.5 * _SX, 0.5 * _SY])
    S = [[s[0], [np.array(p, float) + off for p in s[1:-1]]] for s in segs]
    for X in S:  # a curve that stays within 0.2 units of its chord is a straight side (no S-wiggle)
        if X[0] == "C":
            B = _bez(["C"] + [p.tolist() for p in X[1]], 0.05)
            d = X[1][3] - X[1][0]
            nrm = np.array([-d[1], d[0]]) / (np.linalg.norm(d) + 1e-12)
            if np.abs((B - X[1][0]) @ nrm).max() < 0.2:
                X[0], X[1] = "L", [X[1][0], X[1][3]]

    def seglen(X):
        return np.linalg.norm(X[1][-1] - X[1][0])

    def end_line(X, at_end):
        P = X[1]
        if X[0] == "L":
            return P[0], P[-1] - P[0]
        return (P[3], P[3] - P[2]) if at_end else (P[0], P[1] - P[0])

    changed = True
    while changed and len(S) > 4:
        changed = False
        n = len(S)
        for j in range(n):
            for run in (1, 2, 3):
                A, B = S[j - 1], S[(j + run) % n]
                R = [S[(j + i) % n] for i in range(run)]
                chord = np.linalg.norm(R[-1][1][-1] - R[0][1][0])
                if seglen(A) < 1.2 or seglen(B) < 1.2 or any(seglen(r) > 2.2 for r in R):
                    continue
                pa, da = end_line(A, True)
                pb, db = end_line(B, False)
                da, db = da / np.linalg.norm(da), db / np.linalg.norm(db)
                needle = float(da @ db) < -0.82          # the sides come back on themselves: a needle tip
                mid = (R[0][1][0] + R[-1][1][-1]) / 2
                masked = _SPON[0] - 0.6 < mid[0] < _SPON[2] and _SPON[1] - 0.6 < mid[1] < _SPON[3]
                if chord > (3.0 if needle and masked else 2.2 if needle else 1.0):
                    continue
                q = _meet(pa, pa + da, pb, pb + db)
                ok = q is not None and np.linalg.norm(q - mid) <= (10.0 if needle and masked else 3.2 if needle else 1.0)
                # the meeting point must lie ahead of both sides, not behind them
                ok = ok and (q - A[1][-1]) @ da >= -(chord + 0.3) and (B[1][0] - q) @ db >= -(chord + 0.3)
                if not ok:
                    if needle or chord > 0.6 or run > 1:
                        continue
                    q = mid  # a tiny jog (the edge steps back on itself): the two sides meet in its middle
                ea, eb = q - A[1][-1], q - B[1][0]
                A[1][-1] = q
                if A[0] == "C":
                    A[1][2] = A[1][2] + ea
                B[1][0] = q
                if B[0] == "C":
                    B[1][1] = B[1][1] + eb
                for i in sorted(((j + i) % n for i in range(run)), reverse=True):
                    del S[i]
                changed = True
                break
            if changed:
                break
    return S


def _ring(S):
    pts = []
    for kind, P in S:
        if kind == "L":
            pts.append(P[0])
        else:
            pts.extend(_bez(["C"] + [p.tolist() for p in P]))
    R = np.array(pts)
    # sides along the panel's edges run on past it, so no sliver of base shows at the border: a point on the
    # border moves out to 1 unit beyond it, sliding along the side that leaves the border (so that side keeps its
    # angle); points between two border points just move straight out
    for ax, edge, out, tol in ((0, 0.0, -1.0, 0.5), (1, 0.0, -1.0, 0.3), (1, 125.0, 126.0, 0.3)):
        on = np.abs(R[:, ax] - edge) < tol
        Q = R.copy()
        n = len(R)
        for i in np.nonzero(on)[0]:
            for nb in ((i - 1) % n, (i + 1) % n):
                if not on[nb] and abs(R[nb, ax] - R[i, ax]) > 1e-6:
                    t = (out - R[i, ax]) / (R[nb, ax] - R[i, ax])
                    Q[i] = R[i] + t * (R[nb] - R[i])
                    break
            else:
                Q[i, ax] = out
        R = Q
    return R


_WHITE = [_ring(_clean(r["segs"])) for r in _D["white"] if not r["hole"]]
_ORANGE = [_ring(_clean(r["segs"])) for r in _D["orange"] if not r["hole"]]
_GREYL = [1, 3]           # the light-grey lines among the white regions
_WFULL = [0, 2]


def _area(V):
    V = np.asarray(V)
    return 0.5 * np.sum(V[:, 0] * np.roll(V[:, 1], -1) - np.roll(V[:, 0], -1) * V[:, 1])


def _clip(P, n, c, above):
    """Sutherland-Hodgman against the half-plane n.p >= c (above) or <= c."""
    P = np.asarray(P, float)
    f = (lambda p: p @ n - c) if above else (lambda p: c - p @ n)
    out = []
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = f(p), f(q)
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out)


def _band(P, y0, y1):
    Q = _clip(P, np.array([0.0, 1.0]), y0, True)
    if len(Q) < 3:
        return None
    Q = _clip(Q, np.array([0.0, 1.0]), y1, False)
    return Q if len(Q) >= 3 and abs(_area(Q)) > 1e-4 else None


def _grow(V, d, limit=2.0):
    """Outline grown by d with mitred corners; a corner sharper than the mitre limit is bevelled."""
    V = np.asarray(V, float)
    if _area(V) < 0:
        V = V[::-1]
    keep = np.r_[True, np.hypot(*np.diff(V, axis=0).T) > 1e-6]
    V = V[keep]
    n = len(V)
    out = []
    for i in range(n):
        a, b, c = V[i - 1], V[i], V[(i + 1) % n]
        d0, d1 = (b - a) / np.linalg.norm(b - a), (c - b) / np.linalg.norm(c - b)
        n0, n1 = np.array([d0[1], -d0[0]]), np.array([d1[1], -d1[0]])
        q = _meet(a + n0 * d, b + n0 * d, b + n1 * d, c + n1 * d)
        if q is None or np.linalg.norm(q - b) > limit * d:
            out += [b + n0 * d, b + n1 * d]
        else:
            out.append(q)
    return np.array(out)


# ───────── navy textures ─────────

_P = 89.95                     # bar repeat, px
_BARS = [(-1.10, 1.10), (7.98, 10.15), (15.60, 19.63), (24.72, 29.79), (33.36, 38.95), (41.89, 48.06)]
_HA, _HR = 17.169, 14.850      # hex column and row pitch, px
# hex tile: 3 columns x 4 rows; the two pitches meet in one square tile within 0.2%
_S = (9 * 3 * _HA * _SX + 16 * 4 * _HR * _SY) / 25  # tile side, units (least squares of 3a and 4r)
_A, _R = _S / 3, _S / 4        # pitches used, units
_LW = 0.24                     # hex line width, units


@pat("d009-bars", "Navy barcode bars", TX, "vertical bars stripes barcode lines esports", scale=round(_P * _SX / 100, 5))
def _():
    """Design 9's light bars: six per 89.95 px repeat, mirror-symmetric about the tile's x 0 (the panel axis)."""
    k = T()
    s = 100 / _P
    for a, b in _BARS:
        for sg in ((1,) if a < 0 else (1, -1)):
            x0, x1 = sorted((sg * a * s, sg * b * s))
            k.poly([[x0, -1], [x1, -1], [x1, 101], [x0, 101]])
    return k


def _hex_cells():
    """Hex centres (units, relative to the panel centre) and their row parity. Rows at 62.5 -+ R/2 + 2Rk: the even
    ones (a side on the axis) above the centre."""
    out = []
    for j in range(-26, 26):
        y = -_R / 2 + j * _R
        sh = _A / 2 if j % 2 == 0 else 0.0
        for i in range(-16, 17):
            out.append((sh + i * _A, y))
    return out


def _hex_edges(cx, cy):
    """The three sides a cell owns (upper two slants and the left side): affine image of a regular hexagon."""
    h, t, s = _A / 2, 2 * _R / 3, _R / 3
    top, ul, ll, ur = (cx, cy - t), (cx - h, cy - s), (cx - h, cy + s), (cx + h, cy - s)
    return [(ul, top), (top, ur), (ll, ul)]


def _seg(p, q, w, ext):
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = (q - p) / np.linalg.norm(q - p)
    n = np.array([-d[1], d[0]]) * w / 2
    a, b = p - d * ext, q + d * ext
    return [a + n, b + n, b - n, a - n]


@pat("d009-hex", "Fine hex mesh lines", TX, "honeycomb hex hexagon mesh lines esports", scale=round(_S / 100, 5))
def _():
    """Design 9's hex mesh: 3 x 4 cells per tile (pointy-top, the affine image of the reference's regular hexagons),
    a side on the tile's x 0 in the rows at tile y -12.5 + 50 k."""
    k = T()
    f = 100 / _S
    for j in range(4):
        y = -12.5 + 25 * j
        sh = 100 / 6 if j % 2 == 0 else 0.0
        for i in range(3):
            for p, q in _hex_edges((sh + i * 100 / 3) / f, y / f):
                k.poly(np.array(_seg(np.array(p) * f, np.array(q) * f, _LW * f, 0.3 * _LW * f)))
    return k


# ───────── the pieces ─────────

@el(9, "White blades and orange claws on navy hex mesh", SH, "panel", colors=_C9, role="a", mirror=True, z=3,
    texture=[["es-tx-d009-bars", round(_P * _SX / 100, 5), 1.0, "#0f375b"],
             ["es-tx-d009-hex", round(_S / 100, 5), 1.0, "#082947"]])
def _(k):
    for R in _WHITE:
        k.poly(R)


# light hex lines, graded: Gaussian about (axis, y 255.4 px), sigma 120.9 px down, 104.9 px across
_HY, _HSY, _HSX = 255.4 * _SY, 120.9 * _SY, 104.9 * _SX
_LEVELS = 8
_HEXCOL, _HEXMAX = "#2f6c9f", 0.55


def _inside_white(p):
    import cv2
    for R in _WHITE:
        if cv2.pointPolygonTest(R.astype(np.float32), (float(p[0]), float(p[1])), True) > 0.4:
            return True
    return False


def _hex_level(lv):
    def draw(k):
        for cx, cy in _hex_cells():
            for p, q in _hex_edges(cx, cy):
                p = np.array(p) + [50, 62.5]
                q = np.array(q) + [50, 62.5]
                m = (p + q) / 2
                if m[0] > 50.01 or m[1] < -1 or m[1] > 126 or m[0] < -1:
                    continue
                g = np.exp(-0.5 * (((m[1] - _HY) / _HSY) ** 2 + ((m[0] - 50) / _HSX) ** 2))
                if min(int(g * _LEVELS), _LEVELS - 1) != lv or g < 0.5 / _LEVELS:
                    continue
                if _inside_white(p) and _inside_white(q):
                    continue
                k.poly(_seg(p, q, _LW, 0.3 * _LW))
    return draw


for _lv in range(_LEVELS):
    el(f"009h{_lv}", "Light hex lines over the chest", HU, "panel", role=_HEXCOL, mirror=True, z=1,
       opacity=round(_HEXMAX * (_lv + 0.5) / _LEVELS, 3))(_hex_level(_lv))


@el("009g", "Light grey lines", SH, "panel", role="m", mirror=True, z=4, opacity=0.17)
def _(k):
    for i in _GREYL:
        k.poly(_WHITE[i])


# white shading: nested bands, each a little more of the base colour
_WA = [(52.0 * _SY + 0.5 * _SY, 0.0), (415.0 * _SY, 0.1275), (126.0, 0.057)]
_WN = 20


def _shade(lv):
    t = (lv + 0.5) * _WA[1][1] / _WN
    (y0, a0), (y1, a1), (y2, a2) = _WA
    lo = y0 + (t - a0) / (a1 - a0) * (y1 - y0)
    hi = 126.0 if t <= a2 else y1 + (a1 - t) / (a1 - a2) * (y2 - y1)

    def draw(k):
        for i in _WFULL:
            Q = _band(_WHITE[i], lo, hi)
            if Q is not None:
                k.poly(Q)
    return draw


for _lv in range(_WN):
    el(f"009s{_lv:02d}", "White shading towards the waist", SH, "panel", role="m", mirror=True, z=5,
       opacity=round(_WA[1][1] / _WN, 5))(_shade(_lv))


@el("009r", "Dark rims round the claws", SH, "panel", role="#000814", mirror=True, z=2, opacity=0.45)
def _(k):
    for R in _ORANGE:
        k.poly(_grow(R, 2.3 * (_SX + _SY) / 2))


@el("009o", "Orange claws", SH, "panel", role="b", mirror=True, z=7)
def _(k):
    for R in _ORANGE:
        k.poly(R)


@el("009t", "Golden shoulder claws", SH, "panel", role="#ffbe3c", mirror=True, z=8, opacity=0.47)
def _(k):
    k.poly(_ORANGE[0])


@el("009d", "Deep orange hem lines", SH, "panel", role="#8c2822", mirror=True, z=8, opacity=0.43)
def _(k):
    k.poly(_ORANGE[3])


# the long claws darken down their length: 0.002 a per px of #aa280c from y 285 px; nested bands of 0.05
def _claw(lv):
    y = (285 + 25 * (lv + 0.5)) * _SY

    def draw(k):
        Q = _band(_ORANGE[2], y, 126)
        if Q is not None:
            k.poly(Q)
    return draw


for _lv in range(8):
    el(f"009c{_lv}", "Long claw darkening", SH, "panel", role="#aa280c", mirror=True, z=8, opacity=0.05)(_claw(_lv))
