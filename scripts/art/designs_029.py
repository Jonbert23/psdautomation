"""Design 29: black jersey with green and white angular armour bands, a white centre chevron and a green halftone
that grows down the lower body.

Reference "esport template/images/031_658651514288926589.jpg" (884 x 1201 px), mirrored about x 442 px (the flip
difference of the green and white masks is smallest there: 0.1% of pixels). The "EPS BACKGROUND VECTOR" box is
left out (masked while measuring; nothing but black lies under it). Units: x * 100/884, y * 125/1201.

  colours   black #000000, green #1dcb14 (shapes and dots are the same green), white #fefefe
  shapes    every side is straight. Each side is a least-squares line through the reference's sub-pixel colour edge
            (the green dots first removed: green components under 120 px), with outliers dropped (2.5 sd); worst
            point 0.03-0.08 units off its line. Corners are where neighbouring lines meet, so every corner is exact.
            (Scratch: scratchpad d029/refine.py, final2.py; ref_data/d029.json.)
              top     a green wedge from the collar (G0) and a green bar with a stepped end (G1)
              arm     a thin green chevron line to the centre (G2), the long green stripe that tapers from 3.4 to
                      0.8 units down to the hem (G3), the long white stripe (W0), the white side panel with its
                      thin tail to the hem (W4), the green hem corner (G9)
              centre  a white chevron in three bands split by black hairlines (W1-W3)
              bars    five short green bars on the side: one averaged bar repeated; their upper edges, lower edges and
                      end cuts are lines of one averaged direction whose offsets step evenly (residuals under 0.015)
  halftone  square grid in the reference's pixels: columns every 14.452 px with one on the centre line, rows every
            16.426 px (row 0 at y 832.6 px); 28 rows from y 750 px to the hem. Dots are round in the reference's
            pixels (ellipses in panel units). Dot area per row from the measured green cover of 17 cells per row,
            fitted by A = 0.033 j^2 + 0.8425 j + 4.741 px^2 (j = row index, residual sd 0.35 px^2), the same across
            the width. The dots lie under all shapes; dots wholly inside a shape are not drawn.
"""
import json
import os

import cv2
import numpy as np

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d029.json")) as _f:
    _D = json.load(_f)

_C29 = ["#000000", "#1dcb14", "#fefefe", "#fefefe"]
_W, _H = 884, 1201
_SX, _SY = 100 / _W, 125 / _H

_GREEN = ["G0", "G1", "G2", "G3", "G9"]
_WHITE = ["W0", "W1", "W2", "W3", "W4"]


def _shapes(names):
    return [np.array(_D[n], float) for n in names]


def _all_shapes():
    return _shapes(_GREEN) + _shapes(_WHITE) + [np.array(b, float) for b in _D["bars"]]


def _dots():
    """Left half and centre column of the halftone, (cx, cy, rx, ry) in panel units."""
    px, py, y0 = 14.452, 16.4258, 832.636  # pitches and row 0, continuous reference pixels
    polys = [p.astype(np.float32) for p in _all_shapes()]
    out = []
    for j in range(-5, 23):
        yc = (y0 + py * j) * _SY
        a = 0.033 * j * j + 0.8425 * j + 4.741
        r = np.sqrt(a / np.pi)
        rx, ry = r * _SX, r * _SY
        if yc - ry > 125:
            continue
        for i in range(0, 32):
            xc = 50 - px * i * _SX
            if xc + rx < 0:
                continue
            t = np.linspace(0, 2 * np.pi, 16, endpoint=False)
            ring = np.c_[xc + rx * np.cos(t), yc + ry * np.sin(t)]
            hidden = any(all(cv2.pointPolygonTest(P, (float(x), float(y)), False) > 0 for x, y in ring) for P in polys)
            if not hidden:
                out.append((xc, yc, rx, ry))
    return out


@el(29, "Black with green and white armour bands", PA, "panel", colors=_C29, role="a", mirror=True, z=10,
    texture=["none", 0, 0])
def _(k):
    """Green bands: collar wedge, stepped bar, chevron line, tapering stripe, hem corner."""
    for P in _shapes(_GREEN):
        k.poly(P)


@el("029b", "Green side bars", PA, "panel", role="a", mirror=True, z=11)
def _(k):
    for b in _D["bars"]:
        k.poly(np.array(b, float))


@el("029c", "White stripe, side panel and centre chevron", PA, "panel", role="b", mirror=True, z=12)
def _(k):
    for P in _shapes(_WHITE):
        k.poly(P)


# ── the dots, written exactly ──
# The art is written at 0.1-unit precision, which would bend dots this small (0.15-0.8 units across) out of shape,
# each a little differently. So every dot is an ellipse of two cubic halves whose every coordinate lands on the
# 0.1 grid: ends at (x, y -+ ry), controls at (x -+ 4/3 rx, y -+ ry). So x is on the grid (columns move by at most
# 0.05 units), rx is a multiple of 0.075, and y -+ ry are on the grid: each row's y is snapped to the nearest 0.05
# that allows the ry closest to the measured one (rows move by at most 0.05). All dots of a row stay identical.


def _unit_area():
    t = np.linspace(0, 1, 400, endpoint=False)[:, None]
    up = (1 - t) ** 3 * [1, 0] + 3 * (1 - t) ** 2 * t * [1, 4 / 3] + 3 * (1 - t) * t ** 2 * [-1, 4 / 3] + t ** 3 * [-1, 0]
    P = np.vstack([up, up[::-1] * [1, -1]])
    return 0.5 * abs(np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]))


def _writes_exactly(y, a, b):
    """True when the art writer reproduces this dot as the intended two cubics (it refits every outline; on the
    smallest dots its tolerance can pick other control points)."""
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
    """Snapped row centre and dot radii for a measured row: the same area as the measured dot, shape as close as
    the grid allows."""
    ua = _unit_area()
    A = np.pi * rx * ry
    cands = []
    for y in (np.floor(yc * 20) / 20, np.ceil(yc * 20) / 20):
        half = abs(y * 10 - round(y * 10)) > 0.25
        for n in range(0, 6):
            b = n * 0.1 + (0.05 if half else 0.0)
            if b < 0.04:
                continue
            for m in range(1, 8):
                a = m * 0.075
                err = abs(np.log(ua * a * b / A)) + 0.8 * abs(np.log((a / b) / (rx / ry))) + abs(y - yc)
                cands.append((err, y, a, b))
    for _, y, a, b in sorted(cands):
        if _writes_exactly(y, a, b):
            return y, a, b
    raise ValueError("no exact dot")


def _half_curve(x, y, rx, ry, s):
    """From the top (x, y - ry) round one side (s = 1 right, -1 left) to the bottom (x, y + ry)."""
    t = np.linspace(0, 1, 24, endpoint=False)[:, None]
    p0, c1, c2, p3 = (np.array(v) for v in ([x, y - ry], [x + s * 4 / 3 * rx, y - ry], [x + s * 4 / 3 * rx, y + ry], [x, y + ry]))
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3


def _dot_ring(x, y, a, b):
    right = _half_curve(x, y, a, b, 1)
    left = _half_curve(x, y, a, b, -1)
    return np.vstack([right, [[x, y + b]], left[1:][::-1]])


@el("029d", "Green halftone growing to the hem", HU, "panel", role="a", mirror=True, z=2)
def _(k):
    rows = {}
    for xc, yc, rx, ry in _dots():
        if yc not in rows:
            rows[yc] = _row_dot(yc, rx, ry)
        y, a, b = rows[yc]
        x = round(xc * 10) / 10
        k.poly(_dot_ring(x, y, a, b))
