"""Design 19: black shirt with a white claw frame round a glowing black hex panel, grey drop edges, a fine grey
honeycomb on the white sides and barcode stripes with a dark honeycomb over all the black.

Reference "esport template/images/014_969470257290377849.jpg" (436 x 626 px, pure greys), mirrored about x 218.0
(white-mask mirror difference 1.7 %, the minimum over 215-218). The crest, "LOGO CLUB" and "SPONSOR" are not drawn
(masked out and never measured). Measured, not traced (scratchpad d019/: clean.py, m5-m15.py, hexfit*.py). All
numbers are in the reference's continuous pixels (pixel i spans i..i+1); _u converts to panel units.
  shapes    checks/fit_shapes.py (straight sides meeting at sharp corners; worst fit 0.60 px) on cleaned masks:
            the hex lines were removed (3 px opening of the light shapes, small parts dropped; the thin grey lines on
            the white closed over) and the lettering painted black; then, at 8x, grey was kept only as a plateau
            (opening r 0.5 px), so a direct white/black edge (whose anti-aliased ramp passes through grey) gets no
            false grey line: there the light and white outlines both sit at the 50 % level (prep2.py).
            ref_data/d019.json, layers light (grey + white: 4 shapes, 1 hole), white (4 shapes, 1 hole), black (the
            panel is black region 1, its outline from the needle tip at segment 13 round to segment 35, where the
            needle splits it from the black below). The few fitted "curves" are drawn straight, vertices within
            0.1 units of their neighbours' line are dropped, and the sides that cross the mirror axis are run on
            straight to it (_to_axis), so the two halves meet in exact points there.
  colours   base #010101, stripes #1f1f1f (31.7), grey edges #b3b3b3 (median 179), white #ffffff
  stripes   vertical, a 106.928 px repeat of ten bands (centres fitted over three repeats, rms 0.04 px), widths at
            half level 1.68 1.02 3.61 5.87 6.73 8.51 8.42 6.91 5.52 2.49 px, centres 111.26 + (0 10.53 20.90 32.90
            43.19 53.41 64.17 75.05 85.77 95.95) px. The leftmost ~50 px of the reference carry slightly wider bands
            (its left edge is a mirrored copy); the tile keeps the measured repeat.
  hex A     pointy-top, columns 16.7268 px, rows 14.4681 px (joint correlation fit over the panel and the stripes),
            a vertical side on the axis in the row 7.23 px above the panel centre (y 305.76): row phase 20.500.
            On the black: black lines 1.6 px at opacity 0.32 (line 21.8 on stripes 31.7), so they show only on
            the stripes. On the panel: white lines 1.25 px, alpha 1.09 (I - 16) / 239 with I = 7.86 + 180.73
            exp(-((x-218)^2 / 2 95.44^2 + (y-245.41)^2 / 2 102.85^2)) (fit rms 14.6 grey levels), 12 steps; the
            1.09 brings the rendered line mean to the reference's (95.1 grey levels).
  hex B     the white sides: pointy-top, columns 12.0469 px, rows 10.4028 px, a cell centred on the axis in the
            row at y 16.09 (correlation 0.90); black lines 1.207 px at alpha A / 254, A = 52.0 exp(-((x-50.63)^2 /
            2 67.54^2 + (y-253.84)^2 / 2 73.06^2)) per side (fit rms 4.3), 10 steps; nothing on the top frame.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import T, TX, pat

_W, _H, _AX = 436.0, 626.0, 218.0
_SX, _SY = 100 / _W, 125 / _H
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d019.json")) as _f:
    _D = json.load(_f)

_C19 = ["#010101", "#ffffff", "#b3b3b3", "#ffffff"]


def _u(P):
    return np.asarray(P, float) * [_SX, _SY]


# ───────── fitted shapes: clean outlines ─────────

def _bez(s, step=0.2):
    p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
    n = max(6, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3


def _meet(a0, a1, b0, b1):
    d0, d1 = a1 - a0, b1 - b0
    A = np.array([d0, -d1]).T
    if abs(np.linalg.det(A)) < 1e-9:
        return None
    t = np.linalg.solve(A, b0 - a0)
    return a0 + t[0] * d0


_OFF = np.array([0.5 * _SX, 0.5 * _SY])  # the fit's pixel-index coordinates -> continuous pixels


def _clean(segs):
    """Segments as [kind, points], shifted to pixel centres; short caps (one to three short segments) between two
    long sides are replaced by the point where those sides meet (sharp needle tips and corners); a curve within
    0.2 units of its chord becomes a straight side."""
    S = [[s[0], [np.array(p, float) + _OFF for p in s[1:-1]]] for s in segs]
    for X in S:  # every side of this design is straight: the few short "curves" are fit noise at junctions
        if X[0] == "C":
            X[0], X[1] = "L", [X[1][0], X[1][3]]

    def seglen(X):
        return np.linalg.norm(X[1][-1] - X[1][0])

    def end_line(X, at_end):
        P = X[1]
        if X[0] == "L":
            return P[0], P[-1] - P[0]
        return (P[3], P[3] - P[2]) if at_end else (P[0], P[1] - P[0])

    changed = True
    while changed and len(S) > 4:
        changed = False
        n = len(S)
        for j in range(n):
            for run in (1, 2, 3):
                A, B = S[j - 1], S[(j + run) % n]
                R = [S[(j + i) % n] for i in range(run)]
                chord = np.linalg.norm(R[-1][1][-1] - R[0][1][0])
                if seglen(A) < 1.2 or seglen(B) < 1.2 or any(seglen(r) > 2.2 for r in R):
                    continue
                pa, da = end_line(A, True)
                pb, db = end_line(B, False)
                da, db = da / np.linalg.norm(da), db / np.linalg.norm(db)
                needle = float(da @ db) < -0.82
                mid = (R[0][1][0] + R[-1][1][-1]) / 2
                if chord > (2.2 if needle else 1.0):
                    continue
                q = _meet(pa, pa + da, pb, pb + db)
                ok = q is not None and np.linalg.norm(q - mid) <= (4.5 if needle else 1.0)
                ok = ok and (q - A[1][-1]) @ da >= -(chord + 0.3) and (B[1][0] - q) @ db >= -(chord + 0.3)
                if not ok:
                    if needle or chord > 0.6 or run > 1:
                        continue
                    q = mid
                ea, eb = q - A[1][-1], q - B[1][0]
                A[1][-1] = q
                if A[0] == "C":
                    A[1][2] = A[1][2] + ea
                B[1][0] = q
                if B[0] == "C":
                    B[1][1] = B[1][1] + eb
                for i in sorted(((j + i) % n for i in range(run)), reverse=True):
                    del S[i]
                changed = True
                break
            if changed:
                break
    return _straighten(S)


def _straighten(S, tol=0.1):
    """Drop corners that are not corners: a vertex within tol units (0.45 px) of the line through its two
    neighbours (a jog of the fit where two pieces of one straight side meet) goes, so the side is one line."""
    P = [X[1][0] for X in S]
    changed = True
    while changed and len(P) > 3:
        changed = False
        best, bi = tol, None
        n = len(P)
        for i in range(n):
            a, b, c = P[i - 1], P[i], P[(i + 1) % n]
            d = c - a
            L = np.linalg.norm(d)
            if L < 1e-9:
                continue
            e = abs(d[0] * (b - a)[1] - d[1] * (b - a)[0]) / L
            between = 0 <= (b - a) @ d <= L * L
            if e < best and between:
                best, bi = e, i
        if bi is not None:
            del P[bi]
            changed = True
    return [["L", [P[i], P[(i + 1) % len(P)]]] for i in range(len(P))]


def _ring(S):
    pts = []
    for kind, P in S:
        if kind == "L":
            pts.append(P[0])
        else:
            pts.extend(_bez(["C"] + [p.tolist() for p in P]))
    R = np.array(pts)
    # sides along the panel's edges run on past it (1 unit), sliding along the side that leaves the border
    for ax, edge, out, tol in ((0, _OFF[0], -1.0, 0.5), (1, _OFF[1], -1.0, 0.3), (1, 125.0, 126.0, 0.3)):
        on = np.abs(R[:, ax] - edge) < tol
        Q = R.copy()
        n = len(R)
        for i in np.nonzero(on)[0]:
            for nb in ((i - 1) % n, (i + 1) % n):
                if not on[nb] and abs(R[nb, ax] - R[i, ax]) > 1e-6:
                    t = (out - R[i, ax]) / (R[nb, ax] - R[i, ax])
                    Q[i] = R[i] + t * (R[nb] - R[i])
                    break
            else:
                Q[i, ax] = out
        R = Q
    return _to_axis(R)


def _to_axis(R, eps=1.0):
    """The fit closes the left half on its cut at x 220 px, so the sides that cross the axis end in short stubs
    there. Each run of points within eps of the axis (or past it) is replaced by the two sides around it run on
    straight to the axis: the halves then meet exactly on the axis, and corners there are exact."""
    n = len(R)
    near = R[:, 0] > 50.0 - eps
    if not near.any() or near.all():
        return R
    start = int(np.nonzero(~near)[0][0])
    Rr = np.roll(R, -start, 0)
    nr = near[np.r_[start:n, 0:start]]
    out = []
    i = 0
    while i < n:
        if not nr[i]:
            out.append(Rr[i])
            i += 1
            continue
        j = i
        while j < n and nr[j]:
            j += 1
        a0, a1 = Rr[i - 1], Rr[i]            # the side running in
        b0, b1 = Rr[j % n], Rr[j - 1]        # the side running out (from outside back toward the run)
        for p, q in ((a0, a1), (b0, b1)):
            d = q - p
            if abs(d[0]) < 1e-9:
                out.append(np.array([50.0, q[1]]))
            else:
                t = (50.0 - p[0]) / d[0]
                out.append(p + t * d)
        i = j
    return np.array(out)


def _area(V):
    V = np.asarray(V)
    return 0.5 * np.sum(V[:, 0] * np.roll(V[:, 1], -1) - np.roll(V[:, 0], -1) * V[:, 1])


def _keyhole(outer, holes):
    """One ring for a shape with holes: each hole joined to the outline by a zero-width bridge from its nearest
    outline point, wound the other way (non-zero fill leaves it empty)."""
    R = np.asarray(outer, float)
    if _area(R) < 0:
        R = R[::-1]
    for Hh in holes:
        Hh = np.asarray(Hh, float)
        if _area(Hh) > 0:
            Hh = Hh[::-1]
        d = ((R[:, None] - Hh[None]) ** 2).sum(2)
        i, j = np.unravel_index(np.argmin(d), d.shape)
        Hr = np.roll(Hh, -j, 0)
        R = np.vstack([R[:i + 1], Hr, Hr[:1], R[i:]])
    return R


def _shapes(layer):
    regs = _D[layer]
    outs = [(r, _ring(_clean(r["segs"]))) for r in regs if not r["hole"]]
    holes = [_ring(_clean(r["segs"])) for r in regs if r["hole"]]
    res = []
    for r, R in outs:
        lo, hi = R.min(0), R.max(0)
        mine = [Hh for Hh in holes if (Hh.min(0) > lo).all() and (Hh.max(0) < hi).all()]
        res.append(_keyhole(R, mine) if mine else R)
    return res


_LIGHT = _shapes("light")
_WHITE = _shapes("white")


def _panel():
    """The hex panel: black region 1 from the needle tip (segment 13) round the top to segment 35; points on the
    fit's cut at the axis go to the axis."""
    pts = []
    for s in _D["black"][1]["segs"][13:36]:
        pts.extend([s[1]] if s[0] == "L" else _bez(s).tolist())
    P = np.array(pts) + _OFF
    return _to_axis(P)


_PANEL = _panel()


# ───────── clipping ─────────

def _clip(P, n, c):
    """Sutherland-Hodgman: the part of polygon P with n.p <= c."""
    P = np.asarray(P, float)
    out = []
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = c - p @ n, c - q @ n
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out)


def _inside(P, pts):
    import cv2
    C = np.asarray(P, np.float32)
    return [cv2.pointPolygonTest(C, (float(x), float(y)), True) for x, y in pts]


def _clip_to(polys, quad):
    """The parts of the (any-shape) polygons inside a convex quad (clockwise or not)."""
    Q = np.asarray(quad, float)
    if _area(Q) < 0:
        Q = Q[::-1]
    out = []
    lo, hi = Q.min(0), Q.max(0)
    for P in polys:
        if (P.max(0) < lo).any() or (P.min(0) > hi).any():
            continue
        d = _inside(P, Q)
        near = ((P >= lo - 1e-9) & (P <= hi + 1e-9)).all(1).any()
        if min(d) > 1e-6 and not near:
            out.append(Q)
            continue
        if max(d) < -1e-6 and not near:
            # a polygon edge may still cross the quad: fall through to the clip
            pass
        R = P
        for i in range(4):
            a, b = Q[i], Q[(i + 1) % 4]
            e = b - a
            n = np.array([e[1], -e[0]])  # outward for a counter-clockwise (area > 0) quad in y-down coordinates
            R = _clip(R, n, n @ a)
            if len(R) < 3:
                break
        if len(R) >= 3 and abs(_area(R)) > 1e-5:
            out.append(R)
    return out


def _seg(p, q, w, ext):
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = (q - p) / np.linalg.norm(q - p)
    n = np.array([-d[1], d[0]]) * w / 2
    a, b = p - d * ext, q + d * ext
    return [a + n, b + n, b - n, a - n]


# ───────── stripes and the hex lattice A tile ─────────

_SP = 106.928
_SO = [111.26, 121.79, 132.16, 144.16, 154.45, 164.67, 175.43, 186.31, 197.03, 207.21]
_SW = [1.68, 1.02, 3.61, 5.87, 6.73, 8.51, 8.42, 6.91, 5.52, 2.49]


@pat("d019-stripes", "Swelling barcode stripes", TX, "vertical stripes bars barcode lines esports", scale=round(_SP * _SX / 100, 6))
def _():
    """Design 19's stripes: ten vertical bands per 106.928 px repeat, placed as measured from the panel's axis."""
    k = T()
    s = 100 / _SP
    for c, w in zip(_SO, _SW):
        x = ((c - _AX) * s) % 100
        h = w / 2 * s
        k.poly([[x - h, -1], [x + h, -1], [x + h, 101], [x - h, 101]])
    return k


_HA_PX, _HR_PX = 16.7268, 14.4681
# 3 columns x 4 rows in one square tile: 3 a = 11.509 units, 4 r = 11.556 units; the tile side splits the 0.4 %
_S = (3 * _HA_PX * _SX + 4 * _HR_PX * _SY) / 2
_A, _R = _S / 3, _S / 4


def _hex_edges(cx, cy, A, R):
    """The three sides a pointy-top cell owns (upper two slants and the left side)."""
    h, t, s = A / 2, 2 * R / 3, R / 3
    top, ul, ll, ur = (cx, cy - t), (cx - h, cy - s), (cx - h, cy + s), (cx + h, cy - s)
    return [(ul, top), (top, ur), (ll, ul)]


_LW_DARK = 1.6 * (_SX + _SY) / 2


@pat("d019-hex", "Hex mesh lines", TX, "honeycomb hex hexagon mesh lines esports", scale=round(_S / 100, 6))
def _():
    """Design 19's hex mesh A: 3 x 4 pointy-top cells per tile, a vertical side on the tile's x 0 in the rows at
    tile y -12.5 + 50 k (the row half a row pitch above the panel centre)."""
    k = T()
    f = 100 / _S
    for j in range(4):
        y = -12.5 + 25 * j
        sh = 100 / 6 if j % 2 == 0 else 0.0
        for i in range(3):
            for p, q in _hex_edges(sh + i * 100 / 3, y, 100 / 3, 25):
                k.poly(np.array(_seg(p, q, _LW_DARK * f, 0.3 * _LW_DARK * f)))
    return k


# ───────── the pieces ─────────

@el(19, "Black hex shield in a white claw frame", SH, "panel", colors=_C19, role="a", mirror=True, z=3,
    texture=[["es-tx-d019-stripes", round(_SP * _SX / 100, 6), 1.0, "#1f1f1f"],
             ["es-tx-d019-hex", round(_S / 100, 6), 0.32, "#010101"]])
def _(k):
    for R in _WHITE:
        k.poly(R)


@el("019b", "Grey drop edges", SH, "panel", role="b", mirror=True, z=2)
def _(k):
    for R in _LIGHT:
        k.poly(R)


def _graded_lines(edges, alpha, amax, levels, w, clip):
    """Pieces for lattice edges graded by alpha at each edge's midpoint, clipped to the polygons in clip."""
    step = amax / levels
    groups = [[] for _ in range(levels)]
    for p, q in edges:
        m = (np.asarray(p) + np.asarray(q)) / 2
        a = alpha(m)
        if a < step / 2:
            continue
        groups[min(int(a / step), levels - 1)].append(_seg(p, q, w, 0.3 * w))
    return groups


# panel lines: lattice A (the tile's own pitches, so they sit on the dark mesh), only on the left half
_PANEL_L = _clip(_PANEL, np.array([1.0, 0.0]), 50.0)


def _panel_edges():
    out = []
    for j in range(-20, 21):
        y = 62.5 - _R / 2 + j * _R
        sh = _A / 2 if j % 2 == 0 else 0.0
        if y < 10 or y > 105:
            continue
        for i in range(-12, 2):
            out += _hex_edges(50 + sh + i * _A, y, _A, _R)
    return out


def _alpha_panel(m):
    x, y = m[0] / _SX, m[1] / _SY
    I = 7.86 + 180.73 * np.exp(-0.5 * (((x - 218.0) / 95.44) ** 2 + ((y - 245.41) / 102.85) ** 2))
    return max(0.0, 1.09 * (I - 16) / 239)


_PL = 12
_PMAX = 1.09 * (7.86 + 180.73 - 16) / 239
_PGROUPS = _graded_lines(_panel_edges(), _alpha_panel, _PMAX, _PL, 1.253 * (_SX + _SY) / 2, None)


_PCLIP = [[R for quad in g for R in _clip_to([_PANEL_L], quad)] for g in _PGROUPS]


def _panel_level(lv):
    def draw(k):
        for R in _PCLIP[lv]:
            k.poly(R)
    return draw


for _lv in range(_PL):
    if _PCLIP[_lv]:
        el(f"019p{_lv:02d}", "Glowing hex lines on the panel", HU, "panel", role="#ffffff", mirror=True, z=1,
           opacity=round(_PMAX * (_lv + 0.5) / _PL, 4))(_panel_level(_lv))


# white-side lines: lattice B, exact pitches, on the white shapes' left halves
_BA, _BR, _BY0 = 12.0469, 10.4028, 16.09


def _white_edges():
    out = []
    A, R = _BA * _SX, _BR * _SY
    for j in range(0, 60):
        y = (_BY0 + j * _BR) * _SY
        sh = 0.0 if j % 2 == 0 else A / 2
        for i in range(-19, 2):
            cx = 50 + sh + i * A
            for p, q in _hex_edges(cx, y, A, R):
                if max(p[0], q[0]) <= 50.0 + 1e-9:
                    out.append((p, q))
    return out


def _alpha_white(m):
    x, y = m[0] / _SX, m[1] / _SY
    return 52.0 * np.exp(-0.5 * (((x - 50.63) / 67.54) ** 2 + ((y - 253.84) / 73.06) ** 2)) / 254


_WL = 10
_WMAX = 52.0 / 254
_WGROUPS = _graded_lines(_white_edges(), _alpha_white, _WMAX, _WL, 1.207 * (_SX + _SY) / 2, None)
_WHITE_L = [P for P in (_clip(R, np.array([1.0, 0.0]), 50.0) for R in _WHITE) if len(P) >= 3]


_WCLIP = [[R for quad in g for R in _clip_to(_WHITE_L, quad)] for g in _WGROUPS]


def _white_level(lv):
    def draw(k):
        for R in _WCLIP[lv]:
            k.poly(R)
    return draw


for _lv in range(_WL):
    if _WCLIP[_lv]:
        el(f"019w{_lv:02d}", "Fine grey hex lines on the white", HU, "panel", role="#000000", mirror=True, z=4,
           opacity=round(_WMAX * (_lv + 0.5) / _WL, 4))(_white_level(_lv))
