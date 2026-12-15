"""Design 111: white jersey with five sky-blue vertical stripes; the white stripes carry a blue wash that fades out
down the body under white peeling-paint grunge, and the blue stripes pick up light grunge that strengthens toward
the hem (reference "esport template/images/179_884675920577898842.jpg", 1298 x 1920 px). Left out: the "JERSEY
SPORT BACKGROUND VECTOR" lettering.

Units: x = X * 100/1298, y = Y * 125/1920 (reference px). Measured (scratchpad d111/, numbers in ref_data/d111.json):
  stripes   ten stripe edges from the column mean of |dR/dx| over all rows (sub-pixel peaks): 101.79 / 223.05,
            344.86 / 466.09, 587.94 / 709.26, 830.99 / 952.31, 1074.01 / 1195.82; period 243.1 px, width 121.3 px
            (exactly half), centred on 648.6 px (the panel centre, 0.03 units off): stripe centres 50 + 18.729 k
            units, half-width 4.674 units. Blue #019fe8.
  wash      inside the white stripes the ground under the grunge is the stripe blue at opacity a(y) (from the
            modal tone of 30-row bands: R = 255 - 254 a, G and B agree): a = 0.874 from the top down to y 225 px,
            then linear to 0.07 at y 1185 px (slope 0.000843 / px, rms 0.01), then gone. Drawn as 18 nested
            rectangles whose stacked opacities give the measured a at each band's middle.
  light     in the blue stripes the grunge shows as white at opacity b(y): 0 at y 625 px, linear to 0.874 at
            y 1360 px, 0.874 below (mark tone [223,243,252] = white over the blue at 0.874). Each mark takes the
            opacity of the band holding its centre (13 bands + the bottom), so no mark is cut across.
  coverage  white-mark share in the white stripes 0.45 (top 100 px), 0.2 (y 120-330), 0.35-0.4 (y 360-1110);
            light-mark share in the blue stripes 0.38 (y 630-930), 0.5 (y 960-1290), 0.68 (y 1350-1560), 0.55
            (y 1590-1770), 0.72 (y 1800-1920). Marks: angular chips 0.5-3 units, blobs up to ~7 units near the hem.
  texture   my own, seeded (none of the reference's marks are fitted or copied): a multi-octave smoothed-noise
            field (larger features toward the hem), thresholded row by row at the measured coverage, its outlines
            simplified into angular chips (holes kept, joined to their outline by a zero-width slit), plus
            seeded flecks. Coverage curves recalibrated so each 120 px band's mean tone matches the reference.
Verify (render at 8 px/unit vs reference, lettering masked): band mean red level, white stripes 137/105/154/175/207
vs 149/109/164/184/201 (top five bands), blue stripes within 20 levels in every band; nearest-colour IoU white 0.65,
blue 0.67, light 0.30 (the grunge is my own, so per-mark overlap is not expected). Path data 152 KB in 34 pieces.
Zoom check at 20 px/unit: straight stripe edges, clean angular chips, no ripple; the wash's 18 opacity steps show
as faint bands at zoom only.
"""
import json
import os

import numpy as np
from scipy.ndimage import gaussian_filter
from skimage.measure import find_contours

from elements import *  # noqa: F401,F403
from vectorkit import area, clip_rect, rdp

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d111.json")) as _f:
    _D = json.load(_f)

_SX, _SY = 100 / 1298, 125 / 1920
_PER = _D["period_px"] * _SX
_HW = _D["width_px"] / 2 * _SX
_C111 = ["#ffffff", "#019fe8", "#dff3fc", "#0b0b0b"]


def _blue_cols():
    return [(50 + k * _PER - _HW, 50 + k * _PER + _HW) for k in range(-2, 3)]


def _white_cols():
    b = _blue_cols()
    return [(-1, b[0][0])] + [(b[i][1], b[i + 1][0]) for i in range(4)] + [(b[4][1], 101)]


# ───────── the wash in the white stripes ─────────

_A_TOP, _Y_A0, _Y_A1, _A_END = _D["wash"]["a_top"], _D["wash"]["y0_px"], _D["wash"]["y1_px"], _D["wash"]["a_end"]
_NW = 18


def _wash_a(Y):
    t = np.clip((Y - _Y_A0) / (_Y_A1 - _Y_A0), 0, 1)
    return _A_TOP + (_A_END - _A_TOP) * t


def _wash_layers():
    """(bottom y in units, opacity) of nested rectangles from the top: band j (between edges) composites to a."""
    edges = np.linspace(_Y_A0, _Y_A1, _NW + 1)[1:]          # bottoms of layers 0.._NW-1 (px)
    tops = np.concatenate([[0], edges[:-1]])
    target = [_A_TOP] + [float(_wash_a((t + b) / 2)) for t, b in zip(tops[1:], edges[1:])]
    # region r (0.._NW-1) covered by layers r.._NW-1
    alpha = [0.0] * _NW
    below = 0.0
    for r in range(_NW - 1, -1, -1):
        alpha[r] = 1 - (1 - target[r]) / (1 - below)
        below = target[r]
    return [(float(e) * _SY, a) for e, a in zip(edges, alpha)]


# ───────── the grunge (my own, seeded) ─────────

_G = 0.12  # field grid (units)


def _cov(Yu, kind):
    pts = np.array(_D["coverage_" + kind])  # [y px, share]
    return np.interp(Yu / _SY, pts[:, 0], pts[:, 1])


_CACHE = {}


def _keyhole(outers, holes):
    """Join each hole into its outline with a zero-width slit, so every mark is one ring (non-zero fill)."""
    import cv2
    rings = [o.copy() for o in outers]
    cont = [o.astype(np.float32).reshape(-1, 1, 2) for o in outers]
    for h in sorted(holes, key=lambda h: -abs(area(h))):
        own = [i for i, c in enumerate(cont) if cv2.pointPolygonTest(c, (float(h[0][0]), float(h[0][1])), False) > 0]
        if not own:
            continue
        i = min(own, key=lambda i: abs(area(outers[i])))
        R = rings[i]
        d = np.hypot(*(R[:, None, :] - h[None, :, :]).transpose(2, 0, 1))
        a, b = np.unravel_index(np.argmin(d), d.shape)
        hr = h[::-1] if (area(h) > 0) == (area(R) > 0) else h   # hole runs against the outline
        b = len(h) - 1 - b if hr is not h else b
        hh = np.vstack([hr[b:], hr[:b + 1]])
        rings[i] = np.vstack([R[:a + 1], hh, R[a:]])
    return rings


def _grunge(kind):
    if kind in _CACHE:
        return _CACHE[kind]
    r = np.random.default_rng(111)
    nx, ny = int(102 / _G), int(127 / _G)
    yy = (np.arange(ny) * _G - 1)[:, None]

    def oct_(s):
        f = gaussian_filter(r.standard_normal((ny, nx)), s / _G, mode="wrap")
        return f / f.std()
    big = np.clip((yy - 40) / 70, 0, 1)  # bigger, rounder blobs toward the hem
    F = (0.55 + 0.9 * big) * oct_(1.5) + 0.8 * oct_(0.55) + (0.6 - 0.2 * big) * oct_(0.22)
    # threshold row by row at the measured coverage
    T = np.zeros(ny)
    for i in range(ny):
        band = F[max(0, i - 25): i + 26]
        T[i] = np.quantile(band, 1 - (_cov(yy[i, 0], kind) - 0.03))
    G = F - T[:, None]
    outers, holes = [], []
    Gp = np.pad(G, 1, constant_values=-5.0)
    for C in find_contours(Gp, 0.0):
        if len(C) < 4:
            continue
        P = (C[:, ::-1] - 1) * _G + [-1, -1]
        a = area(P)
        if abs(a) < 0.05:   # dust
            continue
        Q = rdp(np.vstack([P, P[:1]]), 0.12)[:-1]
        if len(Q) >= 3 and abs(area(Q)) > 0.04:
            (outers if a > 0 else holes).append(Q)
    marks = _keyhole(outers, holes)
    # flecks: small angular chips, denser where marks are
    for _ in range(5000):
        x, y = r.uniform(-1, 101), r.uniform(-1, 126)
        i, j = int((y + 1) / _G), int((x + 1) / _G)
        if not (0 <= i < ny and 0 <= j < nx) or G[i, j] > 0 or G[i, j] < -0.9:
            continue
        rad = r.uniform(0.15, 0.36)
        n = r.integers(4, 7)
        ang = np.sort(r.uniform(0, 2 * PI, n))
        rr = rad * r.uniform(0.6, 1.0, n)
        sq = r.uniform(0.5, 1.0)
        th = r.uniform(0, PI)
        v = np.c_[rr * np.cos(ang), rr * np.sin(ang) * sq]
        rot = np.array([[np.cos(th), -np.sin(th)], [np.sin(th), np.cos(th)]])
        marks.append(v @ rot.T + [x, y])
    # curling vine strokes, mostly in the lower body
    for _ in range(0):
        x0, y0 = r.uniform(0, 100), r.uniform(50, 122)
        th0 = r.uniform(0, 2 * PI)
        L = r.uniform(5, 11)
        turn = r.choice([-1, 1]) * r.uniform(0.15, 0.35)
        s = np.linspace(0, 1, 60)
        th = th0 + turn * np.cumsum(np.ones(60)) * L / 60 * (0.3 + 2.2 * s ** 2)
        pts = np.cumsum(np.c_[np.cos(th), np.sin(th)] * L / 60, 0) + [x0, y0]
        w = r.uniform(0.28, 0.5) * np.sin(PI * np.clip(s * 1.15, 0, 1)) ** 0.6 * (1 - 0.55 * s) + 0.02
        d = np.gradient(pts, axis=0)
        nrm = np.c_[-d[:, 1], d[:, 0]] / (np.hypot(*d.T)[:, None] + 1e-9)
        marks.append(np.vstack([pts + nrm * w[:, None], (pts - nrm * w[:, None])[::-1]]))
    _CACHE[kind] = marks
    return marks


def _clipped(kind, cols, y0, y1, sel=lambda m: True):
    out = []
    for m in _grunge(kind):
        if not sel(m):
            continue
        x_lo, x_hi = m[:, 0].min(), m[:, 0].max()
        for a, b in cols:
            if x_hi < a or x_lo > b:
                continue
            q = clip_rect(m, a, y0, b, y1)
            if q is not None and abs(area(q)) > 0.01:
                out.append(q)
    return out


# ───────── pieces ─────────

@el(111, "Sky-blue stripes with fading grunge wash", SP, "panel", colors=_C111, texture=["none", 0, 0], role="a", z=10, mirror=False)
def _(k):
    for a, b in _blue_cols():
        k.poly([[a, -1], [b, -1], [b, 126], [a, 126]])


def _wash_piece(i):
    yb, op = _wash_layers()[i]

    @el(f"111w{i:02d}", f"Blue wash step {i + 1}", SP, "panel", role="a", z=1 + i * 0.01, mirror=False, opacity=round(op, 4))
    def _(k):
        for a, b in _white_cols():
            k.poly([[a, -1], [b, -1], [b, yb], [a, yb]])


for _i in range(_NW):
    _wash_piece(_i)


@el("111g", "White peeling grunge", MA, "panel", role="m", z=2, mirror=False)
def _(k):
    for q in _clipped("w", _white_cols(), -1, _Y_A1 * _SY + 0.3):
        k.poly(q)


_LB0, _LB1, _LA, _NL = _D["light"]["y0_px"] * _SY, _D["light"]["y1_px"] * _SY, _D["light"]["a_max"], 13


def _light_piece(j):
    step = (_LB1 - _LB0) / _NL
    lo = _LB0 + j * step if j > 0 else -10
    hi = _LB0 + (j + 1) * step if j < _NL else 200
    op = _LA * min(1.0, (j + 0.5) / _NL) if j < _NL else _LA

    def sel(m, lo=lo, hi=hi):
        cy = m[:, 1].mean()
        return lo <= cy < hi

    @el(f"111l{j:02d}", f"Light grunge step {j + 1}", MA, "panel", role="m", z=11 + j * 0.01, mirror=False, opacity=round(op, 4))
    def _(k):
        for q in _clipped("b", _blue_cols(), _LB0, 126, sel):
            k.poly(q)


for _j in range(_NL + 1):
    _light_piece(_j)
