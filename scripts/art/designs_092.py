"""Design 92: sky-blue flames rising over white, with a grey halftone haze and four-point sparkles (reference
143_1087549010067894525.jpg, 696 x 980 px). Asymmetric: every piece is drawn once (mirror=False).

Measured, then rebuilt:
  colours   flame blue #25b5e7 on white; halftone dots light grey #e8e8e8 (median of the dot pixels)
  flames    every pixel takes its nearest colour; the sparkles are closed into their ground, the mock-up's frame
            (outer 3 px) is replaced by the pixels inside it, the one flame tip hidden by the lettering is run on
            along its two measured edges to their meeting point (400, 395 px); the outline is fitted with
            checks/fit_shapes.py (organic: cubic curves, corners over 45 degrees, smoothing 2 px, worst fit
            0.45 px): ref_data/d092.json; between the sharp joints each run is eased (sigma 4 % of its length,
            0.2-0.5 units) to take out the pixel-step ripple; area overlap with the cleaned reference 0.981
  halftone  my own seeded dot screen on the reference's measured lattice: two steps (1.309, -0.664) and
            (0.761, 1.133) units (9.11 / -5.20 and 5.29 / 8.88 px, from 1000+ dot centres); each dot's size comes
            from my own smooth noise (correlation ~5 cells, as measured: 0.5 at 4 cells, 0.3 at 8) mapped through
            the measured size distribution of its height band (quantiles of ink per cell, 5-unit bands from the
            top: dense at the top, a light scatter down to y 50, fading out by y 72); dot area = ink x cell area
            (1.99 sq units), capped at radius 0.7
  sparkles  my own four-point star (astroid sides, area 0.3 of its box, as measured) in the measured clusters:
            big 5.0 units, small 2.0, tiny 0.9; three clusters blue on the white, four white on the flames
"""
import json
import os

import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.special import ndtr

from elements import *  # noqa: F401,F403
from vectorkit import clip_rect

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d092.json")) as _f:
    _D92 = json.load(_f)

_C92 = ["#ffffff", "#25b5e7", "#e8e8e8", "#111111"]


def _bez(p0, c1, c2, p3, step=0.05):
    n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3


_EASE = (0.04, 0.2, 0.5)  # sigma = 4 % of the run, 0.2 to 0.5 units
_TURN = 40  # joints turning more than this stay sharp


def _ease(run, step=0.25):
    """A run between two sharp corners, gently smoothed along its length (ends pinned, so tips stay sharp): it
    takes out the fit's last small ripples from the reference's pixel steps."""
    from scipy.ndimage import gaussian_filter1d
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(run, axis=0).T))]
    if d[-1] < 4 * step:
        return run
    sigma = float(np.clip(_EASE[0] * d[-1], _EASE[1], _EASE[2]))
    t = np.linspace(0, d[-1], max(int(d[-1] / 0.05), 4))
    Q = np.stack([np.interp(t, d, run[:, 0]), np.interp(t, d, run[:, 1])], 1)
    m = len(Q)
    s = sigma / (t[1] - t[0])
    pad = int(3 * s) + 1
    A = np.vstack([2 * Q[0] - Q[1:pad + 1][::-1], Q, 2 * Q[-1] - Q[-pad - 1:-1][::-1]])
    A = gaussian_filter1d(A, s, axis=0, mode="nearest")[pad:pad + m]
    k = np.linspace(0, m - 1, max(int(d[-1] / step), 2) + 1).round().astype(int)
    R = A[k]
    R[0], R[-1] = run[0], run[-1]
    return R


def _outline(r):
    """The fitted ring: sharp where the edge turns by more than 40 degrees at a segment joint (flame tips, the
    crooks between tongues, the panel edges), and eased in between."""
    pts, hard = [], []
    for s in r["segs"]:
        hard.append(len(pts))
        p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
        pts.extend(_bez(p0, c1, c2, p3).tolist())
    P = np.array(pts, float)
    n = len(P)
    d_in = P - np.roll(P, 1, 0)
    d_out = np.roll(P, -1, 0) - P
    cosang = np.sum(d_in * d_out, 1) / (np.hypot(*d_in.T) * np.hypot(*d_out.T) + 1e-12)
    cs = [i for i in hard if cosang[i] < np.cos(np.radians(_TURN))]
    if len(cs) < 2:
        cs = [0, n // 2] if not cs else [cs[0], (cs[0] + n // 2) % n]
        cs.sort()
    out = []
    for a, b in zip(cs, cs[1:] + [cs[0] + n]):
        out.extend(_ease(P[np.arange(a, b + 1) % n])[:-1])
    P = np.array(out)
    # the fit stops a pixel-centre short of the panel's edges: put those points on them
    P[:, 0] = np.where(P[:, 0] < 0.3, 0.0, np.where(P[:, 0] > 99.7, 100.0, P[:, 0]))
    P[:, 1] = np.where(P[:, 1] < 0.3, 0.0, np.where(P[:, 1] > 124.7, 125.0, P[:, 1]))
    return P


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
    for r in _D92[name]:
        (holes if r["hole"] else outs).append(_outline(r))
    for h in holes:
        cand = [q for q in range(len(outs)) if _inside(h[0], outs[q])]
        if cand:
            q = min(cand, key=lambda q: abs(_area(outs[q])))
            outs[q] = _bridge(outs[q], h)
    return outs


@el(92, "Sky blue flames with halftone haze", SK, "panel", colors=_C92, role="a", mirror=False, z=2,
    texture=["none", 0, 0])
def _(k):
    for P in _layer("flame"):
        k.poly(P)


# ---- halftone haze: my own seeded dot screen on the measured lattice ----

_A = np.array([1.309, -0.664])
_B = np.array([0.761, 1.133])
_O = np.array([0.156, -0.346])  # a lattice point (the measured origin, 1.08 / -2.71 px)
_CELL = abs(_A[0] * _B[1] - _A[1] * _B[0])
# ink per cell (0..1) at the quantiles 0, 0.05 ... 1 of each height band, measured on the white (logos masked)
_QY = [2.6, 7.7, 12.8, 17.9, 23.0, 28.1, 33.2, 38.3, 43.4, 48.5, 53.6, 58.7, 63.8, 68.9, 74.0]
_QT = [
    [0.0, 0.0, 0.04, 0.1, 0.17, 0.23, 0.27, 0.33, 0.49, 0.59, 0.63, 0.67, 0.73, 0.77, 0.8, 0.85, 0.88, 0.91, 0.91, 0.93, 0.96],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.02, 0.06, 0.12, 0.2, 0.3, 0.38, 0.52, 0.66, 0.77, 0.87, 0.89, 0.91, 0.92, 0.94],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.01, 0.03, 0.05, 0.09, 0.15, 0.24, 0.3, 0.56, 0.76, 0.94],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.02, 0.04, 0.07, 0.14, 0.23, 0.39, 0.84],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.01, 0.01, 0.02, 0.03, 0.05, 0.08, 0.11, 0.16, 0.2, 0.28, 0.42, 0.57, 0.77],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.01, 0.03, 0.05, 0.08, 0.12, 0.2, 0.68],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.02, 0.04, 0.1, 0.3, 0.56],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.01, 0.03, 0.06, 0.13, 0.24, 0.46, 0.82],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.01, 0.01, 0.03, 0.07, 0.13, 0.17, 0.24, 0.31, 0.49, 0.67, 0.85],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.01, 0.03, 0.04, 0.07, 0.1, 0.13, 0.21, 0.35, 0.47, 0.57, 0.62, 0.76, 0.9],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.01, 0.03, 0.08, 0.13, 0.25, 0.4],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.01, 0.01, 0.02, 0.05, 0.08, 0.1, 0.16, 0.43],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.01, 0.01, 0.02, 0.04, 0.07, 0.11, 0.37],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.01, 0.01, 0.04, 0.09, 0.37],
    [0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.01, 0.01, 0.02, 0.35],
]


def _dots():
    """(x, y, r) of every dot: lattice sites over the panel, sized by my noise through the band's measured sizes."""
    r = np.random.default_rng(9201)
    I, J = np.mgrid[-110:110, -110:110]
    X = _O[0] + I * _A[0] + J * _B[0]
    Y = _O[1] + I * _A[1] + J * _B[1]
    # smooth noise on the lattice (two scales), standardised, turned into a rank 0..1
    nz = gaussian_filter(r.normal(size=I.shape), 3.2) * 1.0 + gaussian_filter(r.normal(size=I.shape), 1.4) * 0.25
    nz = ndtr((nz - nz.mean()) / nz.std())
    ok = (X > -1) & (X < 101) & (Y > -1) & (Y < 75)
    X, Y, U = X[ok], Y[ok], nz[ok]
    qs = np.linspace(0, 1, 21)
    T = np.array(_QT)
    yc = np.clip(Y, _QY[0], _QY[-1])
    rows = np.stack([np.interp(yc, _QY, T[:, c]) for c in range(21)], 1)  # each site's quantile table
    pos = U * 20
    lo = np.clip(np.floor(pos).astype(int), 0, 19)
    w = pos - lo
    f = rows[np.arange(len(X)), lo] * (1 - w) + rows[np.arange(len(X)), lo + 1] * w
    f = np.where(f < 0.05, 0, f)  # the faintest sites are paper texture, not dots
    rad = np.minimum(np.sqrt(f * _CELL / np.pi), 0.7)
    keep = rad >= 0.13
    return np.c_[X[keep], Y[keep], rad[keep]]


_DOTS = _dots()


@el("092b", "Halftone haze", MA, "panel", role="b", mirror=False, z=1)
def _(k):
    for x, y, rad in _DOTS:
        m = 48
        t = np.linspace(0, 2 * np.pi, m, endpoint=False)
        Q = clip_rect(np.c_[x + rad * np.cos(t), y + rad * np.sin(t)], 0, 0, 100, 125)
        if Q is not None:
            k.poly(Q)


# ---- sparkles: my own four-point star in the measured clusters ----

def _star(k, cx, cy, size):
    """Four-point star with astroid sides (|x|^2/3 + |y|^2/3 = 1), size = tip to tip."""
    t = np.linspace(0, 2 * np.pi, 96, endpoint=False)
    a = size / 2
    k.poly(np.c_[cx + a * np.cos(t) ** 3, cy + a * np.sin(t) ** 3])


_BLUE_STARS = [(89.3, 9.89, 5.1), (85.49, 12.31, 2.0), (91.59, 44.71, 5.25), (87.79, 47.07, 2.0),
               (21.12, 43.43, 5.2), (17.31, 45.85, 2.15)]
_WHITE_STARS = [(64.15, 77.93, 5.2), (60.34, 80.36, 2.0), (10.06, 88.52, 5.15), (6.25, 91.01, 2.05),
                (5.17, 89.35, 0.9), (30.96, 101.21, 4.85), (28.88, 98.47, 2.0), (32.97, 99.68, 0.95),
                (72.13, 93.94, 4.8), (69.9, 91.14, 1.9)]


@el("092c", "Blue sparkles", MA, "panel", role="a", mirror=False, z=3)
def _(k):
    for s in _BLUE_STARS:
        _star(k, *s)


@el("092d", "White sparkles on the flames", MA, "panel", role="m", mirror=False, z=3)
def _(k):
    for s in _WHITE_STARS:
        _star(k, *s)
