"""Design 99: navy, red and cyan arcs over a grey tyre tread fading to white, navy motion fade top left
(reference 159_1004795366879627792.jpg, 881 x 1200 px; asymmetric, mirror=False everywhere).

Panel units X = x 100/881, Y = y 125/1200 (x, y in reference px). Measured on the reference's pixels
(scratch scripts fitedges.py, meas99.py, cell2.py; numbers in ref_data/d099.json):
  arcs       five edges from sub-pixel colour transitions (row and column scans), each fitted as one polynomial in
             its own rotated frame and run on straight past its ends: navy left edge E1 (deg 4, rms 0.12 px),
             navy/red E2 (deg 3, 0.25), red top E3 (deg 3, 0.11), red/cyan E4 (deg 5, 0.25), cyan/tread E5 (deg 4,
             0.26). The navy blade ends in a sharp tip where E1 meets E2 (x 306, y 450 px).
  tread      white "<" / ">" chevron columns and stair bars on a blue-grey ground. Lattice from masked
             autocorrelation and template matching, refined by minimising the blur of the stacked cell: columns
             51.6 px apart, a two-row repeat 209.9 px tall that shifts 0.5 px right per repeat upward. Rows alternate
             ">" (vertex x 21.2, y 228.6 in the cell) and "<" (28.1, 332.2), mirror images about x 24.65; arms fall
             0.540 px across per px down above the vertex and 0.478 below; lines 12.3 px wide horizontally. Stair bars
             are three steps (measured on the stacked cell, blur removed): the second bar is the first mirrored and
             105 px lower. Fine light echo lines on the concave side of each chevron (4 at 2.5 px spacing).
  tread fade grey #82858d where it starts under the cyan arc, lightening linearly along (0.618, 0.786) px to
             white: 0 at u = 689 px, fully white at u = 1026 px (u = 0.618 x + 0.786 y; fit rms 6.7 grey levels);
             drawn as 10 stacked white steps cut by straight lines across the fade.
  navy fade  the motion-blurred navy top left: the navy coverage (255 - grey)/200, smoothed (horizontally more,
             which removes the ghost column stripes), cut at 12 levels; each level outline simplified to straight
             runs within 0.6 px and stacked with opacities 1/(13 - k), so a level band shows k/12 navy.
  band light the light ground under the herringbone in the navy blade (max-filtered between the dashes), 10
             stacked white levels the same way.
  herringbone a texture, generated: three strips split by two dash-free channel lines measured from the dash
             energy (y = 221 - 0.579 (x - 600) and y = 88 - 0.6375 (x - 640) px); strip nearest the red has
             parallel dashes at 27 deg every 6.7 px, the middle strip 8 deg / 96 deg halves (5.5 / 6.9 px), the top
             strip 177 deg / 123 deg halves every 5.5 px; dashes 2.3 px thick (angles in the image, y down).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d099.json")) as _f:
    _D = json.load(_f)

_W, _H = 881, 1200
_SX, _SY = 100 / _W, 125 / _H
_C99 = ["#ffffff", "#1f2d4a", "#fe0000", "#1f2d4a"]
_E = {k: np.array(v, float) for k, v in _D["edges"].items()}
_TIP = np.array(_D["tip"], float)


def _U(P):
    P = np.asarray(P, float)
    return np.c_[P[:, 0] * _SX, P[:, 1] * _SY]


def _clip(P, n, c):
    """Sutherland-Hodgman: keep n.p <= c."""
    P = np.asarray(P, float)
    out = []
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = c - p @ n, c - q @ n
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out)


def _near(C, p):
    return int(np.argmin(np.hypot(*(C - p).T)))


def _inside_panel(C):
    return C[(C[:, 0] > -3) & (C[:, 0] < 103) & (C[:, 1] > -3) & (C[:, 1] < 128)]


def _orient(C, key):
    """order a curve by increasing key (0: x, 1: y)"""
    return C if C[-1, key] > C[0, key] else C[::-1]


# ───────── the arcs ─────────
def _navy():
    e1 = _orient(_E["E1"], 1)  # top -> bottom
    e2 = _orient(_E["E2"], 0)  # left -> right
    a = e1[: _near(e1, _TIP) + 1]
    a = a[a[:, 1] > -4]
    b = e2[_near(e2, _TIP):]
    b = b[b[:, 0] < 104]
    return np.vstack([[[a[0][0], -4]], a, [_TIP], b, [[104, b[-1][1]], [104, -4]]])


def _red():
    e2 = _orient(_E["E2"], 0)
    e3 = _orient(_E["E3"], 0)  # left -> right
    e4 = _orient(_E["E4"], 0)
    a = e3[: _near(e3, _TIP) + 1]
    a = a[a[:, 0] > -4]
    top = e2[_near(e2, _TIP):]  # from the navy tip along the navy/red edge
    top = top[top[:, 0] < 104]
    b = e4[(e4[:, 0] > -4) & (e4[:, 0] < 104)]
    return np.vstack([[[-4, a[0][1]]], a, [_TIP], top, [[104, top[-1][1]], [104, b[-1][1]]], b[::-1], [[-4, b[0][1]]]])


def _below(key):
    e = _orient(_E[key], 0)
    e = e[(e[:, 0] > -4) & (e[:, 0] < 104)]
    return np.vstack([[[-4, e[0][1]]], e, [[104, e[-1][1]], [104, 129], [-4, 129]]])


def _cyan():
    return _below("E4")


def _tread():
    return _below("E5")


@el(99, "Navy red and cyan arcs over grey tread", BL, "panel", colors=_C99, role="a", z=26, mirror=False,
    texture=["none", 0, 0])
def _(k):
    k.poly(_navy())


@el("099r", "Red arc band", BL, "panel", role="b", z=38, mirror=False)
def _(k):
    k.poly(_red())


@el("099c", "Cyan arc band", BL, "panel", role="#0f8fc0", z=39, mirror=False)
def _(k):
    # the cyan shows between E4 and E5; the tread ground and its fades sit below it (lower z), so it is drawn
    # down to E5 only
    e4 = _orient(_E["E4"], 0)
    e5 = _orient(_E["E5"], 0)
    e4 = e4[(e4[:, 0] > -4) & (e4[:, 0] < 104)]
    e5 = e5[(e5[:, 0] > -4) & (e5[:, 0] < 104)]
    k.poly(np.vstack([[[-4, e4[0][1]]], e4, [[104, e4[-1][1]], [104, e5[-1][1]]], e5[::-1], [[-4, e5[0][1]]]]))


# ───────── tyre tread ─────────
_A, _P, _SH = 51.6, 209.9, 0.5        # column pitch, two-row repeat, x shift per repeat upward (px)
_X0, _Y0 = 405.0, 140.2               # cell origin (px)
_LW = 12.3                            # chevron line width, measured horizontally (px)
_SU, _SL = 0.540, 0.478               # arm slopes above / below the vertex (px across per px down)
_V1, _V2 = (21.2, 228.6), (28.1, 332.2)
_STAIR_A = [(-2, 177.0), (10.1, 177.0), (10.1, 173.5), (15.6, 173.5), (15.6, 169.5), (24.1, 169.5), (24.1, 162.3),
            (48, 162.3), (48, 169.9), (34.4, 169.9), (34.4, 174.9), (26.9, 174.9), (26.9, 179.6), (21.9, 179.6),
            (21.9, 188.6), (-2, 188.6)]
_XM, _DYB = 24.65, 105.0


def _chev(v, sgn, y0, y1):
    """chevron centreline: vertex v, sgn=-1 for '>' (arms go left away from the vertex), +1 for '<'"""
    vx, vy = v
    return [(vx + sgn * _SU * (vy - y0), y0), (vx, vy), (vx + sgn * _SL * (y1 - vy), y1)]


def _band_poly(C, wh):
    """even line along polyline C (px), wh = width measured horizontally; mitred"""
    C = np.asarray(C, float)
    d = np.diff(C, axis=0)
    d /= np.hypot(*d.T)[:, None]
    n = np.c_[-d[:, 1], d[:, 0]]
    w = wh * np.abs(n[:, 0])  # perpendicular width of each arm
    h = w / 2
    L = [C[0] + n[0] * h[0]]
    R = [C[0] - n[0] * h[0]]
    for i in range(1, len(C) - 1):
        for side, lst in ((1, L), (-1, R)):
            p0, d0 = C[i - 1] + side * n[i - 1] * h[i - 1], d[i - 1]
            p1, d1 = C[i] + side * n[i] * h[i], d[i]
            M = np.array([d0, -d1]).T
            t = np.linalg.solve(M, p1 - p0)
            lst.append(p0 + t[0] * d0)
    L.append(C[-1] + n[-1] * h[-1])
    R.append(C[-1] - n[-1] * h[-1])
    return np.vstack([L, R[::-1]])


def _cells():
    for j in range(-1, 6):
        for i in range(-10, 12):
            ox = _X0 + i * _A - j * _SH
            oy = _Y0 + j * _P - _Y0
            yield ox, oy


_FD = np.array([0.618, 0.786])         # tread fade direction (px)
_F0, _F1, _NF = 689.0, 1026.0, 10      # fade from grey (u = F0) to white (u = F1), 10 steps
_E4PX = _orient(_E["E4"], 0) / [_SX, _SY]


def _tread_ok(Q):
    """marks wholly above the red/cyan edge or past the fade (already white) are left out"""
    c = Q.mean(0)
    top = np.interp(Q[:, 0], _E4PX[:, 0], _E4PX[:, 1])
    return bool(np.any(Q[:, 1] > top)) and float(np.min(Q @ _FD)) < _F1 - 0.5 * (_F1 - _F0) / _NF and -60 < c[0] < 950


def _under_e4(Q):
    """cut a mark along the tangent of the red/cyan edge E4, 2 px down inside the cyan (which is drawn over it)"""
    c = Q.mean(0)
    i = int(np.clip(np.searchsorted(_E4PX[:, 0], c[0]), 1, len(_E4PX) - 2))
    t = _E4PX[i + 1] - _E4PX[i - 1]
    n = np.array([t[1], -t[0]]) / np.hypot(*t)
    if n[1] > 0:
        n = -n  # n points up, out of the tread: keep n.p <= n.(e + 2 px down)
    return _clip(Q, n, n @ (_E4PX[i] - n * 2.0))


@el("099t", "Grey tread ground", PA, "panel", role="#82858d", z=1, mirror=False)
def _(k):
    k.poly(_tread())


@el("099w", "White tread chevrons and stairs", PA, "panel", role="m", z=3, mirror=False)
def _(k):
    up = _chev(_V1, -1, 168.0, 291.0)
    dn = _chev(_V2, +1, 272.0, 381.0)
    A = np.array(_STAIR_A, float)
    B = np.c_[2 * _XM - A[:, 0], A[:, 1] + _DYB][::-1]
    shapes = [_band_poly(up, _LW), _band_poly(dn, _LW), A, B]
    for ox, oy in _cells():
        for S in shapes:
            Q = np.asarray(S, float) + [ox, oy]
            if _tread_ok(Q):
                Q = _under_e4(Q)
                if len(Q) >= 3:
                    k.poly(_U(Q))


@el("099e", "Light echo lines inside the tread cells", PA, "panel", role="#d3d5da", z=2, mirror=False)
def _(k):
    for ox, oy in _cells():
        for v, sgn in ((_V1, -1), (_V2, +1)):
            for m in range(4):
                off = _LW / 2 + 2.5 * (m + 1)
                reach = 30 - 4 * m
                C = np.array(_chev((v[0] + sgn * off, v[1]), sgn, v[1] - reach, v[1] + reach))
                Q = _band_poly(C, 1.0) + [ox, oy]
                if _tread_ok(Q):
                    Q = _under_e4(Q)
                    if len(Q) >= 3:
                        k.poly(_U(Q))


def _fade_piece(i):
    def draw(k):
        u = _F0 + (i + 0.5) / _NF * (_F1 - _F0)
        P = np.array([[-50, -50], [950, -50], [950, 1300], [-50, 1300]], float)
        Q = _clip(P, -_FD, -u)  # keep u' >= u
        k.poly(_U(Q))
    return draw


for _i in range(_NF):
    el(f"099f{_i}", f"Tread white fade step {_i + 1}", PA, "panel", role="m", z=4 + _i, mirror=False,
       opacity=round(1 / (_NF - _i), 4))(_fade_piece(_i))


# ───────── stacked level fades ─────────
def _pip(p, P):
    x, y = p
    xs, ys = P[:, 0], P[:, 1]
    xs2, ys2 = np.roll(xs, -1), np.roll(ys, -1)
    c = ((ys > y) != (ys2 > y)) & (x < (xs2 - xs) * (y - ys) / (ys2 - ys + 1e-12) + xs)
    return bool(np.count_nonzero(c) % 2)


def _level_piece(levels, i):
    """one level region: its outlines drawn by nesting depth, holes cut out (even depth = ink, odd = hole)"""
    def draw(k):
        R = [np.array(P, float) for P in levels[i]["polys"]]
        depth = [sum(_pip(P[0], Q) for j, Q in enumerate(R) if j != n) for n, P in enumerate(R)]
        for n in np.argsort(depth, kind="stable"):
            if depth[n] % 2 == 0:
                k.poly(R[n])
            else:
                k.cut(R[n])
    return draw


# The motion-blurred navy staircase top-left: ONE clean fitted outline of the sharp staircase (ref_data "ghost";
# with two plain bleed polygons: the measured straight lower-left fade edge and the border strip),
# smeared along the measured blur direction (20 deg below horizontal, 130 px long). The fade is a stack of opacity
# steps of that same shape: step i is the outline swept a shorter distance (exact Minkowski sum with a segment:
# the shape, its moved copy and one parallelogram per edge), so each step edge is a clean copy of the outline.
_GHS = [np.array(P, float) for P in _D["ghost"]["shapes"]]
_GD = np.array(_D["ghost"]["dir_px"], float)
_GL = float(_D["ghost"]["length_px"])
_NG = 12


def _sweep_piece(i):
    t = _GL * (1 - (i + 0.5) / _NG)  # covers {alpha >= (i + 0.5) / N}
    v = np.array([t * _GD[0] * 100 / 881, t * _GD[1] * 125 / 1200])

    def draw(k):
        for G in _GHS:
            k.poly(G)
            k.poly(G + v)
            for a, b in zip(G, np.roll(G, -1, axis=0)):
                k.poly(np.array([a, b, b + v, a + v]))
    return draw


for _i in range(_NG):
    el(f"099n{_i:02d}", f"Navy staircase motion fade step {_i + 1}", BL, "panel", role="a", z=14 + _i, mirror=False,
       opacity=round(1 / (_NG - _i), 4))(_sweep_piece(_i))

_LIG = _D["light_levels"]
for _i in range(len(_LIG)):
    el(f"099l{_i:02d}", f"Light ground in the navy blade, level {_i + 1}", BL, "panel", role="m", z=27 + _i,
       mirror=False, opacity=round(1 / (len(_LIG) - _i), 4))(_level_piece(_LIG, _i))


# ───────── herringbone dashes (generated texture) ─────────
def _line(x0, y0, s):
    return np.array([x0, y0], float), np.array([1.0, s]) / np.hypot(1.0, s)


_L1 = _line(600, 221, -0.579)
_L0 = _line(640, 88, -0.6375)


def _nrm(L):
    p, d = L
    n = np.array([-d[1], d[0]])
    if n[1] < 0:
        n = -n  # pointing down (towards the red)
    return p, n


def _hatch(region_half_planes, ang, pitch, thick, seed_off):
    """parallel dashes at angle ang (deg, image y down), every pitch px, clipped to half-planes n.p <= c"""
    d = np.array([np.cos(np.radians(ang)), np.sin(np.radians(ang))])
    nn = np.array([-d[1], d[0]])
    out = []
    box = np.array([[540, -20], [900, -20], [900, 300], [540, 300]], float)
    proj = box @ nn
    for m in range(int(proj.min() / pitch) - 1, int(proj.max() / pitch) + 2):
        c = (m + seed_off) * pitch
        R = box
        R = _clip(R, nn, c + thick / 2)
        if len(R) < 3:
            continue
        R = _clip(R, -nn, -(c - thick / 2))
        for n, cc in region_half_planes:
            if len(R) < 3:
                break
            R = _clip(R, n, cc)
        if len(R) >= 3:
            out.append(R)
    return out


def _e1_clip(R):
    """keep the part right of the navy left edge E1 (local tangent line at the dash)"""
    e1 = _orient(_E["E1"], 1) / [_SX, _SY]
    c = R.mean(0)
    i = int(np.clip(np.argmin(np.hypot(*(e1 - c).T)), 1, len(e1) - 2))
    t = e1[i + 1] - e1[i - 1]
    n = np.array([t[1], -t[0]])
    n /= np.hypot(*n)
    if n @ np.array([1.0, 0.0]) > 0:
        n = -n  # n points left (out of the blade): keep n.p <= n.e
    return _clip(R, n, n @ e1[i] - 0.6)


_E2PX = _orient(_E["E2"], 0) / [_SX, _SY]


def _e2_clip(R):
    """keep the part above the navy/red edge E2 (its local tangent, 1 px down inside the red, which covers it)"""
    c = R.mean(0)
    i = int(np.clip(np.searchsorted(_E2PX[:, 0], c[0]), 1, len(_E2PX) - 2))
    t = _E2PX[i + 1] - _E2PX[i - 1]
    n = np.array([t[1], -t[0]]) / np.hypot(*t)
    if n[1] < 0:
        n = -n  # n points down into the red
    return _clip(R, n, n @ _E2PX[i] + 1.0)


@el("099h", "Herringbone dashes in the navy blade", SK, "panel", role="a", z=37, mirror=False)
def _(k):
    g = 1.6  # dash-free margin each side of a channel line (px)
    p1, n1 = _nrm(_L1)
    p0, n0 = _nrm(_L0)
    c1, c0 = n1 @ p1, n0 @ p0
    # the middle strip's spine: halfway between the channels
    pm = (p0 + p1) / 2
    nm = (n0 + n1) / np.hypot(*(n0 + n1))
    cm = nm @ pm
    strips = [
        ([(-n1, -(c1 + g))], 27, 6.7),                      # below L1 (towards the red)
        ([(n1, c1 - g), (-nm, -cm)], 8, 5.5),              # middle strip, lower half
        ([(nm, cm), (-n0, -(c0 + g))], 96, 6.9),            # middle strip, upper half
    ]
    # top strip above L0: herringbone about its own spine 22 px above L0
    ps = p0 - n0 * 22
    cs = n0 @ ps
    strips += [([(n0, c0 - g), (-n0, -cs)], 177, 5.5), ([(n0, cs)], 123, 5.5)]
    for hp, ang, pitch in strips:
        for R in _hatch(hp, ang, pitch, 2.3, 0.25):
            R = _e1_clip(R)
            if len(R) >= 3:
                R = _e2_clip(R)
            if len(R) >= 3:
                k.poly(_U(R))
