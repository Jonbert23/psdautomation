"""For every element: rasterize the built vector shape at the drawing's resolution and compare with the original
ink. Reports, per element, the mean and 99th-percentile edge distance (px at 1400 px per element) between the
two outlines. Wobble, thinning or swelling all show up as distance."""
import json, sys, re
import numpy as np, cv2
sys.path.insert(0, sys.argv[3]); sys.path.insert(0, ".")
import wobble_lib as W
import elements
from vectorkit import Ink
rows = {r["id"]: r for r in W.load(sys.argv[1])}
res = []
for key, e in elements.E.items():
    panel = e["box"] == "panel"
    k = Ink(100, 125, px=1400) if panel else Ink(100, 100, px=1400)
    e["draw"](k)
    ink = (k.a > 127).astype(np.uint8)
    r = rows.get(key)
    if r is None:
        continue
    out = np.zeros_like(ink)
    # path coordinates are design units for panel pieces; others were fitted to a box (skip those: only #2's)
    if not panel:
        continue
    polys = W.subpaths(r["d"])
    pts = [np.round((p * k.k + k.m) * 16).astype(np.int32) for p in polys]
    # non-zero fill like the app: fill each ring with winding via fillPoly on all (even-odd differs only for holes)
    acc = np.zeros(ink.shape, np.int16)
    for p, q in zip(polys, pts):
        m = np.zeros_like(ink)
        cv2.fillPoly(m, [q], 1, cv2.LINE_8, shift=4)
        x, y = p[:, 0], p[:, 1]
        sgn = 1 if 0.5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y) >= 0 else -1
        acc += sgn * m.astype(np.int16)
    out = (acc != 0).astype(np.uint8)  # non-zero rule, as the app fills
    if len(sys.argv) > 5 and key in sys.argv[5].split(","):
        vis = np.dstack([255 - ink * 255, 255 - out * 255, np.full_like(ink, 255)])
        cv2.imwrite(f"{sys.argv[3]}/cmp/fid_{key}.png", cv2.resize(vis, None, fx=0.5, fy=0.5))
    e_ink = cv2.Canny(ink * 255, 50, 150) > 0
    e_out = cv2.Canny(out * 255, 50, 150) > 0
    if e_ink.sum() == 0 or e_out.sum() == 0:
        continue
    d_ink = cv2.distanceTransform((~e_ink).astype(np.uint8), cv2.DIST_L2, 5)
    d_out = cv2.distanceTransform((~e_out).astype(np.uint8), cv2.DIST_L2, 5)
    dd = np.concatenate([d_ink[e_out], d_out[e_ink]])
    res.append((float(np.percentile(dd, 99)), float(dd.mean()), key, e["label"]))
res.sort(reverse=True)
json.dump(res, open(sys.argv[2], "w"))
for p99, mean, key, label in res[:int(sys.argv[4])]:
    print(f"p99 {p99:5.1f}px  mean {mean:4.2f}px  {key:5s} {label}")
arr = np.array([x[0] for x in res])
print(f"{len(res)} elements: p99 edge distance median {np.median(arr):.2f}px; >3px: {(arr > 3).sum()}, >5px: {(arr > 5).sum()}, >10px: {(arr > 10).sum()}")
