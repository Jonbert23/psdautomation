"""Seamless esports textures, painted as periodic ink and vectorized with vectorkit.

Each tile repeats exactly: noise is generated on a periodic grid, and stamped marks are drawn at all
nine neighbouring offsets. vectorkit pads the tile by wrapping, traces it, smooths it and clips it
back to the tile, so neighbouring tiles meet without seams.
"""
import numpy as np

from vectorkit import Ink, cub, noise

PI = np.pi
N = 700  # pixels per tile while painting

P = {}


def pat(pid, label, category, tags, scale, angle=0):
    def wrap(fn):
        P[pid] = dict(label=label, category=category, tags=tags, scale=scale, angle=angle, draw=fn)
        return fn
    return wrap


def T():
    return Ink(100, 100, px=N, tile=True)


def grid():
    y, x = np.mgrid[0:N, 0:N] / N
    return x, y


def iso_lines(f, levels, width_px, offset=0.0, min_g=0.012):
    """Even-width contour lines of field f."""
    gy, gx = np.gradient(f)
    g = np.hypot(gx, gy) + 1e-6
    h = (f * levels + offset) % 1
    d = np.minimum(h, 1 - h) / (levels * g)
    # anti-aliased: the line edge lands between pixels exactly where the distance says, no pixel steps
    return np.clip(width_px / 2 - d + 0.5, 0, 1) * (g * levels > min_g)


def cover(m):
    """Anti-aliased ink for 'm > 0' (m any smooth field): the fraction of each pixel inside."""
    gy, gx = np.gradient(m)
    return np.clip(0.5 + m / (np.hypot(gx, gy) + 1e-9), 0, 1)


TX, OR, NA, TE, GE = "Esports textures", "Organic & flow", "Brush & grunge", "Tech & HUD", "Geometric"


# The patterns were cleared on 2026-12-13 to start over. Register new seamless tiles here with @pat.


def _honeycomb(w):
    """Pointy-top hexagon outlines, 7 cells across and 8 rows down the tile (a true row is 0.866 of the pitch;
    8 rows fit 100 with a 1.0% vertical stretch, invisible). A cell column is centred on the tile's x 0, which
    the app puts on the panel's centre seam. Every edge is drawn once (each cell owns its two upper slants and
    its left side) as an even band w wide, run on past its ends by 0.3 w so three bands close each joint."""
    k = T()
    pitch, rows = 100 / 7, 8
    R = pitch / 3 ** 0.5
    sy = (100 / rows) / (1.5 * R)
    e = 0.3 * w
    for j in range(rows):
        for i in range(7):
            cx, cy = i * pitch + (j % 2) * pitch / 2, j * 100 / rows
            V = {a: np.array([cx + R * np.cos(np.radians(a)), cy + R * np.sin(np.radians(a)) * sy]) for a in (-90, -150, 150, -30)}
            for p, q in ((V[-150], V[-90]), (V[-90], V[-30]), (V[150], V[-150])):
                d = (q - p) / np.linalg.norm(q - p)
                n = np.array([-d[1], d[0]]) * w / 2
                a0, b0 = p - d * e, q + d * e
                k.poly([a0 + n, b0 + n, b0 - n, a0 - n])
    return k


@pat("honeycomb", "Honeycomb lines", TX, "honeycomb hex hexagon mesh esports", scale=0.2786)
def _():
    """Lines 1.08 tile units: 0.3 units at design 1's scale, 0.24 at design 2's."""
    return _honeycomb(1.077)


@pat("honeycomb-fine", "Fine honeycomb lines", TX, "honeycomb hex hexagon mesh fine esports", scale=0.2257)
def _():
    """Lines 0.665 tile units: 0.15 units at design 2's scale (its dark chest lines, 1.8 px measured)."""
    return _honeycomb(0.665)


@pat("swell-bands", "Swelling vertical bands", TX, "vertical bands stripes lines swell esports", scale=0.20625)
def _():
    """Design 2's band repeat (247.5 px of the reference = 20.625 units): ten vertical bands with centres evenly
    24.75 px apart, the first 20.33 px right of the seam, widths swelling and tapering as measured (px)."""
    k = T()
    P = 247.5
    widths = [2.24, 7.88, 12.96, 15.2, 18.45, 18.62, 15.22, 11.72, 5.37, 3.06]
    for i, w in enumerate(widths):
        c = (20.33 + i * 24.75) * 100 / P
        h = w / 2 * 100 / P
        k.poly([[c - h, -1], [c + h, -1], [c + h, 101], [c - h, 101]])
    return k


@pat("star-lattice", "Eight-point star lattice", GE, "islamic star geometric lattice girih arabesque esports", scale=0.2346)
def _():
    """Design 3's repeat: eight-point stars and rosettes joined by straight bars, lines at multiples of 22.5 degrees.
    Measured, not traced: the reference's 1.8 repeats were averaged into one cell, made symmetric (mirrors through
    the star, the rosette and the 2-fold point), and the light cells of one-eighth of it fitted with straight
    sides that meet at sharp corners; the other seven eighths are its exact mirror images. The tile is centred on
    a star (tile x 0, y 0), which the app puts on the panel centre, as on the reference. The ink is the cells;
    the lines are the colour below. Polygons in ref_data/d003tile.json (tile units, repeat 100)."""
    import json
    import os
    k = T()
    with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d003tile.json")) as f:
        for P in json.load(f):
            k.poly(P)
    return k


@pat("pinstripes-fine", "Fine vertical pinstripes", TX, "pinstripes vertical lines fine stripes esports", scale=0.09418)
def _():
    """Design 4's background: vertical stripes 5.133 px apart on the 436 px reference (1.177 units), 2.0 px wide
    (median of every stripe run), eight to a tile. A gap is centred on the tile's x 0 (the panel's centre), as the
    stripes' phase on the reference was measured: centres half a repeat either side of the axis."""
    k = T()
    p, w = 100 / 8, 2.0 / 5.133 * 100 / 8
    for i in range(8):
        c = (i + 0.5) * p
        k.poly([[c - w / 2, -1], [c + w / 2, -1], [c + w / 2, 101], [c - w / 2, 101]])
    return k
