"""Measure a flat reference design and fit its colour regions as Pen outlines.

  python -I fit.py IMAGE PALETTE.json OUT.json [--panel 800x1000]

PALETTE.json: [{"name": "navy", "rgb": [0, 40, 75]}, ...]. Every pixel goes to its nearest palette colour (after a small
median filter that removes fine texture lines). Each colour's regions are measured at sub-pixel accuracy
(skimage find_contours on a softened mask), grown 1 px so neighbours overlap instead of leaving hairline gaps,
then fitted:
  - true corners are found where the edge turns sharply;
  - between corners a straight run becomes one line, a curved run as FEW cubic curves as follow the edge within
    --tol px (bezfit.py: least-squares handles; a smooth Pen point only where one curve cannot follow the edge).
    Fewer Pen points make cleaner shapes, as when the owner draws them by hand.
OUT.json: {"w", "h", "regions": {name: [{"bez": [[x, y] | [x, y, c1x, c1y, c2x, c2y], ...], "hole": bool,
"area": px}]}} in panel units: one entry per Pen point, with the handles of the curve that leaves it.
This measures and fits geometry; nothing is traced as raw pixels.
"""
import argparse
import json

import os
import sys

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bezfit import fit_run as bez_run  # noqa: E402
from scipy.ndimage import binary_fill_holes, gaussian_filter
from skimage.measure import find_contours


def resample(c, step=1.0):
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(c, axis=0).T))]
    n = max(8, int(d[-1] / step))
    t = np.linspace(0, d[-1], n, endpoint=False)
    return np.c_[np.interp(t, d, c[:, 0]), np.interp(t, d, c[:, 1])]


def corners(p, k=9, thresh=28):
    n = len(p)
    a = p[(np.arange(n) - k) % n]
    b = p[(np.arange(n) + k) % n]
    d1 = np.arctan2(*(p - a).T[::-1])
    d2 = np.arctan2(*(b - p).T[::-1])
    turn = np.degrees(np.abs((d2 - d1 + np.pi) % (2 * np.pi) - np.pi))
    out = []
    for i in range(n):
        if turn[i] < thresh:
            continue
        w = [(i + j) % n for j in range(-k, k + 1)]
        if turn[i] >= max(turn[w]) and not any(abs(i - o) < k or n - abs(i - o) < k for o in out):
            out.append(i)
    return sorted(out)


def dev(seg, a, b):
    ch = b - a
    L = np.hypot(*ch)
    if L < 1e-6:
        return np.hypot(*(seg - a).T)
    return np.abs(ch[0] * (seg[:, 1] - a[1]) - ch[1] * (seg[:, 0] - a[0])) / L


def rdp(seg, tol):
    d = dev(seg, seg[0], seg[-1])
    i = int(np.argmax(d))
    if d[i] <= tol or len(seg) < 3:
        return [0, len(seg) - 1]
    l = rdp(seg[: i + 1], tol)
    r = rdp(seg[i:], tol)
    return l[:-1] + [i + k for k in r]


def fit_run(seg, tol):
    a, b = seg[0], seg[-1]
    # The few pixels next to a corner are rounded by the blur: judge straightness on the core of the edge.
    t = 5 if len(seg) > 24 else 0
    core = seg[t: len(seg) - t] if t else seg
    if dev(core, a, b).max() < 1.3:
        return [[a]]
    # A few long straight pieces meeting at blurred corners: keep them as straight lines with sharp corners.
    idx = rdp(core, 1.3)
    ps = [a] + [core[i] for i in idx[1:-1]] + [b]
    lens = [np.hypot(*(v - u)) for u, v in zip(ps, ps[1:])]
    if len(ps) <= 5 and min(lens) > 14:
        return [[q] for q in ps[:-1]]
    return bez_run(seg, tol=tol)


def sharp_corner(r, i, near=3, far=13, reach=30.0):
    """Where the two edges meeting at corner i really meet: each edge's line is fitted a few px away from the corner
    (blur rounds the corner itself, and cuts a thin spike short), then the lines are intersected."""
    n = len(r)
    a = r[[(i - k) % n for k in range(near, far)]]
    b = r[[(i + k) % n for k in range(near, far)]]
    def line(q):
        c = q.mean(0)
        u = np.linalg.svd(q - c)[2][0]
        return c, u
    (ca, ua), (cb, ub) = line(a), line(b)
    den = ua[0] * ub[1] - ua[1] * ub[0]
    if abs(den) < 0.05:  # nearly parallel: keep the measured point
        return r[i]
    t = ((cb[0] - ca[0]) * ub[1] - (cb[1] - ca[1]) * ub[0]) / den
    x = ca + ua * t
    return x if np.hypot(*(x - r[i])) < reach else r[i]


def inside(pt, poly):
    x, y = pt
    xs, ys = poly[:, 0], poly[:, 1]
    j = np.roll(np.arange(len(poly)), 1)
    c = ((ys > y) != (ys[j] > y)) & (x < (xs[j] - xs) * (y - ys) / (ys[j] - ys + 1e-12) + xs)
    return c.sum() % 2 == 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("image")
    ap.add_argument("palette")
    ap.add_argument("out")
    ap.add_argument("--panel", default="800x1000")
    ap.add_argument("--median", type=int, default=5)
    ap.add_argument("--tol", type=float, default=1.0, help="largest distance (px) between the fitted curve and the measured edge")
    ap.add_argument("--turn", type=float, default=28.0, help="smallest turn (degrees) that counts as a corner")
    ap.add_argument("--min-area", type=float, default=60)
    ap.add_argument("--grow", type=float, default=1.0)
    ap.add_argument("--absorb", action="append", default=[], help="INTO:FROM:MAXAREA: small FROM blobs touching INTO become INTO (e.g. stars drawn on a band separately)")
    ap.add_argument("--area", action="append", default=[], help="NAME=COLOUR+COLOUR@X,Y[:CLOSE[:OPEN[:TOL[:TURN]]]]: one region made of those colours, connected to that point (e.g. a textured field); CLOSE px bridges thin lines drawn across it")
    a = ap.parse_args()
    PW, PH = map(float, a.panel.split("x"))
    im = cv2.cvtColor(cv2.imread(a.image), cv2.COLOR_BGR2RGB)
    if a.median > 1:
        im = cv2.medianBlur(im, a.median)
    h, w = im.shape[:2]
    pal = json.load(open(a.palette))
    lab = cv2.cvtColor(im, cv2.COLOR_RGB2LAB).reshape(-1, 3).astype(float)
    plab = cv2.cvtColor(np.array([[p["rgb"] for p in pal]], np.uint8), cv2.COLOR_RGB2LAB)[0].astype(float)
    cls = np.argmin(((lab[:, None, :] - plab[None]) ** 2).sum(-1), axis=1).reshape(h, w)
    sx, sy = PW / w, PH / h
    regions = {}
    names = [p["name"] for p in pal]
    for spec in a.absorb:
        into, frm, mx = spec.split(":")
        ii, fi = names.index(into), names.index(frm)
        n_, lab_, st_, _ = cv2.connectedComponentsWithStats((cls == fi).astype(np.uint8))
        grown = cv2.dilate((cls == ii).astype(np.uint8), np.ones((5, 5), np.uint8))
        for k in range(1, n_):
            if st_[k, 4] > float(mx):
                continue
            blob = (lab_ == k).astype(np.uint8)
            ring = cv2.dilate(blob, np.ones((7, 7), np.uint8)).astype(bool) & ~blob.astype(bool)
            # Only blobs set inside the band: most of the ring around them is the band (or another colour, not FROM).
            if (cls[ring] == ii).mean() > 0.45 and (cls[ring] == fi).mean() < 0.1:
                cls[blob == 1] = ii
    jobs = [(p["name"], (cls == ci).astype(np.uint8), True) for ci, p in enumerate(pal)]
    area_fit = {}
    for spec in a.area:
        nm, rest = spec.split("=")
        cl, seed = rest.split("@")
        opts = seed.split(":")
        seed = opts[0]
        close = int(opts[1]) if len(opts) > 1 else 5
        opn = int(opts[2]) if len(opts) > 2 else close
        area_fit[nm] = (float(opts[3]) if len(opts) > 3 else a.tol, float(opts[4]) if len(opts) > 4 else 28.0)
        sxp, syp = map(int, seed.split(","))
        m = np.isin(cls, [names.index(c) for c in cl.split("+")]).astype(np.uint8)
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (close, close)))
        m = binary_fill_holes(m).astype(np.uint8)
        m = cv2.morphologyEx(m, cv2.MORPH_OPEN, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (opn, opn)))
        _, lab_ = cv2.connectedComponents(m)
        jobs.append((nm, (lab_ == lab_[syp, sxp]).astype(np.uint8), False))
    for name, m0, report in jobs:
        p = {"name": name}
        tol, turn = area_fit.get(name, (a.tol, a.turn))
        sel = im.reshape(-1, 3)[m0.ravel() == 1]
        if len(sel) and report:
            print(p["name"], "measured colour #%02x%02x%02x" % tuple(int(v) for v in np.median(sel, axis=0)), "share", round(len(sel) / (w * h), 3))
        m = cv2.morphologyEx(m0, cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
        # Extend the colours 8 px past the image edge, so a shape cut by the edge stays sharp there; clamped back below.
        soft = np.pad(gaussian_filter(np.pad(m.astype(float), 8, mode="edge"), 1.0), 2)
        # Grow the region by `grow` px: the 0.5 level of a softened mask sits on the edge; a lower level sits outside it.
        level = 0.5 - 0.25 * a.grow
        cs = [np.clip(c[:, ::-1] - 10, 0, [w, h]) for c in find_contours(soft, level)]
        cs = [c for c in cs if len(c) > 12]
        areas = [abs(0.5 * np.sum(c[:, 0] * np.roll(c[:, 1], 1) - np.roll(c[:, 0], 1) * c[:, 1])) for c in cs]
        out = []
        ncorner = 0
        for i, c in enumerate(cs):
            if areas[i] < a.min_area:
                continue
            depth = sum(1 for j, o in enumerate(cs) if j != i and areas[j] > areas[i] and inside(c[0], o))
            r = resample(c)
            cn = corners(r, thresh=turn)
            if areas[i] >= a.min_area:
                ncorner += len(cn)
            if not cn:
                cn = [0]
                smooth_loop = True
            else:
                smooth_loop = False
            bez = []
            sharp = {c: sharp_corner(r, c) for c in cn}
            for k, s in enumerate(cn):
                e = cn[(k + 1) % len(cn)]
                seg = r[s:e + 1] if e > s else np.r_[r[s:], r[: e + 1]]
                if len(cn) > 0 and len(seg) > 12:
                    # The corner where its edges meet; the blurred samples beside it left out of the fit.
                    seg = np.vstack([sharp[s][None], seg[3:-3], sharp[e][None]])
                if smooth_loop:
                    # No corner: one closed smooth outline, starting where it bends most.
                    seg = np.r_[r, r[:1]]
                    segs = bez_run(seg, tol=tol, closed=True)
                else:
                    segs = fit_run(seg, tol)
                for sg in segs:
                    bez.append([round(float(v), 2) for q in sg for v in (q[0] * sx, q[1] * sy)])
            out.append({"bez": bez, "hole": depth % 2 == 1, "area": round(float(areas[i]))})
        regions[p["name"]] = out
        print(p["name"], len(out), "regions", sum(len(o["bez"]) for o in out), "Pen points,", ncorner, "of them corners")
    json.dump({"w": PW, "h": PH, "regions": regions}, open(a.out, "w"))


if __name__ == "__main__":
    main()
