"""Design 87: black chest panel with a raking yoke band, needle blades and grey V on a white honeycomb shirt
(reference "esport template/images/135_1099933909018620603.jpg", 436 x 626 px). Left out: the crest, "LOGO CLUB"
and "SPONSOR" (the shapes are continued under them).

Asymmetric above y 212 px (the yoke band, the left needle blades, the right streak); below it the reference is
mirror-symmetric about x 217.5 px (column c <-> 435 - c: 0-4 px mismatch per row, all hex-line noise), so the lower
body was measured on the averaged halves and its vertices are exact mirror pairs.
Measured in scratchpad d087/ (clean.py: hex lines and logos removed; fields.py: per-colour membership fields with
the 50% edge at the true mid-level between neighbouring colours; refine.py/polys.py/final.py: every side a
least-squares line through its sub-pixel edge crossings, rms 0.02-0.18 px; corners where neighbouring lines meet).
Pixel-centre coordinates (ref_data/d087.json); panel units = (x + .5) 100/436, (y + .5) 125/626.
  colours   white #ffffff, black #000000, band strips #2e2e2e, wings #474747, V #636363 (flat medians)
  black     the chest panel + yoke band + lower-left needle (one outline, 23 sides), the upper-left needle blade,
            the right streak (needle tip at 185.0, 145.0)
  strips    upper-left: inset along the band's edge, tapering to a point at (385.6, 146.7);
            right: from the side edge down the band's right end, then a needle along its lower edge ending at x 299
            (the measured upper/lower edge lines are 2.4 px apart there; the needle closes on their middle)
  wings     grey side wings (spike, notch, bar to the side edge), mirrored; V: two arms meeting at (217.5, 619.2)
  honeycomb pointy-top cells, pitch 16.832 px, rows 14.559 px (model fit, corr 0.83 / 0.95), lines 1.2 px.
            On the white: cells centred on the axis, a row centre at y 24.10; line darkness a triangle, nothing at
            y 15, strongest at y 145 (level 189), nothing again at y 275 -> the texture's fade band.
            On the black: a second lattice, cells centred on the axis, a row centre at y 7.19; line level a triangle
            peaking at y 313 (~#3a3a3a) and gone 187 px above and below -> drawn as line pieces clipped to the
            chest panel, one opacity step per 0.08 of the fade.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import TX, T, pat

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d087.json")) as _f:
    _D87 = json.load(_f)

_C87 = ["#ffffff", "#000000", "#636363", "#ffffff"]
_SX, _SY = 100 / 436, 125 / 626


def _p(P):
    P = np.asarray(P, float).reshape(-1, 2)
    return np.c_[(P[:, 0] + 0.5) * _SX, (P[:, 1] + 0.5) * _SY]


# ───────── honeycomb geometry (panel units) ─────────
_HX = _D87["hex"]
_PU = _HX["p"] * _SX                    # 3.861 units across a cell
_HU = _HX["h"] * _SY                    # 2.907 units a row
_A = (_HX["p"] / np.sqrt(3)) * (_HX["h"] / (1.5 * _HX["p"] / np.sqrt(3))) * _SY  # tip to centre: 2/3 of a row
_B = _A / 2
_LW = 0.26                              # line width (1.2 px)


def _cell_edges(cx, cy, p, A, B):
    """The three edges a pointy-top cell owns: its two upper slants and its left side."""
    t, ur, ul, ll = (cx, cy - A), (cx + p / 2, cy - B), (cx - p / 2, cy - B), (cx - p / 2, cy + B)
    return [(ul, t), (t, ur), (ll, ul)]


def _band(p, q, w):
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = (q - p) / np.linalg.norm(q - p)
    n = np.array([-d[1], d[0]]) * w / 2
    a, b = p - d * 0.3 * w, q + d * 0.3 * w
    return np.array([a + n, b + n, b - n, a - n])


# white honeycomb: a seamless tile, 6 cells across and 8 rows down (23.164 x 23.258 units, drawn as one square)
_TILE = (6 * _PU + 8 * _HU) / 2
_WBAND = (_HX["white_peak_y"] + 0.5) * _SY
_WN = _HX["white_half"] * _SY / _TILE
_WOY = _WBAND - _WN * _TILE / 2         # where the app starts the tiles (tile origin y; x 0 on the centre seam)


@pat("d087-hex", "Honeycomb outlines (design 87)", TX, "honeycomb hex hexagon mesh lines esports", scale=_TILE / 100)
def _():
    k = T()
    pt, ht = 100 / 6, 100 / 8
    At = _A / _HU * ht
    yc = (_HX["white_cy"] + 0.5) * _SY             # an unshifted row's centre (cells on the seam), panel units
    oy = ((yc - _WOY) / _TILE * 100) % (2 * ht)
    w = _LW / _TILE * 100
    for r in range(-1, 9):
        cy = oy + r * ht
        for i in range(-1, 7):
            cx = i * pt + (r % 2) * pt / 2
            if not (0 <= cx < 100 and 0 <= cy < 100):
                continue
            for p, q in _cell_edges(cx, cy, pt, At, At / 2):
                k.poly(_band(p, q, w))
    return k


# ───────── shapes ─────────
_BODY = _p(_D87["body"])


@el(87, "Black chest panel with grey V on white honeycomb", PA, "panel", colors=_C87, role="a", mirror=False, z=2,
    texture=["es-tx-d087-hex", round(_TILE / 100, 5), 1.0, _HX["white_ink"], round(_WBAND, 3), round(_WN, 4)])
def _(k):
    k.poly(_BODY)
    k.poly(_p(_D87["blade"]))
    k.poly(_p(_D87["streak"]))


@el("087b", "Dark grey strips along the yoke band", BL, "panel", role="#2e2e2e", mirror=False, z=4)
def _(k):
    k.poly(_p(_D87["strip1"]))
    k.poly(_p(_D87["strip2"]))


@el("087c", "Grey side wings", BL, "panel", role="#474747", mirror=True, z=5)
def _(k):
    k.poly(_p(_D87["wing"]))


@el("087d", "Grey V", BL, "panel", role="b", mirror=False, z=5)
def _(k):
    k.poly(_p(_D87["vee"]))


# ───────── honeycomb on the black: line pieces clipped to the chest panel, faded in opacity steps ─────────
def _clip(subject, clip):
    """Sutherland-Hodgman: a polygon clipped by a convex polygon (both convex here, so the result is exact)."""
    clip = np.asarray(clip, float)
    if 0.5 * np.sum(clip[:, 0] * np.roll(clip[:, 1], -1) - np.roll(clip[:, 0], -1) * clip[:, 1]) < 0:
        clip = clip[::-1]
    out = [np.asarray(p, float) for p in subject]
    for i in range(len(clip)):
        a, b = clip[i], clip[(i + 1) % len(clip)]
        inside = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0  # noqa: E731
        src, out = out, []
        if not src:
            break
        for j in range(len(src)):
            p, q = src[j - 1], src[j]
            ip, iq = inside(p), inside(q)
            if iq:
                if not ip:
                    out.append(_cross(p, q, a, b))
                out.append(q)
            elif ip:
                out.append(_cross(p, q, a, b))
    return np.array(out)


def _cross(p, q, a, b):
    d, e = q - p, b - a
    t = ((a[0] - p[0]) * e[1] - (a[1] - p[1]) * e[0]) / (d[0] * e[1] - d[1] * e[0])
    return p + t * d


def _area(P):
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


def _convex_parts(P):
    """Ear-clipping triangulation, then neighbouring pieces merged while they stay convex (Hertel-Mehlhorn)."""
    P = [np.asarray(p, float) for p in (P if _area(np.asarray(P)) > 0 else P[::-1])]
    cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])  # noqa: E731
    idx, tris = list(range(len(P))), []
    while len(idx) > 3:
        for k in range(len(idx)):
            i0, i1, i2 = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]
            a, b, c = P[i0], P[i1], P[i2]
            if cr(a, b, c) <= 1e-12:
                continue
            if any(cr(a, b, P[j]) >= 0 and cr(b, c, P[j]) >= 0 and cr(c, a, P[j]) >= 0 for j in idx if j not in (i0, i1, i2)):
                continue
            tris.append([i0, i1, i2])
            idx.pop(k)
            break
    tris.append(idx)
    parts = [t[:] for t in tris]

    def convex(r):
        return all(cr(P[r[k - 2]], P[r[k - 1]], P[r[k]]) >= -1e-12 for k in range(len(r)))
    merged = True
    while merged:
        merged = False
        for i in range(len(parts)):
            for j in range(i + 1, len(parts)):
                a, b = parts[i], parts[j]
                for u in range(len(a)):
                    e0, e1 = a[u], a[(u + 1) % len(a)]
                    if e1 in b and b[(b.index(e1) + 1) % len(b)] == e0:
                        v = b.index(e1)
                        r = a[:u + 1] + [b[(v + 1 + t) % len(b)] for t in range(1, len(b) - 1)] + a[u + 1:]
                        if convex(r):
                            parts[i] = r
                            parts.pop(j)
                            merged = True
                        break
                if merged:
                    break
            if merged:
                break
    return [np.array([P[i] for i in r]) for r in parts]


def _black_hex():
    """{opacity: [polygons]} for the chest panel's honeycomb lines: each line band cut exactly to the convex parts
    of the chest outline (the lower-left needle is left plain, as in the reference). Opacity follows the measured
    triangle fade at each edge's middle, in steps of 0.08."""
    B = np.asarray(_D87["body"], float)
    region = _p(np.vstack([B[:7], B[9:]]))   # the outline with the needle (vertices 7, 8) cut off
    parts = _convex_parts(region)
    yc0 = (_HX["black_cy"] + 0.5) * _SY
    peak, half = (_HX["black_peak_y"] + 0.5) * _SY, _HX["black_half"] * _SY
    x0, y0 = region.min(0)
    x1, y1 = region.max(0)
    boxes = [(Q.min(0), Q.max(0)) for Q in parts]
    groups = {}
    for r in range(int((peak - half - yc0) / _HU) - 2, int((peak + half - yc0) / _HU) + 3):
        cy = yc0 + r * _HU
        for i in range(-16, 17):
            cx = 50 + i * _PU + (r % 2) * _PU / 2
            if not (x0 - _PU < cx < x1 + _PU):
                continue
            for p, q in _cell_edges(cx, cy, _PU, _A, _B):
                op = round(round((1 - abs((p[1] + q[1]) / 2 - peak) / half) / 0.08) * 0.08, 2)
                if op <= 0:
                    continue
                Q = _band(p, q, _LW)
                lo, hi = Q.min(0), Q.max(0)
                for C, (blo, bhi) in zip(parts, boxes):
                    if (hi < blo).any() or (lo > bhi).any():
                        continue
                    R = _clip(Q, C)
                    if len(R) >= 3 and abs(_area(R)) > 1e-4:
                        groups.setdefault(min(op, 1.0), []).append(R)
    return groups


_BH = _black_hex()
for _i, _op in enumerate(sorted(_BH)):
    def _mk(polys):
        def _(k):
            for P in polys:
                k.poly(P)
        return _
    el(f"087h{_i:02d}", f"Honeycomb lines on the chest, fade step {_i + 1}", TX, "panel", role=_HX["black_ink"],
       mirror=False, z=3, opacity=_op)(_mk(_BH[_op]))
