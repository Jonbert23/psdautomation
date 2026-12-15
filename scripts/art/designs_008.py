"""Design 8 from the user's reference image #45 (417 x 626 px): a white shirt with royal side panels edged in a thin
yellow piping, a blue chevron-ornament band down the centre (broken for the sponsor), and the same ornament in light
grey as two background columns. Lettering, the paw mark, the ball badge and the crest are not drawn.

Measured, not traced (scratchpad d008/: cell.py, reg.py, fitmotif.py, greycell4.py, side.py). Every number below is in
the reference's pixels; _p8 converts them to panel units with the design's axis (x 209.2) on the panel centre.

  ornament  one cell, junction to junction, P = 50.36 px tall (8 blue and 4 grey repeats registered to 0.25 px and
            averaged, made mirror-symmetric both ways; blue and grey cells agree within 0.15 px, so one geometry):
            three nested chevron strokes a side, sides parallel, dx/dy 0.8927 (least squares over 462 edge crossings,
            rms 0.09 px); outer edges at x -57.87, -44.77, -31.67 on the vertex row (pitch 13.10), 6.96 px wide across;
            the outer corner is cut by a vertical flat 3.43 px inside the sharp point; the inner corner is sharp;
            a white gap 2 x 0.853 px on every junction row (where the inward corners meet).
            Small pieces, sides parallel to the strokes: a diamond (half 3.41 x 4.07) on the axis 17.70 below each
            junction and one 53.38 out on each junction row; a right-triangle fan pair either side of the axis
            (x -0.97, y 5.63..12.50, foot to x -7.17) and one beside each side diamond (x -49.24, y 0.853..8.24,
            top to x -42.65); everything mirrored about the vertex row (P / 2).
  blue band junctions at y 25.10 + 50.36 k above the sponsor, 362.97 + 50.36 k below; cut level at y 254.0 and 335.8
  grey      columns at x 209.2 -/+ 137.4 (symmetry fit), junctions at y 34.0 + 50.36 k, #e7e7e7 (median 230.7)
  sides     the yellow piping's outer edge is a circle, centre (-268.75, 338.49) r 323.67 (rms 0.19 px), running
            into the vertical x 54.92 at y 338.49; the royal panel's edge is the concentric circle r 318.76 (rms 0.25
            px) into x 50.0: the piping is an even 4.91 px all the way.
  colours   royal #020785 (panels), ornament #120e6f, piping #ddd164, grey #e7e7e7, white base.
"""
import numpy as np

from elements import *  # noqa: F401,F403

_C8 = ["#ffffff", "#020785", "#ddd164", "#120e6f"]
_AX = 209.2
_P8, _K8 = 50.36, 0.8927
_YC = _P8 / 2
_XO, _PITCH, _WID, _INSET, _GAP = -57.87, 13.10, 6.96, 3.43, 0.853
_DW, _DH = 3.41, 4.07


def _p8(P, x0=0.0, ax=_AX, dy=0.5):
    """Reference px to panel units, the axis `ax` on the panel centre. The ornament was measured in pixel-index
    coordinates (dy 0.5 turns a row index into its position), as were the side edges' rows (their x are edge positions), where
    the side panels are symmetric about the image centre, 208.5 (edges 49.97 and 367.04, piping 54.93 and 362.07).
    The reference's ornament sits 1.2 px right of that centre; the template centres both."""
    P = np.asarray(P, float)
    return np.c_[50 + (P[:, 0] + x0 - ax) * 100 / 417, (P[:, 1] + dy) * 125 / 626]


def _clip(P, axis, lo, hi):
    """Sutherland-Hodgman against lo <= P[:, axis] <= hi (keeps straight sides straight)."""
    out = [np.asarray(p, float) for p in P]
    for side in (lo, hi):
        if not out:
            break
        inside = (lambda q: q[axis] >= side) if side == lo else (lambda q: q[axis] <= side)
        res = []
        for i in range(len(out)):
            a, b = out[i - 1], out[i]
            if inside(b):
                if not inside(a):
                    t = (side - a[axis]) / (b[axis] - a[axis])
                    res.append(a + t * (b - a))
                res.append(b)
            elif inside(a):
                t = (side - a[axis]) / (b[axis] - a[axis])
                res.append(a + t * (b - a))
        out = res
    return out


def _ornament(x0, first, last, y_lo, y_hi):
    """Cells with junctions at first + P k (k = 0..), centred on x0, clipped to rows y_lo..y_hi and the panel."""
    out = []
    for P in _cell_polys():
        for j in np.arange(first, last + 0.01, _P8):
            Q = _clip(P + [0, j], 1, max(y_lo, 0.0), min(y_hi, 626.0))
            if len(Q) >= 3:
                out.append(_p8(Q, x0))
    return out


def _cell_polys():
    """The cell's pieces once each: the strokes span the whole cell and are mirrored left-right only; the small
    pieces sit in the upper half and are mirrored both ways; the side diamond on the junction row is drawn once."""
    out = []
    for i in range(3):
        xo = _XO + _PITCH * i
        xi, f = xo + _WID, xo + _INSET
        top = _K8 * (_YC - _GAP)
        h = (f - xo) / _K8
        S = np.array([[xo + top, _GAP], [xi + top, _GAP], [xi, _YC], [xi + top, _P8 - _GAP], [xo + top, _P8 - _GAP],
                      [f, _YC + h], [f, _YC - h]])
        out += [S, (S * [-1, 1])[::-1]]
    dia = lambda cx, cy: np.array([[cx, cy - _DH], [cx + _DW, cy], [cx, cy + _DH], [cx - _DW, cy]])
    half = [np.array([[-0.97, 5.63], [-0.97, 12.50], [-7.17, 12.50]]),
            np.array([[-49.24, _GAP], [-42.65, _GAP], [-49.24, 8.24]])]
    for T in half:
        for sx in (1, -1):
            for fy in (False, True):
                Q = T * [sx, 1]
                if fy:
                    Q = np.c_[Q[:, 0], _P8 - Q[:, 1]]
                out.append(Q[::-1] if (sx < 0) != fy else Q)
    out += [dia(0, 17.70), dia(0, _P8 - 17.70), dia(-53.38, 0), dia(53.38, 0)]
    return out


_R_IN, _R_OUT, _CC = 318.76, 323.67, np.array([-268.75, 338.49])


def _edge(r, y0, y1, step=0.6):
    """The side edge of radius r from row y0 down to row y1: the circle above the centre row, then straight down."""
    ys = np.linspace(y0, min(y1, _CC[1]), max(2, int((min(y1, _CC[1]) - y0) / step) + 1))
    pts = np.c_[_CC[0] + np.sqrt(r ** 2 - (ys - _CC[1]) ** 2), ys]
    if y1 > _CC[1]:
        pts = np.vstack([pts, [[_CC[0] + r, y1]]])
    return pts


def _y_at(r, x):
    return _CC[1] - np.sqrt(r ** 2 - (x - _CC[0]) ** 2)


@el(8, "White chevron band with royal sides", PA, "panel", colors=_C8, role="a", mirror=True, z=3, texture=["none", 0, 0])
def _(k):
    x0 = -3.0
    E = _edge(_R_IN, _y_at(_R_IN, x0), 630)
    P = np.vstack([E, [[x0, 630]]])
    k.poly(_clip(_clip(_p8(P, ax=208.5), 0, 0, 100), 1, 0, 125))


@el("008p", "Yellow piping on the royal side panels", PA, "panel", role="b", mirror=True, z=4)
def _(k):
    x0 = -3.0
    A = _edge(_R_OUT, _y_at(_R_OUT, x0), 630)
    B = _edge(_R_IN, _y_at(_R_IN, x0), 630)
    P = np.vstack([A, B[::-1]])
    k.poly(_clip(_clip(_p8(P, ax=208.5), 0, 0, 100), 1, 0, 125))


@el("008o", "Blue chevron ornament band", MA, "panel", role="l", z=2)
def _(k):
    for Q in _ornament(_AX, 25.10 - _P8, 25.10 + 5 * _P8, -1, 254.0) + _ornament(_AX, 362.97 - _P8, 362.97 + 6 * _P8, 335.8, 627):
        k.poly(_clip(Q, 0, 0, 100))


@el("008g", "Grey chevron ornament column", MA, "panel", role="#e7e7e7", mirror=True, z=1)
def _(k):
    for Q in _ornament(_AX - 137.4, 34.0 - _P8, 34.0 + 12 * _P8, -1, 627):
        Q = _clip(Q, 0, 0, 100)
        if len(Q) >= 3:
            k.poly(Q)
