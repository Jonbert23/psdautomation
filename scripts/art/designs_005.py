"""Design 5: cream jersey with interlocking-triangle repeat, teal side sweeps and teal shoulder bars.

Reference image #42 from the user (418 x 626 px), mirrored about x 209. Lettering, the crest and the grey collar
mock-up are not drawn. Every number is a measurement of the reference (px, converted to panel units by _p5):

  colours   teal #066665 (median of the sweep); body: grain tan #e8d2b4 (the speckled ground, averaged), cream
            outlines #fae5c7, triangle bands #e0cbad; outside the sweep: light cream #fce8cf with hatch #e3cfb4
  sweep     one teal shape per side: a ~2.5 px line from the collar (x 153-155 at the top) to the hem (x 8-10),
            widening into a wedge on the side (left edge y 150-310 px); its outline fitted with smooth cubic
            Beziers (checks/fit_shapes.py, organic, edge smoothed 2 px along its length, worst fit 0.58 px)
  outside   everything outside the sweep line: light cream with fine diagonal hatching, wave vector at 134.95 deg
            (lines running down-right at 45 deg in the reference's pixels), period 3.502 px, dark centres at
            u = -0.70649 x + 0.70771 y = 3.502 (0.1849 + n) px (Fourier fit over three patches), lines 1.5 px
  bars      three rows of teal strips parallel to y = b - 0.3077 x (units), 1.30 units thick, rows 2.04 apart
            (b = 8.51, 10.55, 12.59); a stepped "Z" break cut at dx/dy -0.62, ends at the collar cut at +0.42
  pattern   a rectangular repeat 74.37 x 111.08 px (autocorrelation peaks; sub-pixel) holding two motifs of three
            interlocking nested triangles, one pointing up and one down; all sides at 0/60/120 deg in the
            reference's pixels (gradient-angle histogram: 90.5, 30.5, 149.5). The repeats were averaged into one
            cell (16 copies per point, lettering and logos left out), made exactly 2-fold symmetric (180 deg about
            the point between the motifs, correlation 0.995), the six bands of one motif fitted with straight sides
            at those angles (blur jogs and notches removed) and the other motif made as their 180-degree turn.
            Bands are grown 0.5 px and outlined by 1.8 px of cream (both tuned by matching the averaged cell).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import GE, T, pat

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d005.json")) as _f:
    _D5 = json.load(_f)

_C5 = ["#e8d2b4", "#066665", "#fce8cf", "#066665"]
_W5, _H5 = 418, 626


def _p5(P):
    return np.asarray(P, float) * [100 / _W5, 125 / _H5]


def _bez(s, step=0.25):
    p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
    n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3


def _ring(segs):
    return np.vstack([_bez(s) if s[0] == "C" else np.array([s[1]], float) for s in segs])


_SW = _D5["sweep"][0]["segs"]
# the outline runs up the outer side (segments 0-18) to the collar and back down the body side (19-29)
_OUTER = _ring(_SW[:19])
_INNER = np.vstack([_ring(_SW[19:]), [_SW[-1][4]]])
# The fit closes the line where the image ends: at the hem (last row) and under the grey collar mock-up at the
# top. Those closing tips are not the line: the body-side edge is kept between y 1.0 and 116.98 (the last
# segment end before the hem) and runs on straight past both panel edges.
_INNER = _INNER[(_INNER[:, 1] >= 1.0) & (_INNER[:, 1] <= 116.98)]


def _smooth_chain(C, step=0.1, sigma=1.2):
    """Resample evenly and average along the curve's own length (Gaussian, sigma in units): the fitted Beziers
    meet with small changes of direction at their joins; this keeps the shape and removes those kinks."""
    from scipy.ndimage import gaussian_filter1d
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]
    t = np.arange(0, d[-1], step)
    P = np.c_[np.interp(t, d, C[:, 0]), np.interp(t, d, C[:, 1])]
    return np.c_[gaussian_filter1d(P[:, 0], sigma / step, mode="nearest"), gaussian_filter1d(P[:, 1], sigma / step, mode="nearest")][::3]


_INNER = _smooth_chain(_INNER)


def _area(V):
    V = np.asarray(V)
    return 0.5 * np.sum(V[:, 0] * np.roll(V[:, 1], -1) - np.roll(V[:, 0], -1) * V[:, 1])


def _offset(V, d):
    """A straight-sided polygon grown by d with mitred corners."""
    V = np.asarray(V, float)
    if _area(V) < 0:
        V = V[::-1]
    n = len(V)
    best = None
    for sgn in (1, -1):
        R = []
        for i in range(n):
            p0, q0 = V[i - 1], V[i]
            p1, q1 = V[i], V[(i + 1) % n]
            u0 = (q0 - p0) / np.linalg.norm(q0 - p0)
            u1 = (q1 - p1) / np.linalg.norm(q1 - p1)
            a0 = p0 + sgn * d * np.array([u0[1], -u0[0]])
            a1 = p1 + sgn * d * np.array([u1[1], -u1[0]])
            A = np.array([u0, -u1]).T
            t = np.linalg.solve(A, a1 - a0)
            R.append(a0 + t[0] * u0)
        R = np.array(R)
        if best is None or _area(R) > _area(best):
            best = R
    return best


def _half_clip(P, n, c, keep_above):
    """Sutherland-Hodgman against one half-plane n.x >= c (or <= c)."""
    out = []
    f = (lambda p: p @ n - c) if keep_above else (lambda p: c - p @ n)
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = f(p), f(q)
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out)


_LW = 0.50  # the sweep line's width, panel units (2.1-2.5 px on the reference)


def _out_normals(C):
    """Unit normals of a polyline, on the outer side (away from the body: towards -x)."""
    C = np.asarray(C, float)
    t = np.gradient(C, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None]
    n = np.c_[t[:, 1], -t[:, 0]]
    if np.mean(n[:, 0]) > 0:
        n = -n
    return n


def _wedge():
    """The fitted outer outline where it stands clear of the line. Each end, where it comes within 0.65 units of
    the body-side edge, is eased onto the line's outer edge over the last 5 units of its length (smoothstep on arc
    length), so the wedge flows into the even line as on the reference, without a corner or a step."""
    O = _smooth_chain(_OUTER, sigma=0.4)  # bottom -> collar
    I = _INNER  # collar -> bottom
    N = _out_normals(I)
    near = np.array([int(np.argmin(np.linalg.norm(I - p, axis=1))) for p in O])
    dist = np.linalg.norm(O - I[near], axis=1)
    target = I[near] + N[near] * (_LW - 0.1)  # just inside the line, so the two outlines cross without a step
    arc = np.r_[0, np.cumsum(np.hypot(*np.diff(O, axis=0).T))]
    mid = int(np.argmax(dist))
    lo = mid
    while lo > 0 and dist[lo] > 0.65:
        lo -= 1
    hi = mid
    while hi < len(O) - 1 and dist[hi] > 0.65:
        hi += 1
    E = O.copy()
    for j, sgn in ((lo, 1), (hi, -1)):
        s_ = np.clip(1 - sgn * (arc - arc[j]) / 5.0, 0, 1)
        s_ = np.where(sgn * (arc - arc[j]) < 0, 1, s_)
        w = s_ * s_ * (3 - 2 * s_)
        E = E * (1 - w[:, None]) + target * w[:, None]
    return np.vstack([E[lo:hi + 1], I[near[hi]:near[lo] + 1]])


def _outside():
    """The light-cream area outside the sweep line (panel units), bounded by the line's body-side edge and its
    straight run-ons past the top and the hem."""
    I = _INNER
    d0 = (I[0] - I[1]) / np.linalg.norm(I[0] - I[1])
    d1 = (I[-1] - I[-2]) / np.linalg.norm(I[-1] - I[-2])
    top = I[0] + d0 * (I[0][1] + 2) / -d0[1]
    bot = I[-1] + d1 * (128 - I[-1][1]) / d1[1]
    return np.vstack([[[-2, -2], top], I, [bot, [-2, 128]]])


# ── the repeat: tile = 5 cells across, 4 down (88.95 panel units square; 0.25% taller than measured) ──
_AX, _AY = _D5["cell_px"]


def _tile_pts(V, i, j):
    V = np.asarray(V, float) + [i * _AX, j * _AY]
    return V * [100 / (5 * _AX), 100 / (4 * _AY)]


def _tri_tile(grow):
    k = T()
    for V in _D5["bands_px"]:
        G = _offset(V, grow)
        for i in range(5):
            for j in range(4):
                k.poly(_tile_pts(G, i, j))
    return k


@pat("d5-tri-outline", "Interlocking triangle outlines", GE, "triangle interlocking valknut geometric outline", scale=0.8895)
def _():
    """Design 5's cream outlines: every band grown 2.3 px (its 0.5 px growth plus 1.8 px of cream), mitred."""
    return _tri_tile(2.3)


@pat("d5-tri-bands", "Interlocking triangles", GE, "triangle interlocking valknut geometric nested", scale=0.8895)
def _():
    """Design 5's triangle bands: twelve straight-sided bands per 74.37 x 111.08 px repeat (two motifs of three
    interlocking nested triangles), sides at 0/60/120 degrees in the reference's pixels."""
    return _tri_tile(0.5)


@el(5, "Cream triangles with teal sweeps", PA, "panel", colors=_C5, role="a", mirror=True, z=3,
    texture=[["es-tx-d5-tri-outline", 0.8895, 1.0, "#fae5c7"],
             ["es-tx-d5-tri-bands", 0.8895, 1.0, "#e0cbad"]])
def _(k):
    # One even line (0.50 units) along the fitted body-side edge, so its width never wobbles: the edge itself is
    # the fit, the outer edge is that curve moved out by the width. The wedge on the side is the fitted outer
    # outline between the two points where it comes within one line width of the body-side edge.
    I = _INNER
    k.poly(np.vstack([I, (I + _out_normals(I) * _LW)[::-1]]))
    # the line runs on past the hem and past the top edge (where the reference's grey collar mock-up covers it)
    N = _out_normals(I)
    for e, n0, s_ in ((I[-1], N[-1], I[-1] - I[-2]), (I[0], N[0], I[0] - I[1])):
        d = s_ / np.linalg.norm(s_)
        nrm = np.array([d[1], -d[0]]) * np.sign(np.array([d[1], -d[0]]) @ n0)
        far = e + d * (12 if d[1] > 0 else (e[1] + 2) / -d[1])
        k.poly([e - d * 0.3, far, far + nrm * _LW, e - d * 0.3 + nrm * _LW])
    k.poly(_wedge())


@el("005h", "Light cream outside the sweep", PA, "panel", role="b", mirror=True, z=1)
def _(k):
    k.poly(_outside())


@el("005k", "Fine hatching outside the sweep", PA, "panel", role="#e3cfb4", mirror=True, z=2)
def _(k):
    # hatch in the reference's pixels: u = -0.70649 x + 0.70771 y; in panel units x_px = X W/100, y_px = Y H/125
    n = np.array([-0.70649 * _W5 / 100, 0.70771 * _H5 / 125])
    P = _outside()
    u = P @ n
    w = 1.5
    for m in range(int(np.floor(u.min() / 3.502)) - 1, int(np.ceil(u.max() / 3.502)) + 1):
        c = 3.502 * (0.1849 + m)
        Q = _half_clip(_half_clip(P, n, c - w / 2, True), n, c + w / 2, False)
        if len(Q) >= 3 and abs(_area(Q)) > 1e-4:
            k.poly(Q)


def _bar(row, x0, k0, x1, k1):
    """One teal strip: row 0-2, from the cut through top x0 (direction dx/dy k0) to the cut through top x1."""
    s, h = -0.3077, 1.30
    b = 8.51 + 2.04 * row

    def cut(xt, kk):
        yt = b + s * xt
        t = h / (1 - s * kk)
        return [xt, yt], [xt + kk * t, yt + t]
    a0, a1 = cut(x0, k0)
    c0, c1 = cut(x1, k1)
    return [a0, c0, c1, a1]


@el("005s", "Teal shoulder bars", PA, "panel", role="a", mirror=True, z=3)
def _(k):
    Z, N = -0.62, 0.42
    k.poly(_bar(0, -2, Z, 20.28, Z))
    k.poly(_bar(1, -2, Z, 15.31, Z))
    k.poly(_bar(1, 17.10, Z, 32.61, N))
    k.poly(_bar(2, 11.88, Z, 33.17, N))
