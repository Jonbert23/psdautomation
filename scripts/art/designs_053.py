"""Design 53: a white shield framed in black with orange gradient corners and black maze side panels (reference
074_1004795366872484320.jpg, 3041 x 4096 px). No lettering or logos in the reference. Mirrored about x 50 except the
light-grey maze and the grunge, which are asymmetric in the reference.

Every edge is a least-squares line through sub-pixel crossings on the full-size image (rms 0.003-0.03 units; scratch
d053/m1..m6.py, numbers in ref_data/d053.json). Fades are linear ramps measured on the pixels and drawn as one
shared family of 12 orange opacity steps (+ a solid piece): each step is a fitted region cut by a straight line.
  frame     body edge: top 10.25 deg from the apex 50/5.5, then 125.9/57.1/108.9/100.5 deg sides (the lower right
            side is two lines meeting at y 59.3), lower band to the panel edge; outer band edges parallel lines
  fades     top corner orange (#ff6600) to white across x 8.0 -> 21.7; panel orange to white down y 33 -> 56;
            frame strips (0.72 wide) y 59.5 -> 70.4 and 55.0 -> 67.6; shoulder rim a linear field
            (G = 613.6 - 17.98x + 16.85y, rms 6.7 levels); spike black -> orange down y 67.55 -> 76.5; blade
            orange -> black along it x 10.7 -> 20.5; hem corner black -> orange 79.1 -> 85.4 (tilted 0.103),
            hard edge at 15.8 deg, then orange -> black (iso-lines slope -0.6, 15.95 units)
  fan       16 tapered lines, slope 0.392, 0.875 apart, widths 0.84 -> 0.18 (quadratic fit), tips 38.0 -> 20.1,
            orange darkening 6.68% per line (measured on each line)
  mazes     one averaged cell each (pixels folded on the lattice that maximises sharpness): three nested
            diagonal-vertical-diagonal strokes per cell. Black panels: lattice (0.696, 2.456), (3.073, 1.303),
            strokes 0.193 wide at 74.2/23.0 deg (IoU 0.88 against the averaged cell). Light grey (#cdcdcd):
            lattice (5.096, 0), (2.548, 2.304), strokes 0.25 wide at 90/138 deg (IoU 0.92), drawn as a seamless
            tile 9 x 10 cells (45.97 units: the lattice moved by 0.2% to close the tile); its strength ramps
            from 0 at y 8 to full at 37 and back to 0 at 46.5 (white opacity steps over it)
  stripes   translucent grey (7.06% black) bands, slope 0.3918, gaps 2.1244 apart (vertically) whose widths grow
            w = -2.3598 + 0.0102x + 0.0509y (rms 0.03); mirrored, so the two sets cross darker in the middle
  grunge    my own seeded shards (not the reference's marks): its tones (black ramping in from light grey over
            y 63 -> 84, a light grey layer y 72 -> 96), coverage, mark sizes (log-normal, ~0.15 square units
            median), streaky vertical/diagonal mix, and the chevron of clear bands in the hem (5.9 apart)
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import GE, T, pat

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d053.json")) as _f:
    _D = json.load(_f)
with open(os.path.join(_DATA, "d053maze.json")) as _f:
    _M = json.load(_f)

_C53 = ["#ffffff", "#ff6600", "#000000", "#000000"]
_A = lambda k: np.array(_D[k], float)  # noqa: E731


# ───────── geometry helpers ─────────

def _hp(P, n, c):
    """Keep the part of polygon P with n . p >= c (Sutherland-Hodgman against one half-plane)."""
    P = np.asarray(P, float)
    out = []
    m = len(P)
    for i in range(m):
        p, q = P[i], P[(i + 1) % m]
        fp, fq = p @ n - c, q @ n - c
        if fp >= 0:
            out.append(p)
        if (fp >= 0) != (fq >= 0):
            out.append(p + (q - p) * (fp / (fp - fq)))
    return np.array(out) if len(out) >= 3 else None


def _side(line, keep_pt):
    """Half-plane of a fitted line (point, direction) that contains keep_pt, as (n, c)."""
    c, d = (np.array(v, float) for v in line)
    n = np.array([-d[1], d[0]])
    if (np.asarray(keep_pt) - c) @ n < 0:
        n = -n
    return n, float(n @ c)


def _clip(P, *hps):
    for n, c in hps:
        if P is None:
            return None
        P = _hp(P, n, c)
    return P


def _rect(x0, y0, x1, y1):
    return np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], float)


def _band(P, w):
    """Even band of width w along polyline P, mitred joints, flat ends exactly at the end points."""
    P = np.asarray(P, float)
    d = np.diff(P, axis=0)
    d /= np.hypot(*d.T)[:, None]
    n = np.c_[-d[:, 1], d[:, 0]]
    off = np.empty_like(P)
    off[0], off[-1] = n[0] * w / 2, n[-1] * w / 2
    for j in range(1, len(P) - 1):
        m = n[j - 1] + n[j]
        m /= np.hypot(*m)
        off[j] = m * (w / 2) / (m @ n[j])
    return np.vstack([P + off, (P - off)[::-1]])


_SH = np.stack(np.meshgrid(np.arange(-5, 6) * 0.01, np.arange(-5, 6) * 0.01), -1).reshape(-1, 2)


def _grid_band(P, w, q=0.1):
    """The band of _band moved by under half a grid step (q: the 0.1 precision the paths are written at, in
    this drawing's units) so that, once its corners are rounded to the grid, every side keeps the measured width
    as closely as possible (thin maze strokes would otherwise come out unevenly wide). Returns rounded points."""
    B = _band(P, w)
    m = len(P)
    best, bq = None, None
    for d in _SH * (q / 0.1):
        Q = np.round((B + d) / q) * q
        err = 0.0
        for i in range(m - 1):
            a, b = Q[i], Q[i + 1]
            c, e = Q[2 * m - 1 - i], Q[2 * m - 2 - i]
            t = b - a
            L = np.hypot(*t)
            if L < 1e-9:
                err = 9
                break
            n = np.array([-t[1], t[0]]) / L
            err = max(err, abs(abs((c - a) @ n) - w), abs(abs((e - a) @ n) - w))
        if best is None or err < best:
            best, bq = err, Q
    return bq


# ───────── fade families: cumulative opacity steps shared by every fade of one colour ─────────

class _Family:
    """N steps: step k covers the part of a fade region past cut k and carries the opacity that makes band k
    reach (k + 0.5) / N; the region past the fade's end gets the solid piece. One set of pieces per colour."""

    def __init__(self, n):
        self.n = n
        self.steps = [[] for _ in range(n)]
        self.solid = []
        A = [(k + 0.5) / n for k in range(n)]
        self.op = [A[0]] + [1 - (1 - A[k]) / (1 - A[k - 1]) for k in range(1, n)]

    def fade(self, regions, p0, p1):
        """Alpha 0 at p0 rising linearly to 1 at p1 (measured along p0 -> p1), over each region."""
        p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
        u = p1 - p0
        L = np.hypot(*u)
        u /= L
        for R in regions:
            for k in range(self.n):
                Q = _hp(R, u, u @ p0 + L * k / self.n)
                if Q is not None:
                    self.steps[k].append(Q)
            Q = _hp(R, u, u @ p0 + L)
            if Q is not None:
                self.solid.append(Q)

    def levels(self, polys, alphas):
        """Whole shapes at their own alpha (rounded to the nearest step), e.g. the fan lines."""
        for P, a in zip(polys, alphas):
            if a >= 1 - 0.5 / self.n:
                self.solid.append(P)
                continue
            kk = int(np.clip(np.round(a * self.n - 0.5), 0, self.n - 1))
            for k in range(kk + 1):
                self.steps[k].append(P)

    def register(self, tag, label, role, z, mirror):
        for k in range(self.n):
            def mk(polys):
                def f(k_):
                    for Q in polys:
                        k_.poly(Q)
                return f
            el(f"053{tag}{k:02d}", f"{label} step", PA, "panel", role=role, mirror=mirror, z=z + k * 0.001,
               opacity=round(float(self.op[k]), 4))(mk(self.steps[k]))

        @el(f"053{tag}S", f"{label} solid", PA, "panel", role=role, mirror=mirror, z=z + self.n * 0.001)
        def _(k_):
            for Q in self.solid:
                k_.poly(Q)


_OR = _Family(16)   # orange over white or black (mirrored pieces)
_WH = _Family(6)    # white over the light-grey maze (full width)

# body half-planes (keep the shield side)
_BL1 = _side(_D["bl1"], (20, 20))
_BL2 = _side(_D["bl2"], (20, 30))

# --- white base: top corner + shoulder (horizontal fade) and the maze panel (vertical fade)
_WB = _A("white_base")
_OR.fade([_hp(_WB, np.array([0, -1.0]), -30.0)], (21.7, 0), (8.0, 0))
_OR.fade([_hp(_WB, np.array([0, 1.0]), 30.0)], (0, 56.0), (0, 33.0))
# shoulder rim: G = 613.6 - 17.98 x + 16.85 y; alpha (255 - G) / 153
_g = np.array([17.98, -16.85])
_gl = np.hypot(*_g)
_gu = _g / _gl
_q = np.array([30.0, 4.0])
_Gq = 613.6 - 17.98 * _q[0] + 16.85 * _q[1]
_OR.fade([_A("strip_r"), _A("strip_b")], _q - _gu * (255 - _Gq) / _gl, _q + _gu * (_Gq - 102) / _gl)
# frame strips beside the maze panel
_OR.fade([_A("side_strip")], (0, 70.4), (0, 59.5))
_OR.fade([_A("left_strip")], (0, 67.6), (0, 55.0))
# spike (black base) turning orange downwards
_OR.fade([_A("spike")], (0, 67.55), (0, 76.5))
# blade core: orange at its root fading to black along the blade
_ax = np.array(_D["blade_axis"][0], float)
_core = _clip(_A("blade_core"), _BL1)
_OR.fade([_core], np.array([20.5, 0]) + _ax * 0, np.array([20.5, 0]) - _ax * ((20.5 - 10.7) / _ax[0]))
# hem corner: black -> orange (tilted ramp), hard edge, then orange -> black
_bo_c, _bo_d = (np.array(v, float) for v in _D["BO"])
_bo_n = np.array([-_bo_d[1], _bo_d[0]])
if _bo_n[1] > 0:
    _bo_n = -_bo_n  # points up (above the edge)
_FLD = _A("field")
_above = _hp(_FLD, _bo_n, _bo_n @ _bo_c)
_below = _hp(_FLD, -_bo_n, -(_bo_n @ _bo_c))
_tn = np.array([-0.103, 1.0]) / np.hypot(-0.103, 1.0)
_OR.fade([_above], (0.5, 79.09), np.array([0.5, 79.09]) + _tn * 6.3 * np.cos(np.arctan(0.103)))
_bn = -np.array([0.6, 1.0]) / np.hypot(0.6, 1.0)
_OR.fade([_below], (0.5, 115.29), np.array([0.5, 115.29]) + _bn * 15.95)
# fan lines: each line one tone (orange darkened 6.68% per line), clipped to the shield
_FAN = [_clip(np.array(P, float), _BL1, _BL2) for P in _D["fan"]]
_OR.levels([P for P in _FAN if P is not None], [a for P, a in zip(_FAN, _D["fan_alpha"]) if P is not None])

# --- light-grey maze strength: 0 at y 8, full at 37, 0 again at 46.5 (white steps over it), white below
_WH.fade([_rect(-0.6, 3.0, 100.6, 37.0)], (0, 37.0), (0, 8.0))
_WH.fade([_rect(-0.6, 37.0, 100.6, 46.5)], (0, 37.0), (0, 46.5))
_WH.solid.append(_rect(-0.6, 46.5, 100.6, 125.6))


# ───────── the light-grey maze tile ─────────

_TS = 45.97                       # tile: 9 cells across, 10 rows of (2 v2 - v1) down
_GV1 = np.array([_TS / 9, 0.0])
_GV2 = np.array([_TS / 18, _TS / 20])


@pat("d053-maze", "Stepped maze lines", GE, "maze zigzag stepped diagonal vertical lines labyrinth esports", scale=round(_TS / 100, 5))
def _():
    """The averaged grey cell's three strokes (diagonal, vertical, diagonal; 0.25 units wide) on the lattice,
    each placed once in the tile by its centre (the app puts tile (0, 0) on the panel centre)."""
    k = T()
    o = np.array([50.0, 62.5])
    for s in _M["grey"]["strokes"]:
        P = np.array(s["pts"], float)
        cen = _band(P, s["w"]).mean(0)
        for i in range(-60, 61):
            for j in range(-10, 60):
                off = i * _GV1 + j * _GV2
                c = cen + off - o
                if 0 <= c[0] < _TS and 0 <= c[1] < _TS:
                    k.poly(_grid_band((P + off - o) / _TS * 100, s["w"] / _TS * 100))
    return k


# ───────── pieces ─────────

@el(53, "Black-framed shield with orange maze panels", PA, "panel", colors=_C53, role="b", mirror=True, z=6,
    texture=["es-tx-d053-maze", round(_TS / 100, 5), 1.0, "#cdcdcd"])
def _(k):
    k.poly(_A("black_top"))
    k.poly(_A("black_low"))


_WH.register("w", "Maze fade", "m", 2.0, False)


@el("053m", "White corner, shoulder, panel and hem stripe", PA, "panel", role="m", mirror=True, z=7)
def _(k):
    k.poly(_WB)
    k.poly(_A("white_stripe"))


@el("053k", "Orange bracket and blade", BL, "panel", role="a", mirror=True, z=5)
def _(k):
    for Q in _D["bracket"]:
        k.poly(Q)
    k.poly(_A("blade_outer"))


@el("053c", "Black blade core, fan lines and spike", BL, "panel", role="b", mirror=True, z=5.5)
def _(k):
    k.poly(_A("blade_core"))
    for P in _D["fan"]:
        k.poly(P)
    k.poly(_A("spike"))


@el("053a", "Orange hem stripe", PA, "panel", role="a", mirror=True, z=7.5)
def _(k):
    k.poly(_A("orange_stripe"))


# black maze in the side panels: the averaged cell's strokes tiled on the lattice, clipped to the panel's maze area
def _maze_region_hps():
    R = _A("maze_region")
    cen = R.mean(0)
    hps = []
    for i in range(len(R)):
        p, q = R[i], R[(i + 1) % len(R)]
        hps.append(_side((p.tolist(), (q - p).tolist()), cen))
    return R, hps


@el("053z", "Black maze side panels", MA, "panel", role="b", mirror=True, z=8)
def _(k):
    R, hps = _maze_region_hps()
    v1, v2 = (np.array(_M["black"][q], float) for q in ("v1", "v2"))
    lo, hi = R.min(0) - 4, R.max(0) + 4
    B = np.array([v1, v2]).T
    Bi = np.linalg.inv(B)
    cs = np.array([[lo[0], lo[1]], [hi[0], lo[1]], [lo[0], hi[1]], [hi[0], hi[1]]])
    ij = (Bi @ cs.T).T
    strokes = [(np.array(s["pts"], float), s["w"]) for s in _M["black"]["strokes"]]
    for i in range(int(ij[:, 0].min()) - 2, int(ij[:, 0].max()) + 3):
        for j in range(int(ij[:, 1].min()) - 2, int(ij[:, 1].max()) + 3):
            off = i * v1 + j * v2
            for P, w in strokes:
                Q = _band(P + off, w)
                if Q[:, 0].max() < lo[0] or Q[:, 0].min() > hi[0] or Q[:, 1].max() < lo[1] or Q[:, 1].min() > hi[1]:
                    continue
                Q = _grid_band(P + off, w)
                if Q[:, 0].max() < lo[0] or Q[:, 0].min() > hi[0] or Q[:, 1].max() < lo[1] or Q[:, 1].min() > hi[1]:
                    continue
                Q = _clip(Q, *hps)
                if Q is not None and abs(np.dot(Q[:, 0], np.roll(Q[:, 1], 1)) - np.dot(Q[:, 1], np.roll(Q[:, 0], 1))) > 2e-3:
                    k.poly(Q)


_OR.register("o", "Orange fade", "a", 9.0, True)


@el("053t", "Black shoulder outline and hem line", PA, "panel", role="b", mirror=True, z=10)
def _(k):
    k.poly(_A("outline"))
    k.poly(_A("kline"))


@el("053v", "White hem line", PA, "panel", role="m", mirror=True, z=11)
def _(k):
    k.poly(_A("wline"))


@el("053y", "Gold hem line", PA, "panel", role="#cd9932", mirror=True, z=11.1)
def _(k):
    k.poly(_A("gline"))


# ───────── translucent grey stripes (one set; the mirrored copy crosses it) ─────────

def _stripe_bands():
    s, y0, P = 0.3918, 45.5311, 2.1244
    x0, x1 = -0.6, 100.6
    top = lambda x: 42.35 + s * (x - 22)  # noqa: E731

    def gap(k, x):
        yc = y0 + P * k + s * (x - 22)
        w = max(0.0, -2.3598 + 0.0102 * x + 0.0509 * yc)
        return yc - w / 2, yc + w / 2

    out = []
    for k in range(-2, 24):
        # band between gap k (above) and gap k + 1 (below); the topmost band starts at the family's top line
        xs = np.linspace(x0, x1, 201)
        upper = np.array([max(gap(k, x)[1], top(x)) for x in xs])
        lower = np.array([gap(k + 1, x)[0] for x in xs])
        ok = lower - upper > 0.01
        if not ok.any():
            continue
        # edges are straight between the few kinks (where a gap opens or the top line takes over): keep only
        # the points where the slope changes, so every straight run is written as one line
        def corners(ys):
            keep = [0]
            for i in range(1, len(xs) - 1):
                if abs((ys[i + 1] - ys[i]) - (ys[i] - ys[i - 1])) > 1e-7:
                    keep.append(i)
            keep.append(len(xs) - 1)
            return keep
        idx = np.nonzero(ok)[0]
        a, b = idx.min(), idx.max()
        sel_u = [i for i in corners(upper) if a <= i <= b]
        sel_l = [i for i in corners(lower) if a <= i <= b]
        for i in (a, b):
            if i not in sel_u:
                sel_u.append(i)
            if i not in sel_l:
                sel_l.append(i)
        sel_u.sort()
        sel_l.sort()
        poly = [(xs[i], upper[i]) for i in sel_u] + [(xs[i], lower[i]) for i in sel_l[::-1]]
        out.append(np.array(poly))
    return out


@el("053s", "Translucent grey crossing stripes", MA, "panel", role="#000000", mirror=True, z=3, opacity=0.0706)
def _(k):
    for Q in _stripe_bands():
        Q = _hp(Q, np.array([0, -1.0]), -125.6)
        if Q is not None:
            k.poly(Q)


# ───────── grunge: my own seeded shards ─────────

def _shard(r, cx, cy, area, vertical_bias):
    """One angular chip: 4-6 corners spread round it at jittered angles and radii (now and then a notch), stretched about 2:1
    along an axis that is mostly upright, flat or diagonal, scaled to the given area."""
    m = int(r.integers(4, 7))
    ang = np.sort((np.arange(m) + r.uniform(-0.3, 0.3, m)) * 2 * np.pi / m + r.uniform(0, 2 * np.pi))
    rad = r.uniform(0.7, 1.0, m)
    rad[r.random(m) < 0.12] *= 0.55
    pts = np.c_[np.cos(ang) * rad, np.sin(ang) * rad]
    asp = np.exp(r.normal(0.6, 0.4))
    pts *= [np.sqrt(asp), 1 / np.sqrt(asp)]
    a0 = 0.5 * abs(np.dot(pts[:, 0], np.roll(pts[:, 1], 1)) - np.dot(pts[:, 1], np.roll(pts[:, 0], 1)))
    pts *= np.sqrt(area / max(a0, 1e-9))
    q = r.random()
    if q < vertical_bias:
        th = np.pi / 2
    elif q < vertical_bias + 0.3:
        th = 0.0
    elif q < vertical_bias + 0.55:
        th = np.pi / 4 * r.choice([1, 3])
    else:
        th = r.uniform(0, np.pi)
    c, s_ = np.cos(th), np.sin(th)
    return pts @ np.array([[c, s_], [-s_, c]]) + [cx, cy]


def _chevron_clear(x, y):
    """Clear diagonal bands of the hem (a chevron about x 57, 5.9 apart), opening from y 88 to full at y 100."""
    if y < 88:
        return False
    s = -0.67 * abs(x - 57.0) + 0.74 * y
    f = (s / 5.9 + 0.35) % 1.0
    return f < 0.46 * min(1.0, (y - 88) / 12)


def _rectmark(r, cx, cy, w, h):
    """An axis-aligned bar with one or two corners chamfered (the reference's marks are mostly square-cut)."""
    pts = np.array([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]])
    out = []
    for i in range(4):
        if r.random() < 0.3:
            p, a_, b_ = pts[i], pts[i - 1], pts[(i + 1) % 4]
            f = r.uniform(0.25, 0.7)
            out += [p + (a_ - p) * f / 2, p + (b_ - p) * f / 2]
        else:
            out.append(pts[i])
    return np.array(out) + [cx, cy]


def _grunge():
    """Streaky glitch grunge: columns of upright bars (2.0-2.8 apart), rows of flat bars and scattered shards,
    with the measured coverage profile; the hem's chevron bands are kept clear."""
    r = np.random.default_rng(5303)
    dark, light = [], []

    def dens(y):  # dark coverage weight
        return float(np.clip((y - 63) / 4, 0, 1))

    def put(lst, y, Q):
        if Q[:, 0].min() > 4 and Q[:, 0].max() < 96:
            lst.append((y, Q))
    x = 6.0
    while x < 94:
        x += r.uniform(1.8, 2.9)
        y = r.uniform(63, 66)
        while y < 125.5:
            run = r.uniform(1.0, 5.5)
            if r.random() < 0.5:
                yy = y
                w = r.uniform(0.3, 0.8)
                while yy < y + run:
                    h = r.uniform(0.5, 2.6)
                    cx = x + r.normal(0, 0.12)
                    if r.random() < dens(yy) and not _chevron_clear(cx, yy + h / 2):
                        if r.random() < 0.5:
                            put(dark, yy, _rectmark(r, cx, yy + h / 2, w * r.uniform(0.7, 1.2), h))
                        else:
                            put(dark, yy, _shard(r, cx, yy + h / 2, w * h, 1.0))
                    elif 72 < yy < 96 and r.random() < 0.5:
                        light.append(_rectmark(r, cx, yy + h / 2, w, h))
                    yy += h + r.uniform(0.08, 0.5)
            y += run + r.uniform(0.5, 3.0)
    # flat bars in loose rows
    for _ in range(230):
        y = r.uniform(63, 125.5)
        x = r.uniform(5, 95)
        w, h = r.uniform(0.6, 2.8), r.uniform(0.2, 0.6)
        if r.random() < dens(y) * 0.9 and not _chevron_clear(x, y):
            put(dark, y, _rectmark(r, x, y, w, h))
        elif 72 < y < 96:
            light.append(_rectmark(r, x, y, w, h))
    # big angular shards (they carry most of the ink, as in the reference)
    for _ in range(470):
        x, y = r.uniform(5, 95), r.uniform(66, 125.5)
        area = float(np.clip(np.exp(r.normal(np.log(0.8), 0.6)), 0.2, 3.5))
        hem = y > 96
        if r.random() < (0.85 if hem else 0.3) and not _chevron_clear(x, y):
            put(dark, y, _shard(r, x, y, area, 0.3))
        elif 70 < y < 96 and r.random() < 0.8:
            light.append(_shard(r, x, y, area * 1.2, 0.3))
    # the hem: more chips between the clear bands, thickening towards the bottom
    for _ in range(480):
        x, y = r.uniform(5, 95), r.uniform(100, 125.5)
        area = float(np.clip(np.exp(r.normal(np.log(0.6), 0.6)), 0.15, 2.5))
        if r.random() < 0.4 + 0.6 * (y - 100) / 25.5 and not _chevron_clear(x, y):
            put(dark, y, _shard(r, x, y, area, 0.3))
    # scattered shards and specks
    for _ in range(0):
        x, y = r.uniform(5, 95), r.uniform(63, 125.5)
        area = float(np.clip(np.exp(r.normal(np.log(0.12), 0.9)), 0.04, 1.6))
        if r.random() < dens(y) * 0.8 and not _chevron_clear(x, y):
            put(dark, y, _shard(r, x, y, area, 0.3))
    return dark, light


_DARK, _LIGHT = _grunge()
# the dark layer comes in from light grey: each mark takes the tone of its height (black opacity ramp 63 -> 84)
_TONES = [(63, 70, 0.25), (70, 76, 0.45), (76, 81, 0.65), (81, 200, 1.0)]
for _i, (_y0, _y1, _op) in enumerate(_TONES):
    def _mkd(y0, y1):
        def f(k):
            for y, Q in _DARK:
                if y0 <= y < y1:
                    k.poly(Q)
        return f
    el(f"053d{_i}", "Grunge shards", MA, "panel", role="#1c1c1c", mirror=False,
       z=2.5 + _i * 0.01, opacity=_op if _op < 1 else None)(_mkd(_y0, _y1))


@el("053l", "Light grey grunge shards", MA, "panel", role="#000000", mirror=False, z=3.5, opacity=0.3)
def _(k):
    for Q in _LIGHT:
        k.poly(Q)
