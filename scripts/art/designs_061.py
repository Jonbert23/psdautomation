"""Design 61: gold and white lightning shards up the right side of a charcoal hex body
(reference "esport template/images/091_969470257295313516.jpg", 436 x 626 px). Asymmetric (mirror=False).

Pixels map to panel units by x*100/436, y*125/626. Scratch scripts: scratchpad d061/ (prep.py, label.py,
unions.py, stripes.py, tex.py).
  prep      the jersey mock-up outline (a 1-2 px light line: white top-hat > 35, long components, shoulder line
            and right side column x 423 px picked out) is filled from its neighbours before measuring; the crest,
            "LOGO CLUB" and "SPONSOR" boxes are masked and never measured (shapes run on under them).
  colours   medians of eroded flat areas: base #343434 (52), white #fefefe, light grey #999999 (153), dark gold
            #a67d3b, light gold #fdeb9c. The grey shards are see-through (hex and pinstripes show through):
            78 and 95 over the base 52, i.e. white at 0.128, then a second white at 0.096 over it.
  shapes    nearest-colour labels on a 4x cubic upsample, thin anti-alias rims between unlike colours removed
            (opening 2.25 px for greys, 1.25 px for white and golds) and refilled from their neighbours; each
            layer is the union of its colour and all colours stacked above it (g1 < g2 < light grey < white <
            dark gold < light gold), so every fitted edge is a real colour edge and nothing leaves a gap. The
            unions were area-averaged back to 1x and fitted (checks/fit_shapes_d061.py = fit_shapes with a
            precomputed-membership layer): exact straight sides meeting at sharp corners, Beziers where an edge
            bends, every side within 0.6 px. Holes (enclosed base pockets) are joined to their outline by a
            zero-width slit so each piece stays one exact ring.
            Where the mock-up line or the lettering crossed a shape, the labels were refilled along the local
            edge direction (structure tensor), and across the hem line every colour edge is a straight line
            fitted to its crossings above and run through.
  see-through the grey shards are one tone (grunge and pinstripes inside them are texture, not shards): their
            edge is the blurred-lightness 66 level (glyphs left out of the blur), straight sides within 1.8 px.
  stripes   dark gold bands over the base on the right: angle 37.70 deg (normal), period 6.332 px, gold 3.75 px
            (Fourier fit + folded profile); each band starts 2 px inside the dark-gold strip at the field's
            edge (quintic x(y) through the gap starts, rms 1.1 px) and runs off the panel, or (the lower eight)
            to one fitted end line (rms 1.0 px). Polygons in ref_data/d061.json "stripes".
  texture   my own: hex outlines, pinstripes and grunge (see the patterns below).
  fit       (same nearest-colour + blurred-grey classifier on the reference and the render, lettering boxes
            left out) IoU: light gold 0.87, dark gold 0.86 (stripe field 0.60), white 0.87, grey shards 0.61,
            light grey facets 0.34 (thin). Not drawn: the second, slightly lighter shard tone, the light grunge
            inside the shards, and a few 1-2 px white needles beside "LOGO".
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import TX, T, pat

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d061.json")) as _f:
    _D = json.load(_f)

_C61 = ["#373737", "#fdeb9c", "#a67d3b", "#fefefe"]

# ───────── textures (my own drawings on the measured repeats) ─────────
# hex     pointy-top outlines, regular in the reference's pixels: 22.0 px across, rows 19.01 px (autocorrelation
#         peaks to 16 rows / 12 cells, sub-pixel), a cell centred 0.05 / 9.45 px right / below the panel centre
#         (218, 313 px), lines 1.6 px, 7.8 levels lighter than the ground (fit to the cell averaged over the whole
#         base). Tile: 3 cells x 4 rows = 66.0 x 76.04 px = 15.14 x 15.18 units, drawn at 15.16 (0.15 % off).
# pins    vertical pinstripes, period 4.371 px (1.0025 units; Fourier fit over the base), dark half 50 %, centred
#         0.45 of a period right of the panel centre, 3.8 levels darker (black at 0.07).
# grunge  my own seeded periodic noise clouds: big soft-edged dark clouds (7-20 units) with ragged edges covering
#         22 % of the ground (as measured: 22.4 % of the base under 46 after a 5 px median), 42 vs 55 levels
#         (black at 0.23); hex lines stay light over them (drawn above).
_HA, _HB, _HW = 22.0, 19.01, 1.6
_HOX, _HOY = 0.05, 9.45
_HT = 15.16


@pat("d061-hex", "Fine hex outlines (design 61)", TX, "honeycomb hex hexagon mesh lines esports", scale=_HT / 100)
def _():
    k = T()
    sx, sy = 100 / (3 * _HA), 100 / (4 * _HB)
    R = _HA / np.sqrt(3)
    e = 0.3 * _HW
    for r in range(-1, 6):
        yc = _HOY + r * _HB
        for i in range(-1, 5):
            xc = _HOX + i * _HA + (_HA / 2) * (r % 2)
            if not (0 <= xc < 3 * _HA - 1e-6 and 0 <= yc < 4 * _HB - 1e-6):
                continue
            V = {"t": (xc, yc - R), "ur": (xc + _HA / 2, yc - R / 2), "ul": (xc - _HA / 2, yc - R / 2), "ll": (xc - _HA / 2, yc + R / 2)}
            for p, q in ((V["ul"], V["t"]), (V["t"], V["ur"]), (V["ll"], V["ul"])):
                p, q = np.array(p), np.array(q)
                d = (q - p) / np.linalg.norm(q - p)
                nn = np.array([-d[1], d[0]]) * _HW / 2
                a, b = p - d * e, q + d * e
                k.poly(np.array([a + nn, b + nn, b - nn, a - nn]) * [sx, sy])
    return k


_PP = 4.371 * 100 / 436  # pinstripe period, units


@pat("d061-pins", "Fine pinstripes (design 61)", TX, "pinstripes vertical lines fine stripes esports", scale=round(10 * _PP / 100, 6))
def _():
    k = T()
    for i in range(10):
        c = (0.45 + i) * 10
        k.poly([[c - 2.5, -1], [c + 2.5, -1], [c + 2.5, 101], [c - 2.5, 101]])
    return k


def _grunge_field(n=400, seed=61):
    """A periodic noise field on the tile (integer frequencies only, so it wraps exactly): soft clouds plus finer
    ragged detail, normalised to unit spread."""
    r = np.random.default_rng(seed)
    y, x = np.mgrid[0:n, 0:n] / n
    f = np.zeros((n, n))
    for fr, amp, cnt in ((2, 1.0, 6), (3, 0.8, 8), (5, 0.5, 12), (12, 0.6, 40), (22, 0.6, 70), (36, 0.45, 100)):
        for _ in range(cnt):
            kx, ky = r.integers(-fr, fr + 1, 2)
            if kx == 0 and ky == 0:
                continue
            f += amp * np.cos(2 * np.pi * (kx * x + ky * y) + r.uniform(0, 2 * np.pi)) / np.sqrt(cnt)
    return (f - f.mean()) / f.std()


@pat("d061-grunge", "Dark grunge clouds (design 61)", TX, "grunge clouds stains distressed texture esports", scale=0.5)
def _():
    """Clouds where the field is above its 78th percentile (22 % cover); each closed cloud drawn once at its own
    place (it may run over the tile's edge; the neighbouring tiles supply the rest). Holes are left filled."""
    from skimage.measure import find_contours
    k = T()
    n = 400
    f = _grunge_field(n)
    t = np.quantile(f, 0.78)
    big = np.pad(np.tile(f, (3, 3)), 1, constant_values=f.min() - 1)
    for C in find_contours(big, t):
        P = (C[:, ::-1] - 1) / n * 100 - 100  # to tile units of the middle copy
        if not np.allclose(P[0], P[-1]):
            continue
        a = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
        c = P.mean(0)
        if not (0 <= c[0] < 100 and 0 <= c[1] < 100) or abs(a) < 0.15:
            continue
        k.poly(P[::2])
    return k


def _bez(s, step=0.25):
    p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
    n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3


def _area(P):
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


_LO, _HI = np.array([0.0, 0.0]), np.array([100.0, 125.0])


def _on_border(p, e=0.35):
    return (p[0] < _LO[0] + e) or (p[0] > _HI[0] - e) or (p[1] < _LO[1] + e) or (p[1] > _HI[1] - e)


def _bleed(P):
    """Vertices on the panel border run on 1 unit past it along their inner side's own direction, so no hairline of
    the base shows along the panel's edge."""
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
                # step on until 1 unit outside whichever border the vertex lies on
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
        q = p.copy()  # a panel corner (both neighbours on the border): out to the corner 1 unit past
        for ax in (0, 1):
            if p[ax] < _LO[ax] + 0.35:
                q[ax] = _LO[ax] - 1
            elif p[ax] > _HI[ax] - 0.35:
                q[ax] = _HI[ax] + 1
        Q[i] = q
    return Q


def _ring(r):
    pts = []
    for s in r["segs"]:
        pts.extend([s[1]] if s[0] == "L" else _bez(s).tolist())
    return _bleed(np.array(pts, float))


def _inside(p, P):
    x, y = p
    xs, ys = P[:, 0], P[:, 1]
    x2, y2 = np.roll(xs, -1), np.roll(ys, -1)
    c = ((ys > y) != (y2 > y)) & (x < (x2 - xs) * (y - ys) / (y2 - ys + 1e-12) + xs)
    return bool(np.count_nonzero(c) % 2)


def _keyhole(outer, holes):
    """One ring: each hole joined to the outline by a zero-width slit at their closest vertices."""
    R = outer if _area(outer) > 0 else outer[::-1]
    for h in holes:
        h = h if _area(h) < 0 else h[::-1]
        d = np.hypot(R[:, None, 0] - h[None, :, 0], R[:, None, 1] - h[None, :, 1])
        i, j = np.unravel_index(np.argmin(d), d.shape)
        R = np.vstack([R[:i + 1], h[j:], h[:j + 1], R[i:]])
    return R


def _shapes(layer):
    regs = _D[layer]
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


el(61, "Gold and white lightning on charcoal hex", SH, "panel", colors=_C61, role="#ffffff", mirror=False, z=1,
   opacity=0.167, texture=[["es-tx-d061-grunge", 0.5, 0.2, "#000000"], ["es-tx-d061-pins", round(10 * _PP / 100, 6), 0.1, "#000000"],
                           ["es-tx-d061-hex", _HT / 100, 0.04, "#ffffff"]])(_draw("g1"))
el("061c", "Light grey shard facets", SH, "panel", role="#999999", mirror=False, z=3)(_draw("lg"))
el("061d", "White lightning shards", SH, "panel", role="l", mirror=False, z=4)(_draw("w"))
el("061e", "Dark gold lightning", SH, "panel", role="b", mirror=False, z=5)(_draw("dg"))
el("061g", "Light gold lightning", SH, "panel", role="a", mirror=False, z=7)(_draw("lgold"))


@el("061f", "Dark gold stripe field", SH, "panel", role="b", mirror=False, z=6)
def _(k):
    for P in _D["stripes"]:
        k.poly(P)
