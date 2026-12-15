"""Design 42: navy HUD bar and band over a pale sky tribal-triangle pattern, with steel / white / cyan wave sweeps
and navy corners carrying the same pattern turned a quarter (reference "esport template/images/059_924504629756802532.jpg",
439 x 626 px). Asymmetric overall: nothing mirrored by the app (the band and the pattern are symmetric and drawn whole).

Numbers are measured on the reference's pixels (pixel centres on whole numbers), panel units by (x + 0.5) * 100/439,
(y + 0.5) * 125/626. Scratch: scratchpad d042/.
  flat shapes  nearest-colour masks (lettering and the logo masked, pattern lines repainted to the ground first).
               HUD bar, band, white stubs and the cyan parallelogram: straight sides from least-squares lines through
               each side's own edge points, snapped to the measured 0 / 90 / 35 / 145 deg (px) families, corners where
               neighbouring lines meet; the band symmetrised about x = 219.5 px. Wave sweeps and navy corners: each
               edge measured along rays from beyond its corner (class runs on the cleaned reference, the sub-pixel
               crossing of the two colours' projection), then a least-squares cubic spline in arc length (a knot every
               55 px, outliers dropped; residual p50 0.3-0.9 px), run on to the panel border along its end tangent.
               Stacked as steel / white / navy with the cyan bands drawn over the navy pattern; the bottom steel
               band's two edges meet in its tail tip.
  lines        gold: least-squares lines (HUD, band; band one symmetrised) and smoothing splines through the gold ridge
               (the two wave curves), 2.1 px wide. Dark rules (y 217.6 and 233 px) and 1 px dark rims on HUD and band.
  pattern      one cell: an isosceles triangle (half base 69.3, depth 63.3 px) made of two right-angled halves, each with a
               zigzag band and nested chevrons (pitch 0.353 of the half base), two rules, a dot row (pitch 0.116),
               and a hatched inner triangle (ruled one half, slanted the other). Columns at 41.4 / 120.4 / 215.6 px
               and their mirrors about x = 219.1 (pointing alternately out and in), stacked every 145.96 px with
               phases 33.54 and 111.22 (fitted over the whole light zone, correlation 0.73); comb columns (ticks
               72.6-101.2 px, pitch 10.293) and wave columns (lines 48.4 / 73.0, a |sin|^1.095 band 7.8 px wide,
               period 49.64, dots and triple dashes). The centre columns are the dark tone. The pattern stops 12.5 px
               short of the HUD and band and above y = 222.8 (a ground-coloured margin drawn over it). The navy corners
               carry the same strip turned a quarter: top left u = y + 82.41, v = x + 90.57, period 146.99; bottom
               u = y - 442.56, v = x + 78.67, period 143.97 (fitted, correlation 0.60 / 0.58), cut to the navy shapes.
  colours      ground #b6e8fe, navy #003e6c, steel #1771a5, cyan #24c0e6, white #fdfffe, gold #d1b689, rules #001737,
               pattern light #64aac6, dark #1f6890, wave columns #5ab8dd, navy pattern #1f5c8c.
  check        at the reference's pixels (nearest-colour classes, thin lines opened out): IoU navy 0.97, cyan 0.95,
               steel 0.84, white 0.83; pattern lines (1.7 px wide) 0.48 in the light zone, 0.34 on the navy.
               Left out: the lettering and the logo; the wave columns of the turned navy pattern (they lie mostly
               under the bottom cyan band).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import NA

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d042.json")) as _f:
    _D = json.load(_f)

_W, _H = _D["W"], _D["H"]
_K = np.array([100.0 / _W, 125.0 / _H])  # units per px
_C42 = ["#b6e8fe", "#003e6c", "#24c0e6", "#ffffff"]
_STEEL, _GOLD, _RULE = "#1771a5", "#d1b689", "#001737"
_PL, _PD, _PW, _PN = "#64aac6", "#1f6890", "#5ab8dd", "#1f5c8c"
_LW = 0.37  # pattern line width (1.7 px)


def _u(P):
    """Reference pixel coordinates (centres on whole numbers) to panel units."""
    return (np.asarray(P, float) + 0.5) * _K


def _area(P):
    P = np.asarray(P)
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


# ---------------------------------------------------------------- the pattern cell (reference pixels)
_CELL = dict(f1=0.288, f2=0.39, f3=0.484, f4=0.57, fa=0.90, p=0.353, chev=0.72, chevh=0.11, ds=0.116, dr=1.3,
             dmargin=0.07, hatch=0.075, inmargin=0.12, dstep=0.08)


def _half(O, ec, et, Lc, Dt, hatch):
    """One right-angled half: column leg from O along ec (Lc), depth along et (Dt). Lines and dots."""
    C = _CELL
    O, ec, et = (np.asarray(v, float) for v in (O, ec, et))

    def P(t, s):
        return O + et * t * Dt + ec * s * Lc

    lines, dots = [np.array([P(0, 0), P(0, 1)]), np.array([P(0, 1), P(1, 0)])], []
    lines += [np.array([P(f, 0), P(f, 1 - f)]) for f in (C["f1"], C["f3"])]
    f1, p = C["f1"], C["p"]
    zz, k, s = [], 0, 0.0
    while s <= 1.0 + 1e-6:
        t = f1 if k % 2 == 0 else 0.0
        if s > 1 - t + 1e-6:
            break
        zz.append(P(t, s))
        s += p / 2
        k += 1
    lines.append(np.array(zz))
    s = 0.0
    while s <= 1 - f1:
        b = s + C["chevh"]
        if b <= 1 - f1 * C["chev"]:
            tip = P(f1 * C["chev"], s)
            lines.append(np.array([P(0.0, s - C["chevh"]), tip, P(0.0, b)]) if s > 1e-6 else np.array([tip, P(0.0, b)]))
        s += p
    s = C["ds"] / 2
    while s <= 1 - C["f2"] - C["dmargin"]:
        dots.append(P(C["f2"], s))
        s += C["ds"]
    f4, fa = C["f4"], C["fa"]
    s_in = (1 - f4) - C["inmargin"]
    lines.append(np.array([P(f4, 0), P(f4, s_in), P(fa, 0)]))
    if hatch == "par":
        for i in range(int(s_in / C["hatch"]) + 1):
            s = i * C["hatch"]
            t_end = f4 + (fa - f4) * (1 - s / s_in)
            if t_end - f4 > 0.03:
                lines.append(np.array([P(f4, s), P(t_end, s)]))
    else:
        t = f4
        while t < fa - 0.02:
            u = s_in * (fa - t) / (fa - f4 + s_in)
            if u > 0.02:
                lines.append(np.array([P(t, 0), P(t + u, u)]))
            t += C["dstep"]
    return lines, dots


_XM2 = 438.2  # u + u' for mirrored columns (mirror line 219.1 px)
_LC, _DT = 69.3, 63.3
_COLS = [(41.4, -1, "B", "l"), (120.4, 1, "A", "l"), (215.6, -1, "B", "d")]
_COLS = _COLS + [(_XM2 - u, -d, ph, t) for u, d, ph, t in _COLS[::-1]]
_TICK = (72.6, 101.2, 0.3, 10.293)
_WAVE = dict(xl=48.4, xr=73.0, a=43.098, b=27.655, y0=-0.3, g=1.095, wb=7.817, P=49.64, dot=(66.5, 2.5),
             dash=((56.0, 12.5), (59.0, 11.0), (62.0, 6.5)))


def _strip(vlo, vhi, ulo, uhi, per, ya, yb, waves=True):
    """The pattern in strip coordinates (u across the columns, v along them): tone -> lines, dots; wave bands."""
    res = {"l": ([], []), "d": ([], []), "bands": []}
    for ub, d, ph, tone in _COLS:
        if max(ub, ub + d * _DT) < ulo or min(ub, ub + d * _DT) > uhi:
            continue
        v0 = ya if ph == "A" else yb
        for k in range(int(np.floor((vlo - _LC - v0) / per)), int(np.ceil((vhi + _LC - v0) / per)) + 1):
            va = v0 + k * per
            if va + _LC < vlo or va - _LC > vhi:
                continue
            for ec, hatch in (((0, -1), "par"), ((0, 1), "diag")):
                L, D = _half((ub, va), ec, (d, 0), _LC, _DT, hatch)
                res[tone][0].extend(L)
                res[tone][1].extend(D)
    x0, x1, ph, tp = _TICK
    for a, b in ((x0, x1), (_XM2 - x1, _XM2 - x0)):
        if b < ulo or a > uhi:
            continue
        for k in range(int(np.floor((vlo - ph) / tp)), int(np.ceil((vhi - ph) / tp)) + 1):
            res["l"][0].append(np.array([[a, ph + k * tp], [b, ph + k * tp]]))
    w = _WAVE
    for mir in ((False, True) if waves else ()):
        f = (lambda u: _XM2 - u) if mir else (lambda u: u)  # noqa: E731
        if max(f(w["xl"]), f(w["xr"])) < ulo or min(f(w["xl"]), f(w["xr"])) > uhi:
            continue
        for u in (w["xl"], w["xr"]):
            res["l"][0].append(np.array([[f(u), vlo - 5], [f(u), vhi + 5]]))
        v = np.arange(vlo - 30, vhi + 30.01, 0.5)
        x = w["a"] + w["b"] * np.abs(np.sin(np.pi * (v - w["y0"]) / w["P"])) ** w["g"]
        C = np.stack([x, v], 1)
        dd = np.gradient(C, axis=0)
        dd /= np.hypot(*dd.T)[:, None]
        nn = np.stack([-dd[:, 1], dd[:, 0]], 1)
        Q = np.vstack([C + nn * w["wb"] / 2, (C - nn * w["wb"] / 2)[::-1]])
        Q[:, 0] = f(np.clip(Q[:, 0], w["xl"], w["xr"]))
        res["bands"].append(Q)
        for k in range(int(np.floor((vlo - w["y0"]) / w["P"])) - 1, int(np.ceil((vhi - w["y0"]) / w["P"])) + 2):
            vc = w["y0"] + k * w["P"]
            res["l"][1].append(np.array([f(w["dot"][0]), vc, w["dot"][1]]))
            for xd, Ld in w["dash"]:
                vm = vc + w["P"] / 2
                res["l"][0].append(np.array([[f(xd), vm - Ld / 2], [f(xd), vm + Ld / 2]]))
    # dots carry their radius: (x, y) from the cell get the cell's dot radius
    for tone in ("l", "d"):
        res[tone] = (res[tone][0], [np.array([p[0], p[1], p[2] if len(p) > 2 else _CELL["dr"]]) for p in res[tone][1]])
    return res


# ---------------------------------------------------------------- shapes
_HUD = np.array(_D["hud"])
_BAND = np.array(_D["band"])
_ST = {k: np.array(v) for k, v in _D["stacks"].items()}


def _offset_px(P, r, arc_step=np.radians(10)):
    """Outward offset of a simple polygon (pixels) by r: round joins at convex corners, mitred at concave ones."""
    P = np.asarray(P, float)
    if _area(P) < 0:
        P = P[::-1]
    out = []
    for i in range(len(P)):
        a, b, c = P[i - 1], P[i], P[(i + 1) % len(P)]
        d1, d2 = (b - a) / np.hypot(*(b - a)), (c - b) / np.hypot(*(c - b))
        n1, n2 = np.array([d1[1], -d1[0]]), np.array([d2[1], -d2[0]])
        if d1[0] * d2[1] - d1[1] * d2[0] > 1e-9:
            a1, a2 = np.arctan2(n1[1], n1[0]), np.arctan2(n2[1], n2[0])
            while a2 < a1:
                a2 += 2 * np.pi
            for t in np.linspace(a1, a2, max(1, int(np.ceil((a2 - a1) / arc_step))) + 1):
                out.append(b + r * np.array([np.cos(t), np.sin(t)]))
        else:
            m = n1 + n2
            m /= np.hypot(*m)
            out.append(b + m * r / max(m @ n1, 0.2))
    return np.array(out)


def _margin():
    """The ground-coloured margin the pattern stops at: 12.5 px around the HUD and the band, and the strip above
    the band from y = 222.8 px."""
    out = []
    for P in (_HUD, _BAND):
        out.append(_u(_offset_px(P / _K - 0.5, 12.5)))
    out.append(np.array([[-2, (222.8 + 0.5) * _K[1]], [102, (222.8 + 0.5) * _K[1]], [102, 52.5], [-2, 52.5]]))
    return out


def _fill(polys, R=8):
    import cv2
    m = np.zeros((131 * R, 106 * R), np.uint8)
    for P in polys:
        cv2.fillPoly(m, [np.round((np.asarray(P) + 3) * R * 16).astype(np.int32)], 1, cv2.LINE_8, shift=4)
    return m


def _samples(P, step=0.2):
    P = np.asarray(P, float)
    out = [P[:1]]
    for a, b in zip(P[:-1], P[1:]):
        n = max(1, int(np.hypot(*(b - a)) / step))
        out.append(a + (b - a) * np.linspace(0, 1, n + 1)[1:, None])
    return np.vstack(out)


def _hit(mask, P, R=8):
    i = np.clip(np.round((P[:, 1] + 3) * R).astype(int), 0, mask.shape[0] - 1)
    j = np.clip(np.round((P[:, 0] + 3) * R).astype(int), 0, mask.shape[1] - 1)
    return mask[i, j] > 0


def _inside(poly, Q):
    """Even-odd test of points Q in polygon poly."""
    P = np.asarray(poly, float)
    x, y = Q[:, 0][:, None], Q[:, 1][:, None]
    a, b = P[None, :, :], np.roll(P, -1, 0)[None, :, :]
    cond = (a[..., 1] > y) != (b[..., 1] > y)
    xi = a[..., 0] + (y - a[..., 1]) * (b[..., 0] - a[..., 0]) / np.where(np.abs(b[..., 1] - a[..., 1]) < 1e-12, 1e-12, b[..., 1] - a[..., 1])
    return (np.sum(cond & (x < xi), 1) % 2) == 1


def _clip_line(L, poly):
    """The parts of polyline L inside poly."""
    P = np.asarray(poly, float)
    E0, E1 = P, np.roll(P, -1, 0)
    out, cur = [], []
    for a, b in zip(L[:-1], L[1:]):
        d = b - a
        e = E1 - E0
        den = d[0] * e[:, 1] - d[1] * e[:, 0]
        ok = np.abs(den) > 1e-12
        w = E0 - a
        t = np.where(ok, (w[:, 0] * e[:, 1] - w[:, 1] * e[:, 0]) / np.where(ok, den, 1), -1)
        s = np.where(ok, (w[:, 0] * d[1] - w[:, 1] * d[0]) / np.where(ok, den, 1), -1)
        ts = np.sort(t[ok & (t > 0) & (t < 1) & (s >= 0) & (s <= 1)])
        cuts = np.concatenate([[0.0], ts, [1.0]])
        mids = a + d * ((cuts[:-1] + cuts[1:]) / 2)[:, None]
        ins = _inside(P, mids)
        for (t0, t1), keep in zip(zip(cuts[:-1], cuts[1:]), ins):
            p0, p1 = a + d * t0, a + d * t1
            if keep:
                if cur and np.hypot(*(cur[-1] - p0)) < 1e-9:
                    cur.append(p1)
                else:
                    if len(cur) >= 2:
                        out.append(np.array(cur))
                    cur = [p0, p1]
            else:
                if len(cur) >= 2:
                    out.append(np.array(cur))
                cur = []
    if len(cur) >= 2:
        out.append(np.array(cur))
    return out


def _ngon(c, r, n=10):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.stack([c[0] + r * np.cos(t), c[1] + r * np.sin(t)], 1)


_CACHE = {}


def _pattern():
    if _CACHE:
        return _CACHE
    L = _CACHE
    # light zone: drop what lies wholly under the opaque shapes drawn above it
    cover = _fill(_margin() + [_ST["tl_steel"], _ST["bt_steel"], _ST["bt_band"], _ST["bt_navy"], _HUD, _BAND])
    import cv2
    deep = cv2.erode(cover, np.ones((3, 3), np.uint8))
    res = _strip(-20, _H + 20, -100, 600, 145.96, 111.22, 33.54)
    for tone in ("l", "d"):
        lines, dots = res[tone]
        L[tone] = [_u(l) for l in lines if not _hit(deep, _samples(_u(l))).all()]
        L[tone + "dots"] = [(_u(d[:2]), d[2] * _K.mean()) for d in dots if not _hit(deep, _u(d[None, :2])).all()]
    L["bands"] = [Q for Q in (_u(B) for B in res["bands"]) if not _hit(deep, Q).all()]
    # the navy corners: the same strip a quarter turned, cut to the navy shapes
    L["navy"], L["navydots"] = [], []
    for Z, box, uoff, c, per in ((_ST["tl_navy"], (-5, -5, 200, 150), 82.41, 90.57, 146.99),
                                 (_ST["bt_navy"], (-5, 440, 445, 632), -442.56, 78.67, 143.97)):
        x0, y0, x1, y1 = box
        r = _strip(x0 + c, x1 + c, y0 + uoff, y1 + uoff, per, 111.22, 33.54, waves=False)

        def turn(P):
            P = np.asarray(P, float)
            return _u(np.stack([P[:, 1] - c, P[:, 0] - uoff], 1))
        for tone in ("l", "d"):
            for l in r[tone][0]:
                L["navy"] += [Q for Q in _clip_line(turn(l), Z) if np.hypot(*(Q[-1] - Q[0])) > 0.05 or len(Q) > 2]
            for d in r[tone][1]:
                p = turn(d[None, :2])
                rr = d[2] * _K.mean()
                if _inside(Z, _ngon(p[0], rr + 0.05)).all():
                    L["navydots"].append((p[0], rr))
    return L


def _lines(k, lines, w):
    for P in lines:
        if len(P) >= 2:
            k.line(P, w)


def _dots(k, dots):
    for c, r in dots:
        k.poly(_ngon(c, r, 10 if r < 0.4 else 18))


@el(42, "Navy HUD bars and wave sweeps on sky tribal triangles", HU, "panel", colors=_C42, role="a", mirror=False,
    z=20, texture=["none", 0, 0])
def _(k):
    k.poly(_HUD)
    k.poly(_BAND)


@el("042v", "Wave-column bands", NA, "panel", role=_PW, mirror=False, z=0)
def _(k):
    for Q in _pattern()["bands"]:
        k.poly(Q)


@el("042p", "Tribal triangle pattern, light lines", NA, "panel", role=_PL, mirror=False, z=1)
def _(k):
    _lines(k, _pattern()["l"], _LW)
    _dots(k, _pattern()["ldots"])


@el("042q", "Tribal triangle pattern, centre columns", NA, "panel", role=_PD, mirror=False, z=2)
def _(k):
    _lines(k, _pattern()["d"], _LW)
    _dots(k, _pattern()["ddots"])


@el("042g", "Clear margin around the bars", NA, "panel", role="m", mirror=False, z=3)
def _(k):
    for P in _margin():
        k.poly(P)


@el("042c", "Cyan parallelogram", HU, "panel", role="b", mirror=False, z=4)
def _(k):
    k.poly(_D["para"])


@el("042r", "Dark rules", HU, "panel", role=_RULE, mirror=False, z=4)
def _(k):
    U = np.array(_D["underline"])
    U[-1, 0] = 101.5
    k.line(U, 0.34)
    R = np.array(_D["rule"])
    R[0, 0] = -1.5
    k.line(R, 0.30)


@el("042s", "Steel wave sweeps", BL, "panel", role=_STEEL, mirror=False, z=5)
def _(k):
    k.poly(_ST["tl_steel"])
    k.poly(_ST["bt_steel"])


@el("042w", "White wave sweep", BL, "panel", role="l", mirror=False, z=6)
def _(k):
    k.poly(_ST["tl_white"])


@el("042n", "Navy corners", BL, "panel", role="a", mirror=False, z=8)
def _(k):
    k.poly(_ST["tl_navy"])
    k.poly(_ST["bt_navy"])


@el("042t", "Tribal pattern on the navy corners", NA, "panel", role=_PN, mirror=False, z=9)
def _(k):
    L = _pattern()
    _lines(k, L["navy"], _LW)
    _dots(k, L["navydots"])


@el("042o", "Gold wave lines", BL, "panel", role=_GOLD, mirror=False, z=10)
def _(k):
    for key in ("gold_tl", "gold_bot"):
        P = np.array(_D[key])
        # run the ends on past the panel edge along their tangents
        P = np.vstack([P[0] + (P[0] - P[1]) / np.hypot(*(P[0] - P[1])) * 2.0, P, P[-1] + (P[-1] - P[-2]) / np.hypot(*(P[-1] - P[-2])) * 2.0])
        k.line(P, 0.44)


@el("042z", "Cyan wave bands", BL, "panel", role="b", mirror=False, z=11)
def _(k):
    k.poly(_ST["tl_band"])
    k.poly(_ST["bt_band"])


@el("042k", "Dark rims on the bars", HU, "panel", role=_RULE, mirror=False, z=21)
def _(k):
    for P in (_HUD, _BAND):
        k.line(np.vstack([P, P[:1]]), 0.22)


@el("042h", "White stubs", HU, "panel", role="l", mirror=False, z=22)
def _(k):
    for P in _D["stubs"]:
        k.poly(P)


@el("042i", "Gold bar lines", HU, "panel", role=_GOLD, mirror=False, z=23)
def _(k):
    G = np.array(_D["gold_hud"])
    G[-1, 0] = 101.5
    k.line(G, 0.44)
    k.line(np.array(_D["gold_band"]), 0.44)
