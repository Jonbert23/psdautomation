"""Design 81: black jersey covered in dark-grey angular graffiti, with five vertical bands and a lower block where the
graffiti turns white and cyan (reference "esport template/images/126_746893919481265416.jpg", 417 x 626 px).
Not mirrored (the bands are placed symmetrically but end at different lengths). "JERSEY VECTOR" is left out.

Measured (scratchpad d081/: m1-m3.py, mk_json.py -> ref_data/d081.json). Panel units = x * 100/417, y * 125/626.
  colours   black #020202, graffiti grey #1b1b1b, white #fcfcfc, cyan #1ef1ed (medians).
  bands     straight-sided columns where the grey graffiti stops and white/cyan graffiti on black begins (column scans of
            the grey and the bright masks): A 30-69 px, B 99-138, C 170-247, D 279-318, E 348-387 (39 px wide, 30-32
            px apart, placed symmetrically about the centre to the pixel). Lengths where the colour stops being dense:
            A 351 px, B 238, C 156, D 233, E 324; coloured glyphs run on past that end by up to ~25 px (6 units),
            giving the ragged graffiti ends. The lower block F spans 122.5-294.5 px; its top is a shallow inverted V,
            apex x 205 px at y 331, falling 0.6 px per px (0.50 in units) to each side (fitted to 14 column scans).
  graffiti  my own, seeded: angular hooks, zigzags, nested chevrons and triangle outlines, packed with an even black gap
            between them. Measured on the reference: stroke ~9 px (75th percentile 9.2 px = 2.2 units across), gap median 5-6 px (1.25 units), ink cover
            52%, edge directions from the gradient histogram (units; peaks near horizontal and 150-175 deg). Cyan share
            per band A .24, B .33, C .32, D .39, E .58, F .30 (cyan / (cyan + white) pixels).
  distress  my own black specks on the glyphs: 0.32 per unit2 on white/cyan (7.8% of their area), 0.19 per unit2 on grey.
"""
import json
import os

import cv2
import numpy as np

from elements import *  # noqa: F401,F403
from patterns import NA, T, pat
from vectorkit import clip_rect

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d081.json")) as _f:
    _D = json.load(_f)
_C81 = ["#020202", "#1ef1ed", "#fcfcfc", "#ffffff"]
_W = _D["stroke"]
_G = _D["pack_gap"]  # the packing gap: 0.95 units (measured black gaps: median 1.25) to reach the ink cover
_HIST = np.array(_D["edge_dir_hist_5deg"], float)
_HIST /= _HIST.sum()


# ───────── one glyph: an even-width mitred stroke along a polyline ─────────
def _miters(P, hw, closed):
    """Left/right offset points of polyline P at half-width hw, mitred at every joint (square ends if open)."""
    P = np.asarray(P, float)
    n = len(P)
    L, R = [], []
    for j in range(n):
        if closed or 0 < j < n - 1:
            d0 = P[j] - P[j - 1]
            d1 = P[(j + 1) % n] - P[j]
        elif j == 0:
            d0 = d1 = P[1] - P[0]
        else:
            d0 = d1 = P[-1] - P[-2]
        d0 = d0 / np.linalg.norm(d0)
        d1 = d1 / np.linalg.norm(d1)
        n0 = np.array([-d0[1], d0[0]])
        n1 = np.array([-d1[1], d1[0]])
        m = n0 + n1
        m = m / np.linalg.norm(m)
        m = m * hw / (m @ n0)
        L.append(P[j] + m)
        R.append(P[j] - m)
    return np.array(L), np.array(R)


def _stroke(P, closed, w=_W, cut=(0.0, 0.0), quads=False):
    """The stroke as positive polygons: one outline for an open stroke, one quad per side for a closed loop.
    cut: slanted ends of an open stroke, as how far (in stroke widths) one corner of each end is pulled back
    (sign picks the corner); the cut stays inside the square end, so it never needs more room.
    quads: an open stroke as one convex quad per side (they share their mitre edges), for clean clipping."""
    L, R = _miters(P, w / 2, closed)
    if not closed:
        P = np.asarray(P, float)
        for end, c in ((0, cut[0]), (-1, cut[1])):
            if abs(c) < 1e-6:
                continue
            nb = 1 if end == 0 else -2
            d = P[nb] - P[end]
            d = d / np.linalg.norm(d)
            E = L if c > 0 else R
            cand = E[end] + d * abs(c) * w
            if (E[nb] - cand) @ d > 0.3:
                E[end] = cand
        if quads:
            return [np.array([L[i], L[i + 1], R[i + 1], R[i]]) for i in range(len(P) - 1)]
        return [np.vstack([L, R[::-1]])]
    n = len(P)
    return [np.array([L[i], L[(i + 1) % n], R[(i + 1) % n], R[i]]) for i in range(n)]


def _valid(P, closed, hw):
    """Every side keeps a positive length on both offset edges (no fold at a sharp joint)."""
    L, R = _miters(P, hw, closed)
    n = len(P)
    m = n if closed else n - 1
    for i in range(m):
        d = P[(i + 1) % n] - P[i]
        for E in (L, R):
            if (E[(i + 1) % n] - E[i]) @ d <= 0.4 * (d @ d) ** 0.5:
                return False
    return True


# ───────── packing glyphs with an even gap ─────────
_RES = 8  # raster px per unit for the collision checks


class _Packer:
    def __init__(self, x0, y0, x1, y1, torus):
        self.pad = 24.0
        self.o = np.array([x0 - self.pad, y0 - self.pad])
        self.torus = torus
        self.occ = np.zeros((int((y1 - y0 + 2 * self.pad) * _RES), int((x1 - x0 + 2 * self.pad) * _RES)), np.uint8)
        self.offs = [(i * 100, j * 100) for i in (-1, 0, 1) for j in (-1, 0, 1)] if torus else [(0, 0)]

    def _px(self, P):
        return np.round((np.asarray(P, float) - self.o) * _RES * 16).astype(np.int32)

    def free(self, polys):
        allp = np.vstack(polys)
        lo = np.floor((allp.min(0) - self.o) * _RES).astype(int) - 2
        hi = np.ceil((allp.max(0) - self.o) * _RES).astype(int) + 2
        if lo.min() < 0 or hi[0] >= self.occ.shape[1] or hi[1] >= self.occ.shape[0]:
            return False
        win = self.occ[lo[1]:hi[1], lo[0]:hi[0]]
        m = np.zeros_like(win)
        for q in polys:
            cv2.fillPoly(m, [self._px(q) - lo * 16], 1, shift=4)
        return not np.any(win & m)

    def add(self, polys):
        for ox, oy in self.offs:
            for q in polys:
                cv2.fillPoly(self.occ, [self._px(np.asarray(q) + [ox, oy])], 1, shift=4)


def _cuts(r):
    """End cuts of a stroke: square, or slanted (about 40 degrees) one way or the other."""
    return tuple(float(r.choice([0.0, 0.0, 0.42, -0.42, 0.84, -0.84])) for _ in range(2))


def _overlap(A, B):
    """Whether two sets of polygons overlap (raster test at _RES px per unit)."""
    allp = np.vstack(list(A) + list(B))
    lo = allp.min(0) - 1
    sz = np.ceil((allp.max(0) - lo + 1) * _RES).astype(int)
    ma = np.zeros((sz[1], sz[0]), np.uint8)
    mb = np.zeros_like(ma)
    for m, S in ((ma, A), (mb, B)):
        for q in S:
            cv2.fillPoly(m, [np.round((np.asarray(q) - lo) * _RES * 16).astype(np.int32)], 1, shift=4)
    return bool(np.any(ma & mb))


def _heading(r, prev=None):
    """A stroke direction from the measured edge-direction histogram; after a turn of 35-130 degrees."""
    for _ in range(40):
        a = (r.choice(36, p=_HIST) * 5 + r.uniform(0, 5)) + (180 if r.random() < 0.5 else 0)
        if prev is None:
            return a
        t = abs((a - prev + 180) % 360 - 180)
        if 35 <= t <= 130:
            return a
    return prev + r.choice([-1, 1]) * r.uniform(60, 120)


def _dv(a):
    return np.array([np.cos(np.radians(a)), np.sin(np.radians(a))])


def _field(seed, x0, y0, x1, y1, torus, tries=9000, extent=16.0, start_ok=None, point_ok=None, gap=_G):
    """Passes: full glyphs, then short fillers (1-3 sides) into the gaps left, so the ink cover reaches the
    reference's ~52%."""
    out = []
    pk = _Packer(x0, y0, x1, y1, torus)
    r = np.random.default_rng(seed)
    _pass(r, pk, out, x0, y0, x1, y1, tries, extent, (4.0, 11.0), (3, 9), 0.10, start_ok=start_ok, point_ok=point_ok, gap=gap)
    _pass(r, pk, out, x0, y0, x1, y1, tries, 10.0, (3.5, 7.0), (2, 5), 0.0, start_ok=start_ok, point_ok=point_ok, gap=gap)
    _pass(r, pk, out, x0, y0, x1, y1, tries, 7.0, (2.6, 5.0), (2, 4), 0.0, start_ok=start_ok, point_ok=point_ok, gap=gap)
    _pass(r, pk, out, x0, y0, x1, y1, tries // 2, 8.0, (3.5, 8.0), (1, 2), 0.0, minpts=2, start_ok=start_ok, point_ok=point_ok, gap=gap)
    return out


def _pass(r, pk, out, x0, y0, x1, y1, tries, extent, seglen, nsegs, p_tri, minpts=3, start_ok=None, point_ok=None, gap=_G):
    """Glyphs (polyline, closed, group) packed over the box with an even gap; my own seeded graffiti."""
    hw = (_W + gap) / 2  # each stroke reserves half the gap around it
    grp = len(out)
    free = None
    for it in range(tries):
        if it % 150 == 0:
            # start points only where a stroke fits: free pixels at least a half stroke from anything placed
            d = cv2.distanceTransform((1 - pk.occ).astype(np.uint8), cv2.DIST_L2, 5)
            ys, xs = np.nonzero(d > hw * _RES)
            P0 = np.c_[xs, ys] / _RES + pk.o
            sel = (P0[:, 0] >= x0) & (P0[:, 0] < x1) & (P0[:, 1] >= y0) & (P0[:, 1] < y1)
            if start_ok is not None:
                sel &= start_ok(P0)
            free = P0[sel]
            if len(free) == 0:
                break
        s = free[r.integers(len(free))] + r.uniform(0, 1 / _RES, 2)
        if r.random() < p_tri:  # a triangle outline
            a = _heading(r)
            side = r.uniform(6.5, 11)
            P = np.array([s, s + _dv(a) * side, s + _dv(a + r.choice([-1, 1]) * r.uniform(52, 68)) * side * r.uniform(0.8, 1.1)])
            if point_ok is not None and not all(point_ok(p) for p in P):
                continue
            if not _valid(P, True, hw) or not pk.free(_stroke(P, True, 2 * hw)):
                continue
            pk.add(_stroke(P, True, 2 * hw))
            out.append((P, True, grp, (0.0, 0.0)))
            # nested inner triangle
            c = P.mean(0)
            Q = c + (P - c) * 0.42
            if r.random() < 0.5 and _valid(Q, True, hw) and pk.free(_stroke(Q, True, 2 * hw)):
                pk.add(_stroke(Q, True, 2 * hw))
                out.append((Q, True, grp, (0.0, 0.0)))
            grp += 1
            continue
        pts = [s]
        a = _heading(r)
        nseg = int(r.integers(*nsegs))
        for _k in range(nseg):
            ok = False
            for _t in range(6):
                aa = a if len(pts) == 1 else _heading(r, a)
                Ln = r.uniform(*seglen)
                q = pts[-1] + _dv(aa) * Ln
                if np.abs(q - s).max() > extent or (point_ok is not None and not point_ok(q)):
                    continue
                P = np.array(pts + [q])
                if not _valid(P, False, hw):
                    continue
                # the new side alone (its joint overlaps the previous side by design) against everything placed,
                # and against this glyph's earlier sides
                seg = [_stroke(P[-2:], False, 2 * hw)[0]]
                if not pk.free(seg):
                    continue
                if len(pts) >= 3 and _overlap(_stroke(np.array(pts[:-1]), False, 2 * hw), seg):
                    continue
                pts.append(q)
                a = aa
                ok = True
                break
            if not ok:
                break
        P = np.array(pts)
        if len(P) < minpts or np.sum(np.hypot(*np.diff(P, axis=0).T)) < seglen[0] + 0.5:
            continue
        pk.add(_stroke(P, False, 2 * hw))
        out.append((P, False, grp, _cuts(r)))
        # nested parallel copies (the stacked chevrons of the reference)
        for _n in range(2):
            if r.random() > 0.55:
                break
            side = r.choice([-1, 1])
            L, R = _miters(P, _W + gap, False)
            Q = L if side > 0 else R
            if len(Q) >= 2 and _valid(Q, False, hw) and pk.free(_stroke(Q, False, 2 * hw)):
                pk.add(_stroke(Q, False, 2 * hw))
                out.append((Q, False, grp, _cuts(r)))
                P = Q
            else:
                break
        grp += 1


# ───────── distress specks ─────────
def _specks(r, polys, per_u2, lo, hi):
    """Small irregular black specks scattered inside the given glyph polygons."""
    allp = np.vstack(polys)
    a0, a1 = allp.min(0), allp.max(0)
    k = 6
    W_, H_ = int((a1[0] - a0[0]) * k) + 2, int((a1[1] - a0[1]) * k) + 2
    m = np.zeros((H_, W_), np.uint8)
    for q in polys:
        cv2.fillPoly(m, [np.round((q - a0) * k * 16).astype(np.int32)], 1, shift=4)
    m = cv2.erode(m, np.ones((3, 3), np.uint8))
    area = m.sum() / k / k
    out = []
    n = int(area * per_u2)
    ys, xs = np.nonzero(m)
    if len(xs) == 0:
        return out
    idx = r.integers(0, len(xs), n)
    for i in idx:
        c = np.array([xs[i], ys[i]]) / k + a0 + r.uniform(0, 1 / k, 2)
        rad = float(np.clip(r.lognormal(np.log(lo), 0.45), lo * 0.7, hi))
        nv = int(r.integers(5, 8))
        t = np.sort(r.uniform(0, 2 * np.pi, nv))
        rr = rad * r.uniform(0.6, 1.2, nv)
        el_ = r.uniform(0.55, 1.0)
        rot = r.uniform(0, np.pi)
        x, y = rr * np.cos(t), rr * np.sin(t) * el_
        out.append(c + np.c_[x * np.cos(rot) - y * np.sin(rot), x * np.sin(rot) + y * np.cos(rot)])
    return out


# ───────── the grey background tile (tile units = panel units; tile (0,0) sits on the panel centre) ─────────
_TILE = None


def _tile_glyphs():
    global _TILE
    if _TILE is None:
        _TILE = _field(8101, 0, 0, 100, 100, True, tries=4000, gap=_D["tile_gap"])
    return _TILE


@pat("d081-graffiti", "Angular graffiti glyphs (design 81)", NA, "graffiti angular maze glyph street tag", scale=1.0)
def _():
    k = T()
    for P, closed, _g, cut in _tile_glyphs():
        for q in _stroke(P, closed, _W, cut):
            k.poly(q)
    return k


@pat("d081-specks", "Graffiti distress specks (design 81)", NA, "grunge distress specks", scale=1.0)
def _():
    k = T()
    polys = [q for P, c, _g, cut in _tile_glyphs() for q in _stroke(P, c, _W, cut)]
    r = np.random.default_rng(8102)
    for s in _specks(r, polys, _D["specks"]["grey_per_u2"] * 0.75, 0.30, 0.9):
        k.poly(s)
    return k


# ───────── the coloured bands ─────────
def _bands():
    """(name, region polygon, clip function, cyan share) for A-E and F."""
    out = []
    for b in _D["bands"]:
        x0, x1, ye = b["x0"], b["x1"], b["yend"]
        out.append(dict(name=b["name"], x0=x0, x1=x1, cyan=b["cyan"],
                        region=np.array([[x0, -1.5], [x1, -1.5], [x1, ye], [x0, ye]]),
                        inside=lambda p, ye=ye: np.asarray(p)[..., 1] <= ye, top=-1.5, bot=ye + _D["protrude"]))
    F = _D["F"]
    x0, x1 = F["x0"], F["x1"]
    ax, ay = F["apex"]
    s = F["slope"]
    yt = lambda x: ay + s * abs(x - ax)  # noqa: E731
    out.append(dict(name="F", x0=x0, x1=x1, cyan=F["cyan"],
                    region=np.array([[x0, yt(x0)], [ax, ay], [x1, yt(x1)], [x1, 126.5], [x0, 126.5]]),
                    inside=lambda p: np.asarray(p)[..., 1] >= ay + s * np.abs(np.asarray(p)[..., 0] - ax), top=ay - _D["protrude"], bot=126.5, yt=yt))
    return out


def _area(V):
    V = np.asarray(V)
    return 0.5 * abs(np.sum(V[:, 0] * np.roll(V[:, 1], -1) - np.roll(V[:, 0], -1) * V[:, 1]))


def _hull_outline(q, g):
    """Polygon q grown by g (round joins): the convex hull of q's corners with a 16-gon around each."""
    from scipy.spatial import ConvexHull
    t = np.linspace(0, 2 * np.pi, 16, endpoint=False)
    C = np.vstack([p + g * np.c_[np.cos(t), np.sin(t)] for p in q])
    return C[ConvexHull(C).vertices]


_BAND = None


def _band_art():
    """Per band: coloured glyph polygons (white / cyan), black backing, black outlines for the run-on ends, specks."""
    global _BAND
    if _BAND is not None:
        return _BAND
    r = np.random.default_rng(8112)
    white, cyan, backing, specks = [], [], [], []
    for i, B in enumerate(_bands()):
        backing.append(B["region"])
        x0, x1 = B["x0"], B["x1"]
        ins = B["inside"]
        # the band's own graffiti: glyphs start inside the band and may run on past its end by up to "protrude"
        glyphs = _field(8111 + i, x0 - 3, B["top"], x1 + 3, B["bot"], False, tries=2500,
                        start_ok=lambda X, x0=x0, x1=x1, ins=ins: (X[:, 0] >= x0) & (X[:, 0] <= x1) & ins(X),
                        point_ok=lambda p, x0=x0, x1=x1, B=B: x0 - 3 <= p[0] <= x1 + 3 and B["top"] <= p[1] <= B["bot"])
        groups = {}
        for P, closed, g, cut in glyphs:
            polys = [clip_rect(q, x0, B["top"], x1, B["bot"]) for q in _stroke(P, closed, _W, cut, quads=True)]
            polys = [q for q in polys if q is not None and _area(q) > 0.05]
            if polys:
                groups.setdefault(g, []).append((P, closed, polys))
        for g, items in groups.items():
            col = cyan if r.random() < B["cyan"] else white
            for P, closed, polys in items:
                col.extend(polys)
                if any(not B["inside"](p) for p in np.vstack(polys)):
                    # runs on past the band's end: a black outline so it sits on the grey graffiti like the reference
                    for q in (_stroke(P, True) if closed else _segments(P)):
                        c = clip_rect(_hull_outline(q, _G * 0.8), x0, B["top"], x1, B["bot"])
                        if c is not None:
                            backing.append(c)
    allc = white + cyan
    specks = _specks(r, allc, _D["specks"]["white_per_u2"] * 0.8, 0.28, 0.85)
    _BAND = dict(white=white, cyan=cyan, backing=backing, specks=specks)
    return _BAND


def _segments(P):
    """One mitred quad per side of an open stroke (for growing its outline side by side)."""
    L, R = _miters(P, _W / 2, False)
    return [np.array([L[i], L[i + 1], R[i + 1], R[i]]) for i in range(len(P) - 1)]


@el(81, "Grey graffiti with white and cyan bands", NA, "panel", colors=_C81, role="m", mirror=False, z=1,
    texture=[["es-tx-d081-graffiti", 1.0, 1.0, "#1b1b1b"], ["es-tx-d081-specks", 1.0, 1.0, "#020202"]])
def _(k):
    for P in _band_art()["backing"]:
        k.poly(P)


@el("081w", "White graffiti in the bands", NA, "panel", role="b", mirror=False, z=2)
def _(k):
    for P in _band_art()["white"]:
        k.poly(P)


@el("081c", "Cyan graffiti in the bands", NA, "panel", role="a", mirror=False, z=3)
def _(k):
    for P in _band_art()["cyan"]:
        k.poly(P)


@el("081s", "Black distress specks on the bands", NA, "panel", role="m", mirror=False, z=4)
def _(k):
    for P in _band_art()["specks"]:
        k.poly(P)
