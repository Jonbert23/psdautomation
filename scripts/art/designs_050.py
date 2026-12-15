"""Design 50: pale grey grunge print: light grey vertical stripes in three diagonal bands, a large brush-stroke swirl,
white tribal bands at the bottom left, outlined tri-blade tiles in five clusters, small outlined shards and a thin ring
(reference "esport template/images/070_662099582751098664.jpg", 1060 x 1523 px; mapped by x*100/1060,
y*125/1523). Asymmetric (mirror=False). Scratch scripts: scratchpad d050/v2/.

Measured on the reference's pixels (the "bd" logo and "SPONSOR" lettering masked out):
  greys    histogram peaks: base #f3f3f3, light strokes #e8e8e8, swirl #dbdbdb, stripes #d7d7d7, stripe ends #e2e2e2,
           dark strokes #d0d0d0, lines #c5c5c5 / #c8c8c8.
  stripes  vertical bars 70 px wide on a 111 px pitch, found as long vertical runs (grey mask opened with a
           91 x 1 px kernel). Every end is cut at slope 1 px/px and carries a 24 px lighter extension (#e2e2e2).
           Upper band: left edges 633 + 111k (k 0-3), from the top to y = x - 581. Middle band: 558 + 111k (k 0-4)
           from y = x - 212 down to measured per-bar ends, and a short bar at 447 behind the lettering. Lower
           band: 484 + 111k (k 0-4) from y = x + 523 to measured ends / the hem.
  swirl    centre (44, 74) units, fitted from the image gradients (each edge's normal points at the centre).
           The grunge itself is generated, not copied: seeded brush strokes on elliptical orbits round that centre
           (aspect 0.66, tilt -12 deg), solid or dry-brush (bristle strokes), tapering tails, added greedily until
           each 25-unit cell reaches the reference's measured coverage of that grey (stripes and text excluded):
           light 0.14, swirl 0.19, dark 0.06 of the panel.
  tribal   bottom left: generated white bands on the same orbits with cross bars, barbs and curled ends, outlined,
           over broad dark strokes.
  tiles    ONE tri-blade outline, 3-fold symmetric (12 vertices: radii 1.63 / 3.81 / 4.71 / 3.92 units at
           0 / 14.4 / 18.8 / 47.4 deg per arm, from the 3-fold model fitted to the averaged outline of 16
           reference tiles), stroke 0.39 units; repeated on a hex lattice (pitch 9.37 units, a1 at 2.4 deg, the
           turned copy at (a1 + a2) / 3, from the measured tile lattice), in five seeded clusters grown at the
           reference's cluster areas with its tile counts; a seeded third of the tiles filled.
  ring     thin ellipse centre (63.2, 52.5), radii 25.9 x 22.6 units, drawn as two arcs.
"""
import numpy as np

from elements import *  # noqa: F401,F403

_C50 = ["#f3f3f3", "#d7d7d7", "#c5c5c5", "#4d4d4d"]
_PX = np.array([100 / 1060, 125 / 1523])

# ───────── stripes ─────────
_BARS = [  # (left edge px, mid top c, mid bottom c): the cuts are y = x + c in px; None = past the panel edge
    *[(x, None, -581) for x in (633, 744, 855, 966)],
    (447, 97, 230), (558, -212, 253), (669, -212, 292), (780, -212, 272), (891, -212, 256), (1002, -212, 215),
    (484, 523, 817), (595, 523, None), (706, 523, None), (817, 523, None), (928, 523, None),
]
_EXT = 24  # px of lighter grey past each end


def _bar(xl, ct, cb, ext):
    x0, x1 = xl, xl + 70
    top = (lambda x: -40) if ct is None else (lambda x: x + ct - ext)
    bot = (lambda x: 1563) if cb is None else (lambda x: x + cb + ext)
    P = np.array([(x0, top(x0)), (x1, top(x1)), (x1, bot(x1)), (x0, bot(x0))], float) * _PX
    return P


@el("050b", "Stripe ends", SP, "panel", role="#e2e2e2", mirror=False, z=2)
def _(k):
    for b in _BARS:
        k.poly(_bar(*b, _EXT))


@el("050c", "Grey vertical stripes", SP, "panel", role="a", mirror=False, z=3)
def _(k):
    for b in _BARS:
        k.poly(_bar(*b, 0))


# ───────── swirl grunge: seeded brush strokes on orbits round the measured centre ─────────
_C0 = np.array([44.0, 74.0])
_ASP, _TILT = 0.66, np.radians(-12)


def _epos(R, th):
    x, y = R * np.cos(th), R * _ASP * np.sin(th)
    c, s = np.cos(_TILT), np.sin(_TILT)
    return np.c_[_C0[0] + x * c - y * s, _C0[1] + x * s + y * c]


def _inv(p):
    d = np.asarray(p, float) - _C0
    c, s = np.cos(-_TILT), np.sin(-_TILT)
    x, y = d[0] * c - d[1] * s, d[0] * s + d[1] * c
    return np.hypot(x, y / _ASP), np.arctan2(y / _ASP, x)


def _nrm(C):
    d = np.gradient(C, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-12
    return np.c_[-d[:, 1], d[:, 0]]


def _rib(C, lw, rw):
    N = _nrm(C)
    return np.vstack([C + N * np.asarray(lw)[:, None], (C - N * np.asarray(rw)[:, None])[::-1]])


def _arc(R, th0, sweep, drift=0.0):
    n = max(24, int(abs(sweep) * R / 0.4))  # short sides (under 1.2 units), so the path is fitted as curves
    t = np.linspace(0, 1, n)
    return _epos(R * (1 + drift * t), th0 + sweep * t), t


def _stroke(R, th0, sweep, w, drift=0.0, head=0.12, tail=0.7):
    """A brush stroke along an orbit: a quick blunt head, a long tapering tail."""
    C, t = _arc(R, th0, sweep, drift)
    hw = w / 2 * np.minimum(1, t / head) ** 0.5 * (1 - t) ** tail + 0.03
    return _rib(C, hw, hw)


def _dry(rng, R, th0, sweep, w, drift, k):
    """A dry-brush stroke: k bristle strokes across its width, each starting and stopping on its own."""
    out = []
    for j in range(k):
        o = (j + 0.5) / k - 0.5
        a, b = rng.uniform(0, 0.25), rng.uniform(0.55, 1.0)
        out.append(_stroke(R + o * w * 1.1, th0 + a * sweep, (b - a) * sweep, w / k * rng.uniform(0.6, 1.3), drift,
                           head=0.05, tail=rng.uniform(0.5, 1.2)))
    return out


def _maker(sw_rng, w_rng, dr, p_dry, k_rng, wd, tail):
    def make(rng, R, th):
        sw = rng.uniform(*sw_rng) * (60 / max(R, 20)) ** 0.5 * rng.choice([-1, 1])
        w = min(rng.uniform(*w_rng), 0.3 * R)  # narrow near the centre
        d = rng.uniform(-dr, dr)
        if rng.random() < p_dry:
            return _dry(rng, R, th - sw / 2, sw, w * wd, d, int(rng.integers(*k_rng)))
        return [_stroke(R, th - sw / 2, sw, w, d, tail=rng.uniform(*tail))]
    return make


# measured coverage of each grey per 12.5-unit cell (rows top to bottom), stripes and lettering left out
_T_LIGHT = [[0.51, 0.37, 0.41, 0.36, 0.07, 0.02, 0.0, 0.02], [0.33, 0.41, 0.49, 0.44, 0.34, 0.03, 0.03, 0.03], [0.13, 0.45, 0.48, 0.37, 0.06, 0.14, 0.09, 0.06], [0.11, 0.05, 0.24, 0.44, 0.29, 0.05, 0.07, 0.07], [0.16, 0.13, 0.16, 0.06, 0.17, 0.07, 0.05, 0.04], [0.04, 0.06, 0.09, 0.04, 0.07, 0.05, 0.01, 0.05], [0.06, 0.07, 0.07, 0.12, 0.07, 0.06, 0.04, 0.06], [0.04, 0.04, 0.04, 0.07, 0.11, 0.09, 0.1, 0.03], [0.03, 0.02, 0.03, 0.18, 0.23, 0.14, 0.04, 0.05], [0.02, 0.03, 0.02, 0.02, 0.17, 0.5, 0.04, 0.05]]
_T_MID = [[0.02, 0.02, 0.01, 0.01, 0.01, 0.02, 0.0, 0.0], [0.08, 0.02, 0.02, 0.03, 0.05, 0.0, 0.01, 0.0], [0.26, 0.07, 0.01, 0.03, 0.02, 0.02, 0.02, 0.01], [0.16, 0.5, 0.26, 0.05, 0.02, 0.02, 0.02, 0.02], [0.04, 0.22, 0.35, 0.09, 0.09, 0.04, 0.01, 0.03], [0.59, 0.54, 0.37, 0.09, 0.35, 0.17, 0.03, 0.02], [0.26, 0.44, 0.29, 0.36, 0.42, 0.31, 0.02, 0.03], [0.22, 0.45, 0.57, 0.52, 0.44, 0.2, 0.04, 0.03], [0.26, 0.33, 0.48, 0.49, 0.51, 0.25, 0.07, 0.02], [0.32, 0.38, 0.34, 0.15, 0.13, 0.12, 0.45, 0.38]]
_T_DARK = [[0.04, 0.06, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0], [0.14, 0.06, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0], [0.08, 0.03, 0.0, 0.0, 0.01, 0.03, 0.01, 0.02], [0.08, 0.01, 0.05, 0.0, 0.0, 0.06, 0.12, 0.18], [0.16, 0.11, 0.06, 0.1, 0.03, 0.03, 0.01, 0.11], [0.06, 0.0, 0.04, 0.0, 0.03, 0.0, 0.01, 0.0], [0.22, 0.07, 0.01, 0.03, 0.02, 0.0, 0.1, 0.17], [0.19, 0.11, 0.01, 0.0, 0.01, 0.02, 0.04, 0.07], [0.16, 0.14, 0.16, 0.07, 0.05, 0.03, 0.0, 0.04], [0.13, 0.17, 0.26, 0.27, 0.23, 0.04, 0.06, 0.04]]



def _gridval(G, x, y):
    G = np.asarray(G, float)
    gx, gy = np.clip(x / 12.5 - 0.5, 0, 7), np.clip(y / 12.5 - 0.5, 0, 9)
    i0, j0 = int(gx), int(gy)
    i1, j1 = min(i0 + 1, 7), min(j0 + 1, 9)
    fx, fy = gx - i0, gy - j0
    return (G[j0, i0] * (1 - fx) + G[j0, i1] * fx) * (1 - fy) + (G[j1, i0] * (1 - fx) + G[j1, i1] * fx) * fy


def _fill(rng, target, make, max_strokes, gain=1.0, tries=40000):
    """Seeded, greedy: add strokes whose middle lands where this grey is still short of its measured coverage.
    gain < 1 allows for strokes spilling into neighbouring cells and for the greys drawn over this one."""
    import cv2
    mask = np.zeros((250, 200), np.uint8)
    out = []
    for _ in range(tries):
        if len(out) >= max_strokes:
            break
        p = np.array([rng.uniform(-2, 102), rng.uniform(-2, 127)])
        j, i = int(np.clip(p[1] // 12.5, 0, 9)), int(np.clip(p[0] // 12.5, 0, 7))
        need = gain * _gridval(target, *p) - mask[j * 25:(j + 1) * 25, i * 25:(i + 1) * 25].mean()
        if need <= 0.01 or rng.random() > need * 4:
            continue
        R, th = _inv(p)
        if not 8 <= R <= 140:
            continue
        polys = make(rng, R, th)
        for P in polys:
            cv2.fillPoly(mask, [np.round(P * 2 * 16).astype(np.int32)], 1, cv2.LINE_8, shift=4)
        out.append(polys)
    return [P for g in out for P in g]


def _fleck(rng, p, ang, L, w):
    d = np.array([np.cos(ang), np.sin(ang)])
    nv = np.array([-d[1], d[0]])
    sk = rng.uniform(-0.3, 0.3) * L
    return np.array([p - d * L / 2 - nv * w / 2, p + d * L / 2 - nv * w / 2 + d * sk * 0.3,
                     p + d * L / 2 + nv * w / 2, p - d * L / 2 + nv * w / 2 - d * sk * 0.3])


def _flecks(rng, clumps):
    """Seeded clumps of small dash flecks, leaning like the reference's (about -55 deg)."""
    out = []
    for cx, cy, sx, sy, n in clumps:
        for _ in range(n):
            p = np.array([rng.normal(cx, sx), rng.normal(cy, sy)])
            out.append(_fleck(rng, p, np.radians(rng.normal(-55, 10)), rng.uniform(0.5, 1.6), rng.uniform(0.18, 0.4)))
    return out


# ───────── tribal bands (bottom left) ─────────
def _tribal(rng):
    back, white = [], []
    for R, a0, sw, w in ((34, 1.9, 1.9, 7.0), (42, 1.75, 2.1, 8.0), (50, 1.65, 2.15, 8.0), (58, 1.6, 2.1, 8.0), (66, 1.6, 1.9, 7.0)):
        C, t = _arc(R, a0, sw, rng.uniform(-0.03, 0.03))
        hw = w / 2 * np.minimum(1, np.minimum(t, 1 - t) / 0.06) ** 0.5 + 0.05
        back.append(_rib(C, hw, hw))
    for R, a0, sw in ((37, 1.85, 1.95), (45, 1.7, 2.15), (53, 1.62, 2.2), (61, 1.6, 2.1)):
        w = rng.uniform(2.2, 2.8)
        C, t = _arc(R, a0, sw)
        hw = w / 2 * np.minimum(1, t / 0.05) ** 0.4 * (1 - t) ** 0.35 + 0.05
        white.append(_rib(C, hw, hw))
        tip = C[-1]
        # a curled end
        cc = _epos(R - 2.2, a0 + sw)[0]
        a = np.arctan2(tip[1] - cc[1], tip[0] - cc[0])
        ts = np.linspace(0, 1.4 * np.pi, 40)
        Ch = cc + np.c_[np.cos(a + ts), np.sin(a + ts)] * (2.2 * (1 - 0.45 * ts / ts[-1]))[:, None]
        hh = 0.55 * (1 - ts / ts[-1]) + 0.08
        white.append(_rib(Ch, hh, hh))
        # barbs off the outer edge, leaning along the band
        N = _nrm(C)
        for s in np.sort(rng.uniform(0.1, 0.85, int(rng.integers(2, 5)))):
            i = int(s * (len(C) - 1))
            d = C[min(i + 1, len(C) - 1)] - C[max(i - 1, 0)]
            d /= np.linalg.norm(d)
            base = C[i] + N[i] * hw[i] * 0.6
            L = rng.uniform(1.6, 3.2)
            white.append(np.array([base - d * 0.7, base + N[i] * L + d * L * 0.6, base + d * 0.7]))
    # cross bars between neighbouring bands
    for R0, R1 in ((37, 45), (45, 53), (53, 61)):
        for th in rng.uniform(1.9, 3.6, int(rng.integers(3, 5))):
            p0, p1 = _epos(R0, th)[0], _epos(R1, th + rng.uniform(-0.04, 0.04))[0]
            white.append(_rib(np.linspace(p0, p1, 12), np.full(12, 0.5), np.full(12, 0.5)))
    outline = [np.asarray(P) for P in white]
    return back, white, outline


# ───────── tri-blade tiles ─────────
_TR = [(1.54, 0.0), (3.60, 14.4), (4.45, 18.8), (3.71, 47.4)]  # (radius units, angle offset deg) per arm
_TH = -159.1
_A1 = 9.37 * np.array([np.cos(np.radians(2.8)), np.sin(np.radians(2.8))])
_A2 = 9.37 * np.array([np.cos(np.radians(62.8)), np.sin(np.radians(62.8))])
_OFF = (_A1 + _A2) / 3


def _tile(c, turned):
    th0 = _TH + (180 if turned else 0)
    V = [(r * np.cos(np.radians(th0 + k * 120 + p)), r * np.sin(np.radians(th0 + k * 120 + p))) for k in range(3) for r, p in _TR]
    return np.array(V) + c


def _clusters(rng):
    """Five seeded clusters grown over the lattice: (centre, tile count, x spread bias)."""
    tiles = []
    for (cx, cy), n in (((9, 12), 10), ((12, 49), 10), ((84, 44), 14), ((88, 88), 13), ((61, 114), 16)):
        o = np.array([cx, cy]) + rng.uniform(-3, 3, 2)
        sites = {(0, 0, 0)}
        frontier = [(0, 0, 0)]
        while len(sites) < n:
            i, j, t = frontier[rng.integers(len(frontier))]
            nb = [(i, j, 1 - t)] + ([(i - 1, j, 1), (i, j - 1, 1)] if t == 0 else [(i + 1, j, 0), (i, j + 1, 0)])
            cand = nb[rng.integers(len(nb))]
            pos = o + cand[0] * _A1 + cand[1] * _A2 + cand[2] * _OFF
            if cand in sites or abs(pos[1] - cy) > 9 or not (-4 < pos[0] < 104 and -4 < pos[1] < 129):
                continue
            sites.add(cand)
            frontier.append(cand)
        for i, j, t in sorted(sites):
            tiles.append((o + i * _A1 + j * _A2 + t * _OFF, t))
    return tiles


def _closed(P):
    return np.vstack([P, P[:1]])


def _offset(P, d):
    """The polygon's sides moved d to their left, meeting at mitred corners (capped at 3 d)."""
    n = len(P)
    E = np.roll(P, -1, 0) - P
    E /= np.linalg.norm(E, axis=1, keepdims=True)
    N = np.c_[-E[:, 1], E[:, 0]]
    out = []
    for i in range(n):
        n0, n1 = N[i - 1], N[i]
        b = n0 + n1
        b /= np.linalg.norm(b)
        m = d / max(np.dot(b, n1), 1 / 3)
        out.append(P[i] + b * m)
    return np.array(out)


def _ring(P, w):
    """A closed outline w wide as ONE polygon: the outer edge, a zero-width bridge, the inner edge run back."""
    P = np.asarray(P, float)
    if 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]) < 0:
        P = P[::-1]
    A, B = _offset(P, -w / 2), _offset(P, w / 2)  # one is outside, one inside
    return np.vstack([A, A[:1], B[:1], B[::-1]])


def _build():
    rng = np.random.default_rng(50)
    L = {}
    L["light"] = _fill(rng, _T_LIGHT, _maker((0.5, 1.4), (2.5, 6.5), 0.35, 0.2, (2, 4), 1.3, (0.6, 1.4)), 60, 0.6)
    L["mid"] = _fill(rng, _T_MID, _maker((0.4, 1.2), (2.0, 5.5), 0.3, 0.3, (2, 4), 1.4, (0.6, 1.4)), 95, 0.5)
    L["dark"] = _fill(rng, _T_DARK, _maker((0.3, 0.9), (0.8, 2.6), 0.25, 0.3, (2, 4), 1.6, (0.7, 1.4)), 55, 0.5)
    L["mid"] += _flecks(rng, [(62, 22, 7, 6, 30), (74, 34, 5, 4, 15), (33, 80, 9, 4, 22), (48, 100, 8, 4, 18), (14, 30, 6, 6, 10)])
    L["dark"] += _flecks(rng, [(66, 28, 8, 7, 12), (40, 92, 10, 5, 12)])
    back, white, outline = _tribal(rng)
    L["mid"] += back
    L["white"], L["outline"] = white, outline
    tiles = _clusters(rng)
    fill = rng.random(len(tiles))
    L["tfill_l"] = [_tile(c, t) for (c, t), f in zip(tiles, fill) if f < 0.2]
    L["tfill_m"] = [_tile(c, t) for (c, t), f in zip(tiles, fill) if 0.2 <= f < 0.33]
    L["tiles"] = [_tile(c, t) for c, t in tiles]
    # small outlined shards near the clusters
    L["shards"] = []
    for cx, cy in ((10, 30), (31, 50), (60, 33), (82, 60), (36, 99), (22, 28), (90, 108)):
        p = np.array([cx, cy]) + rng.uniform(-2, 2, 2)
        a = np.radians(rng.uniform(-70, -30))
        d, nv = np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)])
        L_, W_ = rng.uniform(1.6, 2.6), rng.uniform(0.7, 1.1)
        L["shards"].append(np.array([p, p + d * L_, p + d * (L_ + 0.4) + nv * W_, p + nv * W_ * 1.2 - d * 0.3]))
    return L


_L = _build()


def _polys(*names):
    def draw(k):
        for n in names:
            for P in _L[n]:
                k.poly(P)
    return draw


el(50, "Pale grey grunge with stripes and tri-blades", SH, "panel", colors=_C50, role="#e8e8e8", mirror=False, z=1,
   texture=["none", 0, 0])(_polys("light"))
el("050d", "Swirl strokes and flecks", SH, "panel", role="#dbdbdb", mirror=False, z=4)(_polys("mid"))
el("050e", "Dark swirl strokes", SH, "panel", role="#d0d0d0", mirror=False, z=5)(_polys("dark"))


@el("050f", "Tribal band outlines", SH, "panel", role="#c8c8c8", mirror=False, z=6)
def _(k):
    for P in _L["outline"]:
        k.line(_closed(P), 0.45)


el("050g", "White tribal bands", SH, "panel", role="m", mirror=False, z=7)(_polys("white"))
el("050h", "Light tile fills", SH, "panel", role="#e8e8e8", mirror=False, z=8)(_polys("tfill_l"))
el("050i", "Grey tile fills", SH, "panel", role="#dbdbdb", mirror=False, z=8)(_polys("tfill_m"))


@el("050z", "Tri-blade tile outlines, shards and ring", SH, "panel", role="b", mirror=False, z=9)
def _(k):
    for P in _L["tiles"] + _L["shards"]:
        k.poly(_ring(P, 0.40))
    c, rx, ry = np.array([63.2, 52.5]), 25.9, 22.6
    for a0, a1 in ((-100, 62), (150, 212)):
        t = np.radians(np.linspace(a0, a1, 120))
        k.line(c + np.c_[rx * np.cos(t), ry * np.sin(t)], 0.18)
