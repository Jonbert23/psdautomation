"""Design 71: black grunge jersey with an olive striped-cube pattern fading down from the top, white and black
speed wedges, thin green speed lines, and green camo outlines over the lower half
(reference "esport template/images/108_932456297845297024.jpg", 436 x 626 px). Asymmetric (mirror=False).

Measured (scratch scripts in scratchpad d071/; numbers in ref_data/d071.json, px of the reference):
  slopes    every speed mark is a wedge whose two edges belong to two families of parallels: dy/dx = 0.1035 and
            0.1420 px/px (free fits of the 16 edges: 0.095-0.106 and 0.134-0.146); the intercepts were refitted
            with those two slopes fixed (median of the column edges; rms 0.2-0.4 px, 1.0 px on the blurry K4).
  white     4 wedges (W1-W4): per-column coverage (lightness over the local ground) gives centre and thickness,
            edges = centre -+ thickness/2; tips where the two edge lines meet; run on past the panel edge.
  black     4 wedges (K1-K4): dark-run edges per column (lightness < 9), same fixed-slope fit.
  green     8 thin line pairs: sub-pixel ridge peaks of (G - B) per column, the two lines of each pair found by
            histogramming y - s x for both slopes; lines run from the measured inner end to the panel edge,
            1.47 px thick (green mass / line contrast); colour #9cab77 (98th percentile of the line cores).
  cubes     isometric cube lattice: repeat 35.92 x 62.15 px (rectangular cell, centred copy; autocorrelation,
            sub-pixel), true hexagonal in the reference's pixels; cube centre at (8.5, 40.75). The averaged cell
            (12 clean repeats, median) was matched by a parametric model (correlation 0.908): every rhombic face
            holds two bars along one of its edges (top face along the 30 deg edge, left face vertical, right face
            along 30 deg), margins 0.12, bar width 0.26 of the face, ends inset 0.20. Pattern strength per row band
            (least squares of the image on the model): 26, 22, 18, 11, 7, 4 (of 26) for rows 0-45-75-100-165-235-260
            px: drawn as six opacity steps of colour #31351f.
  texture   camo ground (4 tones measured: #020302 22 %, base #0d0e0c, #171816 28 %, #20211f 13 %) is my own seeded
            noise, drawn as whole-panel pieces (no tile seams); the black smoke areas and the green camo outlines are
            my own seeded noise contours, shown only where the reference's measured density maps (5-unit cells) say
            they appear; outlines 0.22 units at 75 % (one even mitred band per blob).
  checks    white wedges IoU 0.87; cube field pixel correlation 0.78-0.84 (rows 0-160 px); mean ground lightness per
            50 px row band within 5 levels of the reference.
  Left out: the logo, "SPONSOR".
"""
import json
import os

import cv2
import numpy as np

from elements import *  # noqa: F401,F403
from patterns import TX, cover
from vectorkit import noise
from vectorkit import _approx as _rdp  # cv2's own approxPolyDP (vectorkit caps the tolerance of cv2.approxPolyDP)

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d071.json")) as _f:
    _D = json.load(_f)
_W, _H = _D["size"]
_SX, _SY = 100 / _W, 125 / _H
_C71 = ["#0d0e0c", "#fbfcf8", "#9cab77", "#ffffff"]


def _u(P):
    return np.asarray(P, float) * [_SX, _SY]


# ───────── speed wedges and lines ─────────

def _wedge(w):
    (s1, b1), (s2, b2) = w["top"], w["bot"]
    xt = w["tip"]
    xe = _W + 12 if w["right"] else -12
    return _u([[xt, s1 * xt + b1], [xe, s1 * xe + b1], [xe, s2 * xe + b2]])


def _gline(s, b, x0, x1, hw):
    return _u([[x0, s * x0 + b - hw], [x1, s * x1 + b - hw], [x1, s * x1 + b + hw], [x0, s * x0 + b + hw]])


@el(71, "Black grunge with olive cubes and white speed wedges", SP, "panel", colors=_C71, role="a", mirror=False, z=8,
    texture=["none", 0, 0])
def _(k):
    for n in ("W1", "W2", "W3", "W4"):
        k.poly(_wedge(_D["wedges"][n]))


@el("071b", "Black speed wedges", SP, "panel", role="#030403", mirror=False, z=6)
def _(k):
    for n in ("K1", "K2", "K3", "K4"):
        k.poly(_wedge(_D["wedges"][n]))


@el("071c", "Thin green speed lines", SP, "panel", role="b", mirror=False, z=7)
def _(k):
    sa, sb = _D["slopes"]
    hw = _D["green_w_px"] / 2
    for g in _D["green"].values():
        x0, x1 = (g["end"], _W + 12) if g["right"] else (-12, g["end"])
        for s, b in ((sa, g["ba"]), (sb, g["bb"])):
            k.poly(_gline(s, b, x0, x1, hw))


# ───────── striped cubes ─────────

def _cube_bars():
    h = _D["hex"]
    ax, ay = h["ax"], h["ay"]
    R = ax / np.sqrt(3)

    def vert(a):
        return np.array([R * np.cos(np.radians(a)), -R * np.sin(np.radians(a))])
    faces = {"top": (vert(30), vert(150)), "left": (vert(270), vert(150)), "right": (vert(270), vert(30))}
    m, bw, me = h["margin"], h["bar"], h["inset"]
    gap = 1 - 2 * m - 2 * bw
    bars = []
    for name, (ea, eb) in faces.items():
        e1, e2 = (ea, eb) if h["choice"][name] == 0 else (eb, ea)
        for q in range(2):
            t0 = m + q * (bw + gap)
            t1 = t0 + bw
            bars.append(np.array([t0 * e2 + me * e1, t0 * e2 + (1 - me) * e1, t1 * e2 + (1 - me) * e1, t1 * e2 + me * e1]))
    out = []
    ox, oy = h["origin"]
    for j in range(-1, 6):
        for i in range(-1, 14):
            for dx, dy in ((0, 0), (ax / 2, ay / 2)):
                c = np.array([ox + i * ax + dx, oy + j * ay + dy])
                for b in bars:
                    P = b + c
                    out.append(P)
    return out


_BANDS = [(-99, 45, 1.0), (45, 75, 0.85), (75, 100, 0.69), (100, 165, 0.42), (165, 235, 0.27), (235, 262, 0.15)]


def _band_piece(i):
    y0, y1, op = _BANDS[i]

    @el(f"071h{i}", f"Olive striped cubes, step {i + 1}", TX, "panel", role="#31351f", mirror=False, z=2, opacity=op)
    def _(k):
        for P in _cube_bars():
            cy = P[:, 1].mean()
            if y0 <= cy < y1 and P[:, 0].max() > -2 and P[:, 0].min() < _W + 2:
                k.poly(_u(P))


for _i in range(len(_BANDS)):
    _band_piece(_i)


# ───────── texture: my own camo, smoke and outlines ─────────

def _field(seed, scale, angle, stretch, n=(1250, 1000)):
    """Smooth anisotropic noise over the panel (0.1-unit grid), unit variance."""
    r = np.random.default_rng(seed)
    w = r.standard_normal(n)
    fy = np.fft.fftfreq(n[0])[:, None] * n[0] / 125
    fx = np.fft.fftfreq(n[1])[None, :] * n[1] / 100
    a = np.radians(angle)
    u = fx * np.cos(a) + fy * np.sin(a)
    v = -fx * np.sin(a) + fy * np.cos(a)
    H = np.exp(-((u * scale * stretch) ** 2 + (v * scale) ** 2))
    f = np.real(np.fft.ifft2(np.fft.fft2(w) * H))
    return f / f.std()


def _density(key, sigma=1.0):
    from scipy.ndimage import gaussian_filter, zoom
    D = gaussian_filter(np.asarray(_D["dens"][key], float), sigma, mode="nearest")
    return zoom(D, (1250 / D.shape[0], 1000 / D.shape[1]), order=1)


def _rings(mask, tol, min_area):
    """Outer and hole outlines of a mask on the 0.1-unit grid, simplified to straight-sided polygons (units)."""
    cs, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    out = []
    for c in cs:
        if cv2.contourArea(c) < min_area * 100:
            continue
        a = _rdp(c.astype(np.float32), tol * 10, True)[:, 0, :]
        if len(a) >= 3:
            out.append((a + 0.5) / 10.0)
    return out


def _smooth_mask(f, t):
    """f > t, made from a smooth field (no single-pixel specks)."""
    m = (f > t).astype(np.uint8)
    return cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))


_OUT_CACHE = {}


def _outline_polys():
    """My own camo blobs: fractal noise (three octaves, 1.8 / 0.9 / 0.45 units, blobs over 16 square units left out, stretched 2x along 12 deg, and
    2.4x along 55 deg in the lower left, where the reference's outlines run steeper) cut at 0.35 sd; each blob is
    kept with probability (density / 0.022) ** 1.1 from the reference's measured outline density at its centre
    (seeded), then outlined as a straight-sided polygon (simplified to 0.16 units)."""
    if "p" in _OUT_CACHE:
        return _OUT_CACHE["p"]
    yy, xx = np.mgrid[0:1250, 0:1000] / 10.0

    def fb(seed, a, st):
        return sum(w * _field(seed + i * 11, 1.8 / 2 ** i, a, st) for i, w in enumerate((1, 0.45, 0.15)))
    wl = np.clip((48 - xx) / 12, 0, 1) * np.clip((yy - 85) / 12, 0, 1)
    f = fb(7101, 12, 2.0) * (1 - wl) + fb(7102, 55, 2.4) * wl
    f /= f.std()
    D = _density("outline") * np.clip((yy - 42) / 4, 0, 1)  # none in the cube field
    m = _smooth_mask(f, 0.35)
    n, lab, stt, cen = cv2.connectedComponentsWithStats(m, 8)
    rng = np.random.default_rng(7106)
    keep = np.zeros(n, bool)
    for i in range(1, n):
        cx, cy = cen[i]
        keep[i] = rng.random() < np.clip(D[int(cy), int(cx)] / 0.022, 0, 1) ** 1.1 and stt[i, 4] < 1600
    P = _rings(keep[lab].astype(np.uint8), 0.16, 0.4)
    _OUT_CACHE["p"] = P
    return P


_OW = 0.22  # outline width, units (drawn at 75 % opacity: the reference outlines are dimmer than the speed lines)


def _offset_closed(P, d, lim=3.0):
    """Closed polygon P offset by d along its left normals, mitred joins (mitre clamped to lim * |d|)."""
    a = P - np.roll(P, 1, 0)
    b = np.roll(P, -1, 0) - P
    a /= np.hypot(*a.T)[:, None]
    b /= np.hypot(*b.T)[:, None]
    na = np.c_[-a[:, 1], a[:, 0]]
    nb = np.c_[-b[:, 1], b[:, 0]]
    m = na + nb
    L = np.hypot(*m.T)
    m = np.where(L[:, None] > 1e-9, m / np.maximum(L, 1e-9)[:, None], nb)
    c = np.clip(np.sum(m * nb, 1), 1 / lim, 1)
    return P + m * (d / c)[:, None]


def _simple(P):
    n = len(P)
    for i in range(n):
        p, q = P[i], P[(i + 1) % n]
        for j in range(i + 2, n):
            if i == 0 and j == n - 1:
                continue
            r, s = P[j], P[(j + 1) % n]
            d1 = np.cross(q - p, r - p); d2 = np.cross(q - p, s - p)
            d3 = np.cross(s - r, p - r); d4 = np.cross(s - r, q - r)
            if d1 * d2 < 0 and d3 * d4 < 0:
                return False
    return True


def _ring_band(P, w):
    """An even band w wide centred on the closed polygon P, as ONE polygon: the outer offset, a slit to the inner
    offset (opposite winding) and back, so the fill is exactly the band with mitred corners. Falls back to one
    mitred quad per side where the inner offset would fold over itself (very thin spikes)."""
    P = np.asarray(P, float)
    if _area71(P) < 0:
        P = P[::-1]
    O = _offset_closed(P, -w / 2)
    I = _offset_closed(P, w / 2)
    if abs(_area71(O)) < abs(_area71(I)):
        O, I = I, O
    if _simple(I) and _simple(O) and np.sign(_area71(I)) == np.sign(_area71(P)) and abs(_area71(I)) > 1e-3:
        return [np.vstack([O, O[:1], I[:1], I[1:][::-1], I[:1]])]
    n = len(P)
    return [np.array([O[i], O[(i + 1) % n], I[(i + 1) % n], I[i]]) for i in range(n)]


def _area71(V):
    return 0.5 * np.sum(V[:, 0] * np.roll(V[:, 1], -1) - np.roll(V[:, 0], -1) * V[:, 1])


@el("071d", "Green camo outlines", TX, "panel", role="b", mirror=False, z=4, opacity=0.75)
def _(k):
    for P in _outline_polys():
        # a blob whose inner edge would fold over itself is simplified further (0.3, then 0.4 units) first; if that fails it is drawn side by side
        for tol in (0, 0.3, 0.4):
            Q = P if tol == 0 else _rdp(P.astype(np.float32), tol, True)[:, 0, :].astype(float)
            B = _ring_band(Q, _OW) if len(Q) >= 3 else []
            if len(B) == 1:
                break
        for R in B:
            k.poly(R)


@el("071k", "Black smoke", TX, "panel", role="#020302", mirror=False, z=1)
def _(k):
    """My own smoke: noise (4 units, stretched along 70 deg, plus a 1.6-unit detail) cut so that its area follows
    the reference's measured black fraction (5-unit cells, nothing above y 42 where the dark is the cube gaps)."""
    from scipy.ndimage import gaussian_filter
    from scipy.stats import norm
    f = _field(7103, 4.0, 70, 1.6) + 0.35 * _field(7104, 1.6, 30, 1.0)
    f /= f.std()
    yy = np.mgrid[0:1250, 0:1000][0] / 10.0
    K = _density("black", 1.2) * np.clip((yy - 42) / 6, 0, 1)
    t = norm.ppf(1 - np.maximum(np.clip((K - 0.2) / 0.5, 0, 0.9), 1e-4))
    m = _smooth_mask(f, t)
    n, lab, st, _ = cv2.connectedComponentsWithStats(m, 8)
    m = (st[:, 4] >= 600)[lab] & (lab > 0)  # no specks under 6 square units
    g = gaussian_filter(m.astype(float), 6) - 0.5
    n, lab, st, _ = cv2.connectedComponentsWithStats((g > 0).astype(np.uint8), 8)
    g = np.where(((st[:, 4] >= 400)[lab]) & (lab > 0), g, np.minimum(g, -0.5))
    k.field(_to_ink(k, g))


def _to_ink(k, g):
    """The panel field g (0.1-unit grid, positive inside) resampled onto the Ink's pixels, anti-aliased."""
    from scipy.ndimage import map_coordinates
    ys, xs = np.mgrid[0:k.h, 0:k.w].astype(float)
    U = (xs - k.m) / k.k * 10 - 0.5
    V = (ys - k.m) / k.k * 10 - 0.5
    G = map_coordinates(g, [V, U], order=1, mode="nearest")
    return cover(G)


# camo ground: my own two-octave periodic noise (60-unit repeat, about 10-unit patches), cut so the ground shows
# the reference's measured shares: black 22 %, base 29 %, grey 38 %, light grey 15 % (grey f > -0.39, i.e. 65 %;
# light f > 1.15, 12 %, of the same field; black f' > 0.92, 18 %, of another). Drawn as whole-panel pieces rather
# than texture tiles, so no tile seams cross the panel.
def _camo_field(seed, t):
    n = 700
    f = noise(n, 6, seed) + noise(n, 18, seed + 1) * 0.05
    f = f / f.std()
    g = f - t
    # no specks: islands (and pin holes) under 300 px (0.6 square units) are dropped; labelled on a 3 x 3 wrap
    for sgn in (1, -1):
        big = np.tile((sgn * g > 0).astype(np.uint8), (3, 3))
        _, lab, st, _ = cv2.connectedComponentsWithStats(big, 4)
        small = ((st[:, 4] < 300)[lab] & (lab > 0))[n:2 * n, n:2 * n]
        g = np.where(small, -sgn * 0.05, g)
    return g


def _camo_piece(k, seed, t):
    from scipy.ndimage import map_coordinates
    g = _camo_field(seed, t)
    n = g.shape[0]
    ys, xs = np.mgrid[0:k.h, 0:k.w].astype(float)
    X = (xs - k.m + 0.5) / k.k
    Y = (ys - k.m + 0.5) / k.k
    U = ((X - 50) / 60 % 1) * n - 0.5
    V = ((Y - 62.5) / 60 % 1) * n - 0.5
    k.field(cover(map_coordinates(g, [V, U], order=1, mode="grid-wrap")))


@el("071m", "Grey camo ground", TX, "panel", role="#171816", mirror=False, z=-3)
def _(k):
    _camo_piece(k, 7120, -0.39)


@el("071n", "Light grey camo", TX, "panel", role="#20211f", mirror=False, z=-2)
def _(k):
    _camo_piece(k, 7120, 1.15)


@el("071o", "Black camo", TX, "panel", role="#020302", mirror=False, z=-1)
def _(k):
    _camo_piece(k, 7110, 0.92)
