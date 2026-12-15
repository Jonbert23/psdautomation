"""Design 62: amber angular frame on black, shoulder bolts, a broken "M" of side blades and a notched hem block
(reference "esport template/images/092_971440582103466174.jpg", 458 x 626 px).

Mirrored: the amber mask matches its own mirror best about x 233.125 px (IoU 0.933, offsets searched every 0.25 px),
4.6 px right of the image centre; the design is put on the panel's centre line at that axis
(x units = 50 + (x - 233.125) * 100/458, y units = y * 125/626). Scratch: scratchpad d062/ (prep.py).
  prep      the "BACKGROUND .eps vector" box (190 x 47 px at 134/118) is black under it (nothing runs through it);
            the left 234 columns and their mirror make the measured image (467 px, axis on its centre).
  colours   black #010100, amber #f4ad0c (k-means centres of the flat areas).
  shapes    checks/fit_shapes.py (nearest colour, mirror): 6 regions, 42 exact straight sides, sharp corners
            where the fitted lines meet, every side within 0.58 px; numbers in ref_data/d062.json (units of the
            467 px image, re-scaled here). Pieces on the axis run 0.3 units past it so the halves overlap.
  fit       amber IoU 0.936 against the reference at its own pixels (render mapped back; box left out);
            the rest is the reference's own asymmetry (its right shoulder bolt sits ~1 px lower).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d062.json")) as _f:
    _D = json.load(_f)

_C62 = ["#010100", "#f4ad0c", "#f4ad0c", "#ffffff"]
_K = 467 / 458  # the measured image's units -> panel units across (same px scale as the reference)


def _ring(r):
    P = np.array([s[1] for s in r["segs"]], float)  # straight sides only (no curves were fitted)
    P[:, 0] = 50 + (P[:, 0] - 50) * _K
    on_axis = P[:, 0] > 49.8
    P[on_axis, 0] = 50.3
    # vertices on the panel border run on 1 unit past it along their inner side
    n = len(P)
    Q = P.copy()
    for i in range(n):
        p = P[i]
        edge = p[0] < 0.4 or p[1] < 0.3 or p[1] > 124.7
        if not edge:
            continue
        for j in (i - 1, (i + 1) % n):
            q = P[j]
            if not (q[0] < 0.4 or q[1] < 0.3 or q[1] > 124.7):
                d = p - q
                d /= np.hypot(*d)
                t = min([t for t in ((-1 - p[0]) / d[0] if d[0] < -1e-6 else np.inf,
                                     (-1 - p[1]) / d[1] if d[1] < -1e-6 else np.inf,
                                     (126 - p[1]) / d[1] if d[1] > 1e-6 else np.inf)])
                if t < 6:
                    Q[i] = p + d * t
                break
        else:
            Q[i] = [-1 if p[0] < 0.4 else p[0], -1 if p[1] < 0.3 else (126 if p[1] > 124.7 else p[1])]
    return Q


@el(62, "Amber broken M frame on black", PA, "panel", colors=_C62, role="a", mirror=True, z=1, texture=["none", 0, 0])
def _(k):
    for r in _D["yellow"]:
        if not r["hole"]:
            k.poly(_ring(r))
