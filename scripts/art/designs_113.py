"""Design 113: grey side panels cut by white and red blades around a black hexagon body with grey scratches.

Reference 187_658651514289303755.jpg (884 x 1201 px), mirrored about the centre. Measured on the reference's pixels,
in panel units (x*100/W, y*125/H); the 1-2 px mock-up frame at the image edges and the "BACKGROUND" box are not
measured (shapes are continued under the box from their own fitted sides).
  colours   black body #1d191a, grey #bababa, red #fe000a, white #ffffff, hex lines #2a2627, scratches #383132
  shapes    every edge is straight: fit_shapes (copy checks/fit_shapes_d113.py: line tolerance 1.3 px, no curves) on a
            linear colour-distance membership (0.5 = half coverage, so edges are unbiased); corners are where the
            fitted lines meet. Needle tips are placed where the measured width (coverage summed across the needle)
            runs out, by a straight-line fit of width against length (scratchpad d113/needle.py). The grey needle
            and the grey chevron's tip, hidden under the box, are where their fitted sides meet. Numbers in
            ref_data/d113.json.
  hexagons  pointy-top cells, 29.96 px across, rows 25.92 px apart (lattice fold of the body), = 3.389 x 2.698 units;
            lines 1.5 px (0.17 units); a cell centred at (49.71, 59.45). Tile: 8 cells across, 10 rows (0.5% taller).
  scratches TEXTURE: my own seeded scratches, long hairlines, short nicks and speck clusters, weighted down the panel
            like the reference's (dense at the top and across the chest, sparse at the hem); not the reference's marks.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import NA, TX, T, pat

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d113.json")) as _f:
    _D = json.load(_f)

_C113 = ["#1d191a", "#fe000a", "#bababa", "#ffffff"]
_HS = 0.27113  # hex tile scale: panel units per tile unit


# ───────── hexagon lattice tile ─────────
@pat("d113-hex", "Squat honeycomb lines", TX, "honeycomb hex hexagon mesh esports lines", scale=_HS)
def _():
    """Pointy-top hexagon outlines, 8 cells across and 10 rows down the tile (pitch 12.5, row 10 tile units, so the
    cells are 1.25 x 1.333 tall/wide as measured); lines 0.627 tile units (0.17 panel units). Each cell owns its two
    upper slants and its left side, drawn as even bands run on 0.3 w past their ends so joints close."""
    k = T()
    pitch, row, w = 12.5, 10.0, 0.627
    ry = row / 1.5           # centre to top vertex
    hx = pitch / 2
    ox, oy = -1.07, 8.76     # a cell centre, measured
    e = 0.3 * w
    for j in range(10):
        for i in range(8):
            cx, cy = ox + i * pitch + (j % 2) * hx, oy + j * row
            top = np.array([cx, cy - ry])
            ul, ur = np.array([cx - hx, cy - ry / 2]), np.array([cx + hx, cy - ry / 2])
            ll = np.array([cx - hx, cy + ry / 2])
            for p, q in ((ul, top), (top, ur), (ul, ll)):
                d = (q - p) / np.linalg.norm(q - p)
                n = np.array([-d[1], d[0]]) * w / 2
                a0, b0 = p - d * e, q + d * e
                k.poly([a0 + n, b0 + n, b0 - n, a0 - n])
    return k


# ───────── fitted shapes ─────────
@el(113, "Black hex body with red and white blades", BL, "panel", colors=_C113, role="a", mirror=True, z=4,
    texture=["es-tx-d113-hex", _HS, 1.0, "#2a2627"])
def _(k):
    k.poly(_D["red_panel"])
    k.poly(_D["red_needle"])


@el("113b", "Grey side panels and chevron", PA, "panel", role="b", mirror=True, z=3)
def _(k):
    for n in ("grey_top", "grey_panel", "grey_band"):
        k.poly(_D[n])


@el("113c", "White blades", BL, "panel", role="l", mirror=True, z=5)
def _(k):
    for n in ("white_needle", "white_chevron", "white_blade"):
        k.poly(_D[n])


# ───────── scratches: my own, seeded ─────────
_YW = np.array([5.1, 2.2, 3.3, 3.6, 4.8, 8.8, 8.6, 5.0, 4.9, 2.1, 1.2, 1.2])  # relative density per 10.4-unit band


def _ys(r, n):
    band = r.choice(len(_YW), n, p=_YW / _YW.sum())
    return (band + r.random(n)) * 125 / len(_YW)


def _hair(k, P0, ang, L, w, bend, n=24):
    """A tapered scratch: thickest a third along, pointed at both ends, bowed by `bend` units."""
    t = np.linspace(0, 1, n)
    d = np.array([np.cos(ang), np.sin(ang)])
    nv = np.array([-d[1], d[0]])
    C = P0 + np.outer(t * L, d) + np.outer(bend * np.sin(np.pi * t), nv)
    half = w / 2 * np.clip(np.sin(np.pi * t ** 0.8) * 1.15, 0, 1) + 0.004
    k.poly(np.vstack([C + np.outer(half, nv), (C - np.outer(half, nv))[::-1]]))


def _inside(P, x, y):
    P = np.asarray(P)
    xi, yi = P[:, 0], P[:, 1]
    xj, yj = np.roll(xi, 1), np.roll(yi, 1)
    hit = ((yi > y) != (yj > y)) & (x < (xj - xi) * (y - yi) / (yj - yi + 1e-12) + xi)
    return hit.sum() % 2 == 1


def _covered(c, pad=1.2):
    """True when a mark at c would sit wholly under a grey, red or white shape (either side): not drawn."""
    x = c[0] if c[0] <= 50 else 100 - c[0]
    for n in ("grey_top", "grey_panel", "grey_band", "red_panel", "white_chevron", "white_blade"):
        if all(_inside(_D[n], x + dx, c[1] + dy) for dx, dy in ((pad, 0), (-pad, 0), (0, pad), (0, -pad))):
            return True
    return False


def _speck(k, c, r0, r, m=9):
    a = np.linspace(0, 2 * np.pi, m, endpoint=False) + r.random() * 6
    rad = r0 * (0.65 + 0.5 * r.random(m))
    k.poly(c + np.c_[np.cos(a) * rad, np.sin(a) * rad])


@el("113s", "Grey scratches", NA, "panel", role="#383132", mirror=False, z=1)
def _(k):
    r = np.random.default_rng(113)
    # long hairlines: mostly steep, some on the diagonal
    for y in _ys(r, 20):
        x = 18 + r.random() * 64
        ang = np.radians(r.choice([1, 1, 1, -1]) * (r.uniform(62, 88) if r.random() < 0.7 else r.uniform(25, 45)))
        L = r.uniform(14, 38)
        _hair(k, np.array([x, y]) - L / 2 * np.array([np.cos(ang), np.sin(ang)]), ang, L, r.uniform(0.14, 0.24), r.uniform(-1.5, 1.5))
    # short nicks
    for y in _ys(r, 220):
        x = r.random() * 100
        if _covered((x, y), 3.0):
            continue
        ang = r.uniform(0, np.pi)
        L = r.uniform(1.2, 5.5)
        _hair(k, np.array([x, y]), ang, L, r.uniform(0.12, 0.22), r.uniform(-0.3, 0.3), n=10)
    # speck clusters
    for y in _ys(r, 50):
        c = np.array([r.random() * 100, y])
        if _covered(c, 4.0):
            continue
        for _ in range(r.integers(5, 14)):
            off = r.normal(0, 1.4, 2)
            _speck(k, c + off, r.uniform(0.18, 0.42), r)
    # smudges: scraped streaks
    for y in _ys(r, 22):
        c = np.array([r.random() * 100, y])
        if _covered(c, 6.0):
            continue
        ang = r.uniform(-0.7, 0.2)
        d, nv = np.array([np.cos(ang), np.sin(ang)]), np.array([-np.sin(ang), np.cos(ang)])
        for _ in range(r.integers(5, 9)):  # a scraped streak: thin parallel hairlines side by side
            L = r.uniform(2.5, 8)
            _hair(k, c + nv * r.uniform(-0.5, 0.5) + d * r.uniform(-2, 2), ang + r.normal(0, 0.03), L, r.uniform(0.1, 0.2), 0, n=10)
    # lone specks and dashes (the many tiny marks)
    for y in _ys(r, 1300):
        c = np.array([r.random() * 100, y])
        if _covered(c, 0.6):
            continue
        if r.random() < 0.5:
            _hair(k, c, r.uniform(0, np.pi), r.uniform(0.4, 1.1), r.uniform(0.12, 0.2), 0, n=6)
        else:
            _speck(k, c, r.uniform(0.12, 0.28), r, m=6)
