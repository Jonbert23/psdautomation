"""Design 105: blue fanged yoke over black wave lines, a blue-to-black gradient shield between black mounds, blue
loops and grey crescents on the sides, a grey zigzag across the chest, black shards over the gradient.

Reference 170_649644315046977796.jpg (2868 x 4097 px), mirrored about the centre (left/right mask IoU 0.99 blue,
0.98 grey). Measured on the reference's pixels, in panel units (x*100/W, y*125/H):
  colours   base black #0c020a, blue #0f99f2, grey #868284, wave lines #130d1b
  yoke      straight-sided: fit_shapes (corners at line intersections): edge from the side (y 30.69) to a fang tip
            (18.34, 33.86), notch (9.04, 28.12), needle tip (~43.4, 14.0), notch (23.66, 28.39), centre (50, 19.90)
  waves     one wavy curve repeated every 2.0513 units down (line centres y = 39.411 + 2.0513 n + f(x)), f fitted
            with a smoothing spline (14 knots, max error 0.10 units) to the line centres of 716 columns; lines are
            0.79 units thick (26 px). Full strength down to y 71.8, then fading over the gradient (gone by ~77.5)
  gradient  y only: blue over black, alpha = (y - 71.6) / 48.7 (linear fit of rows, G and B channels agree);
            drawn as 20 nested opacity steps (the reference is itself finely banded)
  mounds    black: upper edge one cubic Bezier from the side (0, 73.95) to the cusp (27.2, 105.85), lower edge a
            circle (centre 15.84, 147.89, r 43.55, rms 0.08 units) to the bottom tip (50, 120.88)
  zigzag    grey stroke, straight sides (fit_shapes), squared end at x 25
  loops     two rings, each between an outer and an inner fitted ellipse (conic fits to 370-515 edge points each,
            rms 0.01 units); the rings cross, so the crossing corners are exact
  crescents each inside one fitted ellipse and outside another (rms 0.015-0.03 units): tips exactly sharp
  shards    TEXTURE: my own seeded black shards across the gradient (density 0.075 per square unit, areas
            log-normal, median 0.37, p90 2.1 square units, as measured from 188 marks); not the reference's marks.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d105.json")) as _f:
    _D = json.load(_f)

_C105 = ["#0c020a", "#0f99f2", "#868284", "#ffffff"]
_TOP = 72.3          # where the gradient band starts and the wave lines stop being full strength
_G0, _G1 = 71.6, 120.3  # gradient alpha 0 -> 1


def _outline(r):
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / 0.25)))
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
    return np.array(pts)


def _isect(p, q, r, s):
    p, q, r, s = (np.asarray(v, float) for v in (p, q, r, s))
    d1, d2 = q - p, s - r
    t = np.linalg.solve(np.array([d1, -d2]).T, r - p)[0]
    return p + d1 * t


def _half_clip(P, n, c, keep_above):
    out = []
    f = (lambda p: p @ n - c) if keep_above else (lambda p: c - p @ n)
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


# ── yoke ──
def _yoke():
    a, b = np.array([3.048, 31.22]), np.array([18.339, 33.857])
    left = a + (b - a) * (-1 - a[0]) / (b - a)[0]
    tip2 = _isect([9.036, 28.119], [42.961, 14.128], [42.977, 14.385], [23.664, 28.393])
    return [[-1, -1], [50.5, -1], [50.5, 19.902], [50, 19.902], [23.664, 28.393], tip2, [9.036, 28.119], b, left]


@el(105, "Blue fangs over black waves and loops", BL, "panel", colors=_C105, role="a", mirror=True, z=10,
    texture=["none", 0, 0])
def _(k):
    k.poly(_yoke())


# ── wave lines ──
_WX = np.array(_D["wave"]["x"])
_WY = np.array(_D["wave"]["y"])
_P, _Y0, _LW = _D["wave"]["P"], _D["wave"]["y0"], _D["wave"]["w"]


def _wave_ribbon(n, x0=-1.0, x1=101.0):
    xs = np.linspace(x0, x1, int((x1 - x0) / 0.5) + 1)
    yc = _Y0 + n * _P + np.interp(xs, _WX, _WY)
    return np.vstack([np.c_[xs, yc - _LW / 2], np.c_[xs, yc + _LW / 2][::-1]])


def _waves_in(k, ya, yb):
    """The wave lines between heights ya and yb, cut exactly along those heights (quads clipped one by one where a
    line crosses a cut, whole ribbons elsewhere)."""
    up = np.array([0.0, 1.0])
    for n in range(-25, 30):
        R = _wave_ribbon(n)
        lo, hi = R[:, 1].min(), R[:, 1].max()
        if hi <= ya or lo >= yb:
            continue
        if lo >= ya and hi <= yb:
            k.poly(R)
            continue
        # the ribbon's top and bottom edges are piecewise linear on the grid xs; the clipped piece is bounded by
        # u = max(ya, top) and l = min(yb, bottom); add every point where a bound switches so the cut is exact
        xs = np.linspace(-1, 101, 205)
        yc = _Y0 + n * _P + np.interp(xs, _WX, _WY)
        top, bot = yc - _LW / 2, yc + _LW / 2
        extra = []
        for f in (top - ya, top - yb, bot - ya, bot - yb):
            s_ = np.where(np.sign(f[:-1]) * np.sign(f[1:]) < 0)[0]
            extra.extend(xs[s_] + (xs[s_ + 1] - xs[s_]) * f[s_] / (f[s_] - f[s_ + 1]))
        X = np.unique(np.r_[xs, extra])
        u = np.maximum(ya, np.interp(X, xs, top))
        lo_ = np.minimum(yb, np.interp(X, xs, bot))
        ok = lo_ - u > 1e-6
        i = 0
        while i < len(X):
            if not ok[i]:
                i += 1
                continue
            j = i
            while j + 1 < len(X) and ok[j + 1]:
                j += 1
            a, b = max(i - 1, 0), min(j + 1, len(X) - 1)  # the touching points where the piece closes
            Xi = X[a:b + 1]
            k.poly(np.vstack([np.c_[Xi, u[a:b + 1]], np.c_[Xi, lo_[a:b + 1]][::-1]]))
            i = j + 1


@el("105w", "Black wave lines", BL, "panel", role="#130d1b", mirror=False, z=1)
def _(k):
    _waves_in(k, 10.0, _TOP)


for _i, (_ya, _yb, _op) in enumerate([(_TOP, 73.5, 0.7), (73.5, 75.5, 0.4), (75.5, 77.5, 0.15)]):
    el(f"105w{_i + 1}", "Wave lines fading into the gradient", BL, "panel", role="#130d1b", mirror=False, z=3,
       opacity=_op)(lambda k, a=_ya, b=_yb: _waves_in(k, a, b))


# ── gradient: blue over black at alpha (y - 71.6) / 48.7, as 20 nested opacity steps (each layer one rectangle
# from its step down to the hem, so every band edge belongs to one layer only) ──
_NL = 20


def _step_y(j):
    """Where the colour reaches level j / _NL (the band edge half-way between levels)."""
    return _G0 + (_G1 - _G0) * (j - 0.5) / _NL


for _j in range(1, _NL + 1):
    _op = 1.0 if _j == _NL else 1 - (1 - _j / _NL) / (1 - (_j - 1) / _NL)
    el(f"105g{_j:02d}", "Blue gradient shield", BL, "panel", role="a", mirror=False, z=2, opacity=None if _j == _NL else round(_op, 4))(
        lambda k, y=max(_step_y(_j), _TOP): k.poly([[-1, y], [101, y], [101, 126], [-1, 126]]))


# ── black mounds ──
def _mound():
    m = _D["mound"]
    c = np.array(m["up"])
    t = np.linspace(0, 1, 160)[:, None]
    B = (1 - t) ** 3 * c[0] + 3 * (1 - t) ** 2 * t * c[1] + 3 * (1 - t) * t ** 2 * c[2] + t ** 3 * c[3]
    cx, cy, r = m["circ"]
    a0 = np.arctan2(c[3][1] - cy, c[3][0] - cx)
    a1 = np.arctan2(-np.sqrt(r * r - (50 - cx) ** 2), 50 - cx)
    A = np.linspace(a0, a1, 120)
    arc = np.c_[cx + r * np.cos(A), cy + r * np.sin(A)]
    d0 = (c[1] - c[0]) / np.linalg.norm(c[1] - c[0])
    start = c[0] - d0 / d0[0] * 1.0
    return np.vstack([[[-1, 126]], [start], B, arc[1:], [[50.5, arc[-1][1]], [50.5, 126]]])


@el("105m", "Black mounds", PA, "panel", role="m", mirror=True, z=5)
def _(k):
    k.poly(_mound())


def _in_poly(p, V):
    x, y = p
    inside = False
    for i in range(len(V)):
        (x1, y1), (x2, y2) = V[i - 1], V[i]
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            inside = not inside
    return inside


# ── shards (procedural texture) ──
@el("105s", "Black shards over the gradient", SH, "panel", role="m", mirror=False, z=4)
def _(k):
    r = np.random.default_rng(105)
    M = _mound()
    Mr = M * [-1, 1] + [100, 0]

    def ok(x, y):
        return y > 72.6 and not _in_poly((x, y), M) and not _in_poly((x, y), Mr)
    placed = 0
    tries = 0
    while placed < 190 and tries < 20000:
        tries += 1
        x, y = r.uniform(8, 92), r.uniform(72.6, 118)
        if not ok(x, y):
            continue
        area = float(np.clip(np.exp(np.log(0.37) + 1.36 * r.standard_normal()), 0.12, 3.0))
        nv = int(r.integers(4, 8))
        ang = np.sort(r.uniform(0, 2 * np.pi, nv))
        rad = r.uniform(0.55, 1.0, nv)
        if r.random() < 0.35:  # one long torn point
            rad[r.integers(nv)] *= r.uniform(1.4, 1.9)
        V = np.c_[np.cos(ang) * rad, np.sin(ang) * rad]
        # torn-paper edges: each side bowed as a quadratic curve, corners stay sharp
        P = []
        for i in range(nv):
            a_, b_ = V[i], V[(i + 1) % nv]
            nrm = np.array([b_[1] - a_[1], a_[0] - b_[0]])
            ctl = (a_ + b_) / 2 + nrm * r.uniform(-0.15, 0.35)
            for t_ in np.linspace(0, 1, 6, endpoint=False):
                P.append((1 - t_) ** 2 * a_ + 2 * (1 - t_) * t_ * ctl + t_ ** 2 * b_)
        P = np.array(P)
        P[:, 0] *= r.uniform(1.0, 1.8)
        th = r.uniform(0, np.pi)
        P = P @ np.array([[np.cos(th), np.sin(th)], [-np.sin(th), np.cos(th)]])
        a = 0.5 * abs(np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]))
        per = np.sum(np.hypot(*(P - np.roll(P, 1, 0)).T))
        if 4 * np.pi * a / per ** 2 < 0.3:  # no hairline slivers
            continue
        P = P * np.sqrt(area / a) + [x, y]
        k.poly(P)
        placed += 1
    # a few strays just above the gradient, in the wave field
    for _ in range(9):
        x, y = r.uniform(25, 75), r.uniform(68, 72.5)
        nv = int(r.integers(4, 7))
        ang = np.sort(r.uniform(0, 2 * np.pi, nv))
        s = np.sqrt(float(np.clip(np.exp(np.log(0.3) + 0.8 * r.standard_normal()), 0.12, 1.0)) / 2.2)
        k.poly(np.c_[x + np.cos(ang) * s * r.uniform(0.6, 1.2, nv) * 1.4, y + np.sin(ang) * s * r.uniform(0.6, 1.2, nv)])


# ── grey zigzag ──
@el("105z", "Grey zigzag across the chest", HU, "panel", role="b", mirror=True, z=6)
def _(k):
    top, bot = 56.182, 57.16
    c3b = _isect([34.284, 64.577], [41.642, 62.016], [42.217, 61.823], [49.843, 68.497])
    t4 = np.array([42.481, 60.649]) + (np.array([50.105, 67.322]) - [42.481, 60.649]) * ((50.0 - 42.481) / (50.105 - 42.481))
    b4 = np.array(c3b) + (np.array([49.843, 68.497]) - c3b) * ((50.0 - c3b[0]) / (49.843 - c3b[0]))
    c1t = _isect([25, top], [30, top], [30.253, 56.183], [34.793, 63.332])
    c1b = _isect([25, bot], [29, bot], [29.574, 57.16], [34.284, 64.577])
    c2t = _isect([30.253, 56.183], [34.793, 63.332], [34.793, 63.332], [42.481, 60.649])
    c2b = _isect([29.574, 57.16], [34.284, 64.577], [34.284, 64.577], [41.642, 62.016])
    c3t = _isect([34.793, 63.332], [42.481, 60.649], [42.481, 60.649], [50.105, 67.322])
    k.poly([[25.0, top], c1t, c2t, c3t, t4, b4, c3b, c2b, c1b, [25.0, bot]])


# ── blue loops and grey crescents: each edge is an ellipse fitted to the reference's edge points ──
# upper and lower rings (outer / inner edge ellipses, rms 0.01 units each); each crescent lies inside one fitted
# ellipse and outside another (rms 0.015-0.03 units), so the tips are where the two meet: exactly sharp.
class _Ell:
    def __init__(self, c):
        c = np.asarray(c, float)
        A, B, C, D, E, F = c
        M = np.array([[A, B / 2], [B / 2, C]])
        self.ctr = np.linalg.solve(2 * M, [-D, -E])
        Fc = F + (D * self.ctr[0] + E * self.ctr[1]) / 2
        w, v = np.linalg.eigh(M)
        self.ax, self.v = np.sqrt(-Fc / w), v
        self.c = c
        self.c = -c * np.sign(self.q(self.ctr)[0])  # inside: q < 0

    def q(self, p):
        p = np.atleast_2d(p)
        x, y = p[:, 0], p[:, 1]
        A, B, C, D, E, F = self.c
        return A * x * x + B * x * y + C * y * y + D * x + E * y + F

    def at(self, t):
        t = np.atleast_1d(t)
        return self.ctr + (np.c_[np.cos(t) * self.ax[0], np.sin(t) * self.ax[1]]) @ self.v.T


def _arc(E, keep, n=1440):
    """The contiguous arc of ellipse E where keep(points) holds, ends found to 1e-9 rad by bisection."""
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    ok = keep(E.at(t))
    s0 = int(np.argmin(ok))  # start from a rejected sample
    t = np.roll(t, -s0)
    t = np.where(np.arange(n) >= n - s0, t + 2 * np.pi, t) if s0 else t
    ok = np.roll(ok, -s0)
    idx = np.where(ok)[0]
    i0, i1 = idx[0], idx[-1]

    def edge(a, b):  # a rejected, b kept
        for _ in range(40):
            m = (a + b) / 2
            if keep(E.at(m))[0]:
                b = m
            else:
                a = m
        return b
    ta = edge(t[i0 - 1], t[i0])
    tb = edge(t[(i1 + 1) % n] + (2 * np.pi if i1 + 1 >= n else 0), t[i1])
    return E.at(np.r_[ta, t[i0:i1 + 1], tb])


def _between(c_in, c_out, clip):
    """Inside ellipse c_in, outside ellipse c_out, where clip(points) holds: one closed outline."""
    Ei, Eo = _Ell(c_in), _Ell(c_out)
    A = _arc(Ei, lambda P: (Eo.q(P) >= 0) & clip(P))
    B = _arc(Eo, lambda P: (Ei.q(P) <= 0) & clip(P))
    # walk A, then B back the other way (B runs the same direction round the region's hole side)
    if np.linalg.norm(A[-1] - B[-1]) + np.linalg.norm(A[0] - B[0]) < np.linalg.norm(A[-1] - B[0]) + np.linalg.norm(A[0] - B[-1]):
        B = B[::-1]
    return np.vstack([A, B])


_RG, _CC = _D["rings"], _D["cres_conic"]


@el("105l", "Blue side loops", BL, "panel", role="a", mirror=True, z=7)
def _(k):
    for o, i in (("Uo", "Ui"), ("Lo", "Li")):
        k.poly(_between(_RG[o], _RG[i], lambda P: P[:, 0] >= -1.0))


@el("105c", "Grey side crescents", BL, "panel", role="b", mirror=True, z=8)
def _(k):
    # the upper crescent runs off the side, the lower one off the hem; test points pick which ellipse holds it
    for nm, pt, clip in (("CU", (15.06, 62.32), lambda P: P[:, 0] >= -1.0), ("CL", (20.57, 112.43), lambda P: P[:, 1] <= 126.0)):
        a, b = _Ell(_CC[nm + "a"]), _Ell(_CC[nm + "b"])
        cin, cout = (_CC[nm + "a"], _CC[nm + "b"]) if a.q(pt)[0] < 0 else (_CC[nm + "b"], _CC[nm + "a"])
        k.poly(_between(cin, cout, clip))
