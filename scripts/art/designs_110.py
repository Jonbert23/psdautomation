"""Design 110: sky-blue shield on navy fading to navy at the hem, a white yoke edge, a fading lattice of nested
navy chevrons on top and a light-blue grid rising from the hem, light-blue slivers along the lower sides
(reference "esport template/images/177_980236675151620806.jpg", 2856 x 4096 px, measured at 697 x 1000).
Panel units: (x + .5) 100/697, (y + .5) 125/1000. Scratch scripts: scratchpad d110/s/. Numbers: ref_data/d110.json.

Mirror-symmetric about column 348 (of 697) for the shapes; the grid and lattice are not (drawn whole).
  colours   navy #012754 (base), sky blue #48afd8 (flat medians), white.
  shapes    every side a least-squares line through sub-pixel edge crossings (G channel, local mid-level
            threshold), rms 0.01-0.25 px; corners where neighbouring lines meet; ends run past the panel edge.
            shield: top-edge diagonal, vertical side, diagonal out to the side edge, side edge, diagonal in, steep
            side to the hem. white: between the shield's top edges and an inner diagonal + a side tapering to the
            corner. slivers: between the shield's lower sides and a parallel inner pair; they thin out to nothing
            past the side edge (the measured lines meet at x -3.6).
  fade      navy over the sky blue: alpha from the row medians (0 above y 46.5, 0.5 at y 66, 1 at y 114, the
            reference's own table) -> 16 stacked steps clipped to the shield (equal alpha steps).
  grid      sky-blue lines: vertical every 5.8391 units (x 24.481 + n p), 1.4006 wide; horizontal every 4.6524
            (y 83.789 + n p), 1.1292 tall (line centres fitted to the column/row profiles). Opacity rises from 0 at
            y 72 by 0.0088 per unit (0.45 at the hem; contrast measured per 100 px band): vertical lines as 8
            stacked steps, each horizontal line at the opacity of its own height; the two sets overlap (crossings
            brighter, as in the reference). Clipped to the shield.
  lattice   TEXTURE, my own version: double-apex chevrons with two nested inner chevrons, navy, each strand
            fading down its length, on the measured repeat (cell 10.084 x 9.155 units, second motif at
            +5.042, +1.526; strands slope 1.395, apexes 1.05 apart, nested 1.015 apart, strands 0.455 wide);
            overall strength from the measured line contrast per band (full to y 20, gone by y 56). Opacities
            quantised to 7 pieces (0.92 down to 0.045).
  check     IoU navy 0.973, white 0.954, slivers 0.850; fade rows within 3 levels below y 60 (14 at y 50).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d110.json")) as _f:
    _D = json.load(_f)

_C110 = ["#012754", "#48afd8", "#ffffff", "#ffffff"]


def _shield_half():
    P = np.array(_D["panel"], float)
    return np.vstack([[[50.3, P[0][1]]], P, [[50.3, P[-1][1]]]])


def _shield_full():
    P = np.array(_D["panel"], float)
    R = P[::-1].copy()
    R[:, 0] = 100 - R[:, 0]
    return np.vstack([P, R])


def _area(P):
    return 0.5 * abs(np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]))


def _clip_half(P, a, b, c):
    """Part of polygon P where a x + b y >= c."""
    P = np.asarray(P, float)
    out = []
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out)


def _clip_convex(P, C):
    """Polygon P clipped to convex polygon C (counter-clockwise in screen terms handled by orientation test)."""
    C = np.asarray(C, float)
    s = 1.0 if np.sum(C[:, 0] * np.roll(C[:, 1], -1) - np.roll(C[:, 0], -1) * C[:, 1]) > 0 else -1.0
    Q = np.asarray(P, float)
    for i in range(len(C)):
        p, q = C[i], C[(i + 1) % len(C)]
        d = q - p
        n = s * np.array([-d[1], d[0]])
        Q = _clip_half(Q, n[0], n[1], n @ p)
        if len(Q) < 3:
            return Q
    return Q


def _triangles(P):
    """Ear-clipping triangulation (convex parts for clipping; one piece's single fill joins them seamlessly)."""
    P = [np.asarray(p, float) for p in P]
    if 0.5 * sum(P[i - 1][0] * P[i][1] - P[i][0] * P[i - 1][1] for i in range(len(P))) < 0:
        P = P[::-1]
    out = []

    def inside(p, a, b, c):
        return np.cross(b - a, p - a) >= -1e-12 and np.cross(c - b, p - b) >= -1e-12 and np.cross(a - c, p - c) >= -1e-12
    while len(P) > 3:
        n = len(P)
        for i in range(n):
            a, b, c = P[i - 1], P[i], P[(i + 1) % n]
            if np.cross(b - a, c - b) <= 1e-12:
                continue
            if any(inside(P[j], a, b, c) for j in range(n) if j not in ((i - 1) % n, i, (i + 1) % n)):
                continue
            out.append(np.array([a, b, c]))
            del P[i]
            break
        else:
            raise ValueError("no ear")
    out.append(np.array(P))
    return out


_TRI = _triangles(_shield_full())


def _in_shield(k, R):
    """Convex polygon R cut to the shield (through its triangles: all parts in one piece)."""
    for T in _TRI:
        Q = _clip_convex(R, T)
        if len(Q) >= 3 and _area(Q) > 1e-4:
            k.poly(Q)


def _stack(targets):
    out, prev = [], 0.0
    for t in targets:
        out.append(1.0 if t >= 1 else round(1 - (1 - t) / (1 - prev), 4))
        prev = t
    return out


# ───────── shield ─────────
@el(110, "Sky blue shield with chevron lattice and grid", PA, "panel", colors=_C110, role="a", mirror=True, z=1,
    texture=["none", 0, 0])
def _(k):
    k.poly(_shield_half())


# ───────── lattice (procedural texture on the measured repeat) ─────────
_LT = _D["lattice"]
_LV = [0.92, 0.72, 0.52, 0.35, 0.2, 0.1, 0.045]


def _strength(y):
    f = np.array(_LT["fade"], float)
    return float(np.interp(y, f[:, 0], f[:, 1]))


def _strands():
    """(p0, direction, length, weight) of every strand: per motif two outer chevrons (apexes `gap` apart) and two
    nested inner chevrons below them; each arm runs down-outwards at the measured slope for one cell height."""
    sl, cw, ch = _LT["slope"], _LT["cw"], _LT["ch"]
    ux = 1 / np.hypot(1, sl)
    out = []
    for oxm, oym in ((0.0, 0.0), (_LT["ox"], _LT["oy"])):
        for i in range(-12, 12):
            for j in range(-2, 8):
                cx = _LT["x0"] + oxm + i * cw
                cy = _LT["y0"] + oym + j * ch
                if cx < -12 or cx > 112 or cy > 60 or cy < -12:
                    continue
                apexes = [(cx - _LT["gap"] / 2, cy, 1.0), (cx + _LT["gap"] / 2, cy, 1.0)]
                for m, w in ((1, 0.6), (2, 0.4)):
                    apexes.append((cx, cy + m * _LT["sp"] * sl, w))
                for ax, ay, w in apexes:
                    L = ch * 1.0 / (sl * ux)
                    for sgn in (-1, 1):
                        out.append((np.array([ax, ay]), np.array([sgn * ux, sl * ux]), L, w))
    return out


_SH = _shield_full()


def _inside(p, V, pad):
    """p inside polygon V, or within `pad` of it."""
    x, y = p
    ins = False
    for i in range(len(V)):
        (x1, y1), (x2, y2) = V[i - 1], V[i]
        if (y1 > y) != (y2 > y) and x < x1 + (y - y1) * (x2 - x1) / (y2 - y1):
            ins = not ins
    if ins:
        return True
    for i in range(len(V)):
        a, b = V[i - 1], V[i]
        t = np.clip((p - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)
        if np.hypot(*(a + (b - a) * t - p)) < pad + 0.4:
            return True
    return False


def _lattice_pieces():
    """Each strand cut into 0.4-unit steps; each step's opacity = strand fade x position strength x strand weight,
    quantised to the nearest level; runs of one level become one band."""
    lw = _LT["lw"] * np.sin(np.arctan(_LT["slope"]))
    pieces = {i: [] for i in range(len(_LV))}
    for p0, d, L, w in _strands():
        n = np.array([-d[1], d[0]]) * lw / 2
        steps = np.arange(0, L, 0.4)
        lev = []
        for s in steps:
            c = p0 + d * (s + 0.2)
            a = 0.95 * (1 - 0.7 * s / L) * _strength(c[1]) * w
            if not _inside(c, _SH, lw):   # outside the shield the navy strand vanishes into the navy base
                a = 0.0
            lev.append(None if a < 0.025 else int(np.argmin([abs(np.log(a / v)) for v in _LV])))
        i = 0
        while i < len(steps):
            if lev[i] is None:
                i += 1
                continue
            j = i
            while j + 1 < len(steps) and lev[j + 1] == lev[i]:
                j += 1
            a_, b_ = p0 + d * steps[i], p0 + d * min(steps[j] + 0.4, L)
            if i == 0:  # apex: run on past the meeting point so the two arms close the tip
                a_ = a_ - d * lw * 0.5
            pieces[lev[i]].append(np.array([a_ + n, b_ + n, b_ - n, a_ - n]))
            i = j + 1
    return pieces


_LP = _lattice_pieces()
for _i, _op in enumerate(_LV):
    el(f"110l{_i}", "Navy chevron lattice", MA, "panel", role="m", mirror=False, z=2 + _i, opacity=_op)(
        lambda k, i=_i: [k.poly(P) for P in _LP[i]])


# ───────── navy fade over the shield ─────────
_AL = np.array(_D["alpha"], float)          # (y, alpha) per row
_AS = np.maximum.accumulate(np.clip(np.convolve(_AL[:, 1], np.ones(9) / 9, "same"), 0, 1))
_NG = 20


def _alpha_y(level):
    i = int(np.argmax(_AS >= level))
    if i == 0:
        return float(_AL[0, 0])
    y0, y1, a0, a1 = _AL[i - 1, 0], _AL[i, 0], _AS[i - 1], _AS[i]
    return float(y0 + (y1 - y0) * (level - a0) / max(a1 - a0, 1e-9))


for _i, _op in enumerate(_stack([i / _NG for i in range(1, _NG + 1)]), 1):
    el(f"110g{_i:02d}", "Navy fade to the hem", BL, "panel", role="m", mirror=False, z=10 + _i,
       opacity=None if _op >= 1 else _op)(
        lambda k, y=_alpha_y((_i - 0.5) / _NG): _in_shield(k, np.array([[-2, y], [102, y], [102, 127], [-2, 127]])))


# ───────── grid ─────────
_GR = _D["grid"]


def _grid_alpha(y):
    return float(np.clip((y - _GR["a0"]) * _GR["slope"], 0, 1))


def _vlines(k, ya):
    n0 = int(np.floor((-2 - _GR["v0"]) / _GR["vp"]))
    for n in range(n0, n0 + 25):
        xc = _GR["v0"] + n * _GR["vp"]
        if xc - _GR["vw"] / 2 > 102:
            break
        _in_shield(k, np.array([[xc - _GR["vw"] / 2, ya], [xc + _GR["vw"] / 2, ya], [xc + _GR["vw"] / 2, 127], [xc - _GR["vw"] / 2, 127]]))


_NVL = 8
_VT = [_GR["amax"] * i / _NVL for i in range(1, _NVL + 1)]
for _i, _op in enumerate(_stack(_VT), 1):
    _ya = _GR["a0"] + (_GR["amax"] * (_i - 0.5) / _NVL) / _GR["slope"]
    el(f"110v{_i}", "Light blue grid, vertical lines", HU, "panel", role="a", mirror=False, z=30 + _i, opacity=_op)(
        lambda k, ya=_ya: _vlines(k, ya))

_hi = 0
for _n in range(-10, 12):
    _yc = _GR["h0"] + _n * _GR["hp"]
    _a = _grid_alpha(_yc)
    if _a < 0.02 or _yc - _GR["hw"] / 2 > 125:
        continue
    _hi += 1
    el(f"110h{_hi:02d}", "Light blue grid, horizontal lines", HU, "panel", role="a", mirror=False, z=40 + _hi,
       opacity=round(_a, 4))(lambda k, yc=_yc: _in_shield(k, np.array([[-2, yc - _GR["hw"] / 2], [102, yc - _GR["hw"] / 2], [102, yc + _GR["hw"] / 2], [-2, yc + _GR["hw"] / 2]])))


# ───────── white yoke edge and light-blue slivers ─────────
@el("110w", "White yoke edge", SP, "panel", role="b", mirror=True, z=60)
def _(k):
    k.poly(_D["white"])


@el("110s", "Light blue side slivers", SP, "panel", role="a", mirror=True, z=61)
def _(k):
    k.poly(_D["sliver"])
