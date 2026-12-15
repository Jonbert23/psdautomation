"""Design 102: royal blue with a light-blue liquid marble, white side blades and light-blue hem spikes
(reference 166, 1354 x 1920 px). Mirrored about x 677 (white blades 0-217 / 1137-1354, spikes 141-287 /
1067-1213; both pairs centred on 677.0).

Measured (scratchpad d102/: clean.py, spike*.py, geom.py) -> ref_data/d102.json; panel units = x*100/1354, y*125/1920.
  white #fdfefd   two blades per side, both straight-sided quads closed by the panel edge. Each side is a line fitted
                  to sub-pixel edge samples on the reference (rms 0.004-0.009 units); vertices are where lines meet.
                    upper blade (0, 23.36) (16.08, 75.36) (10.14, 70.20) (0, 37.42)
                    lower blade (0, 48.23) (9.09, 77.61) (9.08, 91.64) (0, 62.29)
  light #43afe1   hem spike: left side straight x = -0.14290 y + 415.56 px (rows 1500-1920, marble bumps rejected,
                  rms 0.11 px); right side one cubic, vertical at the tip and flaring to x 289.7 px at the hem
                  (rms 0.09 px); tip (201.35, 1499.0) px where the two meet.
  base #0e64af    (median of the plain blue).
  marble          my own, seeded, not the reference's marks: a periodic field drawn once over the whole panel (no
                  tile, no seams, nothing repeats): flowing veins (warped iso-lines, gated), a cracked cell network
                  (warped Voronoi edges), grain streaks and lace along the flow in drifting zones, loose specks. Lines
                  0.2-0.5 units wide (reference stroke widths: middle half 0.28-0.55). Light share 14.5% without the
                  spikes (reference 17.9%: kept a little lower so the path data stays near 165 KB), 0.06-0.27 per
                  grid cell (reference 0.08-0.29). Marks under 0.6 and gaps under 0.5 square units are dropped;
                  outlines resampled every 0.04 units and smoothed (0.2). Marks, their gaps (base colour, drawn over)
                  and islands inside gaps are three pieces.
"""
import json
import os
from functools import lru_cache

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import NA

_C102 = ["#0e64af", "#fdfefd", "#43afe1", "#ffffff"]
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d102.json")) as _f:
    _G = json.load(_f)

U = 12             # field pixels per panel unit
_HN, _WN = 125 * U, 100 * U  # the field covers the panel once (periodic over it, so nothing repeats inside it)
_TP = {"ds": 5, "K": 1.2, "vg": 0.0, "cg": 0.0, "cgs": 7, "cwa": 1.2, "nc": 220, "m1": 0.12, "dz": 0.8, "sk": 0.05,
       "gb": 0.2, "s0": 0.09, "p0": 1.9, "p1": 0.5, "vw": 0.34, "cw": 0.34, "mo": 0.6, "mf": 0.5}


def _sn(seed, sigma_u):
    """Periodic smooth noise over the panel, feature size sigma (panel units), unit variance."""
    from scipy.ndimage import gaussian_filter
    r = np.random.default_rng(seed)
    f = gaussian_filter(r.standard_normal((_HN, _WN)).astype(np.float32), sigma_u * U, mode="wrap")
    return (f - f.mean()) / f.std()


@lru_cache(maxsize=1)
def _field(seed=102, **kw):
    """The marble as anti-aliased ink over the panel (my own, seeded): flowing veins, a cracked cell network,
    lace and grain streaks along the flow in drifting dense zones, loose specks."""
    from scipy.ndimage import gaussian_filter, map_coordinates
    from scipy.spatial import cKDTree
    P = dict(_TP, **kw)
    Y, X = np.mgrid[0:_HN, 0:_WN].astype(np.float32)
    w1, w2, w3, w4 = _sn(seed + 1, 9), _sn(seed + 2, 9), _sn(seed + 3, 3), _sn(seed + 4, 3)

    def warp(f, u, v, amp):
        return map_coordinates(f, [Y + amp * U * v, X + amp * U * u], order=1, mode="grid-wrap")

    def soft(F):
        gy, gx = np.gradient(F)
        return np.clip(0.5 + F / (np.hypot(gx, gy) + 1e-6), 0, 1)

    def grad(F):  # periodic gradient
        gx = (np.roll(F, -1, 1) - np.roll(F, 1, 1)) / 2
        gy = (np.roll(F, -1, 0) - np.roll(F, 1, 0)) / 2
        return gx, gy

    # 1. veins: iso-lines of a slow field warped twice, broken by a gate, 0.12-0.5 units wide
    phi = warp(warp(_sn(seed, 5), w1, w2, 9.0), w3, w4, 2.0)
    gx, gy = grad(phi)
    gn = np.hypot(gx, gy) + 1e-6
    K = P["K"]
    s1 = phi * K
    dist = np.abs(s1 - np.round(s1)) / K / gn
    gate = _sn(seed + 5, 4.0)
    wid = np.clip(P.get("vw", 0.3) + 0.12 * gate, 0.2, 0.5) * U / 2
    vein = np.clip(wid - dist + 0.5, 0, 1) * np.clip((gate + P["vg"]) * 3, 0, 1)
    # 2. crack network: edges of warped Voronoi cells (periodic), gated, 0.1-0.4 units wide
    r = np.random.default_rng(seed + 11)
    pts = r.uniform(0, 1, (int(P["nc"]), 2)) * [_WN, _HN]
    pts = np.vstack([pts + [i * _WN, j * _HN] for i in (-1, 0, 1) for j in (-1, 0, 1)])
    xx = (X + P["cwa"] * U * w3) % _WN
    yy = (Y + P["cwa"] * U * w4) % _HN
    dd, _ = cKDTree(pts).query(np.c_[xx.ravel(), yy.ravel()], k=2)
    e = ((dd[:, 1] - dd[:, 0]) / 2).reshape(_HN, _WN)
    cw = np.clip(P.get("cw", 0.3) + 0.08 * _sn(seed + 13, 1.5), 0.2, 0.45) * U / 2
    crack = np.clip(cw - e + 0.5, 0, 1) * np.clip((_sn(seed + 12, P.get("cgs", 3.0)) - P["cg"]) * 3, 0, 1)
    # 3. lace in the dense zones: ridges of fine band-pass noise, carried along the flow
    D = _sn(seed + 6, P.get("ds", 9))
    g = warp(_sn(seed + 7, 0.35) - _sn(seed + 7, 1.2) * 0.6, w1, w2, 3.0)
    g = g / g.std()
    t = np.clip(P["m1"] * (D - P["dz"]), 0, 0.8)
    lace = soft(t - np.abs(g)) * (t > 0.02)
    # 4. grain streaks: fine iso-lines of the flow broken into grains, denser in the dense zones
    K2 = 7.0
    s2 = phi * K2
    d2 = np.abs(s2 - np.round(s2)) / K2 / gn
    sw = np.clip(P["s0"] + P["sk"] * (D - 0.2), 0, 0.6) * U / 2
    gr = warp(_sn(seed + 9, 0.3), w1, w2, 3.0)
    streak = np.clip(sw - d2 + 0.5, 0, 1) * soft(gr + P["gb"] * (D - 0.2))
    # 5. loose specks
    sp = _sn(seed + 14, 0.22)
    speck = soft(sp - (P["p0"] - P["p1"] * D))
    ink = np.maximum.reduce([vein, crack, lace, streak, speck])
    return _clean(ink, P.get("mo", 0.25), P.get("mf", 0.2))


def _clean(ink, min_on=0.5, min_off=0.3, rnd=0.1):
    """Round the marks (blur `rnd` units, cut at half: no detail finer than that), drop marks under min_on and
    gaps under min_off square units (labelled on a wrapped copy, so marks across the tile edge count whole)."""
    import cv2
    from scipy.ndimage import gaussian_filter
    m = gaussian_filter((ink > 0.5).astype(np.float32), rnd * U, mode="wrap") > 0.5
    pad = _WN // 4
    for val, area, conn in ((True, min_on, 8), (False, min_off, 4)):
        mm = np.pad((m == val).astype(np.uint8), pad, mode="wrap")
        n, l, st, _ = cv2.connectedComponentsWithStats(mm, connectivity=conn)
        small = (np.isin(l, np.nonzero(st[:, 4] < area * U * U)[0]) & (mm > 0))[pad:-pad, pad:-pad]
        m[small] = not val
    return np.clip(gaussian_filter(m.astype(np.float32), 0.06 * U, mode="wrap"), 0, 1)


@lru_cache(maxsize=1)
def _rings():
    """The marble's 50% outlines in panel units, resampled every 0.04 and smoothed along their length (0.2 units): marks, holes in marks,
    and islands inside holes (told apart by winding, then by containment)."""
    import cv2
    from scipy.ndimage import gaussian_filter1d
    from skimage.measure import find_contours
    F = np.pad(_field(), 1, constant_values=0.0)
    outer, holes = [], []
    for C in find_contours(F, 0.5):
        P = np.c_[(C[:, 1] - 0.5) / U, (C[:, 0] - 0.5) / U]
        if len(P) < 8:
            continue
        P = _even(P[:-1] if np.hypot(*(P[0] - P[-1])) < 1e-6 else P, 0.04)
        P = np.c_[gaussian_filter1d(P[:, 0], 5, mode="wrap"), gaussian_filter1d(P[:, 1], 5, mode="wrap")]
        (outer if _area(P) < 0 else holes).append(P)
    if holes and outer and max(abs(_area(h)) for h in holes) > max(abs(_area(o)) for o in outer):
        outer, holes = holes, outer
    hc = [h.astype(np.float32).reshape(-1, 1, 2) for h in holes]
    hb = [(h.min(0), h.max(0)) for h in holes]
    marks, isl = [], []
    for P in outer:
        p = P[0]
        inside = any((b[0] <= p).all() and (p <= b[1]).all() and cv2.pointPolygonTest(c, (float(p[0]), float(p[1])), False) > 0
                     for c, b in zip(hc, hb))
        (isl if inside else marks).append(P)
    return marks, holes, isl


def _even(P, step):
    """A closed ring resampled every `step` units."""
    Q = np.vstack([P, P[:1]])
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]
    t = np.linspace(0, d[-1], max(8, int(d[-1] / step)), endpoint=False)
    return np.c_[np.interp(t, d, Q[:, 0]), np.interp(t, d, Q[:, 1])]


def _area(P):
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


@el(102, "Royal blue marble with white blades", BL, "panel", colors=_C102, role="a", mirror=True, z=10,
    texture=["none", 0, 0])
def _(k):
    for n in ("b1", "b2"):
        k.poly(_G[n])


def _spike():
    s = _G["spike"]
    p0, c1, c2, p3 = (np.array(s[n], float) for n in ("tip", "c1", "c2", "r3"))
    t = np.linspace(0, 1, 160)[:, None]
    right = (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3
    return np.vstack([right, [s["l3"]]])


@el("102b", "Light blue hem spikes", SK, "panel", role="b", mirror=True, z=9)
def _(k):
    k.poly(_spike())


@el("102c", "Light blue liquid marble", NA, "panel", role="b", mirror=False, z=1)
def _(k):
    for P in _rings()[0]:
        k.poly(P)


@el("102d", "Marble gaps", NA, "panel", role="m", mirror=False, z=2)
def _(k):
    for P in _rings()[1]:
        k.poly(P)


@el("102e", "Marble islands in the gaps", NA, "panel", role="b", mirror=False, z=3)
def _(k):
    for P in _rings()[2]:
        k.poly(P)
