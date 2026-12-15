"""Design 13: lavender jersey with black-and-yellow lightning blades under a shattered royal-blue yoke.

Reference: Downloads/esport template/images/005_1065382855648096130.jpg (417 x 626 px), mirrored about x 208.5
(blade components 0-203 / 212-416 px, dot columns 21.10 / 395.88). The crest and "Sponsor" are not drawn.
Every number is a measurement of the reference in its continuous pixels (converted to panel units, x*100/417,
y*125/626); the fitted shapes are in ref_data/d013.json:

  colours    lavender ground #e5e7f2 between its hatch lines, hatch #f5f6fd, light streaks #fafbfc, blue #3d41c7
             (median 61,65,199), yellow #f6f83c (median), black #040404
  blades     checks/fit_shapes.py on the black and the yellow (straight sides meeting at sharp corners, worst fit
             0.6 px); the long upper edge of the main blade is one straight line x = 20.6 + 0.5965 y (its fitted
             pieces lie on it within 0.2 px; the blue shards touching it bent the fit); runs on past the panel edges
  swoosh     one black swoosh per side: four edges, each a cubic x(y) fitted to the sub-pixel edge (rms 0.15-0.17
             px, max 0.37 px), two straight spike sides; the tips and notches are where those meet
  blue yoke  solid blue down to t = 48 px, where t = y - 0.275 max(x - 100, 0) (the front dips toward the middle:
             slope fitted over the left half), its edge ragged with icicles every 2.2 px (2-14 px long); below it
             vertical needle triangles (1.2-2.6 px wide, 3-14 px tall,
             70 % pointing up, as the components measure) whose cover follows the measured blue fraction
             f(t): 0.95 at t 20-45, 0.52 at 77, 0.34 at 110, 0.13 at 137, 0 by 155 (needle density calibrated by
             rasterising, rms 0.01); white needles cut into the solid blue above t 48 in the same way
  hatch      white lines down-right at exactly 45 degrees in pixels (Fourier: 3.4966 px period, both halves), lines
             at x - y = 1.607 + 4.945 k px, 1.57 px wide; chevron at the centre seam by the mirror
  streaks    light parallelograms along the hatch, 2-4 periods wide, 12-56 px tall with level ends, covering 34 %
             of the lavender (the share of the low-passed body above grey 246)
  column     down the seam from the V tip: white lines at 7.5-8.5 and 12.0-13.5 px from the axis, a dark line at
             14.5-15.5 px and a light strip 15.5-22.5 px (column profile, y 350-620, both sides averaged)
  dots       seven blue dots at x 21.10 px, y 468.97 + 21.671 i, radius 3.28 + 0.338 i px (soft area)
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d013.json")) as _f:
    _D13 = json.load(_f)

_C13 = ["#e5e7f2", "#3d41c7", "#f6f83c", "#040404"]
_SX, _SY = 100 / 417, 125 / 626


def _clip13(P, n, c, keep_above):
    """Sutherland-Hodgman against one half-plane n.x >= c (or <= c)."""
    out = []
    f = (lambda p: p @ n - c) if keep_above else (lambda p: c - p @ n)
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = f(p), f(q)
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out)


def _vband(k, d0, d1, y0, y1=127.0):
    """A vertical strip d0..d1 px from the seam (negative: left of it), y0..y1 units."""
    x0, x1 = 50 + d0 * _SX, 50 + d1 * _SX
    k.poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])


@el(13, "Lavender with lightning and blue shards", SH, "panel", colors=_C13, role="l", mirror=True, z=8,
    texture=["none", 0, 0])
def _(k):
    k.poly(_D13["black"])


@el("013s", "Light streaks along the hatch", PA, "panel", role="#fafbfc", mirror=True, z=1)
def _(k):
    for q in _D13["streaks"]:
        k.poly(q)


@el("013h", "Fine diagonal hatching", PA, "panel", role="#f5f6fd", mirror=True, z=2)
def _(k):
    # in pixels: x - y = 1.607 + 4.945 j, 1.57 px wide (2.22 px measured along x - y)
    n = np.array([417 / 100, -626 / 125])
    rect = np.array([[-1.0, -1.0], [50.0, -1.0], [50.0, 126.0], [-1.0, 126.0]])
    u = rect @ n
    h = 1.57 * np.sqrt(2) / 2
    for j in range(int(np.floor((u.min() - 1.607) / 4.945)) - 1, int(np.ceil((u.max() - 1.607) / 4.945)) + 2):
        c = 1.607 + 4.945 * j
        Q = _clip13(_clip13(rect, n, c - h, True), n, c + h, False)
        if len(Q) >= 3:
            k.poly(Q)


@el("013c", "Seam column lines", PA, "panel", role="#ffffff", mirror=True, z=3)
def _(k):
    y0 = 240.0 * _SY  # from under the blades (the white V and the blades cover it above their lower edge)
    _vband(k, -8.5, -7.5, y0)
    _vband(k, -13.5, -12.0, y0)


@el("013e", "Seam column edge", PA, "panel", role="#dcdef0", mirror=True, z=3)
def _(k):
    _vband(k, -15.5, -14.5, 240.0 * _SY)


@el("013f", "Seam column light strip", PA, "panel", role="#f8f8fc", mirror=True, z=3)
def _(k):
    _vband(k, -22.5, -15.5, 240.0 * _SY)


@el("013w", "White V and outer sides", PA, "panel", role="#ffffff", mirror=True, z=4)
def _(k):
    B = _D13["black"]
    # above the blade cluster: from the top, down the seam to the V tip, then along the blades' lower edges
    k.poly([[-2, -2], [50, -2], [50, B[0][1] + 0.3]] + B[0:8] + [[-2, B[7][1]]])
    k.poly(_D13["outside"])


@el("013u", "Shattered blue yoke", SP, "panel", role="a", mirror=True, z=5)
def _(k):
    k.poly(_D13["blue_solid"])
    for q in _D13["blue_needles"]:
        k.poly(q)


@el("013v", "White shards in the blue", SP, "panel", role="#ffffff", mirror=True, z=6)
def _(k):
    for q in _D13["white_needles"]:
        k.poly(q)


@el("013k", "Black side swooshes", BL, "panel", role="l", mirror=True, z=8)
def _(k):
    k.poly(_D13["swoosh"])


@el("013d", "Blue dot columns", MA, "panel", role="a", mirror=True, z=8)
def _(k):
    t = np.linspace(0, 2 * np.pi, 49)[:-1]
    for x, y, r in _D13["dots"]:
        r = r * np.sqrt(_SY / _SX)   # round in panel units: the radius in px times sqrt(sx sy)
        k.poly(np.c_[x + r * np.cos(t), y + r * np.sin(t)])


@el("013y", "Yellow blade edges", SH, "panel", role="b", mirror=True, z=9)
def _(k):
    for q in _D13["yellow"]:
        k.poly(q)
