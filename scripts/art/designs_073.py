"""Design 73: a jersey split down the middle, white left and black right, with red and black tech lines, black
hatching, grey hexagons and a grey dot halftone fading down the chest (reference
"esport template/images/110_665758757441928332.jpg", 417 x 626 px).

The right half is the left half mirrored about the image centre (x 208.5 px) with black and white swapped (black-on-left vs
white-on-right flip IoU 0.951 there, red flip IoU 0.900 with the lettering masked); red, grey hexagons and dots
keep their places on both halves. Units: x = x_px * 100/417, y = y_px * 125/626 with pixel edges at whole numbers (the fitted
lines are given in pixel-centre coordinates and moved by half a pixel). The lettering
("EPS BACKGROUND VECTOR") is left out. All numbers below are reference pixels.

  colours   white, black, red #e1090b (eroded median). Hexagons: 178 grey on white and 77 on black, which is one
            grey #808080 at opacity 0.604; dots 205 on white and 27 on black: #595959 at opacity 0.302.
  lines     black and red regions of the left half fitted with checks/fit_shapes.py (straight sides, worst fit
            0.6 px): every side runs at 0, 45, 90 or 135 degrees in the reference's pixels and every vertex sits on
            the half-pixel grid, so each band was rebuilt from those lines (x = c, x + y = c, x - y = c) with the
            measured constants, corners where the lines meet. Line ends are cut at 45 degrees as measured.
  corner    black top-left corner: diagonal x + y = 140, step at y = 32.5 (x 64 - 104), diagonal x + y = 96.5,
            x = 37.5 down to the diagonal x + y = 140 that runs to the left edge.
  stripes   three red bars between x 40.5 and 61.5, edges x + y = 99.5 + 15.83 k and 9.33 above (fit of 3).
  hatch     ten black bars between x 6.5 and 22.5, edges x + y = 254.05 + 11.94 k and 6.55 above (linear fit of
            the 10 fitted bars, residual 0.36 px).
  hexagons  18 regular hexagons (pointy-top in the upper group, flat-top at the hem), centre and radius each
            fitted to the grey mask with occluding lines ignored (scratchpad d073/hxfit.py; free aspect came out
            0.94 - 1.05, so they are regular in the reference's pixels).
  dots      square lattice, pitch 12.79 px both ways (Fourier over the white half), a column on the seam and
            columns every pitch out from it (phase 3.4 px, the same on both halves), rows at y = 3.7 + 12.795 j (pixel edges);
            diameter from each dot's ink (area, the 3 cleanest cells per row), linear d = 11.825 - 0.3528 j px
            (rows 0 - 31, max residual 0.12 px), so the dots fade out at y 400 px. The seam column itself is
            empty on the reference (no ink at x 208 on any row), so it is left out.
"""
import numpy as np

from elements import *  # noqa: F401,F403

_C73 = ["#ffffff", "#e1090b", "#000000", "#e1090b"]
_SX, _SY = 100 / 417, 125 / 626


def _u(P, centre=True):
    """Reference px to panel units; `centre`: the numbers are pixel-centre coordinates (the fitted lines)."""
    P = np.asarray(P, float) + (0.5 if centre else 0.0)
    return np.c_[P[:, 0] * _SX, P[:, 1] * _SY]


def _flip(P):
    P = np.asarray(P, float)
    return np.c_[100 - P[:, 0], P[:, 1]]


# ── black shapes of the left half (px) ──

_CORNER = [(-4, -4), (144, -4), (107.5, 32.5), (64, 32.5), (37.5, 59), (37.5, 102.5), (-4, 144)]
_K1 = [(82.5, 206), (80.5, 204), (80.5, 119), (65.5, 104), (65.5, 32.5), (67.5, 34.5), (67.5, 95), (82.5, 110)]
_K2 = [(54.5, 327), (52.5, 325), (52.5, 223), (36.5, 207), (36.5, 178), (10.5, 152), (10.5, 139), (57.5, 92),
       (57.5, 95), (13.5, 139), (38.5, 164), (38.5, 193.5), (54.5, 209.5)]


def _hatch():
    out = []
    for k in range(10):
        lo = 254.05 + 11.94 * k
        hi = lo + 6.55
        out.append([(6.5, lo - 6.5), (22.5, lo - 22.5), (22.5, hi - 22.5), (6.5, hi - 6.5)])
    return out


def _black():
    return [_CORNER, _K1, _K2] + _hatch()


# ── red shapes of the left half (px) ──

_FORK = [(59.5, 212.5), (57.5, 210.5), (57.5, 164.5), (39.5, 146.5), (39.5, 121), (42.5, 124), (42.5, 139),
         (59.5, 156), (72.5, 143), (72.5, 121), (59.5, 108), (59.5, 104), (74.5, 119), (74.5, 154), (59.5, 169)]
_SIDE = [(37.5, 298), (34.5, 295), (34.5, 229), (19.5, 214), (19.5, 178.5), (-4, 155), (-4, 145.5), (22.5, 172),
         (22.5, 207.5), (37.5, 222.5)]


def _bars():
    out = []
    for k in range(3):
        lo = 99.5 + 15.83 * k
        hi = lo + 9.33
        out.append([(40.5, lo - 40.5), (61.5, lo - 61.5), (61.5, hi - 61.5), (40.5, hi - 40.5)])
    return out


@el(73, "Black and white split with red tech lines", HU, "panel", colors=_C73, role="a", mirror=True, z=6,
    texture=["none", 0, 0])
def _(k):
    """Red: the Y fork, the side line and three bars (left half; the app mirrors them)."""
    for P in [_FORK, _SIDE] + _bars():
        k.poly(_u(P))


@el("073k", "Black right half", SP, "panel", role="b", mirror=False, z=1)
def _(k):
    k.poly([[50, -1], [101, -1], [101, 126], [50, 126]])


@el("073b", "Black corner, tech lines and hatching", HU, "panel", role="b", mirror=False, z=4)
def _(k):
    for P in _black():
        k.poly(_u(P))


@el("073w", "White corner, tech lines and hatching", HU, "panel", role="m", mirror=False, z=5)
def _(k):
    for P in _black():
        k.poly(_flip(_u(P)))


# ── hexagons (px: centre x, centre y, radius, pointy-top) ──

_HEX = [(186.04, 18.47, 14.61, 1), (145.75, 39.23, 15.75, 1), (94.85, 48.62, 15.66, 1), (127.23, 82.18, 26.64, 1),
        (80.75, 85.17, 20.82, 1), (53.72, 118.99, 20.54, 1), (30.53, 175.07, 35.03, 1), (10.23, 177.97, 21.15, 1),
        (23.52, 456.48, 14.05, 0), (44.63, 496.95, 15.08, 0), (87.32, 515.33, 26.21, 0), (53.87, 548.23, 15.24, 0),
        (90.56, 561.77, 20.43, 0), (124.15, 589.5, 20.31, 0), (40.04, 589.39, 11.96, 0), (90.68, 602.77, 13.97, 0),
        (164.1, 625.68, 33.56, 0), (57.7, 612.85, 9.19, 0)]


def _clip_x(P, x0):
    """Keep the part of a convex polygon right of x = x0."""
    out = []
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        if q[0] >= x0:
            if p[0] < x0:
                out.append(p + (q - p) * (x0 - p[0]) / (q[0] - p[0]))
            out.append(q)
        elif p[0] >= x0:
            out.append(p + (q - p) * (x0 - p[0]) / (q[0] - p[0]))
    return np.array(out)


def _hexes():
    out = []
    for cx, cy, R, pointy in _HEX:
        t = np.radians(np.arange(6) * 60 + (90 if pointy else 0))
        P = np.c_[cx + R * np.cos(t), cy + R * np.sin(t)]
        if cx < 90 and cy < 110:  # the hexagon behind the long black line: hidden left of the line
            P = _clip_x(P, 65.5)
        out.append(P)
    return out


@el("073h", "Grey hexagons", MA, "panel", role="#808080", mirror=True, z=3, opacity=0.604)
def _(k):
    for P in _hexes():
        k.poly(_u(P, centre=False))


# ── halftone dots, written exactly on the 0.1 grid (the method of designs 29 and 63) ──

def _unit_area():
    t = np.linspace(0, 1, 400, endpoint=False)[:, None]
    up = (1 - t) ** 3 * [1, 0] + 3 * (1 - t) ** 2 * t * [1, 4 / 3] + 3 * (1 - t) * t ** 2 * [-1, 4 / 3] + t ** 3 * [-1, 0]
    P = np.vstack([up, up[::-1] * [1, -1]])
    return 0.5 * abs(np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]))


def _half_curve(x, y, rx, ry, s):
    t = np.linspace(0, 1, 24, endpoint=False)[:, None]
    p0, c1, c2, p3 = (np.array(v) for v in ([x, y - ry], [x + s * 4 / 3 * rx, y - ry], [x + s * 4 / 3 * rx, y + ry], [x, y + ry]))
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3


def _dot_ring(x, y, a, b):
    right = _half_curve(x, y, a, b, 1)
    left = _half_curve(x, y, a, b, -1)
    return np.vstack([right, [[x, y + b]], left[1:][::-1]])


def _writes_exactly(y, a, b):
    import re

    from vectorkit import Ink, exact_paths
    x = 30.0
    k = Ink(100, 125, px=1400)
    k.poly(_dot_ring(x, y, a, b))
    got = [float(v) for v in re.findall(r"-?\d+(?:\.\d+)?", exact_paths(k) or "")]
    c = 4 / 3 * a
    want = [x, y - b, x + c, y - b, x + c, y + b, x, y + b, x - c, y + b, x - c, y - b, x, y - b]
    return len(got) == 14 and np.allclose(got, want, atol=0.011)


def _row_dot(yc, rx, ry):
    ua = _unit_area()
    A = np.pi * rx * ry
    cands = []
    for y in (np.floor(yc * 20) / 20, np.ceil(yc * 20) / 20):
        half = abs(y * 10 - round(y * 10)) > 0.25
        for n in range(0, 14):
            b = n * 0.1 + (0.05 if half else 0.0)
            if b < 0.04:
                continue
            for m in range(1, 20):
                a = m * 0.075
                err = abs(np.log(ua * a * b / A)) + 2.0 * abs(np.log((a / b) / (rx / ry))) + abs(y - yc)
                cands.append((err, y, a, b))
    for _, y, a, b in sorted(cands):
        if _writes_exactly(y, a, b):
            return y, a, b
    raise ValueError("no exact dot")


_PITCH, _Y0 = 12.79, 3.7


def _dots():
    """Left half: (cx, cy, rx, ry) in panel units; dots wholly under the black shapes are left out."""
    import cv2
    polys = [_u(P).astype(np.float32) for P in _black()]
    out = []
    for j in range(0, 32):
        d = 11.825 - 0.3528 * j
        yc = (_Y0 + 12.795 * j) * _SY
        rx, ry = d / 2 * _SX, d / 2 * _SY
        for n in range(1, 17):
            xc = 50 - n * _PITCH * _SX
            t = np.linspace(0, 2 * np.pi, 16, endpoint=False)
            ring = np.c_[xc + rx * np.cos(t), yc + ry * np.sin(t)]
            if any(all(cv2.pointPolygonTest(P, (float(x), float(y)), False) > 0 for x, y in ring) for P in polys):
                continue
            out.append((xc, yc, rx, ry))
    return out


@el("073d", "Grey dots fading down the chest", HU, "panel", role="#595959", mirror=True, z=2, opacity=0.302)
def _(k):
    rows = {}
    for xc, yc, rx, ry in _dots():
        if yc not in rows:
            rows[yc] = _row_dot(yc, rx, ry)
        y, a, b = rows[yc]
        k.poly(_dot_ring(round(xc * 10) / 10, y, a, b))
