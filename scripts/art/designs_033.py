"""Design 33: charcoal radial shard burst with yellow claw slashes, grunge streaks and halftone
(reference "esport template/images/044_660621839112934699.jpg", 436 x 626 px). Asymmetric (mirror=False).

Measured (scratch scripts: scratchpad d033/: col.py, clean.py, ht.py, env.py, ring.py, lat.py):
  colours   k-means: dark #1b1b1c, base #2b2c2f, mid #383a3e, light #525459, yellow #f7db46 (fit's mean),
            halftone dots ~ (100,103,109), rings (98,99,94), dots on yellow #6c5714.
  shards    the four greys smoothed (one-hot gaussian sigma 3 px, components under 300 px merged) and fitted with
            checks/fit_shapes.py (organic, worst 0.8 px): ref_data/d033.json "fit" dark / mid / light.
  yellow    fitted straight from the reference (organic, close 5 px to swallow its dots, worst 0.59 px).
  burst     the grunge streaks point to (224.4, 294.1) px (structure-tensor least squares).
  halftone  lattice a (7.07, 2.90) px, b (1.93, 7.42) px (autocorrelation, 3 areas agree), dot phase from the
            strongest response; dot strength per site smoothed into "env.dot" (sigma 9 px). Dots inside the lower
            yellow hook share the phase (circular mean 0.85 / 0.95); cover rises from 0 at y 450 px to 0.26 at
            540 and falls to 0.08 at the hem.
  rings     ring template matches (83) on the same lattice with their own phase; drawn from their density only.
  grunge    residual chips per colour (pixels of a grey that the smoothed shapes do not hold) give cover maps
            "env.dark/mid/light" (sigma 8 px). Drawn as my own radial-streak noise thresholded to that cover.
SPONSOR and the small logo are masked out while measuring and not drawn.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import NA, TX

_W, _H = 436, 626
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d033.json")) as _f:
    _D = json.load(_f)
_C33 = ["#2b2c2f", "#f7db46", "#525459", "#f1efdd"]
_SX, _SY = 100 / _W, 125 / _H
_SM = (_SX * _SY) ** 0.5
_A = np.array([7.07, 2.90])
_B = np.array([1.93, 7.42])
_DOT_OFF = np.array([0.5, 5.75])
_CEN = np.array([224.4, 294.1])


def _u(P):
    return np.asarray(P, float) * [_SX, _SY]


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
    # shapes closed along the panel border: run them out past it
    P[P[:, 0] < 0.4, 0] -= 1.5
    P[P[:, 0] > 99.6, 0] += 1.5
    P[P[:, 1] < 0.4, 1] -= 1.5
    P[P[:, 1] > 124.6, 1] += 1.5
    return P


def _draw(k, layer, holes=False):
    for r in _D["fit"][layer]:
        if r["hole"] == holes:
            k.poly(_outline(r))


def _env(name, x, y):
    from scipy import ndimage
    E = np.asarray(_D["env"][name], float)
    st = _D["env"]["step"]
    return ndimage.map_coordinates(E, [np.asarray(y) / st, np.asarray(x) / st], order=1, mode="nearest")


def _sites(off):
    M = np.array([_A, _B]).T
    Mi = np.linalg.inv(M)
    C = np.array([[-10, -10], [_W + 10, -10], [-10, _H + 10], [_W + 10, _H + 10]]) - off
    ij = (Mi @ C.T).T
    I, J = np.meshgrid(np.arange(int(ij[:, 0].min()) - 1, int(ij[:, 0].max()) + 2),
                       np.arange(int(ij[:, 1].min()) - 1, int(ij[:, 1].max()) + 2))
    P = off + I.ravel()[:, None] * _A + J.ravel()[:, None] * _B
    m = (P[:, 0] > -4) & (P[:, 0] < _W + 4) & (P[:, 1] > -4) & (P[:, 1] < _H + 4)
    return P[m]


def _disc(k, x, y, r, n=24):
    # round on the jersey: centre mapped to panel units, radius by the mean px-to-unit scale
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    c, ru = _u([x, y]), r * _SM
    k.poly(np.c_[c[0] + ru * np.cos(t), c[1] + ru * np.sin(t)])


_CACHE = {}


def _yellow_mask():
    """The fitted yellow, rasterised at 4 px per reference px, with its distance to the edge (px)."""
    if "ym" in _CACHE:
        return _CACHE["ym"]
    import cv2
    from scipy import ndimage
    s = 4
    m = np.zeros((_H * s, _W * s), np.uint8)
    for r in _D["fit"]["yellow"]:
        P = _outline(r) / [_SX, _SY] * s
        cv2.fillPoly(m, [np.round(P * 16).astype(np.int32)], 1, cv2.LINE_AA, shift=4)
    d = ndimage.distance_transform_edt(m) / s
    _CACHE["ym"] = (m, d, s)
    return _CACHE["ym"]


def _in_yellow(P, margin):
    m, d, s = _yellow_mask()
    xi = np.clip(np.round(P[:, 0] * s).astype(int), 0, m.shape[1] - 1)
    yi = np.clip(np.round(P[:, 1] * s).astype(int), 0, m.shape[0] - 1)
    return d[yi, xi] > margin


# ── grunge chips: my own scatter of thin tapered quads pointing at the burst centre ──
# Measured chip shapes (residual components, >= 6 px): length median 8.1 px (IQR 5.5-13), width 3.0 px (2.1-5.0),
# major axis within ~22 deg of the radial direction (median), so lengths/widths are log-normal (sigma 0.64) and the
# angle is radial + normal(0, 30 deg). Count per spot = measured cover / mean chip area.
_LEN_MED, _WID_MED, _LSIG = 8.1, 3.0, 0.64
_CHIP_AREA = _LEN_MED * _WID_MED * 0.86 * np.exp(_LSIG ** 2)  # quad area mean (0.86: taper)


def _chips(k, name, gain, seed):
    rng = np.random.default_rng(seed)
    st = 4.0  # candidate grid, px
    gy, gx = np.mgrid[st / 2:_H:st, st / 2:_W:st]
    x = gx.ravel() + rng.uniform(-st / 2, st / 2, gx.size)
    y = gy.ravel() + rng.uniform(-st / 2, st / 2, gx.size)
    cov = np.clip(_env(name, x, y) * gain, 0, 0.9)
    lam = -np.log(1 - cov) * st * st / _CHIP_AREA  # expected chips per cell (overlap-corrected)
    keep = rng.random(x.size) < lam
    x, y = x[keep], y[keep]
    n = x.size
    L = _LEN_MED * np.exp(rng.normal(0, _LSIG, n))
    Wd = np.clip(_WID_MED * np.exp(rng.normal(0, _LSIG, n)) * (L / _LEN_MED) ** 0.35, 1.4, None)
    Wd = np.minimum(Wd, L * 0.8)
    # radial direction in panel units, back to px
    dx, dy = (x - _CEN[0]) * _SX, (y - _CEN[1]) * _SY
    th = np.arctan2(dy, dx) + rng.normal(0, np.radians(30), n)
    for xi, yi, li, wi, t, tp in zip(x, y, L, Wd, th, rng.uniform(0.55, 1.0, n)):
        # in panel units so the quad is square-cornered on the jersey
        c = np.array([xi * _SX, yi * _SY])
        d = np.array([np.cos(t), np.sin(t)])
        nrm = np.array([-d[1], d[0]])
        lu, wu = li * (_SX + _SY) / 2, wi * (_SX + _SY) / 2
        a, b = c - d * lu / 2, c + d * lu / 2
        k.poly([a + nrm * wu / 2, b + nrm * wu * tp / 2, b - nrm * wu * tp / 2, a - nrm * wu / 2])


# ── pieces ──
@el(33, "Charcoal burst with yellow claw slashes", SH, "panel", colors=_C33, role="a", mirror=False, z=20,
    texture=["none", 0, 0])
def _(k):
    _draw(k, "yellow")


@el("033b", "Mid-grey shards", SH, "panel", role="#383a3e", mirror=False, z=2)
def _(k):
    _draw(k, "mid")


@el("033c", "Base-grey gaps in the shards", SH, "panel", role="m", mirror=False, z=3)
def _(k):
    _draw(k, "mid", holes=True)


@el("033d", "Light-grey shards", SH, "panel", role="b", mirror=False, z=4)
def _(k):
    _draw(k, "light")


@el("033e", "Dark shards", SH, "panel", role="#1b1b1c", mirror=False, z=5)
def _(k):
    _draw(k, "dark")


@el("033f", "Mid-grey grunge chips", NA, "panel", role="#383a3e", mirror=False, z=8)
def _(k):
    _chips(k, "mid", 1.0, 3301)


@el("033g", "Base-grey grunge chips", NA, "panel", role="m", mirror=False, z=9)
def _(k):
    _chips(k, "base", 1.0, 3302)


@el("033h", "Dark grunge chips", NA, "panel", role="#1b1b1c", mirror=False, z=10)
def _(k):
    _chips(k, "dark", 1.0, 3303)


_DOT_FULL = 45.0   # site contrast that means a full dot (strong lower-right area)
_DOT_RMAX = 2.1    # px


@el("033i", "Grey halftone over the burst", TX, "panel", role="#5f6268", mirror=False, z=12)
def _(k):
    P = _sites(_DOT_OFF)
    e = _env("dot", P[:, 0], P[:, 1])
    r = _DOT_RMAX * np.sqrt(np.clip((e - 6) / (_DOT_FULL - 6), 0, 1))
    keep = (r >= 1.1) & ~_in_yellow(P, 0)
    for (x, y), rr in zip(P[keep], r[keep]):
        _disc(k, x, y, rr)


@el("033j", "Olive rings in the upper shards", TX, "panel", role="#8a8462", mirror=False, z=13)
def _(k):
    from scipy import ndimage
    R = np.asarray(_D["rings"], float)
    acc = np.zeros((_H, _W))
    acc[R[:, 1].astype(int), R[:, 0].astype(int)] = 1
    dens = ndimage.gaussian_filter(acc, 9) * (_A[0] * _B[1] - _A[1] * _B[0])  # rings per lattice cell
    ph = np.array([1.62, -1.68])
    P = _sites(ph)
    d = ndimage.map_coordinates(dens, [P[:, 1], P[:, 0]], order=1, mode="constant")
    hsh = (np.sin(P[:, 0] * 12.9898 + P[:, 1] * 78.233) * 43758.5453) % 1  # own fixed ordering
    keep = (hsh < d * 2.4) & ~_in_yellow(P, 0)
    # one C-shaped ring each (the reference mixes whole rings and open Cs): a 300-degree arc, gap turned by a hash
    for (x, y), hv in zip(P[keep], hsh[keep]):
        g0 = hv * 37.0 % 1 * 2 * np.pi
        t = g0 + np.linspace(0.35, 2 * np.pi - 0.35, 25)
        c = _u([x, y])
        out = np.c_[c[0] + 2.6 * _SM * np.cos(t), c[1] + 2.6 * _SM * np.sin(t)]
        inn = np.c_[c[0] + 1.5 * _SM * np.cos(t), c[1] + 1.5 * _SM * np.sin(t)]
        k.poly(np.vstack([out, inn[::-1]]))


@el("033k", "Dark halftone in the lower yellow hook", TX, "panel", role="#6c5714", mirror=False, z=21)
def _(k):
    P = _sites(_DOT_OFF)
    cover = np.interp(P[:, 1], [450, 480, 520, 545, 580, 605, 626], [0, 0.11, 0.24, 0.27, 0.17, 0.1, 0.09])
    cell = _A[0] * _B[1] - _A[1] * _B[0]
    r = np.sqrt(cover * cell / np.pi)
    keep = (r >= 0.9) & _in_yellow(P, 0.5) & (P[:, 0] > 250)
    rr = np.minimum(r, _yellow_mask()[1][np.clip(np.round(P[:, 1] * 4).astype(int), 0, _H * 4 - 1),
                                          np.clip(np.round(P[:, 0] * 4).astype(int), 0, _W * 4 - 1)] - 0.4)
    for (x, y), v in zip(P[keep], rr[keep]):
        if v >= 0.9:
            _disc(k, x, y, v)
