"""Designs 1-10 from the reference list (Downloads/esport template/esport-template-links.csv), one at a time.

Method (the one that worked for 203 and 204): measure, then rebuild as clean geometry.
  shapes   checks/fit_shapes.py: each flat-colour region's edge is fitted with exact straight lines that meet at
           sharp corners, or cubic Bezier curves where the edge really bends (max fit error 0.8 px of the
           reference = 0.18 units); needle tips are put where their two sides meet. Logos and lettering are masked
           out and never measured. The fitted numbers are in ref_data/dNNN.json.
  patterns measured on the reference's navy (repeat by Fourier fit, lattice by correlation), then drawn as exact
           geometry: nothing of the reference's pixels goes into the art.
"""
import json
import os

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")


def _regions(design, layer, pick=None):
    with open(os.path.join(_DATA, f"d{design:03d}.json")) as f:
        regs = json.load(f)[layer]
    return [r for i, r in enumerate(regs) if pick is None or i in pick]


def _outline(r):
    """A fitted region as one closed outline: straight sides exactly, curves sampled finely (0.25 units)."""
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / 0.25)))
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
    return np.array(pts)


def _draw(k, regs):
    for r in regs:
        if not r["hole"]:
            k.poly(_outline(r))


# ───────── 2: white honeycomb body inside steel-blue and light-blue side blades ─────────
# Reference image #38 from the user (1200 x 1724 px). Mirrored about the centre (measured on the left half; the
# watermark text is closed over, logos and lettering are masked out and never measured).
#   steel blue #3b72a1  4 regions: the top yoke with its arc, the big side blade, two lower spikes
#   light blue #b9dbf5  2 regions          black #0c0d0f  2 needle lines
#   base: white #ffffff, three textures (bottom to top):
#     bands     #f2f2f2, ten per 247.5 px repeat (20.625 units), centres 24.75 px apart, widths swelling
#               2.2 -> 18.6 -> 3.1 px; the same at every height (column profiles in six height bands)
#     honeycomb white lines 0.24 units over everything: they cut the grey bands into broken lines
#               (pitch 38.69 px = 3.22 units, pointy-top, lattice fit correlation 0.92)
#     honeycomb dark lines #8c969a, 0.15 units: strongest at y 700 px (50.75 units), fading linearly to nothing
#               about 750 px above and below (line grey level 162 at y 600, 230 at y 100, 235 at y 1300)
_C2 = ["#ffffff", "#3b72a1", "#b9dbf5", "#0d0e10"]


@el(2, "Steel blue yoke and side blades", BL, "panel", colors=_C2, mirror=True, z=1,
    texture=[["es-tx-swell-bands", 0.20625, 1.0, "#f2f2f2"],
             ["es-tx-honeycomb", 0.2257, 1.0, "#ffffff"],
             ["es-tx-honeycomb-fine", 0.2257, 1.0, "#8c969a", 50.75, 2]])
def _(k):
    _draw(k, _regions(2, "blue"))


@el("002b", "Light blue blade inlays", BL, "panel", role="b", mirror=True, z=2)
def _(k):
    _draw(k, _regions(2, "lightblue"))


@el("002c", "Black needle lines", SK, "panel", role="l", mirror=True, z=3)
def _(k):
    _draw(k, _regions(2, "black"))


# ───────── 3: navy and gold pointed arch over a royal eight-point star lattice ─────────
# Reference image #39 from the user (431 x 626 px), mirrored about x 215.5. Lettering and the logo are not drawn.
# Every number below is a measurement of the reference, in its pixels (converted to panel units by _p3):
#   arch       pointed: each side a circle centred on the far side of the axis, (236.62, 334.59) r 291.94
#              (fit rms 0.26 px over 300 edge points), gold line 3.12 px wide; apex on the axis at y 43.4
#   gold line  x 115.72-122.14 from the arch to the hem; a 1 px dark edge on its right
#   dark panel inside the arch left of the gold line, down to the left edge; its lower edge y = 0.7394 x + 215.9
#              (parallel to the frame), then down at x 82.65
#   frame      gold, y = 0.7394 x + 226.91 .. 233.25 (the same slope as the hatching), mitred into x 68.84-73.97,
#              solid to y 340 then 13 stripes 4.835 px apart thinning 4.37 -> 0.29 px (on dark, 1.2 px dark edge)
#   columns    gold x 0-21.47 and 28.73-55.48, dark edges to 23.6 and from 27.8 to 57.6; one field of stripes
#              y = 324.60 + 0.7394 x + 7.4411 k thickening 0.58 + 0.60 k px, solid from k 11 down
#   colours    navy #001c41 (also the lattice lines), royal cells #052854, dark #011329, gold #d99d34
#   lattice    101.1 px repeat across (23.46 units), centred on a star on the axis at the panel centre
_C3 = ["#001c41", "#d99d34", "#011329", "#f8f9f9"]
_AC, _AR, _AW = np.array([236.62, 334.59]), 291.94, 3.12
_SL = 0.7394


def _p3(P):
    return np.asarray(P, float) * [100 / 431, 125 / 626]


def _arch_y(x, r=_AR):
    return _AC[1] - np.sqrt(r ** 2 - (x - _AC[0]) ** 2)


def _arch(x0, x1, r=_AR, step=0.4):
    xs = np.linspace(x0, x1, max(2, int(abs(x1 - x0) / step) + 1))
    return np.c_[xs, _arch_y(xs, r)]


def _stripe(yc, t, x0, x1):
    """A gold stripe of the hatching: centre line y = yc + slope x, t px thick (measured down a column)."""
    return [[x0, yc + _SL * x0 - t / 2], [x1, yc + _SL * x1 - t / 2], [x1, yc + _SL * x1 + t / 2], [x0, yc + _SL * x0 + t / 2]]


@el(3, "Navy surround outside the arch", BL, "panel", colors=_C3, role="m", mirror=True, z=1,
    texture=["es-tx-star-lattice", 0.2346, 1.0, "#052854"])
def _(k):
    k.poly(_p3([[-2, -2], [215.5, -2]] + _arch(215.5, 118.93).tolist() + [[118.93, 628], [-2, 628]]))


@el("003b", "Dark arch panel and hatching ground", BL, "panel", role="b", mirror=True, z=2)
def _(k):
    k.poly(_p3(_arch(123.2, -2).tolist() + [[-2, _SL * -2 + 215.9], [82.65, _SL * 82.65 + 215.9], [82.65, 628], [123.2, 628]]))
    e = 1.2 / np.cos(np.arctan(_SL))  # the frame's 1.2 px dark edge, measured down a column
    k.poly(_p3([[-2, _SL * -2 + 226.91 - e], [75.2, _SL * 75.2 + 226.91 - e], [75.2, 403], [67.6, 403],
                [67.6, _SL * 67.6 + 233.25 + e], [-2, _SL * -2 + 233.25 + e]]))
    for x0, x1 in ((-2, 23.6), (27.8, 57.6)):
        k.poly(_p3([[x0, 321.1 + _SL * x0], [x1, 321.1 + _SL * x1], [x1, 628], [x0, 628]]))


@el("003c", "Gold arch, line, frame and hatched columns", BL, "panel", role="a", mirror=True, z=3)
def _(k):
    h = _AW / 2
    k.poly(_p3(_arch(-2, 215.5, _AR + h).tolist() + _arch(215.5, -2, _AR - h).tolist()))
    k.poly(_p3([[115.72, _arch_y(115.72) - 2], [122.14, _arch_y(122.14) - 2], [122.14, 628], [115.72, 628]]))
    # frame: the diagonal mitred into the upright, solid down to the first stripe, then thinning stripes
    kk = np.arange(-3, 10)
    yc, t = 355.291 + 4.8353 * kk - _SL * 70, 3.435 - 0.3144 * kk
    yb = lambda x: yc[0] + _SL * x - t[0] / 2  # noqa: E731
    k.poly(_p3([[-2, _SL * -2 + 226.91], [73.97, _SL * 73.97 + 226.91], [73.97, yb(73.97)], [68.84, yb(68.84)],
                [68.84, _SL * 68.84 + 233.25], [-2, _SL * -2 + 233.25]]))
    for c, w in zip(yc, t):
        k.poly(_p3(_stripe(c, w, 68.84, 73.97)))
    # columns: one stripe field thickening downwards, solid from stripe 11
    for x0, x1 in ((-2, 21.47), (28.73, 55.48)):
        for j in range(11):
            k.poly(_p3(_stripe(324.60 + 7.4411 * j, 0.583 + 0.5985 * j, x0, x1)))
        c, w = 324.60 + 7.4411 * 11, 0.583 + 0.5985 * 11
        k.poly(_p3([[x0, c + _SL * x0 - w / 2], [x1, c + _SL * x1 - w / 2], [x1, 628], [x0, 628]]))


# ───────── 4: brown flowing swirls with tan shadows on pinstriped cream, line-art ornaments down the centre ─────────
# Reference image #40 from the user (436 x 626 px), mirrored about the centre. The thin black jersey outline drawn
# over it is a mock-up guide, not art: it was found on the image and filled across from both sides before measuring.
#   brown #5a1e10 (its dark edges #280b01 counted in): 23 regions with their hairlines and tails; each edge is first
#           averaged along its own length (sigma 2 px; 6 px in the left border strip, which was rebuilt along the
#           flow where the guide line cut it), then fitted with smooth Bezier runs only, within 0.6 px
#   tan #c7b492: a drop shadow, the brown moved straight down 7 px (1.40 units): best of every shift (-6..6, 0..16) px,
#           it explains the tan at Dice 0.85
#   ground  cream #ebe2be with light #faf1d0 pinstripes (5.133 px repeat, 2.0 px wide); where the stripes stop they
#           leave plain cream "ghost" swirls: 19 regions, fitted on the stripe-presence map (1.0 px)
#   ornaments  four, 150.29 px apart (the first half hidden by the neck), each three overlapping diamonds in a
#           zigzag outline, a V and six bars: lines at exactly 45 degrees in panel units (measured 44.3 / 135.7),
#           stroke 0.40 units; sizes from the axis line positions, then tuned to the 3 ornaments averaged (IoU 0.86)
_C4 = ["#ebe2be", "#5a1e10", "#c7b492", "#280b01"]
_SH4 = 7 * 125 / 626
_O4_TOPS = [29.75, 180.04, 330.32, 480.61]  # ornament tops, reference px

_HM = 114.67 * 125 / 626          # ornament height (units)
_O4_D = [(2.906, 1.806), (5.048, 1.807), (7.190, 1.862)]   # inner diamonds: centre y, half size (45 deg lines)
_O4_DELTA = 1.25                    # the outer zigzag stands this far outside the diamonds (along the axis)
_O4_BARS = [0.54, 1.32, 2.19]        # inner vertical bars, |x| (row profiles in px and on the averaged grid)
_O4_XO = 3.05                        # the outer frame uprights, |x|
_O4_W = 0.40                         # stroke width


def _o4_meet(p0, d0, p1, d1):
    A = np.array([d0, -d1]).T
    t = np.linalg.solve(A, p1 - p0)
    return p0 + t[0] * d0


def _o4_ring(P, w=_O4_W):
    """A closed outline as one quad per side, with mitred corners: no holes needed."""
    P = np.asarray(P, float)
    n = len(P)
    if 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]) < 0:
        P = P[::-1]
    out, inn = [], []
    for i in range(n):
        a, b, c = P[i - 1], P[i], P[(i + 1) % n]
        d0, d1 = (b - a) / np.linalg.norm(b - a), (c - b) / np.linalg.norm(c - b)
        n0, n1 = np.array([d0[1], -d0[0]]), np.array([d1[1], -d1[0]])
        out.append(_o4_meet(a + n0 * w / 2, d0, b + n1 * w / 2, d1))
        inn.append(_o4_meet(a - n0 * w / 2, d0, b - n1 * w / 2, d1))
    return [[out[i], out[(i + 1) % n], inn[(i + 1) % n], inn[i]] for i in range(n)]


def _o4_path(P, w=_O4_W):
    """An open polyline: quads with mitred inner joints and square-cut ends."""
    P = np.asarray(P, float)
    quads = []
    n = len(P)
    def offs(i, s):
        if i == 0 or i == n - 1:
            d = P[1] - P[0] if i == 0 else P[-1] - P[-2]
            d = d / np.linalg.norm(d)
            return P[i] + s * np.array([d[1], -d[0]]) * w / 2
        a, b, c = P[i - 1], P[i], P[i + 1]
        d0, d1 = (b - a) / np.linalg.norm(b - a), (c - b) / np.linalg.norm(c - b)
        n0, n1 = np.array([d0[1], -d0[0]]), np.array([d1[1], -d1[0]])
        return _o4_meet(a + s * n0 * w / 2, d0, b + s * n1 * w / 2, d1)
    for i in range(n - 1):
        quads.append([offs(i, 1), offs(i + 1, 1), offs(i + 1, -1), offs(i, -1)])
    return quads


def _o4_diamond(c, h):
    return [[0, c - h], [h, c], [0, c + h], [-h, c]]


def _o4_ornament():
    """Every polygon of one ornament (top half drawn, bottom half its mirror image)."""
    half = []
    for c, h in _O4_D:
        half += _o4_ring(_o4_diamond(c, h))
    # outer zigzag: the outline of the diamonds grown by _O4_DELTA, down to the frame uprights
    H = [h + _O4_DELTA for _, h in _O4_D]
    left = [[0, _O4_D[0][0] - H[0]]]
    for i in range(3):
        c, hh = _O4_D[i][0], H[i]
        if i < 2:
            left.append([-hh, c])
            cn, hn = _O4_D[i + 1][0], H[i + 1]
            # notch: lower edge of this grown diamond meets the upper edge of the next one
            x = -(hh + hn - (cn - c)) / 2
            left.append([x, c + (hh + x)])
        else:
            left.append([-_O4_XO, c - (hh - _O4_XO)])   # its upper edge reaches the upright
    cV = _O4_D[2][0] + H[2]                          # the grown last diamond's lower point: the V over the bars
    yV = lambda x: cV - abs(x)  # noqa: E731
    left_full = left + [[-_O4_XO, _HM - left[-1][1]]] + [[p[0], _HM - p[1]] for p in left[::-1][:-1]][1:]
    outline = left_full + [[0, _HM - left[0][1]]] + [[-p[0], p[1]] for p in left_full[::-1]][:-1]
    out = _o4_ring(outline)
    half += _o4_path([[-_O4_XO, yV(_O4_XO)], [0, cV], [_O4_XO, yV(_O4_XO)]])
    for x in _O4_BARS:
        for s in (-1, 1):
            X = s * x
            # a bar runs between the two V strokes' centre lines
            out.append([[X - _O4_W / 2, yV(X - _O4_W / 2)], [X + _O4_W / 2, yV(X + _O4_W / 2)], [X + _O4_W / 2, _HM - yV(X + _O4_W / 2)], [X - _O4_W / 2, _HM - yV(X - _O4_W / 2)]])
    mirrored = [[[p[0], _HM - p[1]] for p in q] for q in half]
    return [np.asarray(q, float) for q in out + half + mirrored]


@el(4, "Plain cream ghost swirls", BL, "panel", colors=_C4, role="m", mirror=True, z=0,
    texture=["es-tx-pinstripes-fine", 0.09418, 1.0, "#faf1d0"])
def _(k):
    _draw(k, _regions(4, "ghost"))


@el("004o", "Line-art ornaments down the centre", SK, "panel", role="a", mirror=False, z=1)
def _(k):
    for t in _O4_TOPS:
        for q in _o4_ornament():
            k.poly(q + [50, t * 125 / 626])


@el("004b", "Tan swirl shadows", BL, "panel", role="b", mirror=True, z=2)
def _(k):
    for r in _regions(4, "brown"):
        if not r["hole"]:
            k.poly(_outline(r) + [0, _SH4])


@el("004a", "Brown flowing swirls", BL, "panel", role="a", mirror=True, z=3)
def _(k):
    _draw(k, _regions(4, "brown"))
