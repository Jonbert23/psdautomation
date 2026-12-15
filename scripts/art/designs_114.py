"""Design 114: white jersey with deep purple liquid marble pouring down the right side and across the hem, a pale
lavender marble layer under it spreading over the lower left.

Reference 188_4592123642097585728.jpg (697 x 980 px), not mirrored. The mark, "SPONSOR" and "SPORT" are left out.
Measured on the reference (panel units = x*100/W, y*125/H):
  colours   white #ffffff, purple #4d3485, lavender #cecbe7 (medians of the clearly classified pixels);
            shares 74.0% white, 14.7% lavender, 11.3% purple
  where     the local share of purple and of purple + lavender, in 2-unit cells blurred 6 units
            (ref_data/d114dens.json): purple 40-50% down the right edge from the top, spreading left across the hem
            from y ~75; lavender over the lower left from y ~55; the top left two thirds white
  marble    TEXTURE: my own, seeded; nothing of the reference's marks. Paint laid as wobbling rings 22 units apart
            round the top-left corner (a near-triangle profile, plus faint 2.5-unit noise) is stirred by a smooth flow
            (a swirl from 9-unit noise plus a sweep round that corner, 110 small steps of at most 1 unit), which draws
            it out into folded liquid ribbons with tapering ends, as real marbling does. Purple is where the stirred
            field passes the local threshold that gives the measured purple share (corrected six rounds so the share
            holds where paint gathered); lavender is the same field shifted 0.8 units down-left, cut at the measured
            purple + lavender share, so it peeks out beside the purple like the reference's shadow layer and fills
            the lower left on its own. Result: 72.9 / 16.0 / 11.1% white / lavender / purple (ref 74.1 / 14.6 / 11.3).
            Outlines: the zero line of each layer's continuous field (smoothed 0.45 units) on a 0.125-unit grid, islands
            and gaps under 3 square units dropped, smoothed along its length; generated once and cached in
            ref_data/d114.json (delete it to regenerate).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import NA

_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
_C114 = ["#ffffff", "#4d3485", "#cecbe7", "#141414"]


SWEEP = float(os.environ.get("D114_SWEEP", 0.6))
LAM = float(os.environ.get("D114_LAM", 22.0))


def _generate114(seed=5):
    import cv2
    from scipy.ndimage import gaussian_filter, gaussian_filter1d, map_coordinates
    from scipy.special import ndtri
    from skimage.measure import find_contours
    S, M = 8, 30                       # grid px per unit; margin (units) so stirred paint never comes from outside
    H, W = (125 + 2 * M) * S, (100 + 2 * M) * S
    rng = np.random.default_rng(seed)

    def nz(sig):
        f = gaussian_filter(rng.standard_normal((H, W)).astype(np.float32), sig * S, mode="mirror")
        return f / f.std()

    psi = nz(9.0)
    gy, gx = np.gradient(psi)
    # plus a sweep round the top-left corner (stream function = distance from it): paint is drawn down the right
    # side and along the hem, as in the reference; its speed falls off with nothing, so it shears the paint
    Yc, Xc = np.mgrid[0:H, 0:W].astype(np.float32)
    psi = psi + SWEEP * np.median(np.hypot(gx, gy)) * np.hypot(Xc - M * S, Yc - M * S)
    gy, gx = np.gradient(psi)
    vx, vy = gy, -gx                   # divergence-free swirl
    dt = S / np.hypot(vx, vy).max()    # at most 1 unit per step
    Y, X = np.mgrid[0:H, 0:W].astype(np.float32)
    cx, cy = X.copy(), Y.copy()
    for _ in range(110):               # trace each point back along the flow
        ux = map_coordinates(vx, [cy, cx], order=1, mode="mirror")
        uy = map_coordinates(vy, [cy, cx], order=1, mode="mirror")
        cx -= dt * ux
        cy -= dt * uy
    # the paint before stirring: rings of paint round the top-left corner, LAM apart, wobbling (so each ring
    # varies in width), as marbling starts from laid-down lines
    r0 = np.hypot(Xc - M * S, Yc - M * S) / S
    f0 = 2 / np.pi * np.arcsin(0.995 * np.sin(2 * np.pi * (r0 / LAM + 0.35 * nz(6.0)))) + 0.15 * nz(2.5)  # near-triangle: no flat tops
    f = map_coordinates(f0, [cy, cx], order=3, mode="mirror")[M * S:-M * S, M * S:-M * S]
    f2 = map_coordinates(f0, [cy + 0.8 * S, cx - 0.8 * S], order=3, mode="mirror")[M * S:-M * S, M * S:-M * S]
    def normal(g):  # rank -> standard normal, so the thresholds below start from the right quantiles
        u = (np.argsort(np.argsort(g.ravel())).reshape(g.shape) + 0.5) / g.size
        return ndtri(u).astype(np.float32)

    f, f2 = normal(f), normal(f2)
    h, w = f.shape
    with open(os.path.join(_DIR, "d114dens.json")) as fh:
        dens = json.load(fh)

    def dmap(a):  # 2-unit cells (centres at 1, 3, ...) to the grid
        a = np.asarray(a, np.float32)
        yy = (np.arange(h) + 0.5) / S / 2 - 0.5
        xx = (np.arange(w) + 0.5) / S / 2 - 0.5
        YY, XX = np.meshgrid(yy, xx, indexing="ij")
        return gaussian_filter(np.clip(map_coordinates(a, [YY, XX], order=3, mode="nearest"), 0, 1), 1.5 * S, mode="nearest")  # smooth: no creases

    pd, pu = dmap(dens["pd"]), dmap(dens["pu"])
    def cut(g, share):
        """Threshold map giving the measured local share: start from the normal quantile, then correct it where
        the stirred paint gathered or thinned (share of g > T blurred 6 units, six rounds)."""
        T = ndtri(np.clip(1 - share, 1e-4, 1 - 1e-4))
        for _ in range(6):
            got = gaussian_filter((g > T).astype(np.float32), 6 * S, mode="nearest")
            T = T - 1.5 * (share - got) * np.clip(share / 0.03, 0, 1)
        return g - T

    fields = {"purple": cut(f, pd), "lavender": cut(f2, pu)}
    out = {}
    pad = 3 * S
    for name, F in fields.items():
        # the edge is read off the continuous field (sub-pixel), lightly smoothed (0.3 units) so the stirring's
        # grid sampling leaves no kinks; islands and gaps under 3 square units are pushed across the cut
        F = gaussian_filter(np.clip(F, -1.5, 1.5), 0.45 * S, mode="nearest")
        for val, area in ((1, 3.0), (0, 3.0)):
            mm = ((F > 0) == bool(val)).astype(np.uint8)
            n, lab, st, _ = cv2.connectedComponentsWithStats(mm, connectivity=8 if val else 4)
            small = np.isin(lab, np.nonzero(st[:, 4] < area * S * S)[0]) & (mm > 0)
            if small.any():  # a smooth push (no corners): the bump is the crumb blurred 0.4 units
                bump = np.clip(gaussian_filter(small.astype(np.float32), 0.4 * S) * 4, 0, 1)
                F = F - bump * 1.8 * (1 if val else -1)
        G = gaussian_filter(F, 0.2 * S, mode="nearest")
        G = np.pad(np.pad(G, pad - 1, mode="edge"), 1, constant_values=-1.0)  # shapes run 3 units past the edges
        rings = []
        for C in find_contours(G, 0.0):
            P = np.c_[(C[:, 1] - pad + 0.5) / S, (C[:, 0] - pad + 0.5) / S]
            closed = np.allclose(P[0], P[-1])
            if closed:
                P = P[:-1]
            if len(P) < 10:
                continue
            P = np.c_[gaussian_filter1d(P[:, 0], 2.5, mode="wrap"), gaussian_filter1d(P[:, 1], 2.5, mode="wrap")]
            a = 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
            if abs(a) < 0.5:
                continue
            rings.append(np.round(P[::2], 2).tolist())
        out[name] = rings
    return out


_CACHE = os.path.join(_DIR, "d114.json")
if not os.path.exists(_CACHE):
    _g = _generate114()
    _tmp = f"{_CACHE}.{os.getpid()}.tmp"
    with open(_tmp, "w") as _fh:
        json.dump(_g, _fh, separators=(",", ":"))
    os.replace(_tmp, _CACHE)
with open(_CACHE) as _fh:
    _D = json.load(_fh)


def _layer(k, rings):
    """Rings drawn outermost first: shapes added, holes cut (nesting depth by containment)."""
    import cv2
    R = [np.asarray(P, np.float32) for P in rings]
    box = [(P.min(0), P.max(0)) for P in R]
    depth = []
    for i, P in enumerate(R):
        p = (float(P[0, 0]), float(P[0, 1]))
        depth.append(sum(1 for j in range(len(R)) if j != i and (box[j][0] <= P[0]).all() and (P[0] <= box[j][1]).all()
                         and cv2.pointPolygonTest(R[j].reshape(-1, 1, 2), p, False) > 0))
    for d in range(max(depth) + 1 if depth else 0):
        for P, dd in zip(R, depth):
            if dd == d:
                (k.poly if d % 2 == 0 else k.cut)(P)


@el(114, "Purple liquid marble pour", NA, "panel", colors=_C114, role="a", mirror=False, z=2,
    texture=["none", 0, 0])
def _(k):
    _layer(k, _D["purple"])


@el("114b", "Lavender marble layer", NA, "panel", role="b", mirror=False, z=1)
def _(k):
    _layer(k, _D["lavender"])
