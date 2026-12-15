"""Design 89: black with metallic-gold side blades, white speed-line fans and a glowing gold honeycomb
(reference "esport template/images/138_1099933909018180939.jpg", 376 x 626 px). Left out: "JERSEY BACKGROUND".

Mirror-symmetric (mirror diff 8 levels mean, best at shift 0): the left half is measured and mirrored about
x 187.5 px. Measured in scratchpad d089/ (edges.py: every side a least-squares line through its sub-pixel edge
crossings, rms 0.03-0.15 px; corners where neighbouring lines meet). Pixel-centre coordinates in ref_data/d089.json;
panel units = (x + .5) 100/376, (y + .5) 125/626.
  spikes    two shoulder spikes (tips at (50.3, 36.4) and (60.2, 66.8) px), the first running up to the top edge
  blades    two side blades (tips (61.6, 339.6), (67.1, 361.4)) and the long band with a notch spike at its top
            (tip (12.9, 325.2)) narrowing to (112.5, 622.6); the bottom-corner panel with a black notch
            (x 14.2 px, bottom y 583.7) under the fan
  fan       ten white stripes (#e6e6e5) whose 20 edges all meet at one point V (116.1, 635.7) px (lstsq, worst
            1.8 px off at V); measured edge lines fitted over x 0-45 (worst 0.4 px); edges at x 20 px form an
            arithmetic run (17.65 / 16.25 px steps), so they are drawn as that run through V
  gold      every gold shape's fill varies along its own axis only (across-axis slope < 0.9 levels/px); the median
            colour per 1 px along the axis, smoothed 2 px. All colours lie in one plane of RGB (3rd PCA axis rms
            1.8), inside the triangle #f0a000 / #fff5dc / #5a3c0a (fit error mean 1-2, worst 4.8 away from the
            tips). Each shape is the base gold, then a stack of 16 cream pieces (opacity levels 0.062 apart) and
            10 brown pieces (0.076 apart), nested: piece j holds the bands (cut square to each shape's axis, levels
            picked with hysteresis) where the level reaches j, so every band edge belongs to one piece. All gold is
            grown 0.5 px under a 1 px base-coloured edge strip, so the outlines anti-alias from one layer only.
  honeycomb pointy-top cells, a1 (17.0, 0) px, a2 (8.50, 14.94) px (autocorrelation), a column on the axis, a row
            at y 562.1; cell apothem 6.62 px (averaged cell, 42 copies), lines 3.76 px. The line brightness is a
            radial glow L = 189 (1 - r)^1.61, r = |((x - 187.5) / 178.3, (y - 666.0) / 531.4)| (rms 4.5 levels over
            1193 line samples), colour #efb94d at full strength. Drawn as gold glow (12 nested ellipses, levels spaced
            by a 1.4 power so the faint edge fades finely) under base-coloured cells; the fan backing is plain base.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d089.json")) as _f:
    _D = json.load(_f)

_W, _H = 376, 626


def _U(P):
    P = np.asarray(P, float)
    return np.c_[(P[:, 0] + 0.5) * 100 / _W, (P[:, 1] + 0.5) * 125 / _H]


def _line(k):
    return np.array(_D[k][0], float), np.array(_D[k][1], float)


def _X(a, b):
    (c1, d1), (c2, d2) = a, b
    t = np.linalg.solve(np.array([d1, -d2]).T, c2 - c1)
    return c1 + d1 * t[0]


def _atx(k, x):
    c, d = _line(k)
    return np.array([x, c[1] + d[1] / d[0] * (x - c[0])])


def _aty(k, y):
    c, d = _line(k)
    return np.array([c[0] + d[0] / d[1] * (y - c[1]), y])


def _shapes():
    """The gold shapes of the left half, reference px (they run 3 px past the side and top edges)."""
    P = {}
    P["S1"] = [_aty("s1_diag", -3), _X(_line("s1_diag"), _line("s1_up")), _X(_line("s1_up"), _line("s1_lo")), _atx("s1_lo", -3), [-3, -3]]
    P["S2"] = [_atx("s2_up", -3), _X(_line("s2_up"), _line("s2_lo")), _atx("s2_lo", -3)]
    P["C"] = [_atx("c_out", -3), _X(_line("c_out"), _line("c_lo")), _atx("c_lo", -3)]
    P["D"] = [_atx("d_up", -3), _X(_line("d_up"), _line("d_lo")), _atx("d_lo", -3)]
    T = _X(_line("e_notch"), _line("e_right"))
    N = _X(_line("e_top"), _line("e_notch"))
    P["E"] = [T, _X(_line("e_right"), _line("e_left")), _atx("e_left", -3), _atx("e_top", -3), N]
    y0, s = _D["g_top_l"]
    gl = (np.array([0, y0]), np.array([1, s]) / np.hypot(1, s))
    nv, nb, gr = _line("n_vert"), _line("n_bot"), _line("g_top_r")
    P["G"] = [[-3, y0 - 3 * s], _X(gl, nv), _X(nv, nb), _X(nb, gr), _aty("g_top_r", 632), [-3, 632]]
    return {k: np.array(v, float) for k, v in P.items()}


_SH = _shapes()


def _fan():
    """Ten white stripes, each a triangle from V to the side edge; its two edges pass through V and through the
    measured edge at x 20 px (those points regularised to their arithmetic run)."""
    V = np.array(_D["V"], float)
    F = _D["fan_fits"]
    i = np.arange(10)
    yt = np.array([f[0][1] + f[0][0] * 20 for f in F])
    yb = np.array([f[1][1] + f[1][0] * 20 for f in F])
    yt = np.polyval(np.polyfit(i, yt, 1), i)
    yb = np.polyval(np.polyfit(i, yb, 1), i)
    f = (V[0] + 3) / (V[0] - 20)
    return [np.array([V, V + (np.array([20, a]) - V) * f, V + (np.array([20, b]) - V) * f]) for a, b in zip(yt, yb)]


def _clip(P, n, c, keep_ge):
    """Sutherland-Hodgman: keep n.p >= c (or <= c)."""
    out = []
    f = (lambda p: p @ n - c) if keep_ge else (lambda p: c - p @ n)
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


def _area(P):
    P = np.asarray(P, float)
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


def _ccw(P):
    P = np.asarray(P, float)
    return P if _area(P) > 0 else P[::-1]


def _triangles(P):
    """Ear clipping: a simple polygon as triangles (clipping is then always on convex pieces)."""
    P = [np.asarray(p, float) for p in _ccw(P)]
    out = []
    while len(P) > 3:
        n = len(P)
        for i in range(n):
            a, b, c = P[i - 1], P[i], P[(i + 1) % n]
            if (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]) <= 1e-9:
                continue
            T = np.array([a, b, c])
            inside = False
            for q in P:
                if any(np.allclose(q, t) for t in T):
                    continue
                d = [(T[(j + 1) % 3][0] - T[j][0]) * (q[1] - T[j][1]) - (T[(j + 1) % 3][1] - T[j][1]) * (q[0] - T[j][0]) for j in range(3)]
                if min(d) >= 0:
                    inside = True
                    break
            if not inside:
                out.append(T)
                del P[i]
                break
        else:
            raise ValueError("ear clipping failed")
    out.append(np.array(P))
    return out


def _corners(P, sharp=2.0):
    """Per vertex of a ccw ring: sharp convex tip?, outward normals of the sides before and after, tip direction."""
    P = _ccw(P)
    n = len(P)
    out = []
    for i in range(n):
        p0, p1, p2 = P[i - 1], P[i], P[(i + 1) % n]
        d1 = (p1 - p0) / np.hypot(*(p1 - p0))
        d2 = (p2 - p1) / np.hypot(*(p2 - p1))
        n1, n2 = np.array([d1[1], -d1[0]]), np.array([d2[1], -d2[0]])  # outward for a ccw ring (y down)
        cosh = np.hypot(*(n1 + n2)) / 2
        tip = cosh < 1e-6 or 1 / cosh > sharp and (d1[0] * d2[1] - d1[1] * d2[0]) > 0
        t = d1 - d2
        out.append((tip, d1, d2, n1, n2, t / np.hypot(*t)))
    return P, out


def _offset(P, w):
    """The polygon grown by w: mitred corners; a sharp tip is cut square w past its point."""
    P, C = _corners(P)
    pts = []
    for p, (tip, d1, d2, n1, n2, t) in zip(P, C):
        if tip:
            for nn, dd in ((n1, d1), (n2, d2)):
                lam = (w - w * (nn @ t)) / (dd @ t)
                pts.append(p + nn * w + dd * lam)
        else:
            m = n1 + n2
            pts.append(p + m / np.hypot(*m) * w / (np.hypot(*m) / 2))
    return np.array(pts)


def _strip(P, w):
    """The band from the polygon's outline out to w: one quad per side between the outline and its offset, and a
    square cap ahead of each sharp tip (it covers the gold's own growth there)."""
    P, C = _corners(P)
    n = len(P)

    def off(i, side):
        tip, d1, d2, n1, n2, t = C[i]
        if tip:
            return P[i] + (n1 if side == 0 else n2) * w
        m = n1 + n2
        return P[i] + m / np.hypot(*m) * w / (np.hypot(*m) / 2)
    res = []
    for i in range(n):
        tip, d1, d2, n1, n2, t = C[i]
        if tip:
            sv = np.array([-t[1], t[0]]) * w * 1.2
            res.append(np.array([P[i] + sv, P[i] + sv + t * w * 1.2, P[i] - sv + t * w * 1.2, P[i] - sv]))
    for i in range(n):
        j = (i + 1) % n
        res.append(np.array([P[i], P[j], off(j, 0), off(i, 1)]))
    return res


def _quant(v, L, hyst=0.3):
    """Nearest level with hysteresis: a level changes only once the value is 0.3 of a step past the midpoint, so
    noise near a threshold cannot make hairline bands."""
    out, cur = [], int(np.argmin(np.abs(L - v[0])))
    for x in v:
        while cur + 1 < len(L) and x > (L[cur] + L[cur + 1]) / 2 + hyst * (L[cur + 1] - L[cur]):
            cur += 1
        while cur > 0 and x < (L[cur] + L[cur - 1]) / 2 - hyst * (L[cur] - L[cur - 1]):
            cur -= 1
        out.append(cur)
    return out


def _thermo(N, amax, gamma=1.0):
    """N same-colour pieces stacked so that the first j of them make opacity amax (j / N)^gamma: each piece's own
    opacity. Piece j covers where the level is j or more (nested), so every band edge belongs to one piece."""
    A = (np.arange(N + 1) / N) ** gamma * amax
    return [float(1 - (1 - A[j]) / (1 - A[j - 1])) for j in range(1, N + 1)], A


# ───────── gold: base + cream stack + brown stack ─────────
_ST = _D["stack"]
_HB = lambda h: np.array([int(h[i:i + 2], 16) for i in (1, 3, 5)], float)  # noqa: E731
_B, _XC, _YC = _HB(_ST["B"]), _HB(_ST["X"]), _HB(_ST["Y"])
_M = np.vstack([np.c_[_B, _XC, _YC], 1000 * np.ones(3)])
_NA, _NB = 16, 10
_OA, _LA = _thermo(_NA, 0.99)
_OB, _LB = _thermo(_NB, 0.76)
_TRIM = {"S1": 3, "S2": 3, "C": 6, "D": 6, "E": 10, "G": 0}  # hair-thin tips: hold the last clean colour
_EPS = 0.5  # px: the gold pieces run this far past the outline, under the edge strip (_RIM px wide)
_RIM = 1.0


def _gold_bands():
    """For each piece of the two stacks: the band polygons (px) where the level reaches that piece."""
    A = [[] for _ in range(_NA)]
    Bk = [[] for _ in range(_NB)]
    for k, Q in _SH.items():
        tris = _triangles(_offset(Q, _EPS))
        pr = _D["prof"][k]
        base, n = np.array(pr["base"]), np.array(pr["dir"])
        prof = np.array(pr["prof"], float)
        t = _TRIM[k]
        if t:
            prof[-t:] = prof[-t - 1]
        av, bv = [], []
        for c in prof:
            w = np.linalg.lstsq(_M, np.r_[c, 1000], rcond=None)[0]
            bv.append(float(np.clip(w[2], 0, 1)))
            av.append(float(np.clip(w[1] / max(1e-6, 1 - w[2]), 0, 1)))
        ia, ib = _quant(av, _LA), _quant(bv, _LB)
        u0 = pr["u0"] + float(base @ n)  # bin i covers n.p in [u0 + i, u0 + i + 1)
        for idx, out in ((ia, A), (ib, Bk)):
            for j in range(len(out)):
                on = [i >= j + 1 for i in idx]
                s = 0
                for i in range(1, len(on) + 1):
                    if i == len(on) or on[i] != on[s]:
                        if on[s]:
                            for T in tris:
                                P = T
                                if s > 0:
                                    P = _clip(P, n, u0 + s, True)
                                if i < len(on) and len(P) >= 3:
                                    P = _clip(P, n, u0 + i, False)
                                if len(P) >= 3 and abs(_area(P)) > 1e-4:
                                    out[j].append(P)
                        s = i
    return A, Bk


_GA, _GB = _gold_bands()

_C89 = ["#000000", _ST["B"], "#e6e6e5", "#ffffff"]


@el(89, "Black and gold blades with honeycomb glow", BL, "panel", colors=_C89, role="a", mirror=True, z=20,
    texture=["none", 0, 0])
def _(k):
    for Q in _SH.values():
        k.poly(_U(_offset(Q, _EPS)))


def _stack_piece(key, label, col, z, op, polys):
    @el(key, label, BL, "panel", role=col, mirror=True, z=z, opacity=round(op, 4))
    def _(k):
        for Q in polys:
            k.poly(_U(Q))


for _j, _o in enumerate(_OA):
    _stack_piece("089a%02d" % _j, "Gold light fade %d" % (_j + 1), _ST["X"], 21 + _j, _o, _GA[_j])
for _j, _o in enumerate(_OB):
    _stack_piece("089d%02d" % _j, "Gold dark fade %d" % (_j + 1), _ST["Y"], 21 + _NA + _j, _o, _GB[_j])


@el("089r", "Gold blade edges", BL, "panel", role="m", mirror=True, z=21 + _NA + _NB)
def _(k):
    # one base-coloured band just outside every gold outline: the outline's anti-aliasing then comes from this
    # single layer, not from the base gold and its stacked fades together (which would leave a light fringe)
    for Q in _SH.values():
        for R in _strip(Q, _RIM):
            k.poly(_U(R))


@el("089k", "Black behind the fans", BL, "panel", role="m", mirror=True, z=19)
def _(k):
    # the fan's black gaps and the notch are plain base: the honeycomb glow stops at the long band's inner edge
    V = np.array(_D["V"], float)
    Eb = _X(_line("e_right"), _line("e_left"))
    k.poly(_U([_atx("e_left", -3), Eb, V, [V[0], 640], [-3, 640]]))


@el("089s", "White speed-line fans", BL, "panel", role="b", mirror=True, z=22 + _NA + _NB)
def _(k):
    for Q in _fan():
        k.poly(_U(Q))


# ───────── honeycomb: radial gold glow under base-coloured cells ─────────
_G = _D["glow"]
_NG = 12
_YCUT = 640.0  # px: the glow ellipses are closed along this line, below the panel
_AMAXG = (1 - (_G["yc"] - _YCUT) / _G["sy"]) ** _G["pw"]
_OG, _LG = _thermo(_NG, _AMAXG, 1.4)  # finer steps where the glow is faint


def _arc(r, n=480):
    """The glow ellipse of radius r above y = _YCUT, left to right over the top, closed along that line (px)."""
    q = (_G["yc"] - _YCUT) / (_G["sy"] * r)
    a = np.arcsin(np.clip(q, -1, 1))
    th = np.linspace(np.pi + a, 2 * np.pi - a, n)
    return np.c_[_G["cx"] + _G["sx"] * r * np.cos(th), _G["yc"] + _G["sy"] * r * np.sin(th)]


def _r_of(alpha):
    return 1 - alpha ** (1 / _G["pw"])


_GCOL = "#%02x%02x%02x" % tuple(int(round(min(255, v * _G["A"]))) for v in _G["colour_ratio"])


def _glow_piece(j, op):
    # piece j: everywhere the glow is nearer level j + 1 than level j (nested ellipses)
    @el("089g%02d" % j, "Honeycomb glow %d" % (j + 1), HU, "panel", role=_GCOL, mirror=False, z=1 + j, opacity=round(op, 4))
    def _(k):
        k.poly(_U(_arc(_r_of((_LG[j] + _LG[j + 1]) / 2))))


for _j, _o in enumerate(_OG):
    _glow_piece(_j, _o)


@el("089h", "Honeycomb cells", HU, "panel", role="m", mirror=False, z=18)
def _(k):
    hx = _D["hex"]
    a1, a2, c0 = (np.array(hx[n], float) for n in ("a1", "a2", "c0"))
    R = hx["apothem"] / np.cos(np.pi / 6)
    th = np.radians([90, 150, 210, 270, 330, 30])
    cell = np.c_[R * np.cos(th), R * np.sin(th)]
    rlim = _r_of(_LG[1] / 2) + 0.09  # every cell the faintest glow reaches
    for j in range(-32, 6):
        for i in range(-16, 17):
            c = c0 + i * a1 + j * a2
            r = np.hypot((c[0] - _G["cx"]) / _G["sx"], (c[1] - _G["yc"]) / _G["sy"])
            if r < rlim and -10 < c[1] < 640 and -10 < c[0] < _W + 10:
                k.poly(_U(c + cell))
