"""Design 16 from the reference "009_1087549010038744468.jpg" (696 x 980 px): black with three grey maze-glyph columns
and four triple gold pinstripe groups that fade from the top and bottom hems to nothing by mid-chest. The "N" mark, the
crest, "SPONSOR" and "SPORT" are not drawn.

Measured (scratchpad d016/: a1-a5.py); numbers in reference px, panel units = x * 100 / 696, y * 125 / 980.
  gold      four groups of three stripes, 7.95 / 15.35 / 7.95 px wide with 4.75 px gaps (edges at half level, every
            group within 0.2 px of the mean); group centres at the axis -/+ 98.05 and -/+ 294.02 px (the four agree to
            0.6 px; drawn symmetric about the panel centre). Colour #b17f4a over #020202: each channel falls in a
            straight line from the hem (fits over rows 4-150, R 174.8 - 0.947 y) to nothing 184.3 px in, the same at
            the bottom (184.5 px); drawn as 32 opacity steps of 1/32 (bands 0.73 units tall).
  columns   three identical strips (correlation 0.88 / 0.86 at shifts 199 and 397 px), 97.5 px wide with straight cut
            edges, centres 148.7 + 198.75 k (the middle one on the axis); strokes #3a3a3a, 4.0 px wide (area over
            skeleton length), 28-30% of the strip inked.
  maze      an original pattern of the same kind, not the reference's marks (scratchpad d016/maze.py, walk.py):
            nested open frames, square spirals, curls, serpentines, combs, chevrons and nested triangles, turned up to
            35 degrees, packed with clear gaps of 0.68 units, the rest filled with self-avoiding stroke walks in 16
            directions; strokes 0.54 units with round joins and caps (inked area within 6% of the reference strips). The centre lines are stored in
            ref_data/d016.json (one strip, 57.12 units tall); the tile holds two copies 28.56 units apart, so the
            columns repeat at the measured spacing.
"""
import json
import os

from elements import *  # noqa: F401,F403
from patterns import pat, T, TX  # noqa: F401

_C16 = ["#020202", "#b17f4a", "#3a3a3a", "#ffffff"]
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d016.json")) as _f:
    _D16 = json.load(_f)
_TILE16 = 2 * 198.75 * 100 / 696          # two strip spacings, panel units (57.11)
_R16 = _D16["stroke"] / 2


def _arc16(c, r, a0, a1, n=None):
    n = n or max(6, int(abs(a1 - a0) / (np.pi / 18)) + 1)
    a = np.linspace(a0, a1, n)
    return np.c_[c[0] + r * np.cos(a), c[1] + r * np.sin(a)]


def _stroke16(P):
    """A polyline stroked evenly with round joins and round caps, as one outline. A joint so sharp that the inner
    sides would run past the segments' ends is split into two strokes whose round caps make the joint."""
    P = np.asarray(P, float)
    P = P[np.r_[True, np.linalg.norm(np.diff(P, axis=0), axis=1) > 1e-6]]
    if len(P) < 2:
        return []
    R = _R16
    seg = np.linalg.norm(np.diff(P, axis=0), axis=1)
    for j in range(1, len(P) - 1):
        u, v = P[j - 1] - P[j], P[j + 1] - P[j]
        phi = np.arccos(np.clip(u @ v / (seg[j - 1] * seg[j]), -1, 1))
        if phi < 1e-3 or R / np.tan(phi / 2) > 0.9 * min(seg[j - 1], seg[j]):
            return _stroke16(P[:j + 1]) + _stroke16(P[j:])
    d = np.diff(P, axis=0) / seg[:, None]
    nrm = np.c_[-d[:, 1], d[:, 0]]

    def side(s):
        out = [P[0] + s * nrm[0] * R]
        for j in range(1, len(P) - 1):
            a, b = d[j - 1], d[j]
            cr = a[0] * b[1] - a[1] * b[0]
            na, nb = s * nrm[j - 1], s * nrm[j]
            if s * cr < -1e-9:
                a0, a1 = np.arctan2(na[1], na[0]), np.arctan2(nb[1], nb[0])
                while a1 - a0 > np.pi:
                    a1 -= 2 * np.pi
                while a0 - a1 > np.pi:
                    a1 += 2 * np.pi
                out.extend(_arc16(P[j], R, a0, a1))
            elif abs(cr) < 1e-9:
                out.append(P[j] + na * R)
            else:
                p, q = P[j] + na * R, P[j] + nb * R
                t = np.linalg.solve(np.array([a, -b]).T, q - p)
                out.append(p + a * t[0])
        out.append(P[-1] + s * nrm[-1] * R)
        return out

    ae, a0 = np.arctan2(nrm[-1][1], nrm[-1][0]), np.arctan2(nrm[0][1], nrm[0][0])
    return [np.vstack([side(1), _arc16(P[-1], R, ae, ae - np.pi, 12)[1:-1], side(-1)[::-1], _arc16(P[0], R, a0 + np.pi, a0, 12)[1:-1]])]


def _half16(P, a, c):
    """Sutherland-Hodgman: keep a * x <= c."""
    out = []
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = a * p[0] - c, a * q[0] - c
        if fq <= 0:
            if fp > 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp <= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out) if len(out) >= 3 else None


@pat("d016-maze", "Grey maze-glyph columns", TX, "maze glyph tribal labyrinth lines columns strips esports", scale=round(_TILE16 / 100, 5))
def _():
    """Design 16's columns: two copies of one strip of maze glyphs per tile, the first centred on the tile's x 0
    (the panel centre), the second half a tile across; each strip cut straight at its measured edges."""
    k = T()
    w = _D16["strip_w"] / 2
    sc = 100 / _TILE16
    for P in _D16["paths"]:
        for Q in _stroke16(P):
            Q = _half16(Q, -1, w)
            Q = Q if Q is None else _half16(Q, 1, w)
            if Q is None:
                continue
            for dx in (0.0, _TILE16 / 2):
                k.poly((Q + [dx, 0]) * sc)
    return k


# ───────── gold pinstripes, fading from both hems ─────────

_GOLD_X = [(-20.41, -12.46), (-7.68, 7.68), (12.46, 20.41)]      # stripe edges about a group's centre, px
_GOLD_C = [-294.02, -98.05]                                        # group centres about the axis (left half), px
_FADE = (184.3 * 125 / 980, 184.5 * 125 / 980)                     # top and bottom fade lengths, units
_N16 = 32


def _gold_band(q):
    """The stripes' parts whose opacity rounds to step q of _N16 (alpha 1 at the hem, 0 at the fade length)."""
    out = []
    for Y, top in ((_FADE[0], True), (_FADE[1], False)):
        a0, a1 = max(0.0, Y * (1 - (q + 0.5) / _N16)), Y * (1 - (q - 0.5) / _N16)
        ya, yb = (a0, a1) if top else (125 - a1, 125 - a0)
        if q == _N16:
            ya, yb = (-1.0, a1) if top else (125 - a1, 126.0)
        for c in _GOLD_C:
            for l, r in _GOLD_X:
                xl, xr = 50 + (c + l) * 100 / 696, 50 + (c + r) * 100 / 696
                out.append([[xl, max(ya, 0.0)], [xr, max(ya, 0.0)], [xr, min(yb, 125.0)], [xl, min(yb, 125.0)]])
    return out


@el(16, "Gold fade pinstripes on grey maze columns", SP, "panel", colors=_C16, role="a", mirror=True, z=1,
    texture=["es-tx-d016-maze", round(_TILE16 / 100, 5), 1.0, "#3a3a3a"])
def _(k):
    for P in _gold_band(_N16):
        k.poly(P)


def _gold_piece(q):
    @el(f"016g{q:02d}", f"Gold stripe fade step {q}", SP, "panel", role="a", mirror=True, z=1, opacity=round(q / _N16, 3))
    def _(k):
        for P in _gold_band(q):
            k.poly(P)


for _q in range(1, _N16):
    _gold_piece(_q)
