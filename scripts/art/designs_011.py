"""Design 11: navy shirt with a stepped blue bar pattern, white Y-shaped side sweeps and red crescent blades.

Reference "esport template/images/003_688628599321108149.jpg" (711 x 1001 px; the last column and the first and last
rows are a light frame line). Mirrored about x 354.5 px (white, red and the bar pattern all mirror best there). The
logos, lettering, the star rule and the mock-up outlines (sleeve box, body outline, collar line, hem line) are not
drawn; the thin outlines were inpainted away before measuring, so the shapes run on underneath them.

Measured, not traced (scratchpad d011/: clean.py, trans.py, prof.py, spec.json). Pixel-index coordinates; _p11 turns
them into panel units (x 50 + (x - 354.5) 100/710, y (y + 0.5) 125/1001).
  colours   navy #01014b (median), blue bars #043195, white #ffffff, red #fd0102
  shapes    checks/fit_shapes.py (organic, smooth 2 px, worst fit 0.60 px) on the cleaned image: one white Y per side
            (from the collar down to the hem, with a branch out to the armpit) and two red blades a side; numbers in
            ref_data/d011.json (fit units x*100/710, y*125/1001). Where a mock-up line crossed a shape its outline is
            re-made from the fitted sides: the sleeve line on the sweep's top edge (one smooth cubic on the two
            tangents), the body outline at the Y's crotch and the lower red tip (sides run on to a sharp point), the
            hem line (sides run on straight off the panel) and the collar (the sweep's end cut by the collar curve)
  yoke      plain navy above the white sweep's top edge and inside the collar (no bars there); the collar edge is a
            superellipse |x - 354.5|^n / a^n + |y - yc|^n / b^n = 1 fitted to the collar line: a 110.11, b 167.08,
            yc -22.78, n 2.117 (rms 0.58 px, the line's own width)
  bars      columns every P = 18.099 px (Fourier over y 540-990, all clean columns), the axis in the gap between two;
            each column a stepped spindle: wide 11.9 px (area of the averaged profile) over 2 x 29.15 px, medium
            7.25 px over 2 x 47.55 px, then two hairlines 1.2 px wide at +-1.55 px through the rest (two peaks of the
            averaged thin-zone profile). Repeat down PY = 138.79 px. Spindle centres step by 8.32 px from column to
            column, down for four columns and back up for four (k = 0..7 from the axis: 0,1,2,3,3,2,1,0 steps), the
            first at y 71.55 (transition crossings of ~300 column profiles, spread 0.3-1.0 px).
            Drawn in place as a piece (no square tile fits 8 columns x 1 repeat without drifting at the sides).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d011.json")) as _f:
    _D11 = json.load(_f)

_C11 = ["#01014b", "#ffffff", "#fd0102", "#ffffff"]
_AX, _W, _H = 354.5, 710.0, 1001.0
_FX, _FY = 0.5 * 100 / _W, 0.5 * 125 / _H  # fit units are pixel indices * 100/710, 125/1001: shift to pixel centres


def _p11(P):
    P = np.asarray(P, float)
    return np.c_[50 + (P[:, 0] - _AX) * 100 / _W, (P[:, 1] + 0.5) * 125 / _H]


def _ring(r, step=0.2):
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
    return np.array(pts) + [_FX, _FY]


def _bleed(P, lo=0.3, hi=99.7, ylo=0.3, yhi=124.7, out=1.5):
    """Points the fit put on the image border are pushed past the panel edge, so shapes run off it cleanly."""
    P = P.copy()
    P[P[:, 0] < lo, 0] = -out
    P[P[:, 1] < ylo, 1] = -out
    P[P[:, 1] > yhi, 1] = 125 + out
    return P


def _open(P, drop):
    """The ring with one dropped run taken out: the kept points in order, from just after the gap to just before it."""
    n = len(P)
    i = next(i for i in range(n) if drop[i - 1] and not drop[i])
    K = P[np.r_[i:n, 0:i]]
    return K[~drop[np.r_[i:n, 0:i]]]


def _tan(K, at_end, L=1.5):
    """Outward unit direction at one end of an open run, over its last L units."""
    Q = K[::-1] if at_end else K
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]
    j = int(np.searchsorted(d, L))
    v = Q[0] - Q[j]
    return v / np.linalg.norm(v)


def _meet(p, u, q, v):
    t = np.linalg.solve(np.array([u, -v]).T, q - p)
    return p + t[0] * u


def _mend(P, c, r, sharp):
    """Re-make the outline within r of c (where a mock-up line crossed it): the two sides run on along their own
    tangents and meet at a sharp point (a cusp or needle tip), or are joined by one smooth cubic."""
    K = _open(P, np.hypot(*(P - c).T) < r)
    a, b = K[-1], K[0]
    ua, ub = _tan(K, True), _tan(K, False)
    if sharp:
        return np.vstack([K, [_meet(a, ua, b, ub)]])
    h = np.linalg.norm(b - a) / 3
    t = np.linspace(0, 1, 24)[1:-1, None]
    c1, c2 = a + ua * h, b + ub * h
    B = (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * b
    return np.vstack([K, B])


def _hem(P, y_cut=121.0):
    """The mock-up hem line crossed the shapes at y 122.4: their sides run on straight below y_cut, off the panel."""
    K = _open(P, P[:, 1] > y_cut)
    a, b = K[-1], K[0]
    ua, ub = _tan(K, True, 2.5), _tan(K, False, 2.5)
    return np.vstack([K, [a + ua * (127.5 - a[1]) / ua[1], b + ub * (127.5 - b[1]) / ub[1]]])


def _collar_cut(P, x_from=34.6):
    """The sweep's end at the neck: its two sides run on and are cut exactly by the collar curve."""
    K = _open(P, P[:, 0] > x_from)
    ends = []
    for p, u in ((K[-1], _tan(K, True)), (K[0], _tan(K, False))):
        t = np.arange(0, 6, 0.005)[:, None]
        R = p + t * u
        f = R[:, 1] - (_collar_y((R[:, 0] - 50) * _W / 100 + _AX) + 0.5) * 125 / _H
        i = int(np.nonzero(np.sign(f) != np.sign(f[0]))[0][0])
        ends.append(R[i])
    xs = np.linspace(ends[0][0], ends[1][0], 30)[1:-1]
    cut = np.c_[xs, (_collar_y((xs - 50) * _W / 100 + _AX) + 0.5) * 125 / _H]
    return np.vstack([K, [ends[0]], cut, [ends[1]]])


_WHITE = _bleed(_ring(_D11["white"][0]))
_REDS = [_bleed(_ring(r)) for r in _D11["red"]]

# ── collar (superellipse, px) ──
_CA, _CB, _CYC, _CN = 110.11, 167.08, -22.78, 2.117


def _collar_y(x_px):
    u = np.clip(np.abs(np.asarray(x_px, float) - _AX) / _CA, 0, 1)
    return _CYC + _CB * (1 - u ** _CN) ** (1 / _CN)


# where the mock-up lines crossed the shapes (px): sleeve line on the top edge, body outline at the crotch, hem line
_WHITE = _hem(_collar_cut(_WHITE))
_WHITE = _mend(_WHITE, _p11([[73, 165]])[0], 1.3, sharp=False)
_WHITE = _mend(_WHITE, _p11([[76, 236]])[0], 1.0, sharp=True)
_REDS = [_REDS[0], _mend(_hem(_REDS[1]), _p11([[152, 779]])[0], 1.0, sharp=True)]


def _top_edge(xs):
    """The white sweep's top edge: the first crossing from above at each x (panel units)."""
    P = _WHITE
    Q = np.roll(P, -1, 0)
    out = []
    for x in xs:
        a, b = P[:, 0] - x, Q[:, 0] - x
        hit = (a * b) < 0
        t = a[hit] / (a[hit] - b[hit])
        y = P[hit, 1] + t * (Q[hit, 1] - P[hit, 1])
        out.append(y.min() if len(y) else np.nan)
    return np.array(out)


def _yoke():
    """Plain navy above the sweep (0.4 units under its top edge) and inside the collar."""
    xs = np.arange(0.0, 45.0, 0.05)
    y0 = _top_edge(xs)
    yt = y0 + 0.4
    xp = (xs - 50) * _W / 100 + _AX
    yc = (_collar_y(xp) + 0.5) * 125 / _H
    ok = ~np.isnan(y0)
    i = int(np.nonzero(ok & (yc >= y0 - 0.02))[0][0])  # where the sweep's top edge ends on the collar
    # the collar from the bottom (axis) back up to that point
    xc = np.linspace(50.3, xs[i], 400)
    cyc = (_collar_y((xc - 50) * _W / 100 + _AX) + 0.5) * 125 / _H
    top = np.c_[xs[:i + 1], yt[:i + 1]][::-1]  # from the collar meeting point back to the left edge
    left = np.array([[-1.5, top[-1][1]], [-1.5, -1.5], [50.3, -1.5]])
    return np.vstack([np.c_[xc, cyc], top, left])


# ── the stepped bar columns, drawn in place (a square tile cannot hold 8 columns x 1 repeat without a 0.4% squeeze,
#    which drifts 1.4 px at the panel sides), left half; the app mirrors them ──
_P, _PY, _STEP, _Y0 = 18.099, 138.79, 8.32, 71.55
_WIDE, _WIDE_H = 11.9, 29.15
_MED, _MED_H = 7.25, 47.55
_HAIR, _HAIR_C = 1.2, 1.55


def _bars(k):
    for c in range(-21, 0):  # column c: centre at the axis + (c + 0.5) P, step index from the axis
        x = _AX + (c + 0.5) * _P
        j = c % 8
        for s in (-1, 1):  # the two hairlines, top to bottom
            xc = x + s * _HAIR_C
            k.poly(_p11([[xc - _HAIR / 2, -15], [xc + _HAIR / 2, -15], [xc + _HAIR / 2, 1015], [xc - _HAIR / 2, 1015]]))
        for n in range(-2, 9):
            yc = _Y0 + _STEP * min(j, 7 - j) + n * _PY
            if yc + _MED_H < -12 or yc - _MED_H > 1013:
                continue
            w2, m2, hw, hm = _WIDE / 2, _MED / 2, _WIDE_H, _MED_H
            k.poly(_p11([[x - m2, yc - hm], [x + m2, yc - hm], [x + m2, yc - hw], [x + w2, yc - hw], [x + w2, yc + hw],
                         [x + m2, yc + hw], [x + m2, yc + hm], [x - m2, yc + hm], [x - m2, yc + hw], [x - w2, yc + hw],
                         [x - w2, yc - hw], [x - m2, yc - hw]]))


@el(11, "Navy bars with white sweeps and red blades", PA, "panel", colors=_C11, role="a", mirror=True, z=3,
    texture=["none", 0, 0])
def _(k):
    k.poly(_WHITE)


@el("011y", "Plain navy yoke and collar", PA, "panel", role="m", mirror=True, z=1)
def _(k):
    k.poly(_yoke())


@el("011p", "Stepped blue bar columns", PA, "panel", role="#043195", mirror=True, z=0)
def _(k):
    _bars(k)


@el("011r", "Red crescent blades", BL, "panel", role="b", mirror=True, z=4)
def _(k):
    for R in _REDS:
        k.poly(R)
