"""Design 22: black jersey in four greys: lightning blades, a speckled shoulder triangle, light claw marks and dark-grey
dry-brush streaks (reference "esport template/images/019_87398049014466560.jpg", 417 x 626 px).

Mirrored about x 208.5 px (grey-level flip correlation 0.998 at zero shift, 0.94 at +-1 px). No lettering or logos.
Every number is measured on the reference in its continuous pixels; panel units x 100/417, y 125/626. Scratch
scripts: scratchpad d022/ (clean.py, meas.py, spec*.json).
  tones     the grey-level histogram has exactly five peaks: 0 (base), 26, 51, 102, 179 (no colour at all).
            26 is drawn as the 51 accent at opacity 0.51, so it follows the template's accent.
  shapes    checks/fit_shapes.py, straight sides meeting at sharp corners (worst fit 0.6 px): the 51 shapes (the
            shoulder triangle and the long lightning blade, one region), the 102 inner blade, the 179 claw marks;
            the triangle's black flecks were closed over (9 px closing, holes under 400 px filled) before fitting.
            Dark-grey geometry (26): the zigzag band beside the blade, the thin line at the hem, the long needle
            from the triangle's tip and the narrow strip inside the triangle (rebuilt from its long straight sides
            only; its grunge notches dropped). ref_data/d022.json "fit", "fit26".
  streaks   the 26 dry-brush area at the shoulders and the 26 grunge low on the sides (19.5 % of the left half):
            its cover measured as a smooth map (sigma 7 px, holes under the lighter shapes filled with sigma 20;
            "maps.c26", every 4 px); drawn as my own streak noise (stretched 8 : 1 down the shirt) thresholded so
            its local cover follows that map; the black between the streaks is the base colour over it.
  flecks    black flecks on the triangle (3.2 % of the 51 area, densest low on the left): cover map ("maps.fleck",
            sigma 6 px), drawn as my own blotch noise thresholded to it.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import NA

_W, _H = 417, 626
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d022.json")) as _f:
    _D = json.load(_f)
_C22 = ["#000000", "#333333", "#666666", "#b3b3b3"]
_DARK = 26 / 51  # the 26 grey as the 51 accent over black


def _u(P):
    return np.asarray(P, float) * [100 / _W, 125 / _H]


def _bez(s):
    p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
    n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / 0.25)))
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    return ((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist()


def _outline(r):
    pts = []
    for s in r["segs"]:
        pts.extend([s[1]] if s[0] == "L" else _bez(s))
    P = np.array(pts, float)
    # sides the fit closed along the panel's left edge run out past it
    P[P[:, 0] < 0.5, 0] -= 1.5
    P[P[:, 1] > 124.6, 1] += 1.5
    P[P[:, 1] < 0.4, 1] -= 1.5
    return P


def _meet(p, q, a, b):
    p, q, a, b = (np.array(v, float) for v in (p, q, a, b))
    d0, d1 = q - p, b - a
    t = np.linalg.solve(np.array([d0, -d1]).T, a - p)
    return p + t[0] * d0


def _wedge():
    """The narrow dark-grey strip inside the triangle, from its fitted long sides (panel units, ref_data fit26
    region 0): left side through (22.16, 69.48)-(12.70, 45.54), right side through (17.15, 51.88)-(25.12, 71.94)
    (parallel within 0.2 degrees), top cut through (10.63, 45.20)-(13.29, 45.31), foot through (25.68, 78.38)-
    (27.88, 79.08). The grunge notches on its right side are left out."""
    L, R = ((22.16, 69.48), (12.70, 45.54)), ((17.15, 51.88), (25.12, 71.94))
    Tp, Bt = ((10.63, 45.20), (13.29, 45.31)), ((25.68, 78.38), (27.88, 79.08))
    return np.array([_meet(*L, *Tp), _meet(*R, *Tp), _meet(*R, *Bt), _meet(*L, *Bt)])


def _draw(k, regs):
    for r in regs:
        if not r["hole"]:
            k.poly(_outline(r))


def _map(name):
    M = np.array(_D["maps"][name], float)
    return M, _D["maps"]["step"]


def _levels(name, seed, sig_y, sig_x, mix, q=0.33, x1=211.0):
    """Outlines of {noise > threshold} over the left half, the threshold set per point from the measured cover map
    so the local cover follows it: smooth anisotropic noise (sigma sig_y down, sig_x across, reference px) plus a
    finer isotropic part for ragged edges; marching squares on a q-px grid. Returned with their nesting level:
    odd = ink, even = gaps inside it."""
    from scipy import ndimage
    from scipy.stats import norm
    from skimage.measure import find_contours
    M, st = _map(name)
    xs = np.arange(0, x1, q)
    ys = np.arange(0, _H + q / 2, q)
    rng = np.random.default_rng(seed)
    g = ndimage.gaussian_filter(rng.standard_normal((len(ys), len(xs))), (sig_y / q, sig_x / q), mode="reflect")
    g /= g.std()
    f = ndimage.gaussian_filter(rng.standard_normal((len(ys), len(xs))), (0.9 / q, 0.9 / q), mode="reflect")
    f /= f.std()
    g = (1 - mix) * g + mix * f
    g /= g.std()
    C = ndimage.map_coordinates(M, [ys[:, None] / st + 0 * xs[None, :], xs[None, :] / st + 0 * ys[:, None]], order=1, mode="nearest")
    C = np.clip(C, 0, 1)
    thr = norm.ppf(1 - np.clip(C, 1e-4, 1 - 1e-4))
    h = g - thr
    h[C < 0.01] = -5
    h[C > 0.995] = 5
    h = np.pad(h, 1, constant_values=-5.0)
    lab, _ = ndimage.label(h > 0)
    blab, _ = ndimage.label(h <= 0)
    L = np.where(h > 0, lab, -blab)
    adj = {}
    for A, B in ((L[:, :-1], L[:, 1:]), (L[:-1], L[1:])):
        m = A != B
        for a_, b_ in set(zip(A[m].tolist(), B[m].tolist())):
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
    for Cn in find_contours(h, 0.0):
        if len(Cn) < 6:
            continue
        P = Cn[:, ::-1] - 1
        A = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]) * q * q
        if abs(A) < 1.5:
            continue
        i = len(P) // 2
        t = P[(i + 1) % len(P)] - P[i - 1]
        nrm = np.array([-t[1], t[0]]) / (np.hypot(*t) + 1e-9)
        lv = 0
        for sgn in (1, -1):
            px, py = np.round(P[i] + 1 + sgn * nrm * 0.8).astype(int)
            lv = max(lv, level.get(int(L[np.clip(py, 0, L.shape[0] - 1), np.clip(px, 0, L.shape[1] - 1)]), 0))
        if lv:
            out.append((lv, _u(np.c_[P[:, 0] * q, P[:, 1] * q])))
    return out


_CACHE = {}


def _streaks():
    if "s" not in _CACHE:
        _CACHE["s"] = _levels("c26", 2201, 16.0, 2.2, 0.12)
    return _CACHE["s"]


def _flecks():
    if "f" not in _CACHE:
        _CACHE["f"] = _levels("fleck", 2202, 1.4, 1.4, 0.35)
    return _CACHE["f"]


def _draw_levels(k, parts, odd):
    for lv, P in parts:
        if (lv % 2 == 1) == odd:
            k.poly(P[::2])


@el(22, "Black lightning blades in four greys", BL, "panel", colors=_C22, role="a", mirror=True, z=4,
    texture=["none", 0, 0])
def _(k):
    _draw(k, _D["fit"]["t51"])


@el("022b", "Mid-grey inner blades", BL, "panel", role="b", mirror=True, z=6)
def _(k):
    _draw(k, _D["fit"]["t102"])


@el("022c", "Light grey claw marks", SH, "panel", role="l", mirror=True, z=7)
def _(k):
    _draw(k, _D["fit"]["t179"])


@el("022s", "Dark grey dry-brush streaks", NA, "panel", role="a", mirror=True, z=1, opacity=round(_DARK, 3))
def _(k):
    _draw_levels(k, _streaks(), True)


@el("022g", "Black gaps between the streaks", NA, "panel", role="m", mirror=True, z=2)
def _(k):
    _draw_levels(k, _streaks(), False)


@el("022d", "Dark grey bands and needles", PA, "panel", role="a", mirror=True, z=3, opacity=round(_DARK, 3))
def _(k):
    regs = _D["fit26"]["t26"]
    for i, r in enumerate(regs):
        if r["hole"]:
            continue
        k.poly(_wedge() if len(r["segs"]) > 20 else _outline(r))


@el("022f", "Black flecks on the shoulder triangles", NA, "panel", role="m", mirror=True, z=5)
def _(k):
    _draw_levels(k, _flecks(), True)
