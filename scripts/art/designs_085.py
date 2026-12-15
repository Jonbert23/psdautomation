"""Design 85: orange and yellow zigzag blades round a dark oval, with orange marble cracks (reference
132_1117807570029933591.jpg, 588 x 980 px). Asymmetric: every piece is drawn once (mirror=False).

Measured, then rebuilt:
  colours   nine flat colours (k-medians): ground #211f20, black #161415, dark grey #434043, grey #7c777b,
            orange #f1702c, yellow #fcd151, brown shading #a64d25, crack orange #d45c2a (+ its dark fringe)
  slats     the twelve brown slats in the three chains as exact quadrilaterals (side lines fitted, corners met)
  shapes    every pixel takes its nearest colour; the crack/drip texture and its fringe are cleared first and each
            cleared pixel takes the colour found along the local band direction (structure tensor), so the blades
            run on unbroken under the drips; then the colours are stacked (black < dark grey < grey < orange <
            brown < yellow over the ground) and every stack outline is fitted with checks/fit_shapes.py (straight
            lines meeting at sharp corners, cubic curves where the edge bends; worst fit 0.8 px): ref_data/d085.json
  texture   my own seeded marble cracks: a ragged trunk with branches where the reference's crack sits, long
            tapering drips over the blades at the measured places and leans, flecks at the measured count and
            sizes (about 140 on the dark ground, 100 on the blades); nothing of the reference's marks is copied
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d085.json")) as _f:
    _D85 = json.load(_f)

_C85 = ["#211f20", "#f1702c", "#fcd151", "#ffffff"]


def _flat(p0, c1, c2, p3, tol=0.025):
    def bez(t):
        t = np.asarray(t)[:, None]
        return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3
    ts = [0.0, 1.0]
    for _ in range(12):
        new = []
        for a, b in zip(ts[:-1], ts[1:]):
            new.append(a)
            q = bez(np.linspace(a, b, 7))
            d = q[-1] - q[0]
            n = np.array([-d[1], d[0]]) / (np.hypot(*d) + 1e-12)
            if np.abs((q - q[0]) @ n).max() > tol:
                new.append((a + b) / 2)
        new.append(1.0)
        if len(new) == len(ts):
            break
        ts = new
    return bez(ts[:-1]).tolist()


def _outline(r):
    """The fitted ring, with its gentle joints eased: the fit's straight pieces meet at sharp corners (blade tips,
    zigzag notches, turns of more than 28 degrees), and between those corners the run is one smooth line, so a long
    arc fitted as several straight pieces carries no facets."""
    pts, hard = [], []
    for s in r["segs"]:
        hard.append(len(pts))
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            pts.extend(_flat(p0, c1, c2, p3))
    P = np.array(pts, float)
    n = len(P)
    d_in = P - np.roll(P, 1, 0)
    d_out = np.roll(P, -1, 0) - P
    cosang = np.sum(d_in * d_out, 1) / (np.hypot(*d_in.T) * np.hypot(*d_out.T) + 1e-12)
    cs = [i for i in hard if cosang[i] < np.cos(np.radians(28))]
    if len(cs) < 2:
        cs = [0, n // 2] if not cs else [cs[0], (cs[0] + n // 2) % n]
        cs.sort()
    out = []
    for a, b in zip(cs, cs[1:] + [cs[0] + n]):
        run = P[np.arange(a, b + 1) % n]
        out.extend(_ease(run)[:-1])
    return np.array(out)


def _ease(run, step=0.25):
    """A run between two sharp corners, resampled and gently smoothed (ends pinned, so the corners stay put);
    long arcs are eased over more length than short zigzag sides."""
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(run, axis=0).T))]
    sigma = float(np.clip(0.07 * d[-1], 0.3, 1.2))
    if d[-1] < 4 * step:
        return run
    t = np.linspace(0, d[-1], max(int(d[-1] / 0.05), 4))
    Q = np.stack([np.interp(t, d, run[:, 0]), np.interp(t, d, run[:, 1])], 1)
    m = len(Q)
    s = sigma / (t[1] - t[0])
    pad = int(3 * s) + 1
    # odd reflection about each end: a straight end stays straight and its end point does not move
    A = np.vstack([2 * Q[0] - Q[1:pad + 1][::-1], Q, 2 * Q[-1] - Q[-pad - 1:-1][::-1]])
    from scipy.ndimage import gaussian_filter1d
    A = gaussian_filter1d(A, s, axis=0, mode="nearest")[pad:pad + m]
    k = np.linspace(0, m - 1, max(int(d[-1] / step), 2) + 1).round().astype(int)
    R = A[k]
    R[0], R[-1] = run[0], run[-1]
    return R


def _area(P):
    return 0.5 * (np.dot(P[:, 0], np.roll(P[:, 1], -1)) - np.dot(P[:, 1], np.roll(P[:, 0], -1)))


def _inside(p, P):
    x, y = p
    a, b = P, np.roll(P, -1, 0)
    c = ((a[:, 1] > y) != (b[:, 1] > y)) & (x < (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / (b[:, 1] - a[:, 1] + 1e-12) + a[:, 0])
    return c.sum() % 2 == 1


def _bridge(outer, hole):
    if _area(outer) * _area(hole) > 0:
        hole = hole[::-1]
    d = np.linalg.norm(outer[:, None] - hole[None], axis=2)
    i, j = np.unravel_index(np.argmin(d), d.shape)
    return np.vstack([outer[:i + 1], hole[j:], hole[:j + 1], outer[i:]])


def _layer(name):
    outs, holes = [], []
    for r in _D85[name]:
        (holes if r["hole"] else outs).append(_outline(r))
    for h in holes:
        c = h[0]
        cand = [q for q in range(len(outs)) if _inside(c, outs[q])]
        if cand:
            q = min(cand, key=lambda q: abs(_area(outs[q])))
            outs[q] = _bridge(outs[q], h)
    return outs


def _fill(name):
    def f(k):
        for P in _layer(name):
            k.poly(P)
    return f


@el(85, "Orange zigzag blades with marble cracks", BL, "panel", colors=_C85, role="#161415", mirror=False, z=1,
    texture=["none", 0, 0])
def _(k):
    _fill("r1")(k)


el("085b", "Dark grey blades", BL, "panel", role="#434043", mirror=False, z=2)(_fill("r2"))
el("085c", "Grey blades", BL, "panel", role="#7c777b", mirror=False, z=3)(_fill("r3"))
el("085d", "Orange blades", BL, "panel", role="a", mirror=False, z=4)(_fill("r4"))
@el("085e", "Brown shading and slats", BL, "panel", role="#a64d25", mirror=False, z=5)
def _(k):
    """The fitted shading, plus the slat chains as exact quadrilaterals: each side a line fitted to that side's
    edge pixels, the corners where neighbouring sides meet (ref_data/d085.json "blocks")."""
    _fill("r5")(k)
    for Q in _D85["blocks"]:
        k.poly(Q)
el("085f", "Yellow blades", BL, "panel", role="b", mirror=False, z=6)(_fill("r6"))


# ---- marble cracks: my own seeded veins, drips and flecks ----

def _wave(n, seed, scales):
    """Smooth seeded noise along n samples: a sum of sines, one per (period in samples, amplitude)."""
    r = np.random.default_rng(seed)
    t = np.arange(n)
    out = np.zeros(n)
    for per, amp in scales:
        out += amp * np.sin(2 * np.pi * t / per + r.uniform(0, 2 * np.pi)) * r.uniform(0.6, 1.0)
    return out


def _path(pts, step=0.12):
    """A smooth centreline through a few anchor points (Catmull-Rom), resampled every `step` units."""
    P = np.asarray(pts, float)
    P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        t = np.linspace(0, 1, 40, endpoint=False)[:, None]
        out.append(0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(P[-2][None])
    C = np.vstack(out)
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]
    s = np.arange(0, d[-1], step)
    return np.stack([np.interp(s, d, C[:, 0]), np.interp(s, d, C[:, 1])], 1)


def _vein(k, pts, w0, w1, seed, rough=0.35, taper=(0.08, 0.2), sc=((9, 0.5), (23, 0.6), (61, 0.5))):
    """A ragged crack: a band whose two edges wander independently (fine and coarse ripples), tapering at the ends."""
    C = _path(pts)
    n = len(C)
    t = np.linspace(0, 1, n)
    a, b = taper
    env = np.clip(np.minimum(t / a, (1 - t) / b), 0, 1) ** 0.7
    w = (w0 * (1 - t) + w1 * t) / 2 * env
    lw = np.clip(w * (1 + rough * _wave(n, seed, sc)), 0.04 * env, None)
    rw = np.clip(w * (1 + rough * _wave(n, seed + 1, sc)), 0.04 * env, None)
    C = C + np.stack([_wave(n, seed + 2, [(90, 0.12), (37, 0.06)])] * 2, 1) * [1, 0]
    k.ribbon(C, lw, rw)


def _fleck(k, r, x, y, size, elong=1.0, ang=0.0):
    m = r.integers(6, 10)
    a = np.sort(r.uniform(0, 2 * np.pi, m))
    rad = size * r.uniform(0.6, 1.15, m)
    P = np.c_[rad * np.cos(a) * np.sqrt(elong), rad * np.sin(a) / np.sqrt(elong)]
    c, s = np.cos(ang), np.sin(ang)
    k.poly(P @ np.array([[c, s], [-s, c]]) + [x, y])


# anchor lines (units) where the reference's cracks and drips run; the marks along them are generated
_TRUNK = [(46, 37), (50, 46), (47, 55), (46, 63), (52, 73), (59, 83), (66, 92), (72, 101), (76, 111), (79, 126)]
_BRANCHES = [
    ([(47, 55), (40, 54), (33, 51), (28, 49)], 1.6, 0.6),
    ([(46, 60), (38, 60), (31, 63), (27, 67)], 1.2, 0.4),
    ([(50, 58), (57, 59), (63, 63), (67, 70), (68, 80), (67, 88)], 1.3, 0.8),
    ([(42, 63), (45, 70), (49, 77), (56, 82)], 1.0, 0.5),
    ([(46, 37), (43, 31), (41, 25)], 0.9, 0.3),
    ([(60, 66), (64, 72), (65, 79)], 0.8, 0.4),
]
_DRIPS = [  # (anchors, start width, end width)
    ([(92, 101), (93, 112), (94.5, 126)], 0.5, 0.8),
    ([(35, 101), (37.5, 108), (40, 116)], 0.5, 0.25),
    ([(13, 89), (11.5, 100), (10, 112)], 0.35, 0.2),
    ([(22, 3), (24, 10), (27, 17)], 0.9, 0.3),
    ([(31, -1), (32.5, 4), (34, 9)], 0.8, 0.3),
    ([(1, 61), (2, 75), (3, 89)], 0.7, 0.4),
    ([(64, 96), (66, 110), (67.5, 124)], 0.4, 0.6),
    ([(19, 108), (21, 117), (22.5, 126)], 0.5, 0.7),
]


def _walk(k, r, start, heading, length, w0, w1, turn=0.35, seed=0):
    """A jagged crack: a random walk with some persistence (heading wanders, then corrects to its course)."""
    P = [np.array(start, float)]
    h = heading
    for _ in range(int(length / 0.5)):
        h += r.normal(0, turn) + 0.25 * (heading - h)
        P.append(P[-1] + 0.5 * np.array([np.cos(h), np.sin(h)]))
    if len(P) >= 4:
        _vein(k, P, w0, w1, seed, rough=0.5, taper=(0.12, 0.3))


def _in_lace(x, y):
    """The splotch where the crack spreads into a lace (an ellipse along the crack, measured from the reference)."""
    u, v = x - 44, y - 60
    c, s = np.cos(0.55), np.sin(0.55)
    return ((u * c + v * s) / 15) ** 2 + ((-u * s + v * c) / 8.5) ** 2 < 1


@el("085g", "Marble cracks", MA, "panel", role="#d45c2a", mirror=False, z=7)
def _(k):
    r = np.random.default_rng(8590)
    _vein(k, _TRUNK[:6], 1.0, 3.2, 8501, rough=0.5, taper=(0.07, 0.0001))
    _vein(k, _TRUNK[4:], 3.0, 4.4, 8502, rough=0.1, taper=(0.0001, 0.0001), sc=((31, 0.3), (83, 0.6), (190, 0.6)))  # the drip: smoother, widening
    for i, (pts, w0, w1) in enumerate(_BRANCHES):  # each branch as a jagged walk along its course
        p0, p1 = np.array(pts[0], float), np.array(pts[-1], float)
        L = np.hypot(*(p1 - p0)) * 1.15
        _walk(k, r, p0, np.arctan2(*(p1 - p0)[::-1]), L, w0 * 1.3, w1, 0.3, 8510 + 7 * i)
    # the lace: many short jagged cracks inside the splotch, crossing each other
    for i in range(34):
        while True:
            x, y = r.uniform(28, 62), r.uniform(46, 76)
            if _in_lace(x, y):
                break
        _walk(k, r, (x, y), r.uniform(0, 2 * np.pi), r.uniform(3, 8), r.uniform(0.35, 1.0), r.uniform(0.15, 0.4), 0.45, 8600 + i)
    for i, (pts, w0, w1) in enumerate(_DRIPS):
        _vein(k, pts, w0, w1, 8560 + 7 * i, rough=0.3, sc=((27, 0.4), (70, 0.6), (160, 0.5)), taper=(0.1, 0.0001 if pts[-1][1] > 124 else 0.25))
    # flecks crowd round the crack and thin out over the rest of the ground
    C = np.vstack([_path(_TRUNK, 1.0)] + [_path(p, 1.0) for p, _, _ in _BRANCHES])
    placed = 0
    while placed < 80:
        c = C[r.integers(len(C))]
        d = 1.5 + r.exponential(3.5)
        th = r.uniform(0, 2 * np.pi)
        x, y = c[0] + d * np.cos(th), c[1] + d * np.sin(th)
        if not (1 < x < 99 and 1 < y < 124):
            continue
        _fleck(k, r, x, y, r.choice([0.25, 0.35, 0.5, 0.7], p=[0.35, 0.3, 0.25, 0.1]), r.uniform(1, 3), r.uniform(0, np.pi))
        placed += 1
    for _ in range(50):  # sparse flecks over the whole panel, leaning like the drips
        x, y = r.uniform(3, 97), r.uniform(3, 122)
        _fleck(k, r, x, y, r.choice([0.25, 0.35, 0.5], p=[0.5, 0.35, 0.15]), r.uniform(1, 3.5), r.uniform(1.2, 1.9))
    for _ in range(60):  # the blades' lower-left field
        x, y = r.uniform(2, 70), r.uniform(70, 124)
        if y < 64 + 0.55 * x:
            continue
        _fleck(k, r, x, y, r.choice([0.25, 0.35, 0.5], p=[0.5, 0.35, 0.15]), r.uniform(1.5, 4), r.uniform(1.2, 1.9))


@el("085h", "Crack holes", MA, "panel", role="m", mirror=False, z=8)
def _(k):
    """Ground-coloured pits in the wide crack and the lace, scattered unevenly, so it reads as lace, not a band."""
    r = np.random.default_rng(8595)
    C = _path(_TRUNK, 0.5)
    for c in C:
        if 52 < c[1] < 78 and r.random() < 0.3:
            _fleck(k, r, c[0] + r.normal(0, 0.6), c[1] + r.normal(0, 0.6), r.choice([0.3, 0.45, 0.6]), r.uniform(1.5, 3.5), r.uniform(0.9, 1.6))
