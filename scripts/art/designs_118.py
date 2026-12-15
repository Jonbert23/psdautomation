"""Design 118: charcoal jersey with fire-gradient shard flames over dark grey shards, a V of arrow-mark streams,
a honeycomb glow at the top and swelling pinstripes.

Reference 202_1004795366875985298.jpg (436 x 626 px), mirrored about x 217.5 px (flip difference of the flame
mask). The "W" crest, "LOGO CLUB" and "SPONSOR" are masked out before measuring (shapes under SPONSOR continued
column by column). Panel units: x*100/436, y*125/626. Scratch: scratchpad d118/ (spec.json, prep.py, chd.py).
  colours   base #121212 with dark pinstripes #050505; shards #262626; light shards #4a4a4a; fire ramp of 12
            measured colours from #db1316 (red) to #e39816 (amber) (median colour per hue band of the flames)
  shapes    checks/fit_shapes_d118.py (a copy adding a morphological opening, so hex lines of the same grey are not
            taken for shards, and a "joined, eroded" membership): flames: 8 regions, smooth Bezier sides with every
            turn over 25 deg kept as a sharp corner; dark body: shards and flames fitted as ONE silhouette (flames
            shrunk 3 px, the shard grey run 3 px under them) so no black seam or grey fringe shows at flame edges;
            light shards: straight-sided fit. Worst fit 0.60 px. Sides on the panel border run on past it. The W
            crest area was filled from the mirrored side before fitting (only where that side is not lettering).
            Under SPONSOR the inner orange stroke runs straight on to the centre-line tip measured below the box
            (stroke centre (47.7, 59.3)..(49.5, 61.7) units, tip (50, 62.3)) and the emblem's dark body with it.
  fire      each flame's hue measured as a plane over the shape (least squares); long flames whose hue does not
            run one way (rms > 2) are measured in slabs 10 units tall (0.1 overlap). Each piece is cut into
            straight bands across its gradient at the 12 ramp steps, each band its measured colour
  stripes   TEXTURE (own tile): dark lines every 8.95 px (2.05 units), widths swelling 1.8 -> 7.2 px over a
            89.5 px (20.53 units) repeat, widest pair either side of the centre line (column profile of the base)
  hexagons  TEXTURE (own tile): pointy-top outlines, 16.78 px across, rows 14.49 px (autocorrelation, sub-pixel),
            a cell centred on the centre line at y 2.4 px; lines 1.3 px; strongest at y 25 units, fading out by
            y 71 (95th-percentile brightness of the mesh by height)
  arrows    TEXTURE (own marks): small notched arrowheads on three measured lattices (streams): shoulder arms
            (2.65, 5.78) x (-9.25, 5.25) px, the central V (2.60, 5.74) x (-10.35, 4.02), the side block
            (2.90, 6.45) x (-10.20, 5.85); drawn where the reference's smoothed arrow density shows (blob mask,
            sigma 5 px, > 0.035), bright #7c7c7c or dim #4c4c4c from the smoothed mark brightness
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import TX, T, pat

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d118.json")) as _f:
    _D = json.load(_f)

_C118 = ["#121212", "#e56c0c", "#262626", "#ffffff"]
_SX, _SY = 100 / 436, 125 / 626


def _past_border(P, band=1.0):
    """Drop what lies within `band` units of the left, top and bottom edges (the fit closes shapes there with
    rounded corners), run each remaining edge straight on along its end tangent past the panel edge, and join
    outside the panel (through the panel corner when two different edges are met)."""
    P = np.asarray(P, float)
    near = (P[:, 0] < band) | (P[:, 1] < band) | (P[:, 1] > 125 - band)
    if not near.any():
        return P
    r = int(np.argmax(near))
    P, near = np.roll(P, -r, 0), np.roll(near, -r)
    runs, cur = [], []
    for p, nb in zip(P, near):
        if nb:
            if len(cur) > 2:
                runs.append(np.array(cur))
            cur = []
        else:
            cur.append(p)
    if len(cur) > 2:
        runs.append(np.array(cur))
    if not runs:
        return P

    def ray(p, d):
        ts = []
        if d[0] < -1e-9:
            ts.append(((-1 - p[0]) / d[0], "l"))
        if d[1] < -1e-9:
            ts.append(((-1 - p[1]) / d[1], "t"))
        if d[1] > 1e-9:
            ts.append(((126 - p[1]) / d[1], "b"))
        if not ts:
            return p, "x"
        t, side = min(ts)
        return p + d * t, side

    def tangent(R, at_end):
        Q = R[::-1] if at_end else R
        L = np.r_[0, np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]
        j = min(int(np.searchsorted(L, 1.0)), len(Q) - 1)
        d = Q[0] - Q[j]
        return d / (np.hypot(*d) + 1e-12)

    corner = {("l", "b"): [-1, 126], ("b", "l"): [-1, 126], ("l", "t"): [-1, -1], ("t", "l"): [-1, -1]}
    out, ends = [], []
    for R in runs:
        a, sa = ray(R[0], tangent(R, False))
        b, sb = ray(R[-1], tangent(R, True))
        ends.append((sa, sb))
        out.append(np.vstack([a, R, b]))
    res = []
    for i, seg in enumerate(out):
        res.append(seg)
        key = (ends[i][1], ends[(i + 1) % len(out)][0])
        if key in corner:
            res.append(np.array([corner[key]], float))
    return np.vstack(res)


# ───────── textures ─────────
@pat("d118-swell-stripes", "Swelling dark pinstripes", TX, "pinstripes vertical lines swell stripes esports", scale=0.2053)
def _():
    """Ten vertical lines per tile (8.95 px apart), centred 0.05 tile from the tile edge so the widest pair sits
    either side of the panel's centre line; widths 1.8 -> 7.2 px by a raised cosine of the distance to it."""
    k = T()
    for i in range(10):
        x = 5.0 + 10.0 * i
        d = min(x, 100 - x) / 100 * 89.5
        w = (1.8 + 5.4 * (1 + np.cos(2 * np.pi * d / 89.5)) / 2) * 100 / 89.5
        k.poly([[x - w / 2, -1], [x + w / 2, -1], [x + w / 2, 101], [x - w / 2, 101]])
    return k


_HS = 0.1156


@pat("d118-hex", "Honeycomb outlines, pointy top", TX, "honeycomb hex hexagon mesh esports lines", scale=_HS)
def _():
    """3 cells across and 4 rows per tile (pitch 33.33, rows 25 tile units; 11.546 x 11.573 units measured);
    row A centred at x 0 and y 13.5, row B half a cell over. Lines 2.4 tile units (1.3 px). Each cell owns its two
    upper slants and its left side, run on 0.3 w past their ends so the joints close."""
    k = T()
    pitch, row, w = 100 / 3, 25.0, 2.4
    ry = row / 1.5
    hx = pitch / 2
    e = 0.3 * w
    for j in range(4):
        for i in range(3):
            cx, cy = i * pitch + (j % 2) * hx, 13.5 + j * row
            top = np.array([cx, cy - ry])
            ul, ur = np.array([cx - hx, cy - ry / 2]), np.array([cx + hx, cy - ry / 2])
            ll = np.array([cx - hx, cy + ry / 2])
            for p, q in ((ul, top), (top, ur), (ul, ll)):
                d = (q - p) / np.linalg.norm(q - p)
                n = np.array([-d[1], d[0]]) * w / 2
                a0, b0 = p - d * e, q + d * e
                k.poly([a0 + n, b0 + n, b0 - n, a0 - n])
    return k


# ───────── shards ─────────
@el(118, "Charcoal fire shards with arrow streams", SK, "panel", colors=_C118, role="b", mirror=True, z=3,
    texture=[["es-tx-d118-swell-stripes", 0.2053, 1.0, "#050505"],
             ["es-tx-d118-hex", _HS, 1.0, "#4e4e4e", 25.0, 4]])
def _(k):
    for P in _D["dark"]:
        k.poly(_past_border(P))


@el("118m", "Light grey shard inlays", SK, "panel", role="#4a4a4a", mirror=True, z=4)
def _(k):
    for P in _D["mid"]:
        k.poly(_past_border(P))


# ───────── fire: each flame cut into straight bands across its measured hue gradient ─────────
def _half_clip(P, n, c):
    """The parts of simple polygon P where n.x >= c, as separate polygons: the boundary inside the half-plane is
    cut where it crosses the line, and the cut ends are joined pairwise along the line (no zero-width bridges
    between separate parts, which would open into slivers when the outline is fitted)."""
    P = np.asarray(P, float)
    f = P @ n - c
    f[np.abs(f) < 1e-9] = 1e-9
    if (f > 0).all():
        return [P]
    if (f < 0).all():
        return []
    d = np.array([-n[1], n[0]])
    m = len(P)
    r = int(np.argmax(f < 0))  # start outside
    P, f = np.roll(P, -r, 0), np.roll(f, -r)
    chains, cur = [], None
    for i in range(m):
        p, q, fp, fq = P[i], P[(i + 1) % m], f[i], f[(i + 1) % m]
        if fp < 0 <= fq:  # entering
            cur = [p + (q - p) * fp / (fp - fq)]
            cur.append(q)
        elif fp >= 0 and fq >= 0:
            cur.append(q)
        elif fp >= 0 > fq:  # leaving
            cur.append(p + (q - p) * fp / (fp - fq))
            chains.append(np.array(cur))
            cur = None
    # crossing points along the line: inside intervals pair them up in sorted order
    pts = []
    for k, C in enumerate(chains):
        pts.append((C[0] @ d, k, "in"))
        pts.append((C[-1] @ d, k, "out"))
    pts.sort()
    partner = {}
    for j in range(0, len(pts) - 1, 2):
        a, b = pts[j], pts[j + 1]
        partner[(a[1], a[2])] = b
        partner[(b[1], b[2])] = a
    out, used = [], set()
    for k0 in range(len(chains)):
        if k0 in used:
            continue
        ring, k = [], k0
        while k not in used:
            used.add(k)
            ring.append(chains[k])
            nxt = partner.get((k, "out"))
            if nxt is None or nxt[2] != "in":
                break
            k = nxt[1]
        R = np.vstack(ring)
        if len(R) >= 3:
            out.append(R)
    return out


_RAMP = _D["ramp"]
_FLAMES = [(np.array(F["poly"], float), np.array(F["grad"], float)) for F in _D["flame"]]  # border already pushed out


def _band(i):
    """All flame parts whose hue falls in ramp step i (the first and last steps run on to the ends); each band
    reaches 0.08 units into the next step so neighbours overlap instead of leaving a seam."""
    E = _RAMP["edges"]
    out = []
    for P, (c0, cx, cy) in _FLAMES:
        g = np.hypot(cx, cy)
        Q = P
        if g < 1e-6:
            h = c0
            inside = (i == 0 or h >= E[i]) and (i == len(E) - 2 or h < E[i + 1])
            if inside:
                out.append(Q)
            continue
        n = np.array([cx, cy]) / g
        parts = [Q]
        if i > 0:
            parts = [r for q in parts for r in _half_clip(q, n, (E[i] - c0) / g - 0.08)]
        if i < len(E) - 2:
            parts = [r for q in parts for r in _half_clip(q, -n, -(E[i + 1] - c0) / g - 0.08)]
        out += [q for q in parts if len(q) >= 3]
    return out


def _fire_piece(i):
    @el(f"118f{i:x}", f"Fire band {i + 1}", SK, "panel", role=_RAMP["colors"][i], mirror=True, z=5 + i)
    def _(k):
        for Q in _band(i):
            k.poly(Q)


for _i in range(len(_RAMP["colors"])):
    _fire_piece(_i)


# ───────── arrow-mark streams (my own marks on the measured lattices) ─────────
_DIRS = [np.array([2.65, 5.78]), np.array([2.60, 5.74]), np.array([2.90, 6.45])]  # stream step, px


def _arrow(site):
    x, y, _lvl, b = site
    f = np.array([0.15, -1.0]) / np.hypot(0.15, 1.0)  # marks point up, a little to the right (as measured)
    s = np.array([-f[1], f[0]])
    loc = [(2.3, 0), (-2.0, 2.6), (-0.9, 0), (-2.0, -2.6)]  # tip, wing, notch, wing (px, along f / s)
    return np.array([[x, y] + (a * f + c * s) * [_SX, _SY] for a, c in loc])


@el("118a", "Dim arrow streams", TX, "panel", role="#4c4c4c", mirror=True, z=1)
def _(k):
    for s in _D["chev"]:
        if s[2] == 0:
            k.poly(_arrow(s))


@el("118b", "Bright arrow streams", TX, "panel", role="#7c7c7c", mirror=True, z=2)
def _(k):
    for s in _D["chev"]:
        if s[2] == 1:
            k.poly(_arrow(s))
