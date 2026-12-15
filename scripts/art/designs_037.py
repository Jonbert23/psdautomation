"""Design 37: teal jersey with a light-teal shard texture (fine lines, hatched triangles, solid shards) and white
side crescents (reference "esport template/images/050_1087549010057352272.jpg", 696 x 980 px).

Crescents mirrored about x 348 px (white row extents match to the pixel). The logo and "SPONSOR SPORT" are not
drawn. Scratch scripts: scratchpad d037/.
  colours   base #66999a, light ink #93c6c7 (medians), white #ffffff.
  crescents row-scan sub-pixel edges (left and mirrored right averaged), each side one cubic x(y) in panel units
            (max residual 0.31 / 0.34 px); the two cubics meet in the sharp tip at (0.15, 53.05) units.
  texture   the shard-line field is a texture, so it is NOT fitted: it is generated here from a fixed seed
            (asymmetric, mirror=False), matching what was measured on the reference's light ink:
            lines     straight, two widths 0.22 / 0.33 units (44% / 56%), lengths 6-48 units, angles drawn from the
                      measured length-weighted histogram _LINE_ANG; about half start on another line and most
                      stop where they meet one (the reference's triangle network)
            hatching  triangle blocks of lines snapped horizontal / vertical (a few tilted), pitch 0.55-0.7
                      units, line width 0.17-0.28 units
            shards    thin triangles and clipped-tip quads, areas log-normal (quartiles 2.6 / 4.6 / 10.8 sq units),
                      ~40% laid along a line
            amounts   ink totals per kind follow the reference's proportions, scaled so the rendered light-ink
                      share matches the reference's (17% of the teal area, logo masked)
            marks are spread by best-candidate sampling (even density, no clumps) and kept off the crescents.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d037.json")) as _f:
    _D = json.load(_f)
_W, _H = _D["W"], _D["H"]
_C37 = ["#66999a", "#ffffff", "#93c6c7", "#ffffff"]


def _crescent():
    po, pi = np.array(_D["white"]["po"]), np.array(_D["white"]["pi"])
    tip = 53.05
    Y = np.linspace(tip, 127, 220)
    xo, xi = np.polyval(po, Y), np.polyval(pi, Y)
    x_tip = (np.polyval(po, tip) + np.polyval(pi, tip)) / 2
    return np.vstack([[[x_tip, tip]], np.c_[xo, Y][1:], np.c_[xi, Y][::-1][:-1]])


@el(37, "Teal shard lines with white crescents", SH, "panel", colors=_C37, role="a", mirror=True, z=4,
    texture=["none", 0, 0])
def _(k):
    k.poly(_crescent())


# ───────── generated texture ─────────
_LINE_ANG = np.array([468, 139, 191, 285, 174, 130, 319, 119, 373, 168, 222, 237], float)  # 15-deg bins, y down
_LINE_INK, _HATCH_INK, _SHARD_AREA = 1030.0, 610.0, 650.0  # tuned so the rendered light-ink share matches (17%)


def _dirs(a):
    return np.array([np.cos(a), np.sin(a)]), np.array([-np.sin(a), np.cos(a)])


def _rect(a, b, w):
    d = (b - a) / np.linalg.norm(b - a)
    n = np.array([-d[1], d[0]]) * w / 2
    return np.array([a + n, b + n, b - n, a - n])


def _in_crescent(p):
    po, pi = np.array(_D["white"]["po"]), np.array(_D["white"]["pi"])
    x, y = min(p[0], 100 - p[0]), p[1]
    return y > 53.05 and np.polyval(po, y) - 1 < x < np.polyval(pi, y) + 1


class _Field:
    def __init__(self, seed):
        self.r = np.random.default_rng(seed)
        self.lines, self.hatch, self.shards = [], [], []
        self.seg = []  # (a, b) of drawn lines, for shards laid along them
        self.pts = {"l": [], "h": [], "s": []}

    def spot(self, kind, tries=8):
        """Best-candidate sampling: of a few random points off the crescents, the one farthest from the marks
        of the same kind placed so far."""
        best, bd = None, -1
        P = np.array(self.pts[kind]) if self.pts[kind] else None
        for _ in range(tries):
            p = self.r.uniform([1, 1], [99, 124])
            if _in_crescent(p):
                continue
            d = 1e9 if P is None else np.min(np.hypot(*(P - p).T))
            if d > bd:
                best, bd = p, d
        if best is None:
            return self.spot(kind, tries)
        self.pts[kind].append(best)
        return best

    def _hit(self, p, u, tmax):
        """Distance along p + t u (2 < t < tmax) to the first line already drawn, or None."""
        best = None
        for a, b in self.seg:
            e = b - a
            den = u[0] * (-e[1]) + u[1] * e[0]
            if abs(den) < 1e-9:
                continue
            w = a - p
            t = (w[0] * (-e[1]) + w[1] * e[0]) / den
            v = (u[0] * w[1] - u[1] * w[0]) / den
            if 2 < t < tmax and 0 <= v <= 1 and (best is None or t < best):
                best = t
        return best

    def line(self):
        """A straight line; about half start on a line already drawn and many stop where they meet another, so
        the lines close into a network of triangles as in the reference."""
        r = self.r
        a = np.radians((r.choice(12, p=_LINE_ANG / _LINE_ANG.sum()) + r.random()) * 15)
        u, _ = _dirs(a)
        L = r.uniform(8, 50)
        w = 0.22 if r.random() < 0.44 else 0.33
        if self.seg and r.random() < 0.5:
            q0, q1 = self.seg[r.integers(len(self.seg))]
            p0 = q0 + (q1 - q0) * r.uniform(0.1, 0.9)
            if _in_crescent(p0):
                return 0.0
            self.pts["l"].append(p0)
        else:
            c = self.spot("l")
            p0 = c - u * L * r.uniform(0.3, 0.7)
        t = self._hit(p0, u, L * 1.4) if r.random() < 0.65 else None
        L = t if t is not None else L
        p1 = p0 + u * L
        self.lines.append(_rect(p0, p1, w))
        self.seg.append((p0, p1))
        return L * w

    def hatch_block(self):
        r = self.r
        O = self.spot("h")
        if r.random() < 0.86:
            a = np.radians(90.0 * r.integers(0, 2))
        else:
            a = np.radians(r.choice([67.0, 172.0]) + r.uniform(-6, 6))
        u, n = _dirs(a)
        u, n = u * r.choice([-1, 1]), n * r.choice([-1, 1])
        A, B = r.uniform(5, 13), r.uniform(3.5, 10)  # across the lines / along the right-angle leg
        p, w = r.uniform(0.55, 0.7), r.uniform(0.17, 0.28)
        ink = 0.0
        sk = r.uniform(-0.6, 0.6) if r.random() < 0.5 else 0.0  # slanted start edge (else a right angle)
        for s in np.arange(w / 2, A, p):
            L = B * (1 - s / A)
            if L < 0.4:
                break
            q = O + n * s + u * s * sk
            self.hatch.append(_rect(q, q + u * L, w))
            ink += L * w
        return ink

    def shard(self):
        r = self.r
        area = float(np.clip(r.lognormal(np.log(4.6), 1.05), 1.0, 25.0))
        asp = r.uniform(2.5, 6.0)
        B = np.sqrt(2 * area / asp)
        L = asp * B
        if self.seg and r.random() < 0.4:  # one side laid along a line
            p0, p1 = self.seg[r.integers(len(self.seg))]
            d = p1 - p0
            ll = np.linalg.norm(d)
            u = d / ll
            n = np.array([-u[1], u[0]]) * r.choice([-1, 1])
            L = min(L, ll * 0.8)
            b = p0 + u * r.uniform(0, ll - L)
            P = [b, b + u * L, b + u * r.uniform(0.0, 0.5) * L + n * area * 2 / L]
            if _in_crescent(b):
                return 0.0
        else:
            c = self.spot("s")
            a = r.uniform(0, np.pi)
            u, n = _dirs(a)
            sk = r.uniform(-0.3, 0.3)
            P = [c - u * L / 2 + n * B / 2, c - u * L / 2 - n * B / 2, c + u * L / 2 + n * B * sk]
        P = np.array(P)
        if r.random() < 0.3:  # clip the tip: a four-sided shard
            t = r.uniform(0.15, 0.3)
            P = np.array([P[0], P[1], P[1] + (P[2] - P[1]) * (1 - t), P[0] + (P[2] - P[0]) * (1 - t)])
        self.shards.append(P)
        x, y = P.T
        return 0.5 * abs(np.dot(x, np.roll(y, 1)) - np.dot(y, np.roll(x, 1)))


def _field(seed=3707):
    F = _Field(seed)
    ink = 0.0
    while ink < _LINE_INK:
        ink += F.line()
    ink = 0.0
    while ink < _HATCH_INK:
        ink += F.hatch_block()
    ink = 0.0
    while ink < _SHARD_AREA:
        ink += F.shard()
    return F


_F = _field()


@el("037b", "Light teal solid shards", SH, "panel", role="b", mirror=False, z=1)
def _(k):
    for P in _F.shards:
        k.poly(P)


@el("037c", "Light teal fine lines", SH, "panel", role="b", mirror=False, z=2)
def _(k):
    for P in _F.lines:
        k.poly(P)


@el("037d", "Light teal hatched triangles", SH, "panel", role="b", mirror=False, z=3)
def _(k):
    for P in _F.hatch:
        k.poly(P)
