"""Design 69: black jersey with a grey triangle halftone, white broken chevron blades and light grey side blades,
over grey grunge scratches (reference "esport template/images/104_1004795366870585275.jpg", 885 x 1200 px).

Measured, not traced (scratchpad d069/: lat.py, field.py, hough.py, scr.py, spec.json). Panel units = x * 100/885,
y * 125/1200. The "EPS BACKGROUND VECTOR" box is masked out and not drawn.
  colours   black #000000 (66% of the image), triangle grey #323232 (median 50 inside triangles), light grey blades
            #cacaca (median 202), white #fefefe. Scratches are the same grey (median 50 on thin lines).
  mirror    flip difference is lowest at zero shift (6.9 vs 9.1 at +-1 px): the shapes and the halftone are mirrored
            about x 442.5 px; the grunge is not (it is drawn once, my own).
  blades    white (4 regions: two broken chevrons) and light grey (3 regions: the side blades) fitted with
            checks/fit_shapes_d069.py (organic curves, straight cuts as exact lines, every corner moved to where the
            tangents of its two sides meet, sides smoothed 1.5 px along their own length, corner 25 deg); two 1 px JPEG
            jogs at cut corners merged into one straight cut / one curve (fixfit.py) -> ref_data/d069.json "fit".
            IoU against the reference: white 0.920, light grey 0.980; grey cover 12.2% vs 12.4% (block corr 0.95).
  halftone  a triangle tessellation, equilateral in the reference's pixels: side 39.28 px, row lines y = 22.6 + n *
            34.02 px, vertices at x = 1.5 + k * 39.28 px (+ half a side on odd rows); fitted by least squares on the
            clean top-left (40-250 px down) and confirmed on the mirrored right side (phase 1.81 px) and at the hem.
            A full triangle is its cell inset by 2.55 px (black lines 5.1 px; 60% of the cell grey). Each triangle
            is scaled about its centre by a size 0-1 read from the measured size field (grey fraction per cell,
            scratches opened away, cells under blades filled from neighbours, mirrored, upper envelope over one
            cell, Gaussian 24 px) -> ref_data/d069.json "env" (8 px grid, left half). Below a size of 0.12 nothing.
            The row line at y 22.6 px is a wider black band (18.6-26.5 px).
  grunge    my own, seeded: grey scratches (thin tapering slivers, slightly bent) with the measured direction mix
            (Hough on the reference's thin lines, in panel units: 0-10 deg 16%, 10-40 deg 24%, 40-50 deg 15%,
            60-70 deg 18%, near vertical 10%, rising 160-170 deg 10%; lengths 45-155 px, widths 1.5-3 px), grey
            fleck clusters (small angular specks), and black angular shards that knock pieces out of the halftone.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import GE, NA

_W, _H = 885, 1200
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d069.json")) as _f:
    _D = json.load(_f)
_C69 = ["#000000", "#cacaca", "#fefefe", "#fefefe"]
_GREY = "#323232"


def _u(P):
    return np.asarray(P, float) * [100 / _W, 125 / _H]


def _outline(r, step=0.2):
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
    return np.array(pts)


def _shapes(layer):
    return [_outline(r) for r in _D["fit"][layer] if not r["hole"]]


def _clip_half(P, xmax):
    """Keep the part of a convex polygon left of x = xmax."""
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
    return np.array(out)


# ───────── the halftone ─────────
_L = _D["lattice"]
_ENV = np.array(_D["env"])
_STEP = _D["env_step_px"]
_GAMMA = 1.3  # the size field is an upper envelope: this brings the grey cover to the reference's (12.4%)


def _size(x, y):
    """The measured size field at a reference pixel (bilinear on the 8 px grid; samples sit at cell centres)."""
    gx = np.clip((x - _STEP / 2) / _STEP, 0, _ENV.shape[1] - 1.001)
    gy = np.clip((y - _STEP / 2) / _STEP, 0, _ENV.shape[0] - 1.001)
    i, j = int(gy), int(gx)
    fy, fx = gy - i, gx - j
    E = _ENV
    return (E[i, j] * (1 - fx) * (1 - fy) + E[i, j + 1] * fx * (1 - fy) + E[i + 1, j] * (1 - fx) * fy + E[i + 1, j + 1] * fx * fy)


def _triangles():
    a, x0, y0 = _L["a"], _L["x0"], _L["y0"]
    h = a * np.sqrt(3) / 2
    full = 1 - _L["inset"] / (h / 3)
    out = []
    for r in range(-2, int(_H / h) + 2):
        yt = y0 + r * h
        yb = yt + h
        sh = (r % 2) * a / 2
        for k in range(-2, int(_W / 2 / a) + 3):
            xv = x0 + k * a + sh
            for V in ([[xv, yt], [xv - a / 2, yb], [xv + a / 2, yb]], [[xv, yt], [xv + a, yt], [xv + a / 2, yb]]):
                V = np.array(V)
                c = V.mean(0)
                if c[0] > _W / 2 + a / 2 or c[1] < -h or c[1] > _H + h:
                    continue
                s = _size(c[0], c[1]) ** _GAMMA
                if s < 0.12:
                    continue
                T = _u(c + (V - c) * full * min(s, 1.0))
                T = _clip_half(T, 50.0)
                if len(T) >= 3:
                    out.append(T)
    return out


# ───────── my grunge (seeded, not the reference's marks) ─────────
# direction mix measured on the reference (panel-unit angles, y down; weights per 10 deg bin from the Hough fit)
_ANG_BINS = np.array([0.157, 0.075, 0.061, 0.099, 0.152, 0.048, 0.175, 0.027, 0.05, 0.045, 0.0, 0.019, 0.005, 0.007, 0.0, 0.0, 0.096, 0.012])


def _sliver(c, ang, length, w, bend):
    d = np.array([np.cos(ang), np.sin(ang)])
    n = np.array([-d[1], d[0]])
    t = np.linspace(-0.5, 0.5, 13)
    C = c + np.outer(t * length, d) + np.outer((1 - (2 * t) ** 2) * bend, n)
    wt = w * np.sin(np.pi * (t + 0.5)) ** 0.6 / 2
    return np.vstack([C + n * wt[:, None], (C - n * wt[:, None])[::-1]])


def _scratches(k):
    r = np.random.default_rng(6901)
    p = _ANG_BINS / _ANG_BINS.sum()
    for _ in range(95):
        b = r.choice(len(p), p=p)
        ang = np.radians(b * 10 + r.uniform(0, 10))
        c = np.array([r.uniform(2, 98), r.uniform(4, 112)])
        L = float(np.clip(r.lognormal(np.log(7.5), 0.55), 3.0, 30.0))
        k.poly(_sliver(c, ang, L, r.uniform(0.14, 0.32), r.uniform(-0.25, 0.25) * L / 10))
        if r.random() < 0.25:  # a short branch off the scratch
            s = r.uniform(-0.3, 0.3)
            q = c + np.array([np.cos(ang), np.sin(ang)]) * s * L
            a2 = ang + r.choice([-1, 1]) * r.uniform(0.4, 0.9)
            L2 = L * r.uniform(0.2, 0.4)
            k.poly(_sliver(q + np.array([np.cos(a2), np.sin(a2)]) * L2 / 2, a2, L2, r.uniform(0.12, 0.22), 0))


def _speck(r, c, size):
    from scipy.spatial import ConvexHull
    n = int(r.integers(4, 7))
    t = np.sort(r.uniform(0, 2 * np.pi, n))
    rot = r.uniform(0, np.pi)
    E = np.c_[size * r.uniform(0.6, 1.6) * np.cos(t), size * r.uniform(0.3, 0.8) * np.sin(t)]
    R = np.array([[np.cos(rot), -np.sin(rot)], [np.sin(rot), np.cos(rot)]])
    P = E @ R.T + c
    try:
        return P[ConvexHull(P).vertices]
    except Exception:  # noqa: BLE001
        return None


def _flecks(k):
    r = np.random.default_rng(6902)
    # clusters: mostly across the top (the reference's spatter sits above the chevrons) and down the middle
    centres = [[6, 6], [27, 5], [36, 9], [88, 23], [93, 30], [80, 36], [68, 42], [52, 18], [44, 56], [60, 64], [48, 80],
               [70, 52], [12, 40], [57, 96], [40, 104]]
    for cx, cy in centres:
        spread = r.uniform(2.5, 5.0)
        for _ in range(int(r.integers(14, 26))):
            c = np.array([cx, cy]) + r.normal(0, spread, 2) * [1.3, 0.8]
            P = _speck(r, c, r.uniform(0.18, 0.55))
            if P is not None:
                k.poly(P)
    for _ in range(140):  # loose specks everywhere
        P = _speck(r, np.array([r.uniform(1, 99), r.uniform(2, 115)]), r.uniform(0.15, 0.35))
        if P is not None:
            k.poly(P)


def _knockouts(k):
    """Black angular shards over the halftone: the grunge eating pieces out of the triangles."""
    r = np.random.default_rng(6903)
    for _ in range(280):
        c = np.array([r.uniform(0, 100), r.uniform(3, 125)])
        P = _speck(r, c, r.uniform(0.5, 2.2))
        if P is not None:
            k.poly(P)


@el(69, "Black triangle halftone with white chevrons", BL, "panel", colors=_C69, role="a", mirror=True, z=6,
    texture=["none", 0, 0])
def _(k):
    for P in _shapes("grey"):
        k.poly(P)


@el("069w", "White broken chevrons", BL, "panel", role="b", mirror=True, z=7)
def _(k):
    for P in _shapes("white"):
        k.poly(P)


@el("069t", "Grey triangle halftone", GE, "panel", role=_GREY, mirror=True, z=1)
def _(k):
    for T in _triangles():
        k.poly(T)


@el("069k", "Black grunge over the halftone", NA, "panel", role="m", mirror=False, z=2)
def _(k):
    k.poly(_u([[-2, 18.6], [_W + 2, 18.6], [_W + 2, 26.5], [-2, 26.5]]))  # the wide black row line
    _knockouts(k)


@el("069s", "Grey grunge scratches", NA, "panel", role=_GREY, mirror=False, z=3)
def _(k):
    _scratches(k)
    _flecks(k)
