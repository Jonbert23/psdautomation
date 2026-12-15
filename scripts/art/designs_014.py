"""Design 14: white jersey on a grey eight-point star lattice, black stepped side panels and blades, light blue forks.

Reference: Downloads/esport template/images/006_1087549010038744469.jpg (696 x 980 px), mirrored about x 348 (best
mirror match of the black, 348.0). The "N" mark, the crest and "SPONSOR SPORT" are not drawn. Every number is a
measurement of the reference in its continuous pixels (panel units: x*100/696, y*125/980); the fitted shapes are in
ref_data/d014.json:

  colours    white ground, grey #e6e6e6 (flat interiors 229.5), light blue #70c7da (median), black #191919
  lattice    autocorrelation: a = (61.00, 0), b = (30.50, 41.21) px (four areas agree within 0.01 px); every repeat
             averaged into one cell (23 samples per 0.25 px bin, shapes and lettering masked), which is exactly
             mirror symmetric about x = 12.55 + 30.5 k (corr 0.9995: the jersey axis 348 is one of them) and about
             y = 15.78 + 41.21 k (corr 0.977); averaged over both mirrors. A star sits on every lattice point:
               8 kites (0, 45, 90 ... degrees in pixels; one shape, rms 0.05 px on both straight sides): inner tip
               r 12.96, side corners r 17.78 / half width 3.66, outer tip 30.0 (the lines meet at 31.2; held 1 px
               short of the next star's tip, which the reference keeps apart)
               4 chevrons on the diagonals, mirror symmetric about their diagonal: inner edge y = 0.142 x - 4.84,
               a flat y = -0.92, an elbow point at (-2.27, -2.27) (line rms 0.06 px), the outer arm edge one cubic
               Bezier from the tip (-17.88, -7.38) to the flat (rms 0.10 px)
             the motif against the averaged cell: IoU 0.92. Tile: 6 x 10 lattice rows (366 x 412.1 px = 52.59 x
             52.56 units, drawn at 52.575)
  panels     black side panels (top and bottom), right edge x 53.55, two steps of squares 26 and 15 px; the
             inner edges of the panels are cubics (rms 0.04-0.05 px)
  blades     black shard at the top and the long lower blade with its spike: straight sides from
             checks/fit_shapes.py (worst 0.55 px), corners where the fitted lines meet; black chevron with a
             light blue triangle at the lower side
  blue fork  one light blue shape: four edges, each a cubic fitted to the sub-pixel edge (luminance, rms
             0.12-0.16 px); the tips and the notch are where they meet
  lines      thin light blue lines: centre lines from fitted segment lines (profile centroids), one even width per
             line: 0.324 units at the top, 0.414 at the bottom (integrated profile widths)
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import GE, T, pat

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d014.json")) as _f:
    _D14 = json.load(_f)

_C14 = ["#ffffff", "#70c7da", "#191919", "#191919"]
_S14 = 0.52575   # tile size / 100, panel units


@pat("d014-star-lattice", "Eight-point star lattice", GE, "star lattice kite chevron snowflake geometric", scale=_S14)
def _():
    """Design 14's grey stars: 8 kites and 4 chevrons around every point of a 61 x 41.21 px centred lattice,
    6 x 10 rows per tile; a star sits on the tile's (0, 0), which the app puts on the panel centre (the axis)."""
    k = T()
    kx, ky = 100 / 366.0, 100 / 412.1
    shapes = [np.asarray(s, float) for s in _D14["motif_px"]]
    for j in range(10):
        for i in range(6):
            cx = ((61.0 * i + 30.5 * j) % 366.0) * kx
            cy = ((56.99 - 490.0 + 41.21 * j) % 412.1) * ky
            for s in shapes:
                k.poly(np.c_[cx + s[:, 0] * kx, cy + s[:, 1] * ky])
    return k


def _band14(P, w):
    """An open polyline as one outline, w wide everywhere: mitred joints, square ends."""
    P = np.asarray(P, float)
    n = len(P)

    def meet(p0, d0, p1, d1):
        t = np.linalg.solve(np.array([d0, -d1]).T, p1 - p0)
        return p0 + t[0] * d0

    def off(i, s):
        if i in (0, n - 1):
            d = P[1] - P[0] if i == 0 else P[-1] - P[-2]
            d = d / np.linalg.norm(d)
            return P[i] + s * np.array([d[1], -d[0]]) * w / 2
        d0 = (P[i] - P[i - 1]) / np.linalg.norm(P[i] - P[i - 1])
        d1 = (P[i + 1] - P[i]) / np.linalg.norm(P[i + 1] - P[i])
        n0, n1 = np.array([d0[1], -d0[0]]), np.array([d1[1], -d1[0]])
        return meet(P[i - 1] + s * n0 * w / 2, d0, P[i] + s * n1 * w / 2, d1)
    return [off(i, 1) for i in range(n)] + [off(i, -1) for i in reversed(range(n))]


@el(14, "White star lattice with black steps and blue forks", PA, "panel", colors=_C14, role="b", mirror=True, z=3,
    texture=["es-tx-d014-star-lattice", _S14, 1.0, "#e6e6e6"])
def _(k):
    for q in _D14["black"]:
        k.poly(q)


@el("014a", "Light blue forked sweep", BL, "panel", role="a", mirror=True, z=2)
def _(k):
    k.poly(_D14["blade"])


@el("014l", "Light blue hairlines", HU, "panel", role="a", mirror=True, z=2)
def _(k):
    for key in ("line_top", "line_bot"):
        k.poly(_band14(_D14[key]["pts"], _D14[key]["w"]))


@el("014t", "Light blue chevron inlay", SH, "panel", role="a", mirror=True, z=4)
def _(k):
    k.poly(_D14["tri"])
