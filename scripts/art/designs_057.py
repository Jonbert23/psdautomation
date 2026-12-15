"""Design 57: white pine-scale body, black and pink side blades, pink comb line, shard-burst shoulders and pink cracks
(reference "esport template/images/085_687713805650555159.jpg", 436 x 626 px). Lettering ("BRANDS"), the collar
ring mock-up and the thin guide marks of the mock-up are left out; the thin white frame lines are kept.

Mirrored about x 217.5 px (black mask vs. its mirror: best centre 218, IoU 0.84 below the shoulders; the pink
differs only by the cracks). Pixel centres map to panel units by ((x + 0.5) * 100/436, (y + 0.5) * 125/626).
All numbers are in ref_data/d057.json (scratch scripts: scratchpad d057/).
  shapes    checks/fit_shapes.py (organic, smooth 2 px, worst fit 0.59 px) on a prepared copy of the reference:
            lettering, collar ring, frame lines painted out; the halftone blades and the shoulder burst counted as
            black, the crack field as white, the comb teeth as black. Black: 6 regions, pink: 7 (one with a hole).
  collar    the ring's outer edge fitted as an ellipse (centre x 218 px, y 8.0, radii 78.9 x 96.2 px, worst 1.6 px);
            the shapes stop there.
  comb      12 tapered pink teeth on the pink line: centre rows, tips and base thickness from per-column pink
            sums (rows 121-198 px, pitch about 7.2 px), drawn as straight-sided wedges.
  halftone  two halftone blades fitted as smooth shapes (smooth 3 px); the black-to-pink fade is mostly across
            the blade (direction 162 / 156 deg, R^2 0.68 / 0.71 of a 1-D profile): drawn as thin straight bands
            across that direction in 6 opacity steps of the pink, clipped to the blade.
  frame     white lines: vertical at x 10.55 px (2.86 px wide) from y 211 px down, horizontal at y 605 px
            (2.65 px), and the small down-pointing marker at x 2-6 px, y 222-226 px.
  textures  my own, generated with seeds (nothing of the reference marks is copied):
            burst   inside the measured shoulder zone (spline through 24 measured boundary points): black ground,
                    white lightning zigzags (0.62 units, the reference's median 2.7 px), pink zigzag bands
                    (1.07 units, median 4.6 px), nested pink/white chevrons and white diamond-dot patches;
                    coverage tuned to the reference zone (white 27 %, pink 15 %).
            cracks  pink jagged crack network on Voronoi cells about 7 units across inside the measured white crack
                    zone (right edge = the black blade's edge, per row), widths 0.4-1.8 units (reference median
                    5.5 px), pink cover tuned to the reference's 21.6 %.
            pines   base tile: a centred lattice of pointed arches 60.38 x 59.30 px (13.85 x 11.84 units; shift
                    error minimum), arches on the centre seam; each arch holds a pine of stacked chevrons over a
                    striped trunk, light grey lines on white. Tile 6 x 7 cells = 83.0 units (0.1 % off).
  colours   white #fdfdfd, pink #f80562 (eroded median), black #010000, pattern grey #e0dbdd (body mean 244 vs 243)
  verify    left half outside the textures/lettering: dark IoU 0.938, pink IoU 0.807 (thin blades); right half
            0.85 / 0.58 (the reference itself is not exactly mirrored). Burst cover white 24 % / pink 16 %, cracks
            pink 22 %. Shapes that reach the hem or panel edge run straight off it; the pink line ends on the collar.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import GE, T, pat

_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DIR, "d057.json")) as _f:
    _D = json.load(_f)

_C57 = ["#fdfdfd", "#f80562", "#010000", "#010000"]


# ───────── helpers ─────────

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
    return np.array(pts)


def _area(V):
    V = np.asarray(V, float)
    return 0.5 * np.sum(V[:, 0] * np.roll(V[:, 1], -1) - np.roll(V[:, 0], -1) * V[:, 1])


def _run_off(V, ax, thr, far, beyond):
    """The fit closes a shape along the image border with a rounded corner. Every stretch of the outline past
    `thr` (beyond = +1: coordinate > thr, -1: < thr) is replaced by straight run-ons along the outline's own
    direction at the two crossings, out to `far`, so the shape leaves the panel cleanly."""
    V = np.asarray(V, float)
    out_ = (V[:, ax] - thr) * beyond > 0
    if not out_.any() or out_.all():
        return V
    n = len(V)
    i0 = int(np.flatnonzero(~out_)[0])
    V, out_ = np.roll(V, -i0, 0), np.roll(out_, -i0)
    res, i = [], 0
    while i < n:
        if not out_[i]:
            res.append(V[i])
            i += 1
            continue
        j = i
        while j < n and out_[j]:
            j += 1
        p_in, q_in = V[i - 1], V[j % n]
        for p, prev in ((p_in, V[max(i - 6, 0)]), (q_in, V[min(j + 5, n - 1)])):
            d = p - prev
            if abs(d[ax]) < 1e-6 or d[ax] * beyond <= 0:
                d = np.zeros(2)
                d[ax] = beyond
            d = d / abs(d[ax])
            res.append(p + d * (far - p[ax]) * beyond)
        i = j
    return np.array(res)


def _collar_cut(V):
    """Where a shape ends at the collar ellipse the fit rounds its end. Replace the outline within 1.04 of the
    ellipse by straight run-ons (2 units along the outline's direction), then cut it with the ellipse's tangent
    line at the crossings, so the end is the collar's own line with sharp corners."""
    V = np.asarray(V, float)
    rho = np.hypot((V[:, 0] - _CX) / _CA, (V[:, 1] - _CY) / _CB)
    near = rho < 1.04
    if not near.any() or near.all():
        return V
    n = len(V)
    i0 = int(np.flatnonzero(~near)[0])
    V, near = np.roll(V, -i0, 0), np.roll(near, -i0)
    res, cross, i = [], [], 0
    while i < n:
        if not near[i]:
            res.append(V[i])
            i += 1
            continue
        j = i
        while j < n and near[j]:
            j += 1
        for p, prev in ((V[i - 1], V[max(i - 6, 0)]), (V[j % n], V[min(j + 5, n - 1)])):
            d = (p - prev) / np.linalg.norm(p - prev)
            res.append(p + d * 2.0)
            cross.append(p)
        i = j
    R = np.array(res)
    c = np.mean(cross, 0)
    # ellipse point nearest the crossings, and its outward normal
    ang = np.arctan2((c[1] - _CY) / _CB, (c[0] - _CX) / _CA)
    e = np.array([_CX + _CA * np.cos(ang), _CY + _CB * np.sin(ang)])
    nrm = np.array([np.cos(ang) / _CA, np.sin(ang) / _CB])
    nrm /= np.linalg.norm(nrm)
    tng = np.array([-nrm[1], nrm[0]])
    big = 60
    H = np.array([e + tng * big, e + tng * big + nrm * big, e - tng * big + nrm * big, e - tng * big])
    out = _clip_convex(R, H)
    return out if out is not None else V


def _draw_regions(k, regs, edges=True, collar=False):
    """Outer outlines one way round, holes the other, so the non-zero fill cuts the holes."""
    for r in regs:
        V = _outline(r)
        if edges:
            V = _run_off(V, 1, 124.0, 127.0, 1)
            V = _run_off(V, 1, 0.8, -2.0, -1)
            V = _run_off(V, 0, 0.8, -2.0, -1)
            if collar and not r["hole"]:
                V = _collar_cut(V)
        a = _area(V)
        if (a < 0) != r["hole"]:
            V = V[::-1]
        k.poly(V)


def _clip_convex(P, Q):
    """Polygon P (any shape) clipped by convex polygon Q (Sutherland-Hodgman, P as subject)."""
    P = [np.asarray(p, float) for p in P]
    Q = np.asarray(Q, float)
    s = np.sign(_area(Q))
    for a, b in zip(Q, np.roll(Q, -1, 0)):
        out = []
        n = len(P)
        if n == 0:
            return None
        for i in range(n):
            p, q = P[i], P[(i + 1) % n]
            fp = s * ((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]))
            fq = s * ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]))
            if fp >= 0:
                out.append(p)
            if (fp >= 0) != (fq >= 0):
                out.append(p + (q - p) * fp / (fp - fq))
        P = out
    if len(P) < 3:
        return None
    P = np.array(P)
    return P if abs(_area(P)) > 1e-4 else None


def _inside(P, x, y):
    P = np.asarray(P)
    A, B = P, np.roll(P, -1, 0)
    c = ((A[:, 1] > y) != (B[:, 1] > y)) & (x < A[:, 0] + (y - A[:, 1]) * (B[:, 0] - A[:, 0]) / (B[:, 1] - A[:, 1] + 1e-12))
    return bool(np.count_nonzero(c) % 2)


class _Clipper:
    """Convex marks clipped to one region: kept whole when well inside, cut by Sutherland-Hodgman near the edge."""

    def __init__(self, R):
        self.R = np.asarray(R, float)

    def __call__(self, Q):
        Q = np.asarray(Q, float)
        lo, hi = Q.min(0) - 0.05, Q.max(0) + 0.05
        near = np.any(np.all((self.R >= lo) & (self.R <= hi), axis=1))
        if not near:
            ins = [_inside(self.R, *q) for q in Q]
            if all(ins):
                return Q
            if not any(ins):
                # all corners out and no region vertex inside the box: the mark misses the region (marks are small)
                return None
        return _clip_convex(self.R, Q)


def _seg_quads(P, w, ext=0.0):
    """A polyline as convex pieces: one quad per segment and one mitre wedge per joint (w may be per point)."""
    P = np.asarray(P, float)
    w = np.broadcast_to(np.asarray(w, float), (len(P),))
    out = []
    dirs = []
    for i in range(len(P) - 1):
        d = P[i + 1] - P[i]
        L = np.hypot(*d)
        d = d / L
        n = np.array([-d[1], d[0]])
        o0, o1 = min(w[i] / 2, 0.12), min(w[i + 1] / 2, 0.12)
        a, b = P[i] - d * (ext if i == 0 else o0), P[i + 1] + d * (ext if i == len(P) - 2 else o1)
        out.append([a + n * w[i] / 2, b + n * w[i + 1] / 2, b - n * w[i + 1] / 2, a - n * w[i] / 2])
        dirs.append((d, n))
    for i in range(1, len(P) - 1):
        (d1, n1), (d2, n2) = dirs[i - 1], dirs[i]
        turn = d1[0] * d2[1] - d1[1] * d2[0]
        if abs(turn) < 1e-6:
            continue
        sgn = -1 if turn > 0 else 1  # outer side of the bend
        A, B = P[i] + sgn * n1 * w[i] / 2, P[i] + sgn * n2 * w[i] / 2
        cosang = np.clip(d1 @ d2, -1, 1)
        half = np.arccos(-cosang) / 2  # half the inner angle between the two segments
        m = sgn * (n1 + n2)
        m = m / (np.linalg.norm(m) + 1e-12)
        reach = min(w[i] / 2 / max(np.sin(half), 1e-3), w[i] * 2.0)
        out.append([P[i], A, P[i] + m * reach, B])
    return out


def _emit(k, polys, clip):
    for Q in polys:
        R = clip(Q)
        if R is not None:
            V = R if _area(R) > 0 else R[::-1]
            k.poly(V)


# ───────── measured shapes ─────────

_ZONE = np.vstack([np.array(_D["zone"], float), [[-0.6, -0.6]]])
_CRACK = np.array(_D["crack"], float)
_CX, _CY, _CA, _CB = _D["collar"]


_HT_LEVELS = [0.22, 0.30, 0.38, 0.46, 0.54, 0.62]


def _ht_bands():
    """Halftone fade as a stack: level k covers the part of the blade where the measured profile reaches it (one
    straight-sided strip across the fade direction per run, clipped to the blade); each level's opacity is set so
    the stacked levels give that level's pink. Stacked strips only overlap, so no seams. Returns {k: [polygons]}
    and the opacities."""
    L = _HT_LEVELS
    op = [L[0]] + [1 - (1 - L[k]) / (1 - L[k - 1]) for k in range(1, len(L))]
    groups = {i: [] for i in range(len(L))}
    for reg, g in zip(_D["ht"], _D["grad"]):
        R = _run_off(_outline(reg), 1, 124.0, 127.0, 1)
        th = g["theta"]
        u = np.array([np.cos(th), np.sin(th)])
        v = np.array([-u[1], u[0]])
        s, t = R @ u, R @ v
        bins = np.array(g["bins"])
        mid = (bins[:-1] + bins[1:]) / 2
        al = np.convolve(np.r_[g["alpha"][0], g["alpha"], g["alpha"][-1]], [0.25, 0.5, 0.25], "valid")
        xs = np.arange(s.min() - 0.2, s.max() + 0.2, 0.05)
        A = np.interp(xs, mid, al)
        clip = _Clipper(R)
        for k, lv in enumerate(L):
            on = A >= lv - (L[1] - L[0]) / 2
            if k == 0:
                on[:] = True
            edges = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0]))
            for i0, i1 in zip(edges[::2], edges[1::2]):
                xa, xb = xs[i0], xs[i1 - 1]
                Q = np.array([u * xa + v * (t.min() - 1), u * xb + v * (t.min() - 1), u * xb + v * (t.max() + 1), u * xa + v * (t.max() + 1)])
                C = clip(Q)
                if C is not None:
                    groups[k].append(C)
    return groups, op


_HTG, _HTS = _ht_bands()


# ───────── textures (my own, seeded) ─────────

def _zig_path(r, start, ang, nseg, lmin, lmax, turn):
    P = [np.array(start, float)]
    a = ang
    for j in range(nseg):
        L = r.uniform(lmin, lmax)
        P.append(P[-1] + L * np.array([np.cos(a), np.sin(a)]))
        a += (1 if j % 2 == 0 else -1) * np.radians(r.uniform(*turn))
    return np.array(P)


def _bolt(r, start, ang, n, fwd, back, turn):
    """A lightning zigzag: long strokes forward, short sharp kick-backs, heading on along ang."""
    P = [np.array(start, float)]
    for j in range(n):
        if j % 2 == 0:
            a = ang + r.uniform(-0.25, 0.25)
            L = r.uniform(*fwd)
        else:
            a = ang + PI + (1 if (j // 2) % 2 == 0 else -1) * np.radians(r.uniform(*turn))
            L = r.uniform(*back)
        P.append(P[-1] + L * np.array([np.cos(a), np.sin(a)]))
    return np.array(P)


_BURST_O = np.array([9.0, 14.0])  # where the burst radiates from (inside the shoulder zone)
_BURST_SEED = 5719  # chosen of 40 seeds for the most even cover over the zone (see _burst)


def _burst(seed=_BURST_SEED):
    """The shoulder burst: lists of convex marks (pink, white, dots), spread evenly over the zone and pointing
    away from _BURST_O."""
    r = np.random.default_rng(seed)
    pink, white, dots = [], [], []
    x0, y0 = _ZONE.min(0)
    x1, y1 = _ZONE.max(0)

    def rnd_pt():
        while True:
            p = np.array([r.uniform(x0, x1), r.uniform(y0, y1)])
            if _inside(_ZONE, *p):
                d = p - _BURST_O
                return p, np.arctan2(d[1], d[0]) + r.uniform(-0.5, 0.5)

    # bold pink bands: two- or three-leg zigzags
    for _ in range(8):
        p, a = rnd_pt()
        P = _bolt(r, p - 3 * np.array([np.cos(a), np.sin(a)]), a, int(r.integers(2, 4)), (5, 9), (2.5, 5), (25, 45))
        pink += _seg_quads(P, r.uniform(1.0, 1.7))
    # nested chevrons: alternating pink / white stripes in a V, pointing outward
    for _ in range(4):
        c, a = rnd_pt()
        op = np.radians(r.uniform(55, 80))
        L = r.uniform(4.0, 6.5)
        for m in range(4):
            off = m * 0.75
            apex = c - off * np.array([np.cos(a), np.sin(a)])
            Lm = L - off * 0.5
            arm1 = apex + Lm * np.array([np.cos(a + PI - op / 2), np.sin(a + PI - op / 2)])
            arm2 = apex + Lm * np.array([np.cos(a + PI + op / 2), np.sin(a + PI + op / 2)])
            (pink if m % 2 == 0 else white).extend(_seg_quads([arm1, apex, arm2], 0.38))
    # white lightning bolts
    for i in range(22):
        p, a = rnd_pt()
        P = _bolt(r, p - 3 * np.array([np.cos(a), np.sin(a)]), a, int(r.integers(4, 7)), (2.5, 5.5), (1.0, 2.2), (20, 35))
        w0 = r.uniform(0.52, 1.3)
        w = np.linspace(w0, w0 * (0.3 if i % 3 == 0 else 0.9), len(P))
        white += _seg_quads(P, w)
    # long thin straight lines meeting at a corner (frame-like)
    for _ in range(2):
        p, a = rnd_pt()
        a = r.uniform(-0.35, 0.35) + (0 if r.random() < 0.5 else PI / 2)
        L1, L2 = r.uniform(12, 20), r.uniform(6, 10)
        q = p + L1 * np.array([np.cos(a), np.sin(a)])
        s_ = q + L2 * np.array([np.cos(a + PI / 2), np.sin(a + PI / 2)])
        white += _seg_quads([p, q, s_], 0.38)
    # diamond-dot patches (white dots on the black), under everything else
    for _ in range(6):
        c, _a = rnd_pt()
        a = r.uniform(0, PI)
        hw, hh = r.uniform(1.6, 2.6), r.uniform(2.2, 3.4)
        e1 = np.array([np.cos(a), np.sin(a)])
        e2 = np.array([-e1[1], e1[0]])
        pitch, side = 0.74, 0.34
        for ix in np.arange(-hw, hw + 1e-6, pitch):
            for iy in np.arange(-hh, hh + 1e-6, pitch):
                p = c + e1 * ix + e2 * iy
                if _inside(_ZONE, *p):
                    dots.append(np.array([p + [0, -side], p + [side, 0], p + [0, side], p + [-side, 0]]))
    return pink, white, dots


_BP, _BW, _BD = _burst()


def _cracks():
    """Pink crack network: jagged Voronoi edges inside the crack zone, some dropped, with spurs."""
    from scipy.spatial import Voronoi
    r = np.random.default_rng(5702)
    x0, y0 = _CRACK.min(0)
    x1, y1 = _CRACK.max(0)
    pts = []
    sp = 6.6
    for j, y in enumerate(np.arange(y0 - sp, y1 + sp, sp * 0.87)):
        for x in np.arange(x0 - sp + (j % 2) * sp / 2, x1 + sp, sp):
            pts.append([x + r.normal(0, sp * 0.22), y + r.normal(0, sp * 0.22)])
    vor = Voronoi(np.array(pts))
    marks = []
    for (i, j) in vor.ridge_vertices:
        if i < 0 or j < 0:
            continue
        a, b = vor.vertices[i], vor.vertices[j]
        mid = (a + b) / 2
        if not (x0 - 2 < mid[0] < x1 + 2 and y0 - 2 < mid[1] < y1 + 2):
            continue
        if r.random() < 0.22:
            continue
        L = np.hypot(*(b - a))
        if L < 0.3:
            continue
        n = int(max(2, np.ceil(L / 1.6)))
        t = np.linspace(0, 1, n + 1)
        d = (b - a) / L
        nv = np.array([-d[1], d[0]])
        off = r.normal(0, 0.32, n + 1)
        off[0] = off[-1] = 0
        P = a + np.outer(t, b - a) + np.outer(off, nv)
        wmax = r.uniform(0.47, 1.5)
        w = wmax * (0.3 + 0.7 * np.sin(PI * t) ** 0.8)  # thick mid-crack, thin where cracks meet
        w = np.maximum(w, 0.18)
        marks += _seg_quads(P, w, ext=0.1)
        # a thin spur
        if r.random() < 0.35:
            k_ = r.integers(1, n)
            ang = np.arctan2(d[1], d[0]) + (1 if r.random() < 0.5 else -1) * r.uniform(0.6, 1.2)
            Lsp = r.uniform(1.2, 3.0)
            S = [P[k_], P[k_] + Lsp * 0.5 * np.array([np.cos(ang), np.sin(ang)]) + r.normal(0, 0.2, 2),
                 P[k_] + Lsp * np.array([np.cos(ang), np.sin(ang)])]
            marks += _seg_quads(S, np.array([w[k_] * 0.6, w[k_] * 0.35, 0.12]))
    return marks


_CK = _cracks()


# pine-arch tile: lattice 13.833 x 11.857 units (6 x 7 cells in an 83.0 unit tile), an arch apex on the seam
_L = 83.0
_PX, _PY = _L / 6, _L / 7
_APEX_Y = -2.2  # apex row at the seam, relative to the panel centre (measured: 301.2 px, phase checked by correlation)


def _arch(sgn, n=25):
    """One arch side from the apex (0, 0) to the neighbour's apex (sgn * PX / 2, PY / 2), bowed up and out."""
    hx, hy = _PX / 2, _PY / 2
    p0, p3 = np.array([0.0, 0.0]), np.array([sgn * hx, hy])
    c = np.array([sgn * hx * 0.5, hy * 0.30])
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 2 * p0 + 2 * (1 - t) * t * c + t ** 2 * p3


def _pine_marks():
    """One cell's marks (apex at 0, 0), panel units, each one polygon: arch sides, chevron pine, trunk stripes."""
    marks = []
    for sgn in (-1, 1):
        C = _arch(sgn)
        d = np.gradient(C, axis=0)
        n = np.c_[-d[:, 1], d[:, 0]] / np.linalg.norm(d, axis=1)[:, None]
        e = d[[0, -1]] / np.linalg.norm(d[[0, -1]], axis=1)[:, None] * 0.12  # run on a little to close the joints
        C = np.vstack([C[0] - e[0], C[1:-1], C[-1] + e[1]])
        marks.append(np.vstack([C + n * 0.15, (C - n * 0.15)[::-1]]))
    # pine: stacked chevrons widening downward, each one mitred band 0.30 wide
    for j in range(5):
        ay = 1.25 + j * 1.15
        arm = 0.9 + j * 0.62
        drop = arm * 0.85
        L = np.hypot(arm, drop)
        k_ = 0.15 * L / arm  # vertical half-thickness of a 0.30 band on that slope
        marks.append(np.array([[-arm, ay + drop - k_], [0, ay - k_], [arm, ay + drop - k_], [arm, ay + drop + k_], [0, ay + k_], [-arm, ay + drop + k_]]))
    # trunk: vertical stripes from under the pine down to 0.35 above the arch below (the next row's arch sides,
    # which meet at (0, PY)); the stripe ends follow that arch
    low = np.vstack([_arch(1) + [-_PX / 2, _PY / 2], (_arch(-1) + [_PX / 2, _PY / 2])[::-1][1:]])
    top = 1.25 + 4 * 1.15 + 0.95  # just under the widest chevron's apex band
    for x in np.arange(-1.5, 1.51, 0.75):
        xa, xb = x - 0.12, x + 0.12
        ya, yb = np.interp(xa, low[:, 0], low[:, 1]) - 0.4, np.interp(xb, low[:, 0], low[:, 1]) - 0.4
        marks.append(np.array([[xa, top], [xb, top], [xb, yb], [xa, ya]]))
    return marks


@pat("d057-pines", "Pine arches", GE, "pine tree arch scale lattice ogee fern subtle", scale=round(_L / 100, 4))
def _():
    k = T()
    f = 100 / _L
    M = _pine_marks()
    for j in range(14):
        for i in range(6):
            cx = (i + (0.5 if j % 2 else 0.0)) * _PX
            cy = _APEX_Y + j * _PY / 2
            for Q in M:
                k.poly((np.asarray(Q) + [cx, cy]) * f)
    return k


# ───────── pieces ─────────

@el(57, "Pink shard shoulders with black blades", BL, "panel", colors=_C57, role="b", mirror=True, z=1,
    texture=["es-tx-d057-pines", round(_L / 100, 4), 1.0, "#e0dbdd"])
def _(k):
    _draw_regions(k, _D["black"])


@el("057e", "Burst dot patches", SH, "panel", role="m", mirror=True, z=2)
def _(k):
    _emit(k, _BD, _Clipper(_ZONE))


@el("057b", "Pink burst zigzags", SH, "panel", role="a", mirror=True, z=3)
def _(k):
    _emit(k, _BP, _Clipper(_ZONE))


@el("057c", "White burst bolts", SH, "panel", role="m", mirror=True, z=4)
def _(k):
    _emit(k, _BW, _Clipper(_ZONE))


@el("057d", "Pink blades and comb line", BL, "panel", role="a", mirror=True, z=5)
def _(k):
    _draw_regions(k, _D["pink"], collar=True)
    for t in _D["teeth"]:
        h = t["th"] / 2
        e = t["edge"] + 0.6
        k.poly([[t["tip"], t["cy_tip"]], [e, t["cy"] - h], [e, t["cy"] + h]])


for _i in range(6):
    def _mk(i):
        @el(f"057h{i}", f"Halftone fade level {i + 1}", BL, "panel", role="a", mirror=True, z=6, opacity=round(float(_HTS[i]), 3))
        def _(k):
            for Q in _HTG[i]:
                k.poly(Q if _area(Q) > 0 else Q[::-1])
    _mk(_i)


@el("057k", "Pink cracks", MA, "panel", role="a", mirror=True, z=7)
def _(k):
    _emit(k, _CK, _Clipper(_CRACK))


@el("057f", "White frame lines", PA, "panel", role="m", mirror=True, z=8)
def _(k):
    F = _D["frame"]
    x, w = F["vx"], F["vw"]
    k.poly([[x - w / 2, F["vy0"]], [x + w / 2, F["vy0"]], [x + w / 2, 126], [x - w / 2, 126]])
    y, h = F["hy"], F["hw"]
    k.poly([[-1, y - h / 2], [50.2, y - h / 2], [50.2, y + h / 2], [-1, y + h / 2]])
    k.poly(F["marker"])
