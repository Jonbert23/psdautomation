"""Design 66: navy jersey with cyan tribal arcs that fade in from the navy: an X yoke and arch over the chest, three
curling shoulder arcs a side, two faint arcs at the waist, long side bands and blades rising from the hem, and three
small chevrons stacked down the middle (reference "esport template/images/099_577234877236149872.jpg", 626 x 885 px).

Mirrored about x 312.5 px (the image centre; cyan-mass centroids of the two halves at 311.7-313.2 px).
Units: u = (x + 0.5) * 100/626, v = (y + 0.5) * 125/885. The "SPORTY vector background EPS 10" box is masked out.

  colours  navy #01142c (flat, std < 1 level), cyan #00f6e7 (median of the saturated pixels). Every shaded pixel is
           a mix of the two: alpha = (G - 20) / 226.
  chevrons the three chevrons sit 6.7-8.3 px right of the centre line in the reference (own mirror axes 320.75,
           320.25, 319.25 px); each is fitted about its own axis and placed on the centre line.
  shapes   12 regions of the left half fitted with checks/fit_shapes_d066.py (a copy of fit_shapes.py that takes a
           membership field): membership = alpha / its 9 x 9 local maximum, so a faded edge is found where it really
           is; organic, smooth_px 2, worst fit 0.60 px (ref_data/d066.json). Two border slivers (JPEG edge column) left out.
  fades    alpha is linear within each family, clipped at 1 (least squares on the shapes' interiors, alpha 0.03-0.95):
             X yoke and arch   0.0516 + 0.004362 y                    rms 0.009
             shoulder arcs     0.1418 + 0.001306 y + 0.002986 x       rms 0.016 (x on the left half; mirrored)
             waist arcs, side bands and blades  -0.6325 + 0.002394 y  rms 0.022
             chevrons          -3.8255 + 0.008794 y                   rms 0.019
           The right half's fades are measured on their own (the reference is darker there): shoulder arcs
           0.1165 + 0.001384 y + 0.002728 x', side family -0.6984 + 0.00235 y (x' = the mirrored x).
           Drawn as _K nested opacity steps of the same clean shapes: step k is every shape clipped to where its fade
           reaches k/_K, with the opacity that makes the stack's total (k + 0.5)/_K. Every edge stays the fitted curve;
           the steps are straight lines across the fade direction.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d066.json")) as _f:
    _D = json.load(_f)

_C66 = ["#01142c", "#00f6e7", "#047a80", "#ffffff"]
_W, _H = 626, 885
_DU, _DV = 0.5 * 100 / _W, 0.5 * 125 / _H  # fit coordinates are pixel centres
_X0 = 50.0
_K = 30


def _bez(c, t):
    t = np.asarray(t, float)[:, None]
    return (1 - t) ** 3 * c[0] + 3 * (1 - t) ** 2 * t * c[1] + 3 * (1 - t) * t ** 2 * c[2] + t ** 3 * c[3]


def _ring(segs, step=0.25):
    pts = []
    for s in segs:
        if s[0] == "L":
            pts.append(np.array([s[1]], float))
        else:
            c = np.array(s[1:5], float)
            L = np.linalg.norm(np.diff(c, axis=0), axis=1).sum()
            pts.append(_bez(c, np.linspace(0, 1, max(8, int(np.ceil(L / step))), endpoint=False)))
    return np.vstack(pts) + [_DU, _DV]


_LO, _HI = np.array([0.0, 0.0]), np.array([100.0, 125.0])


def _on_border(p, e=0.35):
    return (p[0] < _LO[0] + e) or (p[1] < _LO[1] + e) or (p[1] > _HI[1] - e)


def _bleed(P):
    """Points on the panel border run on 1 unit past it along their inner neighbour's direction (design 63)."""
    P = P.copy()
    n = len(P)
    onb = np.array([_on_border(p) for p in P])
    Q = P.copy()
    for i in np.nonzero(onb)[0]:
        a, b = P[i - 1], P[(i + 1) % n]
        inner = [q for q, f in ((a, onb[i - 1]), (b, onb[(i + 1) % n])) if not f]
        p = P[i]
        if len(inner) == 1:
            d = p - inner[0]
            L = np.hypot(*d)
            if L > 1e-6:
                d = d / L
                ts = []
                for ax in (0, 1):
                    if abs(d[ax]) > 1e-6:
                        for lim in (_LO[ax] - 1, _HI[ax] + 1):
                            t = (lim - p[ax]) / d[ax]
                            if t > 0:
                                ts.append(t)
                t = min(ts) if ts else 0
                if t < 6:
                    Q[i] = p + d * t
                    continue
        q = p.copy()
        if p[0] < _LO[0] + 0.35:
            q[0] = _LO[0] - 1
        if p[1] < _LO[1] + 0.35:
            q[1] = _LO[1] - 1
        elif p[1] > _HI[1] - 0.35:
            q[1] = _HI[1] + 1
        Q[i] = q
    return Q


def _clip(P, n, c):
    """Polygon P clipped to the half-plane n . p >= c, as a list of separate rings (simple polygon in, simple out)."""
    P = np.asarray(P, float)
    f = P @ n - c
    if (f >= 0).all():
        return [P]
    if (f < 0).all():
        return []
    m = len(P)
    start = int(np.argmin(f))  # begin outside
    P, f = np.roll(P, -start, 0), np.roll(f, -start)
    chains, cur = [], None
    tdir = np.array([-n[1], n[0]])
    for i in range(m):
        a, b, fa, fb = P[i], P[(i + 1) % m], f[i], f[(i + 1) % m]
        if fa >= 0 and cur is not None:
            cur.append(a)
        if (fa < 0) != (fb < 0):
            x = a + (b - a) * (fa / (fa - fb))
            if fa < 0:  # entering
                cur = [x]
            else:  # leaving
                cur.append(x)
                chains.append(np.array(cur))
                cur = None
    # pair the crossings along the clip line: inside stretches of the line run between sorted neighbours
    ends = sorted([(ch[0] @ tdir, "in", k) for k, ch in enumerate(chains)] + [(ch[-1] @ tdir, "out", k) for k, ch in enumerate(chains)])
    mate = {}
    for j in range(0, len(ends), 2):
        (_, ka, a), (_, kb, b) = ends[j], ends[j + 1]
        if ka == "out":
            mate[a] = b
        else:
            mate[b] = a
    rings, used = [], set()
    for k in range(len(chains)):
        if k in used:
            continue
        ring, j = [], k
        while j not in used:
            used.add(j)
            ring.append(chains[j])
            j = mate[j]
        rings.append(np.vstack(ring))
    return rings


def _mx(P):
    return np.c_[2 * _X0 - P[:, 0], P[:, 1]]


def _whole(P):
    """A centre shape: its left half (clipped at the centre line) joined to its mirror as one outline."""
    (L,) = _clip(P, np.array([-1.0, 0.0]), -_X0)
    on = np.abs(L[:, 0] - _X0) < 1e-9
    i = next(i for i in range(len(L)) if on[i] and on[(i + 1) % len(L)])
    L = np.roll(L, -(i + 1), 0)  # starts and ends on the centre line
    L = _level_end(_level_end(L)[::-1])[::-1]
    return np.vstack([L, _mx(L[::-1])[1:-1]])


def _level_end(L, w=1.4):
    """An edge that meets the centre line at a shallow angle (under 0.45) is a smooth curve through it in the
    reference (pixel steps tilt the fit's last points): over its last 2w units it is refitted as
    y = a + b t^2 + c t^3 (t = u - centre, so it crosses the centre level) and blended in with a smoothstep.
    A steep meeting (the yoke's top V) is a real corner and is left alone."""
    L = L.copy()
    n = 0
    while n < len(L) and L[n, 0] > _X0 - 2 * w:
        n += 1
    E = L[:n]
    t = E[:, 0] - _X0
    if n < 6 or abs(np.polyfit(t, E[:, 1], 1)[0]) > 0.45:
        return L
    c = np.linalg.lstsq(np.c_[np.ones(n), t ** 2, t ** 3], E[:, 1], rcond=None)[0]
    s = np.clip((t + 2 * w) / w, 0, 1)
    s = s * s * (3 - 2 * s)
    L[:n, 1] = (c[0] + c[1] * t ** 2 + c[2] * t ** 3) * s + E[:, 1] * (1 - s)
    return L


def _shapes():
    """(outline, family) for every shape, both halves, borders bled."""
    out = []
    for fam, regs in _D["regions"].items():
        for segs in regs:
            P = _bleed(_ring(segs))
            if fam in ("X", "C"):
                out.append((_whole(P), fam, False))
            else:
                out.append((P, fam, False))
                out.append((_mx(P)[::-1], fam, True))
    return out


def _level_plane(fam, mirrored, lvl):
    """Half-plane (n, c) in panel units where family fam's alpha >= lvl."""
    g = _D["grad"]
    c0, cy, cx = g[fam + "_r"] if mirrored and fam + "_r" in g else g[fam]
    # alpha = c0 + cy * (v * H/125 - 0.5) + cx * (x' * W/100 - 0.5), x' = u on the left, 100 - u on the right
    ky, kx = cy * _H / 125, cx * _W / 100
    k0 = c0 - 0.5 * cy - 0.5 * cx
    if mirrored:  # x' = 2 X0 - u
        return np.array([-kx, ky]), lvl - k0 - kx * 2 * _X0
    return np.array([kx, ky]), lvl - k0


def _level(k):
    rings = []
    for P, fam, mirrored in _shapes():
        if k == 0:
            rings.append(P)
        else:
            n, c = _level_plane(fam, mirrored, k / _K)
            rings += _clip(P, n, c)
    return rings


def _opacity(k):
    v = lambda j: (j + 0.5) / _K  # noqa: E731
    return v(0) if k == 0 else 1 - (1 - v(k)) / (1 - v(k - 1))


def _make(k):
    def draw(ink):
        for P in _level(k):
            if len(P) >= 3:
                ink.poly(P)
    return draw


el(66, "Navy with fading cyan tribal arcs", BL, "panel", colors=_C66, role="a", mirror=False, z=0,
   opacity=round(_opacity(0), 4), texture=["none", 0, 0])(_make(0))
for _k in range(1, _K):
    el(f"066{chr(ord('a') + _k)}" if _k < 26 else f"066z{chr(ord('a') + _k - 26)}", f"Cyan fade step {_k}", BL, "panel",
       role="a", mirror=False, z=_k, opacity=round(_opacity(_k), 4))(_make(_k))
