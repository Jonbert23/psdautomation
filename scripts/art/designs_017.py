"""Design 17: teal-to-white jersey with a white line network, a honeycomb band, black blades and a teal centre arrow
(the user's reference 010_4593249510843788864.jpg, 710 x 980; the design itself is the 640 x 908 rectangle inside the
grey mock-up frame, x 35-675, y 36-944).

Every number is a measurement of that 640 x 908 crop in its own pixels (pixel centres at integers), converted to panel
units by _u. Mirrored about x 319.5 (flip-difference minimum, all three bands of the image), except the honeycomb,
whose columns are not centred on the axis (drawn full width).
  ground     teal #10a09f... measured (16,157,167) to y 288, then teal over a neutral grey (150,150,153) over white:
             teal alpha and grey alpha fitted per row (piecewise linear, knots every 40 px; mean error 5.6 RGB),
             drawn as opacity bands
  network    white lines 3.0 px wide (equivalent width at full white), 81 straight edges between 70 vertices
             (ref_data/d017.json: ridge lines fitted sub-pixel, vertices = least-squares meeting points); white at
             0.95 to y 65, fading to 0 at y 176 (line peak contrast measured every 10 px)
  honeycomb  pointy-top cells, columns 22.443 px apart (vertical edges at 22.20 + 22.443 i, rms 0.46 px over 6 rows),
             rows 18.755 px apart from y 335.18, lines 2.7 px, colour (52,128,136); opacity per row measured from the
             line contrast (0.05 at y 260, full 391-467, 0.05 at y 598)
  side panel teal (15,154,172), top edge y = 377.71 + 1.0442 (x - 31.91); black wedge on it between the lines
             through (96.08, 441.6) dir (0.7127, 0.7015) and (98.7, 449.78) dir (0.6784, 0.7347); its right side a
             black stroke (outer and inner edges fitted with slight bows, rms 0.06 px) tapering to a tip at y ~760;
             fades out below y 520 (teal and grey alpha fitted per row)
  spike      black needle: straight edges dx/dy -0.1595 / -0.1617 with quadratic blends into the top tip
             (rms 0.10 / 0.12 px), cut at the bottom by an edge dx/dy -0.244
  dashes     25 white bars (10.96 x 4.45 px, top edges slope 0.21) every 12.11 px down a column dx/dy -0.178;
             21 black bars (7.3 x 4.28 px) every 12.10 px down a column dx/dy -0.177 from (60.0, 538.9)
  hatch      dark lines slope 1.026 px, 3.739 px apart (vertical), half covered, in a parallelogram (0,377.08)
             (63.23,441.16) (53.62,531.01) (0,476.91)
  blade      black triangle: edges through (187.28,522.26) dir (0.7221,0.6918), (241.04,637.5) dir (0.0819,0.9966),
             (193.0,596.4) dir (0.4202,0.9074)
  fan        11 teal lines 3.6 px wide: diagonals dx/dy 1/2.2 at x = 147.69 + 13.067 i (y 800), verticals at
             x = 169.55 + 11.8465 i; fading in along u = 0.856 x + 0.517 y (0 at u 450, full at u 645)
  centre     teal arrow: roof top y = 630.98 - 0.5031 (x - 272.38), bottom y = 659.63 - 0.4779 (x - 264.81),
             stem from x 301.2; under the roof a panel white to grey-teal from left to right (teal and grey alpha
             fitted per column) cut by a line slope 2.003 through (283.43, 781.39); a white line 3.7 px at x 299.4
             with a tapered hook (fitted cubic); black bar 6.99 px wide, y 648-859, 16.9 px wide y 681-736
  grunge     grey (190,190,190) splinters covering ~33% of the lower third: an original procedural tile, fading in
             from y ~560 (texture band)
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import NA, T, pat

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d017.json")) as _f:
    _NET = json.load(_f)

_W, _H = 640.0, 908.0
_AX = 319.5
_C17 = ["#fdfefe", "#10a0a7", "#050607", "#0b2e35"]
_GREY = "#969699"


def _u(P):
    P = np.asarray(P, float).reshape(-1, 2)
    return np.c_[(P[:, 0] + 0.5) * 100 / _W, (P[:, 1] + 0.5) * 125 / _H]


# ───────── small geometry helpers (px space) ─────────

def _ln(c, d):
    c, d = np.asarray(c, float), np.asarray(d, float)
    return c, d / np.linalg.norm(d)


def _meet(l1, l2):
    (c1, d1), (c2, d2) = l1, l2
    s = np.linalg.solve(np.array([d1, -d2]).T, c2 - c1)
    return c1 + s[0] * d1


def _x_at(l, y):
    c, d = l
    return c[0] + (y - c[1]) * d[0] / d[1]


def _y_at(l, x):
    c, d = l
    return c[1] + (x - c[0]) * d[1] / d[0]


def _clip(P, n, c, keep_ge=True):
    """Sutherland-Hodgman against the half-plane n.p >= c (or <= c)."""
    P = np.asarray(P, float)
    n = np.asarray(n, float)
    f = (P @ n - c) if keep_ge else (c - P @ n)
    out = []
    for i in range(len(P)):
        p, q, fp, fq = P[i - 1], P[i], f[i - 1], f[i]
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out) if len(out) >= 3 else None


def _strip(P, n, lo, hi):
    Q = _clip(P, n, lo, True)
    return None if Q is None else _clip(Q, n, hi, False)


def _band(a, b, w, ext=0.0):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    nv = np.array([-d[1], d[0]]) * w / 2
    a, b = a - d * ext, b + d * ext
    return np.array([a + nv, b + nv, b - nv, a - nv])


def _disc(c, r, n=16):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.c_[c[0] + r * np.cos(t), c[1] + r * np.sin(t)]


def _offset_polyline(P, w):
    """An even band w px wide along an open polyline, mitred bends, square ends."""
    P = np.asarray(P, float)
    d = np.diff(P, axis=0)
    d /= np.hypot(*d.T)[:, None]
    nn = np.c_[-d[:, 1], d[:, 0]]
    off = [nn[0]]
    for j in range(1, len(P) - 1):
        m = nn[j - 1] + nn[j]
        m /= np.linalg.norm(m)
        off.append(m / (m @ nn[j]))
    off.append(nn[-1])
    off = np.array(off) * w / 2
    return np.vstack([P + off, (P - off)[::-1]])


def _levels(alpha, lo, hi, quant, step=0.5):
    """Group [lo, hi) into runs of equal quantised alpha: {level: [(t0, t1), ...]} (level 0 dropped)."""
    ts = np.arange(lo, hi + step, step)
    lv = np.round(np.clip(alpha(ts), 0, 1) / quant) * quant
    out = {}
    i = 0
    while i < len(ts) - 1:
        j = i
        while j + 1 < len(ts) - 1 and lv[j + 1] == lv[i]:
            j += 1
        if lv[i] > 0:
            out.setdefault(round(float(lv[i]), 3), []).append((ts[i], ts[j + 1]))
        i = j + 1
    return out


def _register(prefix, label, group, role, z, mirror, levels, draw_level):
    """One piece per opacity level; draw_level(k, spans) draws that level's parts."""
    for i, (lv, spans) in enumerate(sorted(levels.items())):
        op = None if lv >= 0.999 else lv
        el(f"017{prefix}{i:02d}", f"{label} {int(round(lv * 100))}%", group, "panel", role=role, z=z, mirror=mirror,
           opacity=op)(lambda k, spans=spans: draw_level(k, spans))


def _stack(alpha, lo, hi, quant, far, decreasing=True, step=0.25):
    """Opacity bands without seams: nested pieces that all reach out to `far` and end at successive band edges,
    their opacities chosen so the stacked cover equals each band's alpha (1 - prod(1 - o)). Returns
    [(opacity or None, [(t0, t1)], level)]. alpha must fall as t moves away from `far`."""
    ts = np.arange(lo, hi + step, step)
    lv = np.round(np.clip(alpha(ts), 0, 1) / quant) * quant
    lv = np.minimum.accumulate(lv) if decreasing else np.minimum.accumulate(lv[::-1])[::-1]
    segs = []  # (level, end) ordered away from far
    order = range(len(ts)) if decreasing else range(len(ts) - 1, -1, -1)
    for i in order:
        if segs and segs[-1][0] == lv[i]:
            segs[-1][1] = ts[i]
        else:
            segs.append([lv[i], ts[i]])
    out = []
    for j, (a, end) in enumerate(segs):
        if a <= 0:
            break
        nxt = segs[j + 1][0] if j + 1 < len(segs) else 0.0
        o = 1.0 if a >= 0.999 else 1 - (1 - a) / (1 - nxt)
        span = (far, end + step / 2) if decreasing else (end - step / 2, far)
        out.append((None if o >= 0.999 else round(float(o), 4), [span], float(a)))
    return out


def _register_stack(prefix, label, group, role, z, mirror, items, draw_level):
    for i, (op, spans, a) in enumerate(items):
        el(f"017{prefix}{i:02d}", f"{label} {int(round(a * 100))}%", group, "panel", role=role, z=z, mirror=mirror,
           opacity=op)(lambda k, spans=spans: draw_level(k, spans))


def _poly(k, P):
    if P is not None and len(P) >= 3:
        k.poly(_u(P))


# ───────── ground: teal over grey over white, by rows ─────────

_BG_K = np.array([290, 330, 370, 410, 450, 490, 530, 570, 610, 650, 700, 720.])
_BG_A = np.array([0.953, 0.742, 0.574, 0.454, 0.362, 0.277, 0.201, 0.145, 0.103, 0.034, 0.003, 0.0])
_BG_B = np.array([0.655, 0.565, 0.479, 0.401, 0.332, 0.272, 0.222, 0.181, 0.132, 0.054, 0.012, 0.0])
_TEAL_TO = 288.0  # solid teal above (row colour (16,157,167) unchanged to here)


def _bg_a(y):
    return np.where(y < _TEAL_TO, 1.0, np.interp(y, np.r_[_TEAL_TO, _BG_K], np.r_[1.0, _BG_A]))


def _bg_b(y):
    return np.interp(y, _BG_K, _BG_B)


def _rows(k, spans):
    for t0, t1 in spans:
        _poly(k, [[-12, t0], [652, t0], [652, t1], [-12, t1]])


_BGA = _stack(_bg_a, _TEAL_TO, 720, 0.03, -12)
_BGB = _stack(_bg_b, 300, 720, 0.04, -12)


@el(17, "Teal honeycomb fade with black blades", PA, "panel", colors=_C17, role="a", z=2, mirror=False,
    texture=["es-tx-d017-grunge", 0.5, 1.0, "#bebebe", 115.0, 0.84])
def _(k):
    _rows(k, [(-12, _TEAL_TO + 0.5)])


_register_stack("a", "Teal fade", PA, "a", 2, False, _BGA, _rows)
_register_stack("b", "Grey under the teal fade", PA, _GREY, 1, False, _BGB, _rows)


# ───────── white line network (top) ─────────

_NV = np.array(_NET["V"], float)
_NE = _NET["E"]
_NW = 3.0


def _close_ends():
    """A line end that stops short of the line it meets (the fit lost the last few px in a crowded joint) is run
    on into the joint just ahead of it (within 4 px of its path) or along its own line to the first edge it
    reaches, within 26 px."""
    deg = np.bincount(np.array(_NE).ravel(), minlength=len(_NV))
    for v in np.nonzero(deg == 1)[0]:
        p = _NV[v]
        if p[1] < 2 or p[0] < 2 or p[0] > _AX - 1 or p[1] > 150:
            continue
        u = [b if a == v else a for a, b in _NE if v in (a, b)][0]
        d = p - _NV[u]
        d /= np.linalg.norm(d)
        best = None
        # a joint just ahead (within 4 px of the line's path): run on into it
        for w in range(len(_NV)):
            if w in (v, u) or deg[w] < 2:
                continue
            q = _NV[w] - p
            t = q @ d
            if 0 < t < 26 and abs(q @ np.array([-d[1], d[0]])) < 4 and (best is None or t < best[0]):
                best = (t, _NV[w].copy())
        if best is not None:
            _NV[v] = best[1]
            continue
        for a, b in _NE:
            if v in (a, b):
                continue
            A, B = _NV[a], _NV[b]
            M = np.array([d, A - B]).T
            if abs(np.linalg.det(M)) < 1e-6:
                continue
            t, sg = np.linalg.solve(M, A - p)
            if 0 < t < 26 and -0.02 <= sg <= 1.02 and (best is None or t < best):
                best = t
        if best is not None:
            _NV[v] = p + d * best


_close_ends()
# two joints the ridge fit split apart (seen on the zoomed reference): the apex at (83, 66) hangs from the hub at
# (86, 57), and the end at (165, 51) runs into the hub at (181, 42)
for _a, _b in (((83, 66), (86, 57)), ((165, 51), (181, 42))):
    _ia = int(np.argmin(np.linalg.norm(_NV - _a, axis=1)))
    _ib = int(np.argmin(np.linalg.norm(_NV - _b, axis=1)))
    _NE = _NE + [[_ia, _ib]]


def _net_alpha(y):
    return 0.95 * np.interp(y, [65, 75, 85, 95, 105, 115, 125, 135, 145, 155, 165, 176],
                            [1, .85, .75, .68, .62, .56, .5, .41, .32, .25, .14, 0])


def _net_parts():
    parts = [_band(_NV[a], _NV[b], _NW) for a, b in _NE]
    deg = np.bincount(np.array(_NE).ravel(), minlength=len(_NV))
    parts += [_disc(_NV[v], _NW / 2) for v in range(len(_NV)) if deg[v] >= 2]
    return parts


def _net_draw(k, spans):
    for P in _net_parts():
        P = _clip(P, [1, 0], _AX, False)  # left half; the app adds the mirror
        if P is None:
            continue
        for t0, t1 in spans:
            _poly(k, _strip(P, [0, 1], t0, t1))


_register("n", "White line network", MA, "m", 4, True, _levels(_net_alpha, -10, 178, 0.05), _net_draw)


# ───────── honeycomb (full width) ─────────

_HA, _HB, _HE0, _HY0, _HW = 22.443, 18.755, 22.20, 335.18, 2.7
_HR = _HB / 1.5
_HONEY_A = ([241.5, 260.2, 278.9, 297.7, 316.4, 335.2, 353.9, 372.7, 391.4, 466.5, 485.2, 504.0, 522.7, 541.5, 560.2, 579.0, 597.8, 616.5],
            [0.0, 0.05, 0.26, 0.45, 0.75, 0.81, 0.92, 0.93, 1.0, 1.0, 0.8, 0.72, 0.53, 0.29, 0.2, 0.22, 0.05, 0.0])


def _honey_alpha(y):
    return np.interp(y, *_HONEY_A)


def _visible_span(y):
    """x range (px) not covered by the opaque tops of the two side panels at height y."""
    if y >= 515:
        return -40.0, 680.0
    xl = min(_x_at(_PT, y), _x_at(_SO_LINE, y)) if y > _panel_top_y(-12) else -40.0
    return xl - 2 * _HA, 2 * _AX - xl + 2 * _HA


def _honey_rows():
    """Per cell row j: (alpha of its zigzag, zigzag polyline), (alpha of its verticals, vertical edges). The
    zigzag is the row's upper outline (shared with the row above); the verticals join it to the next zigzag."""
    rows = []
    for j in range(-5, 15):
        cy = _HY0 + j * _HB
        x0 = _HE0 + (_HA / 2 if j % 2 else 0)
        lo, hi = _visible_span(cy - _HR)
        i0, i1 = int(np.floor((lo - x0) / _HA)), int(np.ceil((hi - x0) / _HA))
        zz = []
        for i in range(i0, i1 + 1):
            xe = x0 + i * _HA
            zz += [(xe, cy - _HR / 2), (xe + _HA / 2, cy - _HR)]
        zz.append((x0 + (i1 + 1) * _HA, cy - _HR / 2))
        lo, hi = _visible_span(cy - _HR / 2)
        vs = [(x0 + i * _HA, cy) for i in range(i0, i1 + 2) if lo <= x0 + i * _HA <= hi]
        rows.append((float(_honey_alpha(cy - 0.75 * _HR)), zz, float(_honey_alpha(cy)), vs))
    return rows


def _honey_levels():
    out = {}
    for za, zz, va, vs in _honey_rows():
        for a, item in ((za, ("z", zz)), (va, ("v", vs))):
            lv = round(round(a / 0.1) * 0.1, 3)
            if lv > 0:
                out.setdefault(lv, []).append(item)
    return out


def _honey_draw(k, items):
    for kind, data in items:
        if kind == "z":
            _poly(k, _offset_polyline(data, _HW))
        else:
            for x, cy in data:
                _poly(k, _band((x, cy - _HR / 2), (x, cy + _HR / 2), _HW, ext=_HW * 0.29))


# ───────── side panel ─────────

_PT = _ln((31.91, 377.71), (0.6917, 0.7222))        # panel top edge
_WO = _ln((96.08, 441.60), (0.7127, 0.7015))        # black wedge, outer edge
_WI = _ln((98.70, 449.78), (0.6784, 0.7347))        # black wedge, inner edge
_SO = ((98.86, 602.99), (-0.2, 0.9798), (7e-05, 1.5e-04, -0.24463))   # stroke outer edge: line + bow
_SI = ((90.83, 613.87), (-0.1896, 0.9819), (-7e-05, 0.0, 0.30412))    # stroke inner edge
_SO_LINE = _ln(_SO[0], _SO[1])


def _panel_top_y(x):
    return _y_at(_PT, x)


def _bow_pts(spec, t):
    c, d, co = spec
    c, d = np.asarray(c, float), np.asarray(d, float) / np.linalg.norm(d)
    nv = np.array([-d[1], d[0]])
    t = np.asarray(t, float)
    return c + np.outer(t, d) + np.outer(np.polyval(co, t), nv)


def _bow_meet(spec, line):
    """Where a bowed edge crosses a straight line (bisection on t)."""
    c, d = line
    nv = np.array([-d[1], d[0]])
    lo, hi = -250.0, 0.0
    f = lambda t: (_bow_pts(spec, [t])[0] - c) @ nv  # noqa: E731
    for _ in range(80):
        m = (lo + hi) / 2
        if np.sign(f(m)) == np.sign(f(lo)):
            lo = m
        else:
            hi = m
    return (lo + hi) / 2


def _bow_tip():
    """Bottom tip where the stroke's two bowed edges meet."""
    lo, hi = 100.0, 200.0
    g = lambda t: _bow_pts(_SO, [t])[0][0] - _bow_pts(_SI, [_t_at_y(_SI, _bow_pts(_SO, [t])[0][1])])[0][0]  # noqa: E731
    for _ in range(80):
        m = (lo + hi) / 2
        if np.sign(g(m)) == np.sign(g(lo)):
            lo = m
        else:
            hi = m
    return (lo + hi) / 2


def _t_at_y(spec, y):
    lo, hi = -400.0, 400.0
    for _ in range(80):
        m = (lo + hi) / 2
        if _bow_pts(spec, [m])[0][1] < y:
            lo = m
        else:
            hi = m
    return (lo + hi) / 2


_T_SO0 = _bow_meet(_SO, _WO)       # outer corner
_T_SI0 = _bow_meet(_SI, _WI)       # inner corner
_T_TIP = _bow_tip()
_WEDGE0 = _meet(_WO, _WI)          # where the wedge starts on the panel edge


def _panel_poly():
    """The side panel (left), out past the frame; its right side follows the stroke's outer edge, then runs on
    straight past the tip."""
    tt = np.linspace(_T_SO0, _T_TIP, 60)
    E = _bow_pts(_SO, tt)
    d = E[-1] - E[-2]
    d /= np.linalg.norm(d)
    far = E[-1] + d * ((935 - E[-1][1]) / d[1])
    top_l = np.array([-12, _panel_top_y(-12)])
    return np.vstack([top_l, _WEDGE0, E, far, [-12, 935]])


_SP_K = np.array([520, 560, 600, 640, 680, 720, 760, 800, 830.])
_SP_A = np.array([1.0, 0.86, 0.493, 0.296, 0.173, 0.115, 0.01, 0.0, 0.0])
_SP_B = np.array([0.789, 0.623, 0.471, 0.364, 0.252, 0.159, 0.027, 0.0, 0.0])


def _panel_rows(k, spans):
    P = _panel_poly()
    for t0, t1 in spans:
        _poly(k, _strip(P, [0, 1], t0, t1))


_SPA = _stack(lambda y: np.where(y < 520, 1.0, np.interp(y, _SP_K, _SP_A)), 500, 835, 0.035, -1e3)
_SPB = _stack(lambda y: np.interp(y, _SP_K, _SP_B), 520, 835, 0.04, -1e3)
_register("h", "Honeycomb lines", HU, "#348088", 3, False, _honey_levels(), _honey_draw)
_register_stack("s", "Side panel teal", PA, "a", 7, True, _SPA, _panel_rows)
_register_stack("t", "Grey under the side panel fade", PA, _GREY, 6, True, _SPB, _panel_rows)


@el("017e", "Black stroke and wedge on the side panel", SK, "panel", role="b", z=9, mirror=True)
def _(k):
    out = _bow_pts(_SO, np.linspace(_T_SO0, _T_TIP, 80))
    tip = out[-1]
    t_in1 = _t_at_y(_SI, tip[1])
    inn = _bow_pts(_SI, np.linspace(_T_SI0, t_in1, 80))
    k.poly(_u(np.vstack([[_WEDGE0], out, inn[::-1]])))


# spike: straight edges with quadratic blends into the top tip
_SL = _ln((49.6, 644.94), (-0.1575, 0.9875))
_SR = _ln((61.47, 612.72), (-0.1596, 0.9872))
_SB = _ln((34.91, 769.04), (-0.237, 0.9715))     # lower right edge
_SLL = _ln((31.81, 760.0), (-0.068, 1.0))        # lower left edge (rows 760-784)
_BL, _BR = (509.97, 1.63280686e-03), (513.876, -1.38839154e-03)


def _spike_x(line, blend, y):
    y = np.asarray(y, float)
    return _x_at(line, y) + blend[1] * np.clip(blend[0] - y, 0, None) ** 2


def _spike_tip_y():
    lo, hi = 440.0, 505.0
    f = lambda y: _spike_x(_SL, _BL, y) - _spike_x(_SR, _BR, y)  # noqa: E731
    for _ in range(80):
        m = (lo + hi) / 2
        if np.sign(f(m)) == np.sign(f(hi)):
            hi = m
        else:
            lo = m
    return (lo + hi) / 2


@el("017f", "Black needle on the side panel", SK, "panel", role="b", z=9, mirror=True)
def _(k):
    yt = _spike_tip_y()
    r1 = _meet(_SR, _SB)
    b = _meet(_SLL, _SB)
    j = _meet(_SL, _SLL)
    yr = np.linspace(yt, r1[1], 90)
    yl = np.linspace(j[1], yt, 90)
    right = np.c_[_spike_x(_SR, _BR, yr), yr]
    left = np.c_[_spike_x(_SL, _BL, yl), yl]
    k.poly(_u(np.vstack([right, [b], left[:-1]])))


def _bar_pts(c, A, B):
    c, A, B = (np.asarray(v, float) for v in (c, A, B))
    return np.array([c - A - B, c + A - B, c + A + B, c - A + B])


@el("017w", "White bars down the side panel", HU, "panel", role="m", z=8, mirror=True)
def _(k):
    ys = np.array([477.83, 489.99, 502.03, 514.10, 526.08, 538.40, 550.38, 562.60, 574.61, 586.80, 598.81, 611.05, 623.18])
    xs = np.array([103.59, 101.43, 99.27, 96.91, 94.77, 92.76, 90.43, 88.46, 86.29, 84.32, 81.94, 79.96, 77.80])
    i = np.arange(len(ys))
    fy, fx = np.polyfit(i, ys, 1), np.polyfit(i, xs, 1)
    col = np.array([fx[0], fy[0]]) / fy[0]
    for j in range(25):
        c = (np.polyval(fx, j), np.polyval(fy, j))
        k.poly(_u(_bar_pts(c, 5.48 * np.array([1, 0.21]), 2.225 * col)))


@el("017d", "Black bars down the side panel", HU, "panel", role="b", z=9, mirror=True)
def _(k):
    col = np.array([-2.1439, 12.1006]) / 12.1006
    for j in range(21):
        c = (59.997 - 2.1439 * j, 538.893 + 12.1006 * j)
        k.poly(_u(_bar_pts(c, 3.65 * np.array([1, 0.214]), 2.14 * col)))


# hatch: in panel units so every line keeps one exact width after the path data's 0.1-unit rounding
_HT = _ln((0.0, 377.08), (63.23, 63.23 * 1.0135))
_HRT = _ln((63.23, 441.16), (53.62 - 63.23, 531.01 - 441.16))
_HBT = _ln((0.0, 476.91), (1.0, 1.0089))


@el("017k", "Dark hatching on the side panel", HU, "panel", role="#1a2a33", z=8, mirror=True)
def _(k):
    # In panel units, line k's centre is Y = 0.0344 + 0.51479 k + 0.90396 X (from y = 0.263 + 3.7394 k + 1.026 x px).
    # Each line is 0.3 units tall; its two ends are vertical cuts (X = -1 beyond the frame, and the hatch's right
    # edge snapped to 0.1), so both corners of an end share one fractional part and the path data's 0.1-unit
    # rounding moves them together: every line keeps exactly the same width.
    s = 1.026 * (125 / _H) / (100 / _W)
    for kk in range(95, 135):
        yt = 0.0344 + 0.51479 * kk - 0.15
        yc = (yt + 0.15) / (125 / _H) - 0.5   # centre at X = 0 in px (x = -0.5)
        lo, hi = 0.0, 80.0
        for _ in range(60):
            m = (lo + hi) / 2
            if m < _x_at(_HRT, yc + 1.026 * (m + 0.5)):
                lo = m
            else:
                hi = m
        xr = round(((lo + 0.5) * 100 / _W) * 10) / 10

        def inside(Xu, Yu):
            x, y = Xu * _W / 100 - 0.5, Yu * _H / 125 - 0.5
            return _y_at(_HT, x) + 0.3 < y < _y_at(_HBT, x) - 0.3
        if not all(inside(X, yt + d + s * X) for X in (0.05, xr) for d in (0, 0.3)):
            continue
        k.poly([[-1.0, yt - s], [xr, yt + s * xr], [xr, yt + 0.3 + s * xr], [-1.0, yt + 0.3 - s]])


# ───────── fan of teal lines ─────────

_FN = np.array([0.98238, 0.18689])  # fade direction (fitted with the ramp: rms 0.18 over 160 samples on 11 lines)
_FU0, _FUL = 234.31, 100.76           # alpha 0 at u = 234.31, full 100.76 further on


def _fan_alpha(u):
    return np.clip((np.asarray(u, float) - _FU0) / _FUL, 0, 1)


def _fan_lines():
    """Each line: the diagonal (2.8 px wide) from where it fades in to the kink and the vertical (3.9 px; both
    measured equivalent widths) from the kink down, mitred where they meet."""
    out = []
    for i in range(11):
        xd, xv = 147.69 + 13.0667 * i, 169.55 + 11.84655 * i
        yk = 800 + 2.2 * (xv - xd)
        # top: where u = _FU0 on the diagonal x = xd + (y - 800) / 2.2
        yt = (_FU0 - _FN[0] * (xd - 800 / 2.2)) / (_FN[0] / 2.2 + _FN[1]) - 4
        top = np.array([xd + (yt - 800) / 2.2, yt])
        out.append(_kinked(top, np.array([xv, yk]), np.array([xv, 935.0]), 2.8, 3.9))
    return out


def _kinked(a, k_, b, w1, w2):
    """A band from a to the kink k_ (w1 wide) and on to b (w2 wide), its edges meeting in mitres at the kink."""
    d1 = (k_ - a) / np.linalg.norm(k_ - a)
    d2 = (b - k_) / np.linalg.norm(b - k_)
    n1, n2 = np.array([-d1[1], d1[0]]), np.array([-d2[1], d2[0]])
    side = []
    for sg in (1, -1):
        l1 = (a + sg * n1 * w1 / 2, d1)
        l2 = (k_ + sg * n2 * w2 / 2, d2)
        side.append([l1[0], _meet(l1, l2), b + sg * n2 * w2 / 2])
    return np.vstack([side[0], side[1][::-1]])


def _fan_draw(k, spans):
    for P in _fan_lines():
        for t0, t1 in spans:
            _poly(k, _strip(P, _FN, t0, t1))


_FL = _levels(_fan_alpha, _FU0 - 5, _FU0 + _FUL + 5, 0.05)
_FL = {lv: ([(sp[0][0], 1e4)] if lv >= 0.999 else sp) for lv, sp in _FL.items()}
_register("l", "Teal fan lines", BL, "a", 5, True, _FL, _fan_draw)


# ───────── blade ─────────

_B1 = _ln((187.28, 522.26), (0.7221, 0.6918))
_B2 = _ln((241.04, 637.50), (0.0819, 0.9966))
_B3 = _ln((193.00, 596.40), (0.4202, 0.9074))


@el("017x", "Black blade", SH, "panel", role="b", z=15, mirror=True)
def _(k):
    k.poly(_u([_meet(_B1, _B3), _meet(_B1, _B2), _meet(_B2, _B3)]))


# ───────── centre: arrow, graded panel, white line, black bar ─────────

_RT = _ln((272.38, 630.98), (0.8933, -0.4494))
_RB = _ln((264.81, 659.63), (0.9023, -0.4312))
_DG = _ln((283.43, 781.39), (0.4467, 0.8947))
_STEM = 301.2
_WL, _WLW = 299.4, 3.7


@el("017c", "Teal centre arrow", SP, "panel", role="a", z=13, mirror=True)
def _(k):
    xl = _x_at(_B2, 640) - 3  # the roof's left end runs under the blade
    k.poly(_u([[xl, _y_at(_RT, xl)], [_AX, _y_at(_RT, _AX)], [_AX, 935], [_STEM, 935], [_STEM, _y_at(_RB, _STEM)],
               [xl, _y_at(_RB, xl)]]))


def _gp_poly():
    x0 = _x_at(_B2, 700) - 3
    top = lambda x: _y_at(_RB, x) - 1.0  # noqa: E731  (tucked 1 px under the roof)
    xr = _STEM - 0.5
    return np.array([[x0, top(x0)], [xr, top(xr)], [xr, _y_at(_DG, xr)], [x0, _y_at(_DG, x0)]])


_GP_K = np.array([248, 256, 264, 272, 280, 288, 297.])
_GP_A = np.array([0.0, 0.0, 0.088, 0.207, 0.324, 0.46, 0.654])
_GP_B = np.array([0.008, 0.0, 0.09, 0.206, 0.347, 0.553, 0.859])


def _gp_cols(k, spans):
    P = _gp_poly()
    for t0, t1 in spans:
        _poly(k, _strip(P, [1, 0], t0, t1))


@el("017p", "White centre panel", SP, "panel", role="m", z=10, mirror=True)
def _(k):
    k.poly(_u(_gp_poly()))


_GPA = _stack(lambda x: np.interp(x, _GP_K, _GP_A), 240, 302, 0.035, 400, decreasing=False)
_GPB = _stack(lambda x: np.interp(x, _GP_K, _GP_B), 240, 302, 0.04, 400, decreasing=False)
_register_stack("q", "Grey shading on the centre panel", SP, _GREY, 11, True, _GPB, _gp_cols)
_register_stack("r", "Teal shading on the centre panel", SP, "a", 12, True, _GPA, _gp_cols)


@el("017y", "White line with a hook", SP, "panel", role="m", z=14, mirror=True)
def _(k):
    # hook centreline: cubic from the tail (tangent dx/dy measured -0.27 per px) into the vertical at x 299.4
    p0 = np.array([279.2, 640.6])
    p3 = np.array([_WL, 652.0])
    p1 = p0 + np.array([1, -0.27]) / np.hypot(1, -0.27) * 11.0
    p2 = p3 - np.array([0, 1]) * 9.0
    t = np.linspace(0, 1, 60)[:, None]
    C = (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t ** 2 * p2 + t ** 3 * p3
    d = np.gradient(C, axis=0)
    d /= np.linalg.norm(d, axis=1)[:, None]
    nv = np.c_[-d[:, 1], d[:, 0]]
    s = t[:, 0]
    half = _WLW / 2 * np.clip(s / 0.55, 0, 1) ** 0.8
    top = C + nv * half[:, None]
    bot = C - nv * half[:, None]
    # continue straight down to the hem
    tail = np.array([[_WL + _WLW / 2 * np.sign(nv[-1][0]) * 1, 935], [_WL - _WLW / 2 * np.sign(nv[-1][0]), 935]])
    k.poly(_u(np.vstack([top, tail, bot[::-1]])))


@el("017z", "Black centre bar", SK, "panel", role="b", z=16, mirror=True)
def _(k):
    k.poly([[49.454, 89.21], [50.0, 89.21], [50.0, 118.18], [49.454, 118.18]])
    k.poly([[48.676, 93.72], [50.0, 93.72], [50.0, 101.29], [48.676, 101.29]])


# ───────── grunge tile (original procedural splinters) ─────────

def _spindle(c, ang, L, w, bend, n=6):
    """A tapered splinter: pointed at both ends, widest a little before the middle, slightly bent."""
    d = np.array([np.cos(ang), np.sin(ang)])
    nv = np.array([-d[1], d[0]])
    t = np.linspace(0, 1, n + 2)[1:-1]
    half = w / 2 * np.sin(np.pi * t ** 0.85) ** 0.9
    mid = c + np.outer((t - 0.5) * L, d) + np.outer(bend * L * (t - t ** 2), nv)
    a, b = c - d * L / 2, c + d * L / 2
    return np.vstack([[a], mid + half[:, None] * nv, [b], (mid - half[:, None] * nv)[::-1]])


def _grunge_marks(seed=1717):
    r = np.random.default_rng(seed)
    marks = []
    fam = [(np.radians(30), 0.12, 70), (np.radians(-38), 0.14, 28), (np.radians(70), 0.2, 8)]
    for ang0, spread, cnt in fam:
        for _ in range(cnt):
            L = np.exp(r.uniform(np.log(6), np.log(40)))
            w = L * r.uniform(0.07, 0.2)
            marks.append(_spindle(r.uniform(0, 100, 2), ang0 + r.normal(0, spread), L, w, r.normal(0, 0.08)))
    for _ in range(40):  # long hairline scratches
        L = r.uniform(12, 45)
        marks.append(_spindle(r.uniform(0, 100, 2), np.radians(30 if r.random() < 0.7 else -38) + r.normal(0, 0.1), L, r.uniform(0.5, 1.0), 0, n=2))
    for _ in range(110):  # chips
        c = r.uniform(0, 100, 2)
        k_ = r.integers(3, 5)
        ang = np.sort(r.uniform(0, 2 * np.pi, k_))
        rad = r.uniform(0.4, 1.8) * r.uniform(0.6, 1.0, k_)
        marks.append(np.c_[c[0] + rad * np.cos(ang), c[1] + rad * np.sin(ang)])
    return marks


@pat("d017-grunge", "Grey splinter grunge", NA, "grunge splinter scratch crack distressed shard", scale=0.5)
def _():
    """Design 17's grunge, drawn new: tapered splinters in two crossing families (30 and -38 degrees, like the
    reference's scratch directions), long hairlines and small chips, about a third ink; seamless (every mark is
    repeated across the tile edges)."""
    k = T()
    for P in _grunge_marks():
        k.poly(P)
    return k
