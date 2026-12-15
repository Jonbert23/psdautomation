"""Design 83: black yoke over white with red racing blades, grey shadow bars and black circuit columns with white dot
rows (reference "esport template/images/129_1111615120553537204.jpg", 416 x 622 px). "EPS VECTOR SPORT BACKGROUND"
is left out (the black is continued under it).

Mirrored: the best mirror is column c <-> 414 - c, so the last column was dropped (415 px wide) and the axis is
x = 207.5 px (continuous pixel coordinates; pixel i spans i..i+1). Panel units = x * 100/415, y * 125/622.
Measured in scratchpad d083/ (fit83.py: per-colour masks, polygon sides fitted by least squares on the middle 70% of
each side, angles snapped to the design's measured set, corners = intersections of neighbouring sides; runs.py:
sub-pixel column / row edge scans of the two crossing bands).
  angles   (px space) 0, 90, 45.0, 42.5, 37.0, 53.5, 123.4 deg (side-angle clusters, length-weighted)
  colours  white #ffffff, black #020101, red #f0090a, grey #e2e2e2 (flat samples)
  yoke     black down to y 184.1 at the centre, a 45 deg step to y 195.4 from x 147.9, then a 53.5 deg diagonal to the
           side edge
  red      the blade: top 53.5 deg, bottom 45 deg, needle tip (112.6, 275.4) where its two lines meet (the dark-red
           tail of the reference ends there); bar 208.6-231.4 with a 123.4 deg chamfer; centre bar 199.6-222.4.
           Crossing bands (column scans, fit residual <= 0.23 px): band U x 12.81-21.22, needle edges
           y = 346.54 + 0.9177 x and y = 358.21 + 0.7534 x (tip 71.03, 411.72), top cut parallel to the 0.918 edge;
           band L x 65.22-73.70, edges y = 365.41 + 0.7485 x and y = 362.64 + 0.9178 x (tip 16.36, 377.66),
           bottom cut at 45 deg through (69.0, 537.36)
  grey     a shadow copy of the blade 35 px lower (bar 243.9-268.1, needle tip where its lines meet), split by the
           red needle's white gap (3.3 px); two frame pieces at the crossing that run on under the black columns;
           a sliver between the blade and the upper column
  black    two circuit columns (45 deg and 42.5 deg steps), the lower one ending in a needle at (116.8, 604.1)
  dots     two rows of 28 white squares, 2.1 px, pitch 4.062 px: x 33.96 from y 240.97, x 40.82 from y 438.68
"""
import numpy as np

from elements import *  # noqa: F401,F403

_C83 = ["#ffffff", "#f0090a", "#e2e2e2", "#020101"]
_AX = 207.5
_T = {a: np.tan(np.radians(a)) for a in (45.0, 42.5, 37.0, 53.5)}
_CH = 1.5166  # 123.4 deg chamfers: dy/dx


def _p(P):
    P = np.asarray(P, float)
    return np.c_[P[:, 0] * 100 / 415, P[:, 1] * 125 / 622]


def _x(p, a, q, b):
    """Where the line through p with slope a meets the line through q with slope b (slopes dy/dx in px)."""
    x = (q[1] - b * q[0] - p[1] + a * p[0]) / (a - b)
    return [x, p[1] + a * (x - p[0])]


def _on(p, a, x):
    return [x, p[1] + a * (x - p[0])]


# ───────── black ─────────
@el(83, "Black yoke with red racing blades", BL, "panel", colors=_C83, role="l", mirror=True, z=2,
    texture=["none", 0, 0])
def _(k):
    k.poly(_p([[-3, -3], [_AX, -3], [_AX, 184.1], [159.1, 184.1], [147.9, 195.4], [68.8, 195.4],
               _on([68.8, 195.4], _T[53.5], -3)]))


@el("083b", "Black circuit columns", BL, "panel", role="l", mirror=True, z=2)
def _(k):
    top = [54.4, 228.9]
    k.poly(_p([_on(top, 1.0, -3), _on([31.1, 234.1], 1.0, -3), [31.1, 234.1], [31.1, 369.3], [54.4, 390.7],
               [54.4, 377.6], [45.9, 369.1], [45.9, 263.1], [54.4, 254.6], top]))
    tip = _x([38.6, 555.0], np.tan(np.radians(32.1)), [54.4, 541.6], 1.0)
    k.poly(_p([[31.1, 398.5], [31.1, 422.9], [38.6, 430.4], [38.6, 555.0], tip, [54.4, 541.6], [54.4, 419.8]]))


@el("083c", "White dot rows", HU, "panel", role="m", mirror=True, z=4)
def _(k):
    h = 1.05
    for x, y0 in ((33.96, 240.97), (40.82, 438.68)):
        for i in range(28):
            y = y0 + i * 4.062
            k.poly(_p([[x - h, y - h], [x + h, y - h], [x + h, y + h], [x - h, y + h]]))


# ───────── red ─────────
@el("083d", "Red blade and bars", BL, "panel", role="a", mirror=True, z=3)
def _(k):
    lo, up = [0.1, 163.9], [79.3, 231.4]
    tip = _x(lo, 1.0, up, _T[53.5])
    k.poly(_p([_on([61.9, 208.6], _T[53.5], -3), _on(lo, 1.0, -3), tip, up, [131.5, 231.4],
               [131.5 + 22.8 / _CH, 208.6], [61.9, 208.6]]))
    k.poly(_p([[160.1, 199.6], [160.1 - 22.8 / _CH, 222.4], [_AX, 222.4], [_AX, 199.6]]))


@el("083e", "Red crossing bands", SP, "panel", role="a", mirror=True, z=3)
def _(k):
    # band U: down the side, then a needle to the right
    xl, xr = 12.81, 21.22
    top = lambda x: 236.21 + 0.9177 * (x - 17.0)  # noqa: E731
    k.poly(_p([[xl, top(xl)], [xr, top(xr)], [xr, 346.54 + 0.9177 * xr], [71.03, 411.72], [xl, 358.21 + 0.7534 * xl]]))
    # band L: a needle from the left, then down the side
    xl, xr = 65.22, 73.70
    k.poly(_p([[16.36, 377.66], [xr, 365.41 + 0.7485 * xr], [xr, 537.36 + (xr - 69.0)], [xl, 537.36 + (xl - 69.0)],
               [xl, 362.64 + 0.9178 * xl]]))


# ───────── grey ─────────
@el("083f", "Grey shadow bars and frames", PA, "panel", role="b", mirror=True, z=1)
def _(k):
    # centre bar
    k.poly(_p([[159.4, 235.1], [159.4 - 24.0 / _CH, 259.1], [_AX, 259.1], [_AX, 235.1]]))
    # the bar's right part, cut by the red needle's white gap
    k.poly(_p([[92.7, 243.9], [148.1, 243.9], [148.1 - 24.2 / _CH, 268.1], [92.7 + 24.2 / _T[53.5], 268.1]]))
    # the left part and its needle (from under the upper column)
    up, lo = [80.7, 268.1], [55.5, 256.4]
    k.poly(_p([_on([63.1, 243.9], _T[53.5], 50.0), [63.1, 243.9], [75.9, 243.9], [75.9 + 24.2, 268.1], up,
               _x(up, _T[53.5], lo, 1.0), _on(lo, 1.0, 50.0)]))
    # sliver between the blade's white gap and the upper column
    a, b = [0.1, 168.0], [0.1, 174.5]
    k.poly(_p([_on(a, 1.0, -3), _x(a, 1.0, b, _T[37.0]), _on(b, _T[37.0], -3)]))
    # frame piece right of the crossing, running on under the upper column
    u, l_ = [85.4, 382.4], [76.2, 384.5]
    k.poly(_p([_on(u, _T[37.0], 38.0), u, [85.4, 495.8 + 9.2], [76.2, 495.8], l_, _on(l_, _T[42.5], 38.0)]))
    # frame piece at the side edge, running on under the lower column
    u, l_ = [11.1, 417.7], [1.9, 419.8]
    k.poly(_p([[1.9, 282.5], l_, _on(l_, _T[37.0], 45.0), _on(u, _T[42.5], 45.0), u, [11.1, 290.9]]))
