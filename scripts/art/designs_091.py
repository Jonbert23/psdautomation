"""Design 91: black and blue blades round a white crystal band, molecule network on the black (reference
141_1081426929272533871.jpg, 811 x 1201 px). Asymmetric: every piece is drawn once (mirror=False).

Measured, then rebuilt:
  colours   black #010102, blue #01a1e8, white #ffffff, light blue #79cbef, grey #aeafb0, dark grey #373131
            (k-means, then every pixel takes its nearest colour in Lab)
  shapes    the network marks on the black and the crystals in the white band are cleared to their ground; the
            lettering box is cleared to black and the blade it hides is continued under it from its measured
            edges (left side x = 388 + 0.273 (440 - y) px, upper side y = 270 - 0.333 (x - 640) px); the node
            sitting on the sweep's edge is cut along the edge line y = 657 - 0.754 (x - 170) px. Then the colours
            are stacked (blue + dark grey, dark grey) and fitted with checks/fit_shapes.py: straight lines
            meeting at sharp corners, worst fit 0.6 px: ref_data/d091.json. The black is fitted grown 2 px into
            the blue ("black"), so it sits under the blades' own edges; "dark" (everything not white) is only
            used to keep the textures off the white band
  network   my own seeded molecule net on the black, at the reference's measures: lines 4.4 px (0.5 units),
            nodes in three sizes (radius 8 / 12.5 / 20 px -> 0.9 / 1.4 / 2.25 units, about 1 : 3.5 : 1),
            one node per ~113 square units, each joined to one to three near neighbours, no crossings; marks
            never touch the white band
  crystals  my own seeded three-faced pyramids in the white band: about 26, sides 3 to 24 units (the reference's
            spread), covering about 40 % of the band, apex inside each, thin white seams (0.3 units) between the
            faces, the face turned up-right grey and the others light blue (as in the reference)
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from vectorkit import clip_rect

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d091.json")) as _f:
    _D91 = json.load(_f)

_C91 = ["#ffffff", "#01a1e8", "#79cbef", "#111111"]


def _outline(r):
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / 0.25)))
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
    P = np.array(pts, float)
    # the fit stops a pixel-centre short of the panel's edges (-0.06 / 99.94 / 124.95): put those points on them
    P[:, 0] = np.where(P[:, 0] < 0.3, 0.0, np.where(P[:, 0] > 99.7, 100.0, P[:, 0]))
    P[:, 1] = np.where(P[:, 1] < 0.3, 0.0, np.where(P[:, 1] > 124.7, 125.0, P[:, 1]))
    return P


def _area(P):
    return 0.5 * (np.dot(P[:, 0], np.roll(P[:, 1], -1)) - np.dot(P[:, 1], np.roll(P[:, 0], -1)))


def _inside_many(Q, P):
    """Even-odd test of many points Q (n x 2) against one ring P."""
    x, y = Q[:, 0:1], Q[:, 1:2]
    a, b = P[None, :, :], np.roll(P, -1, 0)[None, :, :]
    c = ((a[..., 1] > y) != (b[..., 1] > y)) & (x < (b[..., 0] - a[..., 0]) * (y - a[..., 1]) / (b[..., 1] - a[..., 1] + 1e-12) + a[..., 0])
    return c.sum(1) % 2 == 1


def _bridge(outer, hole):
    if _area(outer) * _area(hole) > 0:
        hole = hole[::-1]
    d = np.linalg.norm(outer[:, None] - hole[None], axis=2)
    i, j = np.unravel_index(np.argmin(d), d.shape)
    return np.vstack([outer[:i + 1], hole[j:], hole[:j + 1], outer[i:]])


def _layer(name):
    outs, holes = [], []
    for r in _D91[name]:
        (holes if r["hole"] else outs).append(_outline(r))
    for h in holes:
        cand = [q for q in range(len(outs)) if _inside_many(h[:1], outs[q])[0]]
        if cand:
            q = min(cand, key=lambda q: abs(_area(outs[q])))
            outs[q] = _bridge(outs[q], h)
    return outs


_DARK = [_outline(r) for r in _D91["dark"]]


def _white(Q):
    """True where the points fall on the white band (outside the not-white stack, or in one of its holes)."""
    Q = np.atleast_2d(np.asarray(Q, float))
    cnt = np.zeros(len(Q), int)
    for P in _DARK:
        cnt += _inside_many(Q, P)
    return cnt % 2 == 0


_OUTER = [_outline(r) for r in _D91["dark"] if not r["hole"]]


def _band(Q):
    """True on the open white band only (not in the thin white slivers cut into the blades)."""
    Q = np.atleast_2d(np.asarray(Q, float))
    return ~np.any([_inside_many(Q, P) for P in _OUTER], 0)


_BLUE = [_outline(r) for r in _D91["blue"]]


def _black(Q):
    """True on the black ground (not on the white band, not under the blue blades); points past the panel's
    edges count as the nearest edge point, so lines may run off the panel."""
    Q = np.atleast_2d(np.asarray(Q, float))
    Q = np.c_[np.clip(Q[:, 0], 0.05, 99.95), np.clip(Q[:, 1], 0.05, 124.95)]
    cnt = np.zeros(len(Q), int)
    for P in _BLUE:
        cnt += _inside_many(Q, P)
    return ~_white(Q) & (cnt % 2 == 0)


def _fill(name):
    def f(k):
        for P in _layer(name):
            k.poly(P)
    return f


def _clipped(k, P):
    Q = clip_rect(np.asarray(P, float), 0, 0, 100, 125)
    if Q is not None:
        k.poly(Q if _area(Q) > 0 else Q[::-1])


# ---- molecule network: my own seeded net on the black ----

def _network():
    r = np.random.default_rng(9101)
    # Poisson-disc nodes over the panel and a margin past its edges (lines run off the panel as in the reference)
    nodes = []
    tries = 0
    while tries < 20000 and len(nodes) < 140:
        tries += 1
        p = np.array([r.uniform(-8, 108), r.uniform(-8, 90)])
        if any(np.hypot(*(p - q[:2])) < 7.2 for q in nodes):
            continue
        u = r.random()
        rad = 0.9 if u < 0.18 else (2.25 if u > 0.82 else 1.4)
        disc = p + (rad + 0.5) * np.c_[np.cos(np.linspace(0, 2 * np.pi, 24)), np.sin(np.linspace(0, 2 * np.pi, 24))]
        if not _black(disc).all() or not _black(p)[0]:
            continue
        ring = p + (rad + 2.5) * np.c_[np.cos(np.linspace(0, 2 * np.pi, 24)), np.sin(np.linspace(0, 2 * np.pi, 24))]
        if _black(ring).mean() < 0.75:  # not in the thin black gaps between the blades
            continue
        nodes.append(np.r_[p, rad])
    nodes = np.array(nodes)
    # every mark sits fully on the black, half a unit clear of the blades and the band
    n = len(nodes)
    D = np.hypot(*(nodes[:, None, :2] - nodes[None, :, :2]).transpose(2, 0, 1))
    edges = []

    def crosses(a, b, c, d):
        def o(p, q, s):
            return np.sign((q[0] - p[0]) * (s[1] - p[1]) - (q[1] - p[1]) * (s[0] - p[0]))
        return o(a, b, c) * o(a, b, d) < 0 and o(c, d, a) * o(c, d, b) < 0

    deg = np.zeros(n, int)
    order = r.permutation(n)
    for i in order:
        want = r.choice([2, 2, 3, 3])
        for j in np.argsort(D[i])[1:6]:
            if deg[i] >= want or D[i, j] > 12.5:
                break
            if deg[j] >= 4 or (min(i, j), max(i, j)) in edges:
                continue
            a, b = nodes[i, :2], nodes[j, :2]
            if any(crosses(a, b, nodes[e[0], :2], nodes[e[1], :2]) for e in edges if i not in e and j not in e):
                continue
            t = np.linspace(0, 1, 40)[:, None]
            nv = np.array([-(b - a)[1], (b - a)[0]]) / D[i, j] * 0.7
            if not (_black(a + (b - a) * t + nv).all() and _black(a + (b - a) * t - nv).all()):
                continue
            edges.append((min(i, j), max(i, j)))
            deg[i] += 1
            deg[j] += 1
    return nodes, edges


_NODES, _EDGES = _network()


# ---- crystals: my own seeded three-faced pyramids in the white band ----

def _crystals():
    r = np.random.default_rng(9102)
    # sides measured from the reference's crystals (perimeter / 3, units), largest first
    sides = [23, 23, 21.5, 15, 14, 13.5, 12.5, 11.5, 11, 10.5, 10, 9, 8.5, 7.5, 7.5, 7.3, 7, 6.6, 6.5, 6, 6, 5.8, 5,
             4.5, 4, 3.8]
    g = 0.25  # occupancy grid step (units)
    occ = np.zeros((int(125 / g) + 1, int(100 / g) + 1), bool)
    yy, xx = np.mgrid[0:occ.shape[0], 0:occ.shape[1]] * g
    placed = []
    for s in sides:
        R = s / np.sqrt(3)
        for _ in range(6000):
            c = np.array([r.uniform(0, 100), r.uniform(25, 125)])
            if not _band(c)[0]:
                continue
            a0 = r.uniform(0, 2 * np.pi)
            ang = a0 + np.array([0, 2 * np.pi / 3, 4 * np.pi / 3]) + r.uniform(-0.3, 0.3, 3)
            V = c + R * np.c_[np.cos(ang), np.sin(ang)] * r.uniform(0.8, 1.15, (3, 1))
            w = r.dirichlet([1, 1, 1], 80) @ V
            if _band(w).mean() < 0.5:  # mostly in the band (the blades may cut its edge)
                continue
            e = np.vstack([V[i] + (V[(i + 1) % 3] - V[i]) * np.linspace(0, 1, 30)[:, None] for i in range(3)])
            if (_white(np.vstack([w, e])) & ~_band(np.vstack([w, e]))).any():
                continue  # never under the white needles cut into the blades (it would show there)
            # keep a 0.8-unit gap to the crystals already placed
            x0, y0 = np.floor((V.min(0) - 1) / g).astype(int)
            x1, y1 = np.ceil((V.max(0) + 1) / g).astype(int)
            x0, y0 = max(x0, 0), max(y0, 0)
            sub = (slice(y0, y1 + 1), slice(x0, x1 + 1))
            Q = np.c_[xx[sub].ravel(), yy[sub].ravel()]
            if not len(Q):
                continue
            ins = _inside_many(Q, V)
            d = np.min([np.abs(np.cross(V[(i + 1) % 3] - V[i], Q - V[i])) / np.hypot(*(V[(i + 1) % 3] - V[i])) for i in range(3)], 0)
            grow = (ins | (d < 0.8)).reshape(xx[sub].shape)
            if (occ[sub] & grow).any():
                continue
            occ[sub] |= ins.reshape(xx[sub].shape)
            placed.append((c, R, V, r.dirichlet([3, 3, 3]) @ V))
            break
    return placed


def _shrink(A, P, Q, g):
    """Face A-P-Q with its two seam sides (A-P, A-Q) moved in by g; the outer side P-Q stays."""
    def off(p, q, inward):
        d = (q - p) / np.hypot(*(q - p))
        n = np.array([-d[1], d[0]])
        if np.dot(n, inward - p) < 0:
            n = -n
        return p + n * g, d
    cen = (A + P + Q) / 3
    p1, d1 = off(A, P, cen)
    p2, d2 = off(A, Q, cen)

    def meet(pa, da, pb, db):
        M = np.array([da, -db]).T
        t = np.linalg.solve(M, pb - pa)
        return pa + da * t[0]
    a = meet(p1, d1, p2, d2)
    dq = (Q - P) / np.hypot(*(Q - P))
    return np.array([a, meet(p1, d1, P, dq), meet(p2, d2, P, dq)])


_CRY = _crystals()
_LIGHT = np.array([0.6, -0.8])  # faces turned this way are the grey ones


def _faces(grey):
    def f(k):
        for c, R, V, A in _CRY:
            out = []
            for i in range(3):
                P, Q = V[i], V[(i + 1) % 3]
                m = (P + Q) / 2 - A
                out.append(np.dot(m / np.hypot(*m), _LIGHT))
            gi = int(np.argmax(out))
            for i in range(3):
                if (i == gi) == grey:
                    _clipped(k, _shrink(A, V[i], V[(i + 1) % 3], 0.15))
    return f


@el(91, "Black and blue blades with crystal band", BL, "panel", colors=_C91, role="a", mirror=False, z=4,
    texture=["none", 0, 0])
def _(k):
    _fill("blue")(k)


el("091b", "Light blue crystal faces", MA, "panel", role="b", mirror=False, z=1)(_faces(False))
el("091c", "Grey crystal faces", MA, "panel", role="#aeafb0", mirror=False, z=1)(_faces(True))
# the black ground: the black regions fitted with the black grown 2 px into the blue around it, so every black /
# blue edge is the blue blade's own fitted edge (the black is tucked under), and where blue meets white there is no
# black underneath at all (no hairline, nothing at a needle's tip)
el("091d", "Black ground", PA, "panel", role="#010102", mirror=False, z=2)(_fill("black"))


@el("091e", "Molecule network", HU, "panel", role="a", mirror=False, z=3)
def _(k):
    for i, j in _EDGES:
        a, b = _NODES[i, :2], _NODES[j, :2]
        d = (b - a) / np.hypot(*(b - a))
        n = np.array([-d[1], d[0]]) * 0.25
        _clipped(k, [a + n, b + n, b - n, a - n])
    t = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    for x, y, rad in _NODES:
        _clipped(k, np.c_[x + rad * np.cos(t), y + rad * np.sin(t)])


el("091f", "Dark grey shard", BL, "panel", role="#373131", mirror=False, z=5)(_fill("grey"))
