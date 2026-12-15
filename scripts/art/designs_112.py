"""Design 112: royal-navy jersey with a tall white egg-shaped crest outline whose inside fades from white at the collar
to navy at the waist, white claw blades and fangs inside it, and white side bands with navy hatch slashes down to
the hem (reference "esport template/images/186_649644315046976606.jpg", 3004 x 4096 px). Nothing left out (no
lettering on this one).

Units: x = X * 100/3004, y = Y * 125/4096 (reference px). Mirrored about the centre. Measured (scratchpad d112/,
numbers in ref_data/d112.json):
  gradient  the inside of the crest is navy over white at opacity a(y) (from the deficit of R+G+B on the centre
            column against the flat navy #013298): a = 0.00034713 Y - 0.03436 (rms 0.016 over 2700 rows), i.e. 0
            at Y 99 (3.02 units), 1 at Y 2980 (90.93 units), opaque below.
  regions   the image is relabelled white / flat navy (the navy components touching the panel edges) / gradient
            region (every other non-white pixel, membership = its deficit over the row's gradient deficit),
            downscaled to 2000 px tall, and its edges fitted with checks/fit_shapes_d112.py (a copy of
            fit_shapes.py: a curved side is one smooth cubic when it fits within 1.2 px and breaks only at a real
            corner, 30 deg, or where two straight lines meeting at 10 deg or more fit within 0.6 px; straight sides
            judged on their middles; spec in ref_data/d112_spec.json). Left half only; the gradient region's top
            (Y < 197, where a < 0.035) is closed by a straight line at 3.72 units.
            flat navy  2 regions (the side area under the egg's outer curve, the bottom corner)
            gradient   1 region (inner crest, the thin channel and the hatch slashes, the centre body to the hem)
                       with 1 hole (the long claw blade ending in the fang)
  drawing   the fade is drawn across the whole panel as rectangles: 24 nested coarse opacity steps plus 4 "fine
            bit" layers (level k = 16 * coarse + fine; transmissions log-even, 384 levels, 1.2 % apart), then
            ONE white sheet with the gradient region cut out (left half joined to its mirror, the cut made with
            a zero-width slit), so every edge of the fade is a single fitted outline; the claw/fang hole in
            white and the flat navy areas go on top.
  colours   navy #013298, white #ffffff
Verify (render at 8 px/unit vs the reference resized to 800 x 1000): white IoU 0.963 (the near-white top of the
fade counts as white in both, differently), flat-navy IoU 0.981, non-white IoU below 25 units 0.992, mean abs
difference 1.3 levels; centre-column fade within 0.9 levels on average. 22 KB of path data in 33 pieces. Zoom
check at 20 px/unit: smooth curves, sharp claw and hatch corners, no wobble. checks/render_design_d012.py (3x
supersampling, cv2's inclusive fill) shows faint one-row lines where fine and coarse steps meet; a 16x render
has none (max row step 4 levels), so they are a renderer overlap, not in the paths.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from vectorkit import clip_rect

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d112.json")) as _f:
    _D = json.load(_f)

_C112 = ["#013298", "#ffffff", "#7f98cb", "#ffffff"]
_SYU = 125 / 4096
_PA, _PB = _D["gradient_a_of_y_px"]
_Y0 = -_PB / _PA * _SYU          # a = 0 (units)
_Y1 = (1 - _PB) / _PA * _SYU     # a = 1


def _outline(r):
    """A fitted region as one closed outline: straight sides exactly, curves sampled finely (0.25 units)."""
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / 0.25)))
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
    return np.array(pts)


def _g_ring():
    """The gradient region as ONE outline across the axis: the left half (cut at the axis) joined to its mirror,
    its hem stretches pushed 2 units past the hem so it sits strictly inside the white sheet's frame."""
    r = [r for r in _D["grad"] if not r["hole"]][0]
    P = clip_rect(_outline(r), -5, -5, 50.0, 130)
    P[P[:, 1] >= 124.9, 1] = 127.0
    on = np.abs(P[:, 0] - 50.0) < 1e-6
    n = len(P)
    edge = [j for j in range(n) if on[j] and on[(j + 1) % n] and abs(P[(j + 1) % n, 1] - P[j, 1]) > 50]
    j = edge[0]
    if P[(j + 1) % n, 1] > P[j, 1]:      # runs down the axis: turn the ring round
        P = P[::-1]
        j = n - 2 - j
    start = (j + 1) % n                  # the top end of the axis edge; the ring then ends at its bottom end
    L = np.roll(P, -start, 0)
    # L now starts at the top of the axis edge and ends at its bottom
    R = np.c_[100 - L[:, 0], L[:, 1]][::-1]  # mirrored, from the bottom back to the top
    return np.vstack([L, R[1:-1]])


def _keyhole(outer, hole):
    """outer with hole cut out, as one ring joined by a zero-width slit (non-zero fill)."""
    from vectorkit import area
    if (area(outer) > 0) == (area(hole) > 0):
        hole = hole[::-1]
    d = np.hypot(*(outer[:, None, :] - hole[None, :, :]).transpose(2, 0, 1))
    a, b = np.unravel_index(np.argmin(d), d.shape)
    return np.vstack([outer[:a + 1], np.roll(hole, -b, 0), hole[b:b + 1], outer[a:]])


_NC, _NF, _TMIN = 24, 4, 0.01   # coarse nested steps, fine bits, last transmission before the opaque cap


def _levels():
    """Sub-bands of the fade: (top, bottom, level k). Transmission (1 - a) is matched by T_k = t^(k/16), t =
    TMIN^(1/NC): level k = 16 * coarse + fine, so 24 nested coarse steps and 4 fine bit layers give 384 levels,
    each within 1.2 % of the one before (log-even). Band edges are rounded to the 0.1-unit path grid first, so
    layers that meet share the same numbers."""
    nl = _NC * 2 ** _NF
    tq = _TMIN ** (1 / nl)
    T = lambda y: 1 - (_PA * (y / _SYU) + _PB)  # noqa: E731
    # boundary between level k and k+1: where T(y) = tq^(k + 0.5)
    ys = [_Y0]
    for k in range(nl):
        Tb = tq ** (k + 0.5)
        ys.append((1 - Tb - _PB) / _PA * _SYU)
    ys.append(_Y1)
    ys = [round(v, 1) for v in ys]
    return [(ys[k], ys[k + 1], k) for k in range(nl + 1) if ys[k + 1] - ys[k] > 0.05]


def _runs(rows):
    """Merge touching (top, bottom) rows into rectangles across the panel."""
    out = []
    for t, b in sorted(rows):
        if out and abs(out[-1][1] - t) < 1e-9:
            out[-1][1] = b
        else:
            out.append([t, b])
    return [[[-1, t], [101, t], [101, b], [-1, b]] for t, b in out]


def _coarse_piece(r):
    tq = _TMIN ** (1 / _NC)
    top = min(t for t, b, k in _levels() if k >= 2 ** _NF * r)

    @el(f"112g{r:02d}", f"Navy fade step {r}", BL, "panel", role="m", z=1 + r * 0.01, mirror=False, opacity=round(1 - tq, 4))
    def _(k):
        k.poly([[-1, top], [101, top], [101, _Y1 + 0.5], [-1, _Y1 + 0.5]])


def _fine_piece(bit):
    tq = _TMIN ** (1 / _NC)
    op = 1 - tq ** (2 ** bit / 2 ** _NF)

    @el(f"112f{bit}", f"Navy fade fine step {bit + 1}", BL, "panel", role="m", z=1.5 + bit * 0.01, mirror=False, opacity=round(op, 4))
    def _(k):
        for q in _runs([(t, b) for t, b, kk in _levels() if (kk % 2 ** _NF) >> bit & 1 and kk < _NC * 2 ** _NF]):
            k.poly(q)


@el("112u", "White under the fade", BL, "panel", role="a", z=0.5, mirror=False)
def _(k):
    k.poly([[-1, _Y0 - 1], [101, _Y0 - 1], [101, _Y1 + 1], [-1, _Y1 + 1]])


for _r in range(1, _NC + 1):
    _coarse_piece(_r)
for _b in range(_NF):
    _fine_piece(_b)


@el("112n", "Navy below the fade", BL, "panel", role="m", z=2, mirror=False)
def _(k):
    k.poly([[-1, _Y1], [101, _Y1], [101, 126], [-1, 126]])


@el(112, "Navy crest with white claws and fade", BL, "panel", colors=_C112, texture=["none", 0, 0], role="a", z=3, mirror=False)
def _(k):
    # the white sheet with the crest's inside cut out: every edge of the fade is this one outline
    frame = np.array([[-1, -1], [101, -1], [101, 128], [-1, 128]], float)
    k.poly(_keyhole(frame, _g_ring()))


@el("112c", "White claw blades and fangs", SK, "panel", role="a", z=4, mirror=True)
def _(k):
    for r in _D["grad"]:
        if r["hole"]:
            k.poly(_outline(r))


@el("112s", "Navy side areas and hem corners", PA, "panel", role="m", z=5, mirror=True)
def _(k):
    for r in _D["bg"]:
        if not r["hole"]:
            k.poly(_outline(r))
