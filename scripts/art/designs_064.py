"""Design 64: carbon-black jersey under a grey yoke, with red frame lines, a red and dark red lower sweep and white
blades (reference "esport template/images/097_1004795366876798005.jpg", 905 x 1200 px).

Mirrored: the grey and red masks' flip IoU is highest (0.998, 0.989) about the image centre, x 452.5 px.
Units: x * 100/905, y * 125/1200. The "EPS BACKGROUND VECTOR" box (x 318-590, y 348-466 px) is left out: masked
while measuring, only the carbon base lies under it.

  colours   eroded flat medians: grey #a2a2a2, red #e52027, dark red #ab2e32, white #ffffff.
  shapes    nearest-colour (Lab) memberships per colour (scratchpad d064/prep.py): red is red + dark red, and runs on
            under the white blade where a 25 px closing of the red covers it (the white is drawn over it, so no seam);
            white pixels within 3 px of the black stay out (the blade's black-side edge is never red); dark red
            keeps only what survives a 7 px opening (red/black anti-alias rims read as dark red), takes its own rim
            where it meets the black, and also runs on under the white tip.
            Fitted with checks/fit_shapes_d064.py (= fit_shapes_d063 plus a precomputed-membership layer): straight
            sides exact, a gently bending side one cubic when within 2.5 px, split only where it turns over 8 deg.
            ref_data/d064.json. At drawing time blunted corners are made sharp and short near-straight end caps become
            lines (as design 63), and a short jog between two sides running the same way closes at its middle;
            border vertices run on 1 unit past the panel edge. Colour-class IoU at 800 x 1000 (box excluded): grey
            0.972, red + dark red 0.930, white 0.840, carbon 0.981 (dark red alone 0.55: the reference's red rims
            count as dark red there).
  texture   my own carbon weave in three tiles, generated from measured numbers (not the reference's marks):
              pins   vertical pinstripes, pitch 3.1475 px (0.3478 units; 2-D FFT and a phase fit over the plain black
                     at x 230-550, y 480-800 px), centres 0.28 pitch right of the panel centre; the period-folded
                     column profile peaks at 34 and falls to 3, so: base #030303, stripes #262626, 0.45 pitch wide.
              twill  fine diagonal dark lines over the stripes (the weave): 2-D FFT peak 7.66 px at -48 deg, i.e.
                     0.792 and -0.930 cycles per unit; a 6.4-unit tile carries (5, -6) cycles.
              weave  dark slanted bars, one per cell of the measured weave lattice (see _WT below): three nested
                     sizes (11.5 x 4.0 units, +-2.5 long and +-0.8 across; the 30 % level bar is 9.8 x 4.3, the
                     soft rim runs on along the chain direction (115, 108) px) in black at 0.12 each, so the bars have the reference's soft edges.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import TX, T, pat

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d064.json")) as _f:
    _D = json.load(_f)

_C64 = ["#030303", "#e52027", "#a2a2a2", "#ffffff"]


def _bez(s, step=0.25):
    p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
    n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3


_LO, _HI = np.array([0.0, 0.0]), np.array([100.0, 125.0])


def _on_border(p, e=0.35):
    return (p[0] < _LO[0] + e) or (p[0] > _HI[0] - e) or (p[1] < _LO[1] + e) or (p[1] > _HI[1] - e)


def _bleed(P):
    """Vertices on the panel border run on 1 unit past it along their inner side's direction (design 61)."""
    P = P.copy()
    n = len(P)
    onb = np.array([_on_border(p) for p in P])
    Q = P.copy()
    for i in np.nonzero(onb)[0]:
        a, b = P[i - 1], P[(i + 1) % n]
        inner = [q for q, f in ((a, onb[i - 1]), (b, onb[(i + 1) % n])) if not f]
        p = P[i]
        if len(inner) == 1:
            d = p - inner[0]
            L = np.hypot(*d)
            if L > 1e-6:
                d = d / L
                ts = []
                for ax in (0, 1):
                    if abs(d[ax]) > 1e-6:
                        for lim in (_LO[ax] - 1, _HI[ax] + 1):
                            t = (lim - p[ax]) / d[ax]
                            if t > 0:
                                ts.append(t)
                t = min(ts) if ts else 0
                if t < 6:
                    Q[i] = p + d * t
                    continue
        q = p.copy()
        for ax in (0, 1):
            if p[ax] < _LO[ax] + 0.35:
                q[ax] = _LO[ax] - 1
            elif p[ax] > _HI[ax] - 0.35:
                q[ax] = _HI[ax] + 1
        Q[i] = q
    return Q


def _end_tangent(s, at_end):
    """Point and unit direction of a segment's line at one end (pointing along the segment)."""
    if s[0] == "L":
        a, b = np.array(s[1], float), np.array(s[2], float)
        d = b - a
        return (b if at_end else a), d / np.linalg.norm(d)
    p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
    d = (p3 - c2) if at_end else (c1 - p0)
    return (p3 if at_end else p0), d / (np.linalg.norm(d) + 1e-12)


def _sharpen(segs, short=1.0):
    """A blunted corner (a straight side under 1 unit, JPEG blur at a corner): dropped, its two neighbours run on
    along their own end directions to where they meet, so the corner is exact. Curve ends move with their control."""
    segs = [list(s) for s in segs]
    for i, s in enumerate(segs):  # a curve straight within 0.2 units, or a short one (an end cap under 3.5 units) within 0.5, is a line
        if s[0] == "C":
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            d = (p3 - p0) / np.linalg.norm(p3 - p0)
            off = max(abs(d[0] * (c - p0)[1] - d[1] * (c - p0)[0]) for c in (c1, c2)) * 0.75  # a cubic's bulge is 3/4 of its controls'
            if off < 0.2 or (off < 0.5 and np.linalg.norm(p3 - p0) < 3.5):
                segs[i] = ["L", s[1], s[4], s[5]]
    j = 0
    while j < len(segs) and len(segs) > 3:
        s = segs[j]
        n = len(segs)
        L = np.linalg.norm(np.array(s[-2], float) - np.array(s[1], float))
        if s[0] == "L" and L < short:
            A, B = segs[j - 1], segs[(j + 1) % n]
            pa, da = _end_tangent(A, True)
            pb, db = _end_tangent(B, False)
            M = np.array([da, -db]).T
            turn = np.degrees(np.arccos(np.clip(float(da @ db), -1, 1)))
            q = None
            if turn < 20:  # (d064) a jog between two sides running on the same way: they meet at its middle
                q = (pa + pb) / 2
            elif abs(np.linalg.det(M)) > 1e-6:
                t = np.linalg.solve(M, pb - pa)
                q = pa + t[0] * da
                lim = 3.0 if turn > 120 else 1.2  # a needle tip (sides turning back) runs on further to its point
                if not (t[0] > -0.2 and t[1] < 0.2 and np.linalg.norm(q - (pa + pb) / 2) < lim):
                    q = None
            if q is not None:
                    if A[0] == "L":
                        A[2] = q.tolist()
                    else:
                        A[3] = (np.array(A[3]) + q - pa).tolist(); A[4] = q.tolist()
                    if B[0] == "L":
                        B[1] = q.tolist()
                    else:
                        B[2] = (np.array(B[2]) + q - pb).tolist(); B[1] = q.tolist()
                    del segs[j]
                    continue
        j += 1
    return segs


def _ring(r):
    pts = []
    for s in _sharpen(r["segs"]):
        pts.extend([s[1]] if s[0] == "L" else _bez(s).tolist())
    return _bleed(np.array(pts, float))




def _area(P):
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


def _inside(p, P):
    x, y = p
    xs, ys = P[:, 0], P[:, 1]
    x2, y2 = np.roll(xs, -1), np.roll(ys, -1)
    c = ((ys > y) != (y2 > y)) & (x < (x2 - xs) * (y - ys) / (y2 - ys + 1e-12) + xs)
    return bool(np.count_nonzero(c) % 2)


def _keyhole(outer, holes):
    """One ring: each hole joined to the outline by a zero-width slit at their closest vertices (design 61)."""
    R = outer if _area(outer) > 0 else outer[::-1]
    for h in holes:
        h = h if _area(h) < 0 else h[::-1]
        d = np.hypot(R[:, None, 0] - h[None, :, 0], R[:, None, 1] - h[None, :, 1])
        i, j = np.unravel_index(np.argmin(d), d.shape)
        R = np.vstack([R[:i + 1], h[j:], h[:j + 1], R[i:]])
    return R


def _shapes(layer, min_area=0.0):
    regs = [r for r in _D[layer] if r["area"] >= min_area]
    outs = [_ring(r) for r in regs if not r["hole"]]
    holes = [_ring(r) for r in regs if r["hole"]]
    own = {i: [] for i in range(len(outs))}
    for h in holes:
        for i, o in enumerate(outs):
            if _inside(h[0], o):
                own[i].append(h)
                break
    return [_keyhole(o, own[i]) for i, o in enumerate(outs)]


def _draw(layer):
    def draw(k):
        for P in _shapes(layer):
            k.poly(P)
    return draw


_PP = 3.1475 * 100 / 905  # pinstripe pitch, units


def _clip_sq(P, lo=0.0, hi=100.0):
    """A convex polygon clipped to the tile square (Sutherland-Hodgman), so every mark lies inside its own tile
    once: copies never overlap (see-through tiles would double up)."""
    P = [np.array(p, float) for p in P]
    for ax, lim, keep_lo in ((0, lo, True), (0, hi, False), (1, lo, True), (1, hi, False)):
        out = []
        for i in range(len(P)):
            a, b = P[i - 1], P[i]
            ina = a[ax] >= lim if keep_lo else a[ax] <= lim
            inb = b[ax] >= lim if keep_lo else b[ax] <= lim
            if inb:
                if not ina:
                    out.append(a + (b - a) * (lim - a[ax]) / (b[ax] - a[ax]))
                out.append(b)
            elif ina:
                out.append(a + (b - a) * (lim - a[ax]) / (b[ax] - a[ax]))
        P = out
        if not P:
            return None
    return np.array(P) if len(P) >= 3 else None


def _put(k, P):
    Q = _clip_sq(P)
    if Q is not None and abs(0.5 * np.sum(Q[:, 0] * np.roll(Q[:, 1], -1) - np.roll(Q[:, 0], -1) * Q[:, 1])) > 1e-3:
        k.poly(Q)


@pat("d064-pins", "Carbon pinstripes (design 64)", TX, "carbon pinstripes vertical lines fine stripes esports", scale=round(10 * _PP / 100, 6))
def _():
    k = T()
    for i in range(10):
        c = (0.28 + i) * 10
        _put(k, [[c - 2.25, 0], [c + 2.25, 0], [c + 2.25, 100], [c - 2.25, 100]])
    return k


@pat("d064-twill", "Carbon twill lines (design 64)", TX, "carbon twill diagonal fine lines weave esports", scale=0.064)
def _():
    """Lines 5u - 6v = 100 n (five cycles across, six down a tile), 0.3 of the period wide."""
    k = T()
    a, b = 5.0, -6.0
    nrm = np.hypot(a, b)
    d = np.array([-b, a]) / nrm  # along the line
    nv = np.array([a, b]) / nrm  # across
    half = 0.15 * 100 / nrm
    for n in range(-7, 7):
        c = 100 * n
        p = nv * c / nrm  # the point of the line nearest the origin
        q0, q1 = p - d * 400, p + d * 400
        _put(k, [q0 + nv * half, q1 + nv * half, q1 - nv * half, q0 - nv * half])
    return k


# the weave: one dark bar per lattice cell (scratchpad d064/fold.py, bar2.py). The low-passed black field folded on its
# best lattice, a1 = (116, 3) px, a2 = (0, 105) px (fold contrast peak), averaged into one cell; its dark part (30 %
# level) is a bar 91.6 x 40.3 px, long axis 51.7 deg below the horizontal, centred at (46.5, 51) px in the cell.
# In units the cell is 12.818 x 10.9375: 6 columns x 7 rows make a square tile of 76.7 units (0.4 % stretch); the
# 3 px skew per column is dropped (a tile cannot carry it). Bar: 9.77 x 4.32 units at 50.1 deg, phase (6.41, 9.49)
# from the panel centre.
_WT = 76.7


def _weave(grow):
    """One bar per cell, grown by `grow` (the reference's bars are soft: three nested sizes stack into a soft edge)."""
    def draw():
        k = T()
        cw, ch = 100 / 6, 100 / 7
        s_ = 100 / _WT
        a = np.radians(50.1)
        d = np.array([np.cos(a), np.sin(a)]) * (11.5 + 2.5 * grow) * s_ / 2
        nrm = np.array([-np.sin(a), np.cos(a)]) * (4.0 + 0.8 * grow) * s_ / 2
        for i in range(-1, 8):
            for j in range(-1, 9):
                c = np.array([6.41 * s_ + i * cw, 9.49 * s_ + j * ch])
                _put(k, [c - d - nrm, c + d - nrm, c + d + nrm, c - d + nrm])
        return k
    return draw


_GROW = {"d064-weave-a": 1.0, "d064-weave-b": 0.0, "d064-weave-c": -1.0}
for _pid, _g in _GROW.items():
    pat(_pid, f"Carbon weave bars {_pid[-1]} (design 64)", TX, "carbon weave twill bars diagonal esports", scale=round(_WT / 100, 4))(_weave(_g))


el(64, "Carbon black with grey yoke and red frame", PA, "panel", colors=_C64, role="b", mirror=True, z=10,
   texture=[["es-tx-d064-pins", round(10 * _PP / 100, 6), 1.0, "#2a2a2a"],
            *[["es-tx-" + _p, round(_WT / 100, 4), 0.12, "#000000"] for _p in _GROW], ["es-tx-d064-twill", 0.064, 0.4, "#000000"]])(_draw("g"))
el("064b", "Red frame lines and lower sweep", PA, "panel", role="a", mirror=True, z=11)(_draw("r"))
el("064c", "Dark red sweep facets", PA, "panel", role="#ab2e32", mirror=True, z=12)(_draw("d"))
el("064d", "White blades", PA, "panel", role="l", mirror=True, z=13)(_draw("w"))
