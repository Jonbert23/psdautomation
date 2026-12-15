"""Design 97: sky-blue shield with navy chevron, white blade spikes, a diamond net down the middle and honeycomb side
panels fading from white to slate (reference "esport template/images/155_1128433250402443304.jpg", 679 x 1200 px).

Measured, not traced (scratchpad d097/: clean.py, polyfit.py, shapes.py, hex1.py, hex2.py, grad2.py, lat4.py,
lat8.py, lat9.py). All numbers are in the reference's pixel-index coordinates (ref_data/d097.json); _u maps them to
panel units ((x - 340) 100/679 + 50, (y + 0.5) 125/1200). Mirrored about x 340.0 (navy mask flip-difference minimum;
symmetric at the hem, but the reference's right half sits up to 8 px nearer the axis at the top, so every side is the
mean of the line fitted on the left half and the one fitted on the mirrored right half).
Not drawn: the mock-up's dark border lines along the top and bottom edges (shapes run on past them).
  colours   sky blue #6cbddb (base), navy #112b52, white; net lines #a8eefe; panel fade white -> #1f2e49
  shapes    every side is a straight line fitted by trimmed least squares to the sub-pixel colour edge (rms 0.15-0.7
            px over 50-2900 edge points); corners are where neighbouring lines meet (needle tips included):
            navy: the shield chevron (to the axis), the long diagonal blade, the inner needle, the long side line;
            white: the top field with its two shield spikes, the diagonal blade, the side stripe, the lightning bolt
  panel     the honeycomb side panel: a quadrilateral between the stripe's top edge, its right edge and the line
            x = 0.13417 y - 69.83 (trimmed fit of the cell field's left edge, both halves, rms 0.36 px)
  fade      the panel's cells go linearly from white to #1f2e49 (each channel linear in lightness, rms 4 px levels):
            lightness is a quartic in s = y cos 15 + x sin 15 (direction fitted, 15 deg); drawn as 32 steps of the
            dark colour, step k over the part of the panel past the cut where lightness = 255 - (k - .5) 205/32,
            with the opacity that brings the stack to k/32 there
  honeycomb a hexagonal lattice in px: centres 24.9 apart along 83.7 deg and 23.7 deg (autocorrelation, 82 peaks),
            one centre at (18.0, 6.2) (model correlation;
            the right panel's cells sit at another phase, the left one is used for both), white lines 2.0 px (integral of the
            grey-level line profile)
  net       two families of straight lines, normals at +-52.98 deg, 37.68 px apart, offsets 37.5 / 31.0 (model
            correlation over the lower net), 2.1 px wide (integral of the
            line profile, line colour from the brightest cores). Above y 825 the net is
            pushed down by 2.606e-5 (825 - y)^2.2 px (per-band phase fits, 6.6 px at the top), so its lines bend
            very slightly there. Shown inside an outline
            measured from the line ends: top y 525.2 from x 237.2, a slant to (189.5, 641.0), then down (mirrored), under
            all the other shapes.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d097.json")) as _f:
    _D = json.load(_f)

_AX = _D["axis"]
_S = _D["shapes"]
_COL = _D["colours"]
_C97 = [_COL["blue"], _COL["navy"], _COL["white"], _COL["navy"]]


def _u(P):
    P = np.asarray(P, float).reshape(-1, 2)
    return np.c_[(P[:, 0] - _AX) * 100 / 679 + 50, (P[:, 1] + 0.5) * 125 / 1200]


def _clip(P, n, c):
    """Keep the part of polygon P where n . p >= c (Sutherland-Hodgman, one half-plane)."""
    P = np.asarray(P, float)
    out = []
    for i in range(len(P)):
        a, b = P[i - 1], P[i]
        fa, fb = a @ n - c, b @ n - c
        if fa >= 0:
            if fb >= 0:
                out.append(b)
            else:
                out.append(a + (b - a) * fa / (fa - fb))
        elif fb >= 0:
            out.append(a + (b - a) * fa / (fa - fb))
            out.append(b)
    return np.array(out) if len(out) >= 3 else None


def _clip_convex(P, Q):
    """P clipped to the convex polygon Q (either winding)."""
    Q = np.asarray(Q, float)
    area = 0.5 * np.sum(Q[:, 0] * np.roll(Q[:, 1], -1) - np.roll(Q[:, 0], -1) * Q[:, 1])
    sgn = 1 if area > 0 else -1
    for i in range(len(Q)):
        a, b = Q[i], Q[(i + 1) % len(Q)]
        d = b - a
        n = sgn * np.array([-d[1], d[0]])
        P = _clip(P, n, n @ a)
        if P is None:
            return None
    return P


def _meet(p1, p2, q1, q2):
    p1, p2, q1, q2 = (np.asarray(v, float) for v in (p1, p2, q1, q2))
    d1, d2 = p2 - p1, q2 - q1
    s = np.linalg.solve(np.array([d1, -d2]).T, q1 - p1)
    return p1 + s[0] * d1


def _band(a, b, w):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    n = np.array([-d[1], d[0]]) * w / 2
    return np.array([a + n, b + n, b - n, a - n])


# ── the honeycomb side panel (px) ──
_KL, _BL = _D["hexL"]
_W3 = _S["W3"]
_HP = np.array([
    _meet(_W3[0], _W3[1], [_BL, 0], [_KL * 1000 + _BL, 1000]),   # top: stripe's top edge meets the panel's left side
    _W3[1],                                                       # the stripe's top-right corner
    _W3[2],                                                       # its right edge down to below the hem
    [_KL * 1210 + _BL, 1210],                                     # the panel's left side below the hem
])

# ── fade ──
_G = _D["grad"]
_GA = np.radians(_G["angle"])
_GN = np.array([np.sin(_GA), np.cos(_GA)])   # s = n . p
_NSTEP = 32


def _lightness(s):
    return np.polyval(_G["coL"], np.asarray(s, float) / 1000)


def _cut(level):
    """The s where the fitted lightness falls to `level` (monotone over the panel)."""
    lo, hi = 400.0, 1300.0
    for _ in range(60):
        m = (lo + hi) / 2
        if _lightness(m) > level:
            lo = m
        else:
            hi = m
    return (lo + hi) / 2


_SMAX = max(p @ _GN for p in _HP)
_STEPS = []
_prev = 0.0
for _k in range(1, _NSTEP + 1):
    _s = _cut(_G["white_L"] - (_k - 0.5) / _NSTEP * (_G["white_L"] - _G["dark_L"]))
    if _s >= _SMAX:
        break
    _T = _k / _NSTEP
    _op = 1 - (1 - _T) / (1 - _prev) if _prev < 1 else 1.0
    _STEPS.append((_s, _op))
    _prev = _T


# ── honeycomb lines (px) ──
def _hex_lines():
    H = _D["hex"]
    A, th, w = H["pitch"], np.radians(H["angle"]), H["width"]
    o = np.array(H["origin"], float)
    b1 = A * np.array([np.cos(th), np.sin(th)])
    b2 = A * np.array([np.cos(th - np.pi / 3), np.sin(th - np.pi / 3)])
    R = A / np.sqrt(3)
    M = np.array([b1, b2]).T
    lo, hi = _HP.min(0) - 2 * A, _HP.max(0) + 2 * A
    corners = np.array([[lo[0], lo[1]], [hi[0], lo[1]], [hi[0], hi[1]], [lo[0], hi[1]]])
    ij = np.linalg.solve(M, (corners - o).T)
    out = []
    for i in range(int(np.floor(ij[0].min())) - 1, int(np.ceil(ij[0].max())) + 2):
        for j in range(int(np.floor(ij[1].min())) - 1, int(np.ceil(ij[1].max())) + 2):
            c = o + i * b1 + j * b2
            if not (lo[0] < c[0] < hi[0] and lo[1] < c[1] < hi[1]):
                continue
            for kk in range(3):   # each cell owns the edges facing three of its six neighbours
                phi = th - kk * np.pi / 3
                u = np.array([np.cos(phi), np.sin(phi)])
                v = np.array([-u[1], u[0]])
                mid = c + u * A / 2
                e = R / 2 + 0.3 * w   # run on past the joints so three bands close each corner
                Q = _clip_convex(_band(mid - v * e, mid + v * e, w), _HP)
                if Q is not None:
                    out.append(Q)
    return out


# ── the net (px) ──
_LT = _D["lattice"]


def _warp(P):
    y1, p, a = _LT["warp"]
    P = np.array(P, float)
    y = P[:, 1].copy()
    for _ in range(6):
        y = P[:, 1] + a * np.clip(y1 - y, 0, None) ** p
    P[:, 1] = y
    return P


def _net():
    a, Pd, w = np.radians(_LT["angle"]), _LT["period"], _LT["width"]
    Q, hp = _net_clip()
    x0, ytop, x1 = Q[:, 0].min(), Q[:, 1].min(), Q[:, 0].max()
    out = []
    for sgn, c in ((1, _LT["c_plus"]), (-1, _LT["c_minus"])):
        n = np.array([np.cos(a), sgn * np.sin(a)])
        d = np.array([-n[1], n[0]])
        if d[1] < 0:
            d = -d
        for k in range(-60, 80):
            p0 = n * (c + k * Pd)
            # the straight line in lattice space, then pushed down by the warp: a fine polyline
            ts = np.arange(-2500, 2500, 2.0)
            C = _warp(p0 + np.outer(ts, d))
            keep = (C[:, 0] > x0 - 6) & (C[:, 0] < x1 + 6) & (C[:, 1] > ytop - 6) & (C[:, 1] < 1215)
            if keep.sum() < 2:
                continue
            idx = np.where(keep)[0]
            C = C[idx[0]: idx[-1] + 1]
            # cut the centreline exactly at the clip's sides and top
            seg = _cut_line(C, hp)
            if seg is None or len(seg) < 2:
                continue
            # an even band along the polyline; it is straight below y 825, so keep only the points where it bends
            out.append(_ribbon(_simplify(seg), w))
    return out


def _net_clip():
    """The net's outline (px): top y0 between the two upper corners, slanted sides down to x0 / x1, then straight
    down; returned as half-planes n . p >= c."""
    (xa, y0), (xb, yb), xr = _LT["clip"]
    Q = np.array([[xa, y0], [2 * _AX - xa, y0], [2 * _AX - xb, yb], [2 * _AX - xb, 1300], [xb, 1300], [xb, yb]])
    hp = []
    for i in range(len(Q)):
        a, b = Q[i], Q[(i + 1) % len(Q)]
        d = b - a
        n = np.array([-d[1], d[0]])   # the outline runs clockwise on screen (y down): inside is to the right
        n = n / np.linalg.norm(n)
        hp.append((n, n @ a))
    return Q, hp


def _cut_line(C, hp):
    """The part of the (nearly straight) polyline C inside the convex outline, cut exactly at its sides."""
    for n, c in hp:
        f = C @ n - c
        ins = np.where(f >= 0)[0]
        if len(ins) < 1:
            return None
        i0, i1 = ins[0], ins[-1]
        P = list(C[i0:i1 + 1])
        if i0 > 0:
            a, b = C[i0 - 1], C[i0]
            P.insert(0, a + (b - a) * (f[i0 - 1] / (f[i0 - 1] - f[i0])))
        if i1 < len(C) - 1:
            a, b = C[i1], C[i1 + 1]
            P.append(a + (b - a) * (f[i1] / (f[i1] - f[i1 + 1])))
        C = np.array(P)
        C = C[np.r_[True, np.hypot(*np.diff(C, axis=0).T) > 1e-6]]
        if len(C) < 2:
            return None
    return C


def _simplify(P, tol=0.02):
    """Drop points that sit on a straight run (within tol px), so straight stretches are single sides."""
    keep = [0]
    for i in range(1, len(P) - 1):
        a, b, c = P[keep[-1]], P[i], P[i + 1]
        d = c - a
        L = np.hypot(*d)
        if L < 1e-9:
            continue
        if abs((b - a) @ np.array([-d[1], d[0]]) / L) > tol:
            keep.append(i)
    keep.append(len(P) - 1)
    return P[keep]


def _ribbon(P, w):
    """An even band w wide along polyline P, mitred at the (very gentle) bends, square ends."""
    P = np.asarray(P, float)
    T = np.gradient(P, axis=0) if len(P) > 2 else np.repeat([P[1] - P[0]], len(P), 0)
    if len(P) > 2:
        seg = np.diff(P, axis=0)
        seg /= np.linalg.norm(seg, axis=1, keepdims=True)
        T = np.vstack([seg[:1], seg[:-1] + seg[1:], seg[-1:]])
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    N = np.stack([-T[:, 1], T[:, 0]], 1) * w / 2
    return np.vstack([P + N, (P - N)[::-1]])


@el(97, "Sky shield with navy chevron and honeycomb fade", BL, "panel", colors=_C97, role="a", mirror=True, z=5,
    texture=["none", 0, 0])
def _(k):
    for name in ("N1", "N2", "N3", "N4"):
        k.poly(_u(_S[name]))


@el("097w", "White top, blades, side stripe and bolt", BL, "panel", role="b", mirror=True, z=1)
def _(k):
    for name in ("W1", "W2", "W3", "W4"):
        k.poly(_u(_S[name]))
    k.poly(_u(_HP))


def _step(s):
    def draw(k):
        Q = _clip(_HP, _GN, s)
        if Q is not None:
            k.poly(_u(Q))
    return draw


for _i, (_s, _op) in enumerate(_STEPS):
    el(f"097g{_i:02d}", f"Honeycomb panel fade step {_i + 1}", PA, "panel", role=_G["dark"], mirror=True,
       z=2 + _i * 0.01, opacity=round(float(_op), 4) if _op < 0.9999 else None)(_step(_s))


@el("097x", "Honeycomb lines on the side panels", PA, "panel", role="b", mirror=True, z=3)
def _(k):
    for Q in _hex_lines():
        k.poly(_u(Q))


@el("097n", "Diamond net down the middle", HU, "panel", role=_COL["lattice"], mirror=False, z=0.5)
def _(k):
    for Q in _net():
        k.poly(_u(Q))
