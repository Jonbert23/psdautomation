"""Design 116: a black jersey with a red grunge top, a black-outlined red shield that drops into a tall red spike,
three-line frame units of red slash stripes on each side, long red stripes below, and a scratched grunge layer
(black specks and scratches on the red, grey ones on the black, heaviest along the lower sides) (reference
"esport template/images/190_658651514288926574.jpg", 885 x 1201 px). Left out: the "EPS BACKGROUND VECTOR" box.

Units: x = X * 100/885, y = Y * 125/1201 (reference px). Mirrored about x 442.5 px. All numbers in
ref_data/d116.json, measured in scratchpad d116/ from a red-membership mask (R - G) with the grunge specks
median-filtered out (the scratches cut many lines; the lines are continued through them):
  red top   down to y 391.5, cut by the shield's black outline: edges at 151.3 deg, a flat at y 179.2, 145.8 deg
            and 67.6 deg (fitted region edges, angles snapped to the clusters every parallel edge shares).
  shield    the red band: outer edges 145.8 / 151.3 deg on top, 67.6 deg sides, 39 deg lower edges to the point
            at y 690; an inner strip split off by a thin black channel that runs down the side and along the
            lower edge to the centre; the black outline stops in a flat step at y 410.5.
  stripes   all at 52.2 deg (px). Three frame units on one grid (pitch 105.06 px across the stripes, first at
            u 129.8; u = -sin(a) x + cos(a) y): thin line at u, thin line at u + 42.8 (both 2.88 px), joined
            by an upright bar x 225.5-229.5 into an open frame; a 7.9 px bar at u + 58 ending in a cut at x
            247.5 with a raised tab (top at u + 42.4, left edge from x 232.5 to 234.5). The three unit cells
            are one averaged cell. Below them three 10.5 px stripes at u 458.1, 492.3, 526.1: the first runs
            into the spike, the second starts with a round end.
  spike     left edge x = 299 + 0.1036 (y - 696.2), right edge 319.7 + 0.1034 (y - 687.7) to y 874.4, a cut
            step in to x 332.3, then 340.0 + 0.1034 (y - 975.3) to the hem; top cut at 33.8 deg.
  hooks     three bent lines 2.9 px wide: 33.8 deg runs (offsets 348.6 / 357.0 / 365.4) turning into 84.1 deg
            runs (-271.9 / -264.7 / -257.5); ends from half-level scans along each centreline.
  hatch     two 2.9 px lines at 39 deg inside the shield's lower edge.
  grunge    my own seeded texture (not the reference's marks): specks, short curved scratches, splatter
            clusters and a few long scratches, generated to the measured cover per 177 x 100 px cell (0.2 % to
            21 %, heaviest at the lower outer sides), drawn black where it lies on red and grey (#2b2929) on black;
            the amount per 177 x 100 px cell follows the reference's integrated darkness (mean 1 - R/228 on red,
            L/43 on black), with seeded clumping.
  verify    red shapes vs the despeckled reference: IoU 0.939 (black 0.967; top 0.978, shield 0.902, stripes
            0.918, spike 0.950); grunge darkness per 295 x 200 px block mostly within 0.02 of the reference.
"""
import json
import os

import numpy as np
from skimage.draw import polygon as _fill

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d116.json")) as _f:
    _D = json.load(_f)

_W, _H = 885.0, 1201.0
_SX, _SY = 100 / _W, 125 / _H
_AX = 442.5
_XC = 443.8            # centre-line vertices pushed just past the axis so the mirrored copies overlap
_C116 = ["#000000", "#e42027", "#2b2929", "#ffffff"]


def _u(P):
    return np.asarray(P, float) * [_SX, _SY]


def _clip(P, f):
    """Sutherland-Hodgman against the half-plane f(p) >= 0 (f linear)."""
    out = []
    n = len(P)
    for i in range(n):
        p, q = P[i - 1], P[i]
        fp, fq = f(p), f(q)
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out) if out else np.zeros((0, 2))


def _panel(P, half=True):
    """Clip a px polygon to the panel (and to the left half + overlap for mirrored pieces)."""
    P = np.asarray(P, float)
    for f in (lambda p: p[0], lambda p: p[1], lambda p: _H - p[1], lambda p: (_XC if half else _W) - p[0]):
        if len(P) < 3:
            break
        P = _clip(P, f)
    return P


def _centre(P):
    P = np.asarray(P, float).copy()
    P[np.abs(P[:, 0] - _AX) < 0.01, 0] = _XC
    return P


# ───────── stripe frame (52.2 deg) ─────────

_A = np.radians(_D["stripe_angle"])
_E = np.array([np.cos(_A), np.sin(_A)])
_N = np.array([-np.sin(_A), np.cos(_A)])


def _at_x(u, X, e=_E, n=_N):
    """Point on the line {p.n = u} (direction e) at x = X."""
    t = (X - u * n[0]) / e[0]
    return t * e + u * n


def _at_t(u, t):
    return t * _E + u * _N


def _unit(c):
    U = _D["units"]
    h, H = U["thin_w"] / 2, U["thick_w"] / 2
    a1, a2, b = c, c + U["thin2"], c + U["thick"]
    xi, xo = U["vert_x"]
    frame = [_at_x(a1 - h, -20), _at_x(a1 - h, xo), _at_x(a2 + h, xo), _at_x(a2 + h, -20),
             _at_x(a2 - h, -20), _at_x(a2 - h, xi), _at_x(a1 + h, xi), _at_x(a1 + h, -20)]
    tt = c + U["tab_top"]
    tx0, tx1 = U["tab_x"]
    bar = [_at_x(b - H, -20), _at_x(b - H, tx0), _at_x(tt, tx1), _at_x(tt, U["cut_x"]),
           _at_x(b + H, U["cut_x"]), _at_x(b + H, -20)]
    return [np.array(frame), np.array(bar)]


def _spike_left(y):
    x0, y0, s = _D["spike"]["left"]
    return x0 + s * (y - y0)


def _lower_stripes():
    L = _D["lower"]
    h = L["w"] / 2
    out = []
    for i, (c, rt) in enumerate(zip(L["centres"], L["round_start_t"])):
        if rt is None:
            P = np.array([_at_x(c - h, -20), _at_x(c - h, 700), _at_x(c + h, 700), _at_x(c + h, -20)])
        else:   # round start: R edge out, L edge back, half circle around the start
            Cc = _at_t(c, rt)
            arc = [Cc + h * (np.cos(f) * _N - np.sin(f) * _E) for f in np.linspace(0, np.pi, 25)[1:-1]]
            P = np.array([_at_t(c - h, rt), _at_x(c - h, 700), _at_x(c + h, 700), _at_t(c + h, rt)] + arc)
        if i == 0:   # runs into the spike: stop 5 px inside its left edge
            P = _clip(P, lambda p: _spike_left(p[1]) + 5 - p[0])
        out.append(P)
    return out


def _stripes():
    out = []
    for c in _D["units"]["c"]:
        out += _unit(c)
    return out + _lower_stripes()


# ───────── shield, spike, hooks, hatch ─────────

def _line_x(spec, y):
    x0, y0, s = spec
    return x0 + s * (y - y0)


def _spike():
    S = _D["spike"]
    tx, ty, ta = S["top"]
    k = np.tan(np.radians(ta))

    def top_meet(spec):        # top line y = ty + k (x - tx) with x = x0 + s (y - y0)
        x0, y0, s = spec
        y = (ty + k * (x0 - s * y0 - tx)) / (1 - k * s)
        return [x0 + s * (y - y0), y]
    (n1x, n1y), (n2x, n2y) = S["notch"]
    x0, y0, s = S["right_low"]
    y2 = y0 + (n2x - x0) / s
    return np.array([top_meet(S["left"]), top_meet(S["right_up"]), [_line_x(S["right_up"], n1y), n1y], [n2x, n2y],
                     [n2x, y2], [_line_x(S["right_low"], _H + 10), _H + 10], [_line_x(S["left"], _H + 10), _H + 10]])


def _lines_meet(p1, d1, p2, d2):
    A = np.array([d1, -d2]).T
    t = np.linalg.solve(A, np.asarray(p2) - np.asarray(p1))
    return np.asarray(p1) + t[0] * np.asarray(d1)


def _dir(deg):
    r = np.radians(deg)
    return np.array([np.cos(r), np.sin(r)])


def _hooks():
    Hk = _D["hooks"]
    h = Hk["w"] / 2
    ed, ev, ec = _dir(Hk["diag_angle"]), _dir(Hk["vert_angle"]), _dir(Hk["end_cut_angle"])
    nd, nv = np.array([-ed[1], ed[0]]), np.array([-ev[1], ev[0]])
    out = []
    for ud, uv, s, e in zip(Hk["diag_u"], Hk["vert_u"], Hk["start"], Hk["end"]):
        hz = np.array([1.0, 0.0])
        up, lo = (ud - h) * nd, (ud + h) * nd          # upper (outer) and lower (inner) diagonal edges
        ro, ri = (uv - h) * nv, (uv + h) * nv          # right (outer) and left (inner) upright edges
        out.append(np.array([_lines_meet(up, ed, s, hz), _lines_meet(up, ed, ro, ev), _lines_meet(ro, ev, e, ec),
                             _lines_meet(ri, ev, e, ec), _lines_meet(ri, ev, lo, ed), _lines_meet(lo, ed, s, hz)]))
    return out


def _hatch():
    Ht = _D["hatch"]
    h = Ht["w"] / 2
    out = []
    for p, q in Ht["lines"]:
        p, q = np.asarray(p, float), np.asarray(q, float)
        d = (q - p) / np.linalg.norm(q - p)
        n = np.array([-d[1], d[0]]) * h
        out.append(np.array([p - n, q - n, q + n, p + n]))
    return out


def _red_left():
    """Every red shape of the left half, in px (for the grunge masks)."""
    return ([_centre(_D["red_top"]), _centre(_D["band"]), _spike()] + _hooks() + _hatch() + _stripes())


# ───────── grunge (my own, seeded) ─────────

def _cover_at(x, y, name):
    G = _D["grunge"]
    xe, ye, T = np.asarray(G["x_edges"], float), np.asarray(G["y_edges"], float), np.asarray(G[name], float)
    xc, yc = (xe[1:] + xe[:-1]) / 2, (ye[1:] + ye[:-1]) / 2
    i = np.clip(np.searchsorted(yc, y) - 1, 0, len(yc) - 2)
    j = np.clip(np.searchsorted(xc, x) - 1, 0, len(xc) - 2)
    fy = np.clip((y - yc[i]) / (yc[i + 1] - yc[i]), 0, 1)
    fx = np.clip((x - xc[j]) / (xc[j + 1] - xc[j]), 0, 1)
    return ((1 - fy) * ((1 - fx) * T[i, j] + fx * T[i, j + 1]) + fy * ((1 - fx) * T[i + 1, j] + fx * T[i + 1, j + 1]))


def _blob(r, c, R, elong=1.0, ang=0.0, n=7):
    a = np.sort(r.uniform(0, 2 * np.pi, n))
    rad = R * r.uniform(0.65, 1.25, n)
    P = np.stack([np.cos(a) * rad * elong, np.sin(a) * rad], 1)
    ca, sa = np.cos(ang), np.sin(ang)
    return P @ np.array([[ca, sa], [-sa, ca]]) + c


def _scratch(r, c, length, w, ang, bend):
    n = max(3, int(length / 18) + 1)
    s = np.linspace(-0.5, 0.5, n)
    d = np.array([np.cos(ang), np.sin(ang)])
    nr = np.array([-d[1], d[0]])
    C = c + np.outer(s * length, d) + np.outer(bend * length * (s ** 2 - 0.25), nr)
    T = np.gradient(C, axis=0)
    T /= np.linalg.norm(T, axis=1, keepdims=True)
    Nn = np.stack([-T[:, 1], T[:, 0]], 1)
    hw = w / 2 * np.ones(n)
    side = np.vstack([C + Nn * hw[:, None], (C - Nn * hw[:, None])[::-1]])
    return np.vstack([C[:1] - d * w, side[:n], C[-1:] + d * w, side[n:]])     # pointed ends


def _area(P):
    return 0.5 * abs(np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]))


def _clump_field(r):
    """Smooth seeded noise (log-normal weights, mean 1) so the marks gather in patches and streaks."""
    from scipy.ndimage import gaussian_filter
    F = gaussian_filter(r.normal(size=(int(_H) // 4 + 1, int(_W) // 4 + 1)), (3.0, 5.0))
    F = (F - F.mean()) / F.std()
    return np.exp(1.1 * F - 0.6)


def _marks_for(r, Wf, frac, name, gain, split):
    """Marks following cover x gain x clumping x frac (the share of each cell this set is meant for).
    split = (cluster share in dense cells, speck share, rest scratches)."""
    cell = 22.0
    marks = []
    debt = 0.0                                 # carried between cells so sparse cells are not rounded up
    for y0 in np.arange(0, _H, cell):
        for x0 in np.arange(0, _W, cell):
            y1, x1 = min(y0 + cell, _H), min(x0 + cell, _W)
            cx, cy = (x0 + x1) / 2, (y0 + y1) / 2
            cov = float(_cover_at(cx, cy, name))
            w = float(Wf[int(cy) // 4, int(cx) // 4])
            f = float(frac[int(y0):int(y1), int(x0):int(x1)].mean())
            debt += cov * gain * w * f * (x1 - x0) * (y1 - y0)
            got = 0.0
            while got < debt:
                c = np.array([r.uniform(x0, x1), r.uniform(y0, y1)])
                k = r.uniform()
                if cov > 0.05 and k < split[0]:      # splatter cluster
                    for _ in range(r.integers(3, 8)):
                        R = float(np.clip(r.lognormal(np.log(2.4), 0.55), 1.3, 7.0))
                        P = _blob(r, c + r.normal(0, 7, 2), R, r.uniform(1, 2.4), r.uniform(0, np.pi), 6 if R > 3.5 else (5 if R > 2 else 4))
                        marks.append(P)
                        got += _area(P)
                elif k < split[0] + split[1]:        # speck
                    R = float(np.clip(r.lognormal(np.log(1.5), 0.45), 1.2, 4.5))
                    P = _blob(r, c, R, r.uniform(1, 2.2), r.uniform(0, np.pi), 6 if R > 3.5 else (5 if R > 2 else 4))
                    marks.append(P)
                    got += _area(P)
                else:                                # scratch
                    L = float(np.clip(r.lognormal(np.log(34), 0.6), 12, 180))
                    P = _scratch(r, c, L, 1.8, r.uniform(0, np.pi), r.normal(0, 0.12))
                    marks.append(P)
                    got += _area(P)
            debt -= got
    return marks


def _grunge_marks(M):
    r = np.random.default_rng(116)
    Wf = _clump_field(r)
    on_red = _marks_for(r, Wf, M, "dark_red", 1.0, (0.15, 0.20))
    on_black = _marks_for(r, Wf, ~M, "grey", 0.93, (0.40, 0.15))
    long_ = []
    for _ in range(9):
        c = np.array([r.uniform(60, 825), r.uniform(60, 1140)])
        long_.append(_scratch(r, c, r.uniform(260, 620), 1.8, r.uniform(-0.6, 0.6) + (np.pi / 2 if r.uniform() < 0.3 else 0),
                              r.normal(0, 0.05)))
    return on_red, on_black, long_


def _red_mask():
    M = np.zeros((int(_H), int(_W)), bool)
    for P in _red_left():
        P = _panel(P)
        if len(P) < 3:
            continue
        for Q in (P, np.stack([_W - P[:, 0], P[:, 1]], 1)):
            rr, cc = _fill(Q[:, 1], Q[:, 0], M.shape)
            M[rr, cc] = True
    return M


_GR = None


def _grunge():
    global _GR
    if _GR is None:
        M = _red_mask()
        red, black, long_ = _grunge_marks(M)

        def touches(P, want):
            xi = np.clip(P[:, 0].astype(int), 0, int(_W) - 1)
            yi = np.clip(P[:, 1].astype(int), 0, int(_H) - 1)
            return (M[yi, xi] == want).any()
        _GR = ([P for P in red if touches(P, True)] + long_, [P for P in black if touches(P, False)] + long_)
    return _GR


# ───────── pieces ─────────
@el("116g", "Grey grunge on the black", MA, "panel", role="b", z=1, mirror=False)
def _(k):
    for P in _grunge()[1]:
        P = _panel(P, half=False)
        if len(P) >= 3:
            k.poly(_u(P))


@el("116b", "Red grunge top", PA, "panel", role="a", z=2, mirror=True)
def _(k):
    k.poly(_u(_panel(_centre(_D["red_top"]))))


@el("116c", "Red slash stripe frames", PA, "panel", role="a", z=3, mirror=True)
def _(k):
    for P in _stripes():
        P = _panel(P)
        if len(P) >= 3:
            k.poly(_u(P))


@el("116k", "Black grunge on the red", MA, "panel", role="m", z=5, mirror=False)
def _(k):
    for P in _grunge()[0]:
        P = _panel(P, half=False)
        if len(P) >= 3:
            k.poly(_u(P))


@el(116, "Red grunge shield with slash frames", PA, "panel", colors=_C116, texture=["none", 0, 0], role="a", z=4,
    mirror=True)
def _(k):
    k.poly(_u(_panel(_centre(_D["band"]))))
    k.poly(_u(_panel(_spike())))
    for P in _hooks() + _hatch():
        k.poly(_u(_panel(P)))
