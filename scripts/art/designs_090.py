"""Design 90: a red sweep on black with a white three-pronged claw, both carrying a streaky halftone, and a
dark-grey slab on the right (reference "esport template/images/140_1081426929272533812.jpg", 811 x 1201 px).
Left out: the "JERSEY SPORT BACKGROUND VECTOR" lettering (masked; the claw and its halftone run on beneath it).

Not symmetric (mirror=False). Measured in scratchpad d090/; data in ref_data/d090.json.
  shapes    red sweep, claw and slab: each a region mask of the reference (the claw with its halftone closed,
            the lettering area continued from the measured sides: the top sides are quadratic fits through
            the outermost dots, worst 1.4 / 2.0 px; the slit under the lettering is two fitted lines), fitted with
            smooth curves (checks/fit_shapes_d090.py, worst 0.8 px). The black band between red and claw is the
            base showing through (measured 8-43 px wide).
  halftone  one lattice for the whole page, a1 (9.79, -2.25), a2 (4.77, 7.70) px (fitted over 590 dot centres).
            Red sweep: black dots; claw: grey (#b5b5b3) dots with black dots on the same sites over them. Cover
            per site = the measured density envelope (dot cover smoothed 30 px, kept on a 15 px grid) plus my own
            seeded streak noise: the reference's streaks run along a2 (58 deg, measured structure tensor), stay
            correlated over 120 px along and swing negative 18-36 px across, so the noise is white per lattice row,
            band-passed across rows and smoothed along them, scaled to the measured streak strength. Dot radius
            from the cover through the lattice's own union-of-circles curve (full at r 5.9 px); measured streak strength
            per cover band matched within ~0.03 (render vs reference, 7 px vs 30 px smoothing).
  economy   a dot of r >= 4.9 px whose six neighbours are as big is drawn as its whole Voronoi cell, merged into one
            outline per patch; the gaps between three such dots are measured per Delaunay triangle and drawn as a
            speck of equal area in the colour below (red / white) when r >= 1.1 px. Dots under 1.5 px are left out
            (they would flatten at the 0.1-unit path precision). Claw dots at its outline are cut to it by one or
            two straight local sides (0.6 px outward, so the white never fringes); ~320 KB of path data in all.
"""
import json
import os

import numpy as np
from scipy.ndimage import gaussian_filter, map_coordinates

from elements import *  # noqa: F401,F403
from patterns import TX

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d090.json")) as _f:
    _D = json.load(_f)

_W, _H = 811, 1201
_C = _D["colors"]


def _U(P):
    P = np.asarray(P, float)
    return np.c_[(P[:, 0] + 0.5) * 100 / _W, (P[:, 1] + 0.5) * 125 / _H]


def _ring(segs, n=14):
    out = []
    for s in segs:
        if s[0] == "C":
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            out.append((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3)
        else:
            out.append(np.array([s[1]], float))
    return np.vstack(out)


_CLAW = _ring(_D["shapes"]["claw"])
_RED = _ring(_D["shapes"]["red"])
_SLAB = _ring(_D["shapes"]["grey"])


def _bleed(P):
    """Points on the panel's frame (within 0.3 units) pushed 0.8 units past it, so fills run off the edge."""
    P = P.copy()
    P[P[:, 0] < 0.3, 0] = -0.8
    P[P[:, 1] < 0.3, 1] = -0.8
    P[P[:, 0] > 99.7, 0] = 100.8
    P[P[:, 1] > 124.7, 1] = 125.8
    return P


_CLAW, _RED = _bleed(_CLAW), _bleed(_RED)
_SLAB[_SLAB[:, 0] > 99.5, 0] = 100.8  # the slab runs off the right edge: its measured side there is the frame


def _inside(P, poly):
    """Even-odd point-in-polygon for many points."""
    x, y = P[:, 0][:, None], P[:, 1][:, None]
    x0, y0 = poly[:, 0][None], poly[:, 1][None]
    x1, y1 = np.roll(poly[:, 0], -1)[None], np.roll(poly[:, 1], -1)[None]
    c = ((y0 > y) != (y1 > y)) & (x < (x1 - x0) * (y - y0) / (y1 - y0 + 1e-12) + x0)
    return c.sum(1) % 2 == 1


def _dist(P, poly):
    """Distance from points to a closed polyline."""
    A, B = poly, np.roll(poly, -1, 0)
    AB = B - A
    t = np.clip(np.einsum("pij,ij->pi", P[:, None] - A[None], AB) / (np.sum(AB * AB, 1) + 1e-12), 0, 1)
    Q = A[None] + t[..., None] * AB[None]
    return np.hypot(*(P[:, None] - Q).transpose(2, 0, 1)).min(1)


def _sites():
    L = _D["lattice"]
    a1, a2, o = (np.array(L[k]) for k in ("a1", "a2", "o"))
    inv = np.linalg.inv(np.c_[a1, a2])
    ij = (np.array([[0, 0], [_W, 0], [0, _H], [_W, _H]]) - o) @ inv.T
    I = np.arange(int(np.floor(ij[:, 0].min())) - 1, int(np.ceil(ij[:, 0].max())) + 2)
    J = np.arange(int(np.floor(ij[:, 1].min())) - 1, int(np.ceil(ij[:, 1].max())) + 2)
    II, JJ = np.meshgrid(I, J, indexing="ij")
    S = o + II[..., None] * a1 + JJ[..., None] * a2
    return S, II - I[0], JJ - J[0]


def _streaks(shape, seed):
    """Own streak noise on the lattice: rows of sites along a2 (axis 1) share slow values; neighbouring rows
    (axis 0) differ with a band-pass so streaks alternate light/dark about 2-3 rows apart."""
    w = np.random.default_rng(seed).standard_normal(shape)
    n = gaussian_filter(w, (0.75, 20), mode="wrap") - 0.62 * gaussian_filter(w, (2.4, 20), mode="wrap")
    return n / n.std()


def _env(key, S):
    E = np.array(_D["env"][key], float) / 100
    st = _D["env"]["step"]
    return map_coordinates(E, [S[..., 1] / st, S[..., 0] / st], order=1, mode="nearest")


def _radius(c):
    return np.interp(c, _D["cov"]["cov"], _D["cov"]["r"])


def _cover(key, gain, seed, S):
    e = _env(key, S)
    n = _streaks(S.shape[:2], seed)
    return np.clip(e + gain * n * 4 * e * (1 - e), 0, 1)  # measured: streak strength peaks mid-tone, ~ e (1 - e)


def _circle(c, r):
    m = 24  # 15 deg turns: fitted as smooth curves (fewer sides would turn into corners and straight runs)
    t = np.linspace(0, 2 * np.pi, m, endpoint=False)
    return np.c_[c[0] + r * np.cos(t), c[1] + r * np.sin(t)]


def _area(P):
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


def _clip_convex(subject, clip):
    """Sutherland-Hodgman: subject (any simple polygon) cut by a convex clip polygon (counter-clockwise)."""
    out = list(map(tuple, subject))
    for a, b in zip(clip, np.roll(clip, -1, 0)):
        if not out:
            break
        e = b - a
        inside = lambda p: e[0] * (p[1] - a[1]) - e[1] * (p[0] - a[0]) >= 0  # noqa: E731
        src, out = out, []
        for i, p in enumerate(src):
            q = src[i - 1]
            pin, qin = inside(p), inside(q)
            if pin != qin:
                d = np.subtract(p, q)
                den = e[0] * d[1] - e[1] * d[0]
                t = (e[1] * (q[0] - a[0]) - e[0] * (q[1] - a[1])) / den
                out.append((q[0] + t * d[0], q[1] + t * d[1]))
            if pin:
                out.append(p)
    return np.array(out) if len(out) >= 3 else None




def _cc(a, b):
    """Circumcentre of the triangle (0, a, b)."""
    d = 2 * (a[0] * b[1] - a[1] * b[0])
    a2, b2 = a @ a, b @ b
    return np.array([(b[1] * a2 - a[1] * b2) / d, (a[0] * b2 - b[0] * a2) / d])


def _cell():
    """The lattice's Voronoi cell: the six neighbours in turn and the hexagon corner after each one's edge."""
    L = _D["lattice"]
    a1, a2 = np.array(L["a1"]), np.array(L["a2"])
    nb = [(1, 0), (0, 1), (-1, 1), (-1, 0), (0, -1), (1, -1)]
    vec = [i * a1 + j * a2 for i, j in nb]
    corner = [_cc(vec[m - 1], vec[m]) for m in range(6)]  # corner m sits between neighbours m-1 and m
    return nb, corner


def _union_cells(full, S):
    """Outline of a union of whole Voronoi cells (full[i, j] True): every cell edge facing a cell that is not
    full, chained into rings. Exact: the cells tile the plane, so the rings follow cell edges only."""
    nb, corner = _cell()
    ni, nj = full.shape
    nxt = {}
    for i, j in zip(*np.nonzero(full)):
        for m, (di, dj) in enumerate(nb):
            a, b = i + di, j + dj
            if 0 <= a < ni and 0 <= b < nj and full[a, b]:
                continue
            p, q = S[i, j] + corner[m], S[i, j] + corner[(m + 1) % 6]
            nxt[tuple(np.round(p, 4))] = (tuple(np.round(q, 4)), q, p)
    rings = []
    while nxt:
        k0 = next(iter(nxt))
        ring, k = [], k0
        while k in nxt:
            kq, q, p = nxt.pop(k)
            ring.append(p)
            k = kq
        if len(ring) >= 3:
            rings.append(np.array(ring))
    return rings


_CLAW_PX = (_CLAW * [_W / 100, _H / 125]) - 0.5
_RED_PX = (_RED * [_W / 100, _H / 125]) - 0.5
_RMERGE = 4.9  # dots this big overlap all round: drawn as merged cells, with the gaps left as specks
_TRI = [((0, 0), (1, 0), (0, 1)), ((0, 0), (0, 1), (-1, 1))]  # the two Delaunay triangles each site owns
_BARY = np.array([(u, v) for u in np.linspace(0.02, 0.98, 25) for v in np.linspace(0.02, 0.98, 25) if u + v < 1])
_CACHE = {}


def _halfplane(C, a, n):
    """Convex polygon C cut to the side {x: (x - a) . n <= 0}."""
    out = []
    for i in range(len(C)):
        p, q = C[i - 1], C[i]
        fp, fq = (p - a) @ n, (q - a) @ n
        if (fp <= 0) != (fq <= 0):
            out.append(p + (q - p) * fp / (fp - fq))
        if fq <= 0:
            out.append(q)
    return np.array(out) if len(out) >= 3 else None


def _side(region, run, inside_pt):
    """The run's straight line (through its ends) as (point, outward normal), pushed 0.6 px outward."""
    a, b = run[0], run[-1]
    t = (b - a) / (np.hypot(*(b - a)) + 1e-12)
    n = np.array([t[1], -t[0]])
    if (inside_pt - a) @ n > 0:
        n = -n
    return a + 0.6 * n, n


def _cut(region, C, p, rr, ins, d, spill):
    """C (a convex dot or cell) cut to the region, exactly enough at this scale: within a dot's reach the outline
    is one gentle stretch, cut as one straight side, or two where it bends more than 0.7 px (both sides kept
    where it bulges out, either where it hollows in). Where two stretches pass by (a narrow slit, a tip), a black
    dot is kept whole (it falls on black) and any other is shrunk to fit."""
    near = np.hypot(*(region - p).T) < 8.5
    starts = np.nonzero(near & ~np.roll(near, 1))[0]
    if len(starts) == 0:
        return C if ins else None
    if len(starts) > 1:
        if spill:
            return C if ins else None
        return _circle(p, min(rr, d)) if ins and d > 1.2 else None
    i0 = starts[0]
    idx = [(i0 + k) % len(region) for k in range(len(region)) if near[(i0 + k) % len(region)]]
    idx = idx[: next((m for m in range(1, len(idx)) if (idx[m] - idx[m - 1]) % len(region) != 1), len(idx))]
    run = region[idx]
    if len(run) < 2:
        return C if ins else None
    a, b = run[0], run[-1]
    t = (b - a) / (np.hypot(*(b - a)) + 1e-12)
    dev = (run - a) @ np.array([t[1], -t[0]])
    k = int(np.argmax(np.abs(dev)))
    # a point surely inside: nearest outline point moved 3 px along the inward normal of the chord
    m = run[k]
    if abs(dev[k]) <= 0.7 or k in (0, len(run) - 1):
        n0 = np.array([t[1], -t[0]])
        probe = m + 3 * n0
        inside_pt = probe if _inside(probe[None], region)[0] else m - 3 * n0
        q, n = _side(region, run, inside_pt)
        return _halfplane(C, q, n)
    parts = []
    sides = []
    for r in (run[: k + 1], run[k:]):
        tt = (r[-1] - r[0]) / (np.hypot(*(r[-1] - r[0])) + 1e-12)
        n0 = np.array([tt[1], -tt[0]])
        probe = (r[0] + r[-1]) / 2 + 3 * n0
        inside_pt = probe if _inside(probe[None], region)[0] else (r[0] + r[-1]) / 2 - 3 * n0
        sides.append(_side(region, r, inside_pt))
    mid = (run[0] + run[-1]) / 2
    if _inside(mid[None], region)[0]:  # bulging out: the region is the cut by both sides together
        X = _halfplane(C, *sides[0])
        return _halfplane(X, *sides[1]) if X is not None else None
    parts = [x for x in (_halfplane(C, *sd) for sd in sides) if x is not None]  # hollowed in: either side
    return parts or None


def _layer(key, gain, seed, region, clip=False, rmin=1.5, hide=None, smin=1.1, spill=False):
    """A halftone layer on the lattice: (merged-cell rings, dot polygons, gap specks as (centre, radius)).
    Sites whose dot reaches _RMERGE overlap every neighbour, so they are drawn as whole Voronoi cells, merged into
    one outline per patch; the gaps inside a patch (between three such dots) are measured on each Delaunay
    triangle (uncovered share of 120 sample points) and drawn as a speck of equal area in the colour below. Smaller
    dots are circles. With clip, sites near the region's edge stay circles, cut to it. hide: a layer drawn above
    on the same sites; a dot no bigger than that layer's dot there would not show and is left out."""
    ck = (key, gain, seed, clip, rmin, hide, smin, spill)
    if ck in _CACHE:
        return _CACHE[ck]
    S, _, _ = _sites()
    R = _radius(_cover(key, gain, seed, S))
    if hide is not None:
        R = np.where(_radius(_cover(*hide, S)) >= R - 0.15, 0, R)
    P = S.reshape(-1, 2)
    ins = _inside(P, region).reshape(R.shape)
    d = _dist(P, region).reshape(R.shape)
    merged = (R >= _RMERGE) & (ins | (d < R + 0.5))
    # a site becomes a whole cell only when its six neighbours are merged too, so every cell edge lies between
    # two big dots (a smaller neighbour keeps its own gap ring round it); the rest stay circles
    nb, _ = _cell()
    pad = np.pad(merged, 1)
    interior = merged.copy()
    for di, dj in nb:
        interior &= pad[1 + di: 1 + di + merged.shape[0], 1 + dj: 1 + dj + merged.shape[1]]
    inner = interior & ins & ((d > 9) if clip else True)
    rings = _union_cells(inner, S)
    dots = []
    for (i, j), rr in np.ndenumerate(R):
        if rr < rmin or inner[i, j]:
            continue
        p = S[i, j]
        if not (-8 < p[0] < _W + 8 and -8 < p[1] < _H + 8):
            continue
        near = d[i, j] < rr + 0.5
        if not ins[i, j] and not near:
            continue
        C = _circle(p, min(rr, 6.2))
        if clip and near:
            C = _cut(region, C, p, rr, ins[i, j], d[i, j], spill)
            if C is None:
                continue
        dots += C if isinstance(C, list) else [C]
    specks = []
    ni, nj = R.shape
    for tri in _TRI:
        for i, j in zip(*np.nonzero(merged)):
            v = [(i + a, j + b) for a, b in tri]
            if not all(0 <= a < ni and 0 <= b < nj and merged[a, b] for a, b in v):
                continue
            A, B, C = (S[a, b] for a, b in v)
            Q = A + _BARY[:, :1] * (B - A) + _BARY[:, 1:] * (C - A)
            free = np.ones(len(Q), bool)
            for (a, b), c in zip(v, (A, B, C)):
                free &= np.hypot(*(Q - c).T) > R[a, b]
            if not free.any():
                continue
            area = free.mean() * abs((B - A)[0] * (C - A)[1] - (B - A)[1] * (C - A)[0]) / 2
            r = np.sqrt(area / np.pi)
            if r >= smin:
                specks.append((Q[free].mean(0), r, v))
    _CACHE[ck] = (rings, dots, specks, R)
    return _CACHE[ck]


def _draw_marks(k, layer):
    rings, dots = layer[:2]
    for ring in rings:
        k.poly(_U(ring))
    for C in dots:
        k.poly(_U(C))


def _draw_specks(k, layer, region, pick=None):
    for c, r, v in layer[2]:
        if pick is not None and not pick(c, v):
            continue
        if _inside(c[None], region)[0] and _dist(c[None], region)[0] > r + 0.5:
            k.poly(_U(_circle(c, r)))


_RED_L = ("red", 0.40, 901, _RED_PX)
_GREY_L = ("claw_grey", 0.23, 902, _CLAW_PX, True, 1.5, ("claw_black", 0.17, 902))
_BLACK_L = ("claw_black", 0.17, 902, _CLAW_PX, True, 1.5, None, 1.1, True)


@el("090r", "Red sweep", SH, "panel", role="a", mirror=False, z=1)
def _(k):
    k.poly(_RED)


@el("090d", "Black halftone streaks over the red", TX, "panel", role="m", mirror=False, z=2)
def _(k):
    _draw_marks(k, _layer(*_RED_L))


@el("090e", "Red gaps in the merged black halftone", TX, "panel", role="a", mirror=False, z=3)
def _(k):
    _draw_specks(k, _layer(*_RED_L), _RED_PX)


@el("090s", "Dark grey slab", SH, "panel", role=_C["slab"], mirror=False, z=4)
def _(k):
    k.poly(_SLAB)


@el(90, "Red sweep with halftone claw", SH, "panel", colors=[_C["base"], _C["red"], _C["white"], "#ffffff"],
    role="b", mirror=False, z=5, texture=["none", 0, 0])
def _(k):
    k.poly(_CLAW)


@el("090g", "Grey halftone in the claw", TX, "panel", role=_C["dots"], mirror=False, z=6)
def _(k):
    _draw_marks(k, _layer(*_GREY_L))


@el("090h", "White gaps in the merged grey halftone", TX, "panel", role="b", mirror=False, z=7)
def _(k):
    _draw_specks(k, _layer(*_GREY_L), _CLAW_PX)


@el("090b", "Black halftone in the claw", TX, "panel", role="m", mirror=False, z=8)
def _(k):
    _draw_marks(k, _layer(*_BLACK_L))


@el("090w", "White gaps in the merged black halftone", TX, "panel", role="b", mirror=False, z=9)
def _(k):
    _draw_specks(k, _layer(*_BLACK_L), _CLAW_PX)
