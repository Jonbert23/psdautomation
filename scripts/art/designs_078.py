"""Design 78: white jersey with a grey topographic contour map, a dark purple graffiti disc on the left edged by a
black crescent, a white swoosh cutting into it and two dark purple claw blades below (reference
"esport template/images/122_687713805646386679.jpg", 436 x 626 px). Not mirrored.

Measured, not traced (scratchpad d078/: m1-m3.py, syn.py, cres*.py, runs.py, arcs*.py, topo.py, graf.py). Panel units
= x * 100/436, y * 125/626. The "JERSEY VECTOR" box is masked out and not drawn.
  colours   white #fefdfe, dark purple #1f0642 (69% of the disc), violet #6308b8 (4.5%), orange #c36a54 (0.6%), white
            marks 25.8% of the disc (dots 4.6% of that), black crescent #000000, topographic lines grey (core ~165).
  disc      its edge is three smooth curves, each fitted to edge points read row by row (or column by column) where
            the edge is clean, graffiti marks on the edge rejected: the outer edge C x(y) (the crescent's outer edge,
            331.5 px at the top, widest 351 px at y 144, smoothing spline), the white swoosh's upper edge A y(x)
            (from 535 px on the left edge, spline) and its right edge B x(y) (cubic, resid 2.0 px). A and B meet at
            the swoosh's tip (259.8, 288.2 px); B and C at the needle tip of the thin purple strip (184.9, 495.2).
  crescent  black band along C: its width measured per row (inner edge where the blue channel crosses half way
            from black to the purple), 43 px at the top to 2.5 px at y 394 (spline), tapered to nothing at y 430.
  blades    the two dark purple claws below: checks/fit_shapes_d077.py (organic, worst fit 1.3 px).
  topo      my own contour map (iso-lines of seeded smooth noise, drawn as one piece, only where the disc does not
            hide it): line 0.30 units (1.49 px measured), spacing tuned so the line cover on the white matches the
            reference (12.4% vs 11.7%; skeleton estimate 13.1 px). Not a tile: tile edges left hairlines.
  graffiti  my own, seeded, clipped to the disc: white chevrons and bars along the measured edge directions (panel
            units: 40-60 deg 26%, 100-110 deg 12%, 70-80 deg 8%), bar widths 1.2-3.2 units (median 5.7 px, 90% 13.7
            px), orange V slivers inside chevron corners, groups of parallel violet strokes (36 strokes, 5.7 px wide,
            running at 10-30 deg), clusters of white dots (~330 dots of ~2 px) and dark distress specks on the white;
            amounts tuned to the measured shares of the disc.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import NA, TX

_W, _H = 436, 626
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d078.json")) as _f:
    _D = json.load(_f)
_C78 = ["#ffffff", "#1f0642", "#6308b8", "#ffffff"]
_SX, _SY = 100 / _W, 125 / _H


def _u(P):
    return np.asarray(P, float) * [_SX, _SY]


# ───────── the disc's edge curves (reference px, dense samples of the fitted curves) ─────────
_A = np.array(_D["A"])  # (x, y): swoosh upper edge, y as a function of x
_B = np.array(_D["B"])  # (y, x): swoosh right edge, x as a function of y
_Cc = np.array(_D["C"])  # (y, x): outer edge, x as a function of y
_TT = np.array(_D["tipT"])
_TN = np.array(_D["tipN"])
_CR = np.array(_D["cres"])  # (y, width)


def _xC(y):
    return np.interp(np.minimum(y, _TN[1]), _Cc[:, 0], _Cc[:, 1])


def _yA(x):
    return np.interp(x, _A[:, 0], _A[:, 1])


def _xB(y):
    return np.interp(y, _B[:, 0], _B[:, 1])


def _disc_px():
    """The disc outline in px: top-left corner, along the top to C, down C to the needle tip, up B to the swoosh
    tip, down A to the left edge."""
    y = np.arange(-3, _TN[1], 0.5)
    C = np.c_[_xC(y), y]
    yb = np.arange(_TN[1], _TT[1], -0.5)
    Bp = np.c_[_xB(yb), yb]
    xa = np.arange(_TT[0], 0, -0.5)
    Ap = np.c_[xa, _yA(xa)]
    return np.vstack([[[-3, -3]], C, [_TN], Bp, [_TT], Ap, [[-3, _yA(0.0)]]])


def _crescent_px():
    y = _CR[:, 0]
    w = _CR[:, 1]
    xo = _xC(y) + 0.3  # just past the disc's edge, so no purple shows outside the black
    keep = (w > 0) | (y < 400)
    y, w, xo = y[keep], w[keep], xo[keep]
    yend = y[-1] + 0.5
    return np.vstack([[[xo[0] + 0.6, -3]], np.c_[xo, y], [[_xC(yend), yend]], np.c_[xo - 0.3 - w, y][::-1], [[xo[0] - 0.3 - w[0] - 1.2, -3]]])


# ───────── clipping marks to the disc ─────────
# The swoosh is the one wedge below A and left of B (A and B run on past the swoosh tip along their tangents, so they
# never meet again). So disc = H_C and (H_A or H_B), and a mark is drawn as two overlapping parts, P & H_C & H_A and
# P & H_C & H_B: same colour, so the overlap shows no seam.
_BIG = 1e4
_SA = (_yA(_TT[0]) - _yA(_TT[0] - 2.0)) / 2.0  # dy/dx of A at the tip
_SB = (_xB(_TT[1] + 2.0) - _xB(_TT[1])) / 2.0  # dx/dy of B at the tip


def _yAx(x):
    return _yA(x) if x <= _TT[0] else _TT[1] + _SA * (x - _TT[0])


def _xBx(y):
    return _xB(y) if y >= _TT[1] else _TT[0] + _SB * (y - _TT[1])


def _fC(p):
    return _xC(p[1]) - p[0]


def _fA(p):
    return _yAx(p[0]) - p[1]


def _fB(p):
    return -_BIG if p[1] > _TN[1] else p[0] - _xBx(p[1])


def _cross(p, q, f):
    a, b = 0.0, 1.0
    fa = f(p)
    for _ in range(40):
        m = (a + b) / 2
        if (f(p + (q - p) * m) >= 0) == (fa >= 0):
            a = m
        else:
            b = m
    return p + (q - p) * (a + b) / 2


def _boundary(p, q, f):
    """Points along the curve of f between two points on it (so a cut follows the curve, not a chord)."""
    if f is _fA:
        xs = np.linspace(p[0], q[0], max(2, int(abs(q[0] - p[0]) / 0.6)))[1:-1]
        return [np.array([x, _yAx(x)]) for x in xs]
    ys = np.linspace(p[1], q[1], max(2, int(abs(q[1] - p[1]) / 0.6)))[1:-1]
    g = _xC if f is _fC else _xBx
    return [np.array([g(y), y]) for y in ys if (f is not _fB) or (y <= _TN[1])]


def _clip(P, f, sign=1):
    g = (lambda p: f(p)) if sign > 0 else (lambda p: -f(p))
    out, onb = [], []
    n = len(P)
    for i in range(n):
        p, q = P[i - 1], P[i]
        gp, gq = g(p), g(q)
        if gq >= 0:
            if gp < 0:
                out.append(_cross(p, q, g)); onb.append(True)
            out.append(q); onb.append(False)
        elif gp >= 0:
            out.append(_cross(p, q, g)); onb.append(True)
    if len(out) < 3:
        return None
    res = []
    for i in range(len(out)):
        res.append(out[i])
        j = (i + 1) % len(out)
        if onb[i] and onb[j]:
            res.extend(_boundary(out[i], out[j], f))
    return np.array(res)


def _dense(P, step=1.0):
    P = np.asarray(P, float)
    out = []
    for i in range(len(P)):
        p, q = P[i], P[(i + 1) % len(P)]
        k = max(1, int(np.hypot(*(q - p)) / step))
        out.extend(p + (q - p) * t for t in np.arange(k) / k)
    return np.array(out)


def _in_disc(Pu):
    """A mark (panel units) clipped to the disc: a list of polygons in panel units."""
    P = _dense(np.asarray(Pu, float) / [_SX, _SY])
    Q = _clip(P, _fC)
    if Q is None:
        return []
    res = []
    for f in (_fA, _fB):
        if all(f(q) >= 0 for q in Q):  # wholly on the disc side of this curve: no second part needed
            res = [Q]
            break
        R = _clip(Q, f)
        if R is not None:
            res.append(R)
    return [_lean(_u(r)) for r in res if len(r) >= 3]


def _lean(P, tol=0.012):
    """Drop points that lie on the straight line through their neighbours (left over from densifying the edges)."""
    P = np.asarray(P, float)
    changed = True
    while changed and len(P) > 3:
        changed = False
        keep = np.ones(len(P), bool)
        i = 0
        while i < len(P):
            a, b, c = P[i - 1], P[i], P[(i + 1) % len(P)]
            d = c - a
            L = np.hypot(*d)
            if L > 1e-9 and abs(d[0] * (b - a)[1] - d[1] * (b - a)[0]) / L < tol and keep[i - 1]:
                keep[i] = False
                changed = True
                i += 1  # never drop two neighbours in one pass
            i += 1
        P = P[keep]
    return P


# ───────── my graffiti (seeded) ─────────
def _bar(a, b, w):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    n = np.array([-d[1], d[0]]) * w / 2
    return np.array([a + n, b + n, b - n, a - n])


def _dirv(deg):
    return np.array([np.cos(np.radians(deg)), np.sin(np.radians(deg))])


def _chevron(c, a1, a2, L1, L2, w):
    """Two bars meeting at a mitred apex c, arms along a1 and a2 (degrees)."""
    u1, u2 = _dirv(a1), _dirv(a2)
    bis = u1 + u2
    bis /= np.linalg.norm(bis)
    s = np.sqrt(max(1e-6, 1 - (u1 @ bis) ** 2))
    half = w / 2 / s
    inner = c + bis * half
    outer = c - bis * half
    return np.array([outer, outer + u1 * (L1 + half), inner + u1 * L1, inner, inner + u2 * L2, outer + u2 * (L2 + half)])


_DIRS = ([50, 105], [45, 105], [55, 100], [50, 75], [105, 160], [230, 285], [75, 160], [0, 50], [140, 75], [20, 105])


def _graffiti():
    r = np.random.default_rng(7801)
    white, orange, violet, dots, specks = [], [], [], [], []
    # chevrons: a loose grid of motifs over the disc, each turned one of the measured ways
    cells = [(x, y) for y in np.arange(3, 112, 11.0) for x in np.arange(1 + (y % 22 > 1) * 6.5, 82, 13.0)]
    for cx, cy in cells:
        c = np.array([cx + r.uniform(-2.5, 2.5), cy + r.uniform(-2.5, 2.5)])
        kind = r.choice(["chev", "chev", "chev", "bar", "wedge", "wedge", "frame"])
        a1, a2 = _DIRS[r.integers(len(_DIRS))]
        if r.random() < 0.5:
            a1, a2 = a1 + 180, a2 + 180
        w = float(np.clip(r.lognormal(np.log(1.85), 0.3), 1.1, 3.4))
        if kind == "chev":
            L1, L2 = r.uniform(8, 17), r.uniform(8, 17)
            white.append(_chevron(c, a1, a2, L1, L2, w))
            if r.random() < 0.4:  # an orange sliver in the corner
                bis = _dirv(a1) + _dirv(a2)
                bis /= np.linalg.norm(bis)
                o = c + bis * (w * 1.6 + 0.6)
                orange.append(_chevron(o, a1, a2, L1 * 0.45, L2 * 0.45, 0.5))
        elif kind == "bar":
            d = _dirv(r.choice([a1, a2]))
            L = r.uniform(10, 22)
            white.append(_bar(c - d * L / 2, c + d * L / 2, w * 1.2))
        elif kind == "wedge":  # a big angular shard: a triangle with sides along the motif's directions
            d1, d2 = _dirv(a1), _dirv(a2)
            L1, L2 = r.uniform(5, 11), r.uniform(5, 11)
            white.append(np.array([c, c + d1 * L1, c + d2 * L2]))
        else:  # a parallelogram frame of four thin bars
            d1, d2 = _dirv(a1), _dirv(a2)
            L1, L2 = r.uniform(8, 13), r.uniform(6, 10)
            wf = w * 0.6
            corners = [c, c + d1 * L1, c + d1 * L1 + d2 * L2, c + d2 * L2]
            for i in range(4):
                p, q = corners[i], corners[(i + 1) % 4]
                d = (q - p) / np.linalg.norm(q - p)
                white.append(_bar(p - d * wf / 2, q + d * wf / 2, wf))
        # splinters off the white: thin slivers along the bar direction
        for _ in range(int(r.integers(1, 4))):
            d = _dirv(r.choice([a1, a2]))
            p = c + d * r.uniform(-3, 10) + np.array([-d[1], d[0]]) * r.uniform(-w * 1.5, w * 1.5)
            L = r.uniform(1.5, 5)
            n = np.array([-d[1], d[0]])
            white.append(np.array([p, p + d * L * 0.5 + n * r.uniform(0.15, 0.35), p + d * L]))
    # violet stroke groups: parallel strokes at 10-30 degrees, ends cut along 105 degrees
    for _ in range(18):
        c = np.array([r.uniform(-2, 75), r.uniform(2, 108)])
        ang = r.uniform(8, 30)
        d = _dirv(ang)
        e = _dirv(105)
        m = int(r.integers(3, 6))
        gap = r.uniform(1.9, 2.5)
        for i in range(m):
            L = r.uniform(4, 9)
            w = r.uniform(1.2, 1.7)
            s = c + e * i * gap / max(0.3, abs(np.cross(d, e))) + d * r.uniform(-1, 1)
            violet.append(np.array([s, s + d * L, s + d * L + e * w / abs(np.cross(d, e)), s + e * w / abs(np.cross(d, e))]))
    # white dot clusters
    t8 = np.linspace(0, 2 * np.pi, 7, endpoint=False)
    for _ in range(9):
        c = np.array([r.uniform(4, 72), r.uniform(6, 106)])
        for _ in range(int(r.integers(65, 85))):
            p = c + r.normal(0, [2.6, 2.2])
            rr = r.uniform(0.26, 0.36)
            dots.append(np.c_[p[0] + rr * np.cos(t8), p[1] + rr * np.sin(t8)])
    # distress: small dark angular specks over the white marks
    from scipy.spatial import ConvexHull
    for P in white[:]:
        if len(P) < 4:
            continue
        lo, hi = P.min(0), P.max(0)
        for _ in range(int(r.integers(2, 7))):
            p = np.array([r.uniform(lo[0], hi[0]), r.uniform(lo[1], hi[1])])
            n_ = int(r.integers(4, 6))
            tt = np.sort(r.uniform(0, 2 * np.pi, n_))
            sz = r.uniform(0.15, 0.45)
            Q = np.c_[sz * r.uniform(0.6, 1.5, n_) * np.cos(tt), sz * r.uniform(0.3, 0.8, n_) * np.sin(tt)] + p
            try:
                specks.append(Q[ConvexHull(Q).vertices])
            except Exception:  # noqa: BLE001
                pass
    return dict(white=white, orange=orange, violet=violet, dots=dots, specks=specks)


_G = None


def _marks(kind):
    global _G
    if _G is None:
        _G = _graffiti()
    out = []
    for P in _G[kind]:
        out.extend(_in_disc(P))
    return out


def _topo_lines():
    """My contour map: iso-lines of seeded smooth noise over the panel (0.25-unit grid), every line smoothed along its
    own length and drawn as one even 0.30-unit band; loops under 5 units long are left out (no blobs)."""
    from scipy.ndimage import gaussian_filter, gaussian_filter1d
    from skimage.measure import find_contours
    r = np.random.default_rng(7811)
    g = 0.25
    ny, nx = int(130 / g), int(106 / g)
    f = gaussian_filter(r.standard_normal((ny, nx)), 6.5 / g) + 0.25 * gaussian_filter(r.standard_normal((ny, nx)), 2.6 / g) * 6.5 / 2.6
    gy, gx = np.gradient(f)
    step = _SPACING * np.median(np.hypot(gx, gy)) / g  # level step for the measured mean spacing
    lines = []
    for lev in np.arange(f.min() + step / 2, f.max(), step):
        for c in find_contours(f, lev):
            P = c[:, ::-1] * g + [-3, -3]
            closed = np.allclose(P[0], P[-1])
            d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
            if d[-1] < (5 if closed else 2):
                continue
            t = np.arange(0, d[-1], 0.2)
            Q = np.c_[np.interp(t, d, P[:, 0]), np.interp(t, d, P[:, 1])]
            mode = "wrap" if closed else "nearest"
            Q = np.c_[gaussian_filter1d(Q[:, 0], 3, mode=mode), gaussian_filter1d(Q[:, 1], 3, mode=mode)][::3]
            if closed:
                Q = np.vstack([Q, Q[:1]])
            # only the stretches the disc does not hide (run 1 unit on under its edge)
            ix = np.clip(np.round(Q * 10).astype(int) + 30, 0, [_DM.shape[1] - 1, _DM.shape[0] - 1])
            hid = _DM[ix[:, 1], ix[:, 0]] > 0
            if not hid.any():
                lines.append(Q)
                continue
            run = []
            for q, h in zip(Q, hid):
                if not h:
                    run.append(q)
                elif run:
                    if len(run) > 1:
                        lines.append(np.array(run))
                    run = []
            if len(run) > 1:
                lines.append(np.array(run))
    return lines


def _disc_mask():
    """The disc shrunk by 1 unit, on a 0.1-unit raster (3 units of margin), for leaving out hidden topo lines."""
    import cv2
    m = np.zeros((1310, 1060), np.uint8)
    cv2.fillPoly(m, [np.round((_u(_disc_px()) + 3) * 10).astype(np.int32)], 1)
    return cv2.erode(m, np.ones((21, 21), np.uint8))


_DM = _disc_mask()


_SPACING = 3.4  # line spacing: tuned so the line cover on the white matches the reference (11.7%; 13.1 px by skeleton)


@el(78, "White topo with purple graffiti disc", PA, "panel", colors=_C78, role="a", mirror=False, z=2,
    texture=["none", 0, 0])
def _(k):
    k.poly(_u(_disc_px()))


@el("078t", "Grey topographic contour lines", TX, "panel", role="#b3b0b8", mirror=False, z=1)
def _(k):
    for Q in _topo_lines():
        k.line(Q, 0.30)


@el("078k", "Black crescent round the disc", PA, "panel", role="#000000", mirror=False, z=8)
def _(k):
    k.poly(_u(_crescent_px()))


@el("078c", "Dark purple claw blades", BL, "panel", role="a", mirror=False, z=8)
def _(k):
    for r in _D["blades"]:
        if r["hole"]:
            continue
        pts = []
        for s in r["segs"]:
            if s[0] == "L":
                pts.append(s[1])
            else:
                p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
                t = np.linspace(0, 1, 40, endpoint=False)[:, None]
                pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
        P = np.array(pts)
        P[P[:, 1] > 124.8, 1] = 125.5
        P[P[:, 0] > 99.8, 0] = 100.5
        k.poly(P)


@el("078v", "Violet graffiti strokes", NA, "panel", role="b", mirror=False, z=3)
def _(k):
    for P in _marks("violet"):
        k.poly(P)


@el("078w", "White graffiti chevrons and dots", NA, "panel", role="m", mirror=False, z=4)
def _(k):
    for P in _marks("white") + _marks("dots"):
        k.poly(P)


@el("078o", "Orange graffiti slivers", NA, "panel", role="#c36a54", mirror=False, z=5)
def _(k):
    for P in _marks("orange"):
        k.poly(P)


@el("078d", "Dark distress on the graffiti", NA, "panel", role="a", mirror=False, z=6)
def _(k):
    for P in _marks("specks"):
        k.poly(P)
