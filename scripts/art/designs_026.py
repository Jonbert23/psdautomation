"""Design 26: charcoal jersey with angular red and gold slash lines and black side panels of grey shard camo with
scratches (reference "esport template/images/025_658651514289459062.jpg", 905 x 1200 px).

Mirrored about x 452.5 px (flip correlation 0.911 at zero shift, lower at +-0.5 px). The "EPS BACKGROUND VECTOR" box
is not drawn (masked out while measuring). Numbers are measured on the reference's pixels, panel units by x * 100/905,
y * 125/1200. Scratch scripts: scratchpad d026/.
  colours   charcoal #1d181a (k-means, 61% of the image), red #f30506, gold #f1c575, panel black #020202, camo grey
            #4d4e55 (k-means; the grey areas inside the panel average (75,77,86)).
  lines     gold (4 regions) and red (3 regions): checks/fit_shapes.py (copy fit_d026.py, mirror cut on the axis),
            straight sides meeting at sharp corners, one curve, worst fit 0.60 px (ref_data/d026.json "fit").
  panel     outside the outer gold line: its left edge (run 0.6 units in under the gold so nothing shows past it),
            closed at the top by the measured camo top edge (y 258-262 px at x 0-18 px: y 26.9 units, level) and below
            the gold line by that line's own last side continued to the hem.
  camo      measured inside the panel: black 38%, charcoal 34%, grey 28%; edges mostly at 40-45 deg rising to the
            right in the reference's pixels (gradient-direction histogram), shard size 60-120 px (grey mask
            autocorrelation falls to 0.2 at 32-40 px). Drawn as my own angular shards: convex 5-6-sided polygons on a
            jittered grid, charcoal then grey, tuned to those cover fractions; scratches as thin tapered streaks at
            that angle (black across the shards, grey across the black); a few hatched patches (grey stripes 0.45
            units wide, 0.9 apart, steep) like the reference's. Clipped to the panel in convex slices.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import NA

_W, _H = 905, 1200
with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d026.json")) as _f:
    _D = json.load(_f)
_C26 = ["#1d181a", "#f30506", "#f1c575", "#f9f8f8"]


def _outline(r, step=0.25):
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
    P = np.array(pts)
    P[P[:, 0] < 0.1, 0] = -1.5  # sides closed along the left border (needle tips at x 0.2 stay)
    P[P[:, 1] > 124.7, 1] = 126.5
    return P


def _run_on(p, q):
    """From q through p, on to x = -1.5."""
    d = p - q
    return p + d * (-1.5 - p[0]) / d[0]


def _shapes(layer):
    out = [_outline(r) for r in _D["fit"][layer] if not r["hole"]]
    if layer == "red":
        # the long top-left line (all straight sides) leaves the panel on the left: the fit closes it at the
        # border with a short jog; its two long sides run straight on instead
        P = np.array([s[1] for s in _D["fit"]["red"][0]["segs"]], float)
        out[0] = np.vstack([[_run_on(P[1], P[2])], P[2:8], [_run_on(P[8], P[7])]])
    return out


def _clip_half(P, n, c):
    """Sutherland-Hodgman: keep n.p >= c."""
    out = []
    P = np.asarray(P, float)
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = p @ n - c, q @ n - c
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out)


def _area(P):
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


# ───────── the panel: left of the outer gold line's outer side, below the camo top edge ─────────

def _chain():
    """The outer gold line's outer (left) side from its top tip down to the hem, as points."""
    r = _D["fit"]["cream"][0]["segs"]
    pts = []
    for s in r[:12]:  # the outline runs up the outer side first: (15.1,120.7) ... (0.23,21.1)
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            t = np.linspace(0, 1, 12, endpoint=False)[:, None]
            pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
    C = np.array(pts)[::-1]  # top to bottom
    a, b = C[-2], C[-1]  # its last side, continued to below the hem
    C = np.vstack([C, b + (b - a) * (128 - b[1]) / (b[1] - a[1])])
    C[:-1, 0] += 0.6  # under the gold line (the open part below it stays exact)
    return C


_TOP = _D["panel_top"]


def _slices():
    """The panel as convex slices: between consecutive chain points, x from -2 to the chain side."""
    C = _chain()
    out = []
    for p, q in zip(C[:-1], C[1:]):
        if q[1] <= _TOP:
            continue
        S = np.array([[-2, p[1]], p, q, [-2, q[1]]])
        S = _clip_half(S, np.array([0, 1.0]), _TOP)
        if len(S) >= 3 and abs(_area(S)) > 1e-4:
            out.append(S)
    return out


def _clip_convex(P, C):
    C = np.asarray(C, float)
    if _area(C) < 0:
        C = C[::-1]
    for i in range(len(C)):
        if len(P) < 3:
            return np.zeros((0, 2))
        p, q = C[i - 1], C[i]
        d = q - p
        P = _clip_half(P, np.array([-d[1], d[0]]), np.array([-d[1], d[0]]) @ p)
    return P


def _put(k, P):
    for S in _slices():
        Q = _clip_convex(np.asarray(P, float), S)
        if len(Q) >= 3 and abs(_area(Q)) > 1e-3:
            k.poly(Q)


# ───────── my camo ─────────
_ANG = np.radians(40.3)  # 42 deg in the reference's pixels, in panel units
_DIR = np.array([np.cos(_ANG), -np.sin(_ANG)])  # rising to the right


def _shard(r, c, size):
    """A convex angular shard: 5-6 corners on a stretched ellipse, turned near the scratch direction."""
    n = int(r.integers(5, 7))
    t = np.sort(r.uniform(0, 2 * np.pi, n))
    a = size * r.uniform(0.9, 1.5)
    b = size * r.uniform(0.45, 0.8)
    rot = _ANG * r.uniform(-0.2, 1.2) * (1 if r.random() < 0.7 else -0.6)
    E = np.c_[a * np.cos(t), -b * np.sin(t)]
    R = np.array([[np.cos(rot), np.sin(rot)], [-np.sin(rot), np.cos(rot)]])
    P = E @ R.T + c
    # keep it convex: the hull of its corners
    from scipy.spatial import ConvexHull
    return P[ConvexHull(P).vertices]


def _grid(seed, step, jit):
    r = np.random.default_rng(seed)
    pts = []
    for j, y in enumerate(np.arange(_TOP - 3, 128, step * 0.8)):
        for x in np.arange(-3 + (j % 2) * step / 2, 33, step):
            pts.append([x + r.uniform(-jit, jit), y + r.uniform(-jit, jit)])
    return r, np.array(pts)


def _charcoal(k):
    r, G = _grid(2601, 10.0, 3.0)
    for c in G:
        _put(k, _shard(r, c, r.uniform(5.5, 8.0)))


def _grey(k):
    r, G = _grid(2602, 10.0, 3.0)
    for c in G:
        if r.random() < 0.9:
            _put(k, _shard(r, c + [5.0, 2.0], r.uniform(4.6, 6.8)))


def _streak(c, length, w):
    """A thin tapering streak along the scratch direction: pointed at both ends, widest a third along."""
    n = np.array([-_DIR[1], _DIR[0]])
    a, b = c - _DIR * length / 2, c + _DIR * length / 2
    m = a + (b - a) * 0.35
    return np.array([a, m + n * w / 2, b, m - n * w / 2])


def _scratches(k, seed, count, lo, hi):
    r = np.random.default_rng(seed)
    for _ in range(count):
        c = np.array([r.uniform(-1, 31), r.uniform(_TOP, 126)])
        _put(k, _streak(c, r.uniform(lo, hi), r.uniform(0.12, 0.45)))


def _hatch(k):
    """Grey stripe patches, 0.45 units wide on a 0.9 pitch, steep (about 60 deg) or level, in small convex patches."""
    r = np.random.default_rng(2605)
    for _ in range(9):
        c = np.array([r.uniform(0, 26), r.uniform(_TOP + 2, 124)])
        patch = _shard(r, c, r.uniform(3.0, 4.4))
        ang = np.radians(60) if r.random() < 0.6 else 0.0
        d = np.array([np.cos(ang), -np.sin(ang)])
        n = np.array([-d[1], d[0]])
        for s in np.arange(-4, 4.01, 0.9):
            q = c + n * s
            band = np.array([q - d * 6 + n * 0.225, q + d * 6 + n * 0.225, q + d * 6 - n * 0.225, q - d * 6 - n * 0.225])
            B = _clip_convex(band, patch)
            if len(B) >= 3:
                _put(k, B)


@el(26, "Charcoal with red and gold slash lines over shard camo", SP, "panel", colors=_C26, role="a", mirror=True, z=8,
    texture=["none", 0, 0])
def _(k):
    for P in _shapes("red"):
        k.poly(P)


@el("026g", "Gold slash lines", SP, "panel", role="b", mirror=True, z=7)
def _(k):
    for P in _shapes("cream"):
        k.poly(P)


@el("026p", "Black side panels", PA, "panel", role="#020202", mirror=True, z=1)
def _(k):
    for S in _slices():
        k.poly(S)


@el("026c", "Charcoal camo shards", NA, "panel", role="m", mirror=True, z=2)
def _(k):
    _charcoal(k)


@el("026s", "Grey camo shards", NA, "panel", role="#4d4e55", mirror=True, z=3)
def _(k):
    _grey(k)


@el("026h", "Grey hatched patches", NA, "panel", role="#4d4e55", mirror=True, z=4)
def _(k):
    _hatch(k)


@el("026k", "Black scratches", NA, "panel", role="#020202", mirror=True, z=5)
def _(k):
    _scratches(k, 2603, 360, 1.0, 5.5)


@el("026l", "Grey scratches", NA, "panel", role="#4d4e55", mirror=True, z=6)
def _(k):
    _scratches(k, 2604, 300, 0.8, 3.0)
