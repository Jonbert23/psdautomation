"""Design 65: black jersey with red shoulder talons, a red V, two red needles that turn into a stripe cut by the
lines, white crescent slashes and seven white hairlines that step into a stack of chevrons at the centre
(reference "esport template/images/098_848154542355314439.jpg", 473 x 626 px).

Mirrored about x 235.75 px (pixel centres; red mass centroids of the two halves, flip IoU 0.965), placed on the
panel centre line. Units: u = (x + 0.75) * 100/473, v = (y + 0.5) * 125/626.

  colours  black #000000, red #fb0200, white #fbfbfb (medians).
  edges    every red/white edge measured on the reference's own pixels (scratchpad d065/meas.py): sub-pixel 0.5
           crossings along each edge's normal, then one total-least-squares line or ONE cubic per edge
           (ref_data/d065.json; worst point 0.54 px, rms 0.05-0.17 px). Corners and needle tips are where the
           fitted edges meet, so every corner is exact; border edges run on 1 unit past the panel.
  lines    seven hairlines, centre y = 319.62 + 28.128 i + 0.6775 x px (spacing fit residual < 0.06 px), vertical
           width 0.01704 x + 0.099 px (white mass per column), starting at x 27.5 px. At x 201.75 px each steps
           up into a chevron arm: top edge 7.56 + 0.0743 (x - 204) px above the centre line, bottom edge the
           hairline's lower edge run on; the arms meet their mirror at the centre (drawn whole, not mirrored).
  stripe   the red stripe is cut by a black band around every hairline: band top 6.554 - 0.0719 x px, band
           bottom 1.425 + 0.0030 x px from the centre line (pooled over all seven crossings, rms 0.22 / 0.15 px).
           Drawn as separate red pieces between the bands.
Lettering, logos: none in this reference.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d065.json")) as _f:
    _E = json.load(_f)

_C65 = ["#000000", "#fb0200", "#fbfbfb", "#ffffff"]
_W, _H, _X0 = 473, 626, 235.75
_B = 4.7  # 1 unit of bleed, in px


def _u(P):
    P = np.asarray(P, float)
    return np.c_[(P[:, 0] + 0.5 + (236.0 - _X0)) * 100 / _W, (P[:, 1] + 0.5) * 125 / _H]


def _mx(P):
    P = np.asarray(P, float)
    return np.c_[2 * _X0 - P[:, 0], P[:, 1]]


def _line(name):
    e = _E[name]
    return np.array(e["p"], float), np.array(e["d"], float)


def _cub(name):
    return np.array(_E[name]["c"], float)


def _bez(C, t):
    t = np.atleast_1d(np.asarray(t, float))[:, None]
    return (1 - t) ** 3 * C[0] + 3 * (1 - t) ** 2 * t * C[1] + 3 * (1 - t) * t ** 2 * C[2] + t ** 3 * C[3]


def _meet(a, b):
    """Where two lines (point, direction) cross."""
    (p, d), (q, e) = a, b
    t = np.linalg.solve(np.array([d, -e]).T, q - p)
    return p + t[0] * d


def _hline(y):
    return np.array([0.0, y]), np.array([1.0, 0.0])


def _vline(x):
    return np.array([x, 0.0]), np.array([0.0, 1.0])


def _cub_line_t(C, ln, lo=-0.3, hi=1.3):
    """Parameter where cubic C crosses line ln (nearest to the curve's own range)."""
    p, d = ln
    n = np.array([-d[1], d[0]])
    t = np.linspace(lo, hi, 4001)
    f = (_bez(C, t) - p) @ n
    idx = np.nonzero(np.diff(np.sign(f)))[0]
    i = idx[np.argmin(np.abs(t[idx] - 0.5))] if len(idx) else int(np.argmin(np.abs(f)))
    a, b = t[i], t[i + 1]
    for _ in range(60):
        m = (a + b) / 2
        if np.sign((_bez(C, m)[0] - p) @ n) == np.sign(f[i]):
            a = m
        else:
            b = m
    return (a + b) / 2


def _arc(C, t0, t1, step=0.5):
    L = np.linalg.norm(np.diff(_bez(C, np.linspace(t0, t1, 50)), axis=0), axis=1).sum()
    return _bez(C, np.linspace(t0, t1, max(8, int(np.ceil(L / step))) + 1))


def _tangent_out(C, t, ln):
    """From the curve point at t, straight on along the curve's tangent to line ln."""
    p = _bez(C, t)[0]
    h = 1e-4
    d = _bez(C, t + h)[0] - _bez(C, t - h)[0]
    return _meet((p, d / np.linalg.norm(d)), ln)


# ── red ──

def _shoulder():
    Co, Ci = _cub("sh_out"), _cub("sh_in")
    A, Bl = _line("sh_a"), _line("sh_b")
    top, left = _hline(-0.5), _vline(-0.5)
    to0, to1 = _cub_line_t(Co, top), _cub_line_t(Co, A)
    ti0, ti1 = _cub_line_t(Ci, Bl), _cub_line_t(Ci, left)
    return np.vstack([
        [[-0.5 - _B, -0.5 - _B]],
        [_tangent_out(Co, to0, _hline(-0.5 - _B))],
        _arc(Co, to0, to1),
        [_meet(A, Bl)],
        _arc(Ci, ti0, ti1),
        [_tangent_out(Ci, ti1, _vline(-0.5 - _B))],
    ])


_S, _C0, _DC = 0.6775, 319.62, 28.128            # hairline slope, centre at x 0 of line 0, spacing (px)
_WA, _WB = 0.01704, 0.099                         # hairline vertical width = _WA x + _WB
_XS, _XT = 201.75, 27.5                           # step into the chevron arm; left end of the hairline
_N = 7


def _cl(i):
    return _C0 + _DC * i


def _band(i, which):
    """The black band's top or bottom edge around hairline i, as a line (px)."""
    if which == "top":
        a, b = -0.0719, 6.554
    else:
        a, b = 0.0030, 1.425
    p = np.array([0.0, _cl(i) + b])
    d = np.array([1.0, _S + a])
    return p, d / np.linalg.norm(d)


def _stripe_pieces():
    nu, nl = _line("n_up"), _line("n_lo")
    sl, sr = _line("st_l"), _line("st_r")
    bottom = _hline(_H - 0.5 + _B)
    out = [np.array([_meet(nu, nl), _meet(nu, sr), _meet(sr, _band(0, "top")), _meet(sl, _band(0, "top")), _meet(sl, nl)])]
    for i in range(_N):
        lo = _band(i + 1, "top") if i + 1 < _N else bottom
        out.append(np.array([_meet(sl, _band(i, "bot")), _meet(sr, _band(i, "bot")), _meet(sr, lo), _meet(sl, lo)]))
    return out


def _vee():
    vu, vl = _line("v_up"), _line("v_lo")
    tip, cu, cl = _meet(vu, vl), _meet(vu, _vline(_X0)), _meet(vl, _vline(_X0))
    return np.array([tip, cu, _mx([tip])[0], cl], float)


# ── white ──

def _crescent():
    Co, Ci = _cub("w_out"), _cub("w_in")
    A, Bl = _line("w_a"), _line("w_b")
    # top needle: where the two fitted curves meet
    t = np.linspace(-0.3, 0.3, 3001)
    Po = _bez(Co, t)
    s = np.linspace(0.7, 1.3, 3001)
    Pi = _bez(Ci, s)
    D = np.linalg.norm(Po[:, None, ::1][::10] - Pi[None, ::10], axis=2)
    i, j = np.unravel_index(D.argmin(), D.shape)
    to0, ti1 = t[::10][i], s[::10][j]
    to1, ti0 = _cub_line_t(Co, A), _cub_line_t(Ci, Bl)
    return np.vstack([_arc(Co, to0, to1), [_meet(A, Bl)], _arc(Ci, ti0, ti1)])


def _hair(i, x, side):
    return _cl(i) + _S * x + side * (_WA * x + _WB) / 2


def _arm_top(i, x):
    return _cl(i) + _S * x - (7.56 + 0.0743 * (x - 204))


def _chevron(i):
    """Hairline i and its chevron arm, both halves as one outline (px), clipped to the panel plus bleed."""
    upper = [(_XT, _hair(i, _XT, -1)), (_XS, _hair(i, _XS, -1)), (_XS, _arm_top(i, _XS)), (_X0, _arm_top(i, _X0))]
    lower = [(_X0, _hair(i, _X0, 1)), (_XT, _hair(i, _XT, 1))]
    P = np.array(upper + _mx(upper[:-1][::-1]).tolist() + _mx(lower[::-1]).tolist()[:-1] + lower, float)
    return _clip(P, _H - 0.5 + _B)


def _clip(P, ymax):
    """Keep the part of polygon P above y = ymax (one half-plane, Sutherland-Hodgman)."""
    out = []
    n = len(P)
    for k in range(n):
        a, b = P[k], P[(k + 1) % n]
        ia, ib = a[1] <= ymax, b[1] <= ymax
        if ia:
            out.append(a)
        if ia != ib:
            t = (ymax - a[1]) / (b[1] - a[1])
            out.append(a + t * (b - a))
    return np.array(out)


@el(65, "Black with red talons and white chevrons", SH, "panel", colors=_C65, role="a", mirror=True, z=1,
    texture=["none", 0, 0])
def _(k):
    """Red shoulder talons, the needle that turns into the stripe, and the stripe pieces between the lines (left half)."""
    k.poly(_u(_shoulder()))
    for P in _stripe_pieces():
        k.poly(_u(P))


@el("065b", "Red V across the chest", SP, "panel", role="a", mirror=False, z=2)
def _(k):
    k.poly(_u(_vee()))


@el("065c", "White crescent slashes", SH, "panel", role="b", mirror=True, z=3)
def _(k):
    k.poly(_u(_crescent()))


@el("065d", "White hairlines stepping into chevrons", HU, "panel", role="b", mirror=False, z=4)
def _(k):
    for i in range(_N):
        k.poly(_u(_chevron(i)))
