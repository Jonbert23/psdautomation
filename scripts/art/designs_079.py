"""Design 79: black jersey with cyan-to-purple spiked blades on the shoulders and down the sides, a light grey
lightning stripe beside each, and a faint field of dark grey zigzag shard lines across the chest
(reference "esport template/images/124_4601482677382357824.jpg", 696 x 980 px).

Measured, not traced (scratchpad d079/: m1-m5.py, spec2.json). Panel units = x * 100/696, y * 125/980.
The mark, "SPONSOR" and "SPORT" are masked out and not drawn.
  mirror    the coloured shapes' flip IoU is 0.994 at zero shift (0.949 at 1 px): mirrored about x 348 px.
  shapes    blade (2 regions: shoulder blade with three spikes, side blade with its needles) and grey (3 regions:
            shoulder stripe, its small chip, the side lightning stripe) fitted with checks/fit_shapes.py
            -> ref_data/d079.json: the shoulder pieces with straight sides and sharp corners (corner 40 deg, worst
            fit 0.55 px), the flowing side pieces as organic curves (corner 45 deg, sides smoothed 1.2 px, worst
            fit 0.59 px). Each side between real corners is then redrawn as one exact line or one even spline
            (see _outline79), so gently curved sides have no facets and long ones no ripple.
  colours   black #030303 (median), grey stripes #cdcdcd (histogram peak 204-207), shard lines #1b1b1b
            (line plateau 26-31 on a black of 2).
  gradient  every blade pixel lies on one straight colour line (off-line rms 3.2 / 2.0 / 3.0 levels) from cyan
            #0abcec to purple #7e3d95; its position t along that line is linear in the panel (rms 0.016):
              side      t = -0.6239 + 0.0130 y          (t 0 at y 48, 1 at y 125)
              shoulder  t = 0.5779 - 0.01061 x + 0.00783 y
            Drawn as the cyan blade under 32 purple layers, layer q covering t >= (q - 0.5)/32 at opacity
            1/(33 - q): the layers stack to alpha q/32, and each lies over the ones before it, so no seams.
  shards    my own, seeded (not the reference's lines): even 0.65-unit lines with sharp mitred V turns, chained
            into zigzags; segment angles drawn from the reference's measured mix (Hough on the line skeleton,
            panel units, length-weighted: 20-30 deg 7%, 30-40 37%, 40-50 23%, 50-60 20%, 60-70 10%, flat or
            steep 3%), total length about 870 units like the reference's skeleton, under the blades.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d079.json")) as _f:
    _D79 = json.load(_f)
_C79 = ["#030303", "#0abcec", "#7e3d95", "#cdcdcd"]
_N79 = 32
_T79 = {"side": (-0.6239, 0.0, 0.0130), "shoulder": (0.5779, -0.01061, 0.00783)}


def _bez79(b, t):
    t = np.asarray(t, float)[:, None]
    return (1 - t) ** 3 * b[0] + 3 * (1 - t) ** 2 * t * b[1] + 3 * (1 - t) * t ** 2 * b[2] + t ** 3 * b[3]


def _tips79(segs, px=0.5 * 100 / 696, cap=3.0):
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
        Pa = _bez79(A[1:5], ta); Pb = _bez79(B[1:5], tb)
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


def _seg_pts79(sg, step=0.1):
    if sg[0] == "L":
        p0, p3 = np.array(sg[1], float), np.array(sg[2], float)
        return np.linspace(p0, p3, max(2, int(np.ceil(np.linalg.norm(p3 - p0) / step))), endpoint=False)
    p0, c1, c2, p3 = (np.array(v, float) for v in sg[1:5])
    n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
    return _bez79([p0, c1, c2, p3], np.linspace(0, 1, n, endpoint=False))


def _line_err79(P):
    c = P.mean(0)
    d = np.linalg.svd(P - c)[2][0]
    return c, d, float(np.abs((P - c) @ np.array([-d[1], d[0]])).max())


def _spline79(P, knot=8.0, tol=0.15):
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


def _outline79(r, corner=20.0, tol=0.2):
    """A fitted region as one closed outline. The fit gives each side as several short curves; here the sides are
    rebuilt between the real corners (joints whose tangents turn by more than 20 degrees, and where a side meets
    the panel's border):
      a side within 0.2 units (1.4 reference px) of one straight line becomes that exact line, and two such sides
      meet at the intersection of their lines (a sharp corner);
      any other side becomes ONE least-squares cubic spline (knots about 8 units apart, closer only where it
      will not fit within 0.15 units), ends pinned at its corners, so a long edge is one even curve with no
      ripple or facet at the old joints (largest move off the fitted curves: 0.1 units = 0.7 reference px)."""
    segs = _tips79(r["segs"])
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
        P = np.vstack([_seg_pts79(segs[j % n], 0.05) for j in range(a, b)] + [np.asarray(segs[b % n][1], float)[None]])
        c, d, e = _line_err79(P)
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
            out.append(_spline79(P)[:-1])
    return np.vstack(out)


def _blades79():
    """(gradient name, outline) for the two blade regions."""
    out = []
    for r in _D79["blade"]:
        if r["hole"]:
            continue
        P = _outline79(r)
        out.append(("shoulder" if P[:, 1].max() < 40 else "side", P))
    return out


def _clip79(P, c0, cx, cy, tau):
    """Sutherland-Hodgman: the part of P where c0 + cx x + cy y >= tau."""
    f = lambda p: c0 + cx * p[0] + cy * p[1] - tau  # noqa: E731
    out = []
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = f(p), f(q)
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out) if len(out) >= 3 else None


@el(79, "Cyan purple spike blades on shards", BL, "panel", colors=_C79, role="a", mirror=True, z=2,
    texture=["none", 0, 0])
def _(k):
    for _, P in _blades79():
        k.poly(P)


def _purple79(q):
    @el(f"079p{q:02d}", f"Purple blade fade step {q}", BL, "panel", role="b", mirror=True, z=3,
        opacity=round(1 / (_N79 - q + 1), 4))
    def _(k):
        for name, P in _blades79():
            Q = _clip79(P, *_T79[name], (q - 0.5) / _N79)
            if Q is not None and abs(0.5 * np.sum(Q[:, 0] * np.roll(Q[:, 1], -1) - np.roll(Q[:, 0], -1) * Q[:, 1])) > 1e-3:
                k.poly(Q)


for _q in range(1, _N79 + 1):
    _purple79(_q)


@el("079g", "Grey lightning stripes", BL, "panel", role="l", mirror=True, z=4)
def _(k):
    for r in _D79["grey"]:
        if not r["hole"]:
            k.poly(_outline79(r))


# ───────── shard lines: my own zigzag field ─────────

_W79 = 0.65


def _mitre79(P, w):
    """An even-width polyline with sharp mitred turns and square ends, as one outline."""
    P = np.asarray(P, float)
    d = np.diff(P, axis=0)
    d /= np.hypot(*d.T)[:, None]
    n = np.c_[-d[:, 1], d[:, 0]] * w / 2

    def side(s):
        pts = [P[0] + s * n[0]]
        for j in range(1, len(P) - 1):
            a0, b0 = P[j - 1] + s * n[j - 1], P[j] + s * n[j]
            A = np.array([d[j - 1], -d[j]]).T
            t = np.linalg.solve(A, b0 - a0)
            pts.append(a0 + d[j - 1] * t[0])
        pts.append(P[-1] + s * n[-1])
        return pts

    return np.vstack([side(1), side(-1)[::-1]])


def _seg_dist79(p, a, b):
    ab = b - a
    t = np.clip(((p - a) @ ab) / (ab @ ab), 0, 1)
    return np.hypot(*(p - (a + np.outer(t, ab))).T)


def _shards79(seed=79):
    r = np.random.default_rng(seed)
    bins = [(20, 30, 7), (30, 40, 37), (40, 50, 23), (50, 60, 20), (60, 70, 10), (80, 90, 1.5), (0, 8, 1.5)]
    wts = np.array([b[2] for b in bins], float)
    wts /= wts.sum()

    def angle():
        lo, hi, _ = bins[r.choice(len(bins), p=wts)]
        return np.radians(r.uniform(lo, hi))

    chains, segs, total = [], [], 0.0
    tries = 0
    while total < 1150 and tries < 6000:
        tries += 1
        p = np.array([r.uniform(-5, 80), r.uniform(25, 140)])
        P = [p]
        nseg = r.choice([1, 2, 2, 3])
        a = angle()
        for j in range(nseg):
            if j:
                while True:
                    b = angle()
                    if 0.17 < abs(b - a) < 0.6:
                        break
                a = b
            L = r.uniform(30, 70) if j == 0 else r.uniform(22, 60)
            sgn = 1 if j % 2 == 0 else -1  # forward up-right, then back down-left: acute V turns
            P.append(P[-1] + sgn * L * np.array([np.cos(a), -np.sin(a)]))
        P = np.array(P)
        if P[:, 0].min() < -10 or P[:, 0].max() > 105 or P[:, 1].min() < -15 or P[:, 1].max() > 140:
            continue
        # keep clear of the lines already drawn (crossings allowed, no near-parallel runs)
        S = np.vstack([np.linspace(P[i], P[i + 1], 60) for i in range(len(P) - 1)])
        ok = True
        for a0, b0 in segs:
            if np.sum(_seg_dist79(S, a0, b0) < 2.2) > 8:
                ok = False
                break
        if not ok:
            continue
        chains.append(P)
        for i in range(len(P) - 1):
            segs.append((P[i], P[i + 1]))
            total += np.hypot(*(P[i + 1] - P[i]))
    return chains


@el("079s", "Dark grey zigzag shard lines", SH, "panel", role="#1b1b1b", mirror=False, z=1)
def _(k):
    from vectorkit import clip_rect
    for P in _shards79():
        Q = clip_rect(_mitre79(P, _W79), 0, 0, 100, 125)
        if Q is not None:
            k.poly(Q)
