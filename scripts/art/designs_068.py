"""Design 68: white jersey with blue tribal blades rising from the hem, pale grey blades hanging from the shoulders,
and a soft grey diagonal halftone over the body
(reference "esport template/images/103_1004795366873146373.jpg", 905 x 1200 px). Mirrored about the centre.

Measured (scratch scripts in scratchpad d068/: clean.py, ht3-5.py, env.py):
  colours   white #fefefe, blue #0000ca (flat median), grey blades #e4e4e4, halftone dots #e4e4e4 (cores of full
            dots), left/right correlation of the halftone cover 0.998 (symmetric).
  blades    a cleaned flat-colour copy (soft blue / grey membership; grey regions under 600 px = loose dots dropped,
            dots touching the grey blades removed by a 7 px opening whose elongated leftovers (needle tips, aspect
            > 2.2) are put back,
            the "BACKGROUND VECTOR" box and the 1 px mock-up frame masked) fitted with checks/fit_shapes.py on the
            left half (organic, corner 50, smoothed 2 px, worst fit 0.6 px): ref_data/d068.json "blue", "gray".
  halftone  square lattice turned 45 deg: sites at x + y = -3.153 + 22.14 i, x - y = -0.592 + 22.14 j px
            (2D Fourier peak at 1/22.14 px^-1 along both diagonals, phase from the complex response), so the
            nearest dots are 11.07 px apart diagonally; moved 0.5 px right so a dot column sits on the centre line
            (the halftone is symmetric), then drawn on the left half and mirrored. Per site the inked share of its cell was measured, then only
            its smooth cover field kept ("env", gaussian sigma 12 px, sampled every 5 px). The dots are my own
            regular discs on that lattice: radius sqrt(cover * cell / pi) - 0.6 px (antialias ring), none under the
            blades. Dots are under one unit across, so at the 0.1-unit path precision they are slightly faceted.
Lettering box, logos and frame are not drawn.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import TX

_W, _H = 905, 1200
_SX, _SY = 100 / _W, 125 / _H
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d068.json")) as _f:
    _D = json.load(_f)
_C68 = ["#fefefe", "#0000ca", "#e4e4e4", "#0000ca"]
_P = 11.07
_CX_SHIFT = 0.0
_SU0, _SV0 = -3.153 + 0.5 + _CX_SHIFT, -0.592 + 0.5 + _CX_SHIFT
_CELL = 2 * _P * _P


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
    # shapes closed along the panel border (and the masked 1 px frame): run them out past it
    P[P[:, 0] < 0.8, 0] -= 1.5
    P[P[:, 1] < 0.8, 1] -= 1.5
    P[P[:, 1] > 124.4, 1] += 1.5
    return P


def _draw(k, layer):
    for r in _D[layer]:
        if not r["hole"]:
            k.poly(_outline(r))


_CACHE = {}


def _blades_mask():
    """Both blade layers rasterised (both sides) at 1 px per reference px, with distance to them."""
    if "m" not in _CACHE:
        import cv2
        from scipy import ndimage
        m = np.zeros((_H, _W), np.uint8)
        for layer in ("blue", "gray"):
            for r in _D[layer]:
                if r["hole"]:
                    continue
                P = _outline(r) / [_SX, _SY]
                for Q in (P, np.c_[_W - P[:, 0], P[:, 1]]):
                    cv2.fillPoly(m, [np.round(Q * 16).astype(np.int32)], 1, cv2.LINE_AA, shift=4)
        _CACHE["m"] = ndimage.distance_transform_edt(1 - m)
    return _CACHE["m"]


@el(68, "Blue tribal blades with grey shoulder blades", BL, "panel", colors=_C68, role="a", mirror=True, z=3,
    texture=["none", 0, 0])
def _(k):
    _draw(k, "blue")


@el("068b", "Pale grey shoulder blades", BL, "panel", role="b", mirror=True, z=2)
def _(k):
    _draw(k, "gray")


_CLOUD = 0.5   # cloud strength, tuned so the 20 px block contrast matches the reference


def _clouds():
    """My own soft clouds (seeded noise, blobs ~60 px like the reference's), unit standard deviation."""
    if "n" not in _CACHE:
        from scipy import ndimage
        st = _D["step"]
        rng = np.random.default_rng(6808)
        N = ndimage.gaussian_filter(rng.normal(size=(_H // st + 2, _W // st + 2)), 15 / st, mode="wrap")
        _CACHE["n"] = (N - N.mean()) / N.std()
    return _CACHE["n"]


_LEVELS = [(0, 11, "#f6f6f6"), (11, 17, "#f0f0f0"), (17, 23, "#eaeaea"), (23, 99, "#e4e4e4")]


def _dots(k, lo, hi):
    from scipy import ndimage
    st = _D["step"]
    I, J = np.meshgrid(np.arange(-5, 110), np.arange(-60, 60))
    su, sv = _SU0 + 2 * _P * I, _SV0 + 2 * _P * J
    x, y = ((su + sv) / 2).ravel(), ((su - sv) / 2).ravel()
    m = (x > -6) & (x < _W / 2 + 0.01) & (y > -6) & (y < _H + 6)  # left half and the centre column
    x, y = x[m], y[m]
    dep = ndimage.map_coordinates(np.asarray(_D["depth"], float), [y / st, x / st], order=1, mode="nearest")
    cov = ndimage.map_coordinates(np.asarray(_D["cover"], float), [y / st, x / st], order=1, mode="nearest")
    n = ndimage.map_coordinates(_clouds(), [y / st, x / st], order=1, mode="nearest")
    cov = np.clip(cov * (1 + _CLOUD * n), 0, 0.68)
    dep = np.clip(dep * (1 + 0.6 * _CLOUD * n), 0, 30)
    r = np.sqrt(np.clip(cov, 0, 1) * _CELL / np.pi)
    d = _blades_mask()
    free = d[np.clip(np.round(y).astype(int), 0, _H - 1), np.clip(np.round(x).astype(int), 0, _W - 1)] > r + 1
    sel = free & (r >= 1.0) & (dep >= lo) & (dep < hi)
    sm = (_SX + _SY) / 2
    for xi, yi, ri in zip(x[sel], y[sel], r[sel]):
        n = 8 if ri < 4.5 else 10
        t = np.linspace(0, 2 * np.pi, n, endpoint=False)
        k.poly(np.c_[xi * _SX + ri * sm * np.cos(t), yi * _SY + ri * sm * np.sin(t)])


def _level(i):
    lo, hi, col = _LEVELS[i]

    @el(f"068{'cdef'[i]}", f"Grey diagonal halftone, tone {i + 1}", TX, "panel", role=col, mirror=True, z=1)
    def _(k):
        _dots(k, lo, hi)


for _i in range(len(_LEVELS)):
    _level(_i)
