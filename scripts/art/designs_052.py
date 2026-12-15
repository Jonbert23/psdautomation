"""Design 52: blue grunge collage with white zigzags and halftone patches (reference 072_796433515394301562.jpg,
588 x 980 px). Asymmetric: every piece is drawn once (mirror=False).

Measured, then rebuilt:
  colours   five flat colours by k-means: white #f7fcfc, sky #60c8e8, blue #3293ce, deep #16619c, navy #19345e
  shapes    each pixel takes its nearest colour; the reference's own grunge specks (< 30 px), its halftone dots and
            the beaded edges of merged dots are cleared first, then the colours are stacked (sky under blue under
            deep under navy) and every stack outline is fitted with checks/fit_shapes.py (straight lines meeting at
            sharp corners, cubic curves where the edge bends; worst fit 0.8 px = 0.14 units): ref_data/d052.json
  halftone  dot lattices measured from the reference's dots (square grids, pitch 8.1-10.2 px, turned 0 or -8.6
            degrees), each patch region from the dots it holds; dot sizes follow the measured local ink coverage,
            smoothed over about two pitches (graded like the reference, not copied dot for dot): d052ht.json
  grunge    my own scattered flecks and scratches (seeded), at the reference's fleck density per colour
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d052.json")) as _f:
    _D52 = json.load(_f)

_C52 = ["#f7fcfc", "#3293ce", "#19345e", "#16619c"]


def _flat(p0, c1, c2, p3, tol=0.025):
    """A cubic as straight pieces whose chords stay within tol units of the curve (start point included, end not)."""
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


def _outline52(r):
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            pts.extend(_flat(p0, c1, c2, p3))
    return np.array(pts)


def _area(P):
    return 0.5 * (np.dot(P[:, 0], np.roll(P[:, 1], -1)) - np.dot(P[:, 1], np.roll(P[:, 0], -1)))


def _inside(p, P):
    x, y = p
    a, b = P, np.roll(P, -1, 0)
    c = ((a[:, 1] > y) != (b[:, 1] > y)) & (x < (b[:, 0] - a[:, 0]) * (y - a[:, 1]) / (b[:, 1] - a[:, 1] + 1e-12) + a[:, 0])
    return c.sum() % 2 == 1


def _bridge(outer, hole):
    """One outline for a shape with a hole: a zero-width slit from the outer edge to the hole, the hole run the
    other way round (its ink cancels under the non-zero rule)."""
    if _area(outer) * _area(hole) > 0:
        hole = hole[::-1]
    d = np.linalg.norm(outer[:, None] - hole[None], axis=2)
    i, j = np.unravel_index(np.argmin(d), d.shape)
    return np.vstack([outer[:i + 1], hole[j:], hole[:j + 1], outer[i:]])


def _layer(name):
    outs, holes = [], []
    for r in _D52[name]:
        (holes if r["hole"] else outs).append(_outline52(r))
    for h in holes:
        c = h[0]
        cand = [q for q in range(len(outs)) if _inside(c, outs[q])]
        if cand:
            q = min(cand, key=lambda q: abs(_area(outs[q])))
            outs[q] = _bridge(outs[q], h)
    return outs


@el(52, "Blue grunge zigzags with halftone", BL, "panel", colors=_C52, role="#60c8e8", mirror=False, z=1,
    texture=["none", 0, 0])
def _(k):
    for P in _layer("r1"):
        k.poly(P)


@el("052b", "Blue layer", BL, "panel", role="a", mirror=False, z=2)
def _(k):
    for P in _layer("r2"):
        k.poly(P)


@el("052c", "Deep blue layer", BL, "panel", role="l", mirror=False, z=3)
def _(k):
    for P in _layer("r3"):
        k.poly(P)


@el("052d", "Navy layer", BL, "panel", role="b", mirror=False, z=4)
def _(k):
    for P in _layer("r4"):
        k.poly(P)


# ---- halftone: one dot per measured lattice node, its size from the smoothed ink coverage there ----
with open(os.path.join(_DATA, "d052ht.json")) as _f:
    _HT = json.load(_f)


def _dot(k, x, y, r):
    n = 10 if r < 0.45 else 13
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    k.poly(np.c_[x + r * np.cos(a), y + r * np.sin(a)])


def _dots(colour):
    def f(k):
        for x, y, r, c in _HT["dots"]:
            if c == colour and r >= 0.2:  # dots under 0.2 units would only print as specks at 0.1 precision
                _dot(k, x, y, r)
    return f


for _c, _role, _z in ((1, "#60c8e8", 5.1), (2, "a", 5.2), (3, "l", 5.3), (4, "b", 5.4)):
    if any(d[3] == _c for d in _HT["dots"]):
        el(f"052h{_c}", "Halftone dots", MA, "panel", role=_role, mirror=False, z=_z)(_dots(_c))


# ---- grunge: my own flecks, as many per colour pair as the reference shows, scattered over the host colour ----
_HOSTS = None


def _host(x, y):
    global _HOSTS
    if _HOSTS is None:
        _HOSTS = [_layer(n) for n in ("r1", "r2", "r3", "r4")]
    h = 0
    for i, polys in enumerate(_HOSTS):
        if any(_inside((x, y), P) for P in polys):
            h = i + 1
    return h


def _flecks(colour):
    def f(k):
        rng = np.random.default_rng(5200 + colour)
        for g in _HT["flecks"]:
            if g["c"] != colour:
                continue
            placed, tries = 0, 0
            while placed < g["n"] and tries < g["n"] * 60:
                tries += 1
                x, y = rng.uniform(0.5, 99.5), rng.uniform(0.5, 124.5)
                if _host(x, y) != g["host"]:
                    continue
                j = rng.integers(len(g["areas"]))
                area = max(g["areas"][j], 0.12)
                el_ = min(max(g["elong"][j], 1.0), 6.0)
                th = np.radians(g["ang"][j])
                R = np.sqrt(area / np.pi)
                a = np.sort(rng.uniform(0, 2 * np.pi, 6))
                rad = R * rng.uniform(0.65, 1.15, 6)
                P = np.c_[rad * np.cos(a) * np.sqrt(el_), rad * np.sin(a) / np.sqrt(el_)]
                P = P @ np.array([[np.cos(th), np.sin(th)], [-np.sin(th), np.cos(th)]])
                k.poly(P + [x, y])
                placed += 1
    return f


for _c, _role, _z in ((0, "m", 6.0), (1, "#60c8e8", 6.1), (2, "a", 6.2), (3, "l", 6.3), (4, "b", 6.4)):
    if any(g["c"] == _c for g in _HT["flecks"]):
        el(f"052g{_c}", "Grunge flecks", MA, "panel", role=_role, mirror=False, z=_z)(_flecks(_c))


# ---- the fine ladder on the navy strip: 18 equal white rungs, measured spacing 11.87 px along the strip,
# rung axis 63.75 degrees, 3.4 px wide, 19 px long, ends parallel to the strip ----
@el("052r", "Ladder rungs", MA, "panel", role="m", mirror=False, z=4.5)
def _(k):
    for P in _D52["ladder"]:
        k.poly(P)
