"""Measured star lattice of reference 81 as Pen polygons (panel units), only where the textured field is.

Geometry (measured on the reference, see the batch-18 notes): lattice a = (88.46, 0), b = (44.23, 74.8) px; node A
at (13.8, 59.8) px; B nodes at the triangle centres A + (+-a/2, +-b.y/3) and A + (0, +-2 b.y/3); six spokes from
each A to its B's; on every B-B edge of the honeycomb a rhombus with that edge as its long diagonal, short
half-diagonal 18.5 px. Lines W px wide (even width), drawn as polygons: spokes as bands, rhombi as rings.

    python -I lattice.py FIT.json OUT.json [--width 2.2] [--ref-w 736 --ref-h 1003]
"""
import argparse
import json

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_dilation

ap = argparse.ArgumentParser()
ap.add_argument("fit"); ap.add_argument("out")
ap.add_argument("--region", default="texture")
ap.add_argument("--width", type=float, default=2.2)
ap.add_argument("--ref-w", type=float, default=736); ap.add_argument("--ref-h", type=float, default=1003)
ap.add_argument("--a", type=float, nargs=2, default=[88.46, 0.0]); ap.add_argument("--b", type=float, nargs=2, default=[44.23, 74.8])
ap.add_argument("--node", type=float, nargs=2, default=[13.8, 59.8]); ap.add_argument("--half", type=float, default=18.5)
o = ap.parse_args()
fit = json.load(open(o.fit))
PW, PH = fit["w"], fit["h"]
sx, sy = PW / o.ref_w, PH / o.ref_h
# The field as a mask in panel units (1 px per unit), grown 4 units so lines run under the ribbons' edges.
mask = Image.new("1", (int(PW), int(PH)), 0); dr = ImageDraw.Draw(mask)
for r in fit["regions"][o.region]:
    pts = [tuple(p) for run in r["runs"] for p in run]
    dr.polygon(pts, fill=0 if r["hole"] else 1)
field = binary_dilation(np.asarray(mask), iterations=4)
def inside(P):
    P = np.asarray(P)
    x = np.clip(P[:, 0].astype(int), 0, int(PW) - 1); y = np.clip(P[:, 1].astype(int), 0, int(PH) - 1)
    ok = (P[:, 0] >= -4) & (P[:, 0] <= PW + 4) & (P[:, 1] >= -4) & (P[:, 1] <= PH + 4)
    return bool((field[y, x] & ok).any())
a, b, A0 = np.array(o.a), np.array(o.b), np.array(o.node)
to = lambda p: np.array([p[0] * sx, p[1] * sy])
w = o.width * (sx + sy) / 2
def offset_convex(P, d):
    """Offset a convex polygon (counter-clockwise in screen terms doesn't matter) outward by d (negative: inward)."""
    P = np.asarray(P, float); n = len(P)
    c = P.mean(0)
    lines = []
    for i in range(n):
        p, q = P[i], P[(i + 1) % n]
        t = (q - p) / np.linalg.norm(q - p); nn = np.array([-t[1], t[0]])
        if np.dot(nn, (p + q) / 2 - c) < 0: nn = -nn
        lines.append((p + nn * d, t))
    out = []
    for i in range(n):
        (p0, t0), (p1, t1) = lines[i - 1], lines[i]
        s = np.linalg.solve(np.array([t0, -t1]).T, p1 - p0)
        out.append(p0 + t0 * s[0])
    return out
def ccw(P):
    P = np.asarray(P); s = np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])
    return P if s > 0 else P[::-1]
polys = []
Bs = [np.array(v) for v in [(a[0] / 2, -b[1] / 3), (a[0] / 2, b[1] / 3), (0, -2 * b[1] / 3), (0, 2 * b[1] / 3), (-a[0] / 2, -b[1] / 3), (-a[0] / 2, b[1] / 3)]]
for i in range(-3, 14):
    for j in range(-2, 16):
        A = A0 + a * i + b * j
        if not (-120 < A[0] < o.ref_w + 120 and -120 < A[1] < o.ref_h + 120): continue
        B = [A + v for v in Bs]
        # Spokes: bands from A (extended w/2 past it, so six meet without notches) to each B.
        for k in range(6):
            p, q = to(A), to(B[k])
            t = (q - p) / np.linalg.norm(q - p); n = np.array([-t[1], t[0]]) * w / 2
            p = p - t * w / 2
            band = [p + n, q + n, q - n, p - n]
            if inside(band): polys.append({"pts": ccw(band), "hole": False})
        # Rhombi on three of the hexagon's edges (the other three belong to neighbouring nodes).
        for P_, Q_ in ((B[2], B[0]), (B[0], B[1]), (B[1], B[3])):
            m = (P_ + Q_) / 2; t = (Q_ - P_) / np.linalg.norm(Q_ - P_); n = np.array([-t[1], t[0]])
            rh = [to(P_), to(m + n * o.half), to(Q_), to(m - n * o.half)]
            outer = offset_convex(rh, w / 2); inner = offset_convex(rh, -w / 2)
            if inside(outer):
                polys.append({"pts": ccw(outer), "hole": False}); polys.append({"pts": ccw(inner)[::-1], "hole": True})
print("polygons", len(polys), "line width (panel units)", round(w, 3))
json.dump([{"pts": np.round(p["pts"], 2).tolist(), "hole": p["hole"]} for p in polys], open(o.out, "w"), separators=(",", ":"))
