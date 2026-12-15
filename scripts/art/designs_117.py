"""Design 117: black jersey with a grey batik-style ornament lattice, red shoulders, red side panels and red claw blades.

Reference 197_658651514288926720.jpg (905 x 1200 px), mirrored about x 452.0 px (flip difference; 49.94 units).
The "EPS BACKGROUND VECTOR" box is masked out before measuring. Panel units: x*100/905, y*125/1200.
  colours   black #020202 (base), red #fe000a, ornament grey #363636 (medians)
  red       7 regions on the left half (shoulder, two upper claws, the side panel, the long inner blade, the
            notched side needle, the short needle under the shoulder claws): checks/fit_shapes.py, organic
            smooth Bezier sides (worst fit 0.60 px); points on the panel border are pushed out past it
  ornament  TEXTURE, my own drawing: a lattice measured by template matching of the reference's motifs:
            columns 159.4 px apart, rows 151.29 px apart, every other row shifted 43 px right; butterfly-type
            motif at (270, 68) px, a diamond-type motif 80 px to its right. Motif sizes from the averaged cell
            (33 repeats): diamond 66 x 150 px with an inner diamond 46 x 66 px, butterfly fan 80 x 145 px around a
            29 x 34 px centre block; lines 3.3 px (grey cover of the black body 0.33 vs 0.38 in the reference).
            The motifs are my own construction, generated, not fitted from the reference's marks: a pointed
            diamond with two nested wavy arches and nested inner diamonds with arrow ticks; a fan of eight
            teardrop petals (spirals on the upright ones, dots on the slanted ones) round a framed block with two
            rings, with spikes and side wedges. Every line is one even width (mitred bands, one polygon each);
            marks wholly under the red are left out and lines are cut where they run under it (~275 KB).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d117.json")) as _f:
    _D = json.load(_f)

_C117 = ["#020202", "#fe000a", "#363636", "#ffffff"]
_SX, _SY = 100 / 905, 125 / 1200


def _outline(r):
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / 0.25)))
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
    return _past_border(np.array(pts))


def _past_border(P, band=1.2):
    """The fit closes a shape along the image border with rounded corners. Drop everything within `band` units of
    the left, top and bottom edges, run each remaining edge straight on along its own end tangent to past the
    panel edge, and join outside the panel (through the panel corner when two different edges are met)."""
    near = (P[:, 0] < band) | (P[:, 1] < band) | (P[:, 1] > 125 - band)
    if not near.any():
        return P
    r = int(np.argmax(near))
    P, near = np.roll(P, -r, 0), np.roll(near, -r)
    runs, cur = [], []
    for p, nb in zip(P, near):
        if nb:
            if cur:
                runs.append(np.array(cur))
            cur = []
        else:
            cur.append(p)
    if cur:
        runs.append(np.array(cur))

    def ray(p, d):
        ts = []
        if d[0] < -1e-9:
            ts.append(((-1 - p[0]) / d[0], "l"))
        if d[1] < -1e-9:
            ts.append(((-1 - p[1]) / d[1], "t"))
        if d[1] > 1e-9:
            ts.append(((126 - p[1]) / d[1], "b"))
        t, side = min(ts)
        return p + d * t, side

    def tangent(R, at_end):
        Q = R[::-1] if at_end else R
        L = np.r_[0, np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]
        j = min(int(np.searchsorted(L, 1.0)), len(Q) - 1)
        d = Q[0] - Q[j]
        return d / np.hypot(*d)

    corner = {("l", "b"): [-1, 126], ("b", "l"): [-1, 126], ("l", "t"): [-1, -1], ("t", "l"): [-1, -1]}
    out = []
    ends = []
    for R in runs:
        a, sa = ray(R[0], tangent(R, False))
        b, sb = ray(R[-1], tangent(R, True))
        ends.append((a, sa, b, sb))
        out.append(np.vstack([a, R, b]))
    res = []
    for i, seg in enumerate(out):
        res.append(seg)
        sb = ends[i][3]
        sa = ends[(i + 1) % len(out)][1]
        if (sb, sa) in corner:
            res.append(np.array([corner[(sb, sa)]], float))
    return np.vstack(res)


_RED = [_outline(r) for r in _D["red"] if not r["hole"]]


@el(117, "Black batik lattice with red claws", BL, "panel", colors=_C117, role="a", mirror=True, z=2,
    texture=["none", 0, 0])
def _(k):
    for P in _RED:
        k.poly(P)


# ───────── ornament (my own motifs on the measured lattice), drawn in reference px then mapped ─────────
_LW = 3.3
_PX, _PY, _SHIFT, _X0, _Y0 = 159.4, 151.29, 43.0, 270.0, 68.0


def _u(P):
    return np.asarray(P, float) * [_SX, _SY]


def _mitre(P, h, closed):
    """Offsets of a polyline's points by h along mitred normals (exact at corners, smooth along curves)."""
    P = np.asarray(P, float)
    D = np.diff(np.vstack([P, P[:1]]) if closed else P, axis=0)
    D /= np.hypot(*D.T)[:, None]
    N = np.c_[-D[:, 1], D[:, 0]]
    if closed:
        n0, n1 = np.roll(N, 1, 0), N
    else:
        n0, n1 = np.vstack([N[:1], N]), np.vstack([N, N[-1:]])
    m = n0 + n1
    m /= np.hypot(*m.T)[:, None]
    return m * (h / np.maximum(np.sum(m * n1, 1), 0.35))[:, None]


_VIS = None  # set while the ornament is drawn: red shapes shrunk by a line width (reference px raster)


def _hid_pts(P):
    far = (P[:, 0] < -8) | (P[:, 0] > 913) | (P[:, 1] < -8) | (P[:, 1] > 1208)  # well past the panel edge
    q = np.round(P / 2).astype(int)  # the mask is at half resolution of the reference px
    qx = np.clip(q[:, 0], 0, _VIS.shape[1] - 1)
    qy = np.clip(q[:, 1], 0, _VIS.shape[0] - 1)
    return far | (_VIS[qy, qx] > 0)


def _thin(P, d=0.4):
    """Drop points closer than d px to the last kept one (they add only direction noise); keep the end point."""
    keep = [0]
    for i in range(1, len(P)):
        if np.hypot(*(P[i] - P[keep[-1]])) > d:
            keep.append(i)
    if keep[-1] != len(P) - 1:
        keep[-1] = len(P) - 1
    P = P[keep]
    # around a sharp corner (a turn over 30 deg) keep no points within 3 px of it: their offsets would fold
    # over the mitred corner and leave a nick
    if len(P) > 4:
        D = np.diff(P, axis=0)
        D /= np.hypot(*D.T)[:, None]
        turn = np.r_[0, np.sum(D[:-1] * D[1:], 1), 0]
        drop = np.zeros(len(P), bool)
        for i in np.nonzero(turn < np.cos(np.radians(30)))[0]:
            if 0 < i < len(P) - 1:
                near = np.hypot(*(P - P[i]).T) < 3.0
                near[i] = False
                drop |= near
        drop[0] = drop[-1] = False
        P = P[~drop]
    return P


def _band_open(k, P, h, cap=True):
    P = _thin(P)
    if len(P) < 2:
        return
    if len(P) == 2:
        P = np.vstack([P[0], (P[0] + P[1]) / 2, P[1]])
    O = _mitre(P, h, False)
    Q = P.copy()
    d0, d1 = P[1] - P[0], P[-1] - P[-2]
    if cap:
        Q[0] -= d0 / np.hypot(*d0) * h * 0.5
        Q[-1] += d1 / np.hypot(*d1) * h * 0.5
    k.poly(_u(np.vstack([Q + O, (Q - O)[::-1]])))


def _line(k, P, w=_LW, closed=False, hide=None):
    """An even-width line as ONE polygon. Closed: the band's outer edge, a zero-width bridge and its inner edge
    run back (a keyhole ring: non-zero fill leaves the inside open). Open: a band with square ends."""
    P = np.asarray(P, float)
    P = _thin(P)
    if closed and np.hypot(*(P[0] - P[-1])) < 0.4:
        P = P[:-1]
    h = w / 2
    if _VIS is not None or hide is not None:
        hid = _hid_pts(P) if _VIS is not None else np.zeros(len(P), bool)
        if hide is not None:
            hid = hid | hide(P)
        if hid.all():
            return
        if hid.any():  # part of the line lies under the red shapes: draw only the runs that show, ends tucked under
            n = len(P)
            if closed:
                r0 = int(np.argmax(hid))
                P, hid = np.roll(P, -r0, 0), np.roll(hid, -r0)
                P, hid = np.vstack([P, P[:1]]), np.r_[hid, hid[:1]]
                n += 1
            show = ~hid
            grow = show.copy()
            grow[1:] |= show[:-1]
            grow[:-1] |= show[1:]
            i = 0
            while i < n:
                if grow[i]:
                    j = i
                    while j + 1 < n and grow[j + 1]:
                        j += 1
                    if j - i >= 1:
                        _band_open(k, P[i:j + 1], h)
                    i = j + 1
                else:
                    i += 1
            return
    O = _mitre(P, h, closed)
    if closed:
        A, B = P + O, P - O
        k.poly(_u(np.vstack([A, A[:1], B[:1], B[::-1]])))
    else:
        Q = P.copy()
        d0, d1 = P[1] - P[0], P[-1] - P[-2]
        Q[0] -= d0 / np.hypot(*d0) * h * 0.5
        Q[-1] += d1 / np.hypot(*d1) * h * 0.5
        k.poly(_u(np.vstack([Q + O, (Q - O)[::-1]])))


def _arc(c, rx, ry, a0, a1, n=40):
    a = np.linspace(a0, a1, n)
    return np.c_[c[0] + rx * np.cos(a), c[1] + ry * np.sin(a)]


def _disc(k, c, r, n=10):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    k.poly(_u(np.c_[c[0] + r * np.cos(a), c[1] + r * np.sin(a)]))


def _ring(k, c, r, w):
    a = np.linspace(0, 2 * np.pi, 48, endpoint=False)
    o = np.c_[np.cos(a), np.sin(a)]
    _line(k, c + o * r, w, closed=True)


# diamond motif: half-width 33, half-height 75 (px)
_DA, _DB = 33.0, 75.0


def _dw(y):
    """Outer half-width of the diamond at height y: pointed top and bottom, full round shoulders."""
    e = 0.22  # rounds the side corners
    u = (np.sqrt(1 + e * e) - np.sqrt((y / _DB) ** 2 + e * e)) / (np.sqrt(1 + e * e) - e)
    u = np.clip(u, 0, 1)
    return _DA * u * (1.3 - 0.3 * u)  # straight into the tips, so they come to a clean point


def _in_diamond(x, y, a, b):
    return np.abs(x) / a + np.abs(y) / b < 1


def _diamond(k, c):
    c = np.asarray(c, float)
    ys = np.linspace(-_DB, _DB, 121)
    w = _dw(ys)
    outer = np.vstack([np.c_[w, ys], np.c_[-w[::-1], ys[::-1]]])
    _line(k, c + outer[:-1], closed=True)
    for a, b in ((23.0, 33.0), (12.0, 20.0)):
        _line(k, c + np.array([[a, 0], [0, -b], [-a, 0], [0, b]]), closed=True)
    k.poly(_u(c + np.array([[4.0, 0], [0, -8.0], [-4.0, 0], [0, 8.0]])))
    for s in (-1, 1):  # side ticks with a small arrow head
        _line(k, c + np.array([[s * 12.0, 0], [s * 31.0, 0]]), 2.4)
        k.poly(_u(c + np.array([[s * 27.0, -2.6], [s * 31.5, 0], [s * 27.0, 2.6]])))
    # wavy strands: nested pointed arches inside the outline (constant spacing), meeting in a point at the top and
    # bottom; where an arch crosses the inner diamond it stops exactly on that line's centre (flat end, so the end
    # lies inside the diamond line's width)
    for sx, sy in ((0.68, 0.875), (0.40, 0.72)):  # smaller copies of the outline, tips pointed
        y = np.linspace(-_DB * sy, _DB * sy, 401)
        X = sx * _dw(y / sy)
        X = X + 1.8 * np.sin(np.pi * y / 22.0) * np.clip(X / 10.0, 0, 1) ** 2
        loop = np.vstack([np.c_[-X[:-1], y[:-1]], np.c_[X[::-1][:-1], y[::-1][:-1]]])
        loop = np.roll(loop, -len(loop) // 4, 0)  # start on a side, not at a tip
        f = np.abs(loop[:, 0]) / 23.0 + np.abs(loop[:, 1]) / 33.0 - 1
        if (f > 0).all():
            _line(k, c + loop, closed=True)
            continue
        r = int(np.argmin(f))  # start inside the diamond, walk round once
        L, F = np.roll(loop, -r, 0), np.roll(f, -r)
        L, F = np.vstack([L, L[:1]]), np.r_[F, F[:1]]
        run = None
        for i in range(1, len(L)):
            if F[i - 1] <= 0 < F[i] or F[i - 1] > 0 >= F[i]:
                t = F[i - 1] / (F[i - 1] - F[i])
                pc = L[i - 1] + (L[i] - L[i - 1]) * t
                if run is None:
                    run = [pc]
                else:
                    run.append(pc)
                    _band_open(k, c + np.array(run), _LW / 2, cap=False)
                    run = None
            elif F[i] > 0 and run is not None:
                run.append(L[i])


def _petal(k, c, ang, r0, r1, wmax, spiral=True):
    """A teardrop petal along direction ang (0 = up) from radius r0 to r1, with a spiral and dots inside."""
    d = np.array([np.sin(ang), -np.cos(ang)])
    n = np.array([-d[1], d[0]])
    ra, rb = 3.2, wmax / 2
    ca, cb = r0 + ra, r1 - rb
    L = cb - ca
    phi = np.arcsin((rb - ra) / L)  # tangent lines of the two circles
    t1 = np.linspace(-np.pi / 2 - phi, np.pi / 2 + phi, 40)  # round outer end (local: +x along the petal)
    t0 = np.linspace(np.pi / 2 + phi, 3 * np.pi / 2 - phi, 14)  # small inner end
    loc = np.vstack([np.c_[cb + rb * np.cos(t1), rb * np.sin(t1)], np.c_[ca + ra * np.cos(t0), ra * np.sin(t0)]])
    P = c + np.outer(loc[:, 0], d) + np.outer(loc[:, 1], n)
    _line(k, P, closed=True)
    if not spiral:
        _disc(k, c + d * (r0 + (r1 - r0) * 0.50), 2.0)
        _disc(k, c + d * (r0 + (r1 - r0) * 0.80), 3.4, 14)
        return
    # spiral near the round end
    sc = c + d * (r0 + (r1 - r0) * 0.80)
    a = np.linspace(0, 1.75 * np.pi, 40)
    rad = wmax * 0.27 * (1 - a / (3.6 * np.pi))
    base = np.arctan2(d[1], d[0])
    _line(k, sc + np.c_[rad * np.cos(base + a), rad * np.sin(base + a)], 2.4)


def _butterfly(k, c):
    c = np.asarray(c, float)
    # centre block: black, framed by a grey line, two grey rings
    bx, by = 14.5, 17.0
    blk = np.vstack([_arc(c + [bx - 6, by - 6], 6, 6, 0, np.pi / 2, 10), _arc(c + [-bx + 6, by - 6], 6, 6, np.pi / 2, np.pi, 10),
                     _arc(c + [-bx + 6, -by + 6], 6, 6, np.pi, 1.5 * np.pi, 10), _arc(c + [bx - 6, -by + 6], 6, 6, 1.5 * np.pi, 2 * np.pi, 10)])
    _line(k, blk, 4.0, closed=True)
    for s in (-1, 1):
        _ring(k, c + [0, s * 7.0], 3.6, 1.6)
        # side wedges toward the diamonds
        k.poly(_u(c + np.array([[s * (bx + 1.0), -10.0], [s * 44.0, 0], [s * (bx + 1.0), 10.0]])))
        for v in (-1, 1):
            # petals: two near-vertical, one diagonal per quadrant
            for ang, r0, r1, w, sp in ((0.17, 19, 73, 21.0, True), (0.80, 19, 63, 21.0, False)):
                _petal(k, c, s * ang if v < 0 else np.pi - s * ang, r0, r1, w, sp)
    for v in (-1, 1):  # spike between the vertical petals
        k.poly(_u(np.array([c + [-3.2, v * 18.0], c + [0, v * 52.0], c + [3.2, v * 18.0]])))


def _motifs():
    out = []
    for j in range(-1, 9):
        y = _Y0 + _PY * j
        x0 = _X0 + (_SHIFT if j % 2 else 0)
        for i in range(-3, 5):
            x = x0 + _PX * i
            out.append(("b", (x, y)))
            out.append(("d", (x + 80.0, y)))
    return [(t, p) for t, p in out if -90 < p[0] < 995 and -80 < p[1] < 1280]


class _Coll:
    def __init__(self):
        self.P = []

    def poly(self, pts):
        self.P.append(np.asarray(pts, float))


def _red_mask(px=8):
    import cv2  # noqa: PLC0415
    m = np.zeros((125 * px, 100 * px), np.uint8)
    for P in _RED:
        for Q in (P, np.c_[100 - P[:, 0], P[:, 1]]):
            cv2.fillPoly(m, [np.round(Q * px).astype(np.int32)], 1)
    return cv2.erode(m, np.ones((5, 5), np.uint8)), px  # 0.25 units in from the red edges


def _hidden(P, M, px):
    q = np.round(P * px).astype(int)
    ok = (q[:, 0] >= 0) & (q[:, 0] < M.shape[1]) & (q[:, 1] >= 0) & (q[:, 1] < M.shape[0])
    return ok.all() and M[q[:, 1], q[:, 0]].all()


@el("117b", "Grey batik ornament lattice", MA, "panel", role="#363636", mirror=False, z=1)
def _(k):
    global _VIS
    import cv2  # noqa: PLC0415
    M, px = _red_mask()
    # centreline points more than a line width inside the red (or past the panel edge) are hidden
    Vr = cv2.resize(M, (453, 600), interpolation=cv2.INTER_NEAREST)  # half-res reference px
    _VIS = cv2.erode(Vr, np.ones((3, 3), np.uint8))
    c = _Coll()
    for t, p in _motifs():
        (_diamond if t == "d" else _butterfly)(c, p)
    _VIS = None
    for P in c.P:  # marks wholly under the red shapes are left out
        inside = (P[:, 0] > -3) & (P[:, 0] < 103) & (P[:, 1] > -3) & (P[:, 1] < 128)
        if inside.any() and not _hidden(P, M, px):
            k.poly(P)
