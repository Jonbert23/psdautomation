"""Design 80: white jersey with a hot pink paint drip falling from the top (white gloss highlights, loose drops),
over a pale pink and white liquid-marble texture (reference "esport template/images/125_1087549010057352281.jpg",
696 x 980 px). Not mirrored.

Measured, not traced (scratchpad d080/: m1-m4.py, comp2.py, spec.json, marble*.py). Panel units = x * 100/696,
y * 125/980. The mark, "SPONSOR" and "SPORT" are masked out and not drawn.
  colours   pink #e76b90 (median of the saturated pixels), white #ffffff, pale pink #f6e0ec (k-means on the texture:
            56% pale, 34% white, 10% edge mix; the pale share is 52-75% in every row band and column, so no fade).
  repeat    the drip is one motif repeated across: pink-mask IoU 0.939 at a shift of 367 px (0 px down), 0.970
            between the two copies where neither is under lettering. One averaged cell: every pixel of the copy
            pair is the mean of the copies not under the lettering (comp2.py), so both copies are fitted from the
            same pixels; columns under lettering in both copies (x 150-182, 329-368, 517-549 px, y 334-434) are
            continued straight down through it.
  shapes    pink layer fitted with checks/fit_shapes.py (organic, corner 60 deg, membership blur 0.3 px, sides
            smoothed 1.2 px so the thin pink gaps between highlights survive, worst fit 0.60 px) -> ref_data/d080.json:
            9 pink regions (the drip and loose drops) and their 65 holes (the
            gloss highlights, drawn white on top). Each side between real corners is redrawn as one even spline
            (see _outline80); needle tips of the highlights run on to their point.
  marble    my own, seeded (not the reference's marks): domain-warped periodic noise (two warps), the pale part cut at the measured 59% share and rounded (blur 0.6 units, cut at half) so
            every end is a liquid bulb; thin pale marbling strokes (0.3 units, tapering open at both ends) 1.3 units out from the pale
            edge where the white is wide; 150 splash drops (0.75-1.3 units) just inside or outside the edges and seven speckle
            clusters of small white dots (0.75-0.9 units), like the reference's splashes and dotted petals; marks under
            2.5 and gaps under 4 square units are dropped so every mark keeps a clean round outline. The field
            repeats every 100 units (15 + 32 waves per repeat) and is drawn once over the whole panel as its own
            piece (accent b; its 50% line read on a 0.05-unit grid, pale shapes added and white gaps cut), so
            there are no tile seams; result 59% pale below the drip, as measured (60%); the drops are exact circles (pale and white drops as their own
            pieces, white in the base colour).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import NA
from vectorkit import noise

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d080.json")) as _f:
    _D80 = json.load(_f)
_C80 = ["#ffffff", "#e76b90", "#f6e0ec", "#aa8a5d"]


def _bez80(b, t):
    t = np.asarray(t, float)[:, None]
    return (1 - t) ** 3 * b[0] + 3 * (1 - t) ** 2 * t * b[1] + 3 * (1 - t) * t ** 2 * b[2] + t ** 3 * b[3]


def _tips80(segs, px=0.5 * 100 / 696, cap=1.5):
    """Needle tips run on to their true point: the fitted edge stops where the needle is about one reference px
    wide (its coverage falls under half), so each tip between two curves meeting at under 40 degrees is moved
    out along its bisector by half a px / tan(half the angle) (sides measured over their last 2.5 units), and the
    control points next to it move with it."""
    segs = [list(map(lambda v: np.array(v, float) if isinstance(v, list) else v, s)) for s in segs]
    n = len(segs)
    for j in range(n):
        A, B = segs[j - 1], segs[j]
        if A[0] != "C" or B[0] != "C":
            continue
        tip = B[1]
        ta = np.linspace(0.6, 1, 40); tb = np.linspace(0, 0.4, 40)
        Pa = _bez80(A[1:5], ta); Pb = _bez80(B[1:5], tb)
        Pa = Pa[np.hypot(*(Pa - tip).T) < 2.5]; Pb = Pb[np.hypot(*(Pb - tip).T) < 2.5]
        if len(Pa) < 3 or len(Pb) < 3:
            continue
        u = tip - Pa[0]; v = tip - Pb[-1]
        u /= np.linalg.norm(u); v /= np.linalg.norm(v)
        ang = np.arccos(np.clip(u @ v, -1, 1))
        if ang > np.radians(40):
            continue
        d = (u + v) / np.linalg.norm(u + v) * min(cap, px / np.tan(max(1e-3, ang / 2)))
        A[4] = A[4] + d; A[3] = A[3] + d; B[1] = B[1] + d; B[2] = B[2] + d
    return segs


def _seg_pts80(sg, step=0.1):
    if sg[0] == "L":
        p0, p3 = np.array(sg[1], float), np.array(sg[2], float)
        return np.linspace(p0, p3, max(2, int(np.ceil(np.linalg.norm(p3 - p0) / step))), endpoint=False)
    p0, c1, c2, p3 = (np.array(v, float) for v in sg[1:5])
    n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
    return _bez80([p0, c1, c2, p3], np.linspace(0, 1, n, endpoint=False))


def _line_err80(P):
    c = P.mean(0)
    d = np.linalg.svd(P - c)[2][0]
    return c, d, float(np.abs((P - c) @ np.array([-d[1], d[0]])).max())


def _spline80(P, knot=8.0, tol=0.15):
    """One least-squares cubic spline through a smooth run, ends pinned; knots about `knot` units apart, closer
    (down to 1.5) only where the run will not fit within `tol`."""
    from scipy.interpolate import make_lsq_spline
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
    L = d[-1]
    m = max(1, int(np.ceil(L / knot)))
    t = d / L
    w = np.ones(len(P))
    w[0] = w[-1] = 1e4
    while True:
        kn = np.r_[[0] * 4, np.linspace(0, 1, m + 1)[1:-1], [1] * 4]
        sp = make_lsq_spline(t, P, kn, k=3, w=w)
        if np.hypot(*(sp(t) - P).T).max() < tol or L / m < 1.5 or m + 4 > len(P) // 3:
            break
        m = int(m * 1.5) + 1
    Q = sp(np.linspace(0, 1, max(4, int(np.ceil(L / 0.2))) + 1))
    Q[0], Q[-1] = P[0], P[-1]
    return Q


def _outline80(r, corner=20.0, tol=0.2):
    """A fitted region as one closed outline. The fit gives each side as several short curves; here the sides are
    rebuilt between the real corners (joints whose tangents turn by more than 20 degrees, and where a side meets
    the panel's border):
      a side within 0.2 units (1.4 reference px) of one straight line becomes that exact line, and two such sides
      meet at the intersection of their lines (a sharp corner);
      any other side becomes ONE least-squares cubic spline (knots about 8 units apart, closer only where it
      will not fit within 0.15 units), ends pinned at its corners, so a long edge is one even curve with no
      ripple or facet at the old joints (largest move off the fitted curves: 0.1 units = 0.7 reference px)."""
    segs = _tips80(r["segs"])
    n = len(segs)
    tan_in = [np.asarray(s[4 if s[0] == "C" else 2], float) - np.asarray(s[3 if s[0] == "C" else 1], float) for s in segs]
    tan_out = [np.asarray(s[2], float) - np.asarray(s[1], float) for s in segs]
    cuts = []
    for j in range(n):
        u, v = tan_in[j - 1], tan_out[j]
        p = np.asarray(segs[j][1], float)
        on_edge = min(abs(p[0]), abs(p[1]), abs(125 - p[1])) < 0.15  # where a side meets the panel's border
        if on_edge or np.degrees(np.arccos(np.clip(u @ v / (np.linalg.norm(u) * np.linalg.norm(v) + 1e-12), -1, 1))) > corner:
            cuts.append(j)
    if not cuts:
        cuts = [0]
    sides = []
    for a, b in zip(cuts, cuts[1:] + [cuts[0] + n]):
        P = np.vstack([_seg_pts80(segs[j % n], 0.05) for j in range(a, b)] + [np.asarray(segs[b % n][1], float)[None]])
        c, d, e = _line_err80(P)
        sides.append((P, (c, d) if e < tol else None))
    m = len(sides)
    starts = []
    for i in range(m):
        P, ln = sides[i]
        p = P[0]
        prev = sides[i - 1][1]
        if ln is not None and prev is not None and m > 1:
            A = np.array([ln[1], -prev[1]]).T
            if abs(np.linalg.det(A)) > 1e-6:
                q = ln[0] + ln[1] * np.linalg.solve(A, prev[0] - ln[0])[0]
                if np.linalg.norm(q - p) < 1.0:
                    p = q
        starts.append(p)
    out = []
    for i in range(m):
        P, ln = sides[i]
        if ln is not None:
            out.append(starts[i][None])
        else:
            P = P.copy()
            P[0], P[-1] = starts[i], starts[(i + 1) % m]
            out.append(_spline80(P)[:-1])
    return np.vstack(out)




@el(80, "Pink paint drip over pink marble", SK, "panel", colors=_C80, role="a", mirror=False, z=3,
    texture=["none", 0, 0])
def _(k):
    for r in _D80["pink"]:
        if not r["hole"]:
            k.poly(_outline80(r))


@el("080h", "White gloss highlights on the drip", SK, "panel", role="#ffffff", mirror=False, z=4)
def _(k):
    for r in _D80["pink"]:
        if r["hole"]:
            k.poly(_outline80(r))


# ───────── the marble texture: my own ─────────

@__import__("functools").lru_cache(maxsize=1)
def _marble80(seed=80):
    from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
    N = 1400
    U = N / 100
    Y, X = np.mgrid[0:N, 0:N].astype(np.float32)
    r = np.random.default_rng(seed)

    def warp(f, u, v, amp):
        return map_coordinates(f, [Y + amp * v, X + amp * u], order=1, mode="grid-wrap")

    def tdist(mask):  # periodic distance to the mask, px
        big = np.pad(~mask, N // 4, mode="wrap")
        return distance_transform_edt(big)[N // 4:-N // 4, N // 4:-N // 4]

    def soft(F):  # exact anti-aliased cover of F > 0
        gy, gx = np.gradient(F)
        return np.clip(0.5 + F / (np.hypot(gx, gy) + 1e-9), 0, 1), np.hypot(gx, gy)

    b = noise(N, 15, seed) + 0.3 * noise(N, 32, seed + 1)
    f = warp(b, noise(N, 2.5, seed + 2), noise(N, 2.5, seed + 3), 0.16 * N)
    f = warp(f, noise(N, 5.0, seed + 4), noise(N, 5.0, seed + 5), 0.05 * N)
    f = gaussian_filter(f, 3.0, mode="wrap")
    g = f - np.quantile(f, 0.37)
    P = gaussian_filter((g > 0).astype(np.float32), 0.6 * U, mode="wrap") - 0.5
    ink, _ = soft(P)
    import cv2
    pad = 60  # labelled on a wrapped copy, so a mark across the repeat's edge is counted whole

    def crumbs(m, min_area, conn=8):
        _n, lab, st, _c = cv2.connectedComponentsWithStats(np.pad(m.astype(np.uint8), pad, mode="wrap"), connectivity=conn)
        return np.isin(lab, np.nonzero(st[:, 4] < min_area * U * U)[0])[pad:-pad, pad:-pad] & m

    # no crumbs: pale islands under 2.5 and white gaps under 4 square units are dropped, so every traced shape
    # is big enough to keep a clean outline
    for val, area in ((True, 2.5), (False, 4.0)):
        m = (ink > 0.5) == val
        small = cv2.dilate(crumbs(m, area, 8 if val else 4).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0
        ink[small & ((ink > 0.02) if val else (ink < 0.98))] = 0.0 if val else 1.0
    pale = ink > 0.5
    sd = gaussian_filter(tdist(~pale) - tdist(pale), 2.5, mode="wrap")  # + inside the pale
    B = gaussian_filter(pale.astype(np.float32), 1.0 * U, mode="wrap") - 0.10
    gy, gx = np.gradient(B)
    gn = np.hypot(gx, gy) + 1e-9
    taper = np.clip((noise(N, 5.0, seed + 9) + 0.15) / 0.25, 0, 1)  # open strokes that taper out (no closed rings)
    line = np.clip(0.3 * U / 2 * taper - np.abs(B / gn) + 0.5, 0, 1) * (taper > 0.15) * (gn > 0.004) * (~pale) * (sd < -1.0 * U)
    line[cv2.dilate(crumbs(line > 0.5, 1.5).astype(np.uint8), np.ones((3, 3), np.uint8)) > 0] = 0  # no stubs
    ink = np.maximum(ink, line)
    # a last light rounding (0.15 units): no corner or joint of the marks stays sharper than the liquid look
    ink, _ = soft(gaussian_filter(ink, 0.15 * U, mode="wrap") - 0.5)

    pd, wd = [], []  # pale and white drops: drawn as exact round outlines, not traced
    n = 0
    while n < 150:
        cx, cy = r.uniform(0, N, 2)
        s = sd[int(cy), int(cx)]
        rad = r.uniform(0.75, 1.3) * U
        if min(cx, N - cx, cy, N - cy) < rad + 0.5 * U:  # drops stay clear of the repeat's edges
            continue
        if rad + 0.6 * U < s < rad + 4 * U:
            wd.append((cx / U, cy / U, rad / U))
            n += 1
        elif -(rad + 4 * U) < s < -(rad + 0.6 * U):
            pd.append((cx / U, cy / U, rad / U))
            n += 1
    for _c in range(7):
        while True:
            cx, cy = r.uniform(0, N, 2)
            if sd[int(cy), int(cx)] > 3 * U:
                break
        for _j in range(18):
            a, rr = r.uniform(0, 2 * np.pi), r.uniform(0, 5.5) * U
            x, y = (cx + rr * np.cos(a)) % N, (cy + rr * np.sin(a)) % N
            rd = r.uniform(0.75, 0.9) * U
            if sd[int(y), int(x)] > 1.2 * U and min(x, N - x, y, N - y) > rd + 0.5 * U:
                wd.append((x / U, y / U, rd / U))
    return ink, pd, wd


def _discs80(k, drops):
    """Round drops as exact 48-sided outlines (the field repeats every 100 units, so the panel's last 25 units
    take the first ones again)."""
    t = np.linspace(0, 2 * np.pi, 48, endpoint=False)
    for x, y, r in drops:
        for dy in (0.0, 100.0):
            if y + dy - r < 125:
                k.poly(np.c_[x + r * np.cos(t), y + dy + r * np.sin(t)])


def _marble_rings80(step=0.05):
    """The marble's outlines in panel units, with their nesting depth (even: pale, odd: white gaps): the 50% line
    of the periodic field read on a 0.05-unit grid over the panel, smoothed along its length (sigma 0.1 units)."""
    import cv2
    from scipy.ndimage import gaussian_filter1d, map_coordinates
    from skimage.measure import find_contours
    F = _marble80()[0]
    xs = np.arange(-1.0, 101.0 + 1e-9, step)
    ys = np.arange(-1.0, 126.0 + 1e-9, step)
    Y, X = np.meshgrid(ys, xs, indexing="ij")
    G = map_coordinates(F, [Y * 14 - 0.5, X * 14 - 0.5], order=1, mode="grid-wrap")
    G = np.pad(G, 1, constant_values=0.0)
    rings = []
    for C in find_contours(G, 0.5):
        P = np.c_[xs[0] + (C[:, 1] - 1) * step, ys[0] + (C[:, 0] - 1) * step]
        if len(P) < 12:
            continue
        P = np.c_[gaussian_filter1d(P[:, 0], 2, mode="wrap"), gaussian_filter1d(P[:, 1], 2, mode="wrap")]
        rings.append(P[::3])
    cs = [P.astype(np.float32).reshape(-1, 1, 2) for P in rings]
    box = [(P.min(0), P.max(0)) for P in rings]
    depth = []
    for i, P in enumerate(rings):
        p = (float(P[0, 0]), float(P[0, 1]))
        depth.append(sum(1 for j in range(len(rings)) if j != i and (box[j][0] <= P[0]).all() and (P[0] <= box[j][1]).all()
                         and cv2.pointPolygonTest(cs[j], p, False) > 0))
    return rings, depth


@el("080m", "Pale pink liquid marble", NA, "panel", role="b", mirror=False, z=1)
def _(k):
    """The marble drawn once over the whole panel (a tile would leave hairline seams at its edges) as exact
    outlines: pale shapes added and white gaps cut, outermost first."""
    rings, depth = _marble_rings80()
    for d in range(max(depth) + 1):
        for P, dd in zip(rings, depth):
            if dd == d:
                (k.poly if d % 2 == 0 else k.cut)(P)


@el("080d", "Pale pink splash drops", NA, "panel", role="b", mirror=False, z=2)
def _(k):
    _discs80(k, _marble80()[1])  # its own piece: exact circles, never traced with the field


@el("080w", "White splash drops on the marble", NA, "panel", role="m", mirror=False, z=2)
def _(k):
    _discs80(k, _marble80()[2])
