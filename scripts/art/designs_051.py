"""Design 51: green gradient side blades over a folded dash-hatch texture (reference 071_1081426929285133226.jpg,
2769 x 4096 px; measured on the full image and a 1000 x 1479 copy). Lettering and the crest are left out.

Every number is a measurement of the reference (ref_data/d051.json, d051tex.json). Mirrored about x 50 for the
side pieces (white mask vs. its mirror: IoU 0.961 at offset 0); the texture is asymmetric and drawn once.
  panel     one outline from line fits of the green mask (rms 0.2-1.0 px of the 1000-px copy); flat #2e9a2d down to
            y 33.8 units, then darkening linearly to the base at y 123.9 (G 154 -> 53, 0.0957 levels/px, measured
            down the outer band); 18 base-colour opacity steps
  blade     the inner blade (tip 13.96/48.38, left edge measured where its steeper gradient meets the outer one):
            flat to y 55.2, then linear to the base at y 84.6 (G 154 -> 58 at y 82.9); 11 steps, cut where the blade edge meets the 0.1 grid
  whites    four white side pieces, the thin white line fading out down its vertical part (alpha 1 at y 45.6
            -> 0 at 70.1, linear), and 14 diagonal white lines (44.4 deg in px, 5.8 px wide, 12.24 px apart,
            right ends on a line 21.6 px further each line), drawn under the panel as in the reference
  texture   six faces of one folded hatch (boundaries meet at one vertex 1024.0/1459.3 px, lines fitted by model
            agreement 0.90-0.98): every dash class is ONE averaged parallelogram (averaged from 17-291 dashes)
            repeated on its fitted lattice (rms 0.1-1.5 px): bright dashes #1d6631, dim columns/rows #19573e.
            Model vs. reference lit mask: accuracy 0.91, IoU 0.75 (per face 0.69-0.89).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d051.json")) as _f:
    _S = json.load(_f)
with open(os.path.join(_DATA, "d051tex.json")) as _f:
    _T = json.load(_f)

_C51 = ["#0a3433", "#2e9a2d", "#ffffff", "#ffffff"]
_U = np.array(_S["union"])
_B = np.array(_S["blade"])
_BR = np.round(_B, 1)  # written at 0.1 precision: the steps below are cut on exactly these edges
_SY = 125 / 1479  # 1000-px copy -> units (x: 0.1)


def _clip(P, a, b, c):
    """Keep the part of polygon P with a*x + b*y + c >= 0 (Sutherland-Hodgman, one half-plane)."""
    out = []
    n = len(P)
    for i in range(n):
        p, q = P[i], P[(i + 1) % n]
        fp, fq = a * p[0] + b * p[1] + c, a * q[0] + b * q[1] + c
        if fp >= 0:
            out.append(p)
        if (fp >= 0) != (fq >= 0):
            t = fp / (fp - fq)
            out.append(p + (q - p) * t)
    return np.array(out) if len(out) >= 3 else None


def _below(P, y):
    return _clip(np.asarray(P, float), 0, 1, -y)


def _steps(y0, y1, n, a_end=1.0):
    """Opacity steps for a linear fade to the base from y0 (alpha 0) to y1 (alpha a_end): step k starts at the
    boundary between bands and carries the opacity that brings the band to the fade's value at its middle."""
    edges = np.linspace(y0, y1, n + 1)
    out, prev = [], 0.0
    for k in range(n):
        A = a_end * (k + 0.5) / n
        out.append((edges[k], 1 - (1 - A) / (1 - prev)))
        prev = A
    return out


@el(51, "Green blades on folded dash hatch", PA, "panel", colors=_C51, role="a", mirror=True, z=10,
    texture=["none", 0, 0])
def _(k):
    k.poly(_U)


for _i, (_y, _o) in enumerate(_steps(33.8, 123.9, 18)):
    def _mk(y):
        def f(k):
            P = _below(_U, y)
            if P is not None:
                k.poly(P)
        return f
    el(f"051s{_i:02d}", "Side panel fade step", PA, "panel", role="m", mirror=True, z=11 + _i * 0.001,
       opacity=round(float(_o), 4))(_mk(_y))


@el("051b", "Inner blade", PA, "panel", role="a", mirror=True, z=12)
def _(k):
    k.poly(_BR)


def _blade_cuts(n, y0=55.2, y1=84.6):
    """Step boundaries near the even split of the fade, moved (by under 0.6) to heights where the blade's left
    edge passes through a 0.1 grid point, so every step's edge lies exactly on the blade's written edge (no
    rounding sliver of base colour leaking onto the outer band)."""
    (xa, ya), (xb, yb) = _BR[0], _BR[3]
    out = []
    for yt in np.linspace(y0, y1, n + 1)[:-1]:
        best = None
        for m in range(-6, 7):
            y = round(yt + m * 0.1, 1)
            x = xa + (xb - xa) * (y - ya) / (yb - ya)
            e = abs(x * 10 - round(x * 10))
            if best is None or e < best[0]:
                best = (e, y, round(x, 1))
        out.append(best[1:])
    return out


_BC = [c for c in _blade_cuts(12) if c[0] < 82.4]
_BA = []
for _i, (_y, _x) in enumerate(_BC):
    _y2 = _BC[_i + 1][0] if _i + 1 < len(_BC) else 84.6
    _BA.append(min(1.0, ((_y + _y2) / 2 - 55.2) / (84.6 - 55.2)))
for _i, (_y, _x) in enumerate(_BC):
    _op = 1 - (1 - _BA[_i]) / (1 - (_BA[_i - 1] if _i else 0.0))

    def _mkb(y, x):
        def f(k):
            P = _below(_BR, y)
            if P is not None:
                P[np.argmin(np.abs(P[:, 0] - x) + np.abs(P[:, 1] - y))] = [x, y]  # the snapped grid point
                k.poly(P)
        return f
    el(f"051t{_i:02d}", "Inner blade fade step", PA, "panel", role="m", mirror=True, z=13 + _i * 0.001,
       opacity=round(float(_op), 4))(_mkb(_y, _x))


@el("051w", "White side pieces", PA, "panel", role="b", mirror=True, z=20)
def _(k):
    k.poly(_S["w2"])
    k.poly(_S["w3"])
    k.poly(_S["w4"])
    # the thin white line's diagonal run, down to its corner; the vertical run fades (below)
    k.poly(_clip(np.array(_S["w1"], float), 0, -1, _S["w1_fade"][0] + 0.3))


# the thin white line's vertical run: alpha 1 at y 45.6 falling linearly to 0 at y 70.1, as 7 bands; piece i covers
# bands 0..i, so band b gets 1 - prod(1 - opacity) = its target
_FY0, _FY1 = _S["w1_fade"]
_FN = 7
_FA = [1 - (b + 0.5) / _FN for b in range(_FN)]
for _i in range(_FN):
    _op = _FA[_i] if _i == _FN - 1 else 1 - (1 - _FA[_i]) / (1 - _FA[_i + 1])

    def _mkf(i):
        def f(k):
            P = _clip(np.array(_S["w1"], float), 0, 1, -(_FY0 + 0.3))
            P = _clip(P, 0, -1, _FY0 + (_FY1 - _FY0) * (i + 1) / _FN)
            if P is not None:
                k.poly(P)
        return f
    el(f"051f{_i}", "Fading white line", PA, "panel", role="b", mirror=True, z=21 + _i * 0.01,
       opacity=round(float(_op), 4))(_mkf(_i))


# ---- the diagonal white line stack (1000-px copy coordinates) ----
_SA = np.radians(44.4)
_SU = np.array([np.cos(_SA), np.sin(_SA)])
_SN = np.array([-_SU[1], _SU[0]])
_S0, _SP, _SW = 575.42, 12.24, 5.8   # centre offset of the first (cut) line, spacing, width (px, along the normal)
_T1, _TS = 856.7, 21.56              # right-end tip of the first line along the line, and its step per line
_EDIR = np.array([0.218, 0.976])     # right-end edge direction in (along, across) coordinates


def _stack_line(i):
    s = _S0 + i * _SP
    sa, sb = s - _SW / 2, s + _SW / 2
    tend = _T1 + i * _TS
    # the end edge passes through the tip (at the far side) with direction _EDIR
    k_ = _EDIR[0] / _EDIR[1]
    ta, tb = tend, tend - k_ * (sb - sa)
    t0 = 640.0  # well under the panel
    pts = [_SU * t0 + _SN * sa, _SU * ta + _SN * sa, _SU * tb + _SN * sb, _SU * t0 + _SN * sb]
    return np.array([[p[0] * 0.1, p[1] * _SY] for p in pts])


@el("051l", "Diagonal white line stack", PA, "panel", role="b", mirror=True, z=5)
def _(k):
    for i in range(14):
        k.poly(_stack_line(i))


# ---- the folded hatch texture ----
def _faces():
    V = np.array(_T["V"])

    def x12(Y):
        return V[0] + _T["s12"] * (Y - V[1])

    def x56(Y):
        return V[0] + _T["s56"] * (Y - V[1])

    # half-planes as (a, b, c): a*X + b*Y + c >= 0, in reference px
    l12 = (-1, _T["s12"], V[0] - _T["s12"] * V[1])          # X <= x12
    l56 = (-1, _T["s56"], V[0] - _T["s56"] * V[1])          # X <= x56
    l23 = (_T["s23"], -1, V[1] - _T["s23"] * V[0])          # Y <= y23
    l14 = (_T["s14"], -1, V[1] - _T["s14"] * V[0])          # Y <= y14
    l45 = (_T["L45"][1], -1, _T["L45"][0])                  # Y <= L45
    l36 = (_T["L36"][1], -1, _T["L36"][0])                  # Y <= L36
    neg = lambda h: (-h[0], -h[1], -h[2])
    return {
        "F1": [l12, l56, l14],
        "F2": [neg(l12), l23],
        "F3": [neg(l56), neg(l23), l36],
        "F4": [l56, neg(l14), l45],
        "F5": [l56, neg(l45)],
        "F6": [neg(l56), neg(l36)],
    }


def _inside(P, poly):
    """Every point of P inside polygon poly (ray casting)."""
    x, y = P[:, 0][:, None], P[:, 1][:, None]
    a, b = poly, np.roll(poly, -1, 0)
    c = ((a[:, 1] > y) != (b[:, 1] > y)) & (x < (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / (b[:, 1] - a[:, 1] + 1e-12) + a[:, 0])
    return bool((c.sum(1) % 2 == 1).all())


def _hatch(k, tone):
    W, H = _T["W"], _T["H"]
    F = _faces()
    sx, sy = 100 / W, 125 / H
    UL = _U.copy()
    UR = UL.copy()
    UR[:, 0] = 100 - UR[:, 0]
    for c in _T["classes"]:
        if c["tone"] != tone:
            continue
        o, v1, v2 = (np.array(c[q], float) for q in ("o", "v1", "v2"))
        m = np.array(c["poly"], float)
        m = m[np.argsort(np.arctan2(m[:, 1] - m[:, 1].mean(), m[:, 0] - m[:, 0].mean()))]
        B = np.array([v1, v2]).T
        corners = np.array([[0, 0], [W, 0], [0, H], [W, H]], float)
        ij = np.linalg.solve(B, (corners - o).T).T
        for i in range(int(ij[:, 0].min()) - 2, int(ij[:, 0].max()) + 3):
            for j in range(int(ij[:, 1].min()) - 2, int(ij[:, 1].max()) + 3):
                cen = o + i * v1 + j * v2
                if not (-150 < cen[0] < W + 150 and -150 < cen[1] < H + 150):
                    continue
                P = m + cen
                for h in F[c["face"]] + [(1, 0, 0), (-1, 0, W), (0, 1, 0), (0, -1, H)]:
                    P = _clip(P, *h)
                    if P is None:
                        break
                if P is None:
                    continue
                Pu = np.c_[P[:, 0] * sx, P[:, 1] * sy]
                ar = 0.5 * abs(np.dot(Pu[:, 0], np.roll(Pu[:, 1], 1)) - np.dot(Pu[:, 1], np.roll(Pu[:, 0], 1)))
                if ar < 0.04:
                    continue  # a sliver cut off at a face edge, under 0.04 square units
                if _inside(Pu, UL) or _inside(Pu, UR):
                    continue  # hidden under a side panel
                k.poly(Pu)


@el("051h", "Folded dash hatch, bright", MA, "panel", role="a", mirror=False, z=1, opacity=0.49)
def _(k):
    _hatch(k, "b")


@el("051d", "Folded dash hatch, dim rows", MA, "panel", role="a", mirror=False, z=1.5, opacity=0.34)
def _(k):
    _hatch(k, "d")
