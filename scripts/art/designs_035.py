"""Design 35: royal blue sweeps and grey zigzag lines on white (the user's reference 047_714735403397624118.jpg,
1400 x 1948 px; asymmetric, drawn whole, mirror=False everywhere).

Every shape is measured on the reference (ref_data/d035.json, panel units unless marked px):
  blue      5 flat regions #00349a (the tall top blade, the thin left blade, the big lower-left sweep with its
            notch, two lower-right claws), fitted by fit_shapes.py (organic, smooth 2 px, worst fit 0.60 px)
  navy      3 streaks #00246e inside the big sweep (worst fit 0.58 px)
  grey      #b3b3b3: the band round the big sweep (fitted with the blue under it, so no seam), the top swoosh and
            the flat right wedge (worst fit 0.92 px on the band's faded end, which is replaced, see below)
  fades     both grey gradients are LINEAR (median grey per 4 px bin along the best direction, linear fit rms
            0.004 in opacity): the swoosh along 60.25 deg (px), opacity 0 at s = 318.0 px, 1 at s = 798.6 px;
            the band along 80.0 deg, opacity 1 at s = 1068.7 px, 0 at s = 1995.1 px. Drawn as 18 opacity steps:
            nested copies of the clean shape cut by straight lines across the fade, step m adding 1/(19-m), so the
            stack reads m/18 (4.2 grey levels a step); the opaque end joins the flat grey piece.
  lines     3 zigzag lines, 5.16 px wide (darkness integral across the line, all three), centre line measured to
            sub-pixel (darkness centroid across the line) and fitted piece by piece between the mitred corners with
            one cubic each (worst 0.42 px); corners where neighbouring pieces' end tangents meet, mitred joins; the
            short line ends 3.2 px past its last centre point with a square end.
  edges     where a shape runs off the reference (a 1-2 px frame) or into a faded, unmeasurable end (swoosh top,
            band tail), its fitted edges run on straight along their end tangents past the panel edge.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d035.json")) as _f:
    _D = json.load(_f)

_W, _H = _D["size"]
_SX, _SY = 100 / _W, 125 / _H
_C35 = ["#ffffff", "#00349a", "#b3b3b3", "#00246e"]
_N = 18                                     # opacity steps of each fade
_LW = _D["stroke_w_px"] * np.sqrt(_SX * _SY)  # 5.16 px -> 0.349 units, one width everywhere


def _bez(b, t):
    b = np.asarray(b, float)
    t = np.asarray(t, float)[:, None]
    return (1 - t) ** 3 * b[0] + 3 * (1 - t) ** 2 * t * b[1] + 3 * (1 - t) * t ** 2 * b[2] + t ** 3 * b[3]


def _dense(segs):
    """A fitted region as one closed polyline: curves sampled every ~0.2 units."""
    pts = []
    for s in segs:
        if s[0] == "L":
            pts.append(s[1])
        else:
            b = np.array(s[1:5], float)
            n = max(8, int(np.ceil(np.sum(np.hypot(*np.diff(b, axis=0).T)) / 0.2)))
            pts.extend(_bez(b, np.linspace(0, 1, n, endpoint=False)).tolist())
    return np.array(pts)


def _area(P):
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


# the panel, grown a little: shapes that leave the reference run on to here
_R = (-0.8, -0.8, 100.8, 125.8)


def _exit(p, d):
    """Where the ray p + t d leaves the grown panel."""
    ts = []
    for i, (lo, hi) in enumerate(((_R[0], _R[2]), (_R[1], _R[3]))):
        if d[i] > 1e-12:
            ts.append((hi - p[i]) / d[i])
        elif d[i] < -1e-12:
            ts.append((lo - p[i]) / d[i])
    return p + d * max(0.0, min(ts))


def _perim(p):
    """Position of a point on the grown panel's outline, measured clockwise from the top-left corner."""
    x0, y0, x1, y1 = _R
    w, h = x1 - x0, y1 - y0
    dl = [abs(p[1] - y0), abs(p[0] - x1), abs(p[1] - y1), abs(p[0] - x0)]
    i = int(np.argmin(dl))
    return [p[0] - x0, w + p[1] - y0, w + h + x1 - p[0], 2 * w + h + y1 - p[1]][i]


_CORNERS = [(_R[0], _R[1]), (_R[2], _R[1]), (_R[2], _R[3]), (_R[0], _R[3])]
_PER = 2 * (_R[2] - _R[0] + _R[3] - _R[1])
_CPOS = [0.0, _R[2] - _R[0], _R[2] - _R[0] + _R[3] - _R[1], 2 * (_R[2] - _R[0]) + _R[3] - _R[1]]


def _walk(a, b, cw, via):
    """Corners passed going from perimeter position a to b (clockwise or not)."""
    out = []
    if cw:
        span = (b - a) % _PER
        for c, q in zip(_CORNERS, _CPOS):
            if 0 < (q - a) % _PER < span:
                out.append(((q - a) % _PER, c))
    else:
        span = (a - b) % _PER
        for c, q in zip(_CORNERS, _CPOS):
            if 0 < (a - q) % _PER < span:
                out.append(((a - q) % _PER, c))
    ok = sum(((v - a) % _PER <= span) if cw else ((a - v) % _PER <= span) for v in via)
    return [c for _, c in sorted(out)], ok


def _inside(P, Z):
    """Points of P inside the polygon Z (ray casting)."""
    x, y = P[:, 0], P[:, 1]
    r = np.zeros(len(P), bool)
    for (x0, y0), (x1, y1) in zip(Z, np.roll(Z, -1, 0)):
        if y0 == y1:
            continue
        c = ((y0 > y) != (y1 > y)) & (x < x0 + (y - y0) * (x1 - x0) / (y1 - y0))
        r ^= c
    return r


def _fix(P, boxes_px=()):
    """Drop the outline's points on the reference's frame (within 1.2 units, ~18 px, of its edge: the fitted edges bend into its 1-2 px frame there) or in a faded, unmeasurable
    box; the fitted edges either side run on straight along their end tangents past the panel edge, joined round
    the outside."""
    m = 1.2
    bad = (P[:, 0] < m) | (P[:, 0] > 100 - m) | (P[:, 1] < m) | (P[:, 1] > 125 - m)
    for z in boxes_px:
        if len(z) == 4 and np.ndim(z[0]) == 0:
            x0, y0, x1, y1 = z
            bad |= (P[:, 0] > x0 * _SX) & (P[:, 0] < x1 * _SX) & (P[:, 1] > y0 * _SY) & (P[:, 1] < y1 * _SY)
        else:
            bad |= _inside(P, np.array(z, float) * [_SX, _SY])
    if not bad.any():
        return P
    i0 = int(np.argmax(bad & ~np.roll(bad, -1)))  # last bad point of a run: start after it
    P, bad = np.roll(P, -(i0 + 1), 0), np.roll(bad, -(i0 + 1))
    runs, gaps, cur, gap = [], [], [], []
    for p, b in zip(P, bad):
        if b:
            if cur:
                runs.append(np.array(cur))
                cur = []
            gap.append(p)
        else:
            if gap:
                gaps.append(np.array(gap))
                gap = []
            cur.append(p)
    if cur:
        runs.append(np.array(cur))
    gaps.append(np.array(gap))
    out = []
    for i, r in enumerate(runs):
        out.extend(r.tolist())
        nxt = runs[(i + 1) % len(runs)]
        t1 = r[-1] - r[-2]
        e1 = _exit(r[-1], t1 / np.hypot(*t1))
        t2 = nxt[0] - nxt[1]
        e2 = _exit(nxt[0], t2 / np.hypot(*t2))
        a, b = _perim(e1), _perim(e2)
        via = [_perim(_exit(q, q - np.array([50.0, 62.5]))) for q in gaps[i]]
        c1, ok1 = _walk(a, b, True, via)
        c2, ok2 = _walk(a, b, False, via)
        # round the side the dropped points were on (most of them), else the shorter way
        out.extend([e1.tolist()] + (c1 if (ok1, -len(c1)) >= (ok2, -len(c2)) else c2) + [e2.tolist()])
    return np.array(out)


def _clip(P, n, c):
    """The parts of the simple polygon P where n.p >= c, as separate polygons (crossings paired along the line,
    so a cut through a notch gives clean pieces, never slivers)."""
    P = np.asarray(P, float)
    f = P @ n - c
    f[np.abs(f) < 1e-9] = 1e-9
    if (f >= 0).all():
        return [P]
    if (f < 0).all():
        return []
    d = np.array([-n[1], n[0]])
    nodes = []  # (point, inside?, crossing id or None)
    xs = []
    for i in range(len(P)):
        a, b, fa, fb = P[i], P[(i + 1) % len(P)], f[i], f[(i + 1) % len(P)]
        nodes.append([a, fa >= 0, None])
        if (fa >= 0) != (fb >= 0):
            q = a + (b - a) * (fa / (fa - fb))
            nodes.append([q, True, len(xs)])
            xs.append(dict(node=len(nodes) - 1, t=float(q @ d), enter=fa < 0))
    order = sorted(range(len(xs)), key=lambda j: xs[j]["t"])
    partner = {}
    for k in range(0, len(order), 2):
        partner[order[k]], partner[order[k + 1]] = order[k + 1], order[k]
    seen, out = set(), []
    for j0 in range(len(xs)):
        if not xs[j0]["enter"] or j0 in seen:
            continue
        poly, j = [], j0
        while True:
            seen.add(j)
            i = xs[j]["node"]
            poly.append(nodes[i][0])
            i = (i + 1) % len(nodes)
            while nodes[i][2] is None:
                poly.append(nodes[i][0])
                i = (i + 1) % len(nodes)
            jx = nodes[i][2]  # the leaving crossing
            poly.append(nodes[i][0])
            j = partner[jx]
            if j == j0:
                break
        Q = np.array(poly)
        if abs(_area(Q)) > 1e-4:
            out.append(Q)
    return out


def _fade_pieces(P, fd):
    """Opacity steps of a linear fade: [(opacity, [polygons])], the opaque step last."""
    th = np.radians(fd["theta"])
    n = np.array([np.cos(th) / _SX, np.sin(th) / _SY])  # s (px along the fade) from panel units
    sg = 1.0 if fd["s1"] > fd["s0"] else -1.0
    out = []
    for m in range(1, _N + 1):
        c = fd["s0"] + (m - 0.5) / _N * (fd["s1"] - fd["s0"])
        out.append((1.0 / (_N + 1 - m), _clip(P, n * sg, c * sg)))
    return out


# ───────── the shapes ─────────
_BLUE = [_fix(_dense(s)) for s in _D["blue"]]
_NAVY = [_fix(_dense(s)) for s in _D["navy"]]
_WEDGE = _fix(_dense(_D["wedge"]))
_SWOOSH = _fix(_dense(_D["swoosh"]), [(470, -10, 700, 60), (470, -10, 600, 100)])
_BAND = _fix(_dense(_D["band"]), [[(640, 1600), (900, 1760), (1000, 1790), (1500, 1800), (1500, 1990), (640, 1990)]])
_SW_F = _fade_pieces(_SWOOSH, _D["fades"]["swoosh"])
_BA_F = _fade_pieces(_BAND, _D["fades"]["band"])


# ───────── the zigzag lines ─────────
def _meet(p, t, q, u):
    """Where the lines p + a t and q + b u meet."""
    A = np.array([t, -u]).T
    a = np.linalg.solve(A, q - p)
    return p + a[0] * t


def _unit(v):
    v = np.asarray(v, float)
    return v / np.hypot(*v)


def _stroke_polys(pieces, end_px=None):
    B = [np.array(b, float) for b in pieces]
    n = len(B)
    tin = [_unit(b[3] - b[2]) for b in B]   # direction leaving each piece's end
    tout = [_unit(b[1] - b[0]) for b in B]  # direction entering each piece's start
    corners = [_meet(B[i][3], tin[i], B[i + 1][0], tout[i + 1]) for i in range(n - 1)]
    polys = []
    w = _LW / 2
    for i, b in enumerate(B):
        C = _bez(b, np.linspace(0, 1, max(12, int(np.sum(np.hypot(*np.diff(b, axis=0).T)) / 0.2))))
        # run on straight 3 units past both ends (to the corner and beyond, or off the panel)
        C = np.vstack([C[0] - tout[i] * np.linspace(3, 0, 16)[:-1, None], C, C[-1] + tin[i] * np.linspace(0, 3, 16)[1:, None]])
        d = np.gradient(C, axis=0)
        d /= np.hypot(*d.T)[:, None]
        N = np.c_[-d[:, 1], d[:, 0]]

        def band(j0, j1):
            return np.vstack([C[j0:j1] + N[j0:j1] * w, (C[j0:j1] - N[j0:j1] * w)[::-1]])
        cuts = []
        if i > 0:  # the mitre line at the corner before this piece: keep this piece's side
            k = corners[i - 1]
            u, v = -tin[i - 1], tout[i]
            bi = _unit(u + v)
            mm = v - (v @ bi) * bi
            cuts.append((mm, mm @ k))
        if i < n - 1:
            k = corners[i]
            u, v = -tin[i], tout[i + 1]
            bi = _unit(u + v)
            mm = u - (u @ bi) * bi
            cuts.append((mm, mm @ k))
        if i == n - 1 and end_px is not None:  # a square end
            e = b[3] + tin[i] * np.hypot(*(tin[i] * [end_px * _SX, end_px * _SY]))
            cuts.append((-tin[i], -tin[i] @ e))
        # each end is cut on its own short stretch (a long curved piece could cross a cut line again far away);
        # the stretches overlap the middle by a sample, so they join without a seam
        L = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]
        h0, h1 = int(np.searchsorted(L, 5.0)), int(np.searchsorted(L, L[-1] - 5.0))
        stretches = [(0, len(C), cuts)] if h1 - h0 < 8 else [(0, h0 + 1, cuts[:1] if i > 0 else []), (h0, h1 + 1, []), (h1, len(C), cuts[1:] if i > 0 else cuts)]
        for j0, j1, cs in stretches:
            parts = [band(j0, j1)]
            for nn, cc in cs:
                parts = [r for p in parts for r in _clip(p, nn, cc)]
            polys += parts
    return polys


_LINES = _stroke_polys(_D["strokes"]["A"]) + _stroke_polys(_D["strokes"]["B"]) + _stroke_polys(_D["strokes"]["C"], _D["stroke_end_C"])


# ───────── pieces ─────────
@el(35, "Royal blue sweeps with grey zigzag lines", BL, "panel", colors=_C35, role="a", z=20, mirror=False,
    texture=["none", 0, 0])
def _(k):
    for P in _BLUE:
        k.poly(P)


@el("035n", "Navy streaks in the blue sweep", BL, "panel", role="l", z=21, mirror=False)
def _(k):
    for P in _NAVY:
        k.poly(P)


@el("035g", "Grey band, wedge and zigzag lines", BL, "panel", role="b", z=1, mirror=False)
def _(k):
    for P in _SW_F[-1][1] + _BA_F[-1][1] + [_WEDGE] + _LINES:
        k.poly(P)


def _make(key, label, z, op, polys):
    @el(key, label, BL, "panel", role="b", z=z, mirror=False, opacity=round(op, 4))
    def _(k):
        for P in polys:
            k.poly(P)


for _m, (_op, _ps) in enumerate(_SW_F[:-1], 1):
    if _ps:
        _make("035s%02d" % _m, "Grey swoosh fade %d" % _m, 1 + _m, _op, _ps)
for _m, (_op, _ps) in enumerate(_BA_F[:-1], 1):
    if _ps:
        _make("035b%02d" % _m, "Grey band fade %d" % _m, 1 + _m, _op, _ps)
