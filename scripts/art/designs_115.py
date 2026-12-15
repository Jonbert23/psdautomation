"""Design 115: a white-to-teal jersey with a field of teal bar-triangles (vertical bars whose ends step to form
up and down triangles), a thin black chevron under the collar, black needle spikes on the shoulders over teal
wedges that fade to white, and white side panels with a contour-line (topo) texture fading in and out, edged by
two black strips with white outlines and tapering dash trails (reference "esport template/images/
189_1030057746039876960.jpg", 849 x 1201 px). Nothing to leave out: the reference has no lettering or marks.

Units: x = X * 100/849, y = Y * 125/1201 (reference px). Mirrored about x 424.5 px (the black shapes' axis;
the bar field's own axis is 423.7 px, shifted 0.8 px onto it). All numbers in ref_data/d115.json, measured in
scratchpad d115/:
  colours   bars #146a70, body fade #268e97, side/wedge fade #a3d8dc, black; topo lines black at 0.72.
  chevron   top edge y = 294.763 - 0.35449 x, bottom 301.164 - 0.35449 x (px; 143 columns, rms 0.09 px); it runs
            under the wedge (cut on the wedge's top line).
  needle    top y = 276.816 + 0.34419 x, bottom 300.658 + 0.25921 x (rms 0.08); tip (280.5, 373.4).
  wedge     top y = 197.601 + 0.62675 x (passes through the needle tip within 0.1 px); bottom = the needle's top.
            Fill #a3d8dc at 1.0 to x 78 px, fading linearly-ish to 0 at x 172 px (measured along its middle).
  side      top edge y = 375.155 + 0.56442 x, which meets the black shape's top point; the side region runs
            to the body edge (the right strip's outer edge, then the measured body boundary below y 1000).
            White, then #a3d8dc fading in from y 700 to 968 (row medians between the lines).
  black     big shape: three straight edges (x = 0.47713 y - 83.652, x = 1.32084 y - 514.690, x = 1.36247 y -
            481.271; per-row half-level edges, max 0.46 px) and the thin right strip between two fitted curves
            (degree-5 in y, rms 0.08 / 0.38 px), tapering out at y 1006. Left strip: a straight top cut
            (y = 0.8429 x + 385.4) and two fitted curves (rms 0.29 / 0.17 px).
  white     outlines 5.5 px left and 4.0 px right of the left strip (right one stops at the body edge).
  dashes    three trails, 14.7 px apart on smooth fitted paths: black (14, down from y 530), white over the body
            (12, down from 529) and white in the side panel (13, up from 1140); each starts with a measured
            triangle; the dash sizes are one profile averaged over the three trails (blur-corrected moments).
  body      #268e97 at opacity a(y): 0 at y 180 px, 0.23 at 452, 0.64 at 800, 1.0 at 1165 (column medians
            between the bars), drawn as 16 nested steps of equal opacity rise.
  bars      475 bar runs found (half-level ends), grouped into 59 triangle regions; columns set on each
            region's regular grid (pitch 9.6-10.0 px), flat ends made exactly flat, every bar averaged with its
            mirror partner (229 of 236 matched, 3 duplicates merged); width 3.5 px (integrated darkness), drawn
            0.4 units wide with centres on the 0.1-unit path grid so every bar keeps one width. Bars in the body
            fade in from y 436 to 578 (8 steps).
  fades     line screens: each opacity step ramps in over its span as lines widening from nothing (pitch 0.45
            units), so the 12 body steps and 8 side/wedge steps read as one smooth fade.
  topo      my own contour-line texture (a seeded smooth noise field, not the reference's lines): lines 2.4 px;
            the level step set so the line cover matches the measured 18.6 % (top) and 15.8 % (lower panel);
            full above y 515 px, gone by 685; back from y 895, full from 1080 (line contrast per 20-row band);
            drawn in 6 opacity steps.
  verify    render vs reference: black IoU 0.88; bars (half-level masks) 0.76 top zone, 0.74 body; fade
            values within 3 grey levels per band (body G 151 vs 148 at y 1100, side 216 vs 216); blurred mean
            colour difference 4.2 / 255 (most of it the topo texture, which is my own).
"""
import json
import os

import numpy as np
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from skimage.measure import find_contours

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d115.json")) as _f:
    _D = json.load(_f)

_W, _H = 849.0, 1201.0
_SX, _SY = 100 / _W, 125 / _H
_AX = 424.5
_C115 = ["#ffffff", "#146a70", "#a3d8dc", "#000000"]
_LN = _D["lines"]


def _u(P):
    """px -> panel units."""
    return np.asarray(P, float) * [_SX, _SY]


def _mir(P):
    P = np.asarray(P, float).copy()
    P[:, 0] = 100 - P[:, 0]
    return P[::-1]


def _line(name, x):
    a, b = _LN[name]
    return a * x + b


def _curve(name, y):
    c = _D["curves"][name]
    return np.polyval(c["c"], (np.asarray(y, float) - c["y0"]) / c["ys"])


def _area(P):
    P = np.asarray(P)
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


def _clip(P, f):
    """Sutherland-Hodgman against the region f(p) >= 0 (f a smooth function; crossings found by bisection)."""
    out = []
    n = len(P)
    if n < 3:
        return np.zeros((0, 2))
    for i in range(n):
        p, q = P[i - 1], P[i]
        fp, fq = f(p), f(q)
        if fq >= 0:
            if fp < 0:
                out.append(_cross(p, q, f))
            out.append(q)
        elif fp >= 0:
            out.append(_cross(p, q, f))
    return np.array(out)


def _cross(p, q, f):
    a, b = 0.0, 1.0
    fa = f(p)
    for _ in range(30):
        m = (a + b) / 2
        fm = f(p + (q - p) * m)
        if (fm >= 0) == (fa >= 0):
            a, fa = m, fm
        else:
            b = m
    return p + (q - p) * (a + b) / 2


def _half_y(P, y0, below=True):
    """Clip to y >= y0 (below=True) or y <= y0 (units)."""
    s = 1 if below else -1
    return _clip(np.asarray(P, float), lambda p: s * (p[1] - y0))


def _half_x(P, x0, left=True):
    s = 1 if left else -1
    return _clip(np.asarray(P, float), lambda p: s * (x0 - p[0]))


# ───────── geometry (px) ─────────

def _intersect_lines(a1, b1, a2, b2):
    """x = a1 y + b1 and x = a2 y + b2."""
    y = (b2 - b1) / (a1 - a2)
    return np.array([a1 * y + b1, y])


_BL1, _BL2, _BR = _D["big"]["L1"], _D["big"]["L2"], _D["big"]["R"]
_T = _intersect_lines(_BL1[0], _BL1[1], _BR[0], _BR[1])          # top point of the big black shape
_C1 = _intersect_lines(_BL1[0], _BL1[1], _BL2[0], _BL2[1])       # its lower-left corner


def _solve(f, lo, hi):
    """root of f on [lo, hi] by bisection."""
    flo = f(lo)
    for _ in range(60):
        m = (lo + hi) / 2
        fm = f(m)
        if (fm >= 0) == (flo >= 0):
            lo, flo = m, fm
        else:
            hi = m
    return (lo + hi) / 2


_YS = _solve(lambda y: (_BR[0] * y + _BR[1]) - _curve("B", y), 480, 540)      # shoulder: right edge meets B
_S = np.array([_BR[0] * _YS + _BR[1], _YS])
_YJ = _solve(lambda y: (_BL2[0] * y + _BL2[1]) - _curve("rsL", y), 525, 560)   # big shape meets the strip's left edge
_J = np.array([_BL2[0] * _YJ + _BL2[1], _YJ])
_YE = _D["rs_end"]
_LT = _D["ls_top"]
_YP1 = _solve(lambda y: (y - _LT[1]) / _LT[0] - _curve("lsL", y), 520, 560)
_YP2 = _solve(lambda y: (y - _LT[1]) / _LT[0] - _curve("lsR", y), 520, 570)
_YBOT = 1216.0  # run the strips past the hem


def _rs_left(y):
    """The right strip's inner edge; over its last 46 px it closes onto the outer edge (tapering point)."""
    y = np.asarray(y, float)
    b, l = _curve("B", y), _curve("rsL", y)
    t = np.clip((_YE - y) / 46.0, 0, 1)
    return b - (b - l) * (t * t * (3 - 2 * t))


def _ys(y0, y1, step=2.0):
    n = max(2, int(np.ceil((y1 - y0) / step)) + 1)
    return np.linspace(y0, y1, n)


def _big_shape():
    y_down = _ys(_YS, _YE)
    right = np.c_[_curve("B", y_down), y_down]
    y_up = _ys(_YJ, _YE)[::-1]
    left = np.c_[_rs_left(y_up), y_up]
    return np.vstack([[_T], right, left[:-1], [_J], [_C1]])


def _left_strip():
    yr = _ys(_YP2, _YBOT)
    yl = _ys(_YP1, _YBOT)[::-1]
    return np.vstack([[[(_YP1 - _LT[1]) / _LT[0], _YP1]], np.c_[_curve("lsR", yr), yr], np.c_[_curve("lsL", yl), yl]])


def _body_edge(y):
    """x of the side region's right boundary (the body's left edge), px."""
    y = np.asarray(y, float)
    return np.where(y < _YS, _BR[0] * y + _BR[1], _curve("B", y))


def _side_region():
    """The white side panel (px): left edge, its straight top line to the black shape's top point, along the
    shape's top-right edge to the shoulder, then down the body edge."""
    yb = _ys(_YS, _YBOT)
    return np.vstack([[[-6, _line("side_top", -6)]], [_T], np.c_[_curve("B", yb), yb], [[-6, _YBOT]]])


def _wedge():
    tip = np.array([280.5, _line("wedge_top", 280.5)])
    return np.array([[-6, _line("wedge_top", -6)], tip, [-6, _line("nd_top", -6)]])


def _needle():
    a1, b1 = _LN["nd_top"]
    a2, b2 = _LN["nd_bot"]
    xt = (b2 - b1) / (a1 - a2)
    return np.array([[-6, a1 * -6 + b1], [xt, a1 * xt + b1], [-6, a2 * -6 + b2]])


def _chevron():
    at, bt = _LN["chev_top"]
    ab, bb = _LN["chev_bot"]
    aw, bw = _LN["wedge_top"]
    x0 = (bt - bw) / (aw - at)   # top edge meets the wedge's top line
    x1 = (bb - bw) / (aw - ab)
    left = np.array([[x0, at * x0 + bt], [_AX, at * _AX + bt], [_AX, ab * _AX + bb], [x1, ab * x1 + bb]])
    U = _u(left)
    # top: x0 -> apex -> mirrored x0; bottom: mirrored x1 -> apex -> x1 (drawn whole, so the apex has no seam)
    return np.array([U[0], U[1], [100 - U[0, 0], U[0, 1]], [100 - U[3, 0], U[3, 1]], U[2], U[3]])


# ───────── fades ─────────

def _levels(tab, n):
    """n nested steps of a rising opacity profile [(pos, a)]. Step j ramps in between the positions where the
    profile reaches j/n and (j+1)/n of its top (a line screen whose lines widen across that span) and is solid
    beyond; each step's own opacity makes the stack composite to (j+1)/n of the top where it is solid."""
    tab = np.asarray(tab, float)
    top = tab[:, 1].max()
    a = np.linspace(0, top, 4001)
    pos = np.interp(a, tab[:, 1], tab[:, 0])
    edges = [float(np.interp(j * top / n, a, pos)) for j in range(n + 1)]
    ops, prev = [], 0.0
    for j in range(n):
        c = (j + 1) * top / n
        ops.append(1 - (1 - c) / (1 - prev) if prev < 1 else 1.0)
        prev = c
    return [(edges[j], edges[j + 1]) for j in range(n)], ops


_PITCH = 0.45   # line-screen pitch, units


def _ramp(P, s, e, axis, sign):
    """Region P (units) covered from s to e by a line screen whose lines widen from nothing to the full pitch,
    and solidly beyond e. axis 1: lines across y (s < e downwards); axis 0 with sign -1: lines across x, the
    ramp running leftwards (s > e)."""
    out = []
    if axis == 1:
        Q = _half_y(P, e)
        if len(Q) >= 3:
            out.append(Q)
        L = e - s
        m = max(1, int(round(L / _PITCH)))
        p = L / m
        for i in range(m):
            y0 = s + i * p
            w = p * (i + 0.5) / m
            Q = _half_y(_half_y(P, y0 + p - w), y0 + p, below=False)
            if len(Q) >= 3 and abs(_area(Q)) > 1e-4:
                out.append(Q)
    else:
        Q = _half_x(P, e)
        if len(Q) >= 3:
            out.append(Q)
        L = s - e
        m = max(1, int(round(L / _PITCH)))
        p = L / m
        for i in range(m):
            x1 = s - i * p
            w = p * (i + 0.5) / m
            Q = _half_x(_half_x(P, x1 - p + w), x1 - p, left=False)
            if len(Q) >= 3 and abs(_area(Q)) > 1e-4:
                out.append(Q)
    return out


_NB = 12
_BODY_R, _BODY_OP = _levels(_D["grad_body"], _NB)


def _body_poly():
    """Everything under the chevron's middle line, full width (units)."""
    a = (_LN["chev_top"][0] + _LN["chev_bot"][0]) / 2
    b = (_LN["chev_top"][1] + _LN["chev_bot"][1]) / 2
    return _u([[-6, a * -6 + b], [_AX, a * _AX + b], [2 * _AX + 6, a * -6 + b], [2 * _AX + 6, _YBOT], [-6, _YBOT]])


def _body_step(j):
    @el(f"115g{j:02d}", f"Teal body fade step {j + 1}", PA, "panel", role="#268e97", z=1 + j * 0.001, mirror=False,
        opacity=round(_BODY_OP[j], 4))
    def _(k):
        s_, e_ = _BODY_R[j]
        for Q in _ramp(_body_poly(), s_ * _SY, e_ * _SY, 1, 1):
            k.poly(Q)


for _j in range(_NB):
    _body_step(_j)


_NS = 8
_SIDE_R, _SIDE_OP = _levels(_D["grad_side"], _NS)
_WEDGE_R, _ = _levels([[-p, a] for p, a in _D["grad_wedge"][::-1]], _NS)   # rises toward the left edge


def _side_step(j):
    @el(f"115s{j:02d}", f"Light teal side fade step {j + 1}", PA, "panel", role="b", z=4 + j * 0.001, mirror=False,
        opacity=round(_SIDE_OP[j], 4))
    def _(k):
        s_, e_ = _SIDE_R[j]
        ws, we = _WEDGE_R[j]
        polys = _ramp(_u(_side_region()), s_ * _SY, e_ * _SY, 1, 1) + _ramp(_u(_wedge()), -ws * _SX, -we * _SX, 0, -1)
        for Q in polys:
            k.poly(Q)
            k.poly(_mir(Q))


for _j in range(_NS):
    _side_step(_j)


@el("115w", "White side panels and wedges", PA, "panel", role="m", z=3, mirror=True)
def _(k):
    k.poly(_u(_side_region()))
    k.poly(_u(_wedge()))


# ───────── the bar triangles ─────────

_BARS = _D["bars"]
_BW = _BARS["width_px"]
_FADE = np.asarray(_D["bar_fade"], float)
_NF = 8
_F_THR = [float(np.interp((j + 1) / _NF, _FADE[:, 1], _FADE[:, 0])) for j in range(_NF - 1)]   # band edges, px
_F_EDGES = [_FADE[0, 0]] + _F_THR + [_FADE[-1, 0]]


def _chev_mid(x):
    a = (_LN["chev_top"][0] + _LN["chev_bot"][0]) / 2
    b = (_LN["chev_top"][1] + _LN["chev_bot"][1]) / 2
    return a * x + b


def _bar_runs():
    """(x, top, bottom, zone) in px; ends cut by a cover (image top, chevron or wedge) run on under it."""
    out = []
    for x, t, b, z, g, tc, bc, _m in _BARS["bars"]:
        if tc:
            t = -12.0
        if z == 1:
            lim = _chev_mid(x)
            if bc:
                b = lim + 10
            b = min(b, lim)
            if b - t < 0.5:
                continue
        out.append((x, t, b, z))
    return out


def _bar_rect(x, t, b):
    """Paths are written at 0.1-unit precision: the bars are exactly 0.4 units wide (3.4 px; measured 3.5) with
    their centres on the 0.1 grid, so every bar keeps the same width once written."""
    c = round(x * _SX, 1)
    return np.array([[c - 0.2, t * _SY], [c + 0.2, t * _SY], [c + 0.2, b * _SY], [c - 0.2, b * _SY]])


@el("115b", "Teal bar triangles", MA, "panel", role="a", z=2.9, mirror=True)
def _(k):
    y1 = _F_EDGES[-1]
    for x, t, b, z in _bar_runs():
        if z == 2:
            t = max(t, y1)
            if b - t < 0.3:
                continue
        k.poly(_bar_rect(x, t, b))


def _bar_fade(j):
    y0, y1 = _F_EDGES[j], _F_EDGES[j + 1]
    op = (j + 0.5) / _NF

    @el(f"115f{j}", f"Bar fade-in step {j + 1}", MA, "panel", role="a", z=2 + j * 0.01, mirror=True, opacity=round(op, 4))
    def _(k):
        for x, t, b, z in _bar_runs():
            if z != 2:
                continue
            tt, bb = max(t, y0), min(b, y1)
            if bb - tt > 0.3:
                k.poly(_bar_rect(x, tt, bb))


for _j in range(_NF):
    _bar_fade(_j)


# ───────── topo lines (my own, seeded) ─────────

_TP = _D["topo"]
_LW = _TP["width_px"] * 0.5 * (_SX + _SY)          # ~0.27 units
_G = 0.1                                           # field grid, units


def _topo_field():
    r = np.random.default_rng(115)
    nx, ny = int(32 / _G), int(130 / _G)
    F = 0.0
    for s, w in ((2.8, 1.0), (1.6, 0.3)):
        f = gaussian_filter(r.standard_normal((ny, nx)), s / _G, mode="reflect")
        F = F + w * f / f.std()
    gy, gx = np.gradient(F, _G)
    g = np.median(np.hypot(gx, gy))
    return F, g


def _contours(F, y_off, step):
    lines = []
    for lev in np.arange(F.min() + step / 2, F.max(), step):
        for C in find_contours(F, lev):
            P = C[:, ::-1] * _G + [-2.0, y_off]
            closed = np.hypot(*(P[0] - P[-1])) < 1e-6
            d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
            if d[-1] < (4.0 if closed else 1.5):
                continue
            n = max(8, int(d[-1] / 0.2))
            t = np.linspace(0, d[-1], n, endpoint=not closed)
            Q = np.c_[np.interp(t, d, P[:, 0]), np.interp(t, d, P[:, 1])]
            mode = "wrap" if closed else "nearest"
            Q = np.c_[gaussian_filter1d(Q[:, 0], 3.0, mode=mode), gaussian_filter1d(Q[:, 1], 3.0, mode=mode)]
            lines.append((Q, closed))
    return lines


def _density(lines, x0, x1, y0, y1):
    L = 0.0
    for Q, _c in lines:
        m = (Q[:-1, 0] > x0) & (Q[:-1, 0] < x1) & (Q[:-1, 1] > y0) & (Q[:-1, 1] < y1)
        L += np.hypot(*np.diff(Q, axis=0).T)[m].sum()
    return L / ((x1 - x0) * (y1 - y0))


# the measured line cover (ink area share of 2.4 px lines) where each panel shows at full strength
_TOPO_WIN = {"top": ((0, 14, 41, 55), 0.186), "bot": ((0, 18, 107, 125), 0.158)}


def _topo_lines():
    """Centrelines (units) of my contour lines. The field is split at y 82 units (the top panel's lines are gone
    by y 71, the lower ones start at 93); each part's level step is set so its line cover matches the
    reference's measured cover in a window where that panel is at full strength."""
    F, g = _topo_field()
    cut = int((82 + 3.0) / _G)
    out = []
    for key, Fp, y_off in (("top", F[:cut], -3.0), ("bot", F[cut:], -3.0 + cut * _G)):
        win, cov = _TOPO_WIN[key]
        step = g * _TP["spacing_px"] * 0.5 * (_SX + _SY)
        for _ in range(3):
            dens = _density(_contours(Fp, y_off, step), *win)
            step *= dens * _LW / cov
        out += _contours(Fp, y_off, step)
    return out


def _ribbon(Q, closed, hw):
    """Even-width stroke polygon(s) along Q. A closed line is drawn as two open halves that overlap by a quarter
    of its length (one piece's paths fill as a union, so the overlap never darkens); each half narrows by 4 %
    over its last 0.6 units so its square end sits inside the other half and leaves no notch."""
    if closed:
        n = len(Q)
        h = n // 2
        ov = max(3, n // 8)
        idx_a = np.arange(-ov, h + ov) % n
        idx_b = np.arange(h - ov, n + ov) % n
        return [_open_ribbon(Q[idx_a], hw, True), _open_ribbon(Q[idx_b], hw, True)]
    return [_open_ribbon(Q, hw, False)]


def _open_ribbon(Q, hw, taper):
    d = np.gradient(Q, axis=0)
    n = np.c_[-d[:, 1], d[:, 0]] / (np.hypot(*d.T)[:, None] + 1e-12)
    w = np.full(len(Q), hw)
    if taper:
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]
        e = np.minimum(s, s[-1] - s)
        w = hw * (1 - 0.04 * np.clip(1 - e / 0.6, 0, 1))
    return np.vstack([Q + n * w[:, None], (Q - n * w[:, None])[::-1]])


def _side_inside(p):
    """>= 0 inside the side panel (units): under its top line and left of the body edge."""
    x, y = p[0] / _SX, p[1] / _SY
    return min(y - _line("side_top", x), _body_edge(y) - x)


def _inside_runs(R, closed):
    """Split a centreline where it leaves the side panel (one sample past each crossing is kept, so the stroke
    still reaches the edge before it is clipped)."""
    ins = np.array([_side_inside(p) > -_LW for p in R])
    if ins.all():
        return [(R, closed)]
    if closed:
        i0 = int(np.nonzero(~ins)[0][0])
        R = np.roll(R, -i0, 0)
        ins = np.roll(ins, -i0)
        R = np.vstack([R, R[:1]])
        ins = np.r_[ins, ins[:1]]
    out, i, n = [], 0, len(R)
    while i < n:
        if not ins[i]:
            i += 1
            continue
        j = i
        while j < n and ins[j]:
            j += 1
        a, b = max(0, i - 1), min(n, j + 1)
        if b - a >= 2:
            out.append((R[a:b], False))
        i = j
    return out


def _fade_of(y_px, tab):
    tab = np.asarray(tab, float)
    return np.interp(y_px, tab[:, 0], tab[:, 1])


_NT = 6
_TOPO_CACHE = {}


def _topo_pieces():
    """Split every line at the fade-band edges; returns {band: [stroke polygons]} (band 0 faintest)."""
    if _TOPO_CACHE:
        return _TOPO_CACHE
    bands = {j: [] for j in range(_NT)}

    def level(y_u):
        y = y_u / _SY
        v = max(_fade_of(y, _TP["fade_top"]), _fade_of(y, _TP["fade_bot"]))
        return int(np.clip(np.floor(v * _NT + 0.5), 0, _NT)) - 1   # -1: not drawn

    for Q, closed in _topo_lines():
        lv = np.array([level(p[1]) for p in Q])
        if (lv < 0).all():
            continue
        if closed and (lv == lv[0]).all():
            runs = [(Q, True, lv[0])]
        else:
            if closed:
                i0 = int(np.nonzero(lv != lv[0])[0][0])
                Q = np.roll(Q, -i0, 0)
                lv = np.roll(lv, -i0)
                Q = np.vstack([Q, Q[:1]])
                lv = np.r_[lv, lv[:1]]
            runs, s = [], 0
            for i in range(1, len(Q) + 1):
                if i == len(Q) or lv[i] != lv[s]:
                    R = Q[s:i]
                    # run on to the band edge (half a sample) so neighbouring bands meet
                    if s > 0:
                        R = np.vstack([(Q[s - 1] + Q[s]) / 2, R])
                    if i < len(Q):
                        R = np.vstack([R, (Q[i - 1] + Q[i]) / 2])
                    if len(R) >= 2:
                        runs.append((R, False, lv[s]))
                    s = i
        for R, cl, b in runs:
            if b < 0:
                continue
            for R2, cl2 in _inside_runs(R, cl):
                for P in _ribbon(R2, cl2, _LW / 2):
                    # each sub-run crosses the panel edge at most once at each end, so the clip stays one piece
                    P = _clip(P, _side_inside)
                    if len(P) >= 3 and abs(_area(P)) > 0.005:
                        bands[int(b)].append(P)
    _TOPO_CACHE.update(bands)
    return _TOPO_CACHE


def _topo_step(j):
    @el(f"115t{j}", f"Topo lines step {j + 1}", MA, "panel", role="#000000", z=5 + j * 0.01, mirror=True,
        opacity=round(_TP["alpha"] * (j + 1) / _NT, 4))
    def _(k):
        for P in _topo_pieces()[j]:
            k.poly(P)


for _j in range(_NT):
    _topo_step(_j)


# ───────── white outlines and dash trails, black strips ─────────

_DS = _D["dashes"]


def _trail(name, color_first_from_top=True):
    """Dash rectangles (units) on a smooth path through the measured centres: a quadratic x(y) and an even step."""
    C = np.asarray(_DS["centres_px"][name], float)[1:]     # [0] is the arrow
    k_ = np.arange(len(C))
    py = np.polyfit(k_, C[:, 1], 1)
    px = np.polyfit(C[:, 1], C[:, 0], 2)
    sizes = np.asarray(_DS["sizes_px"], float)
    out = []
    for i in range(len(C)):
        y = np.polyval(py, i)
        x = np.polyval(px, y)
        dx = np.polyval(np.polyder(px), y)
        t = np.array([dx, 1.0]) / np.hypot(dx, 1.0)           # along the path (down)
        nrm = np.array([t[1], -t[0]])
        w, h = sizes[i]
        # upright rectangles snapped to the 0.1-unit grid the paths are written on (the trail leans only 8 degrees),
        # so each dash keeps its exact size; the thinnest are held at 0.1 units
        cx, cy = x * _SX, y * _SY
        hw = max(0.1, round(w * _SX, 1)) / 2
        hh = round(h * _SY, 1) / 2
        x0 = round(cx - hw, 1)
        x1 = x0 + 2 * hw
        y0 = round(cy - hh, 1)
        y1 = y0 + 2 * hh
        out.append(np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]))
    out.append(_u(_DS["arrows_px"][name]))
    return out


def _white_outlines():
    y = _ys(_YP1, _YBOT)
    l = _curve("lsL", y)
    L = np.vstack([np.c_[l - _D["white"]["left_px"], y], np.c_[l + 1.0, y][::-1]])
    y2 = _ys(_YP2, _YBOT)
    r = _curve("lsR", y2)
    rr = np.minimum(r + _D["white"]["right_px"], _body_edge(y2))
    keep = rr > r + 0.05
    Rr = np.vstack([np.c_[r - 1.0, y2][keep], np.c_[rr, y2][keep][::-1]])
    return [_u(L), _u(Rr)]


@el("115o", "White outlines and white dash trails", PA, "panel", role="m", z=6, mirror=True)
def _(k):
    for P in _white_outlines():
        k.poly(P)
    for P in _trail("wup") + _trail("wlo"):
        k.poly(P)


@el("115c", "Black chevron", PA, "panel", role="l", z=7, mirror=False)
def _(k):
    k.poly(_chevron())


@el(115, "Teal bar-triangles with topo side panels", PA, "panel", colors=_C115, texture=["none", 0, 0], role="l", z=7.1,
    mirror=True)
def _(k):
    k.poly(_u(_needle()))
    k.poly(_u(_big_shape()))
    k.poly(_u(_left_strip()))
    for P in _trail("black"):
        k.poly(P)
