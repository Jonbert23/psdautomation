"""Design 21: black topographic-map jersey with purple stripes eaten by grunge, purple side claws, white chevrons and a
purple halftone over the lower body (reference "esport template/images/017_1087549010066360944.jpg", 696 x 980 px).

Mirrored about x 348.08 px (white line centres 297.70 / 398.51 and 108.61 / 209.33 / 486.72 / 587.56; purple
mask flip correlation 0.88 at zero shift, lower at +-1 px). "SPONSOR SPORT" and the small logo are not drawn
(masked out while measuring). Every number is measured in the reference's continuous pixels (pixel i spans i..i+1);
_u maps them to panel units (x 100/696, y 125/980). Scratch scripts: scratchpad d021/ (an1-an9.py, env.py).
  colours   black #030304, purple #614d9e (stripes, claw; k-means of the claw: (97,77,158) and a lighter inner
            crescent (111,86,162) = white at 0.07 over it), white #f9f9f9 with a grey sliver #cecece in the chevrons,
            dots (110,100,148) #6e6494, topographic lines grey 70 (local maxima, y 0-35 px)
  stripes   one centre stripe and one lower stripe a side, all the same: purple between two white lines whose centres
            are 50.38 px either side of the stripe centre (axis / 158.98 px), lines 7.43 px wide (coverage sums,
            sd 0.3 px over 130 rows). Centre stripe from the collar down, lower stripes up from the hem.
  grunge    purple fraction per 10-px row inside the stripe (measured): centre stripe 1 to y 135, 0.85 at 140-170,
            0.56 at 180, 0.38 at 205, 0.15 at 220, 0.05 at 240, specks to 330; lower stripes the same read upwards
            (1 at 800, 0.88 at 770, 0.5 at 750, 0.4 at 720-740, 0.12 at 710, 0.1 at 650, 0 above 630). Drawn as my own
            two-scale noise thresholded per row so its cover follows that profile.
  lines'    ends: dry-brush splits into three tapering strands (widths 0.32 / 0.24 / 0.30 of the line, gaps between),
            tuned to the measured white cover per row (centre: full to 150, 0.75 at 180, 0.45 at 205, 0.08 at 245,
            gone by 320; lower: full from 765 down, 0.47 at 730, 0.15 at 700, tips to 615).
  shapes    claw (purple), its light inner crescent, the chevron (white) and its grey sliver: checks/fit_shapes.py,
            organic, worst fit 0.58 px (ref_data/d021.json "fit").
  halftone  square grid in the reference's pixels, pitch 7.89 px both ways (Fourier over y 430-980), dots up to
            r 2.4 px. Density = the measured dot cover smoothed (sigma 14 px, mirror-averaged, holes under the
            stripes filled with sigma 45; ref_data/d021.json "env", every 8 px), broken up by my own blotchy noise.
  topo      own procedural contour map (iso-lines of smooth periodic noise), line 0.34 units, mean spacing 2.1
            units (reference line length per area 0.065 / px). Brightness falls from 70 at the top to 22 at y 620 px
            and ~18 below: one full layer at 0.26 plus one fading from the collar (band at y 0, 85.6 units).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import NA, T, TX, iso_lines, pat
from vectorkit import noise

_W, _H = 696, 980
_AX = 348.08
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d021.json")) as _f:
    _D = json.load(_f)
_C21 = ["#030304", "#614d9e", "#6e6494", "#f9f9f9"]


def _u(P):
    return np.asarray(P, float) * [100 / _W, 125 / _H]


def _ux(x):
    return x * 100 / _W


def _uy(y):
    return y * 125 / _H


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
    # the fit closes shapes along the panel's left edge: run that side out past the edge
    P[P[:, 0] < 0.6, 0] -= 1.5
    return P


def _draw(k, layer):
    for r in _D["fit"][layer]:
        if not r["hole"]:
            k.poly(_outline(r))


# ── stripes ──
_HALF = 50.38      # line centre from the stripe centre, px
_LW = 7.43         # line width, px
_STRIPES = [(_AX, "top"), (_AX - 189.1, "low")]


def _interp(y, prof):
    ys, vs = zip(*prof)
    return np.interp(y, ys, vs)


_PROF_TOP = [(0, 1), (135, 1), (140, 0.88), (170, 0.85), (180, 0.56), (190, 0.45), (205, 0.38), (220, 0.17),
             (232, 0.07), (245, 0.04), (300, 0.03), (330, 0)]
_PROF_LOW = [(620, 0), (640, 0.04), (650, 0.12), (665, 0.07), (680, 0.02), (700, 0.07), (712, 0.13), (722, 0.36),
             (740, 0.4), (752, 0.5), (765, 0.74), (775, 0.88), (800, 0.97), (980, 1)]


_GCACHE = {}


def _grunge(key, cx, prof, y0, y1, seed, sym):
    """Purple speckle inside a stripe, cover per row following prof: my own two-scale noise (blotches ~10 px,
    speckle ~3 px in the reference) thresholded at the row's quantile. Returned as smooth level-set outlines
    (marching squares on the smooth field, 0.25 px grid) sorted by nesting: depth 1 purple, 2 black, 3 purple..."""
    if key in _GCACHE:
        return _GCACHE[key]
    from scipy import ndimage
    from skimage.measure import find_contours
    q = 0.25
    xs = np.arange(cx - _HALF, cx + _HALF + q / 2, q)
    ys = np.arange(y0, y1 + q / 2, q)
    n = 1024
    f = 0.62 * noise(n, 24, seed) + 0.38 * noise(n, 80, seed + 1)
    jj = np.round((np.abs(xs - cx) if sym else xs - xs[0]) / q).astype(int) % n
    ii = np.arange(len(ys)) % n
    g = f[np.ix_(ii, jj)]
    srt = np.sort(f.ravel())
    cover = _interp(ys, prof)
    thr = srt[np.clip(((1 - cover) * (srt.size - 1)).astype(int), 0, srt.size - 1)]
    h = g - thr[:, None]
    h[cover >= 0.999] = np.abs(h).max() + 1
    h = np.pad(h, 1, constant_values=-1.0)
    lab, nl = ndimage.label(h > 0)
    blab, nb = ndimage.label(h <= 0)
    L = np.where(h > 0, lab, -blab)  # purple components +, black -
    # levels: outside black = 0, then alternate by adjacency
    pairs = set()
    for A, B in ((L[:, :-1], L[:, 1:]), (L[:-1], L[1:])):
        m = A != B
        pairs |= set(zip(A[m].tolist(), B[m].tolist()))
    adj = {}
    for a_, b_ in pairs:
        adj.setdefault(a_, set()).add(b_)
        adj.setdefault(b_, set()).add(a_)
    level = {int(L[0, 0]): 0}
    front = [int(L[0, 0])]
    while front:
        nxt = []
        for c in front:
            for d in adj.get(c, ()):
                if d not in level:
                    level[d] = level[c] + 1
                    nxt.append(d)
        front = nxt
    out = []
    for C in find_contours(h, 0.0):
        if len(C) < 6:
            continue
        P = C[:, ::-1] - 1  # (x, y) samples, unpadded
        A = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]) * q * q
        if abs(A) < 0.6:  # under ~0.6 px^2 of the reference
            continue
        # the two components either side: sample off the contour's middle along its normal
        i = len(P) // 2
        t = P[(i + 1) % len(P)] - P[i - 1]
        nrm = np.array([-t[1], t[0]]) / (np.hypot(*t) + 1e-9)
        labs = []
        for sgn in (1, -1):
            px, py = np.round(P[i] + 1 + sgn * nrm * 0.8).astype(int)
            labs.append(int(L[np.clip(py, 0, L.shape[0] - 1), np.clip(px, 0, L.shape[1] - 1)]))
        lv = max(level.get(labs[0], 0), level.get(labs[1], 0))
        if lv == 0:
            continue
        out.append((lv, _u(np.c_[xs[0] + P[:, 0] * q, y0 + P[:, 1] * q])))
    _GCACHE[key] = out
    return out


def _draw_grunge(k, parts, odd):
    for lv, P in parts:
        if (lv % 2 == 1) == odd:
            k.poly(P[::2])


def _line_rect(xc, y0, y1):
    return _u([[xc - _LW / 2, y0], [xc + _LW / 2, y0], [xc + _LW / 2, y1], [xc - _LW / 2, y1]])


def _strands(k, xc, ys, ends, outer):
    """Dry-brush end of a white line: three strands across it (fractions of the width, from the outer side), each
    tapering to a point on its outer side at its own end row."""
    parts = [(0.0, 0.32), (0.38, 0.62), (0.70, 1.0)]
    sgn = -1 if outer == "left" else 1
    edge = xc + sgn * _LW / 2
    for (a, b), ye in zip(parts, ends):
        pa, pb = edge - sgn * a * _LW, edge - sgn * b * _LW
        k.poly(_u([[pa, ys], [pb, ys], [pa, ye]]))


def _halftone(k):
    E = np.array(_D["env"]["rows"])
    st = _D["env"]["step"]
    p = 7.89
    rng = np.random.default_rng(21)
    from scipy.ndimage import gaussian_filter
    ny, nx = 130, 46
    blot = gaussian_filter(rng.standard_normal((ny, nx)), 2.2, mode="wrap")
    fine = gaussian_filter(rng.standard_normal((ny, nx)), 0.7, mode="wrap")
    G = blot / blot.std() * 0.8 + fine / fine.std() * 0.45
    amax = np.pi * 2.4 ** 2 / p ** 2
    for i in range(ny):
        y = 5.2 + i * p
        if y < 420 or y > _H + 3:
            continue
        for j in range(nx):
            x = _AX - (j + 0.5) * p
            if x < -3:
                break
            fy, fx = min(y / st, E.shape[0] - 1.001), min(x / st, E.shape[1] - 1.001)
            iy, ix = int(fy), int(max(fx, 0))
            ty, tx = fy - iy, max(fx, 0) - ix
            e = (E[iy, ix] * (1 - ty) * (1 - tx) + E[iy + 1, ix] * ty * (1 - tx) + E[iy, ix + 1] * (1 - ty) * tx
                 + E[iy + 1, ix + 1] * ty * tx)
            a = np.clip(e * _DOT_GAIN * np.interp(y, *_ROWFIX) * (1 + G[i, j]), 0, amax)
            r = p * np.sqrt(a / np.pi)
            if r < 1.15:
                continue
            t = np.linspace(0, 2 * np.pi, 28, endpoint=False)
            k.poly(_u(np.c_[x + r * np.cos(t), y + r * np.sin(t)]))


_DOT_GAIN = 1.5
# per-height correction of the dot cover, from comparing the render's cover with the reference's (90-px rows)
_ROWFIX = ([452, 497, 542, 587, 632, 677, 722, 767, 812, 857, 902, 947, 992], [1.026, 1.568, 1.404, 1.878, 1.649, 5.511, 0.856, 0.488, 0.726, 4.589, 1.148, 0.565, 1.059])


@pat("d021-topo", "Topographic contour map", TX, "topographic contour map lines topo terrain", scale=1.0)
def _():
    k = T()
    f = noise(700, 3.2, 2101) + 0.38 * noise(700, 7.5, 2102)
    gy, gx = np.gradient(f)
    g = np.hypot(gx, gy)
    levels = 1 / (14.7 * np.median(g))  # mean spacing ~2.1 units (7 tile px a unit)
    k.field(iso_lines(f, levels, 2.4, offset=0.31, min_g=0.0))
    return k


@el(21, "Black topo with purple stripes and claws", BL, "panel", colors=_C21, role="a", mirror=True, z=6,
    texture=[["es-tx-d021-topo", 1.0, 0.26, "#464646"],
             ["es-tx-d021-topo", 1.0, 1.0, "#464646", 0, 0.856]])
def _(k):
    _draw(k, "claw")


@el("021i", "Light inner crescent of the claws", BL, "panel", role="l", mirror=True, z=7, opacity=0.07)
def _(k):
    _draw(k, "light")


@el("021d", "Purple halftone over the lower body", TX, "panel", role="b", mirror=True, z=1)
def _(k):
    _halftone(k)


@el("021s", "Purple stripes", PA, "panel", role="a", mirror=True, z=2)
def _(k):
    # centre stripe (left half, run 1.5 px past the axis) down to where the grunge starts; lower stripe up to it
    k.poly(_u([[_AX - _HALF, -8], [_AX + 1.5, -8], [_AX + 1.5, 136], [_AX - _HALF, 136]]))
    cx = _STRIPES[1][0]
    k.poly(_u([[cx - _HALF, 798], [cx + _HALF, 798], [cx + _HALF, _H + 8], [cx - _HALF, _H + 8]]))


def _gtop():
    return _grunge("top", _AX, _PROF_TOP, 130, 335, 2111, True)


def _glow():
    return _grunge("low", _STRIPES[1][0], _PROF_LOW, 615, 802, 2121, False)


@el("021g", "Grunge ends of the lower purple stripes", NA, "panel", role="a", mirror=True, z=3)
def _(k):
    _draw_grunge(k, _glow(), True)


@el("021h", "Black flecks in the lower stripes' grunge", NA, "panel", role="m", mirror=True, z=3.1)
def _(k):
    _draw_grunge(k, _glow(), False)


@el("021j", "Grunge end of the centre stripe", NA, "panel", role="a", mirror=False, z=3.2)
def _(k):
    _draw_grunge(k, _gtop(), True)


@el("021k", "Black flecks in the centre stripe's grunge", NA, "panel", role="m", mirror=False, z=3.3)
def _(k):
    _draw_grunge(k, _gtop(), False)


@el("021w", "White stripe edge lines with dry-brush ends", SP, "panel", role="l", mirror=True, z=4)
def _(k):
    xl = _AX - _HALF
    k.poly(_line_rect(xl, -8, 150))
    _strands(k, xl, 150, (320, 250, 225), "left")
    cx = _STRIPES[1][0]
    for xc, side in ((cx - _HALF, "left"), (cx + _HALF, "right")):
        k.poly(_line_rect(xc, 765, _H + 8))
        _strands(k, xc, 765, (615, 700, 715), side)


@el("021v", "White chevrons", SH, "panel", role="l", mirror=True, z=8)
def _(k):
    _draw(k, "chev")


@el("021e", "Grey sliver inside the chevrons", SH, "panel", role="#cecece", mirror=True, z=9)
def _(k):
    _draw(k, "grey")
