"""Design 58: split black jersey with lightning bolts: grey left half with white outline bolts, black right half with
solid white bolts, both over a warped dash texture (reference "esport template/images/086_4601341914184228160.jpg",
663 x 980 px). The lettering ("Lorem Ipsum dolorsitamet") and the crest are left out.

Not mirrored: the halves are different (left grey with outline bolts, right black with filled bolts; the bolt
outlines are close mirror images, IoU 0.73, so each half is measured on its own). Pixels map to panel units by
((x + 0.5) * 100/663, (y + 0.5) * 125/980). Numbers in ref_data/d058.json (scratch scripts: scratchpad d058/).
  bolts     8 bolts fitted with checks/fit_shapes.py (straight sides, sharp corners, worst fit 0.60 px) on the white
            mask with the outline bolts filled. Under the lettering the bolt sides were continued from line fits
            of their visible parts above and below it (big left bolt: left edge x = 131 + 0.61 (y - 304) px, inner
            edge x = 197 + 0.49 (y - 398) px meeting the step edge at 159.7 / 321.8 px; big right bolt: both tip
            edges interpolated between rows 330 and 400 px, slopes -0.50 / -0.61).
            Left bolts are outlines 0.53 units wide (4.5 px across the diagonals, 4 px across the steps), drawn as
            one band per side, mitred at the corners; where a bolt meets the panel edge the band runs off it.
  halves    split at x 50 (the reference's grey/black edge is at 331 px of 663).
  texture   my own warped dash field (generated, not traced): diagonal stripes 1.486 units apart (FFT: 10.76 px,
            wave vector -44.1 deg in px = stripe normal -48.9 deg in units; mirrored on the right, as measured),
            half-period wide (5.5 px dash / 5.5 px gap across), broken by wavy near-horizontal lines about 1.9 units
            apart and left out inside smooth blobs. Cover matched to the reference outside the bolts: left black
            dashes 33 % (blobs 27 %), right grey dashes 26 % (blobs 52 %).
  colours   black #030303, grey #282828 (median of the grey), white #ffffff
  verify    white IoU outside lettering/crest: right solid bolts 0.961, left outlines 0.799 (0.53-unit lines), all 0.907;
            render cover left black 31.6 %, right grey 25.3 % (reference 33.1 / 25.6 %).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DIR, "d058.json")) as _f:
    _D = json.load(_f)

_C58 = ["#030303", "#ffffff", "#282828", "#ffffff"]


def _area(V):
    V = np.asarray(V, float)
    return 0.5 * np.sum(V[:, 0] * np.roll(V[:, 1], -1) - np.roll(V[:, 0], -1) * V[:, 1])


def _on_edge(p, tol=0.4):
    return p[0] < tol or p[0] > 100 - tol or p[1] < tol or p[1] > 125 - tol


def _run_off(V):
    """Vertices on the panel edge slide out along their inside neighbour's edge to 1.5 units past the panel."""
    V = np.asarray(V, float).copy()
    n = len(V)
    out = V.copy()
    for i in range(n):
        p = V[i]
        if not _on_edge(p):
            continue
        for q in (V[i - 1], V[(i + 1) % n]):
            if _on_edge(q):
                continue
            d = p - q
            d /= np.linalg.norm(d)
            # how far along d to get 1.5 units outside the edge it sits on
            ts = []
            if p[0] < 0.4 and d[0] < -1e-6:
                ts.append((-1.5 - p[0]) / d[0])
            if p[0] > 99.6 and d[0] > 1e-6:
                ts.append((101.5 - p[0]) / d[0])
            if p[1] < 0.4 and d[1] < -1e-6:
                ts.append((-1.5 - p[1]) / d[1])
            if p[1] > 124.6 and d[1] > 1e-6:
                ts.append((126.5 - p[1]) / d[1])
            if ts:
                out[i] = p + d * min(min(ts), 6.0)
            break
    return out


def _ring_bands(V, w):
    """An outline w wide inside polygon V: one band per side (skipping sides along the panel edge), its inner corners
    mitred on the corner bisectors, so neighbouring bands meet exactly."""
    V = np.asarray(V, float)
    if _area(V) < 0:
        V = V[::-1]
    n = len(V)
    onb = [_on_edge(V[i]) and _on_edge(V[(i + 1) % n]) for i in range(n)]
    W = _run_off(V)
    inner = []
    for i in range(n):
        a, p, b = W[i - 1], W[i], W[(i + 1) % n]
        u0 = (p - a) / np.linalg.norm(p - a)
        u1 = (b - p) / np.linalg.norm(b - p)
        n0 = np.array([-u0[1], u0[0]])  # inward normal (counter-clockwise in y-down = positive area)
        n1 = np.array([-u1[1], u1[0]])
        A = np.array([u0, -u1]).T
        try:
            t = np.linalg.solve(A, (p + n1 * w) - (p + n0 * w))
            q = p + n0 * w + u0 * t[0]
        except np.linalg.LinAlgError:
            q = p + n0 * w
        if np.linalg.norm(q - p) > 8 * w:  # needle tips: keep the mitre short
            q = p + (q - p) / np.linalg.norm(q - p) * 8 * w
        inner.append(q)
    bands = []
    for i in range(n):
        if onb[i]:
            continue
        j = (i + 1) % n
        Q = np.array([W[i], W[j], inner[j], inner[i]])
        if (inner[j] - inner[i]) @ (W[j] - W[i]) < 0:  # side shorter than its mitres: a triangle to where they cross
            Q = np.array([W[i], W[j], (inner[i] + inner[j]) / 2])
        bands.append(Q if _area(Q) > 0 else Q[::-1])
    return bands


# ───────── texture (my own, generated) ─────────

def _waves(seed, n, lam, amp):
    r = np.random.default_rng(seed)
    out = []
    for _ in range(n):
        L = r.uniform(*lam)
        a = r.uniform(0, 2 * np.pi)
        out.append((2 * np.pi / L * np.cos(a), 2 * np.pi / L * np.sin(a), r.uniform(0, 2 * np.pi), r.uniform(*amp)))
    return out


def _field(W, x, y):
    return sum(A * np.sin(kx * x + ky * y + ph) for kx, ky, ph, A in W)


def _dashes(x0, x1, sgn, seed, blob_cut):
    """Dash polygons for one half: stripes (normal angle -48.9 deg, mirrored by sgn), period 1.486, half-period wide,
    gently warped; broken by wavy lines ~1.9 apart; none inside blobs (blob field above blob_cut)."""
    P, ang = 1.486, np.radians(-48.9)
    nrm = np.array([np.cos(ang) * sgn, np.sin(ang)])
    d = np.array([-nrm[1], nrm[0]])
    if d[1] < 0:
        d = -d
    warp = _waves(seed, 4, (14, 30), (0.3, 0.6))
    brk = _waves(seed + 1, 6, (12, 30), (0.7, 1.4))
    blob = _waves(seed + 2, 4, (16, 34), (0.3, 0.6))
    h = P * 0.275
    gap = 0.22
    polys = []
    corners = np.array([[x0, 0], [x1, 0], [x1, 125], [x0, 125]], float)
    s_lo, s_hi = (corners @ nrm).min() - 2, (corners @ nrm).max() + 2
    t_lo, t_hi = (corners @ d).min() - 2, (corners @ d).max() + 2
    for k in np.arange(np.floor(s_lo / P), np.ceil(s_hi / P) + 1):
        t = np.arange(t_lo, t_hi, 0.2)
        C = nrm * (k * P) + np.outer(t, d)
        C = C + np.outer(_field(warp, C[:, 0], C[:, 1]), nrm)
        inside = (C[:, 0] > x0 - 0.5) & (C[:, 0] < x1 + 0.5) & (C[:, 1] > -0.5) & (C[:, 1] < 125.5)
        g = C[:, 1] / 1.9 + _field(brk, C[:, 0], C[:, 1])
        # blobs: flowing bands along the same wavy lines (every ~5 lines), bent by a slow field
        b = np.sin(2 * np.pi * g / 5.3 + _field(blob, C[:, 0], C[:, 1]))
        on = inside & ((g % 1.0) > gap) & (b < blob_cut)
        e = np.flatnonzero(np.diff(np.r_[0, on.astype(int), 0]))
        for i0, i1 in zip(e[::2], e[1::2]):
            if i1 - i0 < 3:
                continue
            S = C[i0:i1]
            idx = np.unique(np.r_[np.arange(0, len(S), 8), len(S) - 1])
            S = S[idx]
            L_ = S + nrm * h
            R_ = S - nrm * h
            # dash ends cut level (along the break lines, which run near-horizontally)
            for Q, s_ in ((L_, 1), (R_, -1)):
                for j in (0, -1):
                    Q[j] = Q[j] - d * (s_ * nrm[1] * h / d[1])
            V = np.vstack([L_, R_[::-1]])
            polys.append(V if _area(V) > 0 else V[::-1])
    return polys


def _clip_x(V, x0, x1):
    """Clip a polygon to x0 <= x <= x1 (Sutherland-Hodgman, two half-planes)."""
    def half(P, f):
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
        return out
    P = [np.asarray(p, float) for p in V]
    P = half(P, lambda p: p[0] - x0)
    if len(P) < 3:
        return None
    P = half(P, lambda p: x1 - p[0])
    if len(P) < 3:
        return None
    P = np.array(P)
    return P if abs(_area(P)) > 1e-4 else None


_BLOB_L, _BLOB_R = 0.78, 0.31  # blob thresholds (tuned to the measured blob cover 27 % / 52 %)


# ───────── pieces ─────────

@el(58, "Split black lightning", SK, "panel", colors=_C58, role="a", mirror=False, z=4, texture=["none", 0, 0])
def _(k):
    for V in _D["right"]:
        k.poly(_run_off(V))


@el("058b", "Grey left half", PA, "panel", role="b", mirror=False, z=1)
def _(k):
    k.poly([[-1.5, -1.5], [50, -1.5], [50, 126.5], [-1.5, 126.5]])


@el("058c", "Warped dashes on the grey half", PA, "panel", role="m", mirror=False, z=2)
def _(k):
    for V in _dashes(0, 50, 1, 5801, _BLOB_L):
        Q = _clip_x(V, -1.5, 50)
        if Q is not None:
            k.poly(Q)


@el("058d", "Warped dashes on the black half", PA, "panel", role="b", mirror=False, z=2)
def _(k):
    for V in _dashes(50, 100, -1, 5811, _BLOB_R):
        Q = _clip_x(V, 50, 101.5)
        if Q is not None:
            k.poly(Q)


@el("058e", "Outline lightning bolts", SK, "panel", role="a", mirror=False, z=4)
def _(k):
    for V in _D["left"]:
        for Q in _ring_bands(V, _D["ring_w"]):
            k.poly(Q)
