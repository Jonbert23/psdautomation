"""Measure one band (a stripe of a design) by its two edges and fit it with as few Pen points as it needs.

Row by row from a seed point inside the band, walk left and right while the pixels belong to the band; a thin line
of another colour drawn across it (up to --skip px) is stepped over, anything wider or the background stops the walk.
Each edge becomes one run of samples, fitted with bezfit (few curves, handles fitted); the band closes at its top
tip and along the image edge it runs out of. The result is added to a fit.py JSON as one region.

    python -I band.py IMAGE FIT.json NAME X,Y --inside "R>35" [--skip 10] [--tol 1.2]

--inside: a test on the median-filtered R, G, B channels, e.g. "R>35 and min<240" (min = darkest channel).
"""
import argparse
import json
import os
import sys

import cv2
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bezfit import fit_run  # noqa: E402

ap = argparse.ArgumentParser()
ap.add_argument("image"); ap.add_argument("fit"); ap.add_argument("name"); ap.add_argument("seed")
ap.add_argument("--inside", default="R>35 and min<240")
ap.add_argument("--skip", type=int, default=10)
ap.add_argument("--tol", type=float, default=1.2)
ap.add_argument("--median", type=int, default=5)
ap.add_argument("--min-width", type=float, default=3)
ap.add_argument("--sigma", type=float, default=4.0, help="smoothing along each measured edge (px) before fitting")
ap.add_argument("--step", type=float, default=8.0, help="a jump of the right edge larger than this (px) between rows: above it the edge is hidden; one curve runs from there to the tip")
o = ap.parse_args()
im = cv2.cvtColor(cv2.imread(o.image), cv2.COLOR_BGR2RGB)
im = cv2.medianBlur(im, o.median).astype(int)
H, W = im.shape[:2]
R, G, B = im[:, :, 0], im[:, :, 1], im[:, :, 2]
MN = im.min(axis=2)
env = {"R": R, "G": G, "B": B, "MN": MN}
band = np.ones((H, W), bool)
for cond in o.inside.replace("min", "MN").split(" and "):
    band &= eval(cond, {"__builtins__": {}}, env)
sx0, sy0 = map(int, o.seed.split(","))


def walk(y, x, d):
    """Edge position (sub-pixel) walking from x in direction d along row y."""
    gap = 0
    last = x
    while 0 <= x + d < W:
        x += d
        if band[y, x]:
            last, gap = x, 0
        else:
            gap += 1
            if gap > o.skip:
                break
    if not (0 <= x + d < W) and gap == 0:
        return float(0 if d < 0 else W), True
    return last + 0.5 * d, False


left, right = {}, {}
for dy in (-1, 1):
    y, x = sy0, sx0
    while 0 <= y < H:
        if not band[y, x]:
            # Re-centre: nearest band pixel in this row within 12 px.
            cand = [x + k for k in range(-12, 13) if 0 <= x + k < W and band[y, x + k]]
            if not cand:
                break
            x = min(cand, key=lambda c: abs(c - x))
        xl, _ = walk(y, x, -1)
        xr, edge_r = walk(y, x, 1)
        if xr - xl < o.min_width:
            break
        left[y], right[y] = xl, (xr, edge_r)
        x = int(round((xl + xr) / 2))
        y += dy
ys = sorted(left)
print("band rows", ys[0], "-", ys[-1])
L = np.array([[left[y], y] for y in ys], float)
Rr = np.array([[right[y][0], y] for y in ys], float)
# The right edge runs along the image border where the band reaches it: a straight line there.
on_border = np.array([right[y][1] for y in ys])
tip = (L[0] + Rr[0]) / 2
segs = []
def add(run):
    for sg in fit_run(run, tol=o.tol, sigma=o.sigma):
        segs.append([float(v) for q in sg for v in q])
# Tip -> down the left edge -> bottom.
add(np.vstack([tip[None], L]))
bottom_l = L[-1]
# Along the bottom (image edge) to the right edge's bottom, then up the right edge to where it leaves the border.
# Where the right edge jumps (it hugged a line drawn across the band above that row), keep only the part below.
jumps = np.nonzero(np.abs(np.diff(Rr[:, 0])) > o.step)[0]
if len(jumps):
    j = int(jumps[-1]) + 1
    print("right edge visible from row", ys[j], "; one curve from there to the tip")
    Rr = np.vstack([tip[None] * 0 + Rr[j], Rr[j:]]) if False else Rr
    hidden = j
else:
    hidden = 0
if on_border.any():
    k = int(np.argmax(on_border))  # first row (from top) on the border
    segs.append([float(bottom_l[0]), float(bottom_l[1])])
    segs.append([float(W), float(H)])
    up = Rr[k:][::-1]
    segs.append([float(W), float(ys[k])])
    run = Rr[hidden:k][::-1] if k > hidden else Rr[:k][::-1]
    add(np.vstack([[W, ys[k]], run, tip[None]]))
else:
    segs.append([float(bottom_l[0]), float(bottom_l[1])])
    add(np.vstack([Rr[hidden:][::-1], tip[None]]))
fit = json.load(open(o.fit))
sx, sy = fit["w"] / W, fit["h"] / H
# The runs share end points; drop the duplicate start of each following run.
bez, prev_end = [], None
for s_ in segs:
    pt = (s_[0], s_[1])
    if prev_end is not None and np.hypot(pt[0] - prev_end[0], pt[1] - prev_end[1]) < 0.5 and bez:
        bez[-1] = bez[-1][:2] if len(s_) == 2 else bez[-1]
    bez.append([round(v * (sx if i % 2 == 0 else sy), 2) for i, v in enumerate(s_)])
    prev_end = None
# Remove consecutive duplicate points.
clean = []
for b in bez:
    if clean and abs(clean[-1][0] - b[0]) < 0.3 and abs(clean[-1][1] - b[1]) < 0.3:
        if len(b) == 6: clean[-1] = b
        continue
    clean.append(b)
if len(clean) > 1 and abs(clean[0][0] - clean[-1][0]) < 0.3 and abs(clean[0][1] - clean[-1][1]) < 0.3:
    clean.pop()
fit["regions"][o.name] = [{"bez": clean, "hole": False, "area": int(np.sum(Rr[:, 0] - L[:, 0]))}]
json.dump(fit, open(o.fit, "w"))
print(o.name, "Pen points", len(clean))
