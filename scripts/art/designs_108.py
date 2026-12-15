"""Design 108: red, navy, white and cyan diagonal bars over a red-to-cyan-to-navy fade with a field of pencil cells,
and a grey twisted-triangle pattern on the white top (reference "esport template/images/173_4594516118868915776.jpg",
663 x 980 px). Not mirrored (the whole design runs on one diagonal).

Measured, not traced (scratchpad d108/: prep.py, fit.sh, clean108.py, extra108.py, grad.py, lat.py, fold.py, rows2.py,
lat2.py, fold2.py, hatch3.py).
  colours  red #fb0202, navy #141549 (base), white #f9f9f9, cyan #03d7fd, grey #cfcfcf (medians of flat pixels)
  bars     checks/fit_shapes.py on the flat colours (hatch zones painted with their background first, the lettering box
           and the crest filled by carrying the bars through along their own direction); every side straight, sides
           within 4 deg of the four measured directions (bars 25.11 deg, 90, 135.22, 0 in px) snapped to them and
           corners put where neighbouring sides meet. Upper bars sit under the lower shade, lower bars over it.
  fade     s = distance across the bars. Background colour per 2.5-unit band of s (75th percentile, cells left out)
           solved as red over cyan over navy: red 1 to s 39.5, falling to 0 at s 86; cyan 1 to s 66, 0 at s 87.
           Drawn as nested half-planes: 15 red and 11 cyan pieces whose opacities stack to even steps.
  shade    everything under the lower bars and below y 511 px is 13 % darker (navy at 0.13), a seam in the reference.
  cells    lattice a1 (95.906, 0.103), a2 (56.299, 26.3) px (autocorrelation, residual 0.09 px), averaged cell by
           folding: tip-down V at 45 deg, half width 16.69 px, 1.5 px lines, left side up to the tip above-left, right
           side a needle 45 px long. Navy shading A(s)(1 - h/26 px) above the V (A: 0 at s 42 to 0.8 from s 68,
           per-band fits), 4 nested pieces; outlines in 2 opacity levels.
  hatches  12 bar-end fades, all measured alike: lines along 135 deg, 2.58 px apart across the lines, coverage 0.93 ->
           0.15 over 42.3 px along the bar, bands 26.8 px (each band and end position measured).
  grey     my own pattern on the measured triangular lattice (b1 (85.34, 0.68), b2 (42.94, 74.15) px): diagonal and
           horizontal bands with two line fields, density matched (49 % vs 53 % grey cover), clipped to the white top.
Not drawn: the "Lorem Ipsum" lettering box and the crest.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d108.json")) as _f:
    _D = json.load(_f)

_C108 = ["#141549", "#fb0202", "#03d7fd", "#f9f9f9"]
_K = 0.3963                      # the bars' slope in panel units (25.11 deg in the 663 x 980 px reference)
_N = np.array([-_K, 1.0]) / np.hypot(1, _K)   # s = p . _N: distance across the bars


def _clip_half(P, n, c):
    """Sutherland-Hodgman: the part of polygon P where p . n <= c."""
    out = []
    P = np.asarray(P, float)
    for i in range(len(P)):
        a, b = P[i - 1], P[i]
        da, db = a @ n - c, b @ n - c
        if db <= 0:
            if da > 0:
                out.append(a + (b - a) * da / (da - db))
            out.append(b)
        elif da <= 0:
            out.append(a + (b - a) * da / (da - db))
    return np.array(out)


_PANEL = np.array([[-0.5, -0.5], [100.5, -0.5], [100.5, 125.5], [-0.5, 125.5]])


def _below(s):
    """The panel where s < given s (the upper-left side of a line along the bars)."""
    return _clip_half(_PANEL, _N, s)


# ── the fade: cyan under red, each as nested half-planes along the bars, N pieces with opacity 1/(N - m + 1)
#    so that the first m pieces stack to m/N. The thresholds are where the measured coverage crosses (m - 0.5)/N.
_FR = _D["fade"]


def _thresholds(curve, n):
    s, a = np.array(curve, float).T     # a falls as s grows
    return [float(np.interp(-(m - 0.5) / n, -a, s)) for m in range(1, n + 1)]


def _steps(name, role, z, curve, n, hero=False):
    ts = _thresholds(curve, n)
    for m in range(1, n + 1):
        key = f"108{name}{m:02d}"
        op = round(1.0 / (n - m + 1), 4)
        if hero and m == n:
            continue

        @el(key, f"Fade {name} step {m}", BL, "panel", role=role, mirror=False, z=z, opacity=op if op < 1 else None)
        def _(k, t=ts[m - 1]):
            k.poly(_below(t))
    return ts


_TS_C = _steps("c", "b", 1, _FR["cyan"], _FR["n_cyan"])
_TS_R = _steps("r", "a", 2, _FR["red"], _FR["n_red"], hero=True)


@el(108, "Red cyan fade with diagonal bars on white", BL, "panel", colors=_C108, role="a", mirror=False, z=2,
    texture=["none", 0, 0])
def _(k):
    k.poly(_below(_TS_R[-1]))


def _regs(layer, lo, hi):
    return [np.array(r["pts"]) for r in _D[layer] if not r["hole"] and lo <= r["s"] < hi]


@el("108p", "White top", BL, "panel", role="l", mirror=False, z=4)
def _(k):
    for P in _regs("paper", -99, 60):
        k.poly(P)


@el("108ur", "Red bars (upper)", BL, "panel", role="a", mirror=False, z=6)
def _(k):
    for P in _regs("red", -99, 60) + _hatch_up("red"):
        k.poly(P)


@el("108un", "Navy bars (upper)", BL, "panel", role="m", mirror=False, z=7)
def _(k):
    for P in _regs("navy", -99, 60) + _hatch_up("navy"):
        k.poly(P)


# the darker lower half: navy at 0.13 over everything below y 511 px, under the lower bars
@el("108o", "Lower shade", BL, "panel", role="m", mirror=False, z=8, opacity=0.13)
def _(k):
    k.poly(_clip_half(_PANEL, np.array([0.0, -1.0]), -_D["shade_y"]))


@el("108lw", "White bars (lower)", BL, "panel", role="l", mirror=False, z=9)
def _(k):
    for P in _regs("paper", 60, 999) + _hatch("white"):
        k.poly(P)


@el("108lr", "Red bars (lower)", BL, "panel", role="a", mirror=False, z=9)
def _(k):
    for P in _regs("red", 60, 999) + _hatch_low("red"):
        k.poly(P)


@el("108lc", "Cyan bars", BL, "panel", role="b", mirror=False, z=9)
def _(k):
    for P in _regs("cyan", -99, 999) + _hatch("cyan"):
        k.poly(P)


# ── pencil cells: one cell on the measured lattice (px of the reference: a1 (95.906, 0.103), a2 (56.299, 26.3),
#    a tip at (370.68, 712.82)); tip-down V with 45-degree sides, half width 16.69 px (= (2 a2 - a1).x, so each
#    cell's left side runs up into the tip of the cell above-left), lines 1.5 px. Navy shading over the cell's
#    lower part: opacity A(s) (1 - h / 21 px), h the height above the V; A(s) measured per band of s.
_CL = _D["cells"]
_A1, _A2, _T0 = (np.array(_CL[k], float) for k in ("a1", "a2", "t0"))
_PX = np.array([100 / 663, 125 / 980])
_W, _HF, _LW = _CL["w"], _CL["fade_h"], _CL["line"]


def _cell_tips():
    out = []
    for i in range(-14, 14):
        for j in range(-30, 30):
            t = _T0 + i * _A1 + j * _A2
            if -20 < t[0] < 683 and 0 < t[1] < 1040:
                s = float((t * _PX) @ _N)
                a = float(np.interp(s, *np.array(_CL["amp"], float).T))
                if a > 0.03 and s < _CL["s_max"]:
                    out.append((t, a))
    return out


_TIPS = _cell_tips()
_AMAX, _NSH = _CL["amax"], _CL["n_shade"]


def _band(t, h):
    w = _W
    return (t + np.array([[0, 0], [w, -w], [w, -w - h], [0, -h], [-w, -w - h], [-w, -w]])) * _PX


def _stack_op(m, n, amax):
    """Opacity of the m-th of n nested same-colour pieces so the first m stack to m/n of amax."""
    return round(1 - (1 - m * amax / n) / (1 - (m - 1) * amax / n), 4)


for _m in range(1, _NSH + 1):
    @el(f"108s{_m}", f"Cell shading {_m}", BL, "panel", role="m", mirror=False, z=3,
        opacity=_stack_op(_m, _NSH, _AMAX))
    def _(k, m=_m):
        for t, a in _TIPS:
            h = _HF * (1 - (m - 0.5) * _AMAX / (_NSH * a))
            if h > 0.3:
                k.poly(_band(t, h))


def _cell_line(t):
    """The cell's outline as one polygon: left side from the tip of the cell above-left down to the V, the V to the
    tip, and the right side as a needle tapering up from the V (the reference's right sides fade out upward)."""
    w, d = _W, _LW / 2
    r2 = np.sqrt(2) * d
    top = -(2 * _A2 - _A1)[1]
    P = [(-w - d, top), (-w - d, -(w + d) + r2), (0, r2), (w + d, -(w + d) + r2), (w, -w - _CL["needle"]),
         (w - d, -(w - d) - r2), (0, -r2), (-w + d, -(w - d) - r2), (-w + d, top)]
    return (t + np.array(P)) * _PX


_NL, _LMAX = 2, _CL["line_amax"]
for _m in range(1, _NL + 1):
    @el(f"108cl{_m}", f"Cell outlines {_m}", BL, "panel", role="m", mirror=False, z=3, opacity=_stack_op(_m, _NL, _LMAX))
    def _(k, m=_m):
        for t, a in _TIPS:
            la = float(np.interp(float((t * _PX) @ _N), *np.array(_CL["line_amp"], float).T))
            if la >= (m - 0.5) * _LMAX / _NL:
                k.poly(_cell_line(t))


# ── hatched fades at bar ends: every one measured the same (scratchpad d108/hatch3.py): lines along 135 deg (px),
#    2.58 px apart across the lines (3.65 px along x), coverage falling linearly from 0.93 at the bar's solid end to
#    0.15 over 42.3 px along the bar; band = the bar's two edges (measured across the bar), ends where measured.
_HT = _D["hatch"]
_TH = np.radians(_HT["angle_bars"])
_NNp = np.array([-np.sin(_TH), np.cos(_TH)])          # across the bars (px)
_QN = np.array([np.sqrt(0.5), np.sqrt(0.5)])          # across the hatch lines (px)
_MQS = np.linalg.inv(np.array([_QN, _NNp]))


def _hatch(fg):
    out = []
    per = _HT["period"]
    for b in _HT["blocks"]:
        if b["fg"] != fg:
            continue
        q0, q1 = b["q_solid"], b["q_thin"]
        sg = np.sign(q1 - q0)
        n = int(abs(q1 - q0) / per)
        for i in range(n):
            qc = q0 + sg * (i + 0.5) * per
            c = b["cov"][0] + (b["cov"][1] - b["cov"][0]) * (i + 0.5) / n
            w = c * per
            P = [_MQS @ [qc - w / 2, b["s"][0]], _MQS @ [qc + w / 2, b["s"][0]], _MQS @ [qc + w / 2, b["s"][1]], _MQS @ [qc - w / 2, b["s"][1]]]
            out.append(np.array(P) * _PX)
    return out


def _hatch_up(fg):
    return [P for P in _hatch(fg) if P[:, 1].mean() < 80]


def _hatch_low(fg):
    return [P for P in _hatch(fg) if P[:, 1].mean() >= 80]


# ── the grey pattern on the white top: my own twisted-triangle lattice on the measured period (scratchpad
#    d108/lat2.py, fold2.py: triangular lattice b1 (85.34, 0.68), b2 (42.94, 74.15) px, grey #cfcfcf, ~53 % cover).
#    Per lattice cell: a solid band along b2 (12 px wide, crossing the row 36 px right of the lattice point), a solid
#    horizontal band (y 30.5-43.8 px) between those diagonals, a field of lines along b2 - b1 below it (6 px apart,
#    widths 0.7 -> 0.35 of the gap) and fine horizontal lines above it (4 px apart, widths 0.5 -> 0.1). Every mark is
#    clipped to the white top's outline (the convex mark clips the outline: Sutherland-Hodgman).
_GP = _D["grey"]
_B1, _B2 = np.array(_GP["b1"], float), np.array(_GP["b2"], float)


def _clip_convex(subject, clip):
    """subject (any simple polygon) inside the convex polygon clip (counter-clockwise or clockwise)."""
    C = np.asarray(clip, float)
    sgn = np.sign(np.sum(C[:, 0] * np.roll(C[:, 1], -1) - np.roll(C[:, 0], -1) * C[:, 1]))
    out = np.asarray(subject, float)
    for i in range(len(C)):
        a, b = C[i], C[(i + 1) % len(C)]
        e = b - a
        n = np.array([e[1], -e[0]]) * sgn   # outward normal: keep p . n <= a . n
        if len(out) == 0:
            break
        out = _clip_half(out, n, a @ n)
    return out


def _band_poly(p0, d, w, t0, t1):
    """A band of width w along unit direction d through p0, from t0 to t1 along d."""
    n = np.array([-d[1], d[0]]) * w / 2
    return np.array([p0 + d * t0 + n, p0 + d * t1 + n, p0 + d * t1 - n, p0 + d * t0 - n])


def _grey_marks():
    d2 = _B2 / np.linalg.norm(_B2)
    dh = _B1 / np.linalg.norm(_B1)
    d3 = (_B2 - _B1) / np.linalg.norm(_B2 - _B1)
    marks = []
    rowh = _B2[1]
    for j in range(-1, 9):
        for i in range(-6, 10):
            v = i * _B1 + j * _B2
            if not (-120 < v[0] < 800 and -100 < v[1] < 640):
                continue
            # diagonal band along b2, one row long
            c0 = v + np.array([_GP["diag_x"], 0])
            marks.append(_band_poly(c0, d2, _GP["diag_w"], 0, np.linalg.norm(_B2) - _GP["gap"]))
            # horizontal band between this cell's diagonal (left edge) and the previous one (right edge)
            ya, yb = _GP["h_band"]
            xr = lambda y, off: v[0] + off + _GP["diag_x"] + (y / rowh) * _B2[0]
            half = _GP["diag_w"] / 2 / np.sin(np.arctan2(_B2[1], _B2[0]))
            g = _GP["gap"]
            L = lambda y: xr(y, -_B1[0]) + half + g
            R = lambda y: xr(y, 0) - half - g
            marks.append(np.array([[L(ya), ya], [R(ya), ya], [R(yb), yb], [L(yb), yb]]) + [0, v[1]])
            # lines along b2 - b1 below the band
            y0, y1 = _GP["hatch_lo"]
            per, (wa, wb) = _GP["lo_per"], _GP["lo_w"]
            xs = np.arange(L(y1) + per / 2, R(y0) - per / 2, per)
            for k, x in enumerate(xs):
                t = k / max(1, len(xs) - 1)
                w = per * (wa + (wb - wa) * t)
                # the line crosses y1 at x and runs up along d3 to y0
                p = np.array([x, y1 + v[1]])
                ln = (y1 - y0) / abs(d3[1])
                q = _band_poly(p, -d3 if d3[1] > 0 else d3, w * abs(d3[1]), 0, ln)
                # keep it between the diagonals
                kk = _B2[0] / _B2[1]
                q = _clip_half(q, np.array([-1.0, kk]), -L(0) + kk * v[1])   # x >= the left diagonal's gap edge
                q = _clip_half(q, np.array([1.0, -kk]), R(0) - kk * v[1])    # x <= the right diagonal's gap edge
                if len(q) >= 3:
                    marks.append(q)
            # fine horizontal lines above the band, fading upward
            y0, y1 = _GP["hatch_hi"]
            per, (wa, wb) = _GP["hi_per"], _GP["hi_w"]
            for y in np.arange(y1 - per / 2, y0, -per):
                t = (y1 - y) / (y1 - y0)
                w = per * (wa + (wb - wa) * t)
                marks.append(np.array([[L(y), y - w / 2], [R(y), y - w / 2], [R(y), y + w / 2], [L(y), y + w / 2]]) + [0, v[1]])
    return marks


@el("108g", "Grey twisted-triangle pattern", BL, "panel", role=_GP["ink"], mirror=False, z=5)
def _(k):
    zones = [np.array(r["pts"]) / _PX for r in _D["paper"] if not r["hole"] and r["s"] < 40 and r["area"] > 50]
    for m in _grey_marks():
        lo, hi = m.min(0), m.max(0)
        for Z in zones:
            zl, zh = Z.min(0), Z.max(0)
            if hi[0] < zl[0] or lo[0] > zh[0] or hi[1] < zl[1] or lo[1] > zh[1]:
                continue
            q = _clip_convex(Z, m)
            if len(q) >= 3 and abs(np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1])) > 0.5:
                k.poly(q * _PX)
