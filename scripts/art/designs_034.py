"""Design 34: turquoise kit with charcoal and white angular side frames, comb teeth at the yoke, a pixel-maze and
diagonal-hatch band over the chest and overlapping zebra-swirl rosettes rising from the hem
(reference "esport template/images/046_1076852960895627196.jpg", 881 x 1201 px).

Mirrored about x 440.5 px (dark-mask flip mismatch 1.2 % at 440.5, more either side).
Measured (scratch scripts: scratchpad d034/):
  colours   k-means: base #51cbca, charcoal #24292b, white #f3fdfd; texture inks: swirl #38bdbb (k-means of the hem
            area: 55 % ink, gaps #4fcccc), maze / hatch #45c2c1.
  shapes    charcoal and white regions: checks/fit_shapes.py (left half, straight lines + few curves, worst 0.6 px):
            ref_data/d034.json "fit".
  swirl     ink-pixel share per 40-px row: 0.05 at y 70 units, 0.13 at 79, 0.44 at 87, 0.53 at 92-104, 0.62-0.71 at
            108-121. Stripe period ~20 px (radial autocorrelation) = 2.2 units, rosettes ~7 units across radius.
            Drawn as my own rosettes (bent stripes inside discs, later discs on top) on a 50-unit tile; two
            hem bands (heights 40 and 60 units) give the fade.
  hatch     Fourier over x 320-560, y 330-460 px: lines at 33 deg below horizontal in panel units, spacing
            0.877 units (tile uses direction 3:2 = 33.7 deg, spacing 0.867, so it repeats). Dashes in clusters.
            Band centred 37 units, 13 units each way.
  maze      staircase outlines of pixel blobs, step ~4.5 px = 0.55 units, line ~0.17 units; rows 4-47 units.
The faint large light triangles behind the chest band (light share ~3 %) are not drawn. The thin mock-up border
along the top edge is not drawn.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import TX, NA, T, pat
from vectorkit import noise

_W, _H = 881, 1201
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d034.json")) as _f:
    _D = json.load(_f)
_C34 = ["#51cbca", "#24292b", "#f3fdfd", "#ffffff"]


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
    P = np.array(pts)
    # shapes closed along the panel border: run them out past it (the centre seam is closed by the mirror copy)
    P[P[:, 0] < 0.4, 0] -= 1.5
    P[P[:, 1] < 0.6, 1] -= 1.5
    P[P[:, 1] > 124.6, 1] += 1.5
    P[P[:, 0] > 49.75, 0] = np.maximum(P[P[:, 0] > 49.75, 0], 50.3)
    return P


def _draw(k, layer):
    for r in _D["fit"][layer]:
        if not r["hole"]:
            k.poly(_outline(r))


# ── swirl rosettes: 50-unit tile (scale 0.5), tile units = 2 panel units ──
_SW_P = 2.6 * 2       # stripe period, tile units
_SW_FILL = 0.58       # ink share of a stripe period


@pat("d034-swirl", "Zebra swirl rosettes", NA, "zebra swirl rosettes stripes overlapping discs", scale=0.5)
def _():
    from skimage.measure import find_contours
    k = T()
    rng = np.random.default_rng(3401)
    nd = 64
    C = rng.uniform(0, 100, (nd, 2))
    R = rng.uniform(9, 14, nd)
    PHI = rng.uniform(0, 2 * np.pi, nd)
    KAP = rng.uniform(0.02, 0.05, nd) * rng.choice([-1, 1], nd)
    OFF = rng.uniform(0, 1, nd)
    # wrapped copies of every disc, for occlusion
    sh = np.array([(i, j) for i in (-100, 0, 100) for j in (-100, 0, 100)], float)
    q = 0.06
    for d in range(nd):
        c, r = C[d], R[d]
        xs = np.arange(c[0] - r - 1, c[0] + r + 1, q)
        ys = np.arange(c[1] - r - 1, c[1] + r + 1, q)
        X, Y = np.meshgrid(xs, ys)
        dx, dy = X - c[0], Y - c[1]
        ca, sa = np.cos(PHI[d]), np.sin(PHI[d])
        u, v = ca * dx + sa * dy, -sa * dx + ca * dy
        # bent stripes that fan open along u (spacing 0.55x to 1.45x across the disc)
        fan = 1 + 0.45 * u / r
        s = (v + KAP[d] * u ** 2) / (_SW_P * fan) + OFF[d]
        grad = np.hypot(2 * KAP[d] * u / fan, 1.0) / (_SW_P * fan)
        frac = s - np.floor(s)
        stripe = (np.minimum(frac, 1 - frac) * 2 - (1 - _SW_FILL)) / 2  # >0 inside ink, in periods
        h = stripe / grad                                           # ~ distance in tile units
        h = np.minimum(h, r - np.hypot(dx, dy))
        for e in range(d + 1, nd):                                   # discs drawn later lie on top
            for o in sh:
                ce = C[e] + o
                if np.hypot(*(ce - c)) > r + R[e] + 1:
                    continue
                h = np.minimum(h, np.hypot(X - ce[0], Y - ce[1]) - R[e] + 0.05)
        h = np.pad(h, 1, constant_values=-1)
        for Cn in find_contours(h, 0.0):
            if len(Cn) < 6:
                continue
            P = np.c_[xs[0] + (Cn[:, 1] - 1) * q, ys[0] + (Cn[:, 0] - 1) * q]
            A = 0.5 * abs(np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]))
            if A < 0.15:
                continue
            k.poly(P[::2])
    return k


# ── diagonal hatch: lines 2x - 3y = c (direction 3:2), 16 families per tile -> spacing 1.733 tile units ──
@pat("d034-hatch", "Clustered diagonal hatch", TX, "diagonal hatch dashes lines clusters", scale=0.5)
def _():
    k = T()
    f = noise(400, 9, 3402) + 0.5 * noise(400, 22, 3403)
    d = np.array([3.0, 2.0]) / np.sqrt(13)
    nrm = np.array([-2.0, 3.0]) / np.sqrt(13)
    w = 0.42  # tile units (0.21 panel units)
    Lp = 100 * np.sqrt(13)  # a line's period length
    for m in range(16):
        # line through (0, -c/3) for 2x - 3y = c, c = m * 100 / 16 ... families repeat every 3 lines in c
        c = m * 100 / 16
        p0 = np.array([0.0, -c / 3])
        t = np.arange(0, Lp, 0.25)
        P = p0 + t[:, None] * d
        val = f[(np.mod(P[:, 1], 100) * 4).astype(int) % 400, (np.mod(P[:, 0], 100) * 4).astype(int) % 400]
        on = val > 0.05
        # break long runs into dashes: own fixed rhythm per line
        gap = (np.sin(t * (0.9 + 0.07 * (m % 5)) + m) > 0.93)
        on &= ~gap
        idx = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0]))
        for a, b in zip(idx[::2], idx[1::2]):
            if b - a < 4:
                continue
            A, B = P[a], P[b - 1]
            A, B = np.mod(A, 100) , np.mod(A, 100) + (B - A)
            k.poly([A + nrm * w / 2, B + nrm * w / 2, B - nrm * w / 2, A - nrm * w / 2])
    return k


# ── pixel maze: outlines of blob cells on a 90 x 90 grid (cell 1.111 tile units = 0.556 panel units) ──
@pat("d034-maze", "Pixel maze outlines", TX, "pixel maze staircase outline blobs digital", scale=0.5)
def _():
    k = T()
    n = 90
    cs = 100 / n
    w = 0.34
    for seed, thr in ((3404, 0.2), (3405, 0.26)):
        f = noise(n, 11, seed) + 0.35 * noise(n, 24, seed + 7)
        m = f > thr
        # horizontal edges (between row j-1 and j), merged into runs
        for j in range(n):
            e = m[j] != m[j - 1]
            idx = np.flatnonzero(np.diff(np.r_[0, e.astype(int), 0]))
            for a, b in zip(idx[::2], idx[1::2]):
                y = j * cs
                k.poly([[a * cs - w / 2, y - w / 2], [b * cs + w / 2, y - w / 2], [b * cs + w / 2, y + w / 2], [a * cs - w / 2, y + w / 2]])
        for i in range(n):
            e = m[:, i] != m[:, i - 1]
            idx = np.flatnonzero(np.diff(np.r_[0, e.astype(int), 0]))
            for a, b in zip(idx[::2], idx[1::2]):
                x = i * cs
                k.poly([[x - w / 2, a * cs - w / 2], [x + w / 2, a * cs - w / 2], [x + w / 2, b * cs + w / 2], [x - w / 2, b * cs + w / 2]])
    return k


@el(34, "Turquoise frames with zebra swirl hem", PA, "panel", colors=_C34, role="a", mirror=True, z=6,
    texture=[["es-tx-d034-swirl", 0.5, 1.0, "#38bdbb", 125, 0.9],
             ["es-tx-d034-swirl", 0.5, 0.5, "#38bdbb", 125, 1.2],
             ["es-tx-d034-maze", 0.5, 1.0, "#3fbdbc", 12, 0.72],
             ["es-tx-d034-hatch", 0.5, 1.0, "#38b9b8", 34, 0.34]])
def _(k):
    _draw(k, "dark")


@el("034b", "White frame strokes and teeth bars", PA, "panel", role="b", mirror=True, z=5)
def _(k):
    _draw(k, "white")
