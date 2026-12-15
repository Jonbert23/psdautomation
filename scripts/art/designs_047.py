"""Design 47: white house-shaped body with a light grey angular graffiti print, a black yoke with grey gradient
hexagon outlines, a broken black centre bar and two thin black side stripes
(reference "esport template/images/064_1030057746037982284.jpg", 1173 x 1600 px).

Frame mirrored about x 586.0 px (stripe edges agree to 0.05 px); the hexagons and the graffiti are asymmetric
(mirror=False). Every number is measured on the reference's pixels and mapped to panel units by x*100/1173,
y*125/1600. Scratch scripts: scratchpad d047/.
  roof      sub-pixel black->light crossings on 220 columns per side, one straight line each (worst residual
            0.69 px): y = -0.21 + 0.64367 |x - 586| px, apex at (586.07, -0.21) px.
  bars      column crossings on 166 rows: thin stripes x 453.87-477.44 and 694.57-718.11, centre bar
            523.57-648.44 px (sd <= 0.08 px); all three broken between y 400.56 and 736.92 px (sd <= 0.09 px).
  hexagons  9 pointy-top hexagon rings, fitted jointly to the grey stroke mask in the yoke (shared size, slope and
            stroke, one centre each; Powell, IoU 0.974): half width 101.39 px, centre-to-vertex 116.59 px, side
            slope 0.57, stroke 21.61 px (perpendicular). Each ring's grey is a least-squares plane
            v = c0 + gx dx + gy dy over its eroded stroke pixels (light at top right, dark at bottom left); drawn as
            4-level bands cut across that gradient, clipped to the yoke.
  graffiti  a texture, so NOT fitted: own seeded marks generated below (angular shards, blades, chevron bands,
            white slivers / hatch / streaks, grey zigzags, sawtooth strips, hatch blocks and arrows), matched to the
            reference's grey #cccccc, mark sizes, angle spread and per-row-band coverage (52% overall).
  fit       frame at the reference's pixels (render 16 px/unit): black IoU 0.970, hex stroke 0.956, hex grey mean
            difference 4.8 levels. Not drawn: the faint grey house outline running on across the black (a mock-up
            line).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d047.json")) as _f:
    _D = json.load(_f)
_W, _H = _D["W"], _D["H"]
_SC = np.array([100 / _W, 125 / _H])
_CX = 586.0  # the frame's axis, px (panel x 50 when mirrored: the half-widths below are measured from it)
_C47 = ["#ffffff", "#000000", "#cccccc", "#000000"]


def _u(P):
    return np.asarray(P, float) * _SC


def _ux(dx):
    """A distance from the frame's axis (px) as a panel x on the left side."""
    return 50 - dx * _SC[0]


# ───────── frame ─────────
_ROOF0, _ROOFS = -0.21, 0.64367  # roof y = -0.21 + 0.64367 |x - 586| px


def _roof_y(dx):
    return (_ROOF0 + _ROOFS * dx) * _SC[1]


_YB0, _YB1 = 400.56 * _SC[1], 736.92 * _SC[1]


@el(47, "Black hex yoke with grey graffiti and bars", PA, "panel", colors=_C47, role="a", mirror=False, z=5,
    texture=["none", 0, 0])
def _(k):
    # the yoke: everything above the two roof lines (run on 2 units past the panel)
    k.poly([[-2, -2], [102, -2], [102, _roof_y(_CX + 2 * _W / 100) ], [50, _roof_y(0)], [-2, _roof_y(_CX + 2 * _W / 100)]])


@el("047b", "Black centre bar", PA, "panel", role="a", mirror=False, z=8)
def _(k):
    x0, x1 = _ux(586.0 - 523.57), 100 - _ux(586.0 - 523.57)  # half width 62.43 px (648.44 - 586.0 = 62.44)
    k.poly([[x0, -2], [x1, -2], [x1, _YB0], [x0, _YB0]])
    k.poly([[x0, _YB1], [x1, _YB1], [x1, 127], [x0, 127]])


@el("047c", "Black side stripes", PA, "panel", role="a", mirror=True, z=8)
def _(k):
    xo = _ux((586.0 - 453.87 + 718.11 - 586.0) / 2)
    xi = _ux((586.0 - 477.44 + 694.57 - 586.0) / 2)
    k.poly([[xo, -2], [xi, -2], [xi, _YB0], [xo, _YB0]])
    k.poly([[xo, _YB1], [xi, _YB1], [xi, 127], [xo, 127]])


# ───────── hexagons ─────────

def _clip(P, n, c):
    """Keep the part of convex polygon P where n.p <= c (Sutherland-Hodgman, one half-plane)."""
    out = []
    f = lambda p: c - p @ n  # noqa: E731
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = f(p), f(q)
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out) if len(out) >= 3 else None


def _hexpoly(cx, cy, A, B, s):
    return np.array([[cx, cy - B], [cx + A, cy - B + A * s], [cx + A, cy + B - A * s], [cx, cy + B],
                     [cx - A, cy + B - A * s], [cx - A, cy - B + A * s]])


_HX = _D["hex"]
_STEP = 4.0  # grey levels per band
_LEVELS = np.arange(40, 160, _STEP)


def _hex_bands():
    """{band index: [px polygons]}: each ring side as a trapezoid, cut into bands of its own grey plane and
    clipped to the yoke (above the left roof line, or above the right one and not the left)."""
    A, B, s, t = _HX["A"], _HX["B"], _HX["s"], _HX["t"]
    out = {}
    nL = np.array([_ROOFS, 1.0])   # left roof:  y + 0.64367 x <= ROOF0 + 0.64367*586  (above the line)
    cL = _ROOF0 + _ROOFS * _CX
    nR = np.array([-_ROOFS, 1.0])  # right roof: y - 0.64367 x <= ROOF0 - 0.64367*586
    cR = _ROOF0 - _ROOFS * _CX
    for cx, cy, c0, gx, gy in _HX["cells"]:
        o = _hexpoly(cx, cy, A, B, s)
        i = _hexpoly(cx, cy, A - t, B - t * np.sqrt(1 + s * s), s)
        g = np.array([gx, gy])
        base = c0 - g @ np.array([cx, cy])  # v(p) = base + g.p
        for j in range(6):
            Q = np.array([o[j], o[(j + 1) % 6], i[(j + 1) % 6], i[j]])
            for b, L in enumerate(_LEVELS):
                lo = -np.inf if b == 0 else L
                hi = np.inf if b == len(_LEVELS) - 1 else L + _STEP
                P = Q
                if np.isfinite(hi):
                    P = _clip(P, g, hi - base)
                if P is not None and np.isfinite(lo):
                    P = _clip(P, -g, base - lo)
                if P is None:
                    continue
                PL = _clip(P, nL, cL)
                if PL is not None:
                    out.setdefault(b, []).append(PL)
                PR = _clip(P, nR, cR)
                if PR is not None:
                    PR = _clip(PR, -nL, -cL)
                    if PR is not None:
                        out.setdefault(b, []).append(PR)
    return out


_BANDS = _hex_bands()


def _grey(b):
    v = int(round(min(255, _LEVELS[b] + _STEP / 2)))
    return "#%02x%02x%02x" % (v, v, v)


def _hex_piece(b):
    def draw(k):
        for P in _BANDS[b]:
            k.poly(_u(P))
    return draw


for _b in sorted(_BANDS):
    el(f"047h{_b:02d}", f"Hex outline grey {_grey(_b)}", PA, "panel", role=_grey(_b), mirror=False, z=9)(_hex_piece(_b))


# ───────── graffiti (own generated marks, seeded) ─────────
# The reference's grey graffiti is a texture, so it is NOT fitted: these marks are generated here from a fixed
# seed, matching what was measured on the reference (body area below the roof, outside the bars, 4 px/unit):
#   colour    #cccccc on white
#   coverage  52% grey overall; per 12.5-unit row band (top to bottom) _ROW_COVER below
#   angles    edge directions are spread over all angles with mild peaks at 110-140 deg (y down): _ANG_HIST
#   sizes     big shards 15-45 units long; grey bands/white cuts typically 1.2-3 units across (half-width
#             percentiles 0.6 / 1.6 / 2.6 units); hatch lines ~0.4 units on a ~1.25-unit pitch; chevron stacks
#             ~4-5.5 units wide at ~2-unit pitch
# Layers: 047g big grey shards and chevron bands, 047w white cuts (slivers, hatch, chevrons) over them, 047i small
# grey marks on the white (zigzags, sawtooth strips, hatch blocks, arrows).
import cv2  # noqa: E402

_ANG_HIST = np.array([3.9, 4.4, 3.8, 4.3, 4.6, 6.3, 5.8, 3.9, 6.8, 7.2, 4.2, 9.9, 4.7, 9.6, 7.3, 3.5, 4.8, 5.2])
_ROW_COVER = np.array([0.50, 0.50, 0.56, 0.43, 0.59, 0.58, 0.44, 0.50, 0.62, 0.45])
_GR = 4  # coverage raster, px per unit


def _dirs(a):
    return np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)])


def _stroke(P, w):
    """Even-width band along polyline P with exact mitres (bends kept under ~120 deg, so the mitres stay short)."""
    P = np.asarray(P, float)
    d = np.diff(P, axis=0)
    d /= np.hypot(*d.T)[:, None]
    n = np.stack([-d[:, 1], d[:, 0]], 1)
    off = np.empty_like(P)
    off[0], off[-1] = n[0], n[-1]
    for j in range(1, len(P) - 1):
        m = n[j - 1] + n[j]
        m /= np.hypot(*m)
        off[j] = m / (m @ n[j])
    off *= w / 2
    return np.vstack([P + off, (P - off)[::-1]])


class _Gen:
    def __init__(self, seed):
        self.r = np.random.default_rng(seed)
        ys, xs = (np.mgrid[0:125 * _GR, 0:100 * _GR] + 0.5) / _GR
        yroof = (_ROOF0 + _ROOFS * np.abs(xs * _W / 100 - _CX)) * _SC[1]
        dx = np.abs(xs - 50) * _W / 100
        bars = ((dx < 62.44) | ((dx > 108.0) & (dx < 132.2))) & ~((ys > _YB0) & (ys < _YB1))
        self.body = (ys > yroof) & ~bars
        self.row = np.minimum((ys // 12.5).astype(int), 9)
        self.cell = self.row * 4 + np.minimum((xs // 25).astype(int), 3)  # 4 columns x 10 rows
        self.G1 = np.zeros(self.body.shape, np.uint8)  # big grey
        self.Wc = np.zeros_like(self.G1)               # white cuts
        self.G3 = np.zeros_like(self.G1)               # small grey marks
        self.g, self.w, self.i = [], [], []

    def ang(self):
        b = self.r.choice(18, p=_ANG_HIST / _ANG_HIST.sum())
        return np.radians(b * 10 + self.r.random() * 10)

    def _put(self, lst, M, P):
        P = np.asarray(P, float)
        lst.append(P)
        cv2.fillPoly(M, [np.round(P * _GR * 16).astype(np.int32)], 1, cv2.LINE_8, shift=4)

    def cover(self):
        g = ((self.G1 & ~self.Wc) | self.G3).astype(bool)
        return np.array([g[self.body & (self.row == i)].mean() for i in range(10)])

    def pick(self, M, want):
        """A random point in the body where mask M is `want` (falls back to anywhere)."""
        ok = np.flatnonzero((M.ravel() == want) & self.body.ravel())
        j = self.r.choice(ok)
        y, x = divmod(j, M.shape[1])
        return np.array([x, y], float) / _GR

    # big grey pieces
    def shard(self, c):
        r, a = self.r, self.ang()
        u, n = _dirs(a)
        t = r.random()
        if t < 0.4:  # long sharp triangle, base a little skewed
            L, B = r.uniform(14, 44), r.uniform(3.5, 11)
            P = [c + u * L * 0.6, c - u * L * (0.4 + r.uniform(-0.1, 0.1)) + n * B / 2,
                 c - u * L * (0.4 + r.uniform(-0.1, 0.1)) - n * B / 2]
        elif t < 0.55:  # irregular four-sided shard
            S = r.uniform(5, 13)
            th = a + np.array([0, 1.4, 3.1, 4.6]) + r.uniform(-0.35, 0.35, 4)
            rad = S * r.uniform(0.55, 1.0, 4)
            P = c + np.stack([np.cos(th) * rad, np.sin(th) * rad], 1)
        else:  # blade: long band with angle-cut ends
            L, w = r.uniform(18, 50), r.uniform(1.4, 4.5)
            e0, e1 = r.uniform(-1, 1, 2) * w * 1.2
            P = [c - u * (L / 2 + e0) + n * w / 2, c + u * (L / 2 - e1) + n * w / 2,
                 c + u * (L / 2 + e1) - n * w / 2, c - u * (L / 2 - e0) - n * w / 2]
        self._put(self.g, self.G1, P)

    def chevron_band(self, c):
        r, a = self.r, self.ang()
        u, n = _dirs(a)
        L, w, p = r.uniform(10, 18), r.uniform(4.0, 5.6), r.uniform(1.9, 2.4)
        self._put(self.g, self.G1, [c - u * L / 2 + n * w / 2, c + u * L / 2 + n * w / 2,
                                    c + u * L / 2 - n * w / 2, c - u * L / 2 - n * w / 2])
        lw, d = r.uniform(0.75, 1.0), w * 0.32
        for s in np.arange(-L / 2 + p, L / 2 - 0.4, p):
            q = c + u * s
            self._put(self.w, self.Wc, _stroke([q - u * d + n * w * 0.36, q, q - u * d - n * w * 0.36], lw))

    # white cuts over grey
    def sliver(self, c):
        r, a = self.r, self.ang()
        u, n = _dirs(a)
        L, B = r.uniform(14, 42), r.uniform(0.8, 2.4)
        self._put(self.w, self.Wc, [c + u * L / 2, c - u * L / 2 + n * B / 2, c - u * L / 2 - n * B / 2])

    def hatch(self, c, lst, M):
        r, a = self.r, self.ang()
        u, n = _dirs(a)
        Lb, Wb = r.uniform(5, 12), r.uniform(3.5, 9)
        p, lw = r.uniform(1.1, 1.4), r.uniform(0.32, 0.48)
        sk = r.uniform(-0.5, 0.5)  # slanted block end
        for s in np.arange(-Wb / 2, Wb / 2, p):
            l0 = -Lb / 2 + sk * s + r.uniform(0, 1.2)
            l1 = Lb / 2 + sk * s - r.uniform(0, 1.2)
            q = c + n * s
            self._put(lst, M, [q + u * l0 + n * lw / 2, q + u * l1 + n * lw / 2, q + u * l1 - n * lw / 2, q + u * l0 - n * lw / 2])

    def streaks(self, c):
        """A few long parallel white lines with staggered ends, cut through the grey."""
        r, a = self.r, self.ang()
        u, n = _dirs(a)
        m, p, lw, L = r.integers(3, 7), r.uniform(0.7, 1.2), r.uniform(0.3, 0.55), r.uniform(10, 26)
        for j in range(m):
            q = c + n * (j - m / 2) * p + u * r.uniform(-2, 2)
            l = L * r.uniform(0.6, 1.0)
            self._put(self.w, self.Wc, [q - u * l / 2 + n * lw / 2, q + u * l / 2 + n * lw / 2,
                                        q + u * l / 2 - n * lw / 2, q - u * l / 2 - n * lw / 2])

    # small grey marks on white
    def zigzag(self, c):
        r, a = self.r, self.ang()
        u, n = _dirs(a)
        s, A, k = r.uniform(1.8, 3.4), 0.0, r.integers(4, 9)
        A = s * r.uniform(0.35, 0.7)
        pts = [c + u * (i * s - k * s / 2) + n * (A if i % 2 else -A) for i in range(k + 1)]
        self._put(self.i, self.G3, _stroke(pts, r.uniform(0.7, 1.3)))

    def saw(self, c):
        r, a = self.r, self.ang()
        u, n = _dirs(a)
        L, sw, th, p = r.uniform(9, 22), r.uniform(1.0, 1.8), r.uniform(1.1, 2.0), r.uniform(1.6, 2.6)
        m = int(L // p)
        L = m * p
        b0 = c - u * L / 2
        top = []
        for i in range(m):
            top += [b0 + u * (i * p) + n * sw, b0 + u * (i * p + p * 0.85) + n * (sw + th)]
        P = [b0, b0 + u * L, b0 + u * L + n * sw] + top[::-1]
        self._put(self.i, self.G3, P)

    def arrow(self, c):
        r, a = self.r, self.ang()
        u, n = _dirs(a)
        L, w, hw, hl = r.uniform(4, 9), r.uniform(0.8, 1.4), r.uniform(2.6, 4.0), r.uniform(2.4, 3.6)
        b = c - u * (L + hl) / 2
        P = [b + n * w / 2, b + u * L + n * w / 2, b + u * L + n * hw / 2, b + u * (L + hl),
             b + u * L - n * hw / 2, b + u * L - n * w / 2, b - n * w / 2]
        self._put(self.i, self.G3, P)


def _graffiti_once(seed, kr):
    G = _Gen(seed)
    r = G.r
    # chevron bands first (a few), then big shards, greedily, into the row bands that are short of grey
    for _ in range(9):
        G.chevron_band(G.pick(G.G1, 0))
    # (each row band's target is applied to each of its four column cells, so the grey spreads evenly)
    tgt = np.repeat(_ROW_COVER * kr, 4)
    cells = [G.body & (G.cell == i) for i in range(40)]
    live = np.array([m.sum() > 40 for m in cells])
    for _ in range(600):
        cov = np.array([G.G1[m].mean() if l else 1.0 for m, l in zip(cells, live)])
        gap = np.where(live, tgt - cov, -1)
        if gap.max() <= 0.0:
            break
        i = int(np.argmax(gap))
        ok = np.flatnonzero(cells[i].ravel() & (G.G1.ravel() == 0))
        y, x = divmod(int(r.choice(ok)), G.G1.shape[1])
        G.shard(np.array([x, y], float) / _GR)
    for _ in range(45):
        G.sliver(G.pick(G.G1, 1))
    for _ in range(14):
        G.hatch(G.pick(G.G1, 1), G.w, G.Wc)
    for _ in range(8):
        G.streaks(G.pick(G.G1, 1))
    for _ in range(10):
        G.hatch(G.pick(G.G1, 0), G.i, G.G3)
    for _ in range(10):
        G.zigzag(G.pick(G.G1, 0))
    for _ in range(10):
        G.saw(G.pick(G.G1, 0))
    for _ in range(8):
        G.arrow(G.pick(G.G1, 0))
    return G


def _graffiti(seed=4707, rounds=8):
    """Generate, then re-generate with each row band's shard target scaled by how far the finished texture
    (after the white cuts and small marks) missed the measured coverage; keep the closest round."""
    kr = np.full(10, 0.95)
    best = None
    for _ in range(rounds):
        G = _graffiti_once(seed, kr)
        c = G.cover()
        err = np.abs(c - _ROW_COVER).max()
        if best is None or err < best[0]:
            best = (err, G)
        kr = kr * (_ROW_COVER / np.maximum(c, 0.05))
    return best[1]


_GG = _graffiti()


@el("047g", "Grey graffiti shards", SH, "panel", role="b", mirror=False, z=1)
def _(k):
    for P in _GG.g:
        k.poly(P)


@el("047w", "White cuts in the graffiti", SH, "panel", role="m", mirror=False, z=2)
def _(k):
    for P in _GG.w:
        k.poly(P)


@el("047i", "Grey graffiti marks", SH, "panel", role="b", mirror=False, z=3)
def _(k):
    for P in _GG.i:
        k.poly(P)
