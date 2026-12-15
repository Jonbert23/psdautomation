"""Design 48: grey jersey with a black yoke and side wedges, a red collar arc, red frame flashes and side blades, three
red claw rips per side in light grey brush halos, and light grey dry-brush streaks
(reference "esport template/images/068_658651514289303789.jpg", 905 x 1200 px).

Mirrored about x 452.0 px (best mirror IoU: red 0.992, black 0.959, light grey 0.933); measured on the left half,
panel units by x*100/905, y*125/1200. The "EPS BACKGROUND VECTOR" box (x 310-595, y 341-472 px) is masked out and
not drawn. Scratch scripts: scratchpad d048/ (prep3.py, streaks.py).
  colours   base dark grey #bababa (186), light grey #cacaca (202), red #f9020a, black #000000 (medians).
  borders   the reference's 1 px dark mock-up border is replaced by the pixels next to it (top row: black), and the
            image padded 20 px (replicated; black above) before fitting, so shapes run on past the panel edges.
  black, red  checks/fit_shapes.py on the reference (straight sides meeting at sharp corners, cubic curves where the
            edge bends; corner 35 deg, tolerance 0.5 px, worst 0.59 px). The black is fitted with the red included,
            so it runs on under the collar arc; red-only regions of that fit are dropped.
  light     the grey ground as a two-colour map (red and black within 30 px given the nearest grey's colour, so
            shapes continue under them), brush masses = opening + closing 13 px (removes the dry streaks), the logo
            box filled from around it (Telea, 15 px); fitted organic (edge averaged 2.5 px, curves within 0.6 px).
  streaks   my own dry-brush streaks for what the opening removed: light streaks on the dark ground (32.8k px on the
            left half) and dark streaks inside the masses (2.0k px). Placed at random (seed 48) with the measured
            local cover (Gaussian 10 px) as density, each along the local brush direction (structure tensor,
            sigma 14 px; coherence 0.68 / 0.81), its length and width drawn together from the measured streak
            components; each a pointed lens, clipped at the centre line.
  joins     fitted outlines: joins turning under 20 deg (a long arc fitted within tolerance as a few straight
            pieces) are averaged along the outline over 1 unit with the real corners held exactly.
  logo      under the box the brush masses are carried through along the V arms (dx/dy 0.469, mirrored), their
            1-D signed distance blended between the rows above and below it.
  fit       at the reference's pixels (render 16 px/unit, logo box left out): black IoU 0.977, red 0.948, dark grey
            0.861, light grey 0.768 (streaks are my own; light cover per 150 px band within 0.014 of the reference).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d048.json")) as _f:
    _D = json.load(_f)
_W, _H = _D["W"], _D["H"]
_SC = np.array([100 / _W, 125 / _H])
_C48 = ["#bababa", "#f9020a", "#cacaca", "#000000"]


def _seg_pts(s, step=0.05):
    if s[0] == "L":
        a, b = np.array(s[1], float), np.array(s[2], float)
        n = max(2, int(np.ceil(np.linalg.norm(b - a) / step)))
        return a + (b - a) * np.linspace(0, 1, n, endpoint=False)[:, None]
    p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
    n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
    tt = np.linspace(0, 1, n, endpoint=False)[:, None]
    return (1 - tt) ** 3 * p0 + 3 * (1 - tt) ** 2 * tt * c1 + 3 * (1 - tt) * tt ** 2 * c2 + tt ** 3 * p3


def _tan(s, end):
    P = [np.array(v, float) for v in (s[1:3] if s[0] == "L" else s[1:5])]
    if s[0] == "L":
        d = P[1] - P[0]
    else:
        d = (P[1] - P[0]) if not end else (P[3] - P[2])
        if np.linalg.norm(d) < 1e-9:
            d = P[3] - P[0]
    return d / (np.linalg.norm(d) + 1e-12)


_HARD = 20.0  # deg: a turn this sharp is a real corner and stays exact
_SIG = 1.0    # units: gentle joins (a long arc fitted as straight pieces) are averaged over this length


def _outline(segs):
    """A fitted region as one closed outline. Joins that turn by less than 20 deg are not corners on the
    reference (a long gentle arc that fitted within tolerance as a few straight pieces): each run between real
    corners is averaged along its own length (Gaussian, 1 unit) with its ends held, so it reads as one smooth
    curve; real corners stay exactly where the fitted sides meet."""
    from scipy.ndimage import gaussian_filter1d
    m = len(segs)
    hard = []
    for j in range(m):
        a, b = _tan(segs[j - 1], True), _tan(segs[j], False)
        hard.append(np.degrees(np.arccos(np.clip(a @ b, -1, 1))) >= _HARD)
    if not any(hard):
        hard[0] = True  # a closed smooth loop: start the run anywhere (its join is averaged like the rest)
        loop = True
    else:
        loop = False
    start = hard.index(True)
    order = [(start + i) % m for i in range(m)]
    runs, cur = [], []
    for j in order:
        if hard[j] and cur:
            runs.append(cur)
            cur = []
        cur.append(j)
    runs.append(cur)
    out = []
    for run in runs:
        P = np.vstack([_seg_pts(segs[j]) for j in run])
        end = np.array(segs[run[-1]][2] if segs[run[-1]][0] == "L" else segs[run[-1]][4], float)
        P = np.vstack([P, end])
        if len(run) > 1 or loop:
            d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
            t = np.linspace(0, d[-1], max(3, int(d[-1] / 0.05)))
            Q = np.c_[np.interp(t, d, P[:, 0]), np.interp(t, d, P[:, 1])]
            sg = _SIG / 0.05
            mode = "wrap" if loop else "nearest"
            S = np.c_[gaussian_filter1d(Q[:, 0], sg, mode=mode), gaussian_filter1d(Q[:, 1], sg, mode=mode)]
            if not loop:  # hold the corners: the averaging fades in over 3 sigma from each end
                w = np.clip(np.minimum(t, t[-1] - t) / (3 * _SIG), 0, 1)[:, None]
                w = w * w * (3 - 2 * w)
                S = Q + (S - Q) * w
            P = S
        out.append(P[:-1:4] if len(P) > 8 else P[:-1])
    return np.vstack(out)


def _draw(k, regs):
    """Left-half shapes (the fit ran to 2.5 px past the axis): cut at x 50.05, so the mirrored copy overlaps by only
    0.1 unit (no seam, and no peak where an edge keeps rising past the axis, as at the collar arc's apex)."""
    for r in regs:
        if not r["hole"]:
            P = _clip_axis(_outline(r["segs"]), 50.05)
            if P is not None:
                k.poly(P)


def _clip_axis(P, xmax):
    """Keep the part of polygon P left of x = xmax (one half-plane: also right for a non-convex outline)."""
    out = []
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = xmax - p[0], xmax - q[0]
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out) if len(out) >= 3 else None


def _streak(x, y, ang, L, w, n=9):
    """A pointed lens along angle ang (deg, in the reference's pixels), length L and the measured mean width w
    (so its area is L*w), built in px and mapped to panel units (affine: it stays one smooth lens)."""
    t = np.linspace(-1, 1, n)
    half = (w / 0.75) / 2 * (1 - t ** 2) ** 0.6  # profile mean 0.75 of its peak
    d = np.array([np.cos(np.radians(ang)), np.sin(np.radians(ang))])
    nv = np.array([-d[1], d[0]])
    c = np.array([x, y]) + np.outer(t * L / 2, d)
    P = np.vstack([c + nv * half[:, None], (c - nv * half[:, None])[::-1][1:-1]])
    return P * _SC


def _streaks(k, key):
    for x, y, ang, L, w in _D["streaks"][key]:
        P = _clip_axis(_streak(x, y, ang, L, w), 50.0)
        if P is not None:
            k.poly(P)


@el(48, "Grey with red claw rips and black yoke", SH, "panel", colors=_C48, role="l", mirror=True, z=5,
    texture=["none", 0, 0])
def _(k):
    _draw(k, _D["black"])


@el("048b", "Red collar arc, flashes and claw rips", SH, "panel", role="a", mirror=True, z=6)
def _(k):
    _draw(k, _D["red"])


@el("048c", "Light grey brush masses", BL, "panel", role="b", mirror=True, z=1)
def _(k):
    _draw(k, _D["light"])


@el("048d", "Light grey dry-brush streaks", BL, "panel", role="b", mirror=True, z=2)
def _(k):
    _streaks(k, "light")


@el("048e", "Dark grey streaks in the brush", BL, "panel", role="m", mirror=True, z=3)
def _(k):
    _streaks(k, "dark")
