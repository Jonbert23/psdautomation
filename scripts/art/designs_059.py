"""Design 59: black tech chevrons (reference 088_619737598760362775.jpg, 828 x 1472).

Every number comes from ref_data/d059.json, measured from the reference in its own pixels by line fits
(scratch tool fl.py / prep.py): mirrored about x 413.5 (flip correlation peak). Pixels map to the panel as
x * 100 / 828, y * 125 / 1472 (about the axis).
  slope      every diagonal runs at dy/dx = 0.938 px (long lines 0.9366-0.9376, chevrons 0.937-0.941)
  chevrons   six outlines, left side x 323.02, upper edge u = y - 0.938 x = -274.47 + 104.41 i (rms 0.02),
             63.94 tall; frames F1/F2, bands B1/B2 and lower frames from fixed-slope fits (see the json)
  lines      drawn 0.62 units wide (the measured 5.5-6.5 px lines, one width); opacity per line from
             (peak - ground) / (245 - ground), grouped 1.0 / 0.7 / 0.45 / 0.2; each bright line sits on a dark
             rim 0.13 units a side (the reference's 1 px near-black edge)
  streaks    the broken light streaks down x 40.6 / 125 / 207 / 243 / 287 from 2 px opacity runs (min 8 px)
  dashes     x 40.6 above y 420 and the seam: period 22.08, 11.6 long, centred 21.15 + k P
  ground     a shear-space segmentation (u = y - 0.938 x against x): 19 vertical bands, each cut into
             steps along u (optimal piecewise-constant fit), drawn as nested grey layers of one colour
  hatch      top zone u < 22: dark stripes slope 0.955, period 16.75 (vertical px), half filled, 22% black;
             lower centre (x >= 345, 480 < u < 1050): slope 0.9575, period 16.8, centred 8.27, 45% black
The lens-flare glints are left out.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from vectorkit import clip_rect

_D = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d059.json")))
_AX, _W, _H, _S = _D["axis"], _D["W"], _D["H"], _D["slope"]
_C59 = ["#060606", "#f5f5f5", "#c8c8c8", "#ffffff"]
_BVAL = 200.0       # the grey "b" colour's value: nested tone layers build up towards it
_LW = 0.62          # main line width (units)
_TW = 0.34          # thin streak / dash width (units)


def _u(P):
    P = np.asarray(P, float).reshape(-1, 2)
    return np.c_[(P[:, 0] - _AX) * 100 / _W + 50, P[:, 1] * 125 / _H]


def _clip_left(P):
    """Keep the left half (x <= the seam) and the panel height (with bleed)."""
    Q = clip_rect(np.asarray(P, float), -2.0, -2.0, 50.0, 127.0)
    return Q if Q is not None and len(Q) >= 3 else None


def _halfplane(P, a, b, c):
    """Clip polygon P to a*x + b*y <= c (Sutherland-Hodgman, one edge)."""
    out = []
    n = len(P)
    for i in range(n):
        p, q = P[i], P[(i + 1) % n]
        fp, fq = a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c
        if fp <= 0:
            out.append(p)
        if (fp < 0 < fq) or (fq < 0 < fp):
            t = fp / (fp - fq)
            out.append(p + (q - p) * t)
    return np.array(out) if len(out) >= 3 else None


def _band_poly(P, w):
    """Even-width band along polyline P (units): mitred joins, flat ends."""
    P = np.asarray(P, float)
    d = np.diff(P, axis=0)
    d /= np.hypot(*d.T)[:, None]
    n = np.stack([-d[:, 1], d[:, 0]], 1)
    off = np.empty_like(P)
    off[0], off[-1] = n[0], n[-1]
    for j in range(1, len(P) - 1):
        m = n[j - 1] + n[j]
        m /= np.hypot(*m)
        off[j] = m / float(m @ n[j])
    off *= w / 2
    return np.vstack([P + off, (P - off)[::-1]])


def _line(k, pts_px, w=_LW):
    Q = _clip_left(_band_poly(_u(pts_px), w))
    if Q is not None:
        k.poly(Q)


def _vseg(k, x, y0, y1, w=_TW):
    _line(k, [[x, y0], [x, y1]], w)


_LEVEL_OF_LINE = {"C0": 1.0, "C1": 1.0, "C2": 1.0, "C3": 1.0, "C5": 0.7, "C4": 0.7, "F1": 0.7, "F2": 0.7,
                  "B1": 0.45, "B2a": 0.45, "B2b": 0.2, "Lt": 0.2, "Lb": 0.2}
_STREAK = {3: 1.0, 2: 0.45, 1: 0.2}


def _lines_at(k, level):
    for name, pts in _D["lines"].items():
        if _LEVEL_OF_LINE[name] == level:
            _line(k, pts)
    for x, y0, y1, lv in _D["streaks"]:
        if _STREAK[lv] == level:
            _vseg(k, x, y0, y1)
    if level == 0.45:
        ds = _D["dash"]
        for j in range(-1, 70):
            y0 = ds["start"] + ds["period"] * j
            if y0 + ds["length"] < 0:
                continue
            if y0 < 420 - ds["length"]:
                _vseg(k, _D["x40"], y0, y0 + ds["length"])
    return k


# ───────── the ground: shear-space cells as nested grey layers ─────────

_LEVELS = np.arange(12.0, max(c[4] for c in _D["cells"]) + 7.0, 14.0)  # tone steps (grey values), up to the brightest cell


def _cell_level(v):
    return int(np.clip(np.round((v - _LEVELS[0]) / 14.0), -1, len(_LEVELS) - 1))


def _cells_from(j):
    """Union of the cells at level >= j, merged into runs along u within each vertical band."""
    out = []
    bands = {}
    for q0, q1, a, b, v in _D["cells"]:
        bands.setdefault((a, b), []).append((q0, q1, _cell_level(v)))
    for (a, b), cs in bands.items():
        cs.sort()
        run = None
        for q0, q1, lv in cs + [(1e9, 1e9, -9)]:
            if lv >= j and run is not None and abs(run[1] - q0) < 1e-6:
                run[1] = q1
                continue
            if run is not None:
                out.append((a, b, run[0], run[1]))
                run = None
            if lv >= j:
                run = [q0, q1]
    return out


def _ground(k, j):
    for a, b, q0, q1 in _cells_from(j):
        xa = -12.0 if a == 0 else float(a)
        xb = float(b)
        P = np.array([[xa, q0 + _S * xa], [xb, q0 + _S * xb], [xb, q1 + _S * xb], [xa, q1 + _S * xa]])
        Q = _clip_left(_u(P))
        if Q is not None:
            k.poly(Q)
    return k


def _alphas():
    t = np.r_[0.0, _LEVELS / _BVAL]
    return [(t[i + 1] - t[i]) / (1 - t[i]) for i in range(len(_LEVELS))]


_AL = _alphas()


def _reg_ground(j):
    @el(f"059{chr(ord('b') + j)}", f"Grey ground step {j + 1}", PA, "panel", role="b", mirror=True, z=1 + j * 0.01,
        opacity=round(float(_AL[j]), 4))
    def _(k):
        _ground(k, j)


for _j in range(len(_LEVELS)):
    _reg_ground(_j)


# ───────── hatch ─────────

def _hatch(k, h, zone):
    s, P, c, w = h["slope"], h["period"], h["centre"], h["width"]
    x0, x1 = (-12.0, _AX) if zone == 0 else (345.0, _AX)
    for j in range(-40, 120):
        o = c + P * j
        B = np.array([[x0, o - w / 2 + s * x0], [x1, o - w / 2 + s * x1], [x1, o + w / 2 + s * x1], [x0, o + w / 2 + s * x0]])
        if zone == 0:
            B = _halfplane(B, -_S, 1.0, 22.0)          # y - 0.938 x < 22
        else:
            B = _halfplane(B, _S, -1.0, -480.0)        # u > 480
            B = None if B is None else _halfplane(B, -_S, 1.0, 1050.0)
        if B is None:
            continue
        B = _halfplane(B, 0.0, -1.0, 12.0)              # y > -12
        if B is None:
            continue
        Q = _clip_left(_u(B))
        if Q is not None:
            k.poly(Q)


@el("059s", "Diagonal hatch, top", HU, "panel", role="m", mirror=True, z=2, opacity=_D["hatch"][0]["opacity"])
def _(k):
    _hatch(k, _D["hatch"][0], 0)


@el("059t", "Chevron hatch, lower centre", HU, "panel", role="m", mirror=True, z=2, opacity=_D["hatch"][1]["opacity"])
def _(k):
    _hatch(k, _D["hatch"][1], 1)


# ───────── lines ─────────

@el(59, "Black tech chevrons with grey bars", HU, "panel", colors=_C59, role="a", mirror=True, z=10,
    texture=["none", 0, 0])
def _(k):
    _lines_at(k, 1.0)


@el("059u", "Frame lines, bright", HU, "panel", role="a", mirror=True, z=9, opacity=0.7)
def _(k):
    _lines_at(k, 0.7)


@el("059v", "Band lines and dashes", HU, "panel", role="a", mirror=True, z=8, opacity=0.45)
def _(k):
    _lines_at(k, 0.45)


@el("059w", "Faint lines and streaks", HU, "panel", role="a", mirror=True, z=7, opacity=0.2)
def _(k):
    _lines_at(k, 0.2)


@el("059y", "Dark edge under the lines", HU, "panel", role="m", mirror=True, z=6, opacity=0.8)
def _(k):
    # every measured line carries a thin dark rim (about 1 px each side, ~5 grey against a 40-60 ground)
    for name, pts in _D["lines"].items():
        if _LEVEL_OF_LINE[name] >= 0.45:
            _line(k, pts, _LW + 0.26)
    for x, y0, y1, lv in _D["streaks"]:
        if _STREAK[lv] >= 0.45 and x < 60:
            _vseg(k, x, y0, y1, _TW + 0.26)


@el("059x", "Centre seam dashes", HU, "panel", role="a", mirror=False, z=8, opacity=0.45)
def _(k):
    ds = _D["dash"]
    h = _TW / 2
    for j in range(-1, 60):
        y0 = ds["start"] + ds["period"] * j
        y1 = y0 + ds["length"]
        if y1 < 0 or y0 > 1300:
            continue
        a, b = max(y0, -6) * 125 / _H, y1 * 125 / _H
        k.poly([[50 - h, a], [50 + h, a], [50 + h, b], [50 - h, b]])
