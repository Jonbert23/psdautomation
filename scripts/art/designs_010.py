"""Design 10: black tiger-stripe body with gold yoke lines and black diagonal side stripes (reference
002_880313058412699389.jpg, 445 x 626).

Every number is a measurement of the reference (px, converted to panel units: x * 100/445, y * 125/626; pixel index i
has its centre at i + 0.5). Mirrored about x 222.5 (mask agreement 99.1-99.9% for white, gold and dark). The
"EPS BACKGROUND VECTOR" box and the 1 px grey mock-up frame are left out (masked before measuring).
  shapes    checks/fit_shapes.py on flat masks made from the reference: the light area (white, gold and the side
            stripes' white ground; the dark body and shoulders excluded), the gold lines, the side stripes;
            ref_data/d010.json (light area and the two curved gold lines fitted as smooth curves, the gold masked
            out of the light mask so the white edge runs straight under it). Short caps between straight sides
            replaced by their meeting point; straight neighbours within 1.5 degrees merged. The two curved gold
            lines are redrawn as even bands: centre line and width averaged along the line (widths 1.0-1.5 units,
            tapering only toward the lower body end as in the reference).
  stripes   five per side, parallel, slope 0.810 (units), rows 10.77 units apart, 5.52 units tall (least squares over
            the fitted top and bottom edges); each ends at a straight cut through its two fitted end corners
  shadows   the stripes moved by (-6.5, +5.0) px (best of a -14..2 x -2..14 px search, correlation 0.875), grey
            #bbbbbb = the base colour at 0.271 over white
  margins   the dark next to every gold line is plain black for 6.5 px (grey texture share 1-10% at 3-6 px from the
            gold, 31-38% from 7 px on): the gold lines grown by 1.4 units, in the base colour, under the white
  texture   (own procedural version) grey #383838 between black tiger strokes, 42% grey, wavy horizontal bands
            4.55 units apart, the strokes tapering where a stretched break-up noise thins them (run-length medians
            7/10 px down, 19/23 px across; reference 9/11 and 19/20); one global hatch over it: dark lines at 47.16 degrees in px (wave vector
            -47.16 deg), period 4.157 px, 42% dark (folded profile), centred on u = 3.60 mod 4.157 px where
            u = 0.6797 x - 0.7335 y (pixel centres) - drawn black at 0.65 (grey 56 -> 20, as measured 22-26)
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import T, TX, pat

_W, _H = 445, 626
_SX, _SY = 100 / _W, 125 / _H
_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d010.json")) as _f:
    _D = json.load(_f)

_C10 = ["#070707", "#e7b13a", "#fefefe", "#fefefe"]


# ───────── fitted shapes: clean outlines (same method as design 9) ─────────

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


def _clean(segs):
    """Shift to pixel centres; a curve within 0.08 units of its chord becomes straight (and straight neighbours
    in line merge); short caps (one to three
    short segments) between two long sides become the point where those sides meet."""
    off = np.array([0.5 * _SX, 0.5 * _SY])
    S = [[s[0], [np.array(p, float) + off for p in s[1:-1]]] for s in segs]
    for X in S:
        if X[0] == "C":
            B = _bez(["C"] + [p.tolist() for p in X[1]], 0.05)
            d = X[1][3] - X[1][0]
            nrm = np.array([-d[1], d[0]]) / (np.linalg.norm(d) + 1e-12)
            if np.abs((B - X[1][0]) @ nrm).max() < 0.08:
                X[0], X[1] = "L", [X[1][0], X[1][3]]
    i = 0
    while i < len(S) and len(S) > 3:  # straight neighbours turning by under 1.5 degrees are one straight side
        A, B = S[i - 1], S[i]
        if A[0] == "L" and B[0] == "L":
            u, v = A[1][-1] - A[1][0], B[1][-1] - B[1][0]
            if np.degrees(np.arccos(np.clip(u @ v / (np.linalg.norm(u) * np.linalg.norm(v) + 1e-12), -1, 1))) < 1.5:
                A[1] = [A[1][0], B[1][-1]]
                del S[i]
                continue
        i += 1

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
                needle = float(da @ db) < -0.82
                if chord > (2.2 if needle else 1.0):
                    continue
                mid = (R[0][1][0] + R[-1][1][-1]) / 2
                q = _meet(pa, pa + da, pb, pb + db)
                ok = q is not None and np.linalg.norm(q - mid) <= (3.2 if needle else 1.0)
                ok = ok and (q - A[1][-1]) @ da >= -(chord + 0.3) and (B[1][0] - q) @ db >= -(chord + 0.3)
                if not ok:
                    if needle or chord > 0.6 or run > 1:
                        continue
                    q = mid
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


def _border(R):
    """Points on the panel's left, top or bottom edge move 1 unit beyond it, sliding along the side that leaves the
    edge (that side keeps its angle); then everything past the axis is cut off (the mirror supplies it)."""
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
    return _clip(R, np.array([1.0, 0.0]), 50.0, False)


def _ring(S):
    pts = []
    for kind, P in S:
        if kind == "L":
            pts.append(P[0])
        else:
            pts.extend(_bez(["C"] + [p.tolist() for p in P]))
    return _border(np.array(pts))


_LIGHT = [_ring(_clean(r["segs"])) for r in _D["light"] if not r["hole"]]


def _even_line(R, sc=0.5, sw=2.0, step=0.1):
    """A fitted line shape redrawn as one band: its two long sides are matched by arc length, the centre line and
    the width are averaged along the line (sigma sc and sw units), and the band is that centre line +- half the
    width. So the line's width changes only where the reference's does (its tapering ends), never in bumps."""
    from scipy.ndimage import gaussian_filter1d
    R = np.asarray(R, float)
    D2 = ((R[:, None] - R[None]) ** 2).sum(2)
    i0, i1 = sorted(np.unravel_index(np.argmax(D2), D2.shape))
    s1, s2 = R[i0:i1 + 1], np.vstack([R[i1:], R[:i0 + 1]])[::-1]

    def rs(C, n):
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]
        t = np.linspace(0, d[-1], n)
        return np.c_[np.interp(t, d, C[:, 0]), np.interp(t, d, C[:, 1])]
    n = int(max(np.hypot(*np.diff(s1, axis=0).T).sum(), np.hypot(*np.diff(s2, axis=0).T).sum()) / step)
    a, b = rs(s1, n), rs(s2, n)
    C = (a + b) / 2
    w = np.linalg.norm(a - b, axis=1)
    # the last 0.6 units at each end are the rounded-off cap, where the two sides meet: not the line's width
    arc = np.r_[0, np.cumsum(np.hypot(*np.diff((a + b) / 2, axis=0).T))]
    keep = (arc > 0.6) & (arc < arc[-1] - 0.6)
    a, b, w = a[keep], b[keep], w[keep]
    C = (a + b) / 2
    C = np.c_[gaussian_filter1d(C[:, 0], sc / step, mode="nearest"), gaussian_filter1d(C[:, 1], sc / step, mode="nearest")]
    w = gaussian_filter1d(w, sw / step, mode="nearest")
    t = np.gradient(C, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    nv = np.c_[-t[:, 1], t[:, 0]]
    k = slice(None, None, 3)
    return (C[k], w[k], np.vstack([(C + nv * w[:, None] / 2)[k], (C - nv * w[:, None] / 2)[k][::-1]]))


_GOLD = [_ring(_clean(_D["gold"][0]["segs"]))]  # the yoke line: straight sides, fitted exactly
for _r in _D["gold"][1:]:
    _S = _clean(_r["segs"])
    _pts = []
    for _k, _P in _S:
        _pts.extend([_P[0]] if _k == "L" else _bez(["C"] + [p.tolist() for p in _P], 0.1))
    _GOLD.append(_border(_even_line(np.array(_pts))[2]))


def _grow(V, d, limit=2.0):
    """Outline grown by d with mitred corners; a corner sharper than the mitre limit is bevelled."""
    V = np.asarray(V, float)
    if _area(V) < 0:
        V = V[::-1]
    V = V[np.r_[True, np.hypot(*np.diff(V, axis=0).T) > 1e-6]]
    n = len(V)
    out = []
    for i in range(n):
        a, b, c = V[i - 1], V[i], V[(i + 1) % n]
        if np.linalg.norm(b - a) < 1e-9 or np.linalg.norm(c - b) < 1e-9:
            continue
        d0, d1 = (b - a) / np.linalg.norm(b - a), (c - b) / np.linalg.norm(c - b)
        n0, n1 = np.array([d0[1], -d0[0]]), np.array([d1[1], -d1[0]])
        q = _meet(a + n0 * d, b + n0 * d, b + n1 * d, c + n1 * d)
        if q is None or np.linalg.norm(q - b) > limit * d:
            out += [b + n0 * d, b + n1 * d]
        else:
            out.append(q)
    return np.array(out)


# ───────── side stripes: parallelograms from the fitted edges ─────────

def _stripe_fit():
    regs = [[(k, [p for p in P]) for k, P in _clean(r["segs"])] for r in _D["stripes"] if not r["hole"]]
    regs.sort(key=lambda S: min(p[1] for _, P in S for p in P))
    tops, bots = [], []
    for S in regs:
        L = sorted([P for k, P in S if k == "L"], key=lambda P: -np.linalg.norm(P[-1] - P[0]))[:2]
        L.sort(key=lambda P: (P[0][1] + P[-1][1]) - 0.81 * (P[0][0] + P[-1][0]))
        tops.append(np.array(L[0]))
        bots.append(np.array(L[1]))
    # one slope, rows evenly spaced, one height: y = b0 + k D (+ w) + s x, least squares on all edge end points
    rows, rhs = [], []
    for k in range(len(regs)):
        for P, top in ((tops[k], 1), (bots[k], 0)):
            for p in P:
                rows.append([p[0], 1, k, 1 - top])
                rhs.append(p[1])
    s, b0, D, w = np.linalg.lstsq(np.array(rows, float), np.array(rhs), rcond=None)[0]
    out = []
    for k, S in enumerate(regs):
        pts = np.array([p for _, P in S for p in P])
        yt = lambda x: b0 + k * D + s * x  # noqa: E731
        near_t = pts[np.abs(pts[:, 1] - yt(pts[:, 0])) < 0.9]
        near_b = pts[np.abs(pts[:, 1] - yt(pts[:, 0]) - w) < 0.9]
        pt, pb = near_t[np.argmax(near_t[:, 0])], near_b[np.argmax(near_b[:, 0])]
        # the cut: the straight line through the two end corners, met exactly by the top and bottom lines
        ct = _meet(pt, pb, np.array([0, yt(0)]), np.array([10, yt(10)]))
        cb = _meet(pt, pb, np.array([0, yt(0) + w]), np.array([10, yt(10) + w]))
        out.append(np.array([[-1, yt(-1)], ct, cb, [-1, yt(-1) + w]]))
    return out, (s, b0, D, w)


_STRIPES, _SFIT = _stripe_fit()
_SHADOW = np.array([-6.5 * _SX, 5.0 * _SY])


# ───────── textures ─────────

def _aniso(n, f0, ang, ratio, seed):
    r = np.random.default_rng(seed)
    F = np.fft.fft2(r.standard_normal((n, n)))
    fx = np.fft.fftfreq(n) * n
    KX, KY = np.meshgrid(fx, fx)
    c, s = np.cos(ang), np.sin(ang)
    ka, kb = KX * c + KY * s, -KX * s + KY * c
    Hf = np.exp(-((ka / f0) ** 2 + (kb / (f0 * ratio)) ** 2))
    Hf[0, 0] = 0
    out = np.real(np.fft.ifft2(F * Hf))
    return out / out.std()


_TS = 50.0  # tiger tile, units


@pat("d010-tiger", "Grey tiger stripes", TX, "tiger stripes animal wavy organic esports", scale=_TS / 100)
def _():
    """The grey between black tiger strokes: wavy horizontal bands (11 per 50-unit tile, 4.55 units apart) bent by
    slow noise, the black strokes tapering to points where a finer break-up noise thins them; 42% grey (run-length
    medians 7/10 px down, 19/23 px across against the reference's 9/11 and 19/20)."""
    from patterns import cover
    k = T()
    n = 700
    y = np.mgrid[0:n, 0:n][0] / n
    w = _aniso(n, 3.5, 0.0, 2.0, 7)     # slow bending of the bands
    b = _aniso(n, 9.0, 0.0, 1.2, 8)     # break-up: the black strokes thin out to points where it rises
    black = np.cos(2 * np.pi * (11 * y + 0.3 * w)) + 0.5 * b + 0.2
    k.field(cover(-black))
    return k


# hatch: lines u = 3.0247 X - 3.6734 Y (px along the wave, X, Y panel units), dark centres u = 3.60 mod 4.157 px
_HP = 4.157
_HU = np.array([0.6797 * 100 / _SX / 100, -0.7335 * 100 / _SY / 100])   # px of u per unit (x, y)
_HS = 14 * _HP / _HU[0]                                                  # tile side: 14 periods across, 17 down
_HDARK = 0.42


@pat("d010-hatch", "Fine diagonal hatch", TX, "hatch diagonal lines fine stripes esports", scale=round(_HS / 100, 5))
def _():
    """Dark hatch lines, 14 periods across and 17 down the tile (wave vector (14, -17) per tile), phase set so a
    line centre falls where the reference's does relative to the panel centre."""
    k = T()
    nr = np.array([0.14, -0.17])                    # cycles per tile unit
    u0 = (_HU @ np.array([50.0, 62.5])) / _HP       # cycles at the panel centre (tile origin)
    q = (3.60 / _HP - u0) % 1.0
    nu = nr / np.linalg.norm(nr)
    dv = np.array([-nu[1], nu[0]])
    per = 1 / np.linalg.norm(nr)
    hw = _HDARK * per / 2
    box = np.array([[-2, -2], [102, -2], [102, 102], [-2, 102]], float)
    for m in range(-25, 20):
        c = (q + m) * per
        P = np.array([nu * (c - hw) - dv * 200, nu * (c - hw) + dv * 200, nu * (c + hw) + dv * 200, nu * (c + hw) - dv * 200])
        Q = P
        for e in range(4):
            a, b2 = box[e], box[(e + 1) % 4]
            nn = np.array([-(b2 - a)[1], (b2 - a)[0]])
            Q = _clip(Q, nn, nn @ a, True) if len(Q) >= 3 else Q
        if len(Q) >= 3 and abs(_area(Q)) > 1e-3:
            k.poly(Q)
    return k


# ───────── the pieces ─────────

@el(10, "Black tiger body with gold yoke and side stripes", SP, "panel", colors=_C10, role="b", mirror=True, z=3,
    texture=[["es-tx-d010-tiger", _TS / 100, 1.0, "#383838"],
             ["es-tx-d010-hatch", round(_HS / 100, 5), 0.65, "#000000"]])
def _(k):
    for R in _LIGHT:
        k.poly(R)


@el("010m", "Plain black beside the gold lines", SP, "panel", role="m", mirror=True, z=1)
def _(k):
    for R in _GOLD:
        k.poly(_clip(_grow(R, 1.4), np.array([1.0, 0.0]), 50.0, False))


@el("010s", "Grey stripe shadows", SP, "panel", role="m", mirror=True, z=4, opacity=0.271)
def _(k):
    for R in _STRIPES:
        k.poly(R + _SHADOW)


@el("010k", "Black diagonal side stripes", SP, "panel", role="m", mirror=True, z=5)
def _(k):
    for R in _STRIPES:
        k.poly(R)


@el("010g", "Gold yoke and body lines", SP, "panel", role="a", mirror=True, z=6)
def _(k):
    for R in _GOLD:
        k.poly(R)
