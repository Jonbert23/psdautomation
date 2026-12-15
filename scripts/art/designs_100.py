"""Design 100: green jersey with a yellow V, cream line and hooked side frames over light-green crashing waves
(reference 161_710442910009236265.jpg, 736 x 1180 px; mirrored about the centre, x 368 px = 50 units).

Panel units X = x 100/736, Y = y 125/1180. The flat shapes were fitted with checks/fit_shapes.py (yellow and cream
layers, the "EPS-VECTOR BACKGROUND" box masked out; straight sides within 0.6 px) and rebuilt as exact lines:
  slope     every diagonal runs at dy/dx = 0.7052 in panel units (35.2 deg; mean of the fitted sides 0.7004-0.7064)
  V         yellow band between y = -0.105 + s x and y = 7.77 + s x; plain green below it to the cream line
            y = 10.04 + s x ... 12.10 + s x; then a strip of waves
  frame     the green side column (x < 11.21) with a hooked flag every 24.52 units: flag k is the parallelogram
            x 11.21-24.66 between y = A_k + s (x - 11.21) and 3.30 below it, A_k = 24.56 + 24.52 k (the first
            flag's top is the column's own top edge, y = 16.65 + s x, run to the side). The frame is two even
            outlines round that green shape: yellow 1.02 units wide next to the green, cream 1.06 outside it
            (widths averaged over the vertical and diagonal sides; mitred corners). The flag under the lettering box
            is the same flag repeated.
  colours   green #347928, waves #bfeba6, yellow #fdcd2b, cream #fdfce6 (medians of each colour class).
  waves     a texture, generated (seeded): my own crashing-wave tile -- fans of curved light lines curling into a
            crest, scalloped foam clouds with dark dots, long swell lines between -- matched to the reference's
            look: light strokes 5.6 px wide with 4 px dark gaps, dots ~5.5 px, about half of the area light, motifs
            ~150-200 px across (measured on the reference's wave field). Not traced from it.
"""
import numpy as np

from elements import *  # noqa: F401,F403
from patterns import NA, T, pat

_C100 = ["#347928", "#fdcd2b", "#fdfce6", "#fdfce6"]
_S = 0.7052
_XL, _XR, _FH, _A0, _P = 11.21, 24.66, 3.30, 24.56, 24.52
_WY, _WC = 1.02, 1.06


def _band(y0, y1, x0=-3.0, x1=50.0):
    """the strip between y = y0 + s x and y = y1 + s x, from x0 to the centre line"""
    return [(x0, y0 + _S * x0), (x1, y0 + _S * x1), (x1, y1 + _S * x1), (x0, y1 + _S * x0)]


def _green():
    """the side column with its hooked flags (clockwise in screen coordinates)"""
    P = [(-3.0, 16.65 - 3.0 * _S), (_XR, 16.65 + _S * _XR)]
    k = 0
    while True:
        a = _A0 + _P * k
        if k > 0:
            P += [(_XL, a), (_XR, a + _S * (_XR - _XL))]
        P += [(_XR, a + _FH + _S * (_XR - _XL)), (_XL, a + _FH)]
        k += 1
        if _A0 + _P * k > 131:
            break
    P += [(_XL, 132.0), (-3.0, 132.0)]
    return np.array(P, float)


def _area(V):
    return 0.5 * np.sum(V[:, 0] * np.roll(V[:, 1], -1) - np.roll(V[:, 0], -1) * V[:, 1])


def _grow(V, d):
    """the polygon grown outward by d with mitred corners"""
    V = np.asarray(V, float)
    sgn = 1 if _area(V) > 0 else -1
    n = len(V)
    R = []
    for i in range(n):
        p0, q0 = V[i - 1], V[i]
        p1, q1 = V[i], V[(i + 1) % n]
        u0 = (q0 - p0) / np.linalg.norm(q0 - p0)
        u1 = (q1 - p1) / np.linalg.norm(q1 - p1)
        # outward normal: for a polygon with positive area (y down = clockwise on screen) it is (u_y, -u_x)
        n0 = sgn * np.array([u0[1], -u0[0]])
        n1 = sgn * np.array([u1[1], -u1[0]])
        a0, a1 = p0 + d * n0, p1 + d * n1
        M = np.array([u0, -u1]).T
        if abs(np.linalg.det(M)) < 1e-9:
            R.append(p1 + d * n1)
            continue
        t = np.linalg.solve(M, a1 - a0)
        R.append(a0 + t[0] * u0)
    return np.array(R)


def _check_grow():
    g = _green()
    a = _grow(g, 1.0)
    # the grown outline must lie outside the green: its area is larger
    assert abs(_area(a)) > abs(_area(g)), "offset went the wrong way"


_check_grow()


# ───────── the wave texture (generated) ─────────
_TW, _TH = 300.0, 386.0  # tile size in reference px (40.8 x 40.9 panel units)
_LW, _GAP, _DOT = 5.6, 4.0, 3.6


def _tp(P):
    P = np.asarray(P, float)
    return np.c_[P[:, 0] * 100 / _TW, P[:, 1] * 100 / _TH]


def _stroke(C, w):
    """an even band (px) along a polyline, round-ish ends"""
    C = np.asarray(C, float)
    d = np.gradient(C, axis=0)
    d /= np.hypot(*d.T)[:, None] + 1e-12
    n = np.c_[-d[:, 1], d[:, 0]]
    h = w / 2
    t = np.linspace(0, 1, len(C))
    taper = np.clip(np.minimum(t, 1 - t) * len(C) / 3.0, 0.35, 1.0)
    return np.vstack([C + n * (h * taper)[:, None], (C - n * (h * taper)[:, None])[::-1]])


def _disc(c, r, n=28):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.c_[c[0] + r * np.cos(t), c[1] + r * np.sin(t)]


def _wave(k, c, R, face, rng):
    """one crashing wave centred at c (px): a fan of concentric light lines curling over, a foam cloud on its
    crest (scalloped discs with dark dots)"""
    cx, cy = c
    for i in range(9):
        r = R - i * (_LW + _GAP)
        if r < 7:
            break
        t0 = np.radians(_T0 - 6 * i)
        t1 = np.radians(_T1 + 9 * i)
        t = np.linspace(t0, t1, 70)
        C = np.c_[cx + face * r * np.cos(t), cy + r * np.sin(t)]
        k.add('fan', _tp(_stroke(C, _LW)))
    # the foam: a cloud along the crest, from behind the top of the fan to past its front
    m = 9
    xs = np.linspace(-0.55 * R, 1.05 * R, m)
    blobs = []
    for j, x in enumerate(xs):
        y = -R - 2 + 0.18 * R * np.sin(np.pi * j / (m - 1)) * -1 + 0.25 * R * (j / (m - 1)) ** 2
        rr = ((0.30 if j % 2 else 0.21) + 0.05 * rng.random()) * R
        p = (cx + face * x, cy + y)
        blobs.append((p, rr))
    for p, rr in blobs:
        k.add('halo', _tp(_disc(p, rr + _GAP, 40)))
    for p, rr in blobs:
        k.add('fan', _tp(_disc(p, rr, 40)))
    for p, rr in blobs[1:-1:2]:
        for _ in range(2):
            a = rng.random() * 2 * np.pi
            q = (p[0] + 0.45 * rr * np.cos(a), p[1] + 0.45 * rr * np.sin(a))
            k.add('dot', _tp(_disc(q, _DOT, 24)))


_T0, _T1 = 115, 290  # the fan's outer line runs from below-behind, over the top, to the crest (deg, y down)


def _halo(k, c, R, face):
    """dark room behind a wave's fan (a pie over the fan's sweep) so its lines stand clear of the swell lines"""
    t = np.radians(np.linspace(_T0 - 4, _T1 + 4, 60))
    rr = R + _GAP + _LW / 2
    P = np.vstack([[c], np.c_[c[0] + face * rr * np.cos(t), c[1] + rr * np.sin(t)]])
    k.add('halo', _tp(P))


_WAVES = [((70, 95), 70, 1), ((228, 160), 62, -1), ((82, 285), 64, -1), ((236, 355), 70, 1), ((150, 230), 40, 1)]


class _Rec:
    """collects the repeat's marks (tile units) by layer: swell lines, dark halos, fans and foam, dark dots"""

    def __init__(self):
        self.ops = []

    def add(self, layer, P):
        self.ops.append((layer, np.asarray(P, float)))


def _tile_ops():
    k = _Rec()
    rng = np.random.default_rng(100)
    # swell lines: long gentle curves across the tile, 3.4 px lines every ~9.6 px
    _NS = int(round(_TH / (_LW + _GAP)))
    for j in range(_NS):
        y = j * _TH / _NS
        x = np.linspace(-20, _TW + 20, 90)
        C = np.c_[x, y + 9 * np.sin(2 * np.pi * x / _TW + 0.12 * j)]
        k.add('swell', _tp(_stroke(C, _LW * 0.6)))
    for c, R, f in _WAVES:
        _halo(k, c, R, f)
        _wave(k, c, R, f, rng)
    return k.ops


_TS = 0.408  # one repeat = 40.8 panel units square (300 x 386 reference px)


_OPS = _tile_ops()


def _tile(name):
    """one layer of the repeat as a seamless tile of plain polygons (no cut-outs, so the cells join cleanly)"""
    def draw():
        k = T()
        for lay, P in _OPS:
            if lay == name:
                k.poly(P)
        return k
    return draw


# the wave field as four stacked tiles, each mark one clean polygon: swell lines, the dark room round the fans and
# foam, the fans and foam clouds, the dark dots in the foam
for _n, _lab in (("swell", "swell lines"), ("halo", "dark room round the waves"), ("fan", "wave fans and foam"),
                 ("dot", "dots in the foam")):
    pat(f"d100-{_n}", f"Crashing waves: {_lab}", NA, "waves ocean japanese crashing foam swirl organic esports",
        scale=_TS)(_tile(_n))

_TEX = [["es-tx-d100-swell", _TS, 1.0, "#bfeba6"], ["es-tx-d100-halo", _TS, 1.0, "#347928"],
        ["es-tx-d100-fan", _TS, 1.0, "#bfeba6"], ["es-tx-d100-dot", _TS, 1.0, "#347928"]]


# ───────── the pieces (left half; the app mirrors them) ─────────
@el(100, "Green V frame over light green waves", PA, "panel", colors=_C100, role="a", z=3, mirror=True,
    texture=_TEX)
def _(k):
    k.poly(_band(-0.105, 7.77))  # the yellow V


@el("100g", "Plain green under the V and side column", PA, "panel", role="m", z=2, mirror=True)
def _(k):
    k.poly(_band(7.70, 10.10))
    k.poly(_green())


@el("100c", "Cream V line", PA, "panel", role="b", z=3, mirror=True)
def _(k):
    k.poly(_band(10.04, 12.10))


@el("100f", "Cream outer frame line", PA, "panel", role="b", z=0, mirror=True)
def _(k):
    k.poly(_grow(_green(), _WY + _WC))


@el("100y", "Yellow inner frame line", PA, "panel", role="a", z=1, mirror=True)
def _(k):
    k.poly(_grow(_green(), _WY))
