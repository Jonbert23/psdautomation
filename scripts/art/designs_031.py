"""Design 31: white jersey with black shoulder claws, black collar arcs, black hip swooshes and three grey halftone
fields (reference "esport template/images/042_1065382855645658788.jpg", 1334 x 2000 px).

Mirrored about x 667 px (W/2; the black components' extents 0-381 / 953-1334 and centroids agree to 0.5 px).
"EPS VECTOR", "YOUR TEXT IN HERE", the watermarks and the grey collar mock-up are not drawn (masked out while
measuring; the collar opening is left white). Scratch scripts: scratchpad d031/ (a1-a12.py).
  black     4 regions on the left half (shoulder + claw with its white slit, collar arc, hip swooshes), fitted with
            checks/fit_shapes.py (organic, worst fit 0.59 px). Where halftone dots touch the black (collar arc's
            lower edge, the swoosh's right edge near the hem) the dots were removed first: that edge measured row
            by row and fitted with a one-sided polynomial (arc: cubic, sd 0.13 px; swoosh: quadratic, sd 0.34 px).
  halftone  one lattice over the whole shirt: wave vectors (0.03205, 0.03205) and (0.03200, -0.03175) / px
            (circular-mean fit over 2036 dots, coherence 0.89 / 0.92), i.e. a 45-degree square grid of pitch
            22.1 px; dots are flat grey discs whose radius AND darkness both fall with height. Per field, the
            measured median half-max radius and darkness every 40 px (ref_data/d031.json "profiles"): chest
            r 9.7 -> 2.6 px and darkness 255 -> 22 from y 140 to 740; side fields r 9.5 -> 3.0 (y 1100 -> 1660);
            hem field r 3.0 -> 9.0 (y 1460 -> 1980). The fields' edges (dots are cut there) are fitted outlines
            of the closed dot masks (organic, 1.5 px tolerance); where dots meet black, the field runs under it.
            Dots are drawn black at 16 opacity steps (darkness / 255), one piece per step; radii x 0.92 so the
            rendered ink per 80-px band matches the reference (ratios 0.9-1.1).
  clean-up  each fitted outline is split at its real corners and every smooth run averaged along its length
            (sigma 2.5 units, ends held, twiced so bends keep their size); where a shape meets the image border its
            sides run straight on past the panel edge. Black IoU 0.969.
  note      dots are 0.4-1.3 units across; at the 0.1-unit path precision they come out up to ~7% out of round.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d031.json")) as _f:
    _D = json.load(_f)
_W, _H = _D["W"], _D["H"]
_SX, _SY = 100 / _W, 125 / _H
_C31 = ["#ffffff", "#000000", "#6b6b6b", "#a3b1bd"]


def _bez(s, step=0.1):
    p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
    n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3


def _join_angle(a, b):
    tin = np.array(a[4], float) - np.array(a[3], float)
    tout = np.array(b[2], float) - np.array(b[1], float)
    c = tin @ tout / (np.linalg.norm(tin) * np.linalg.norm(tout) + 1e-12)
    return np.degrees(np.arccos(np.clip(c, -1, 1)))


def _smooth_run(R, sigma):
    """Average a run along its own length (Gaussian, sigma units) with both end points held: the offset from the
    straight chord is smoothed with mirrored-odd padding, then 'twiced' so the bends keep their size."""
    from scipy.ndimage import gaussian_filter1d
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(R, axis=0).T))]
    if d[-1] < 0.3:
        return R
    t = np.linspace(0, d[-1], max(8, int(d[-1] / 0.05)))
    Q = np.c_[np.interp(t, d, R[:, 0]), np.interp(t, d, R[:, 1])]
    sg = min(sigma / 0.05, len(Q) / 6)
    ch = Q[0] + (Q[-1] - Q[0]) * (t / t[-1])[:, None]
    off = Q - ch
    pad = int(4 * sg) + 1
    ext = np.vstack([-off[1:pad + 1][::-1], off, -off[-pad - 1:-1][::-1]])
    G = lambda A: np.c_[gaussian_filter1d(A[:, 0], sg, mode="nearest"), gaussian_filter1d(A[:, 1], sg, mode="nearest")]  # noqa: E731
    g1 = G(ext)
    return ch + (g1 + G(ext - g1))[pad:pad + len(Q)]


_NEAR = 0.45  # units: the fit rounds the corner where a shape runs into the image border; within this of the border


def _near(P):
    return (P[:, 0] < _NEAR) | (P[:, 1] < _NEAR) | (P[:, 1] > 125 - _NEAR)


def _out_to_border(E, dvec):
    """E moved along dvec until 1.5 units past the panel border it is heading for."""
    best = None
    for ax, lim in ((0, -1.5), (1, -1.5), (1, 126.5)):
        if abs(dvec[ax]) > 1e-6:
            t = (lim - E[ax]) / dvec[ax]
            if t > 0 and (best is None or t < best):
                best = t
    if best is None or best > 6.0 or _near(E[None])[0]:
        return None  # already at the border, or running along it: the pushed border points carry it out
    return E + dvec * best


def _outline(r, edge=True, sigma=0.0, corner=10.0):
    """A fitted region as one closed outline. Every smooth run between real corners (joins turning more than
    `corner` degrees) is averaged along its length with its corner points held (sigma units), which takes out the
    small bend flips where the fitted Beziers meet. With edge, the stretches the fit laid along the image border
    (and its rounding into them) are replaced: each side runs straight on along its own direction to 1.5 units
    past the panel edge, so it leaves the panel crisply."""
    S = r["segs"]
    n = len(S)
    cs = [i for i in range(n) if _join_angle(S[i - 1], S[i]) > corner]
    P = []
    flag = []
    for i in range(n):
        B = _bez(S[i], 0.05)
        P.append(B)
        f = np.zeros(len(B), bool)
        if i in cs:
            f[0] = True
        flag.append(f)
    P, flag = np.vstack(P), np.concatenate(flag)
    near = _near(P) if edge else np.zeros(len(P), bool)
    if near.all():
        return P
    # roll so the outline starts at a corner or the start of an inside stretch
    st = np.nonzero(flag | (near & ~np.roll(near, 1)) | (~near & np.roll(near, 1)))[0]
    s0 = st[0] if len(st) else 0
    P, flag, near = np.roll(P, -s0, 0), np.roll(flag, -s0), np.roll(near, -s0)
    cut = np.nonzero(flag | (near != np.roll(near, 1)))[0].tolist() + [len(P)]
    if cut[0] != 0:
        cut = [0] + cut
    out = []
    pieces = [(cut[j], cut[j + 1]) for j in range(len(cut) - 1) if cut[j + 1] > cut[j]]
    for j, (a, b) in enumerate(pieces):
        R = np.vstack([P[a:b], P[b % len(P)][None]])
        if near[a]:
            # border stretch: from the previous piece's end straight on out, the border points pushed outside,
            # back in along the next piece's start direction
            prv = out[-1] if out else None
            nb = pieces[(j + 1) % len(pieces)]
            Rn = np.vstack([P[nb[0]:nb[1]], P[nb[1] % len(P)][None]])
            pts = []
            if prv is not None and len(prv) > 4:
                E = prv[-1]
                dv = E - prv[max(0, len(prv) - 21)]
                X = _out_to_border(E, dv / (np.linalg.norm(dv) + 1e-12))
                if X is not None:
                    pts.append(X)
            Q = R.copy()
            Q[Q[:, 0] < _NEAR, 0] = -1.5
            Q[Q[:, 1] < _NEAR, 1] = -1.5
            Q[Q[:, 1] > 125 - _NEAR, 1] = 126.5
            pts.append(Q)
            E = Rn[0]
            dv = E - Rn[min(len(Rn) - 1, 20)]
            X = _out_to_border(E, dv / (np.linalg.norm(dv) + 1e-12))
            if X is not None:
                pts.append(X)
            out.append(np.vstack([np.atleast_2d(x) for x in pts]))
        else:
            out.append(_smooth_run(R, sigma) if sigma else R)
    return np.vstack(out)[::2]


_SIG = 2.5
_BLACK = [r for r in _D["black"] if not r["hole"]]
_SLIT = [r for r in _D["black"] if r["hole"]]


# ── halftone ──
def _area(V):
    return 0.5 * np.sum(V[:, 0] * np.roll(V[:, 1], -1) - np.roll(V[:, 0], -1) * V[:, 1])


def _clip_convex(P, C):
    """Sutherland-Hodgman: polygon P clipped by the convex polygon C (counter-clockwise in y-down = area > 0)."""
    out = P
    n = len(C)
    for i in range(n):
        a, b = C[i], C[(i + 1) % n]
        e = b - a
        f = lambda p: e[0] * (p[1] - a[1]) - e[1] * (p[0] - a[0])  # noqa: E731
        inp, out = out, []
        if len(inp) == 0:
            break
        for j in range(len(inp)):
            p, q = inp[j - 1], inp[j]
            fp, fq = f(p), f(q)
            if fq >= 0:
                if fp < 0:
                    out.append(p + (q - p) * fp / (fp - fq))
                out.append(q)
            elif fp >= 0:
                out.append(p + (q - p) * fp / (fp - fq))
        out = np.array(out) if out else np.zeros((0, 2))
    return out


_R_UNIT = np.sqrt(_SX * _SY) * 0.92  # dots stay round on the panel: px radius times the mean px size; 0.92 = render-vs-reference ink match
_NSIDE = 36
_STEPS = 16


def _dots():
    """{opacity step: [polygons]} for every lattice dot of the three fields, cut to each field's outline."""
    import cv2
    K = np.array(_D["lattice"]["k"])
    ph = np.array(_D["lattice"]["phase"])
    Ki = np.linalg.inv(K)
    lat = []
    for a in range(-5, 150):
        for b in range(-75, 75):
            p = Ki @ (np.array([a, b]) + ph)
            if -15 < p[0] < _W + 15 and -15 < p[1] < _H + 15:
                lat.append(p)
    lat = np.array(lat)
    out = {}
    th = np.linspace(0, 2 * np.pi, _NSIDE, endpoint=False)
    for name, prof in _D["profiles"].items():
        pr = np.array(prof)
        for reg in _D["regions"][name]:
            R = _outline(reg, edge=False)
            R[R[:, 1] > 124.7, 1] += 1.5
            if _area(R) < 0:
                R = R[::-1]
            Rc = R.astype(np.float32).reshape(-1, 1, 2)
            y0, y1 = pr[0, 0], pr[-1, 0]
            for x, y in lat:
                if not (y0 <= y <= y1):
                    continue
                r = np.interp(y, pr[:, 0], pr[:, 1])
                dk = np.interp(y, pr[:, 0], pr[:, 2])
                if dk < 12 or r < 1.8:
                    continue
                c = np.array([x * _SX, y * _SY])
                ru = r * _R_UNIT
                sd = cv2.pointPolygonTest(Rc, (float(c[0]), float(c[1])), True)
                if sd < -ru:
                    continue
                disc = c + ru * np.c_[np.cos(th), np.sin(th)]
                if sd < ru:
                    disc = _clip_convex(R, disc)
                    if len(disc) < 3 or abs(_area(disc)) < 0.02:
                        continue
                s = int(np.clip(np.round(dk / 255 * _STEPS), 1, _STEPS))
                out.setdefault(s, []).append(disc)
    return out


_DOTS = None


def _dots_cached():
    global _DOTS
    if _DOTS is None:
        _DOTS = _dots()
    return _DOTS


@el(31, "White halftone with black claws", PA, "panel", colors=_C31, role="a", mirror=True, z=10,
    texture=["none", 0, 0])
def _(k):
    for r in _BLACK:
        k.poly(_outline(r, sigma=_SIG))


@el("031s", "White slit in the shoulder claw", PA, "panel", role="m", mirror=True, z=11)
def _(k):
    for r in _SLIT:
        k.poly(_outline(r, edge=False, sigma=_SIG))


def _dot_piece(step):
    def draw(k):
        for P in _dots_cached().get(step, []):
            k.poly(P)
    return draw


for _s in sorted(_dots_cached()):
    el(f"031d{_s:02d}", f"Halftone dots, tone {_s} of {_STEPS}", HU, "panel", role="a", mirror=False, z=1 + _s / 100,
       opacity=round(_s / _STEPS, 4))(_dot_piece(_s))
