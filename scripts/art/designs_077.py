"""Design 77: black jersey with a red hexagon halftone cloud on the chest, white and red shoulder blades, a white
zigzag line under the halftone, and red/white side blades with white slats over a red hem; grey grunge scratches
(reference "esport template/images/121_1115696507680623229.jpg", 740 x 1036 px).

Measured, not traced (scratchpad d077/: m1.py, hex*.py, scr.py, mkdata.py, spec.json). Panel units = x * 100/740,
y * 125/1036. The "eps BACKGROUND VECTOR" box and the watermarks are masked out and not drawn.
  colours   black #030202 (median of 69% of the image), red #fd0101, white #ffffff; scratches grey (median 21,
            brightest 50 on a black of 2).
  mirror    flip difference is lowest at zero shift (6.7 vs 9.6 at 1 px): the shapes are mirrored about x 370 px.
            The halftone cloud is not mirrored: it is drawn once over the whole width.
  shapes    white (8 regions) and red (3 regions) fitted with checks/fit_shapes_d077.py (organic curves, straight
            sides as exact lines, corners where the tangents meet, sides smoothed 1.5 px) -> ref_data/d077.json "fit".
            The red shoulder blade's tip (past x 19 units, where halftone hexagons merge with it) is rebuilt: both
            edges run on along their tangents as quadratic curves to the measured tip (228, 251 px).
  halftone  flat-topped hexagons on a lattice measured from 409 hexagon centres: columns every 10.473 px from
            x 11.63, rows every 12.266 px from y 4.24, odd columns down 6.175 px. A full hexagon is its cell scaled
            by 0.85 (largest cover per cell 0.72). Each cell's size is sqrt(red cover / 0.72) read from the
            reference (cells under the blades filled from their neighbours), its shade one of four steps of the
            cell's peak red (<90, 90-140, 140-190, >190), drawn as the accent red at opacity 0.33/0.55/0.72/0.9.
            Cells under 0.25 are left out. Hexagons are cut at the lower edge of the white zigzag line.
  grunge    my own, seeded: thin grey scratches with the measured direction mix (Hough on the reference's thin
            lines, panel-unit angles: near horizontal 60%, near vertical 23%, diagonal 17%), and fine grey specks.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_W, _H = 740, 1036
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d077.json")) as _f:
    _D = json.load(_f)
_C77 = ["#030202", "#fd0101", "#ffffff", "#ffffff"]
_GREY = "#262626"


def _u(P):
    return np.asarray(P, float) * [100 / _W, 125 / _H]


def _outline(r, step=0.2):
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
    return np.array(pts)


def _shapes(layer):
    """Fitted regions of one colour, cut at the centre line (the fit runs 2 px past it; the mirror adds the rest)."""
    out = []
    for r in _D["fit"][layer]:
        if r["hole"]:
            continue
        P = _outline(r)
        P[P[:, 0] < 0.2, 0] = -0.5  # sides that run along the panel edge go just past it
        P[P[:, 1] > 124.8, 1] = 125.5
        if P[:, 0].max() > 50:
            P = _half_clip(P, np.array([1.0, 0.0]), 50.0)
        out.append(P)
    return out


def _half_clip(P, n, c):
    """Keep the part of a convex polygon where n.p <= c."""
    out = []
    f = lambda p: c - p @ n  # noqa: E731
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = f(p), f(q)
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out)


# ───────── the zigzag line's lower edge (left half, mirrored for the right) ─────────
def _zig_lower():
    Z = [P for P in _shapes("white") if 20 < P[:, 0].min() < 22][0]
    xs = np.arange(np.ceil(Z[:, 0].min() * 10) / 10, 50.01, 0.1)
    ys = []
    for x in xs:
        y = []
        for i in range(len(Z)):
            p, q = Z[i - 1], Z[i]
            if (p[0] - x) * (q[0] - x) <= 0 and p[0] != q[0]:
                y.append(p[1] + (q[1] - p[1]) * (x - p[0]) / (q[0] - p[0]))
        ys.append(max(y) if y else np.nan)
    ys = np.array(ys)
    ok = ~np.isnan(ys)
    return xs[ok], ys[ok]


_ZX, _ZY = _zig_lower()


def _zig_y(x):
    x = np.where(x > 50, 100 - x, x)
    return np.interp(x, _ZX, _ZY, left=np.inf)


# ───────── the hexagon halftone ─────────
_L = _D["lattice"]
_HW, _HH = _L["dx"] / 1.5, _L["dy"] / 2  # flat-topped hexagon half-width / half-height that tile the lattice
_FULL = 0.85


def _hexes(tier):
    out = []
    for cx, cy, s, t in _D["cells"]:
        if t != tier or s < 0.25:
            continue
        a, b = _HW * _FULL * s, _HH * _FULL * s
        V = _u([[cx + a, cy], [cx + a / 2, cy + b], [cx - a / 2, cy + b], [cx - a, cy], [cx - a / 2, cy - b], [cx + a / 2, cy - b]])
        x0, x1 = V[:, 0].min(), V[:, 0].max()
        y0, y1 = _zig_y(x0), _zig_y(x1)
        if np.isfinite(y0) and np.isfinite(y1):
            d = np.array([x1 - x0, y1 - y0])
            n = np.array([-d[1], d[0]])
            n = n if n[1] > 0 else -n
            V = _half_clip(V, n, n @ np.array([x0, y0]))
        if len(V) >= 3 and np.ptp(V[:, 1]) > 0.05:
            out.append(V)
    return out


# ───────── my grunge (seeded, not the reference's marks) ─────────
_ANG = [(0.60, 0, 6), (0.23, 84, 96), (0.09, 130, 142), (0.08, 140, 150)]


def _sliver(c, ang, length, w):
    d = np.array([np.cos(ang), np.sin(ang)])
    n = np.array([-d[1], d[0]])
    t = np.linspace(-0.5, 0.5, 5)
    C = c + np.outer(t * length, d)
    wt = w * np.sin(np.pi * (t + 0.5)) ** 0.5 / 2
    return np.vstack([C + n * wt[:, None], (C - n * wt[:, None])[::-1]])


def _scratches(k):
    r = np.random.default_rng(7701)
    p = np.array([a[0] for a in _ANG])
    p /= p.sum()
    for _ in range(480):
        _, lo, hi = _ANG[r.choice(len(p), p=p)]
        ang = np.radians(r.uniform(lo, hi) * r.choice([-1, 1]) if lo == 0 else r.uniform(lo, hi))
        c = np.array([r.uniform(0, 100), r.uniform(0, 125)])
        L = float(np.clip(r.lognormal(np.log(4.5), 0.6), 1.5, 18.0))
        k.poly(_sliver(c, ang, L, r.uniform(0.11, 0.18)))


def _specks(k):
    from scipy.spatial import ConvexHull
    r = np.random.default_rng(7702)
    for _ in range(600):
        c = np.array([r.uniform(0, 100), r.uniform(0, 125)])
        n = int(r.integers(4, 7))
        t = np.sort(r.uniform(0, 2 * np.pi, n))
        sz = r.uniform(0.12, 0.3)
        P = np.c_[sz * r.uniform(0.6, 1.4, n) * np.cos(t), sz * r.uniform(0.4, 0.9, n) * np.sin(t)] + c
        try:
            k.poly(P[ConvexHull(P).vertices])
        except Exception:  # noqa: BLE001
            pass


_TIP = (30.81, 30.29)
_XC = 19.0  # past this x the shoulder blade's tip runs between halftone hexagons that merge with it on the reference


def _blade_tip(P):
    """The red shoulder blade with its tip rebuilt past x 19 (there the reference's blade runs between halftone
    hexagons that merge with it): each edge leaves its fitted curve along its own tangent (line fit over the last
    2 units) as a quadratic Bezier and ends at the measured tip (228, 251 px = 30.81, 30.29), so the edges stay
    smooth and meet in one sharp point."""
    keep = P[:, 0] < _XC
    i = int(np.argmin(keep))  # first dropped point
    R = np.roll(P, -i, axis=0)
    C = R[keep[np.r_[i:len(P), 0:i]]]  # the chain, starting just after the gap, ending just before it
    tip = np.array(_TIP)
    out = []
    for E in (C, C[::-1]):
        p0 = E[0]
        arc = np.r_[0, np.cumsum(np.hypot(*np.diff(E, axis=0).T))]
        Q = E[arc < 2.0]
        t = Q[0] - Q[-1]
        t /= np.linalg.norm(t)
        c = p0 + t * np.linalg.norm(tip - p0) / 2
        s = np.linspace(0, 1, 40)[:, None]
        out.append((1 - s) ** 2 * tip + 2 * (1 - s) * s * c + s ** 2 * p0)  # tip -> p0
    return np.vstack([out[0][:-1], C, out[1][::-1][1:-1]])


def _red():
    out = []
    for P in _shapes("red"):
        out.append(_blade_tip(P) if P[:, 1].min() < 25 else P)
    return out


@el(77, "Black with red hex cloud and red-white blades", BL, "panel", colors=_C77, role="a", mirror=True, z=6,
    texture=["none", 0, 0])
def _(k):
    for P in _red():
        k.poly(P)


@el("077w", "White blades, zigzag line and slats", BL, "panel", role="b", mirror=True, z=7)
def _(k):
    for P in _shapes("white"):
        k.poly(P)


for _t, _op in enumerate((0.33, 0.55, 0.72, 0.9)):
    def _mk(t):
        def _draw(k):
            for V in _hexes(t):
                k.poly(V)
        return _draw
    el(f"077h{_t}", f"Red hexagon halftone, shade {_t + 1}", HU, "panel", role="a", mirror=False, z=2, opacity=_op)(_mk(_t))


@el("077s", "Grey grunge scratches", HU, "panel", role=_GREY, mirror=False, z=1)
def _(k):
    _scratches(k)
    _specks(k)
