"""Design 15 from the reference "007_969470257291136526.jpg" (436 x 626 px): black with a red and white racing frame:
a red and a white line run from the shoulders round the chest and down, a white spike, a broad red sweep from the side
to a point at the waist, a red ladder with black rungs and two white curves below; a grey honeycomb glows in the centre
of the black, a finer light-red honeycomb glows on the red, and both colours carry fine vertical stripes. Mirrored
about x 218 px. The crest, "LOGO CLUB" and "SPONSOR" are not drawn (masked out while measuring).

Measured, not traced (scratchpad d015/: an6-an19, prep.py). Numbers in reference px; _u() converts to panel units.
  shapes    checks/fit_shapes.py, organic (smooth Bezier runs within 0.5 px, sharp tips kept), on the left half with
            the crest masked (and "SPONSOR" for the white); the ladder's rungs were painted over red first (edges
            interpolated across each rung) so the ladder is one shape. The red line is rebuilt as one even line: its
            outer edge a smoothing spline through 542 row crossings (50% level, rms 0.18 px), the inner edge that
            curve offset by the measured width 4.61 px (sd 0.29 over 370 rows); the sweep's upper edge a spline
            through its own row crossings (rms 0.20 px) run on to where it meets the line (the black slit's tip,
            y 395.5); the line's outer edge continues as the sweep's tail to its tip (163.7, 544.5).
            Where a shape meets the panel edge, the fade of the last px is dropped and its sides run straight on.
            ref_data/d015.json: red 2 shapes (the sweep with the line as one outline, the ladder), white 4 shapes.
  rungs     7 black bars across the ladder, centres y 412.74 + 32.554 k (rms spacing 32.46..32.80), thickness
            1.31 + 0.727 k px (each from its row darkness profile).
  honeycomb grey lines on black: pointy-top cells, pitch 17.175 x 14.852 px (regular, R 9.90; correlation fit 0.74),
            a vertical side on the axis; lines 1.5 px, glow = white at alpha 0.0033 * I, I = 162.5 (1 - r)
            with r = |((x - 218) / 203.9, (y - 256.4) / 234.5)| (fit rms 3.9 grey levels over 330 cells); drawn in
            alpha steps of 0.06.
  red comb  light-red lines (white over red): pitch 9.47 x 8.16 px, lines 1.2 px, its own phase on the sweep and the
            ladder; glow a Gaussian per shape (sweep: peak at (82.3, 326.5), sd 41.6 x 55.3; ladder (113.5, 470.5),
            sd 45.2 x 69.9), alpha 0.0049 / 0.0060 per grey level; steps of 0.04.
  stripes   black: 24 light stripes per half (white at alpha 0.065: grey 17.5 on 1), widths swelling 0.8..6.9 px;
            red: 26 lighter stripes (white at alpha 0.097: G 38 -> 59); both from column medians, half-level edges.
  colours   base #010101, red #ef2937, white #fefefe.
"""
import json
import os

from elements import *  # noqa: F401,F403

_W, _H, _AX = 436.0, 626.0, 218.0
_C15 = ["#010101", "#ef2937", "#fefefe", "#ffffff"]
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d015.json")) as _f:
    _D15 = json.load(_f)


def _u(P):
    return np.asarray(P, float) * [100 / _W, 125 / _H]


def _px(P):
    return np.asarray(P, float) * [_W / 100, _H / 125]


def _outline15(r):
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / 0.25)))
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
    return np.array(pts)


def _area(P):
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


def _clip_half(P, a, b, c):
    """Sutherland-Hodgman: keep a x + b y <= c."""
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


def _clip_convex(P, C):
    """Subject P (any simple outline) clipped by the convex polygon C (either winding)."""
    C = np.asarray(C, float)
    if _area(C) < 0:
        C = C[::-1]
    for i in range(len(C)):
        p, q = C[i - 1], C[i]
        d = q - p  # inside is left of p->q (area > 0)
        a, b = d[1], -d[0]
        P = _clip_half(P, a, b, a * p[0] + b * p[1])
        if P is None or abs(_area(P)) < 1e-9:
            return None
    return P


def _back(P, i, step, dist=1.5):
    """The point about `dist` units of outline away from P[i], walking in direction step (+1 / -1)."""
    n, j, L = len(P), i, 0.0
    while L < dist:
        k = (j + step) % n
        L += np.linalg.norm(P[k] - P[j])
        j = k
        if j == i:
            break
    return P[j]


def _snap_border(P, eps=1.0):
    """Where an outline meets the panel's edge, the reference's last few px fade and bend, so the outline's points
    within eps of the edge are dropped and the two sides are run on straight along their own direction past the
    edge; the outline is then cut at the edge, so it meets the border cleanly."""
    for ax, lim, out in ((0, 0.0, -1), (1, 0.0, -1), (1, 125.0, 1)):
        near = np.abs(P[:, ax] - lim) < eps
        if not near.any() or near.all():
            continue
        n = len(P)
        s0 = int(np.nonzero(~near)[0][0])
        P, near = np.roll(P, -s0, 0), np.roll(near, -s0)
        res, i = [], 0
        while i < n:
            if not near[i]:
                res.append(P[i])
                i += 1
                continue
            j = i
            while j + 1 < n and near[j + 1]:
                j += 1
            a, b = P[i - 1], P[(j + 1) % n]
            for q, d in ((a, a - _back(P, i - 1, -1)), (b, b - _back(P, (j + 1) % n, 1))):
                d = d / (np.linalg.norm(d) + 1e-12)
                go = lim + out * 1.5 - q[ax]
                if d[ax] * go > 1e-3:
                    res.append(q + d * go / d[ax])
                else:
                    e = q.copy()
                    e[ax] = lim + out * 1.5
                    res.append(e)
            i = j + 1
        P = np.array(res)
    for a_, b_, c_ in ((-1, 0, 0), (0, -1, 0), (0, 1, 125)):
        P = _clip_half(P, a_, b_, c_)
    return P


def _bridge(outer, hole):
    """One outline for a shape with a hole: a zero-width slit from the outer edge to the hole, the hole run the
    other way round (the hole's ink cancels under the non-zero rule through the slit-joined single ring)."""
    if _area(outer) * _area(hole) > 0:
        hole = hole[::-1]
    d = np.linalg.norm(outer[:, None] - hole[None], axis=2)
    i, j = np.unravel_index(np.argmin(d), d.shape)
    return np.vstack([outer[:i + 1], hole[j:], hole[:j + 1], outer[i:]])


def _shapes15(layer):
    regs = _D15[layer]
    outs = []
    for r in regs:
        P = np.array(r["poly"], float) if "poly" in r else _outline15(r)
        if r["hole"]:
            # the hole lies in the shape whose box holds it
            c = P.mean(0)
            k = max(range(len(outs)), key=lambda q: (outs[q][:, 0].min() <= c[0] <= outs[q][:, 0].max()) * (outs[q][:, 1].min() <= c[1] <= outs[q][:, 1].max()) * abs(_area(outs[q])))
            outs[k] = _bridge(outs[k], P)
        else:
            outs.append(P)
    return [_snap_border(P) for P in outs]


_RED = _shapes15("red")
_WHITE = _shapes15("white")
_RED_PX = [_px(P) for P in _RED]
_BAND, _LADDER = 0, 1  # _RED: the sweep joined by the red line, the ladder


def _inside(P_px, x, y):
    import cv2
    return cv2.pointPolygonTest(np.asarray(P_px, np.float32).reshape(-1, 1, 2), (float(x), float(y)), True)


def _clip_to(P_px, poly_px):
    """poly (convex, px) clipped to the shape P_px: whole when far inside, nothing when far outside."""
    c = poly_px.mean(0)
    r = np.max(np.linalg.norm(poly_px - c, axis=1))
    d = _inside(P_px, *c)
    if d > r + 0.01:
        return poly_px
    if d < -r - 0.01:
        return None
    return _clip_convex(P_px, poly_px)


# ───────── honeycombs ─────────

def _hex_edges(p, h, x0, y0, w, box):
    """Pointy-top honeycomb lines w px wide, cells centred on (x0 + j p / 2 + i p, y0 + j h). Each edge is one
    polygon mitred at both joints (the corner points are where neighbouring lines' sides cross), so the lines of a
    joint meet without overlapping. Returns (polygon, midpoint) in px for edges whose midpoint lies in box."""
    R = 2 * h / 3
    xa, ya, xb, yb = box
    out = []

    def side_meet(V, d1, d2):
        # the point where the side of the line along d1 facing d2 meets the side of the line along d2 facing d1
        n1 = np.array([-d1[1], d1[0]])
        n1 = n1 if n1 @ d2 > 0 else -n1
        n2 = np.array([-d2[1], d2[0]])
        n2 = n2 if n2 @ d1 > 0 else -n2
        A = np.array([d1, -d2]).T
        t = np.linalg.solve(A, (V + n2 * w / 2) - (V + n1 * w / 2))
        return V + n1 * w / 2 + t[0] * d1

    for j in range(int(np.floor((ya - y0) / h)) - 2, int(np.ceil((yb - y0) / h)) + 3):
        for i in range(int(np.floor((xa - x0 - j * p / 2) / p)) - 2, int(np.ceil((xb - x0 - j * p / 2) / p)) + 3):
            cx, cy = x0 + j * p / 2 + i * p, y0 + j * h
            T = np.array([cx, cy - R])
            TL, TR = np.array([cx - p / 2, cy - R / 2]), np.array([cx + p / 2, cy - R / 2])
            BL = np.array([cx - p / 2, cy + R / 2])
            UP = np.array([cx, cy - 2 * R])          # T's third line goes straight up
            UL = np.array([cx - p, cy - R])           # TL's third line goes up-left
            DL = np.array([cx - p, cy + R])           # BL's third line goes down-left
            # each cell owns three lines: TL-T, T-TR and TL-BL; the other two lines at each end set the mitres
            cells = [
                (TL, T, [UL, BL], [UP, TR]),
                (T, TR, [UP, TL], [np.array([cx + p, cy - R]), np.array([cx + p / 2, cy + R / 2])]),
                (TL, BL, [UL, T], [DL, np.array([cx, cy + R])]),
            ]
            for a, b, ea, eb in cells:
                m = (a + b) / 2
                if not (xa <= m[0] <= xb and ya <= m[1] <= yb):
                    continue
                d = (b - a) / np.linalg.norm(b - a)
                ua = [(q - a) / np.linalg.norm(q - a) for q in ea]
                ub = [(q - b) / np.linalg.norm(q - b) for q in eb]
                # at a: the mitre points with the two other lines there; at b the same
                n = np.array([-d[1], d[0]])
                sa = sorted(ua, key=lambda u: u @ n)   # [on the -n side, on the +n side]
                sb = sorted(ub, key=lambda u: u @ n)
                pa_m, pa_p = side_meet(a, d, sa[0]), side_meet(a, d, sa[1])
                pb_m, pb_p = side_meet(b, -d, sb[0]), side_meet(b, -d, sb[1])
                out.append((np.array([a, pa_p, pb_p, b, pb_m, pa_m]), m))
    return out


def _levels(items, step, top):
    """Group (polygon, alpha) by alpha rounded to the step; alphas under half a step are dropped."""
    g = {}
    for P, a in items:
        q = int(round(min(a, top) / step))
        if q >= 1:
            g.setdefault(q, []).append(P)
    return g


def _black_comb():
    p, h = 17.175, 14.852
    x0, y0 = _AX - 12.5 * p, 8.54
    items = []
    for P, m in _hex_edges(p, h, x0, y0, 1.5, (-10, -10, _AX + 9, _H + 10)):
        r = np.hypot((m[0] - _AX) / 203.9, (m[1] - 256.4) / 234.5)
        a = 0.0033 * 162.5 * max(0.0, 1 - r)
        if a <= 0:
            continue
        Q = _clip_half(P, 1, 0, _AX)            # left half only: the mirrored copy draws the rest
        Q = Q if Q is None else _clip_half(Q, -1, 0, 0)
        Q = Q if Q is None else _clip_half(Q, 0, -1, 0)
        Q = Q if Q is None else _clip_half(Q, 0, 1, _H)
        if Q is not None:
            items.append((_u(Q), a))
    return _levels(items, 0.06, 0.6)


def _red_comb():
    items = []
    for key, idx, kk in (("band", _BAND, 0.0049), ("ladder", _LADDER, 0.0060)):
        S = _RED_PX[idx]
        x0, y0 = _D15["redhex"][key]["phase"]
        A, cx, cy, sx, sy, rho = _D15["redhex"][key]["model"]
        box = (S[:, 0].min() - 3, S[:, 1].min() - 3, S[:, 0].max() + 3, S[:, 1].max() + 3)
        for P, m in _hex_edges(9.47, 8.16, x0, y0, 1.2, box):
            dx, dy = (m[0] - cx) / sx, (m[1] - cy) / sy
            a = kk * A * np.exp(-0.5 * (dx * dx + dy * dy - 2 * rho * dx * dy) / (1 - rho ** 2))
            if a < 0.02:
                continue
            Q = _clip_to(S, P)
            if Q is not None and abs(_area(Q)) > 1e-4:
                items.append((_u(Q), a))
    return _levels(items, 0.04, 0.4)


_BC, _RC = _black_comb(), _red_comb()


def _stripes(ivals, shapes=None):
    out = []
    for a, b in ivals:
        R = np.array([[a, -2], [b, -2], [b, _H + 2], [a, _H + 2]], float)
        if shapes is None:
            out.append(_u(_clip_half(_clip_half(R, 0, -1, 0), 0, 1, _H)))
        else:
            for S in shapes:
                Q = _clip_to(S, R)
                if Q is not None and abs(_area(Q)) > 1e-4:
                    out.append(_u(Q))
    return out


@el(15, "Black honeycomb with red sweeps and white blades", BL, "panel", colors=_C15, role="a", mirror=True, z=3,
    texture=["none", 0, 0])
def _(k):
    for P in _RED:
        k.poly(P)


@el("015s", "Fine light stripes on black", PA, "panel", role="#ffffff", mirror=True, z=1, opacity=0.065)
def _(k):
    for P in _stripes(_D15["stripes_black_px"]):
        k.poly(P)


def _comb_piece(levels, q, step, z, label):
    @el(f"015{label}{q}", f"Honeycomb glow {label} {q}", HU, "panel", role="#ffffff", mirror=True, z=z, opacity=round(q * step, 3))
    def _(k):
        for P in levels[q]:
            k.poly(P)


for _q in sorted(_BC):
    _comb_piece(_BC, _q, 0.06, 2, "h")


@el("015r", "Light stripes on the red", PA, "panel", role="#ffffff", mirror=True, z=4, opacity=0.097)
def _(k):
    for P in _stripes(_D15["stripes_red_px"], _RED_PX):
        k.poly(P)


for _q in sorted(_RC):
    _comb_piece(_RC, _q, 0.04, 5, "q")


@el("015g", "Black rungs across the red ladder", PA, "panel", role="m", mirror=True, z=6)
def _(k):
    S = _RED_PX[_LADDER]
    for j in range(7):
        c, t = 412.74 + 32.554 * j, 1.31 + 0.727 * j
        Q = _clip_to(S, np.array([[40, c - t / 2], [200, c - t / 2], [200, c + t / 2], [40, c + t / 2]], float))
        if Q is not None:
            k.poly(_u(Q))


@el("015w", "White lines, spike and curves", BL, "panel", role="b", mirror=True, z=7)
def _(k):
    for P in _WHITE:
        k.poly(P)
