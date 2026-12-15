"""Design 75: white body with a black yoke and black side bands, a white/green/orange zigzag band at each shoulder
ending in spikes, a striped chest under a ticked collar line, grey side panels with green/orange side stripes, all
over a light grey geometric texture (reference "esport template/images/114_687713805646386501.jpg", 436 x 626 px).

Measured, not traced (scratchpad d075/py: zig.py, zig2.py, measure.py, grey.py -> ref_data/d075.json; small flat
pieces fitted with checks/fit_shapes_d075.py, straight sides only -> d075.json "fit"). Panel units = (x + 0.5) *
100/436, (y + 0.5) * 125/626 (pixel centres). "JERSEY VECTOR" is masked out and not drawn.
  mirror    the flip difference is lowest about x 217.5 px (9.2 vs 16.4 at 1 px off): every piece is the left half.
  colours   black #030303, white #fdfdfd, green #259a5e, orange #e6983f (medians), side grey #cbcbcb (203),
            chest stripes #c8c8c8 (line centres 199-203), texture #e5e5e5 (thick marks median 230).
  zigzag    six edges (white, green, orange bands, black gaps between), each three straight runs fitted on the
            per-row colour transitions (rms 0.01-0.03 units): run 1 slopes dx/dy 0.237 (left edges) / 0.229
            (right edges), run 2 -0.87, run 3 0.56 (left) / 0.43-0.45 (right), so each band tapers to a spike below
            the collar (green/orange run 3 fitted on the spike rows, 138-176 px); corners and tips where the runs
            meet (green tip 31.43, 38.63; the fading colour width puts it at 31.27, 38.47).
  collar    the white body's top: y = 24.279 + 0.002319 u^2 + 4.05e-8 u^4, u = 50 - x (76 columns, rms 0.02); it
            runs on as a white needle to the left, lower edge y = 29.494 - 0.1259 x, tip where the two meet.
            Under it: 1.16 units of white, then black ticks 0.5 wide, 1.02 tall, centred between the stripes.
  stripes   chest lines every 1.2924 units (5.635 px, Fourier fit), one on the centre seam, 0.5 wide, from the
            tick row; from y 39.5 each narrows evenly to a point just past its measured end (y 58-69 units),
            which matches the measured fade (area-mean grey 238.6 at y 54, 242.8 at y 60, white by y 66).
  sides     black band: outer edge two straight lines (y = 43.098 + 0.76 x, then x = -5.7257 + 0.25697 y, rms 0.02)
            meeting at a sharp corner; inner edge one smoothing-spline curve through 470 row crossings. Grey panel
            edge another smoothing spline (102 rows) with its thin white needle. Side stripes and bars: two edge
            lines each from per-row / per-column colour mass, with the reference's 0.5-unit white margin.
            Bottom-left corner: three lines (71 rows each, rms 0.015). The small side blade: fit_shapes_d075.
  texture   my own, seeded: a network of thin lines (0.28 wide) between jittered points ~9 units apart, with
            some of its triangles holding groups of parallel bars (1.0 wide, pitch 2.0) or a filled wedge with a
            nested chevron; mirrored like the reference's. Matched to its cover (thick 20%, thin ~9%), mark sizes
            and the horizontal-heavy angle mix; none of the reference's marks are copied.
"""
import json
import os

import numpy as np
from scipy.interpolate import splev, splprep
from scipy.spatial import Delaunay

from elements import *  # noqa: F401,F403

_W, _H = 436, 626
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d075.json")) as _f:
    _D = json.load(_f)
_C75 = ["#fdfdfd", "#e6983f", "#259a5e", "#030303"]
_GREY, _LINE, _TEX = "#cbcbcb", "#c8c8c8", "#e5e5e5"
_FIX = np.array([0.5 * 100 / _W, 0.5 * 125 / _H])  # fit_shapes puts pixel centres on integers


# ───────── measured lines and curves ─────────

def _arc(x):
    c0, c2, c4 = _D["arc"]
    u = 50 - np.asarray(x, float)
    return c0 + c2 * u ** 2 + c4 * u ** 4


def _zx(e, s, y):
    a, b = _D["zig"][str(e)][s]
    return a + b * y


def _zmeet(e, s0, s1):
    a0, b0 = _D["zig"][str(e)][s0]
    a1, b1 = _D["zig"][str(e)][s1]
    y = (a1 - a0) / (b0 - b1)
    return np.array([a0 + b0 * y, y])


def _emeet(e0, e1, s):
    a0, b0 = _D["zig"][str(e0)][s]
    a1, b1 = _D["zig"][str(e1)][s]
    y = (a1 - a0) / (b0 - b1)
    return np.array([a0 + b0 * y, y])


def _edge(e, tip):
    """One band edge from above the panel to the spike tip: three straight runs meeting at sharp corners."""
    top = np.array([_zx(e, 0, -1.0), -1.0])
    return [top, _zmeet(e, 0, 1), _zmeet(e, 1, 2), np.asarray(tip, float)]


def _band(eL, eR, tip):
    L, R = _edge(eL, tip), _edge(eR, tip)
    return np.array(L[:-1] + [L[-1]] + R[:-1][::-1])


def _tips():
    return {"w": _emeet(0, 1, 2), "g": _emeet(2, 3, 2), "o": _emeet(4, 5, 2)}


def _needle_tip():
    a, b = _D["needle_low"]
    xs = np.linspace(4, 14, 4001)
    return np.array([xs[np.argmin(np.abs(_arc(xs) - (a + b * xs)))], 0])


def _spline(P, s_rms, step=0.25):
    """A smoothing spline through measured edge points (ordered), sampled every `step` units."""
    P = np.asarray(P, float)
    tck, _ = splprep([P[:, 0], P[:, 1]], s=len(P) * s_rms ** 2, k=3)
    L = np.sum(np.hypot(*np.diff(P, axis=0).T))
    t = np.linspace(0, 1, max(20, int(L / step)))
    return np.stack(splev(t, tck), 1)


def _inner():
    """The black band's inner edge, from where it meets the needle's lower edge down past the hem."""
    a, b = _D["needle_low"]
    P = np.array(_D["inner_pts"])
    P = P[P[:, 1] > a + b * P[:, 0] + 0.3]
    C = _spline(P, 0.04)
    # start exactly on the needle's lower edge: run the curve's first tangent up to it
    d = C[0] - C[1]
    d /= np.linalg.norm(d)
    # solve C0 + t d on y = a + b x
    t = (a + b * C[0][0] - C[0][1]) / (d[1] - b * d[0])
    J = C[0] + t * d
    d2 = C[-1] - C[-2]
    d2 /= np.linalg.norm(d2)
    end = C[-1] + d2 * (126.0 - C[-1][1]) / d2[1]
    return np.vstack([J, C, end])


def _outer():
    a1, b1 = _D["outer1"]  # y = a1 + b1 x
    a2, b2 = _D["outer2"]  # x = a2 + b2 y
    y = (a1 + b1 * a2) / (1 - b1 * b2)
    c1 = np.array([a2 + b2 * y, y])
    return np.array([[a2 + b2 * 126.0, 126.0], c1, [-1.0, a1 - b1]])


def _yoke():
    T = _needle_tip()
    T[1] = _arc(T[0])
    xs = np.linspace(50.3, T[0], 260)
    arc = np.c_[xs, _arc(xs)]
    I = _inner()
    return np.vstack([[[-1.0, -1.0], [50.3, -1.0]], arc, I, _outer()])


def _grey_panel():
    a1, b1 = _D["outer1"]
    a2, b2 = _D["outer2"]
    E = _spline(_D["grey_edge"], 0.05)
    # run the edge on past the black band's outer line (it ends under the black)
    d = E[-1] - E[-2]
    d /= np.linalg.norm(d)
    far = E[-1] + d * 2.5
    y = (a1 + b1 * a2) / (1 - b1 * b2)
    c1 = np.array([a2 + b2 * y, y])
    start = np.array([-1.0, E[0][1] - 0.4 * (E[0][0] + 1.0) / max(E[0][0] + 1.0, 1e-6)])
    return np.vstack([[[-1.0, a1 - b1 - 1.5]], [c1 + [0.6, -1.0]], [[a2 + b2 * far[1] + 1.2, far[1]]], far[None], E[::-1], [[-1.0, E[0][1] - 0.35]]])


def _grey_needle():
    """The thin white needle in the grey panel: centre line fitted on the brightest sub-pixel per row, its width
    growing from nothing at the top to 0.42 units where it meets the grey's edge."""
    N = np.array(_D["needle_grey"])[:-1]
    b, a = np.polyfit(N[:, 1], N[:, 0], 1)  # x = a + b y
    y0, y1 = N[0, 1] - 0.2, N[-1, 1] + 0.6
    c0, c1 = np.array([a + b * y0, y0]), np.array([a + b * y1, y1])
    n = np.array([1.0, -b]) / np.hypot(1, b)
    return np.array([c0, c1 + n * 0.21, c1 - n * 0.21])


def _corner_wedge():
    """Bottom-left: the black wedge between the white side and the white hairline (edges from 71 rows each)."""
    a0, b0 = _D["corner"]["wup"]
    a1, b1 = _D["corner"]["wlow"]
    x = (a1 - a0) / (b0 - b1)
    return np.array([[-0.6, a0 - 0.6 * b0], [x, a0 + b0 * x], [-0.6, a1 - 0.6 * b1]])


def _corner_tri():
    a, b = _D["corner"]["tri"]
    return np.array([[-0.6, a - 0.6 * b], [(126.0 - a) / b, 126.0], [-0.6, 126.0]])


# ───────── small flat pieces fitted with fit_shapes_d075 (straight sides) ─────────

def _meet(p0, p1, q0, q1):
    d1, d2 = p1 - p0, q1 - q0
    A = np.array([d1, -d2]).T
    if abs(np.linalg.det(A)) < 1e-9:
        return None
    s = np.linalg.solve(A, q0 - p0)
    return p0 + s[0] * d1


def _clean(segs, minlen=0.9, reach=1.6):
    """Vertices of a fitted straight-sided region; sides shorter than minlen between two longer sides are
    JPEG-blunted corners: the two neighbours run on to where they meet."""
    V = [np.array(s[1], float) + _FIX for s in segs]
    changed = True
    while changed and len(V) > 3:
        changed = False
        n = len(V)
        for i in range(n):
            a, b = V[i], V[(i + 1) % n]
            if np.linalg.norm(b - a) < minlen:
                q = _meet(V[i - 1], a, V[(i + 2) % n], b)
                if q is not None and np.linalg.norm(q - (a + b) / 2) < reach:
                    V[i] = q
                    del V[(i + 1) % n]
                    changed = True
                    break
    P = np.array(V)
    P[:, 0] = np.where(P[:, 0] < 0.05, -0.6, P[:, 0])  # sides on the panel edge run past it
    return P


def _side(colour):
    """The side stripes of one colour, from per-row (stripes) or per-column (bars) colour mass: two fitted edge
    lines each (rms 0.01-0.12 units). Stripes widen evenly from a needle tip (first row with colour) to a cut
    parallel to the bars; bars run off the panel edge and end in a cut parallel to the stripes."""
    out = []
    for key, S in sorted(_D["side"].items()):
        if not key.startswith(colour):
            continue
        a1, b1 = S["e1"][1], S["e1"][0]
        a2, b2 = S["e2"][1], S["e2"][0]
        if S["kind"] == "v":  # x = a + b y
            y0, y1 = S["y0"], S["y1"]
            tip = np.array([(a1 + a2) / 2 + (b1 + b2) / 2 * y0, y0])
            bl = np.array([a1 + b1 * y1, y1])
            m = -0.42  # cut: y = bl_y + m (x - bl_x)
            # e2: x = a2 + b2 y; y = bl_y + m (a2 + b2 y - bl_x)
            y = (bl[1] + m * (a2 - bl[0])) / (1 - m * b2)
            br = np.array([a2 + b2 * y, y])
            out.append(np.array([tip, br, bl]))
        else:  # y = a + b x
            x1 = S["x1"]
            br = np.array([x1, a2 + b2 * x1])
            c = 0.22  # cut: x = br_x + c (y - br_y)
            # e1: y = a1 + b1 x -> y = a1 + b1 (br_x + c (y - br_y))
            y = (a1 + b1 * (br[0] - c * br[1])) / (1 - b1 * c)
            tr = np.array([br[0] + c * (y - br[1]), y])
            out.append(np.array([[-0.6, a1 - 0.6 * b1], tr, br, [-0.6, a2 - 0.6 * b2]]))
    return out


def _grow(V, d):
    """A convex polygon grown by d: mitred corners, bevelled where the mitre would run past 2 d (needle tips)."""
    V = np.asarray(V, float)
    if 0.5 * np.sum(V[:, 0] * np.roll(V[:, 1], -1) - np.roll(V[:, 0], -1) * V[:, 1]) < 0:
        V = V[::-1]
    out = []
    n = len(V)
    for i in range(n):
        p0, p1, p2 = V[i - 1], V[i], V[(i + 1) % n]
        u0 = (p1 - p0) / np.linalg.norm(p1 - p0)
        u1 = (p2 - p1) / np.linalg.norm(p2 - p1)
        n0, n1 = np.array([u0[1], -u0[0]]), np.array([u1[1], -u1[0]])  # outward for counter-clockwise (y down)
        m = n0 + n1
        cosh = np.linalg.norm(m) / 2
        if cosh > 0.5:
            out.append(p1 + m / np.linalg.norm(m) * d / cosh)
        else:
            out.extend([p1 + n0 * d + u0 * d, p1 + n1 * d - u1 * d])
    return np.array(out)


def _fit(layer, pick):
    return [_clean(_D["fit"][layer][i]["segs"]) for i in pick]


# ───────── chest stripes, ticks ─────────
_VP = _D["vlines"]["period"]
_VW = 0.5
_FADE = 39.5


def _vx(k):
    """Stripe k (k = 38 sits on the centre seam)."""
    return 50.0 - (38 - k) * _VP


def _stripes():
    ends = {int(k): v for k, v in _D["vlines"]["ends"].items()}
    out = []
    for k in range(11, 39):
        # stripes hidden by the black blade or its spikes: the median of the measured ends
        e = ends.get(k) if k not in (13, 14, 16, 17) else None
        e = float(np.median(list(ends.values()))) if e is None else e
        x = _vx(k)
        x0, x1 = x - _VW / 2, min(x + _VW / 2, 50.0)
        # the stripes fade out below the badge: each narrows evenly from y 39.5 (the badge's top; full width above)
        # to a point 0.5 past its measured end (area-mean grey over 12 stripes matches within 4 levels)
        tip = e + 0.5
        if k == 38:  # the seam stripe: its left half, ending on the seam
            out.append([[x0, _arc(x0) + 1.0], [50.0, _arc(50.0) + 1.0], [50.0, tip], [x0, _FADE]])
        else:
            out.append([[x0, _arc(x0) + 1.0], [x1, _arc(x1) + 1.0], [x1, _FADE], [x, tip], [x0, _FADE]])
    return out


def _ticks():
    out = []
    for k in range(21, 38):
        x = _vx(k) + _VP / 2
        x0, x1 = x - 0.25, x + 0.25
        out.append([[x0, _arc(x0) + 1.16], [x1, _arc(x1) + 1.16], [x1, _arc(x1) + 2.18], [x0, _arc(x0) + 2.18]])
    return out


# ───────── my geometric texture (seeded) ─────────

def _rect(p, q, w):
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = q - p
    L = np.linalg.norm(d)
    if L < 1e-6:
        return None
    n = np.array([-d[1], d[0]]) / L * w / 2
    e = d / L * w / 2  # run on past the ends so joints close
    return np.array([p - e + n, q + e + n, q + e - n, p - e - n])


def _clip_poly(P, a, b, c):
    """Keep the part of convex polygon P where a x + b y <= c."""
    out = []
    f = lambda p: c - (a * p[0] + b * p[1])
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


def _in_tri(P, T):
    """Clip convex polygon P to triangle T."""
    T = np.asarray(T, float)
    if np.cross(T[1] - T[0], T[2] - T[0]) < 0:
        T = T[::-1]
    for i in range(3):
        p, q = T[i], T[(i + 1) % 3]
        d = q - p
        # inside is left of p->q: cross(d, x - p) >= 0  <=>  -d1 x + d0 y ... rewrite as a x + b y <= c
        a, b = d[1], -d[0]
        c = a * p[0] + b * p[1]
        P = _clip_poly(P, a, b, c)
        if len(P) < 3:
            return None
    return P


def _allowed(P):
    """Texture shows on the white body and the white side areas only: never above the collar line (black yoke,
    zigzag band, needle) nor in the bottom-left black corner and its white hairline."""
    P = np.asarray(P, float)
    if np.any(P[:, 1] < _arc(np.clip(P[:, 0], 0, 50)) + 0.6):
        return False
    a, b = _D["corner"]["wup"]
    if np.any(P[:, 1] > a - 0.4 + b * P[:, 0]):
        return False
    return True


_LW = 0.32  # texture line width, units


def _net(r, sp, ang, p_line, p_bars, p_wedge, p_inset):
    """One layer of the texture: a Delaunay network over jittered points ~sp apart (grid turned by ang degrees),
    its edges drawn as thin lines, some of its triangles filled with bars, a wedge or an inset outline."""
    c_, s_ = np.cos(np.radians(ang)), np.sin(np.radians(ang))
    pts = []
    for j, v in enumerate(np.arange(-60, 60, sp * 0.87)):
        for u in np.arange(-70 + (j % 2) * sp / 2, 70, sp):
            q = np.array([u + r.uniform(-0.3, 0.3) * sp, v + r.uniform(-0.27, 0.27) * sp])
            x, y = 25 + c_ * q[0] - s_ * q[1], 75 + s_ * q[0] + c_ * q[1]
            if -6 < x < 50 and 18 < y < 132:
                pts.append([x, y])
    for y in np.arange(20, 132, sp * 0.87):  # points on the seam, so the mirrored copy joins the network
        pts.append([50.0, y + r.uniform(-0.25, 0.25) * sp])
    pts = np.array(pts)
    tri = Delaunay(pts)
    thin, thick = [], []
    edges = set()
    for s in tri.simplices:
        for i in range(3):
            a, b = sorted((s[i], s[(i + 1) % 3]))
            edges.add((a, b))
    for a, b in sorted(edges):
        p, q = pts[a], pts[b]
        if abs(p[0] - 50) < 1e-6 and abs(q[0] - 50) < 1e-6:
            continue  # the seam itself is not a line
        if np.linalg.norm(q - p) < 2.6 * sp and r.random() < p_line:
            thin.append(_rect(p, q, _LW))
    for s in tri.simplices:
        T = pts[s]
        if max(np.linalg.norm(T[i] - T[i - 1]) for i in range(3)) > 2.6 * sp:
            continue  # hull slivers
        c = T.mean(0)
        u = r.random()
        if u < p_bars:
            # parallel bars across the triangle, parallel to one side (pitch 2.0, bars 1.0)
            i = r.integers(3)
            p, q = T[i], T[(i + 1) % 3]
            d = (q - p) / np.linalg.norm(q - p)
            n = np.array([-d[1], d[0]])
            if (c - p) @ n < 0:
                n = -n
            h = (T[(i + 2) % 3] - p) @ n
            for m in range(int(r.integers(3, 5))):
                o0 = 0.6 + m * 2.0
                if o0 + 1.0 > h * 0.8:
                    break
                B = np.array([p - d * 30 + n * o0, q + d * 30 + n * o0, q + d * 30 + n * (o0 + 1.0), p - d * 30 + n * (o0 + 1.0)])
                Q = _in_tri(B, c + (T - c) * 0.88)
                if Q is not None and len(Q) >= 3:
                    thick.append(Q)
        elif u < p_bars + p_wedge:
            # a filled wedge in one corner with a nested chevron line
            i = r.integers(3)
            v, e1, e2 = T[i], T[(i + 1) % 3] - T[i], T[(i + 2) % 3] - T[i]
            s0 = r.uniform(0.28, 0.42)
            thick.append(np.array([v + e1 * 0.12, v + e1 * (0.12 + s0), v + e2 * (0.12 + s0)]))
            k2 = 0.28 + s0
            apex = v + (e1 + e2) * 0.2
            thin.append(_rect(v + e1 * k2, apex, _LW))
            thin.append(_rect(apex, v + e2 * k2, _LW))
        elif u < p_bars + p_wedge + p_inset:
            I = c + (T - c) * 0.55
            for m in range(3):
                thin.append(_rect(I[m], I[(m + 1) % 3], _LW))
    return thin, thick


def _texture():
    r = np.random.default_rng(7501)
    # two overlapping networks (the reference's marks overlap in layers): a fine one and a coarser turned one
    t1, k1 = _net(r, 7.0, 0, 0.6, 0.06, 0.12, 0.1)
    t2, k2 = _net(r, 10.5, 30, 0.55, 0.26, 0.08, 0.0)
    thin, thick = t1 + t2, k1 + k2
    out = []
    for P in thin + thick:
        if P is None or len(P) < 3:
            continue
        P = _clip_poly(np.asarray(P, float), 1, 0, 50.0)
        if len(P) >= 3 and _allowed(P):
            out.append(P)
    return out


# ───────── pieces ─────────

@el(75, "Black yoke with green orange zigzags", SK, "panel", colors=_C75, role="l", mirror=True, z=20,
    texture=["none", 0, 0])
def _(k):
    k.poly(_yoke())
    for P in _fit("black", [4]):  # the side blade's black outline
        k.poly(P)
    k.poly(_corner_wedge())
    k.poly(_corner_tri())


@el("075w", "White zigzag band and spike", SK, "panel", role="m", mirror=True, z=21)
def _(k):
    k.poly(_band(0, 1, _tips()["w"]))
    k.poly(_grey_needle())


@el("075g", "Green zigzag band and side stripes", SK, "panel", role="b", mirror=True, z=22)
def _(k):
    k.poly(_band(2, 3, _tips()["g"]))
    for P in _fit("green", [5]) + _side("green"):
        k.poly(P)


@el("075o", "Orange zigzag band and side stripes", SK, "panel", role="a", mirror=True, z=22)
def _(k):
    k.poly(_band(4, 5, _tips()["o"]))
    for P in _fit("orange", [1]) + _side("orange"):
        k.poly(P)


@el("075h", "White margins round the side stripes", PA, "panel", role="m", mirror=True, z=5)
def _(k):
    # the reference keeps a white margin (~0.5 units) between the side stripes and the texture
    for P in _side("green") + _side("orange"):
        k.poly(_grow(P, 0.5))


@el("075s", "Grey side panels", PA, "panel", role=_GREY, mirror=True, z=10)
def _(k):
    k.poly(_grey_panel())


@el("075v", "Grey chest stripes", PA, "panel", role=_LINE, mirror=True, z=3)
def _(k):
    for P in _stripes():
        k.poly(P)


@el("075k", "Black collar ticks", PA, "panel", role="l", mirror=True, z=4)
def _(k):
    for P in _ticks():
        k.poly(P)


@el("075t", "Light grey geometric texture", MA, "panel", role=_TEX, mirror=True, z=1)
def _(k):
    for P in _texture():
        k.poly(P)
