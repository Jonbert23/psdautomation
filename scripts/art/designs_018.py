"""Design 18: blue swooshes over a white top with a fine honeycomb (the user's reference 013_969470257286316054.jpg,
436 x 626 px; asymmetric, drawn whole, mirror=False everywhere).

Every shape is one clean fitted outline, measured on the reference with its lettering and logos masked out.
Pixel centres at integers: X = (x + 0.5) 100/436, Y = (y + 0.5) 125/626.
  edges      31 edges, each from a few guide points snapped to the reference's edge (the gradient-magnitude peak
             within 3-5 px along the normal, sub-pixel) and fitted as ONE least-squares polynomial curve (degree 1
             for the straight streak sides, 2-5 for the sweeping swooshes), robustly reweighted; ends run on
             straight along their tangents. Median fit residuals 0.1-0.9 px. ref_data/d018.json holds the curves.
  shapes     20 shapes in painter's order, each a closed loop of those edges trimmed where neighbours cross (sharp
             tips and corners): the big blue and its light rim, navy, the sweeping swooshes, the bright claws, the
             flat-topped band, the bottom lenses, the long white-to-blue needle, the three upper-left streaks
             (light blue, pale, steel) and two white needles (centre ridge fitted, width w = wb u^p measured).
  fades      each shape's fade measured on its own visible pixels: the direction of its fitted RGB plane, then the
             median colour in 2 px bins along that direction (smoothed), cut into straight bands wherever the
             colour has moved 2 RGB levels; each band is the shape clipped between two straight lines across the
             fade (the long needle's bands are cut square to its own curve). Bands overlap the next one by 0.8 px,
             so no seams; every outer edge stays the shape's fitted curve.
  honeycomb  pointy-top cells, columns 16.965 px apart (3.891 units), rows 14.656 px (2.927 units), a cell centred
             at (5.48, 11.99) px; lines ~1 px, blue-grey; strongest at the top and fading to nothing at about
             y 71 units. An original tile, drawn as zigzag rows and vertical edges (3 columns x 4 rows a tile).
  veil       the plain white streaks without honeycomb (straight edges, measured) and the white below the lowest
             visible cells.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import TX, T, pat

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d018.json")) as _f:
    _D = json.load(_f)


def _u(x, y):
    return [(x + 0.5) * 100 / 436, (y + 0.5) * 125 / 626]


def _U(P):
    P = np.asarray(P, float)
    return np.c_[(P[:, 0] + 0.5) * 100 / 436, (P[:, 1] + 0.5) * 125 / 626]


# ───────── the fitted edges (reference px) ─────────
def _edge(f):
    """One fitted edge: its polynomial curve sampled every ~0.5 px, run on straight along the end tangents."""
    t = np.linspace(0, 1, f["n"])
    C = np.c_[np.polyval(f["cx"], t), np.polyval(f["cy"], t)]
    a, b = f["a"], f["b"]
    if a:
        d = C[0] - C[1]
        d /= np.hypot(*d)
        C = np.vstack([C[0] + d * np.linspace(a, 0, int(a / 0.5) + 1, endpoint=False)[:, None], C])
    if b:
        d = C[-1] - C[-2]
        d /= np.hypot(*d)
        C = np.vstack([C, C[-1] + d * np.linspace(0, b, int(b / 0.5) + 1)[1:, None]])
    return C


_E = {n: _edge(f) for n, f in _D["edges"].items()}


def _normals(C):
    d = np.gradient(C, axis=0)
    d /= np.hypot(*d.T)[:, None] + 1e-12
    return np.c_[-d[:, 1], d[:, 0]]


def _crossings(A, B):
    out = []
    a0, d1 = A[:-1], A[1:] - A[:-1]
    for j in range(len(B) - 1):
        b0, d2 = B[j], B[j + 1] - B[j]
        den = d1[:, 0] * d2[1] - d1[:, 1] * d2[0]
        with np.errstate(divide="ignore", invalid="ignore"):
            t = ((b0[0] - a0[:, 0]) * d2[1] - (b0[1] - a0[:, 1]) * d2[0]) / den
            v = ((b0[0] - a0[:, 0]) * d1[:, 1] - (b0[1] - a0[:, 1]) * d1[:, 0]) / den
        for i in np.where((np.abs(den) > 1e-12) & (t >= 0) & (t < 1) & (v >= 0) & (v < 1))[0]:
            out.append((i, t[i], j, v[i], a0[i] + d1[i] * t[i]))
    return out


def _loop(items):
    """A closed outline from edges (walked forward or back) and fixed points; neighbouring edges are cut where they
    cross near their junction, so tips and corners are exact."""
    cs = []
    for it in items:
        if it[0] == "E":
            C = _E[it[1]]
            cs.append(["E", C if it[2] > 0 else C[::-1]])
        else:
            cs.append(["P", np.array([[it[1], it[2]]], float)])
    for k in range(len(cs)):
        A, B = cs[k], cs[(k + 1) % len(cs)]
        if A[0] == "E" and B[0] == "E":
            X = [q for q in _crossings(A[1], B[1]) if (q[0] + q[1]) / len(A[1]) - (q[2] + q[3]) / len(B[1]) > 0]
            if X:
                ia, _, ib, _, p = max(X, key=lambda q: (q[0] + q[1]) / len(A[1]) - (q[2] + q[3]) / len(B[1]))
                A[1] = np.vstack([A[1][:ia + 1], p])
                B[1] = np.vstack([p, B[1][ib + 1:]])
    P = np.vstack([c[1] for c in cs])
    return P[np.r_[True, np.hypot(*np.diff(P, axis=0).T) > 1e-6]]


def _needle(C, wb, p):
    """A needle along its fitted centre ridge C (tip first), wb u^p wide."""
    L = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]
    w = (wb * (L / L[-1]) ** p)[:, None] / 2
    N = _normals(C)
    return np.vstack([C + N * w, (C - N * w)[::-1]])


def _clip(P, n, c):
    """The part of polygon P where n.p >= c."""
    out = []
    for a, b in zip(P, np.roll(P, -1, 0)):
        da, db = a @ n - c, b @ n - c
        if da >= 0:
            out.append(a)
        if (da >= 0) != (db >= 0):
            out.append(a + (b - a) * (da / (da - db)))
    return np.array(out) if len(out) >= 3 else None


_G = 5  # fine bands per under-layer band
_STATS = []
_REACH = []


def _good_points(P, eps=0.012):
    """Points of the closed outline P (px) that lie within eps units of the 0.1-unit grid the paths are written
    on: (ring position px, exact grid point in px). A band cut through such points keeps the outline's vertices
    exactly where they were drawn, so the edge cannot pick up rounding steps where bands meet."""
    U = _U(P)
    Q = np.vstack([P, P[:1]])
    UQ = np.vstack([U, U[:1]])
    L = np.r_[0, np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]
    out = []
    for i in range(len(P)):
        a, b = UQ[i], UQ[i + 1]
        for ax in (0, 1):
            lo, hi = sorted((a[ax], b[ax]))
            for g in np.arange(np.ceil(lo * 10 - 1e-9), np.floor(hi * 10 + 1e-9) + 1) / 10:
                if b[ax] == a[ax]:
                    continue
                f = (g - a[ax]) / (b[ax] - a[ax])
                o = a[1 - ax] + f * (b[1 - ax] - a[1 - ax])
                if abs(o - round(o * 10) / 10) < eps:
                    X = [0.0, 0.0]
                    X[ax], X[1 - ax] = g, round(o * 10) / 10
                    out.append((L[i] + f * (L[i + 1] - L[i]), np.array([X[0] * 4.36 - 0.5, X[1] * 626 / 125 - 0.5])))
    out.sort(key=lambda q: q[0])
    return out, L[-1]


def _ring_crossings(P, nv, cv):
    """Ring positions (px of arc) where the line nv.p = cv crosses the closed outline P."""
    Q = np.vstack([P, P[:1]])
    L = np.r_[0, np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]
    out = []
    for i in range(len(P)):
        da, db = Q[i] @ nv - cv, Q[i + 1] @ nv - cv
        if (da >= 0) != (db >= 0):
            f = da / (da - db)
            out.append(L[i] + f * (L[i + 1] - L[i]))
    return out


def _arc(P, L, Ltot, s0, s1):
    """The outline from ring position s0 forward to s1 (wrapping), without its end points."""
    if s1 < s0:
        s1 += Ltot
    pos = np.r_[L[:-1], L[:-1] + Ltot]
    pts = np.vstack([P, P])
    sel = (pos > s0 + 1e-6) & (pos < s1 - 1e-6)
    return pts[sel]


def _area(Q):
    return 0.5 * float(np.sum(Q[:, 0] * np.roll(Q[:, 1], -1) - np.roll(Q[:, 0], -1) * Q[:, 1]))


def _lattice_bands(P, steps, cut):
    """The fine bands as polygons between chords across the shape whose two ends sit on grid points of the outline
    (within a few px along the outline of where the straight cut across the fade meets it). None when a cut meets
    the outline other than twice, or the bands would not tile the shape (then plain straight cuts are used)."""
    good, Ltot = _good_points(P)
    gs = np.array([g[0] for g in good])
    Q = np.vstack([P, P[:1]])
    L = np.r_[0, np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]
    at = lambda sv: np.array([np.interp(sv % Ltot, L, Q[:, 0]), np.interp(sv % Ltot, L, Q[:, 1])])  # noqa: E731
    raw = []
    for t0, t1, _ in steps[:-1]:
        xs = _ring_crossings(P, *cut(t1, 1))
        if len(xs) != 2:
            return None
        raw.append(xs)
    total = abs(_area(P))
    cyc = lambda d_: (d_ + Ltot / 2) % Ltot - Ltot / 2  # noqa: E731  signed shortest ring distance
    # follow each side of the shape from cut to cut
    sides = [[raw[0][0]], [raw[0][1]]]
    for xs in raw[1:]:
        k0 = abs(cyc(xs[0] - sides[0][-1])) + abs(cyc(xs[1] - sides[1][-1]))
        k1 = abs(cyc(xs[1] - sides[0][-1])) + abs(cyc(xs[0] - sides[1][-1]))
        x0, x1 = (xs[0], xs[1]) if k0 <= k1 else (xs[1], xs[0])
        sides[0].append(x0)
        sides[1].append(x1)
    for reach in (3.0, 2.0, 1.0, 0.0):
        snapped = []
        for sd in sides:
            out_s = []
            for k, sv in enumerate(sd):
                pnt = (sv, at(sv))
                if reach and len(gs):
                    lo = cyc(out_s[-1][0] - sv) if out_s else -1e9  # stay past the previous cut ...
                    hi = cyc(sd[k + 1] - sv) if k + 1 < len(sd) else 1e9  # ... and short of the next
                    if lo > hi:
                        lo, hi = hi, lo
                    dd = np.array([cyc(g_ - sv) for g_ in gs])
                    okk = (np.abs(dd) <= reach) & (dd > lo + 0.3) & (dd < hi - 0.3)
                    if okk.any():
                        j = int(np.flatnonzero(okk)[np.argmin(np.abs(dd[okk]))])
                        pnt = (good[j][0], good[j][1])
                out_s.append(pnt)
            snapped.append(out_s)
        chords = [[snapped[0][k], snapped[1][k]] for k in range(len(raw))]

        def region(c1, c2):
            pts = [(c1[0][0], 1, c1[0][1]), (c1[1][0], 1, c1[1][1]), (c2[0][0], 2, c2[0][1]), (c2[1][0], 2, c2[1][1])]
            pts.sort(key=lambda q: q[0])
            out = []
            for i in range(4):
                p, q = pts[i], pts[(i + 1) % 4]
                out.append(p[2][None])
                if p[1] != q[1]:
                    out.append(_arc(P, L, Ltot, p[0], q[0]))
            return np.vstack(out)

        def end_region(c, below):
            (sa, pa), (sb, pb) = c
            for s0, p0, s1, p1 in ((sa, pa, sb, pb), (sb, pb, sa, pa)):
                arc = _arc(P, L, Ltot, s0, s1)
                if not len(arc):
                    continue
                m = arc[len(arc) // 2]
                nv, cv = cut(t_first if below else t_last, 1)
                if ((m @ nv - cv) < 0) == below:
                    return np.vstack([p0[None], arc, p1[None]])
            return None

        t_first, t_last = steps[0][1], steps[-2][1]
        bands = [end_region(chords[0], True)]
        bands += [region(chords[k - 1], chords[k]) for k in range(1, len(chords))]
        bands.append(end_region(chords[-1], False))
        if any(b_ is None or len(b_) < 3 for b_ in bands):
            continue
        A = [_area(b_) for b_ in bands]
        if all(np.sign(x) == np.sign(A[0]) for x in A) and abs(sum(abs(x) for x in A) - total) < 0.002 * total + 1:
            _REACH.append(reach)
            return bands, [(c[0][1], c[1][1]) for c in chords]
    return None


def _inside_by(P, q, margin):
    """q lies inside polygon P and at least margin px from its outline."""
    x, y = q
    a, b = P, np.roll(P, -1, 0)
    cross = ((a[:, 1] > y) != (b[:, 1] > y)) & (x < (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / (b[:, 1] - a[:, 1] + 1e-12) + a[:, 0])
    if not cross.sum() % 2:
        return False
    d = b - a
    t = np.clip(((q - a) * d).sum(1) / ((d * d).sum(1) + 1e-12), 0, 1)
    return np.hypot(*(a + d * t[:, None] - q).T).min() >= margin


def _chord_seam(P, a, b, half=0.8):
    """A strip 2*half px wide under the chord a-b, shortened at each end until it lies 0.4 px inside the outline
    (it must never show past the shape's edge)."""
    v = b - a
    Ln = np.hypot(*v)
    v = v / max(Ln, 1e-9)
    nv = np.array([-v[1], v[0]])
    k0 = k1 = 1.0
    while k0 + k1 + 0.5 < Ln:
        p0, p1 = a + v * k0, b - v * k1
        Q = np.array([p0 - nv * half, p1 - nv * half, p1 + nv * half, p0 + nv * half])
        ok0 = _inside_by(P, Q[0], 0.4) and _inside_by(P, Q[3], 0.4)
        ok1 = _inside_by(P, Q[1], 0.4) and _inside_by(P, Q[2], 0.4)
        if ok0 and ok1:
            return [Q]
        k0 += 0 if ok0 else 0.5
        k1 += 0 if ok1 else 0.5
    return []


def _seam(P, nv, cv, half=0.8, keep=1.0):
    """Strips 2*half px wide along the line nv.p = cv, over each stretch of it inside polygon P, ended keep px
    short of the outline."""
    tv = np.array([-nv[1], nv[0]])
    ss = []
    for a, b in zip(P, np.roll(P, -1, 0)):
        da, db = a @ nv - cv, b @ nv - cv
        if (da >= 0) != (db >= 0):
            q = a + (b - a) * (da / (da - db))
            ang = abs((b - a) / np.hypot(*(b - a)) @ nv)  # how squarely the outline meets the cut
            ss.append((q @ tv, ang))
    ss.sort()
    out = []
    o = nv * cv
    for (s0, a0), (s1, a1) in zip(ss[0::2], ss[1::2]):
        k0 = keep + half / max(a0, 0.2)  # a slanting outline needs more room for the strip's corners
        k1 = keep + half / max(a1, 0.2)
        if s1 - s0 > k0 + k1 + 0.5:
            p0, p1 = o + tv * (s0 + k0), o + tv * (s1 - k1)
            Q = np.array([p0 - nv * half, p1 - nv * half, p1 + nv * half, p0 + nv * half])
            if all(_inside_by(P, q, 0.4) for q in Q):
                out.append(Q)
    return out


def _pieces(s):
    """The shape's outline and its fade bands: [(colour, polygon in px)]."""
    if "needle" in s:
        P = _needle(_E[s["items"][0][1]], *s["needle"])
    else:
        P = _loop(s["items"])
    steps = s["steps"]
    if len(steps) == 1:
        return [(steps[0][2], [P])]
    out = []
    if s["grad"][0] == "lin":
        d = np.array(s["grad"][1])
        cut = lambda tv, sg: (d * sg, sg * tv)  # noqa: E731
    else:
        C = _E[s["grad"][1]]
        L = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]

        def cut(tv, sg):
            i = int(np.clip(np.searchsorted(L, tv), 1, len(C) - 1))
            tg = C[i] - C[i - 1]
            tg /= np.hypot(*tg)
            p = C[i - 1] + tg * (tv - L[i - 1])
            return tg * sg, (tg * sg) @ p
    def band(lo, hi):  # the shape between two straight cuts across the fade (None = open end)
        Q = P
        if lo is not None:
            Q = _clip(Q, *cut(lo, 1))
        if Q is not None and hi is not None:
            Q = _clip(Q, *cut(hi, -1))
        if Q is not None and abs(0.5 * np.sum(Q[:, 0] * np.roll(Q[:, 1], -1) - np.roll(Q[:, 0], -1) * Q[:, 1])) > 0.05:
            return Q
        return None

    n = len(steps)
    lat = _lattice_bands(P, steps, cut)
    # seam covers: under each cut between two fine bands, a strip 1.6 px wide along the cut, kept 1 px inside the
    # outline (so it never shows past the shape's edge), in the mean colour of every _G bands; abutting bands
    # then never let what lies below show through their shared edge
    for g in range(0, n - 1, _G):
        grp = steps[g:g + _G]
        col = "#%02x%02x%02x" % tuple(int(round(np.mean([int(c[2][1 + 2 * i:3 + 2 * i], 16) for c in grp]))) for i in range(3))
        quads = []
        for k in range(g, min(g + _G, n - 1)):
            if lat is not None:
                quads += _chord_seam(P, *lat[1][k])
            else:
                quads += _seam(P, *cut(steps[k][1], 1))
        if quads:
            out.append((col, quads))
    # the fine bands, abutting exactly: neighbours share their cut points, so the shape's edge runs on unbroken
    for k, (t0, t1, col) in enumerate(steps):
        Q = lat[0][k] if lat is not None else band(t0 if k else None, t1 if k < n - 1 else None)
        if Q is not None and len(Q) >= 3:
            out.append((col, [Q]))
    _STATS.append((s["name"], lat is not None))
    return out


_LABELS = {
    "bb": "Big blue sweep", "lb": "Light rim of the big blue", "nv": "Navy field", "lr": "Lower dark swoosh",
    "db": "Dark band under the claws", "dk": "Deep navy hem field", "ft": "Flat-topped blue band",
    "ca": "Bright blue claw", "cb": "Second bright claw", "mnd": "Hem mound", "bta": "Hem lens",
    "btm": "Hem band", "br": "Hem corner swoosh", "nd": "Long white-to-blue needle", "s1": "Light blue streak",
    "s1b": "Light blue streak glow", "n1": "White needle", "n2": "Second white needle", "s3": "Pale streak",
    "d": "Steel blue streak",
}
_ALL = []
for _s in _D["shapes"]:
    for _k, (_c, _Qs) in enumerate(_pieces(_s)):
        _ALL.append((_s["name"], _k, _c, [_U(_Q) for _Q in _Qs]))
_HERO = _ALL[0]
assert _HERO[0] == "bb"
_C18 = ["#fdffff", _HERO[2], next(c for n, k, c, _ in _ALL if n == "dk"), "#ffffff"]
_HEX_S = 0.117  # tile scale: 3 columns (3 x 3.891) and 4 rows (4 x 2.927) in one 11.7-unit tile
_HEX_N = 71.0 / (100 * _HEX_S)  # fades out 71 units below the top edge


@el(18, "Blue swooshes on white honeycomb", BL, "panel", colors=_C18, role="a", z=2, mirror=False,
    texture=["es-tx-d018-honeycomb", _HEX_S, 1.0, "#d3dcde", 0.0, _HEX_N])
def _(k):
    for Q in _HERO[3]:
        k.poly(Q)


def _make(i, name, step, col, Q):
    lab = _LABELS[name] + (" fade %d" % step if step else "")

    @el("018%s%02d" % (name, step), lab, BL, "panel", role=col, z=2 + i, mirror=False)
    def _(k):
        for q in Q:
            k.poly(q)


for _i, (_n, _k, _c, _Q) in enumerate(_ALL[1:], 1):
    _make(_i, _n, _k, _c, _Q)


# ───────── veil: the plain white streaks (no honeycomb) ─────────
_VEIL = [((-0.5796, 232.39), (-0.70255, 300.948)), ((-0.74806, 319.433), (-0.78098, 427.228))]


_LOW = [(-6, 308), (150, 262), (260, 252), (340, 172), (442, 120)]  # px, through the lowest visible cells


def _veil(k, grow):
    for (a1, c1), (a2, c2) in _VEIL:
        pts = []
        for y in (-6.0, 162.0):
            pts.append((a1 * y + c1 - grow, y))
        for y in (162.0, -6.0):
            pts.append((a2 * y + c2 + grow, y))
        k.poly([_u(x, y) for x, y in pts])
    # below the blue's top edge the white lines between the shapes are plain too: everything under this line
    edge = np.array(_LOW, float)
    top = edge + np.array([0.0, -grow])
    k.poly([_u(x, y) for x, y in np.vstack([top, [[442, 640], [-6, 640]]])])


@el("018v", "Honeycomb-free streak soft edge", BL, "panel", role="#fdffff", z=1, mirror=False, opacity=0.5)
def _(k):
    _veil(k, 2.0)


@el("018w", "Honeycomb-free streak", BL, "panel", role="#fdffff", z=1, mirror=False)
def _(k):
    _veil(k, -2.0)


# ───────── honeycomb tile ─────────
def _band(P, w):
    """An even band w wide along the open polyline P, mitred at every joint."""
    P = np.asarray(P, float)
    d = np.diff(P, axis=0)
    d /= np.hypot(*d.T)[:, None]
    n = np.c_[-d[:, 1], d[:, 0]]
    L, R = [], []
    for i in range(len(P)):
        if i == 0:
            m, s = n[0], 1.0
        elif i == len(P) - 1:
            m, s = n[-1], 1.0
        else:
            m = n[i - 1] + n[i]
            m /= np.linalg.norm(m)
            s = 1.0 / float(m @ n[i])
        L.append(P[i] + m * s * w / 2)
        R.append(P[i] - m * s * w / 2)
    return np.vstack([L, R[::-1]])


@pat("d018-honeycomb", "Fine honeycomb outlines", TX, "honeycomb hex hexagon mesh fine outline esports", scale=_HEX_S)
def _():
    """Pointy-top cells, 3 columns and 4 rows a tile (columns 33.33, rows 25 tile units; R = 25 / 1.5), lines 0.25
    panel units. Phase: the measured cell (7, 8) centre (28.608, 25.907) lands on a cell centre; the tile's origin
    is at the panel centre x and at y = -35.5 (the texture band's top)."""
    k = T()
    a, b = 100 / 3, 25.0
    R = b / 1.5
    w = 0.25 / _HEX_S
    x0, y0 = 1.37086 + 7 * 3.89103, 2.49433 + 8 * 2.92654
    tx0 = ((x0 - 50) / _HEX_S) % 100
    ty0 = ((y0 - (0.0 - _HEX_N * 100 * _HEX_S / 2)) / _HEX_S) % 100
    for r in range(4):
        cy = ty0 + r * b
        off = (r % 2) * a / 2
        cxs = [tx0 + off + i * a for i in range(-2, 5)]
        zig = []
        for cx in cxs:
            zig += [(cx - a / 2, cy - R / 2), (cx, cy - R)]
        zig.append((cxs[-1] + a / 2, cy - R / 2))
        k.poly(_band(zig, w))
        for cx in cxs:
            x = cx - a / 2
            k.poly([(x - w / 2, cy - R / 2), (x + w / 2, cy - R / 2), (x + w / 2, cy + R / 2), (x - w / 2, cy + R / 2)])
    return k
