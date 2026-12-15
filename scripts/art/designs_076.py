"""Design 76: white honeycomb top with light grey blades, a royal-blue lower body with slanted navy pinstripes that
darkens to navy at the hem, a white chevron blade, a blue ">" blade at the top right fading to navy, a light blue
band at the bottom left and two dark swooshes (reference "esport template/images/115_849984129707972918.jpg",
459 x 626 px). Not mirrored: the reference is asymmetric.

Measured, not traced (scratchpad d076/py: hexfit.py, hexphase.py, polyfit.py, measure.py -> ref_data/d076.json).
Panel units = x * 100/459, y * 125/626 (continuous pixel coordinates, pixel i spanning i..i+1).
  colours   white #fdfdfd, honeycomb lines #dbdbdb (template fit: grey 219, 1.22 px), light grey #d9d9d9 (218),
            blue #0664ef (the gap colour where the fade starts), navy #021d48 (the hem), pinstripes #011955.
  honeycomb flat-topped cells; columns every 3.2097 units (29.465 px per two, autocorrelation to the 4th peak),
            rows every 2.8884 (14.465 px); half-width 2.1357, half top edge 1.0778, lines 0.25 (template fit to the
            top-left 197 x 100 px, phase confirmed in two more areas to 0.08 px). Drawn as a seamless tile of 18 x 20
            cells (57.774 units: 9 x 6.4194 = 20 x 2.8884 to 0.01%), placed on the panel at the measured phase.
  shapes    every edge a straight line: contour points of each colour grouped to the sides of the shape, one
            total-least-squares line per side (rms 0.17-0.65 px; the grey blades' edges carry honeycomb bumps,
            trimmed), corners where the lines meet. Blue body: 3 top edges; white chevron: 6 sides; top blade: 6
            sides and two panel edges, its needle tip where its edges meet; light band: 2 sides; grey blade 3, grey
            V 5 (+ the panel edges).
  pinstripes x = 1.2414 + 2.33464 k + 0.19912 (y - 79.872) units (Fourier fit with the slant over y 300-495 px,
            period 10.716 px), 0.61 wide.
  fades     the navy share at each height (gap colour per row, 70 rows of 7 px eroded body) and, on the top
            blade, at each x: alpha = (239 - blue) / 167. Drawn as 20 navy steps (opacity k/20), each the clean
            shape clipped to the band of heights (or x) where the measured alpha rounds to k/20.
  swooshes  two soft dark strokes, measured on the de-striped image (stripes interpolated out): the darkest
            point and the half-darkness width across the stroke every few pixels; centre line a smoothing spline,
            width a cubic fit (up to 3.8 units), eased to points at the ends. Soft edge: the same clean shape twice,
            1.5x wide at 40% navy and 0.8x at 50% (left swoosh, core ~65%); the fainter right one 1.1x at 40%.
"""
import json
import os

import numpy as np
from scipy.interpolate import splev, splprep

from elements import *  # noqa: F401,F403
from patterns import GE, T, pat

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d076.json")) as _f:
    _D = json.load(_f)
_C76 = ["#fdfdfd", "#0664ef", "#d9d9d9", "#021d48"]
_K = 20  # navy fade steps


def _P(key):
    return np.array(_D[key], float)


def _clip(P, a, b, c):
    """Keep the part of convex polygon P where a x + b y <= c (Sutherland-Hodgman, one half-plane)."""
    out = []
    f = lambda p: c - (a * p[0] + b * p[1])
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


def _clip_convex(P, C):
    """Clip polygon P to convex polygon C (either winding)."""
    C = np.asarray(C, float)
    ar = 0.5 * np.sum(C[:, 0] * np.roll(C[:, 1], -1) - np.roll(C[:, 0], -1) * C[:, 1])
    for i in range(len(C)):
        p, q = C[i], C[(i + 1) % len(C)]
        d = q - p
        # inside is on the side of the polygon's interior
        a, b = (d[1], -d[0]) if ar > 0 else (-d[1], d[0])
        P = _clip(P, a, b, a * p[0] + b * p[1])
        if len(P) < 3:
            return None
    return P


def _ext(P, pad=0.6):
    """Corners on the panel edges are pushed just past them along the shape's own side, so shapes run off the
    edge cleanly without changing any side's direction."""
    P = np.array(P, float)
    n = len(P)
    sides = lambda p: {k for k, c in (("l", p[0] < 0.05), ("r", p[0] > 99.95), ("t", p[1] < 0.05), ("b", p[1] > 124.95)) if c}
    on = lambda p: bool(sides(p))
    Q = P.copy()
    for i in range(n):
        if not on(P[i]):
            continue
        for j in (i - 1, (i + 1) % n):
            if not (sides(P[j]) & sides(P[i])):  # the side that comes in from inside the panel (or across it)
                d = P[i] - P[j]
                d /= np.linalg.norm(d)
                Q[i] = P[i] + d * pad / max(abs(d[0]) if (P[i][0] < 0.05 or P[i][0] > 99.95) else abs(d[1]), 0.2)
                break
        else:  # a corner of the panel itself
            Q[i] = [P[i][0] + (-pad if P[i][0] < 50 else pad), P[i][1] + (-pad if P[i][1] < 62.5 else pad)]
    return Q


def _body_parts():
    """The blue body as two convex parts, split down from its V corner."""
    B = _ext(_P("blue"))
    v = B[2]
    return [np.array([B[0], B[1], v, [v[0], B[4][1]], B[5]]), np.array([v, B[3], B[4], [v[0], B[4][1]]])]


def _blade_parts():
    """The top ">" blade as three convex parts: needle, upper arm, lower arm (split at the inner corner)."""
    V = _ext(_P("blade"))
    tip, nk, inner, t0, t1, r0, r1, lo = V
    return [np.array([tip, nk, lo]), np.array([t0, t1, r0, [r0[0], inner[1]], inner]),
            np.array([inner, [r0[0], inner[1]], r1, lo, nk])]


# ───────── honeycomb tile ─────────
_HX = _D["hex"]
_TILE = 9 * 2 * _HX["col"]  # 57.774 units


@pat("d076-honeycomb", "Flat honeycomb outlines (design 76)", GE, "honeycomb hexagon hex grid outline flat", scale=_TILE / 100)
def _():
    """18 x 20 flat-topped cells per tile; each cell owns its top edge and its two left slants, run on past their
    ends by half a line so the joints close."""
    k = T()
    s = 100 / _TILE
    a, ex, w = _HX["a"] * s, _HX["ex"] * s, _HX["w"] * s
    col, row = _HX["col"] * s, _HX["row"] * s  # 5.5556, 5.0
    # the measured cell centre (x0, y0) in tile units, relative to the panel centre at tile (0, 0)
    cx0 = ((_HX["x0"] - 50) * s) % (2 * col)
    cy0 = ((_HX["y0"] - 62.5) * s) % row
    for i in range(18):
        cx = cx0 + i * col
        for j in range(20):
            cy = cy0 + j * row + (i % 2) * row / 2
            L, TL, TR = np.array([cx - a, cy]), np.array([cx - ex, cy - row / 2]), np.array([cx + ex, cy - row / 2])
            BL = np.array([cx - ex, cy + row / 2])
            for p, q in ((TL, TR), (L, TL), (L, BL)):
                d = (q - p) / np.linalg.norm(q - p)
                n = np.array([-d[1], d[0]]) * w / 2
                p2, q2 = p - d * w / 2, q + d * w / 2
                k.poly([p2 + n, q2 + n, q2 - n, p2 - n])
    return k


# ───────── pieces ─────────

@el(76, "Royal blue pinstripe body with white chevron on honeycomb", BL, "panel", colors=_C76, role="a",
    mirror=False, z=2, texture=["es-tx-d076-honeycomb", round(_TILE / 100, 5), 1.0, "#dbdbdb"])
def _(k):
    for P in _body_parts() + _blade_parts():
        k.poly(P)


@el("076g", "Light grey blades", BL, "panel", role="b", mirror=False, z=1)
def _(k):
    k.poly(_ext(_P("grey_blade")))
    k.poly(_ext(_P("grey_v")))


@el("076p", "Navy pinstripes", PA, "panel", role="#011955", mirror=False, z=3)
def _(k):
    S = _D["stripes"]
    w = S["w"]
    for kk in range(-6, 50):
        x0 = S["x400"] + kk * S["p"]
        xa = x0 + S["slope"] * (50 - S["y400"])
        xb = x0 + S["slope"] * (127 - S["y400"])
        Q = np.array([[xa - w / 2, 50], [xa + w / 2, 50], [xb + w / 2, 127], [xb - w / 2, 127]])
        for C in _body_parts():
            R = _clip_convex(Q, C)
            if R is not None and len(R) >= 3:
                k.poly(R)


def _steps(table):
    """Bands of the measured alpha table: for step k (1.._K), the coordinate range where alpha rounds to k/_K
    (the last step runs on to the end)."""
    A = np.array(table)
    c, a = A[:, 0], A[:, 1]

    def first(level):
        """the coordinate where the (non-decreasing) alpha first reaches level, linearly between samples"""
        i = int(np.argmax(a >= level)) if np.any(a >= level) else None
        if i is None:
            return None
        if i == 0 or a[i] == a[i - 1]:
            return float(c[i])
        return float(c[i - 1] + (c[i] - c[i - 1]) * (level - a[i - 1]) / (a[i] - a[i - 1]))

    out = {}
    for kk in range(1, _K + 1):
        c0 = first((kk - 0.5) / _K)
        if c0 is None:
            continue
        c1 = first((kk + 0.5) / _K) if kk < _K else None
        c1 = 200.0 if c1 is None else c1
        if c1 > c0:
            out[kk] = (c0, c1)
    return out


_SY = _steps(_D["alpha_y"])
_SX = _steps(_D["alpha_x"])


def _fade(kk):
    def draw(k):
        if kk in _SY:
            y0, y1 = _SY[kk]
            for C in _body_parts():
                R = _clip_convex(np.array([[-5, y0], [105, y0], [105, y1], [-5, y1]], float), C)
                if R is not None and len(R) >= 3:
                    k.poly(R)
        if kk in _SX:
            x0, x1 = _SX[kk]
            for C in _blade_parts():
                R = _clip_convex(np.array([[x0, -5], [x1, -5], [x1, 130], [x0, 130]], float), C)
                if R is not None and len(R) >= 3:
                    k.poly(R)
        if not k.ops:
            k.poly([[-3, -3], [-2.9, -3], [-2.9, -2.9]])  # never: every step has a band
    return draw


for _kk in range(1, _K + 1):
    el(f"076n{_kk:02d}", f"Navy fade step {_kk}", PA, "panel", role="l", mirror=False, z=3 + _kk,
       opacity=round(_kk / _K, 3))(_fade(_kk))


def _swoosh(key, scale):
    """One soft swoosh: its centre line (smoothing spline through the darkest point across the stroke, measured
    on the de-striped image) with the measured half-darkness width along it (smoothed), times scale, tapering
    to points at both ends."""
    S = np.array(_D["swoosh_prof"][key], float)
    tck, _ = splprep([S[:, 0], S[:, 1]], s=len(S) * 0.35 ** 2, k=3)
    t = np.linspace(0, 1, 140)
    C = np.stack(splev(t, tck), 1)
    d = np.stack(splev(t, tck, der=1), 1)
    d /= np.linalg.norm(d, axis=1)[:, None]
    n = np.c_[-d[:, 1], d[:, 0]]
    # width along the stroke: a low-order fit to the measured widths, eased to nothing at both ends
    ts = np.linspace(0, 1, len(S))
    w = np.clip(np.polyval(np.polyfit(ts, S[:, 2], 3), t), 0, None)
    w *= np.clip(np.minimum(t, 1 - t) / 0.12, 0, 1) ** 0.7
    w = w * scale / 2
    return np.vstack([C + n * w[:, None], (C - n * w[:, None])[::-1]])


@el("076w", "Dark navy swooshes, soft edge", BL, "panel", role="l", mirror=False, z=30, opacity=0.4)
def _(k):
    # two stacked steps of the same clean shape: the wide one at 30% (the soft edge), the narrow one adds 50%,
    # so the core reaches the measured ~65% navy (peak darkening 40-48 blue levels over a ~140 background)
    k.poly(_swoosh("A", 1.5))
    # the right swoosh is fainter (darkening 28-45 over a lighter ~180 background, ~30% navy): this step only
    k.poly(_swoosh("B", 1.1))


@el("076x", "Dark navy swooshes, core", BL, "panel", role="l", mirror=False, z=31, opacity=0.5)
def _(k):
    k.poly(_swoosh("A", 0.8))


@el("076b", "Light blue corner band", BL, "panel", role="a", mirror=False, z=33)
def _(k):
    k.poly(_ext(_P("band")))


@el("076c", "White chevron blade", BL, "panel", role="m", mirror=False, z=34)
def _(k):
    k.poly(_ext(_P("chev")))
