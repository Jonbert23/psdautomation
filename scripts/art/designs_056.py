"""Design 56: navy chevron stack and blue corner blades on black, framed by white X lines, hex-ring halftone at the
top and hem (reference "esport template/images/084_646759196513820571.jpg", 417 x 626 px).

Mirrored about x 208 px (white mask vs. its mirror IoU 0.962 at offset 0, blue alpha correlation 0.925); the
halftone is my own and drawn whole. Pixel centres map to units by ((x + 0.5) * 100/417, (y + 0.5) * 125/626).
All geometry is in ref_data/d056.json (scratch scripts: scratchpad d056/prep56.py and the measuring scripts).
  colour     every blue is one navy #04215e (the brightest flat blue, 4/33/94) at an alpha measured as (B - 2)/92
             over the black #010103
  chevrons   7 Vs: edges fitted per column (half-level crossings), common slopes 0.7382 (top) and 0.7914 (bottom)
             px/px, offsets per V (apexes 257.4 / 282.9 / 308.2 / 333.5 / 358.8 / 384.1 / 409.4 px); each arm's
             alpha fitted as min(peak, slope (x - x0)): x0 66.1 ... 124.1 px, peak 0.93 ... 0.69
  side V     two bands meeting at a tip (64.6, 308.0 px): edges fitted by row/column scans (rms 0.16-0.20 px);
             alpha falls linearly with the distance from the tip (0.967 - 0.00396 d along the diagonal band,
             0.909 - 0.00336 d along the lower band)
  ">" band   lower corner blade: four edge lines (rms 0.17-0.27 px), outer corner 146.6 / 470.2 px; alpha
             0.958 - 0.00648 d up the upper arm, min(0.93, 1.173 - 0.00409 d) down the lower arm
  fill       the inner ">" (tip 47.1 / 477.1 px; edges rms 0.30-0.51 px), alpha 0.19 + 0.0062 x
  fades      every alpha field is cut into 20 even levels: level piece i holds every part whose alpha is at least
             (i - 0.5)/20 and has opacity 1/(21 - i), so stacked levels give i/20 (steps of 0.05, about 5 levels
             of blue); each cut is a straight line across the fade direction
  white      W1 tapered (fitted width 0.01776 (190 - t) px, rms 0.25), W2 1.35 px to the axis (a V with its mirror),
             W3 1.30 px with a mitred corner at 176.7 / 462.7 px; line fits rms 0.37-0.43 px
  halftone   my own flat-top hex rings on the reference's lattice (18 px across, rows 6 px, from its
             autocorrelation), 1.2 px lines, alpha 0.8; ring radius shrinks linearly to nothing, as the reference's
             ring coverage does: 4.5 px at the top edge to 0 at y 135, 0 at y 505 to 3.3 px at y 614; field edges
             x = 14 + 0.33 y (top) and x = 91 + 0.72 (620 - y) (hem), both fitted to where the rings stop
  streaks    my own seeded thin needles along the corner blade's arms, in the dark gap (as the reference has)
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import T, TX, pat

_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DIR, "d056.json")) as _f:
    _D = json.load(_f)

_C56 = ["#010103", "#04215e", "#ffffff", "#ffffff"]
_N = len(_D["levels"])
_RING = "#6a70b0"   # the rings' own periwinkle (reference ring pixels are greyish blue, R ~ G < B)
_RING_OP = 0.45
# ring lattice: 18 px across, rows 6 px, odd rows offset 9 px (4.317 x 1.198 units); a tile of 5 x 18 rings is
# 21.58 x 21.56 units (0.1 % apart), so the tile is 21.57 units
_RT = 21.57
_RR, _RLW = 4.2, 0.85   # ring vertex radius and line width (reference px)


@pat("d056-rings", "Hex ring halftone", TX, "hexagon rings halftone honeycomb outline dots esports", scale=round(_RT / 100, 4))
def _():
    k = T()
    sx, sy = 100 / 417 * 100 / _RT, 125 / 626 * 100 / _RT   # reference px -> tile units
    ang = np.radians(np.arange(0, 360, 60))
    ri = _RR - _RLW / (np.sqrt(3) / 2)
    for j in range(18):
        for i in range(5):
            cx, cy = i * 20 + (j % 2) * 10, j * 100 / 18
            O = np.c_[cx + _RR * np.cos(ang) * sx, cy + _RR * np.sin(ang) * sy]
            I = np.c_[cx + ri * np.cos(ang) * sx, cy + ri * np.sin(ang) * sy]
            # one outline: round the outer hexagon, across a zero-width slit, back round the inner one
            k.poly(np.vstack([O, O[:1], I[:1], I[1:][::-1], I[:1]]))
    return k


# two bands: full at the top edge fading to nothing 26 units down (the reference's ring peaks: 0.61 -> 0.10 at
# 26 units), and full just past the hem fading to nothing 24 units up (the reference rings rise from ~103 units to 0.54 at 123.9)
_TEX = [["es-tx-d056-rings", round(_RT / 100, 4), _RING_OP, _RING, 0.0, round(26 / _RT, 4)],
        ["es-tx-d056-rings", round(_RT / 100, 4), _RING_OP, _RING, 127.0, round(24 / _RT, 4)]]


def _level(i):
    def draw(k):
        for P in _D["levels"][i]:
            k.poly(P)
    return draw


for _i in range(_N):
    if not _D["levels"][_i]:
        continue
    _kw = dict(colors=_C56, texture=_TEX) if _i == 0 else {}
    el(56 if _i == 0 else f"056L{_i:02d}", "Navy chevron stack in white X lines" if _i == 0 else "Blue fade level",
       BL, "panel", role="a", mirror=False, z=1 + _i * 0.01, opacity=round(1 / (_N - _i), 4), **_kw)(_level(_i))


@el("056m", "Black cover beside the ring fields", BL, "panel", role="m", mirror=True, z=0.5)
def _(k):
    for P in _D["masks"]:
        k.poly(P)


@el("056s", "Blade streaks", BL, "panel", role="a", mirror=True, z=3, opacity=0.3)
def _(k):
    for P in _D["streaks"]["lo"]:
        k.poly(P)


@el("056t", "Blade streaks, bright", BL, "panel", role="a", mirror=True, z=3.1, opacity=0.5)
def _(k):
    for P in _D["streaks"]["hi"]:
        k.poly(P)


@el("056w", "White X lines", SP, "panel", role="b", mirror=True, z=4)
def _(k):
    for P in _D["white"]:
        k.poly(P)
