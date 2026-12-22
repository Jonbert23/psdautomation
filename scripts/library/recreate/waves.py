"""Measure a field of parallel wave lines (reference 83) and write each line's knots in panel units.

Every line in the left half is traced at sub-pixel accuracy (peak of the red channel, the lines are lighter);
each line is named by its height Y at x = XREF; one smooth displacement field y = Y + D(x, Y) (polynomial in x and
Y, least squares over all traced points) gives every line, also where shapes cover them; the spacing and phase of
Y come from the traced lines. The right half is the mirror image (the reference's waves mirror at its centre).

    python -I waves.py REF.png OUT.json [--half 368] [--knots 11]
"""
import argparse
import json
import os
import sys

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter1d

ap = argparse.ArgumentParser()
ap.add_argument("ref"); ap.add_argument("out")
ap.add_argument("--half", type=float, default=368.0)
ap.add_argument("--xref", type=int, default=300)
ap.add_argument("--knots", type=int, default=11)
ap.add_argument("--panel", type=float, nargs=2, default=[800, 1000])
ap.add_argument("--band", type=float, default=2.1, help="line width in panel units for the Pen bands")
o = ap.parse_args()
im = np.asarray(Image.open(o.ref).convert("RGB")).astype(float)
H, W = im.shape[:2]
L = gaussian_filter1d(im[:, :, 0], 0.8, axis=0)
blue = (im[:, :, 2] > 200) & (im[:, :, 0] < 90) & (im[:, :, 1] < 200)
X1 = int(o.half) - 2
def peak(x, y):
    lo, hi = int(round(y)) - 3, int(round(y)) + 4
    if lo < 1 or hi >= H - 1: return None
    k = lo + int(np.argmax(L[lo:hi, x]))
    c0, c1, c2 = L[k - 1, x], L[k, x], L[k + 1, x]
    den = c0 - 2 * c1 + c2
    return k + (0.5 * (c0 - c2) / den if den else 0.0)
def track(x0, y0):
    pts = {x0: y0}
    for d in (1, -1):
        y = y0; x = x0 + d
        while 0 < x < X1:
            if not blue[max(0, int(y) - 2):int(y) + 3, x].any(): break
            yk = peak(x, y)
            if yk is None or abs(yk - y) > 2.0: break
            pts[x] = yk; y = yk; x += d
    return pts
# Seeds: every line crossing the reference column (and two more columns for lines that miss it).
tracks = []
for xs in (o.xref, 200, 340):
    col = L[:, xs]
    for y in range(4, H - 4):
        if blue[y, xs] and col[y] == col[y - 3:y + 4].max() and col[y] > col[y - 3:y + 4].min() + 8:
            t = track(xs, float(y))
            if len(t) > 50 and o.xref in t and not any(abs(t[o.xref] - u[o.xref]) < 3 for u in tracks):
                tracks.append(t)
print("lines traced", len(tracks))
Ys = np.array(sorted(t[o.xref] for t in tracks))
sp = np.median(np.diff(Ys)); 
# Refine spacing and phase: Y_k = Y0 + k * sp, least squares on the rounded indices.
# Index the lines by walking down (a gap of about two spacings is a missed line), then Y_k = quadratic in k.
k = np.concatenate([[0], np.cumsum(np.maximum(1, np.round(np.diff(Ys) / sp)))])
Yk = np.polyfit(k, Ys, 2)
print("spacing at top %.3f, at bottom %.3f px, residual %.2f px" % (np.polyval(np.polyder(Yk), k[0]), np.polyval(np.polyder(Yk), k[-1]), np.std(Ys - np.polyval(Yk, k))))
# Displacement field.
X, Yn, D = [], [], []
for t in tracks:
    Yr = t[o.xref]
    for x, y in t.items():
        X.append(x); Yn.append(Yr); D.append(y - Yr)
X, Yn, D = np.array(X) / o.half, np.array(Yn) / H, np.array(D, float)
# y - Y = f(x, Y) - f(xref, Y), f = A sin(2 pi x / lam + ph) + s x, each parameter linear in Y (a sine extrapolates
# gracefully past the traced x range, where shapes cover the lines in the reference but the template shows them).
from scipy.optimize import least_squares
def f(prm, x, y):
    A0, A1, l0, l1, p0, p1, s0, s1 = prm
    A, lam, ph, sl = A0 + A1 * y, l0 + l1 * y, p0 + p1 * y, s0 + s1 * y
    return A * np.sin(2 * np.pi * x / lam + ph) + sl * x
def field(prm, x, y):
    return f(prm, x, y) - f(prm, np.full_like(x, float(o.xref)), y)
Xp, Yp = X * o.half, Yn  # px, fraction of height
best = None
for ph0 in np.linspace(0, 2 * np.pi, 8, endpoint=False):
    for lam0 in (160, 180, 200):
        r = least_squares(lambda q: field(q, Xp, Yp) - D, [8, 0, lam0, 0, ph0, 0, 0.19, 0], loss="soft_l1", f_scale=1.5)
        if best is None or r.cost < best.cost: best = r
prm = best.x
res = D - field(prm, Xp, Yp)
print("field fit: rms %.2f px, 95%% %.2f px over %d points; A %.2f..%.2f lam %.1f..%.1f" % (res.std(), np.percentile(np.abs(res), 95), len(D), prm[0], prm[0] + prm[1], prm[2], prm[2] + prm[3]))
basis = None
# Lines over the whole half, from above the top to below the bottom.
PW, PH = o.panel
sx, sy = PW / W, PH / H
lines = []
for kk in range(-40, int(k[-1]) + 40):
    Yr = float(np.polyval(Yk, kk))
    xs = np.linspace(0, o.half, o.knots)
    # Beyond the traced lines the field keeps the shape of the nearest traced line (no polynomial run-away).
    Yc = min(max(Yr, Ys[0]), Ys[-1])
    ys = Yr + field(prm, xs, np.full_like(xs, Yc / H))
    if ys.max() < -8 or ys.min() > H + 8: continue
    lines.append([[round(x * sx, 2), round(y * sy, 2)] for x, y in zip(xs, ys)])
# Line width and colour: profile across lines at the reference column.
prof = []
for t in tracks[:30]:
    y = int(round(t[o.xref])); seg = im[y - 4:y + 5, o.xref, 0]
    prof.append(seg - seg.min())
prof = np.median(prof, axis=0)
w_px = prof.sum() / prof.max()
peakc = np.median([im[int(round(t[o.xref])), o.xref] for t in tracks], axis=0)
print("line width ~%.2f px, peak colour %s" % (w_px, peakc.astype(int).tolist()))
# Each line as one even band with as few Pen points as follow it (bezfit): both edges fitted as curves, square ends.
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from bezfit import fit_run  # noqa: E402
bands = []
for kk in range(-40, int(k[-1]) + 40):
    Yr = float(np.polyval(Yk, kk))
    Yc = min(max(Yr, Ys[0]), Ys[-1])
    xs = np.linspace(0, o.half, 400)
    ys = Yr + field(prm, xs, np.full_like(xs, Yc / H))
    if ys.max() < -8 or ys.min() > H + 8: continue
    c = np.c_[xs * sx, ys * sy]
    d = np.gradient(c, axis=0); d /= np.hypot(*d.T)[:, None]
    nrm = np.c_[-d[:, 1], d[:, 0]] * o.band / 2
    top, bot = c + nrm, (c - nrm)[::-1]
    bez = []
    for edge in (top, bot):
        for sg in fit_run(edge, tol=0.3, line_tol=0.05, sigma=0):
            bez.append([round(float(v), 2) for q in sg for v in q])
    bands.append(bez)
print("wave bands", len(bands), "Pen points per band (median)", int(np.median([len(b) for b in bands])))
json.dump({"bands": bands, "lines": lines, "width": round(w_px * (sx + sy) / 2, 3), "half": round(o.half * sx, 2)}, open(o.out, "w"), separators=(",", ":"))
print("lines written", len(lines))
