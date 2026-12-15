"""Design 44: golden-yellow jersey with black corner blades and hook needles, light-yellow gradient side wedges and a
striped isometric cube pattern rising from the hem, worn with light scratches (reference
"esport template/images/061_658651514289303922.jpg", 905 x 1200 px).

The blades, needles, wedges and scratches are mirrored about x 452.5 px (flip difference least at zero shift); the
cube pattern is not mirror-symmetric in the reference and is drawn whole (mirror=False). The "EPS BACKGROUND VECTOR"
box is masked out and not drawn. Numbers are measured on the reference's pixels (continuous coordinates), panel
units by x * 100/905, y * 125/1200. Scratch scripts: scratchpad d044/ (black.py, panelfit2.py, grid*.py, stripe2.py,
model.py, cells4.py, prep.py).

  colours   base #fac113 (median of the plain areas), stripes #ffef05 (median of the bright stripe pixels), black
            #000000.
  black     checks/fit_shapes.py (straight sides, worst 0.6 px), then each long side re-fitted as one line through
            its fitted vertices (the hook needle's sides, the lower blade's top edge) and the corners put where the
            lines meet; the blade side hidden under the logo box continues straight to its tip (the two fitted
            pieces either side lie on one line within 0.02 units).
  wedges    a smoothness mask (G std over 7 px < 4) of the side panels, each side a robust straight-line fit
            through the mask edge (rms 0.3-0.9 px; scratches dropped as outliers): the main wedge and two thin
            slivers below it. Their shading is one colour plane over all three (rms R 1.1, G 2.2, B 1.7 levels):
            R -0.0049x - 0.0111y + 259.70, G -0.0487x - 0.0904y + 277.95, B 0.0189x + 0.0375y - 15.09 (px),
            drawn as bands 2.6 G-levels apart, each band the colour of the plane at its middle.
  cubes     tumbling-block rhombi on a triangular grid: vertical lines x = 452.5 + 115.96 i (the stripe pitch
            16.565 px x 7, coherent Fourier fit over 14 cells), lines at 29.85 deg (the stripes measure 29.8 and
            150.05 deg; the region-edge fit gives 30.4 within 0.2) y + t x = 83.79 + 133.09 j and y - t x =
            cN + 133.09 k, concurrent (the grid offset maximises the class agreement, 94 %). Each triangle's stripe
            direction is the one whose Fourier amplitude at that pitch is strongest inside it (cells hidden by the
            black or the logo take a confident neighbour's). Stripes: 7 per rhombus, 48.3 % bright (folded profiles at the
            mid level), set 1.04 / 0.95 / 1.19 px off centre (vertical / falling / rising: the measured stripe-centre
            phases, the whole pattern sits about 1 px up-left of the grid).
            Fade (mean stripe lift over the plain base, rows of 20 px): 0.6 at y 420-590 px, 0.83 at 590-840, full
            below; drawn as those opacity steps (plus 0.3 for the triangles next to the logo box), each triangle by
            the height of its centre, so the steps run along rhombus edges.
  scratch   light scratches (254,226,9) over the base: 7 % cover in the plain zones, about 20 % in the top 80 px;
            directions spread evenly; lengths 0.9 / 1.5 / 2.9 / 5.2 / 18 units (25/50/75/90/99 %). Drawn as my own
            tapered streaks and small specks (seed 44), the stripe colour at 70 % (= the measured scratch colour),
            under the wedges and blades.
  fit       at 8 px/unit (logo box left out): black IoU 0.98, stripes below y 87.5 units IoU 0.74 (8 px stripes, a
            px off costs much), wedge shading |dG| 2.1 levels.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d044.json")) as _f:
    _D = json.load(_f)
_SX, _SY = 100 / _D["W"], 125 / _D["H"]
_C44 = ["#fac113", "#000000", "#ffef05", "#000000"]
_GR = _D["grid"]


def _u(P):
    return np.asarray(P, float) * [_SX, _SY]


def _clip(P, n, c):
    """The part of convex polygon P where n.p <= c."""
    P = np.asarray(P, float)
    out = []
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = c - p @ n, c - q @ n
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out)


def _area(P):
    P = np.asarray(P, float)
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


# ── the cube pattern: stripes clipped to their triangles (reference px); each triangle takes the fade step of its
# centre's height, so the steps follow the rhombus edges and no stripe is cut across ──
_FADE_Y = [350.0, 430.0, 585.0, 605.0, 835.0, 865.0]
_FADE_A = [0.3, 0.6, 0.6, 0.83, 0.83, 1.0]
_STEPS = [0.3, 0.6, 0.83, 1.0]


def _stripes():
    s, D, ax = _GR["s"], _GR["D"], _GR["ax"]
    t = np.tan(np.radians(_GR["theta"]))
    out = {a: [] for a in _STEPS}
    for c in _D["cells"]:
        P = np.array(c["poly"], float)
        yc = P[:, 1].mean()
        if yc < 330:
            continue
        a = min(_STEPS, key=lambda v: abs(v - np.interp(yc, _FADE_Y, _FADE_A)))
        if c["cls"] == 1:
            n, c0, pitch = np.array([1.0, 0.0]), ax, s / 7
        elif c["cls"] == 2:
            n, c0, pitch = np.array([-t, 1.0]), _GR["cN"], D / 7
        else:
            n, c0, pitch = np.array([t, 1.0]), _GR["cP"], D / 7
        q = P @ n
        h = _GR["duty"] * pitch / 2
        for m in range(int(np.floor((q.min() - c0) / pitch)) - 1, int(np.ceil((q.max() - c0) / pitch)) + 1):
            mid = c0 + (m + 0.5) * pitch + _GR["shift"][str(c["cls"])]
            Q = _clip(_clip(P, n, mid + h), -n, -(mid - h))
            if len(Q) >= 3 and abs(_area(Q)) > 0.5:
                out[a].append(Q)
    return out


_STR = _stripes()


def _fade_piece(a):
    def draw(k):
        for Q in _STR[a]:
            k.poly(_u(Q))
    return draw


for _i, _a in enumerate(_STEPS):
    el(f"044p{_i}", "Striped cube pattern", PA, "panel", role="b", mirror=False, z=1 + _i, opacity=_a)(_fade_piece(_a))


# ── scratches (left half; the app mirrors them) ──
def _streak(c, ang, length, w):
    d = np.array([np.cos(ang), np.sin(ang)])
    n = np.array([-d[1], d[0]])
    a, b = c - d * length / 2, c + d * length / 2
    m1, m2 = a + (b - a) * 0.3, a + (b - a) * 0.6
    return np.array([a, m1 + n * w / 2, m2 + n * w * 0.4, b, m2 - n * w * 0.4, m1 - n * w / 2])


def _speck(r, c, rad):
    k = int(r.integers(5, 8))
    t = np.sort(r.uniform(0, 2 * np.pi, k))
    rr = rad * r.uniform(0.6, 1.3, k)
    return c + np.c_[rr * np.cos(t), rr * np.sin(t) * r.uniform(0.55, 1.0)]


def _cover(y):
    """Scratch cover by height (panel units): 15 % at the top (measured 17-22 %, partly fine dust), 7 % from y 12.5, 3 % on the pattern."""
    return np.interp(y, [0, 8.3, 12.5, 73, 85, 125], [0.15, 0.15, 0.07, 0.07, 0.03, 0.03])


def _hidden(c):
    """Under a blade or a wedge (they are drawn over the scratches)."""
    import cv2
    for P in _HIDE:
        if cv2.pointPolygonTest(P, (float(c[0]), float(c[1])), True) > 0.6:
            return True
    return False


def _scratches(k):
    global _HIDE
    _HIDE = [np.asarray(P, np.float32).reshape(-1, 1, 2) for P in _D["black"]] + \
            [_u(P).astype(np.float32).reshape(-1, 1, 2) for P in _D["panels"].values()]
    r = np.random.default_rng(44)
    q = np.array([0.5, 0.9, 1.5, 2.9, 5.2, 18.0, 24.0])
    p = np.array([0.0, 0.25, 0.5, 0.75, 0.9, 0.99, 1.0])
    for y0 in np.arange(0, 125, 5.0):
        area = 50 * 5.0
        target = _cover(y0 + 2.5) * area
        got = 0.0
        while got < target:
            c = np.array([r.uniform(-1, 50), r.uniform(y0, y0 + 5)])
            hid = _hidden(c)
            if r.random() < 0.5:
                L, w = np.interp(r.random(), p, q), r.uniform(0.14, 0.26)
                P = _streak(c, r.uniform(0, np.pi), L, w)
                got += L * w * 0.45
            else:
                P = _speck(r, c, np.exp(r.uniform(np.log(0.18), np.log(0.5))))
                got += abs(_area(P))
            if hid:
                continue
            P[:, 0] = np.minimum(P[:, 0], 50.0)
            k.poly(P)


el("044s", "Light scratches", BL, "panel", role="b", mirror=True, z=5, opacity=0.7)(_scratches)


# ── gradient wedges: bands 3.5 G-levels apart, each the plane's colour at its middle ──
_PL = np.array(_D["plane"], float)
_WEDGES = [np.array(P, float) for P in _D["panels"].values()]


def _hex(c):
    return "#%02x%02x%02x" % tuple(np.clip(np.round(c), 0, 255).astype(int))


def _wedge_bands(step=2.6):
    g = _PL[1, :2]
    allp = np.vstack(_WEDGES)
    G = allp @ g + _PL[1, 2]
    lo, hi = G.min(), G.max()
    n = int(np.ceil((hi - lo) / step))
    edges = lo + step * np.arange(n + 1)
    c0 = allp.mean(0)
    for i in range(n):
        gm = (edges[i] + min(edges[i + 1], hi)) / 2
        pt = c0 + g * (gm - (g @ c0 + _PL[1, 2])) / (g @ g)
        col = _PL[:, :2] @ pt + _PL[:, 2]

        def draw(k, i=i):
            for W in _WEDGES:
                Q = W if i == 0 else _clip(W, -g, _PL[1, 2] - edges[i])   # where G >= this band's floor
                if len(Q) >= 3 and abs(_area(Q)) > 0.5:
                    k.poly(_u(Q))
        el(f"044w{i:02d}", "Light yellow gradient wedges", PA, "panel", role=_hex(col), mirror=True, z=10 + i)(draw)


_wedge_bands()


@el(44, "Gold cubes with black blades and yellow wedges", BL, "panel", colors=_C44, role="a", mirror=True, z=60,
    texture=["none", 0, 0])
def _(k):
    for P in _D["black"]:
        k.poly(P)
