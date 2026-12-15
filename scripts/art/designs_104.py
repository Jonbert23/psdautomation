"""Design 104: black jersey with a soft grey centre glow, angular white-and-grey graffiti panels down both sides and a
shield of it at the collar, and diagonal halftone swaths of white and grey dots (reference "esport
template/images/169_687713805636174883.jpg", 417 x 626 px). Left out: the "JERSEY VECTOR" lettering.

Units: x = X * 100/417, y = Y * 125/626 (reference px, pixel centres at +0.5). Measured (scratchpad d104/),
numbers in ref_data/d104.json:
  zones     the graffiti panels' black silhouettes, fitted as straight lines to sub-pixel edge crossings:
            side panels (mirrored about x 208.5: inner edges at 112.9 and 304.1 px): top edge x = 1.0121 y - 174.35
            (48 rows, rms 0.37 px), inner edge x 112.9, two background notches cut into it (thin wedges: apexes
            (84.2, 356.4) and (81.8, 451.6), upper sides 1:3.2, lower sides 1:0.95, from row scans); collar shield:
            sides x = 83.16 + 0.979 y and its mirror (45 column scans, rms 0.43 px), flat bottom y 113.1.
            The black border inside the silhouettes is 11 px (row profiles).
  glow      background = -5.83 + 67 exp(-rho^1.9), rho the elliptical distance from (208.5, 307.5) px with radii
            153.4 x 222.6 px (least squares over 6000 bare background samples, rms 1.6 grey levels); drawn as 20
            nested ellipses, each the mean grey of its band.
  halftone  16 swaths of dot rows, all on lattices with rows of up to three dots, each row shifted one pitch left
            per row down (the swaths run at 54 degrees). Per swath: lattice fitted by least squares to its detected
            dots (pitch 3.8-11.1 px, row step 5.2-15.3 px, rms 0.3-1.5 px), every dot placed exactly on its lattice
            node, radius from photometric area per row, smoothed over 5 rows; colour = the swath's dot level
            (white 255; greys 202, 189, 162, 112, 82). Dots are round in the reference's px (ellipses in units).
  textures  my own, seeded (none of the reference's marks are copied):
            graffiti  each zone's inner area (inside the 11 px border; the notches keep an 11 px black margin) is
                      split into a few blocks by straight cuts at the reference's dominant angles (0, +-30, +-45,
                      +-60, 90 degrees); each block is cut into bands 15-27 px wide at its own angle, and the bands
                      are cut across every 40-110 px at a second angle, 40-90 degrees off, so the cells are bars
                      with slanted or pointed ends. Each cell is inset by a 1.9 px black gap and filled white
                      (46 %), grey (34 %), drawn as an outline (13 %) or left black. Black specks (4-7 sided,
                      r 0.5-1.8 px, 1.2 per 100 px^2) sit on the fills; faint white flecks on the background.
Verify (draft render at 8 px/unit, compared at reference scale x2): graffiti zone silhouette IoU 0.92 (closed
light area); inner zone cover white/grey/black 0.255/0.186/0.522 vs reference 0.268/0.203/0.485; halftone dots
outside the zones (lettering masked) IoU white 0.44, grey 0.53, blurred dot-field correlation 0.92; background
mean abs difference 12 grey levels; nearest-colour IoU black 0.60, glow 0.63 (white 0.17 and grey 0.18 are low by
design, since the graffiti is my own). Path data 141 KB in 31 pieces. Zoom check at 20 px/unit: straight zone
edges and sharp corners, even gaps. The smallest dots (r under 1.5 px, about 0.3 units) are slightly polygonal
from the 0.1-unit path precision, and the glow steps show faintly as rings at zoom only.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d104.json")) as _f:
    _D = json.load(_f)

_RW, _RH = _D["size"]
_SX, _SY = 100 / _RW, 125 / _RH
_C104 = ["#000000", "#ffffff", "#808080", "#ffffff"]


def _u(P):
    P = np.asarray(P, float).reshape(-1, 2)
    return np.c_[P[:, 0] * _SX, P[:, 1] * _SY]


# ───────── geometry helpers (reference px) ─────────

def _area(V):
    V = np.asarray(V)
    return 0.5 * np.sum(V[:, 0] * np.roll(V[:, 1], -1) - np.roll(V[:, 0], -1) * V[:, 1])


def _clip(P, n, c):
    """Sutherland-Hodgman: keep n.p >= c"""
    out = []
    P = np.asarray(P, float)
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = p @ n - c, q @ n - c
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out)


def _clip_convex(P, C):
    """subject P clipped by convex polygon C (counter-clockwise in y-down px = positive _area)"""
    C = np.asarray(C, float)
    if _area(C) < 0:
        C = C[::-1]
    for i in range(len(C)):
        a, b = C[i], C[(i + 1) % len(C)]
        d = b - a
        n = np.array([-d[1], d[0]])          # left of a->b: inside for positive area in y-down
        P = _clip(P, n, n @ a)
        if len(P) < 3:
            return P
    return P


def _inset(V, d):
    """mitred inset of a simple polygon by d (inward)"""
    V = np.asarray(V, float)
    if _area(V) < 0:
        V = V[::-1]
    n = len(V)
    R = []
    for i in range(n):
        p0, p1, p2 = V[i - 1], V[i], V[(i + 1) % n]
        u0 = (p1 - p0) / np.linalg.norm(p1 - p0)
        u1 = (p2 - p1) / np.linalg.norm(p2 - p1)
        n0, n1 = np.array([-u0[1], u0[0]]), np.array([-u1[1], u1[0]])
        a0, a1 = p0 + n0 * d, p1 + n1 * d
        M = np.array([u0, -u1]).T
        t = np.linalg.solve(M, a1 - a0)
        R.append(a0 + t[0] * u0)
    return np.array(R)


def _zone_left():
    return np.array(_D["zone_left"], float)


def _zone_top():
    (xa, ya), (xb, yb) = _D["zone_top"]
    return np.array([[xa, ya], [xb, yb], [_RW - xb, yb], [_RW - xa, ya]], float)


def _mirror(P):
    P = np.asarray(P, float)
    return np.c_[_RW - P[:, 0], P[:, 1]][::-1]


# ───────── glow ─────────
_G = _D["glow"]
_GL = list(range(3, 63, 3))          # band edges (grey levels): 3, 6, ..., 60


def _glow_ellipse(level):
    _, _, ax, ay, b0, A, pw = _G
    rho = (-np.log((level - b0) / A)) ** (1 / pw)
    t = np.linspace(0, 2 * np.pi, 360, endpoint=False)
    return _u(np.c_[208.5 + rho * ax * np.cos(t), 307.5 + rho * ay * np.sin(t)])


def _glow_piece(i):
    def draw(k):
        k.poly(_glow_ellipse(_GL[i]))
    return draw


def _grey(v):
    v = int(round(min(255, max(0, v))))
    return f"#{v:02x}{v:02x}{v:02x}"


# ───────── halftone swaths ─────────

def _dot(cx, cy, r, n=20):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False) + np.pi / n
    return _u(np.c_[cx + r * np.cos(t), cy + r * np.sin(t)])


def _swath_piece(C):
    def draw(k):
        for s in _D["swaths"]:
            if int(s["C"]) != C:
                continue
            for x, y, r in s["dots"]:
                if r is None or not np.isfinite(r) or r < 0.5:
                    continue
                k.poly(_dot(x, y, r))
    return draw


# ───────── graffiti (own, seeded) ─────────
_CACHE = {}
_ANG = [0, 30, -30, 60, -60, 90, 45, -45]


def _split(P, n, c):
    a, b = _clip(P, n, c), _clip(P, -n, -c)
    return [q for q in (a, b) if len(q) >= 3 and abs(_area(q)) > 4]


def _cells(region, seed):
    """Seeded angular partition of the region's bounding box (px): a few big blocks (straight cuts at the
    reference's dominant angles), each block cut into parallel bands 15-27 px wide at its own angle, the bands
    cut across at intervals of 40-110 px at a second angle (40-90 degrees off), so cells come out as bars with
    slanted, pointed ends; every cell is then clipped to the convex region."""
    rng = np.random.default_rng(seed)
    x0, y0 = region.min(0) - 2
    x1, y1 = region.max(0) + 2
    blocks = [np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], float)]
    for _ in range(40):
        big = [i for i, B in enumerate(blocks) if max(np.ptp(B, 0)) > 95]
        if not big:
            break
        B = blocks.pop(big[0])
        ang = np.radians(rng.choice(_ANG) + rng.normal(0, 3))
        n = np.array([np.cos(ang), np.sin(ang)])
        c = B.mean(0) + (rng.random(2) - 0.5) * np.ptp(B, 0) * 0.3
        blocks += _split(B, n, n @ c)
    cells = []
    for B in blocks:
        a1 = rng.choice(_ANG) + rng.normal(0, 3)
        a2 = a1 + rng.choice([-1, 1]) * rng.uniform(40, 90)
        n1 = np.array([np.cos(np.radians(a1)), np.sin(np.radians(a1))])
        n2 = np.array([np.cos(np.radians(a2)), np.sin(np.radians(a2))])
        u = B @ n1
        bands = []
        t = u.min() + rng.uniform(0, 10)
        rest = [B]
        while t < u.max():
            nxt = []
            for R in rest:
                for q in _split(R, n1, t):
                    (bands if (q @ n1).max() <= t + 1e-6 else nxt).append(q)
            rest = nxt
            t += rng.uniform(15, 27)
        bands += rest
        for Bd in bands:
            v = Bd @ n2
            t = v.min() + rng.uniform(5, 60)
            rest = [Bd]
            while t < v.max():
                nxt = []
                for R in rest:
                    for q in _split(R, n2, t):
                        (cells if (q @ n2).max() <= t + 1e-6 else nxt).append(q)
                rest = nxt
                t += rng.uniform(40, 110)
            cells += rest
    out = []
    for P in cells:
        Q = _clip_region(region, P)
        if Q is not None:
            out.append((P, Q))
    return out


def _clip_region(region, cell):
    Q = _clip_convex(region, cell)
    if len(Q) < 3 or abs(_area(Q)) < 12:
        return None
    return Q


def _graffiti():
    """[(colour, polygon px)] for all three zones: 'w' white, 'g' grey; plus black specks"""
    if "g" in _CACHE:
        return _CACHE["g"]
    b = _D["border_px"]
    Lz = _zone_left()
    body = Lz[[0, 1, 8, 9]]                       # the side zone without its notches (convex)
    notches = [Lz[[2, 3, 4]], Lz[[5, 6, 7]]]
    grown = [_inset(T, -b) for T in notches]      # each notch with the black border round it (mitred)
    zones = [(_inset(body, b), grown, 1041), (_inset(_mirror(body), b), [_mirror(T) for T in grown], 1042),
             (_inset(_zone_top(), b), [], 1043)]
    rng = np.random.default_rng(104)
    fills, specks = [], []
    gap = 3.8
    for reg, holes, seed in zones:
        for cell, Q in _cells(reg, seed):
            # inset the convex cell by half the black gap, then clip to the region (keeps the zone's border)
            C = _inset(cell, gap / 2) if abs(_area(cell)) > 30 else None
            if C is None or _area(C) * _area(cell) <= 0:
                continue
            Q = _clip_region(reg, C)
            if Q is None:
                continue
            parts, cut = [Q], False
            for T in holes:
                if len(_clip_convex(Q, T)) >= 3:
                    cut = True
                    parts = [r for P_ in parts for r in _subtract(P_, T)]
            if not parts:
                continue
            roll = rng.random()
            if cut:
                c1 = "w" if roll < 0.5 else "g"
                fills += [(c1, P_) for P_ in parts]
                continue
            col = "w" if roll < 0.46 else ("g" if roll < 0.8 else ("hw" if roll < 0.88 else ("hg" if roll < 0.93 else None)))
            if col is None:
                continue
            if col in ("hw", "hg"):
                inner = _inset(C, 3.6)
                ok = _area(inner) * _area(C) > 0 and abs(_area(inner)) >= 15
                Ii = _clip_region(reg, inner) if ok else None
                fills.append((col[1], _ring(Q, Ii) if Ii is not None else Q))
            else:
                fills.append((col, Q))
            # black specks on this fill
            A = abs(_area(Q))
            for _ in range(rng.poisson(A * 0.012)):
                c = Q.mean(0) + (rng.random(2) - 0.5) * np.ptp(Q, 0) * 0.9
                rr = rng.uniform(0.5, 1.8)
                m = rng.integers(4, 7)
                t = np.sort(rng.uniform(0, 2 * np.pi, m))
                S = np.c_[c[0] + rr * rng.uniform(0.6, 1.3, m) * np.cos(t), c[1] + rr * rng.uniform(0.6, 1.3, m) * np.sin(t)]
                S = _clip_convex(S, C)
                if len(S) >= 3:
                    specks.append(S)
    _CACHE["g"] = (fills, specks)
    return _CACHE["g"]


def _subtract(P, T):
    """convex P minus convex T, as convex pieces"""
    T = np.asarray(T, float)
    if _area(T) < 0:
        T = T[::-1]
    out, rest = [], np.asarray(P, float)
    for i in range(len(T)):
        a, b_ = T[i], T[(i + 1) % len(T)]
        d = b_ - a
        n = np.array([-d[1], d[0]])
        outside = _clip(rest, -n, -(n @ a))
        if len(outside) >= 3 and abs(_area(outside)) > 2:
            out.append(outside)
        rest = _clip(rest, n, n @ a)
        if len(rest) < 3:
            break
    return out


def _ring(outer, inner):
    """an outline band: outer polygon with the inner one as a hole, joined by a zero-width bridge"""
    if inner is None or len(inner) < 3:
        return outer
    O = np.asarray(outer, float)
    I = np.asarray(inner, float)
    if _area(O) < 0:
        O = O[::-1]
    if _area(I) > 0:
        I = I[::-1]
    i = int(np.argmin(np.linalg.norm(O - I[0], axis=1)))
    O = np.roll(O, -i, axis=0)
    return np.vstack([O, O[:1], I, I[:1]])


def _bg_flecks():
    rng = np.random.default_rng(1044)
    out = []
    for _ in range(170):
        c = np.array([rng.normal(208.5, 75), rng.normal(300, 120)])
        rr = rng.uniform(0.6, 2.4)
        m = rng.integers(4, 8)
        t = np.sort(rng.uniform(0, 2 * np.pi, m))
        stretch = rng.uniform(1, 3.5)
        a = rng.uniform(0, np.pi)
        P = np.c_[rr * stretch * rng.uniform(0.6, 1.2, m) * np.cos(t), rr * rng.uniform(0.6, 1.2, m) * np.sin(t)]
        R = np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]])
        out.append(c + P @ R.T)
    return out


# ───────── pieces ─────────

@el(104, "Black graffiti side panels with dot swaths", SH, "panel", colors=_C104, texture=["none", 0, 0], role="m", z=30, mirror=False)
def _(k):
    k.poly(_u(_zone_left()))
    k.poly(_u(_mirror(_zone_left())))
    k.poly(_u(_zone_top()))


for _i in range(len(_GL)):
    _lo = _GL[_i]
    _hi = _GL[_i + 1] if _i + 1 < len(_GL) else 62.0
    el(f"104g{_i:02d}", f"Centre glow step {_i + 1}", PA, "panel", role=_grey((_lo + _hi) / 2), z=1 + _i, mirror=False)(_glow_piece(_i))


@el("104f", "Faint background flecks", SK, "panel", role="#ffffff", z=19, mirror=False, opacity=0.1)
def _(k):
    for P in _bg_flecks():
        k.poly(_u(P))


for _j, _C in enumerate(sorted({int(s["C"]) for s in _D["swaths"]})):
    el(f"104d{_j}", f"Halftone dots {_C}", HU, "panel", role=("a" if _C == 255 else _grey(_C)), z=20 + _j, mirror=False)(_swath_piece(_C))


@el("104w", "Graffiti white shards", SH, "panel", role="a", z=31, mirror=False)
def _(k):
    for c, P in _graffiti()[0]:
        if c == "w":
            k.poly(_u(P))


@el("104e", "Graffiti grey shards", SH, "panel", role="b", z=32, mirror=False)
def _(k):
    for c, P in _graffiti()[0]:
        if c == "g":
            k.poly(_u(P))


@el("104k", "Graffiti grunge specks", SH, "panel", role="m", z=33, mirror=False)
def _(k):
    for P in _graffiti()[1]:
        k.poly(_u(P))
