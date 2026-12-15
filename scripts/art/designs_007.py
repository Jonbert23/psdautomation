"""Design 7: tan H stripes with a chevron yoke and herringbone parquet (the user's reference image #44, 736 x 1068).

Every number is a measurement of the reference in its own pixels (converted to panel units by _p7); the lettering,
the dot row under it and the crest are not drawn. Mirrored about x 368.05 (the stripes' outlines, measured both
sides: 368.05 and 368.07; the yoke apex 367.5).
  yoke       tan above a black line: top edge y = 76.96 + 0.3234 |x - axis| (four edge fits, rms 0.13-0.18 px),
             5.80 px thick (vertical)
  stripes    three tan stripes, black lines 4.39 px wide centred 45.17 (centre stripe) and 114.70 / 205.03 (side
             stripes) from the axis; side stripe centre 159.85 from the axis
  crossbar   the white stripes stop at a black line y 418.00-422.19 and start again under one at y 575.94-580.01;
             tan between (an H), with no black down the stripe edges there
  rails      two lines 68.6 px apart in every stripe (34.3 either side of its centre), 3.0 px wide
  parquet    between the rails, a darker tan; herringbone lines 1.5 px wide at 45 degrees (in pixels; structure
             tensor 44.5-45.5), repeating every P = 14.057 px down (25 repeats, all three stripes, same phase), on one
             averaged cell (30 repeats):
               long "\\"  y = (x - c) + b + kP, from the left rail to x = c + P/2 (where it meets the next "/")
               long "/"  its mirror;  end stubs "/" y = -(x - c) + b + 1.35 + kP from the left rail to x = c - 27.44
               (where they meet a long "\\"), and their mirror at the right rail
             b = 603.70 in all three stripes (fitted by correlating the rendered lines with the reference, 0.91-0.93)
  colours    white #ffffff, tan #cab8a0, parquet #c5b39d, lines #9c8a74, black #040200
"""
import numpy as np

from elements import *  # noqa: F401,F403

_C7 = ["#ffffff", "#cab8a0", "#c5b39d", "#040200"]
_AX = 368.05
_P = 14.057
_HB = 34.3          # rails from a stripe's centre
_STUB = 1.35        # stub line offset (px, vertical)
_LW, _RW = 1.5, 3.0  # herringbone and rail line widths (px)
_SIDE_C, _CEN_C = _AX - 159.85, _AX
_SIDE_B, _CEN_B = 603.70, 603.70  # one phase for all three (render-vs-reference correlation peaks)
_V = 4.39           # vertical black lines (px)
_D_CEN, _D_IN, _D_OUT = 45.17, 114.70, 205.03
_H1, _H1W = 420.095, 4.19   # black line under the upper white
_H2, _H2W = 577.975, 4.07   # black line over the lower white
_Y0, _YS, _YT = 76.96, 0.3234, 5.80
_BOT = 1072.0


def _p7(P):
    P = np.asarray(P, float)
    return np.c_[(P[:, 0] - _AX) * 100 / 736 + 50, P[:, 1] * 125 / 1068]


def _yoke_mid(x):
    """Centre line of the yoke's black line."""
    return _Y0 + _YT / 2 + _YS * np.abs(np.asarray(x, float) - _AX)


def _rect(k, x0, y0, x1, y1):
    k.poly(_p7([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]))


def _band(k, a, b, w):
    """A straight line from a to b (px), w px wide, square ends."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    n = np.array([-d[1], d[0]]) * w / 2
    k.poly(_p7([a + n, b + n, b - n, a - n]))


def _clip_top(a, b):
    """Cut a segment where it crosses the yoke's black centre line (keeps the part below); None if all above."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    fa, fb = a[1] - _yoke_mid(a[0]), b[1] - _yoke_mid(b[0])
    if fa <= 0 and fb <= 0:
        return None
    if fa < 0 or fb < 0:
        lo, hi = (a, b) if fa < 0 else (b, a)
        for _ in range(40):  # the yoke line has a kink at the axis: bisect rather than solve
            m = (lo + hi) / 2
            if m[1] - _yoke_mid(m[0]) < 0:
                lo = m
            else:
                hi = m
        return (hi, b) if fa < 0 else (a, hi)
    return a, b


def _seg(k, a, b, w):
    s = _clip_top(a, b)
    if s is not None:
        _band(k, s[0], s[1], w)


def _herringbone(k, c, b):
    """The parquet lines and rails of one stripe centred at x = c (px)."""
    xl, xr = c - _HB, c + _HB
    top = _yoke_mid(c) - 2 * _P
    for x in (xl, xr):
        _seg(k, [x, min(_yoke_mid(x), top) - 4], [x, _BOT], _RW)
    xe = c + (_STUB - 4 * _P) / 2   # where a stub meets a long line
    for j in range(int((top - b) // _P) - 4, int((_BOT - b) // _P) + 6):
        o = b + j * _P
        # long lines: "\" from the left rail to c + P/2, "/" mirrored
        _seg(k, [xl, (xl - c) + o], [c + _P / 2, _P / 2 + o], _LW)
        _seg(k, [c - _P / 2, _P / 2 + o], [xr, -(xr - c) + o], _LW)
        # end stubs at the rails
        _seg(k, [xl, -(xl - c) + o + _STUB], [xe, -(xe - c) + o + _STUB], _LW)
        _seg(k, [2 * c - xe, -(xe - c) + o + _STUB], [xr, (xr - c) + o + _STUB], _LW)


@el(7, "Tan H stripes with chevron yoke", SP, "panel", colors=_C7, role="a", mirror=True, z=1, texture=["none", 0, 0])
def _(k):
    # the yoke (left half), down to the middle of its black line
    k.poly(_p7([[-4, -4], [_AX, -4], [_AX, _yoke_mid(_AX) + 0.5], [-4, _yoke_mid(-4) + 0.5]]))
    # the side stripe, the centre stripe's left half and the crossbar, from under the yoke line to the hem
    top_side = _yoke_mid(_AX - _D_IN) - 1  # the yoke rises towards the axis: start at the stripe's higher side
    _rect(k, _AX - _D_OUT, top_side, _AX - _D_IN, _BOT)
    _rect(k, _AX - _D_CEN, _yoke_mid(_AX - _D_CEN) - 1, _AX, _BOT)
    _rect(k, _AX - _D_IN - 1, _H1, _AX - _D_CEN + 1, _H2)


@el("007b", "Parquet fill between the rails", SP, "panel", role="b", mirror=True, z=2)
def _(k):
    for c, x0, x1 in ((_SIDE_C, _SIDE_C - _HB, _SIDE_C + _HB), (_CEN_C, _CEN_C - _HB, _CEN_C)):
        y0 = _yoke_mid(x0) - 1
        k.poly(_p7([[x0, y0], [x1, _yoke_mid(x1) - 1], [x1, _BOT], [x0, _BOT]]))


@el("007c", "Herringbone parquet lines", SP, "panel", role="#9c8a74", mirror=True, z=3)
def _(k):
    _herringbone(k, _SIDE_C, _SIDE_B)


@el("007d", "Centre stripe herringbone", SP, "panel", role="#9c8a74", mirror=False, z=3)
def _(k):
    _herringbone(k, _CEN_C, _CEN_B)


@el("007e", "Black outlines", SP, "panel", role="l", mirror=True, z=4)
def _(k):
    # the yoke line (left half): its own band, 5.80 px tall measured down a column
    x0, x1 = -4.0, _AX
    k.poly(_p7([[x0, _yoke_mid(x0) - _YT / 2], [x1, _yoke_mid(x1) - _YT / 2], [x1, _yoke_mid(x1) + _YT / 2], [x0, _yoke_mid(x0) + _YT / 2]]))
    h = _V / 2
    # the side stripe's outer line, the full height
    x = _AX - _D_OUT
    _rect(k, x - h, _yoke_mid(x), x + h, _BOT)
    # the lines down both sides of the white stripe, broken by the crossbar
    for d in (_D_IN, _D_CEN):
        x = _AX - d
        _rect(k, x - h, _yoke_mid(x), x + h, _H1 + _H1W / 2)
        _rect(k, x - h, _H2 - _H2W / 2, x + h, _BOT)
    # the crossbar's two lines, across the white stripe and the black lines either side
    xa, xb = _AX - _D_IN - h, _AX - _D_CEN + h
    _rect(k, xa, _H1 - _H1W / 2, xb, _H1 + _H1W / 2)
    _rect(k, xa, _H2 - _H2W / 2, xb, _H2 + _H2W / 2)
