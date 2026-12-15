"""Design 72: white jersey with a stacked grey chevron repeat down the middle and dark red grunge side panels, each
cut by a white stripe with a lightning jog (reference "esport template/images/109_731694270754851913.jpg",
663 x 980 px). Mirrored about the centre (x 331.5 px: the frame's left and right edges agree within 0.12 px).

Measured (scratch scripts in scratchpad d072/; numbers in ref_data/d072.json):
  frame     row scans (sub-pixel crossings) of the white stripe's two edges and the red band's inner edge, fitted as
            parallel lines x = a + 0.2605 y (units; free fits 0.2566-0.2618): above the jog a = -4.204 / -2.587 /
            -0.764, below it -8.492 / -6.859 / -5.050 (row residual sd 0.03-0.08 units). The jog: two parallel
            diagonals (dy/dx 0.709 and 0.714, from fit_shapes on the stripe) join the stripe's upper and lower runs; the
            band's inner edge jogs along a diagonal through (14.82, 76.3)-(17.38, 77.52) (fit_shapes on the frame
            region); every corner is the exact meeting point of its two lines.
  chevrons  the middle repeats vertically every 102.45 px (autocorrelation, then the period with the least spread
            over the repeats); the median of the 9 repeats (lettering, crest and red masked) mirrored and averaged
            (asymmetry rms 3.3 grey levels) gives one 5-period cell; its flat tones (white #fefefe, light grey #e4e4e4,
            their overlap #cccccc, mid grey #b3b3b3) fitted with fit_shapes (straight sides + Beziers, worst 0.6 px).
            The mid-grey bands were closed (15 px) and opened (6.5 px) first, so the fitted bands are the clean shapes
            under the distress; the light and overlap tones were opened and closed (3.5-4.5 px) and the ragged light
            fragments inside the distressed bands dropped, so only the clean spikes are fitted.
  checks    colour-class IoU against the reference (crest and lettering masked): red 0.97, white 0.69, light grey
            0.72, overlap 0.45, mid grey 0.38 (mid grey is cut by the distress, mine and the reference's differ by
            design); bright-red share of the red 0.34 vs 0.32.
  texture   the distress in the mid-grey bands and the brush strokes in the red are my own seeded marks: strokes at
            25 deg (structure tensor of the reference's red), #7b0204 over #460102 covering about a third (32 % of
            the red is that bright), a few brighter cores; distress specks heaviest toward the sides as on the reference.
  Left out: the crest, "Lorem Ipsum dolorsitamet".
"""
import json
import os

import cv2
import numpy as np

from elements import *  # noqa: F401,F403
from patterns import TX, cover

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d072.json")) as _f:
    _D = json.load(_f)
_W, _H = _D["size"]
_P = _D["period"]
_C72 = ["#fefdfd", "#460102", "#7b0204", "#6e0b10"]


# ───────── frame ─────────

def _meet_xline(a, b, p, s):
    """x = a + b y  meets  y = p_y + s (x - p_x)."""
    px, py = p
    # x = a + b (py + s (x - px))  ->  x (1 - b s) = a + b py - b s px
    x = (a + b * py - b * s * px) / (1 - b * s)
    return np.array([x, py + s * (x - px)])


def _xl(a, y):
    return np.array([a + _D["frame"]["slope"] * y, y])


def _frame_pts():
    F = _D["frame"]
    b = F["slope"]
    (p, q) = (np.array(v, float) for v in F["diag_in"])
    s_in = (q[1] - p[1]) / (q[0] - p[0])
    T = _meet_xline(F["upper"][2], b, p, s_in)
    R = _meet_xline(F["lower"][2], b, p, s_in)
    return T, R


def _frame():
    """Red region of the left side: from beyond the panel edge to the band's inner edge (with its jog)."""
    F = _D["frame"]
    T, R = _frame_pts()
    return np.array([[-3, -3], _xl(F["upper"][2], -3), T, R, _xl(F["lower"][2], 128), [-3, 128]])


def _stripe():
    F = _D["frame"]
    b = F["slope"]
    ct, cb = F["diag_top"], F["diag_bot"]
    A = _meet_xline(F["lower"][0], b, ct[:2], ct[2])
    B = _meet_xline(F["upper"][0], b, ct[:2], ct[2])
    C = _meet_xline(F["upper"][1], b, cb[:2], cb[2])
    Dp = _meet_xline(F["lower"][1], b, cb[:2], cb[2])
    return np.array([_xl(F["upper"][0], -3), B, A, _xl(F["lower"][0], 128), _xl(F["lower"][1], 128), Dp, C,
                     _xl(F["upper"][1], -3)])


@el(72, "White chevrons with red grunge lightning sides", PA, "panel", colors=_C72, role="a", mirror=True, z=5,
    texture=["none", 0, 0])
def _(k):
    k.poly(_frame())


@el("072s", "White lightning stripe", PA, "panel", role="m", mirror=True, z=8)
def _(k):
    k.poly(_stripe())


# ───────── red grunge (my own strokes) ─────────

def _frame_field(k):
    """Anti-aliased red area (frame minus stripe) as a field with its zero on the exact polygon edges."""
    m = np.zeros((k.h, k.w), np.uint8)
    cv2.fillPoly(m, [np.round((_frame() * k.k + k.m) * 16).astype(np.int32)], 255, cv2.LINE_AA, shift=4)
    s = np.zeros_like(m)
    cv2.fillPoly(s, [np.round((_stripe() * k.k + k.m) * 16).astype(np.int32)], 255, cv2.LINE_AA, shift=4)
    return np.minimum(m / 255.0, 1 - s / 255.0) - 0.5


def _strokes(seed, n, len_rng, w_rng, ang=25.0):
    """Seeded brush strokes over the left side: long tapering quads with ragged tails, at ang degrees."""
    rng = np.random.default_rng(seed)
    out = []
    a0 = np.radians(ang)
    for _ in range(n):
        y = rng.uniform(-5, 130)
        x = rng.uniform(-8, -4 + 0.2605 * y + 2)
        L = rng.uniform(*len_rng)
        w = rng.uniform(*w_rng)
        a = a0 + rng.normal(0, np.radians(4))
        d = np.array([np.cos(a), np.sin(a)])
        nrm = np.array([-d[1], d[0]])
        t = np.linspace(0, 1, 14)
        half = w / 2 * np.clip(np.minimum(t / 0.12, (1 - t) / 0.45), 0, 1) ** 0.7
        bend = rng.normal(0, 0.06) * L
        C = np.array([x, y]) + np.outer(t * L, d) + np.outer(np.sin(np.pi * t) * bend, nrm)
        out.append(np.vstack([C + nrm * half[:, None], (C - nrm * half[:, None])[::-1]]))
    return out


def _stroke_piece(k, seed, n, len_rng, w_rng):
    from scipy.ndimage import gaussian_filter
    m = np.zeros((k.h, k.w), np.float32)
    for P in _strokes(seed, n, len_rng, w_rng):
        cv2.fillPoly(m, [np.round((P * k.k + k.m) * 16).astype(np.int32)], 1.0, cv2.LINE_AA, shift=4)
    # strokes thin out and end (rounded, organic) 0.3-0.8 units inside the red, never along its straight edges
    d = cv2.distanceTransform((_frame_field(k) > 0).astype(np.uint8), cv2.DIST_L2, 5)
    w = np.clip((d - 0.3 * k.k) / (0.5 * k.k), 0, 1)
    w[:, : int(k.m + 0.5 * k.k)] = 1  # the panel's outer edge is not a frame edge
    w[: int(k.m + 0.5 * k.k)] = 1
    w[-int(k.m + 0.5 * k.k):] = 1
    g = gaussian_filter(gaussian_filter(m, 2.0) * w, 1.5) - 0.5
    g = np.where(_frame_field(k) > -0.4, g, -1.0)
    k.field(cover(g))


@el("072r", "Red brush strokes", TX, "panel", role="b", mirror=True, z=6)
def _(k):
    _stroke_piece(k, 7201, 25, (10, 22), (2.4, 4.6))


@el("072q", "Bright red stroke cores", TX, "panel", role="#93040a", mirror=True, z=7)
def _(k):
    _stroke_piece(k, 7202, 18, (5, 11), (1.0, 2.0))


# ───────── chevron repeat ─────────

def _outline(r):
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


def _cell_to_panel(P, k):
    """Fitted cell units to panel units, the k-th copy of the 5-period cell. The cell image is 1326 x 1025 samples at
    0.5 px of the reference (pixel centres on whole numbers), fitted as 100 x 125 units."""
    x_ref = P[:, 0] * 1326 / 200
    y_ref = P[:, 1] * 1025 / 250 + k * _D["cell_periods"] * _P
    return np.c_[(x_ref + 0.5) * 100 / _W, (y_ref + 0.5) * 125 / _H]


def _draw_layer(k, name):
    regs = _D[name]
    for c in (0, 1):
        for r in regs:
            if not r["hole"]:
                k.poly(_cell_to_panel(_outline(r), c))
    for c in (0, 1):
        for r in regs:
            if r["hole"]:
                k.cut(_cell_to_panel(_outline(r), c))


@el("072l", "Light grey spikes", TX, "panel", role="#e4e4e4", mirror=True, z=1)
def _(k):
    _draw_layer(k, "light")


@el("072o", "Grey spike overlaps", TX, "panel", role="#cccccc", mirror=True, z=2)
def _(k):
    _draw_layer(k, "over")


@el("072g", "Grey chevron bands", TX, "panel", role="#b3b3b3", mirror=True, z=3)
def _(k):
    _draw_layer(k, "mid")


@el("072d", "Distress in the grey bands", TX, "panel", role="m", mirror=True, z=4)
def _(k):
    """My own distress: seeded ragged specks and nicks, clipped to the grey bands, densest toward the sides."""
    from scipy.ndimage import gaussian_filter
    band = np.zeros((k.h, k.w), np.uint8)
    for c in (0, 1):
        for r in _D["mid"]:
            if not r["hole"]:
                cv2.fillPoly(band, [np.round((_cell_to_panel(_outline(r), c) * k.k + k.m) * 16).astype(np.int32)], 1, cv2.LINE_AA, shift=4)
    rng = np.random.default_rng(7203)
    m = np.zeros((k.h, k.w), np.float32)
    ys, xs = np.nonzero(band[::6, ::6])
    pts = np.c_[xs * 6, ys * 6]
    X = (pts[:, 0] - k.m) / k.k
    p = 0.06 + 0.3 * np.clip((26 - X) / 14, 0, 1)
    for (px, py), keep in zip(pts, rng.random(len(pts)) < p):
        if not keep:
            continue
        r = rng.uniform(0.25, 1.1 + 0.8 * np.clip((26 - (px - k.m) / k.k) / 14, 0, 1)) * k.k
        nv = rng.integers(5, 9)
        a = np.sort(rng.uniform(0, 2 * np.pi, nv))
        rr = r * rng.uniform(0.35, 1.0, nv)
        sx = rng.uniform(1.0, 2.2)  # stretched along the bands
        ca, sa = np.cos(np.radians(-27)), np.sin(np.radians(-27))
        Q = np.c_[np.cos(a) * rr * sx, np.sin(a) * rr]
        Q = Q @ np.array([[ca, sa], [-sa, ca]])
        cv2.fillPoly(m, [np.round((Q + [px, py]) * 16).astype(np.int32)], 1.0, cv2.LINE_AA, shift=4)
    m = gaussian_filter(m, 1.2) > 0.5
    # the grey left between specks must stay solid: slivers thinner than 0.45 units go with the distress
    rest = ((band > 0) & ~m).astype(np.uint8)
    rest = cv2.morphologyEx(rest, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (5, 5)))
    d = ((band > 0) & (rest == 0)).astype(np.uint8)
    # where a speck opens the band's edge, run it 2 px past the edge so no hairline of grey is left along it
    grow = cv2.dilate(band, np.ones((5, 5), np.uint8))
    d = np.maximum(d, cv2.dilate(d, np.ones((5, 5), np.uint8)) & (grow > 0) & (band == 0))
    g = gaussian_filter(d.astype(np.float32), 1.0) - 0.5
    k.field(cover(g))
