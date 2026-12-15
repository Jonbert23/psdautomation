"""Design 43: grey jersey with a field of angular white and black strokes across the lower half, faded upward by
horizontal scan lines and worn with grey scratches (reference "esport template/images/060_658651514288926553.jpg",
884 x 1201 px). Asymmetric (mirror=False). The "EPS BACKGROUND VECTOR" box and the mock-up border are not drawn.
Every number is measured on the reference's pixels, panel units by x * 100/884, y * 125/1201. Scratch scripts:
scratchpad d043/ (lab.py, stripes.py, clean.py, polyfit.py, prep.py).

  colours   grey #cacaca (202, 59% of the image), white #fefefe (254), black #1d191a (medians of the cores).
  strokes   white (14 regions) and black (8 regions) are straight-sided polygons. Measured on a clean label map: the
            scan-line gaps bridged by interpolating each colour's signed distance between the stripe rows above and
            below, the scratches removed by a 9 px majority filter and a 11 px closing. Each side is a robust straight
            line fit through its edge points (grunge bites dropped as outliers; notches with a side under 10 px or a
            triangle under 80 px2 merged into their sides), every corner where two fitted
            sides meet. Shapes reaching the image edge run past the panel.
  scan      23 horizontal stripe rows; their sub-pixel edges (row coverage) fit lines in the row index k:
            top 448.76 + 12.637 k, bottom 449.77 + 13.067 k px (rms 0.21 / 0.18 px), so the stripes grow 1.0 -> 10 px
            and the grey gaps between them shrink 11.6 -> 2.6 px; from row 22 (y 727 px) down the strokes are solid.
            Drawn as full-width grey bands over the strokes.
  grunge    grey marks over the strokes cover 5.5 % of them (5.8 % white, 5.1 % black; even in height). Elongated
            marks run down to the right 15-75 deg (panel angle), lengths 1.0 / 1.4 / 2.3 / 3.9 / 8.8 units (25/50/75/
            90/99 %), 0.15-0.22 wide; the rest are specks. Drawn as my own: tapered streaks with those angles and
            lengths, and small angular specks (fewer and a little bigger than the reference's 2-5 px dots, the same
            cover), placed at random (seed 43) only where a stroke lies.
  fit       IoU at 8 px/unit (logo box left out): grey 0.93, white 0.79, black 0.75 (the rest is grunge placement).
"""
import json
import os

import cv2
import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d043.json")) as _f:
    _D = json.load(_f)
_C43 = ["#cacaca", "#1d191a", "#fefefe", "#1d191a"]
_ST = _D["stripes"]
_SY = 125 / _ST["H"]


def _gaps():
    """The grey bands between the scan-line stripes, full width (panel units)."""
    t0, tp = _ST["top"]
    b0, bp = _ST["bot"]
    out = [[-1, _ST["zone_top"] * _SY, 101, t0 * _SY]]
    for k in range(_ST["n"] - 1):
        out.append([-1, (b0 + bp * k) * _SY, 101, (t0 + tp * (k + 1)) * _SY])
    return out


def _stroke_mask(sc=8):
    """Where a stroke lies (white or black, scan gaps taken out), rasterised at sc px per unit."""
    m = np.zeros((125 * sc, 100 * sc), np.uint8)
    for P in _D["white"] + _D["black"]:
        cv2.fillPoly(m, [np.round(np.array(P) * sc * 16).astype(np.int32)], 1, shift=4)
    for x0, y0, x1, y1 in _gaps():
        m[int(y0 * sc):int(np.ceil(y1 * sc)), :] = 0
    return m


def _streak(c, ang, length, w):
    """A thin streak pointed at both ends, widest a third of the way along."""
    d = np.array([np.cos(ang), -np.sin(ang)])
    n = np.array([-d[1], d[0]])
    a, b = c - d * length / 2, c + d * length / 2
    m1, m2 = a + (b - a) * 0.3, a + (b - a) * 0.6
    return np.array([a, m1 + n * w / 2, m2 + n * w * 0.4, b, m2 - n * w * 0.4, m1 - n * w / 2])


def _speck(r, c, rad):
    n = int(r.integers(5, 8))
    t = np.sort(r.uniform(0, 2 * np.pi, n))
    rr = rad * r.uniform(0.6, 1.3, n)
    asp = r.uniform(0.55, 1.0)
    return c + np.c_[rr * np.cos(t), rr * np.sin(t) * asp]


def _grunge(k):
    sc = 8
    m = _stroke_mask(sc)
    ys, xs = np.nonzero(m)
    area = len(ys) / sc ** 2
    r = np.random.default_rng(43)

    def pick():
        i = int(r.integers(len(ys)))
        return np.array([xs[i] + 0.5, ys[i] + 0.5]) / sc
    # streaks: about 103 per the measured stroke area (scaled to this area), lengths from the measured percentiles
    q = np.array([0.6, 0.99, 1.43, 2.32, 3.87, 8.82, 11.0])
    p = np.array([0.0, 0.25, 0.5, 0.75, 0.9, 0.99, 1.0])
    for _ in range(int(103 * area / 1690) + 1):
        L = np.interp(r.random(), p, q)
        ang = -np.radians(r.uniform(15, 75)) if r.random() < 0.88 else np.radians(r.uniform(-12, 12))
        k.poly(_streak(pick(), ang, L, r.uniform(0.15, 0.24)))
    # long hairline scratches (the measured marks above are their broken pieces): about 40 across the strokes
    for _ in range(40):
        ang = -np.radians(r.uniform(15, 75)) if r.random() < 0.8 else np.radians(r.uniform(-12, 12))
        k.poly(_streak(pick(), ang, r.uniform(8, 22), r.uniform(0.12, 0.18)))
    # specks: the rest of the 5.5 % cover
    target = 0.055 * area - int(103 * area / 1690) * 0.12 - 40 * 15 * 0.15 * 0.45
    got = 0.0
    while got < target:
        rad = np.exp(r.uniform(np.log(0.13), np.log(0.42)))
        P = _speck(r, pick(), rad)
        k.poly(P)
        got += abs(0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1]))


@el(43, "Grey scanline shards in white and black", SH, "panel", colors=_C43, role="a", mirror=False, z=2,
    texture=["none", 0, 0])
def _(k):
    for P in _D["black"]:
        k.poly(P)


@el("043b", "White angular strokes", SH, "panel", role="b", mirror=False, z=1)
def _(k):
    for P in _D["white"]:
        k.poly(P)


@el("043c", "Grey scan-line gaps", SH, "panel", role="m", mirror=False, z=3)
def _(k):
    for x0, y0, x1, y1 in _gaps():
        k.poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]])


@el("043d", "Grey scratches and specks", SH, "panel", role="m", mirror=False, z=4)
def _(k):
    _grunge(k)
