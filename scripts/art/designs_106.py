"""Design 106: purple jersey covered in columns of black fang chevrons, a dark halftone rising from the hem,
white shoulders and sides with white claw spikes, and a black swoosh over the collar.

Reference 171_658651514289008373.jpg (905 x 1200 px). The "BACKGROUND VECTOR" box and the thin black frame are
left out. Measured on the reference's pixels, then mapped to panel units (x*100/905, y*125/1200):
  colours   purple #8017ec, black #201617, white #ffffff
  chevrons  one repeat measured by 2-D autocorrelation and sub-pixel peak fits: columns 116.93 px apart, each
            column one step 90.47 px lower than the one on its left, period 183.6 px down a column (not a half
            step, so the pattern is not mirror symmetric: drawn whole). 16-18 repeats per point were averaged
            into one cell, and a model of straight-sided diamonds was fitted to it (least squares on the
            rendered cell, rms 0.098): 12 spikes per column at pitch 9.334 px, symmetric about the column centre,
            each 144.12 px tip to tip and 10.29 px wide at its middle, centres on a V: 157.33 - 10.202 k
            + 0.031 k^2 px below the cell top for the k-th spike out from the centre (k = 0..5)
  halftone  dark dots (lattice at ~30 deg, pitch 2.56 px = 0.276 units, dots 0.463 x pitch in radius, tuned so the rendered rows match the reference rows)
            in a band fading in from y 84.9 to full at 118.3 (fit of the purple's darkening by rows: from 0 at
            y 84.5 to 0.73 at 111, then flat; band fit rms 0.05)
  white     the shoulders and sides, the two claws and the swoosh: corners from fit_shapes (line intersections),
            each curved side one cubic Bezier fitted to the edge points between its corners (max 0.05-0.35 units)
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import GE, T, pat

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d106.json")) as _f:
    _D = json.load(_f)

_C106 = ["#8017ec", "#201617", "#ffffff", "#ffffff"]
_SX, _SY = 100 / 905, 125 / 1200

# ── chevron lattice (reference px) ──
_COL = np.array([116.93, 90.47])
_PER = 183.6
_O = np.array([100.0, 150.0])  # the averaged cell's corner
_PITCH, _XC, _M0, _DM, _DM2, _LEN, _HW = 9.3343, 59.7052, 157.3266, 10.2022, -0.0309, 144.1203, 5.1435


def _diamonds():
    out = []
    for n in range(-3, 9):
        for j in range(-6, 9):
            base = _O + n * _COL + [0, j * _PER]
            cx = base[0] + _XC
            if cx < -70 or cx > 975:
                continue
            for kk in range(6):
                m = base[1] + _M0 - _DM * kk - _DM2 * kk * kk
                if m + _LEN / 2 < -5 or m - _LEN / 2 > 1205:
                    continue
                for sgn in (-1, 1):
                    x = cx + sgn * _PITCH * (kk + 0.5)
                    out.append(np.array([[x, m - _LEN / 2], [x + _HW, m], [x, m + _LEN / 2], [x - _HW, m]]) * [_SX, _SY])
    return out


# ── halftone dots: lattice (7, 4), (-4, 7) in a 65 x 65 repeat; one tile = 2.2256 panel units ──
_U = 100 / 65
_R = 0.463 * np.sqrt(65) * _U


@pat("d106-dots", "Halftone dots at 30 degrees", GE, "halftone dots screen fade", scale=0.022256)
def _():
    k = T()
    a = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    seen = set()
    for i in range(-10, 20):
        for j in range(-10, 20):
            p = (7 * i - 4 * j, 4 * i + 7 * j)
            q = (p[0] % 65, p[1] % 65)
            if q in seen:
                continue
            seen.add(q)
            c = np.array(q, float) * _U
            k.poly(np.c_[c[0] + _R * np.cos(a), c[1] + _R * np.sin(a)])
    return k


@el(106, "Purple fang chevrons with white claws", PA, "panel", colors=_C106, role="a", mirror=False, z=1,
    texture=["es-tx-d106-dots", 0.022256, 1.0, "#201617", 118.3, 15])
def _(k):
    for d in _diamonds():
        k.poly(d)


# ── white shoulders, sides and claws ──
_E = _D["edges"]


def _bz(name, n=60):
    c = np.array(_E[name], float)
    t = np.linspace(0, 1, n)[:, None]
    return (1 - t) ** 3 * c[0] + 3 * (1 - t) ** 2 * t * c[1] + 3 * (1 - t) * t ** 2 * c[2] + t ** 3 * c[3]


@el("106w", "White shoulders and claws", PA, "panel", role="b", mirror=True, z=3)
def _(k):
    left = _bz("w_left")       # claw tip (21.49, 81.55) up to the side
    top = _bz("w_top")         # centre down to the shoulder corner (10.7, 20.5)
    inner = _bz("w_in")        # notch (9.39, 50.64) down to the claw tip
    k.poly(np.vstack([left, [[-1, left[-1][1]], [-1, -1], [50, -1]], top, [[13.2, 46.03]], inner[:-1]]))
    # the upper claw: a thin bar with a needle running up to the right (straight sides)
    k.poly([[13.98, 32.56], [12.53, 21.15], [23.77, 16.41], [13.98, 21.53]])
    # the long side claw: two fitted curves meeting at its tip, cut straight across the top
    k.poly(np.vstack([_bz("s2_out"), _bz("s2_in")[1:]]))


@el("106s", "Black collar swoosh", BL, "panel", role="a", mirror=True, z=4)
def _(k):
    top, bot = _bz("sw_top", 120), _bz("sw_bot", 120)
    # the outer edge meets the centre line flat, the inner edge comes to the centre point (mirrored: a peak)
    k.poly(np.vstack([top, [[50.0, bot[0][1]]], bot[1:]]))
