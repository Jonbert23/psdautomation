"""Design 95: teal jersey with white angular bars outlined by offset grey lines across the top, white brush shards
rising from the hem, two thin white hairlines and a patchy halftone of white, dark teal and grey dots
(reference "esport template/images/151_1087549010067894462.jpg", 696 x 980 px; mapped by x*100/696, y*125/980).
Asymmetric (mirror=False). The "N" mark, the gear crest and "SPONSOR" are left out; shapes run on under them.
Scratch scripts: scratchpad d095/ (prep.py, fit_top.py, gfit.py, gpoly.py, low.py, hair3.py, env.py).

Measured, then rebuilt (ref_data/d095.json):
  colours   teal #12a3a7, white #fbfdfd, grey lines #c6cccd, dark dots #1d7c81, grey dots #d3d6d6 (k-means/medians)
  top bars  the white bars, cleaned of dots (HSV masks, 13 px opening, logo areas continued from their edges),
            outlines simplified (Douglas-Peucker 2.6 px) and every side refitted as a robust straight line; sides
            snapped to the measured edge directions (0, 66.83, 90.1, 114.97, 136.1 degrees in reference pixels,
            length-weighted histogram peaks); corners are the meeting points of neighbouring lines
  grey      the offset outlines are 4.5 px strokes (integrated cross-sections 4.0-5.0 px on all directions): their
            centre lines come from the skeleton, are refitted as straight lines snapped to the same directions and
            redrawn as one even stroke of 0.6 units with mitred corners. Breaks under the logos are joined where
            the two ends are collinear (gear: y 216 px) or meet at a corner (the lower bar's cap, 136.74 deg)
  shards    the lower white shards from a dot-filled white field (Gaussian 2.2 px coverage > 0.5), fitted with
            checks/fit_shapes.py (straight lines and cubic curves, worst fit 0.6 px)
  hairlines ridge points fitted as lines: (142.2,382.5) -> corner (311.7,638.4) -> (259.7,735.5) px, 2.2/1.4 px wide;
            a 1 px line at 114.5 deg from y 385 to y 800 px
  known     the thin teal channel beside the gear (x 560-575 px) is simplified; under the logos the shapes are
            continued from their visible edges
  halftone  my own dots on square lattices (pitch 1.05 units, turned 45/15/30/75 deg), placed along the level lines of
            my own seeded noise field (dotted smoke-like trails, as in the reference) plus a few denser patches; dot
            size and presence follow the reference's blurred dot coverage per colour (sigma 14 px, 44 x 62 grid), so
            the trails show where the reference's do; about 1,800 dots in all
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d095.json")) as _f:
    _D95 = json.load(_f)

_C95 = ["#12a3a7", "#fbfdfd", "#c6cccd", "#101414"]


def _flat(p0, c1, c2, p3, tol=0.025):
    p0, c1, c2, p3 = (np.array(v, float) for v in (p0, c1, c2, p3))

    def bez(t):
        t = np.asarray(t)[:, None]
        return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3
    ts = [0.0, 1.0]
    for _ in range(12):
        new = []
        for a, b in zip(ts[:-1], ts[1:]):
            new.append(a)
            q = bez(np.linspace(a, b, 7))
            d = q[-1] - q[0]
            n = np.array([-d[1], d[0]]) / (np.hypot(*d) + 1e-12)
            if np.abs((q - q[0]) @ n).max() > tol:
                new.append((a + b) / 2)
        new.append(1.0)
        if len(new) == len(ts):
            break
        ts = new
    return bez(ts[:-1]).tolist()


def _outline(r):
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            pts.extend(_flat(*s[1:5]))
    return np.array(pts)


def _area(P):
    return 0.5 * (np.dot(P[:, 0], np.roll(P[:, 1], -1)) - np.dot(P[:, 1], np.roll(P[:, 0], -1)))


def _inside_many(X, P):
    """Even-odd test of many points X (n, 2) against one polygon P."""
    x, y = X[:, 0][:, None], X[:, 1][:, None]
    a, b = P[None, :, :], np.roll(P, -1, 0)[None, :, :]
    c = ((a[..., 1] > y) != (b[..., 1] > y)) & (x < (b[..., 0] - a[..., 0]) * (y - a[..., 1]) / (b[..., 1] - a[..., 1] + 1e-12) + a[..., 0])
    return c.sum(1) % 2 == 1


def _bridge(outer, hole):
    if _area(outer) * _area(hole) > 0:
        hole = hole[::-1]
    d = np.linalg.norm(outer[:, None] - hole[None], axis=2)
    i, j = np.unravel_index(np.argmin(d), d.shape)
    return np.vstack([outer[:i + 1], hole[j:], hole[:j + 1], outer[i:]])


def _low_polys():
    outs, holes = [], []
    for r in _D95["low"]:
        (holes if r["hole"] else outs).append(_outline(r))
    for h in holes:
        cand = [q for q in range(len(outs)) if _inside_many(h[:1], outs[q])[0]]
        if cand:
            q = min(cand, key=lambda q: abs(_area(outs[q])))
            outs[q] = _bridge(outs[q], h)
    return outs


_WHITE = [np.array(P, float) for P in _D95["top"]] + _low_polys()


@el(95, "Teal grid bars with white shards", BL, "panel", colors=_C95, role="a", mirror=False, z=3,
    texture=["none", 0, 0])
def _(k):
    for P in _WHITE:
        k.poly(P)


# ---- grey offset outlines: one even 0.6-unit stroke along each fitted centre line, mitred corners ----
_WG = 0.6


def _stroke(P, w, closed=False, ext=0.0):
    P = np.asarray(P, float)
    if not closed and ext:
        u0 = (P[0] - P[1]) / np.linalg.norm(P[0] - P[1])
        u1 = (P[-1] - P[-2]) / np.linalg.norm(P[-1] - P[-2])
        P = np.vstack([P[0] + u0 * ext, P[1:-1], P[-1] + u1 * ext])
    n = len(P)
    D = np.diff(P, axis=0)
    D /= np.linalg.norm(D, axis=1, keepdims=True)
    N = np.c_[-D[:, 1], D[:, 0]]

    def side(sg):
        out = [P[0] + sg * N[0] * w / 2]
        for i in range(1, n - 1):
            m = N[i - 1] + N[i]
            m /= np.linalg.norm(m)
            s = 1 / max(m @ N[i], 0.25)  # mitre, limited to 4x for needle-sharp turns
            out.append(P[i] + sg * m * w / 2 * s)
        out.append(P[-1] + sg * N[-1] * w / 2)
        return np.array(out)
    return np.vstack([side(1), side(-1)[::-1]])


@el("095g", "Grey offset outlines", BL, "panel", role="b", mirror=False, z=5)
def _(k):
    for g in _D95["grey"]:
        k.poly(_stroke(g["pts"], _WG, g["closed"], ext=_WG / 2))


@el("095h", "White hairlines", BL, "panel", role="a", mirror=False, z=6)
def _(k):
    h1 = np.array(_D95["hair1"])
    k.poly(_stroke(h1[:2], 0.32, ext=0.0))
    k.poly(_stroke(h1[1:], 0.2, ext=0.0))
    k.poly(_stroke(_D95["hair2"], 0.15))


# ---- halftone: my own clustered dots, graded by the reference's local dot coverage ----
_PITCH = 1.05


def _env(name):
    from scipy.ndimage import map_coordinates
    E = np.array(_D95["env"][name], float) / 1000.0
    gy, gx = E.shape

    def f(X):
        cx = X[:, 0] / 100 * gx - 0.5
        cy = X[:, 1] / 125 * gy - 0.5
        return map_coordinates(E, [cy, cx], order=1, mode="nearest")
    return f


def _field(seed, X, cells=6.0):
    """Smooth seeded noise (bicubic on coarse random grids, two octaves), roughly 0..1."""
    from scipy.ndimage import map_coordinates
    r = np.random.default_rng(seed)
    out = 0
    for sc, wt in ((cells, 0.7), (cells * 2.2, 0.3)):
        G = r.random((int(125 / 100 * sc) + 4, int(sc) + 4))
        out = out + wt * map_coordinates(G, [X[:, 1] / 100 * sc + 1.5, X[:, 0] / 100 * sc + 1.5], order=3, mode="nearest")
    return out


def _lattice(ang, off):
    a = np.radians(ang)
    R = np.array([[np.cos(a), -np.sin(a)], [np.sin(a), np.cos(a)]])
    m = int(170 / _PITCH)
    i, j = np.meshgrid(np.arange(-m, m), np.arange(-m, m))
    X = (np.c_[i.ravel(), j.ravel()] + off) * _PITCH @ R.T + [50, 62.5]
    return X[(X[:, 0] > -0.5) & (X[:, 0] < 100.5) & (X[:, 1] > -0.5) & (X[:, 1] < 125.5)]


_WHITE_TEST = None


def _on_white(X):
    global _WHITE_TEST
    inside = np.zeros(len(X), bool)
    for P in _WHITE:
        lo, hi = P.min(0), P.max(0)
        sel = (X[:, 0] >= lo[0]) & (X[:, 0] <= hi[0]) & (X[:, 1] >= lo[1]) & (X[:, 1] <= hi[1]) & ~inside
        if sel.any():
            inside[np.nonzero(sel)[0][_inside_many(X[sel], P)]] = True
    return inside


# Dotted trails: the dots sit on lattice nodes close to the level lines of my own seeded noise field (wavy
# smoke-like trails, as in the reference), plus a few denser patches where the field peaks; a dot's size grows
# toward the middle of its trail and with the reference's local dot coverage (where the texture shows).
_DOTS = {  # name: (env grid, lattice angle, offset, seed, levels, trail half-width, gain, min radius, on white?)
    "light": ("wdot", 45, (0.25, 0.25), 9501, 7, 0.1, 1.0, 0.2, False),
    "dark_t": ("ddot_t", 15, (0.5, 0.0), 9502, 8, 0.09, 1.0, 0.17, False),
    "grey": ("gdot", 30, (0.0, 0.5), 9503, 6, 0.1, 1.0, 0.2, True),
    "dark_w": ("ddot_w", 75, (0.5, 0.5), 9504, 6, 0.09, 1.0, 0.2, True),
}
_RMAX = 0.36


def _dot_set(name):
    env, ang, off, seed, levels, hw, gain, rmin, white = _DOTS[name]
    X = _lattice(ang, off)
    e = _env(env)(X)
    e = np.clip(e / (np.mean(np.array(_D95["env"][env])) / 1000 + 1e-9), 0, 3) / 3  # 0..1, 1 = the densest
    N = _field(seed, X) * levels
    g = np.abs(N - np.round(N))  # 0 on a level line, 0.5 between lines
    w = np.clip(1 - g / hw, 0, 1)
    P = _field(seed + 50, X, cells=4.0)
    w = np.maximum(w, 0.75 * np.clip((P - 0.78) / 0.1, 0, 1))  # patches where the second field peaks
    s = np.clip(w * e * gain * 1.6, 0, 1)
    r = rmin + (_RMAX - rmin) * s
    keep = s > 0.34
    X, r = X[keep], r[keep]
    w = _on_white(X)
    keep = w if white else np.ones(len(X), bool)
    if white:  # dots sit inside the white shapes: drop those whose disc would cross a white edge
        for dx, dy in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            keep &= _on_white(X + np.c_[r * dx, r * dy])
    return X[keep], r[keep]


def _dots(name):
    def f(k):
        X, r = _dot_set(name)
        for (x, y), rr in zip(X, r):
            n = 8 if rr >= 0.42 else 6
            a = np.linspace(0, 2 * np.pi, n, endpoint=False) + np.pi / n
            k.poly(np.c_[x + rr * np.cos(a), y + rr * np.sin(a)])
    return f


el("095d1", "Light halftone dots", MA, "panel", role="#d9f3f3", mirror=False, z=1)(_dots("light"))
el("095d2", "Dark teal halftone dots", MA, "panel", role="#1d7c81", mirror=False, z=1.1)(_dots("dark_t"))
el("095d3", "Grey halftone dots on white", MA, "panel", role="#d3d6d6", mirror=False, z=4)(_dots("grey"))
el("095d4", "Dark teal dots on white", MA, "panel", role="#1d7c81", mirror=False, z=4.1)(_dots("dark_w"))
