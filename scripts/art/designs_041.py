"""Design 41: pale blue barbed blades around a white shard-camo body on royal and navy shard camo
(reference "esport template/images/058_1086212003897015141.jpg", 412 x 555 px). Asymmetric: nothing mirrored.

Numbers are measured on the reference's pixels, panel units by x * 100/412, y * 125/555. Scratch: scratchpad d041/.
  zones     grey > 130 (half way from navy to the blade colour) splits the image cleanly: one big light region (the
            white body, an S-shaped "leaf" from the top edge to the left edge and the hem, 52.9% of the panel) and 9
            pale blade regions (9.5%); the rest is the dark camo. Both outlined with checks/fit_shapes_d041.py (a copy that takes a soft membership map):
            smooth Bezier runs with sharp barb tips, worst fit 0.50 px (ref_data/d041.json). Outlines that reach the
            image border are run on past the panel edge.
  colours   flat levels only (3x3 flat-pixel histograms): blades #dfe9fb; light zone white #f9fbfd, pale #d0ddfb,
            light blue #b8c9fb; dark zone navy #002078 (the base), mid #1a3aa1, royal #204bce, bright #4169e2.
            Cover (nearest-colour classes inside each zone): light 55.6 / 26.0 / 18.4 %, dark navy 35.5, mid 28.1,
            royal 18.5, bright 17.9 %.
  camo      my own shard camo, tuned to those cover fractions and to the measured sizes (shard areas: median 5-16,
            p90 20-50 square units): convex slabs, spikes, notched arrowheads and 2-3 point bursts, flecks
            (splatter clusters, 0.3-0.9 units), and hatched patches: light zone stripes rising at 50 deg (period
            1.2-1.9 units, Fourier peaks) and fine near-level stripes rising 7-8 deg, period 0.70 units (light and
            dark zones). Light-zone marks are clipped to the fitted light outline (a mark the outline would cut in two
            is left out); dark marks lie under it; navy flecks are kept only where they show (on mid slabs).
  check     at the reference's pixels: IoU light body 0.996, blades 0.958, dark area 0.985; cover light 55.7 / 26.7 /
            17.6 %, dark 34.0 / 27.7 / 19.1 / 19.3 % (reference 55.6 / 26.0 / 18.4 and 35.5 / 28.1 / 18.5 / 17.9).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import NA

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d041.json")) as _f:
    _D = json.load(_f)

_C41 = ["#002078", "#dfe9fb", "#f9fbfd", "#ffffff"]
_MID, _ROY, _BRI = "#1a3aa1", "#204bce", "#4169e2"
_PALE, _LBL = "#d0ddfb", "#b8c9fb"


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
    # fit_shapes puts pixel centres on whole numbers; the panel has them at +0.5 px
    P = np.array(pts) + [0.5 * 100 / _D["W"], 0.5 * 125 / _D["H"]]
    # sides closed along the image border run on past the panel edge
    P[P[:, 0] < 0.15, 0] = -1.5
    P[P[:, 0] > 99.85, 0] = 101.5
    P[P[:, 1] < 0.15, 1] = -1.5
    P[P[:, 1] > 124.85, 1] = 126.5
    return P


def _area(P):
    P = np.asarray(P)
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


def _clip_half(P, n, c):
    """Sutherland-Hodgman: keep n.p >= c."""
    out = []
    P = np.asarray(P, float)
    f = P @ n - c
    for i in range(len(P)):
        p, q, fp, fq = P[i - 1], P[i], f[i - 1], f[i]
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out) if out else np.zeros((0, 2))


def _clip_convex(P, C):
    """P (any simple polygon) cut to the convex polygon C."""
    C = np.asarray(C, float)
    if _area(C) < 0:
        C = C[::-1]
    for i in range(len(C)):
        if len(P) < 3:
            return np.zeros((0, 2))
        p, q = C[i - 1], C[i]
        d = q - p
        nrm = np.array([-d[1], d[0]])
        P = _clip_half(P, nrm, nrm @ p)
    return P


# The top-right blade and a light sliver of the body on the right edge beside it (x 400-412, y 34-131 px) touch,
# with a dark wedge between them. Their meeting edge (blade #dfe9fb against white, low contrast) was row scanned:
# x = 417.68 - 0.1692 y px (y 42-75 px, within 1.2 px), down to the wedge's tip (404.6, 77); below it the sliver
# keeps right of x 404.6 px and ends at the wedge's foot (y 131.5 px). The two were fitted apart on either side of
# that edge; the sliver runs 0.6 px on under the blade, so no seam can open between them.
_ZONE = _outline(_D["zone"][0])
_LIGHT = [_ZONE] + [_outline(r) for r in _D["strip"] if not r["hole"]]
_BLADES = [_outline(r) for r in _D["blades"] if not r["hole"]]


# ───────── the light zone as a signed-distance raster (10 px per unit), to sort marks in / out / crossing ─────────
_R = 10


def _zone_field():
    import cv2
    m = np.zeros((131 * _R, 106 * _R), np.uint8)
    for P in _LIGHT:
        cv2.fillPoly(m, [np.round((P + 3) * _R * 16).astype(np.int32)], 1, cv2.LINE_8, shift=4)
    inside = cv2.distanceTransform(m, cv2.DIST_L2, 5)
    outside = cv2.distanceTransform(1 - m, cv2.DIST_L2, 5)
    return (inside - outside) / _R


_SD = _zone_field()


def _sd(P):
    P = np.asarray(P, float)
    i = np.clip(np.round((P[:, 1] + 3) * _R).astype(int), 0, _SD.shape[0] - 1)
    j = np.clip(np.round((P[:, 0] + 3) * _R).astype(int), 0, _SD.shape[1] - 1)
    return _SD[i, j]


def _edge_samples(P, step=0.3):
    P = np.asarray(P, float)
    out = []
    for a, b in zip(P, np.roll(P, -1, 0)):
        n = max(1, int(np.hypot(*(b - a)) / step))
        out.append(a + (b - a) * np.linspace(0, 1, n, endpoint=False)[:, None])
    return np.vstack(out)


def _in_zone(P):
    """P (convex) inside the light zone: returned whole, cut to the zone outline, or dropped."""
    s = _sd(_edge_samples(P))
    if s.min() > 0.15:
        return [P]
    if s.max() < -0.15:
        return []
    out = []
    for Z in _LIGHT:
        Q = _clip_convex(Z, P)
        if len(Q) >= 3 and abs(_area(Q)) > 1e-3:
            if _pieces(Q) > 1:
                # the outline cut the mark into separate parts (across a barb): the clip would join them with
                # zero-width bridges that show as hairlines, so the mark is left out
                return []
            out.append(Q)
    return out


def _pieces(Q):
    """How many separate parts a clipped outline has (drawn at 20 px per unit)."""
    import cv2
    Q = np.asarray(Q, float)
    lo = Q.min(0) - 0.5
    sz = np.ceil((Q.max(0) - lo + 0.5) * 20).astype(int) + 1
    m = np.zeros((sz[1], sz[0]), np.uint8)
    cv2.fillPoly(m, [np.round((Q - lo) * 20 * 16).astype(np.int32)], 1, cv2.LINE_8, shift=4)
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((2, 2), np.uint8))
    return cv2.connectedComponents(m, connectivity=8)[0] - 1


def _not_deep_in_zone(P):
    return _sd(np.asarray(P, float)).min() < 0.3


# ───────── my shard camo ─────────

def _darts(seed, n, r, box, keep=None):
    """n dart-thrown centres at least r apart in box (x0, y0, x1, y1), optional keep(p) test."""
    g = np.random.default_rng(seed)
    pts = []
    tries = 0
    while len(pts) < n and tries < n * 60:
        tries += 1
        p = g.uniform(box[:2], box[2:])
        if keep is not None and not keep(p):
            continue
        if pts and np.min(np.hypot(*(np.array(pts) - p).T)) < r:
            continue
        pts.append(p)
    return np.array(pts)


def _dir(th):
    return np.array([np.cos(th), np.sin(th)]), np.array([-np.sin(th), np.cos(th)])


def _spike(c, L, w, th):
    d, n = _dir(th)
    b = c - d * L * 0.38
    return [np.array([c + d * L * 0.62, b + n * w / 2, b - n * w / 2])]


def _arrow(c, L, w, th, notch):
    """A notched arrowhead as two triangles meeting along the notch line."""
    d, n = _dir(th)
    b = c - d * L * 0.38
    T, N = c + d * L * 0.62, b + d * L * notch
    return [np.array([T, b + n * w / 2, N]), np.array([T, N, b - n * w / 2])]


def _burst(c, L, w, th, k, g):
    """k spikes leaving one base point in a spread fan."""
    out = []
    for i in range(k):
        a = th + (i - (k - 1) / 2) * g.uniform(0.45, 0.9)
        d, n = _dir(a)
        Li = L * g.uniform(0.6, 1.0)
        out.append(np.array([c + d * Li, c - d * w * 0.4 + n * w / 2, c - d * w * 0.4 - n * w / 2]))
    return out


def _slab(c, a, b, th, g):
    """A convex angular slab: 3-4 corners, one per sector of a long turned ellipse (long straight sides)."""
    nv = int(g.integers(3, 5))
    t = (np.arange(nv) + g.uniform(0.15, 0.85, nv)) * 2 * np.pi / nv + g.uniform(0, 2 * np.pi)
    d, n = _dir(th)
    return [np.array([c + d * a * np.cos(u) + n * b * np.sin(u) for u in t])]


def _fleck(c, r, th, g):
    """A small splatter fleck: a turned 7-sided ellipse (at least 0.5 units across, so the 0.1-unit path
    precision keeps its shape)."""
    u = np.linspace(0, 2 * np.pi, 7, endpoint=False)
    d, n = _dir(th)
    a, b = r, r * g.uniform(0.35, 0.75)
    return [np.array([c + d * a * np.cos(v) + n * b * np.sin(v) for v in u])]


def _hatch(patch, th, period, duty, g, dash=(3.0, 9.0), gap=(0.5, 1.6)):
    """Stripes at angle th (period, duty) cut to the convex patch, each broken into dashes (lengths dash, gaps
    gap) like the reference's worn hatching."""
    d, n = _dir(th)
    c = patch.mean(0)
    R = np.max(np.hypot(*(patch - c).T)) + 1
    out = []
    h = period * duty / 2
    for s in np.arange(-R, R + period, period):
        q = c + n * s
        t = -R - g.uniform(0, dash[1])
        while t < R:
            t1 = t + g.uniform(*dash)
            band = np.array([q + d * t + n * h, q + d * t1 + n * h, q + d * t1 - n * h, q + d * t - n * h])
            B = _clip_convex(band, patch)
            if len(B) >= 3 and abs(_area(B)) > 0.02:
                out.append(B)
            t = t1 + g.uniform(*gap)
    return out


def _theta(g, bias, share=0.35):
    """Mark direction: uniform, with a share pulled to the flow direction (rising at ~50 deg, either way)."""
    if g.random() < share:
        return bias + g.normal(0, 0.25) + (np.pi if g.random() < 0.5 else 0)
    return g.uniform(0, 2 * np.pi)


_FLOW = np.radians(-50)  # rising to the right at 50 deg (the light hatch and many shards)
_BOX = np.array([-3, -3, 103, 128])


def _dark_marks(seed, n, r, kind):
    """Marks for the dark zone: centres anywhere except deep inside the light zone."""
    g = np.random.default_rng(seed)
    C = _darts(seed + 1, n, r, _BOX, keep=lambda p: _sd([p])[0] < 4)
    out = []
    for c in C:
        out += kind(c, g)
    return [P for P in out if _not_deep_in_zone(P)]


def _light_marks(seed, n, r, kind):
    g = np.random.default_rng(seed)
    C = _darts(seed + 1, n, r, _BOX, keep=lambda p: _sd([p])[0] > -3)
    out = []
    for c in C:
        for P in kind(c, g):
            out += _in_zone(P)
    return out


def _mix_slab_spike(big, small, p_slab, p_arrow, p_burst):
    def kind(c, g):
        th = _theta(g, _FLOW)
        u = g.random()
        if u < p_slab:
            a = g.uniform(*big)
            return _slab(c, a, a * g.uniform(0.25, 0.55), th, g)
        L = g.uniform(*small)
        w = L * g.uniform(0.22, 0.4)
        u -= p_slab
        if u < p_arrow:
            return _arrow(c, L, w * 1.6, th, g.uniform(0.25, 0.45))
        if u < p_arrow + p_burst:
            return _burst(c, L, w, th, int(g.integers(2, 4)), g)
        return _spike(c, L, w, th)
    return kind


def _flecks(seed, clusters, per, spread, rr, keep):
    g = np.random.default_rng(seed)
    C = _darts(seed + 1, clusters, 4.0, _BOX, keep=keep)
    out = []
    for c in C:
        for _ in range(int(g.integers(per // 2, per + 1))):
            p = c + g.normal(0, spread, 2)
            out += _fleck(p, g.uniform(*rr), g.uniform(0, np.pi), g)
    return out


def _hatches(seed, n, size, angles, keep, dash=(3.0, 9.0), gap=(0.5, 1.6)):
    g = np.random.default_rng(seed)
    C = _darts(seed + 1, n, size * 1.5, _BOX, keep=keep)
    out = []
    for c in C:
        th, per, duty = angles[int(g.integers(len(angles)))]
        a = g.uniform(size * 0.7, size * 1.3)
        patch = _slab(c, a, a * g.uniform(0.5, 0.9), _theta(g, th, 0.6), g)[0]
        if _area(patch) < 0:
            patch = patch[::-1]
        out += _hatch(patch, th + g.normal(0, 0.03), per, duty, g, dash, gap)
    return out


_CACHE = {}


def _raster(polys):
    """A layer's marks as a mask on the signed-distance grid (10 px per unit)."""
    import cv2
    m = np.zeros(_SD.shape, np.uint8)
    for P in polys:
        cv2.fillPoly(m, [np.round((np.asarray(P) + 3) * _R * 16).astype(np.int32)], 1, cv2.LINE_8, shift=4)
    return m > 0


def _hit(mask, P):
    """The mark's centre lies on the mask."""
    c = np.asarray(P, float).mean(0)
    i, j = int(round((c[1] + 3) * _R)), int(round((c[0] + 3) * _R))
    return 0 <= i < mask.shape[0] and 0 <= j < mask.shape[1] and bool(mask[i, j])


def _layers():
    if _CACHE:
        return _CACHE
    L = _CACHE
    deep_dark = lambda p: _sd([p])[0] < 3  # noqa: E731
    in_light = lambda p: _sd([p])[0] > -1  # noqa: E731
    # dark zone, bottom to top: mid slabs, navy flecks and fine hatching on them, royal, bright spikes
    L["mid"] = _dark_marks(4101, 140, 3.6, _mix_slab_spike((5.0, 10.0), (10, 20), 0.75, 0.1, 0.03))
    L["royal"] = _dark_marks(4121, 62, 5.0, _mix_slab_spike((4.0, 9.0), (11, 22), 0.45, 0.25, 0.06))
    L["bright"] = _dark_marks(4131, 39, 5.5, _mix_slab_spike((3.0, 6.0), (11, 22), 0.15, 0.2, 0.05))
    mid, top = _raster(L["mid"]), _raster(L["royal"] + L["bright"])
    # navy marks only show on the mid slabs (navy on the navy ground, or under royal / bright, is invisible)
    shows = lambda P: _hit(mid, P) and not _hit(top, P) and _sd(P).max() < 0.3  # noqa: E731
    L["navy"] = [P for P in _flecks(4111, 110, 22, 1.8, (0.28, 0.55), deep_dark) + _hatches(4112, 14, 6.5, [(np.radians(-8), 0.70, 0.5)], deep_dark) if shows(P)]
    # light zone: white body, pale slabs, white flecks on them, light blue spikes, flecks and hatching
    L["pale"] = _light_marks(4141, 66, 5.5, _mix_slab_spike((5.0, 11.0), (12, 24), 0.7, 0.12, 0.04))
    pale = _raster(L["pale"])
    L["lblue"] = (_light_marks(4161, 52, 4.6, _mix_slab_spike((3.0, 6.0), (9, 18), 0.35, 0.3, 0.05))
                  + [Q for P in _flecks(4162, 60, 14, 1.8, (0.3, 0.7), in_light) for Q in _in_zone(P)]
                  + [Q for P in _hatches(4163, 6, 11.0, [(_FLOW, 1.9, 0.42), (_FLOW, 1.55, 0.42), (_FLOW, 1.2, 0.45), (np.radians(-7), 0.72, 0.5)], in_light, (6.0, 16.0), (0.4, 1.2))
                     for Q in _in_zone(P)])
    blue = _raster(L["lblue"])
    # white flecks only show on the pale slabs
    L["white"] = [P for P in _flecks(4151, 40, 12, 1.4, (0.3, 0.55), lambda p: _sd([p])[0] > 1)
                  if _hit(pale, P) and not _hit(blue, P) and _sd(P).min() > 0.1]
    return L


def _put(k, polys):
    for P in polys:
        if len(P) >= 3:
            k.poly(P)


@el(41, "Pale barbed blades on white and royal shard camo", BL, "panel", colors=_C41, role="a", mirror=False, z=20,
    texture=["none", 0, 0])
def _(k):
    _put(k, _BLADES)


@el("041m", "Mid blue camo slabs", NA, "panel", role=_MID, mirror=False, z=1)
def _(k):
    _put(k, _layers()["mid"])


@el("041n", "Navy flecks and fine hatching", NA, "panel", role="m", mirror=False, z=2)
def _(k):
    _put(k, _layers()["navy"])


@el("041r", "Royal blue camo shards", NA, "panel", role=_ROY, mirror=False, z=3)
def _(k):
    _put(k, _layers()["royal"])


@el("041s", "Bright blue spikes", SH, "panel", role=_BRI, mirror=False, z=4)
def _(k):
    _put(k, _layers()["bright"])


@el("041w", "White body", PA, "panel", role="b", mirror=False, z=10)
def _(k):
    _put(k, _LIGHT)


@el("041p", "Pale camo slabs on the white body", NA, "panel", role=_PALE, mirror=False, z=11)
def _(k):
    _put(k, _layers()["pale"])


@el("041f", "White flecks", NA, "panel", role="b", mirror=False, z=12)
def _(k):
    _put(k, _layers()["white"])


@el("041l", "Light blue spikes, splatter and hatching", NA, "panel", role=_LBL, mirror=False, z=13)
def _(k):
    _put(k, _layers()["lblue"])
