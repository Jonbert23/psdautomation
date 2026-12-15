"""Design 82: black jersey with a dark-grey symmetric deco stripe composition (zigzag chevrons down the middle, a
long double line from each shoulder to the waist, fanned stripes on the sides, a medallion at the centre) and cyan
striped side strips (reference "esport template/images/127_962222276630070589.jpg", 653 x 939 px). The white
background, the black mock-up edges and the torn outline around the jersey are left out.

Measured (scratchpad d082/: s1-s7.py). Panel units = (x + 5.5) * 100/653, y * 125/939: the art's mirror axis is at
x 321.0 px (97.5% of grey pixels match their mirror image), shifted 5.5 px onto the panel centre. The art is also
mirrored top to bottom about y 471.5 px (92.8% match; the zigzag slopes flip sign exactly), so one quarter is built
from measurements on the four-way averaged quarter and mirrored both ways; only the cyan strips are not mirrored
top to bottom.
  colours   black #020202, grey #1b1b1b, cyan #4bb5b0 (medians).
  chevrons  zigzag rows across the middle, vertical period 28.75 px, grey half of it (14.4 px); slopes per leg from
            column cross-correlation (px dy/dx, axis outward): -1.17 to x 244, +0.36 to x 206, -0.55 to x 178, then
            +1.0; stripe centres at the axis y = 28.4 + 28.75 n.
  double    the long line from the shoulder to the waist: x = 150 + 0.3045 (y - 158) px (Hough, four parallel edges
  line      agree to 0.03); across it (profile along the line): grey 9.4 px, black 4.2, grey 5.2, black 5.2.
  sides     stripes fanning from steep at the top to flatter at the waist (FFT per patch: 73 deg at y 180, 40 deg at
            y 415; period 17 -> 25 px; grey 42%).
  cap       vertical bars at the top centre: x 247-263, 276-292 px and a centre block from x 305 (bars y 18-78).
  medallion my own deco motif inside the measured envelope (diamond from the axis at y 215 to x 236 at y 300, box
            down to the waist): nested chevrons, converging rays, a bar at y 335-341, a barred bracket (y 347-425,
            to x 263) and a starburst at the centre.
  cyan      strips along each side from y 290 px: inner edge x = 64 - 41 exp(-(y - 300)/60) px (fitted to row scans,
            within 2.5 px), my own thin black stripes on them: period 19 px, black 22%, at 48 deg (FFT).
"""
import numpy as np

from elements import *  # noqa: F401,F403

_W, _H = 653, 939
_AX, _AY = 321.0, 471.5  # mirror axes (px)
_C82 = ["#020202", "#4bb5b0", "#1b1b1b", "#ffffff"]


def _u(P):
    P = np.asarray(P, float)
    return np.c_[(P[:, 0] + 5.5) * 100 / _W, P[:, 1] * 125 / _H]


def _mx(P):
    P = np.asarray(P, float)
    return np.c_[2 * _AX - P[:, 0], P[:, 1]][::-1]


def _my(P):
    P = np.asarray(P, float)
    return np.c_[P[:, 0], 2 * _AY - P[:, 1]][::-1]


def _four(P):
    """A quarter piece and its three mirror images (px)."""
    return [P, _mx(P), _my(P), _mx(_my(P))]


# ───────── clipping ─────────
def _clip_half(P, a, b, c):
    """Keep the part of polygon P where a x + b y <= c (Sutherland-Hodgman)."""
    out = []
    n = len(P)
    for i in range(n):
        p, q = P[i - 1], P[i]
        fp, fq = a * p[0] + b * p[1] - c, a * q[0] + b * q[1] - c
        if fq <= 0:
            if fp > 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp <= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out) if len(out) >= 3 else None


def _edges(C):
    """Half-planes (a, b, c) of a convex polygon (any winding), inside = a x + b y <= c."""
    C = np.asarray(C, float)
    s = np.sign(np.sum(C[:, 0] * np.roll(C[:, 1], -1) - np.roll(C[:, 0], -1) * C[:, 1]))
    H = []
    for i in range(len(C)):
        p, q = C[i], C[(i + 1) % len(C)]
        d = q - p
        nrm = np.array([d[1], -d[0]]) * s  # outward
        H.append((nrm[0], nrm[1], nrm @ p))
    return H


def _clip(P, C):
    for a, b, c in _edges(C):
        if P is None:
            return None
        P = _clip_half(np.asarray(P, float), a, b, c)
    return P


def _minus(P, C):
    """P minus convex C: a list of pieces."""
    out = []
    R = np.asarray(P, float)
    for a, b, c in _edges(C):
        o = _clip_half(R, -a, -b, -c)
        if o is not None:
            out.append(o)
        R = _clip_half(R, a, b, c)
        if R is None:
            break
    return out


def _area(V):
    V = np.asarray(V)
    return 0.5 * abs(np.sum(V[:, 0] * np.roll(V[:, 1], -1) - np.roll(V[:, 0], -1) * V[:, 1]))


# ───────── the long double line ─────────
def _lb(y, dx=0.0):
    return 150 + 0.3045 * (y - 158) + dx


_KOFF = 1 / 0.9566  # horizontal offset per px measured across the line
_OUT = (-9.4 * _KOFF, 0.0)            # grey 9.4 px
_THIN = (4.2 * _KOFF, 9.4 * _KOFF)    # black 4.2, grey 5.2
_C_IN = 14.6 * _KOFF                  # black 5.2, then the chevrons
_S_OUT = -14.6 * _KOFF                # the side stripes stop 5.2 px outside the line


def _band_along(d0, d1, y0=-30, y1=_AY):
    return np.array([[_lb(y0, d0), y0], [_lb(y0, d1), y0], [_lb(y1, d1), y1], [_lb(y1, d0), y1]])


def _double_line():
    out = []
    for d0, d1 in (_OUT, _THIN):
        P = _band_along(d0, d1)
        # the top and bottom halves meet at the waist: extend each past the axis line by the mirrored part
        for Q in (P, _mx(P)):
            out.append(Q)
            out.append(_my(Q))
    return out


# ───────── zone limits ─────────
def _zone_c():
    """The middle zone between the two double lines (top half), convex."""
    y0, y1 = -30, _AY
    return np.array([[_lb(y0, _C_IN), y0], [2 * _AX - _lb(y0, _C_IN), y0], [2 * _AX - _lb(y1, _C_IN), y1], [_lb(y1, _C_IN), y1]])


_MED = np.array([[_AX, 215], [236, 300], [236, _AY + 1], [2 * _AX - 236, _AY + 1], [2 * _AX - 236, 300]])
# the chevron rows stop 5 px outside the medallion's envelope (the black gap round it)
_MED_G = np.array([[_AX, 215 - 5 * 1.414], [231, 300 - 5 * 0.414], [231, _AY + 1], [2 * _AX - 231, _AY + 1],
                   [2 * _AX - 231, 300 - 5 * 0.414]])
_CAP = np.array([[240, -30], [2 * _AX - 240, -30], [2 * _AX - 240, 84], [_AX, 106], [240, 84]])  # with the block's point


# ───────── zigzag chevrons (full width, top half) ─────────
_KX = [321.0, 244.0, 206.0, 178.0, 60.0]
_KS = [-1.17, 0.36, -0.55, 1.0]  # dy/dx of each leg, axis outward (x decreasing)


def _f(x):
    """Rise of a chevron row's centre at x (px) relative to the axis."""
    y = 0.0
    for i in range(4):
        a, b = _KX[i], _KX[i + 1]
        if x >= b:
            return y + _KS[i] * (x - a)
        y += _KS[i] * (b - a)
    return y


def _chevrons():
    xs = np.array(_KX[::-1] + [2 * _AX - v for v in _KX[1:]])
    fy = np.array([_f(min(x, 2 * _AX - x)) for x in xs])
    out = []
    C = _zone_c()
    for n in range(-6, 18):
        c = 28.4 + 28.75 * n
        # one convex quad per leg (they share their vertical ends), so clipping never leaves bridging slivers
        for i in range(len(xs) - 1):
            P = np.array([[xs[i], c + fy[i] - 7.2], [xs[i + 1], c + fy[i + 1] - 7.2],
                          [xs[i + 1], c + fy[i + 1] + 7.2], [xs[i], c + fy[i] + 7.2]])
            P = _clip(P, C)
            if P is None:
                continue
            for Q in _minus(P, _CAP):
                for R in _minus(Q, _MED_G):
                    if _area(R) > 8:
                        out.append(R)
    return out


# ───────── side stripes (left top quarter) ─────────
def _side():
    ys = np.arange(-30, _AY + 0.1, 5.0)
    t = np.clip((ys - 180) / (415 - 180), 0, 1)
    th = np.radians(73 - 33 * t)
    per = 17 + 8 * t
    h = per / np.sin(th)  # horizontal spacing
    # the stripe family: x_i(y) = X0(y) + i h(y), X0 following the local slope (dx/dy = -cot th)
    dX = -1 / np.tan(th)
    X0 = 59.5 + np.concatenate([[0], np.cumsum((dX[1:] + dX[:-1]) / 2 * np.diff(ys))])
    X0 -= np.interp(180, ys, X0) - 59.5
    zone = np.array([[-40, -30], [_lb(-30, _S_OUT), -30], [_lb(_AY, _S_OUT), _AY], [-40, _AY]])
    out = []
    for i in range(-40, 40):
        xc = X0 + i * h
        hw = 0.42 * h / 2
        P = np.vstack([np.c_[xc - hw, ys], np.c_[xc + hw, ys][::-1]])
        Q = _clip(P, zone)
        if Q is not None and _area(Q) > 1:
            out.append(Q)
    return out


# ───────── cap and medallion (left half; mirrored by _mx) ─────────
def _rect(x0, y0, x1, y1):
    return np.array([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], float)


def _wedge(apex, far, w):
    """A ray from apex (a point) to far (w wide there)."""
    apex, far = np.asarray(apex, float), np.asarray(far, float)
    d = far - apex
    n = np.array([-d[1], d[0]]) / np.linalg.norm(d) * w / 2
    return np.array([apex, far + n, far - n])


def _thick(p, q, w):
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = (q - p) / np.linalg.norm(q - p)
    n = np.array([-d[1], d[0]]) * w / 2
    return np.array([p + n, q + n, q - n, p - n])


def _cap_med():
    A = _AX  # pieces end on the axis; their mirror images join them inside the same path (no seam, no notch)
    out = [_rect(247, -30, 263, 78), _rect(276, -30, 292, 78),
           np.array([[305, -30], [A, -30], [A, 100], [305, 88]])]
    # medallion: two nested chevrons under the diamond's upper edges (slope 1 in px), then the diamond with rays
    for o0, o1 in ((0.0, 7.0), (12.0, 19.0)):
        # bands parallel to the envelope's upper edge (45 deg in px), o0-o1 px inside it, ending at y 300
        a0, a1 = 215 + o0 * 1.414, 215 + o1 * 1.414
        band = np.array([[A, a0], [A, a1], [_AX - (300 - a1), 300], [_AX - (300 - a0), 300]])
        band = _clip(band, np.array([[236, 200], [A, 200], [A, 300], [236, 300]]))
        if band is not None:
            out.append(band)
    out.append(np.array([[A, 258], [A, 265], [287, 300], [A, 335], [A, 342], [280, 300]]))  # diamond outline (left)
    for xf in (296, 306, 314):
        w = _clip(_wedge([_AX, 334], [xf, 266 + (xf - 280) * 0.9], 4.0), np.array([[_AX, 262], [283, 300], [_AX, 338]]))
        if w is not None:
            out.append(w)
    out.append(_rect(291, 335, A, 341))  # bar
    # bracket: an outline frame with three bars inside and a centre spike
    out.append(np.vstack([[263, 347], [A, 347], [A, 353], [269, 353], [269, 404], [300, 419], [A, 419], [A, 425], [298, 425], [263, 408]]))
    for x in (276, 288, 300):
        out.append(_rect(x, 358, x + 6, 406 + (x - 276) * 0.4))
    out.append(np.array([[313, 358], [A, 358], [A, 418]]))
    # starburst at the centre of the medallion (the waist)
    for xf, yf in ((252, 440), (272, 434), (292, 431), (309, 430), (246, 456)):
        out.append(_wedge([_AX, _AY], [xf, yf], 6.0))
    return out


_MOTIF = np.array([[_AX, 218], [246, 300], [256, 345], [258, 432], [2 * _AX - 258, 432], [2 * _AX - 256, 345],
                   [2 * _AX - 246, 300]])


_BURST = np.array([[_AX, 425], [236, 445], [236, _AY + 1], [_AX, _AY + 1]])  # kept clear for the starburst


def _med_fill():
    """Stripes parallel to the double line filling the medallion's envelope around the motif (as the reference's
    diagonal stripes there): period 20 px, grey 45%, left half; their mirror images come from _four."""
    d = np.array([0.3045, 1.0]) / np.hypot(0.3045, 1.0)
    nrm = np.array([d[1], -d[0]])
    left = np.array([[236, 300], [_AX, 215], [_AX, _AY], [236, _AY]])
    out = []
    for i in range(-30, 30):
        c = np.array([_AX, _AY]) + nrm * (20 * i)
        Q = _clip(_thick(c - d * 400, c + d * 400, 9.0), left)
        if Q is None:
            continue
        for R in _minus(Q, _MOTIF):
            for R2 in _minus(R, _BURST):
                if _area(R2) > 25:
                    out.append(R2)
    return out


# ───────── cyan strips ─────────
def _xin(y):
    return 64 - 41 * np.exp(-(np.asarray(y, float) - 300) / 60)


def _strip():
    ys = np.arange(290, 950.1, 2.0)
    return np.vstack([[[-40, 290]], np.c_[_xin(ys), ys], [[-40, 950]]])


def _strip_lines():
    """Thin black stripes on the left strip (period 19 px, black 4.2 px, at 48 deg): straight diagonals down to
    y 480 px, then stacked V chevrons (apex x 32 px)."""
    S = _strip()
    top = np.array([[-40, 280], [120, 280], [120, 480], [-40, 480]])
    bot = np.array([[-40, 480], [120, 480], [120, 960], [-40, 960]])
    a = np.radians(48)
    d = np.array([np.cos(a), -np.sin(a)])  # up and to the right
    nrm = np.array([-d[1], d[0]])
    out = []
    for i in range(-80, 80):
        c = nrm * (19 * i + 6.0)
        Q = _clip(_thick(c - d * 800, c + d * 800, 4.2), S)
        Q = _clip(Q, top) if Q is not None else None
        if Q is not None and _area(Q) > 0.5:
            out.append(Q)
    # below: stacked V chevrons (apex down at x 32 px), legs at 48 deg, so neighbours stay parallel
    hv = 2.1 / np.cos(a)  # half the band measured vertically
    for j in range(-1, 20):
        A = np.array([32.0, 480 + 28.4 * j + 10])
        for sgn in (-1, 1):
            e = np.array([sgn * np.cos(a), -np.sin(a)]) * 150
            P = np.array([A + [0, -hv], A + e + [0, -hv], A + e + [0, hv], A + [0, hv]])
            Q = _clip(P, S)
            Q = _clip(Q, bot) if Q is not None else None
            if Q is not None and _area(Q) > 0.5:
                out.append(Q)
    return out


@el(82, "Black deco stripes with cyan side strips", PA, "panel", colors=_C82, role="a", mirror=True, z=6,
    texture=["none", 0, 0])
def _(k):
    k.poly(_u(_strip()))


@el("082k", "Black lines on the cyan strips", PA, "panel", role="m", mirror=True, z=7)
def _(k):
    for P in _strip_lines():
        k.poly(_u(P))


@el("082s", "Fanned grey side stripes", PA, "panel", role="b", mirror=False, z=2)
def _(k):
    for P in _side():
        for Q in (P, _mx(P), _my(P), _mx(_my(P))):
            k.poly(_u(Q))


@el("082v", "Grey double lines shoulder to waist", PA, "panel", role="b", mirror=False, z=3)
def _(k):
    for P in _double_line():
        k.poly(_u(P))


@el("082c", "Grey zigzag chevrons", PA, "panel", role="b", mirror=False, z=3)
def _(k):
    for P in _chevrons():
        k.poly(_u(P))
        k.poly(_u(_my(P)))


@el("082d", "Grey cap bars and medallion", MA, "panel", role="b", mirror=False, z=4)
def _(k):
    for P in _cap_med() + _med_fill():
        for Q in _four(P):
            k.poly(_u(Q))
