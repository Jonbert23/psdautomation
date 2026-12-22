"""Flatten a rendered Magnific SVG (PNG of its exact vector render) into one clean single-colour, even-odd SVG path.

  python -I flatten.py in.png out.svg [--max-err 1.0] [--min-area 60]

The ink (dark) region becomes one compound path of smooth cubic Béziers (Schneider fitting, corners kept sharp),
cropped tight. Prints JSON: {ok, diff, vw, vh, nodes} where diff = pixels that differ / ink pixels after
re-rasterising the fitted path (the accuracy check).
"""
import json
import math
import sys

import cv2
import numpy as np


def corners(pts: np.ndarray, k: int = 7, angle: float = 48.0) -> list[int]:
    n = len(pts)
    if n < 3 * k:
        return []
    a = np.roll(pts, k, axis=0) - pts
    b = np.roll(pts, -k, axis=0) - pts
    cos = (a * b).sum(1) / (np.linalg.norm(a, axis=1) * np.linalg.norm(b, axis=1) + 1e-9)
    turn = 180 - np.degrees(np.arccos(np.clip(cos, -1, 1)))
    cand = np.where(turn > angle)[0]
    out = []
    for i in cand:  # local maxima of turning
        win = [(i + j) % n for j in range(-k, k + 1)]
        if turn[i] >= turn[win].max():
            if not out or i - out[-1] > k:
                out.append(int(i))
    return out


def smooth(seg: np.ndarray, sigma: float, closed: bool) -> np.ndarray:
    if len(seg) < 5 or sigma <= 0:
        return seg
    r = int(3 * sigma)
    kern = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    kern /= kern.sum()
    if closed:
        pad = np.concatenate([seg[-r:], seg, seg[:r]])
        return np.stack([np.convolve(pad[:, d], kern, "valid") for d in (0, 1)], 1)
    out = seg.copy()
    pad = np.concatenate([np.repeat(seg[:1], r, 0), seg, np.repeat(seg[-1:], r, 0)])
    sm = np.stack([np.convolve(pad[:, d], kern, "valid") for d in (0, 1)], 1)
    out[1:-1] = sm[1:-1]  # ends (corners) stay put
    return out


# ---- Schneider curve fitting ----
def bez(c, t):
    t = t[:, None]
    mt = 1 - t
    return mt**3 * c[0] + 3 * mt**2 * t * c[1] + 3 * mt * t**2 * c[2] + t**3 * c[3]


def bez1(c, t):
    t = t[:, None]
    mt = 1 - t
    return 3 * mt**2 * (c[1] - c[0]) + 6 * mt * t * (c[2] - c[1]) + 3 * t**2 * (c[3] - c[2])


def bez2(c, t):
    t = t[:, None]
    return 6 * (1 - t) * (c[2] - 2 * c[1] + c[0]) + 6 * t * (c[3] - 2 * c[2] + c[1])


def unit(v):
    n = np.linalg.norm(v)
    return v / n if n > 1e-9 else v


def chord(p):
    d = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))])
    return d / d[-1] if d[-1] > 0 else d


def gen(p, u, t1, t2):
    a1 = np.outer(*(np.array([0]),)) if False else None
    A = np.stack([t1[None, :] * (3 * (1 - u) ** 2 * u)[:, None], t2[None, :] * (3 * (1 - u) * u**2)[:, None]], 1)
    C = np.zeros((2, 2))
    X = np.zeros(2)
    tmp = p - bez(np.array([p[0], p[0], p[-1], p[-1]]), u)
    for i in range(len(p)):
        C[0, 0] += A[i, 0] @ A[i, 0]
        C[0, 1] += A[i, 0] @ A[i, 1]
        C[1, 1] += A[i, 1] @ A[i, 1]
        X[0] += A[i, 0] @ tmp[i]
        X[1] += A[i, 1] @ tmp[i]
    C[1, 0] = C[0, 1]
    det = C[0, 0] * C[1, 1] - C[0, 1] ** 2
    seg = np.linalg.norm(p[-1] - p[0])
    if abs(det) > 1e-12:
        al1 = (X[0] * C[1, 1] - X[1] * C[0, 1]) / det
        al2 = (C[0, 0] * X[1] - C[0, 1] * X[0]) / det
    else:
        al1 = al2 = 0
    eps = 1e-6 * seg
    if al1 < eps or al2 < eps:
        al1 = al2 = seg / 3
    return np.array([p[0], p[0] + t1 * al1, p[-1] + t2 * al2, p[-1]])


def reparam(c, p, u):
    d = bez(c, u) - p
    d1 = bez1(c, u)
    d2 = bez2(c, u)
    num = (d * d1).sum(1)
    den = (d1 * d1).sum(1) + (d * d2).sum(1)
    with np.errstate(divide="ignore", invalid="ignore"):
        nu = np.where(np.abs(den) > 1e-12, u - num / den, u)
    return np.clip(nu, 0, 1)


def fit(p, t1, t2, err, out, depth=0):
    if len(p) == 2:
        dist = np.linalg.norm(p[1] - p[0]) / 3
        out.append(np.array([p[0], p[0] + t1 * dist, p[1] + t2 * dist, p[1]]))
        return
    u = chord(p)
    c = gen(p, u, t1, t2)
    for _ in range(6):
        e = np.linalg.norm(bez(c, u) - p, axis=1)
        if e.max() <= err:
            out.append(c)
            return
        u = reparam(c, p, u)
        c = gen(p, u, t1, t2)
    e = np.linalg.norm(bez(c, u) - p, axis=1)
    if e.max() <= err or depth > 18 or len(p) < 4:
        out.append(c)
        return
    split = int(np.clip(e.argmax(), 1, len(p) - 2))
    tc = unit(p[split - 1] - p[split + 1])
    fit(p[: split + 1], t1, tc, err, out, depth + 1)
    fit(p[split:], -tc, t2, err, out, depth + 1)


def fit_seg(p, err):
    p = p[np.r_[True, np.linalg.norm(np.diff(p, axis=0), axis=1) > 1e-6]]
    if len(p) < 2:
        return []
    k = min(3, len(p) - 1)
    t1 = unit(p[k] - p[0])
    t2 = unit(p[-1 - k] - p[-1])
    out = []
    fit(p, t1, t2, err, out)
    return out


def contour_curves(pts, err):
    pts = pts.astype(float)
    cs = corners(pts)
    if not cs:  # smooth closed loop: smooth it, split into two halves
        sm = smooth(pts, 1.6, True)
        h = len(sm) // 2
        segs = [np.concatenate([sm[: h + 1]]), np.concatenate([sm[h:], sm[:1]])]
    else:
        pts = np.roll(pts, -cs[0], axis=0)
        cs = [c - cs[0] for c in cs] + [len(pts)]
        ext = np.concatenate([pts, pts[:1]])
        segs = [smooth(ext[a : b + 1], 1.6, False) for a, b in zip(cs[:-1], cs[1:])]
    curves = []
    for s in segs:
        curves += fit_seg(s, err)
    return curves


def to_d(curves, dx, dy):
    f = lambda v: f"{v:.1f}".rstrip("0").rstrip(".")
    c0 = curves[0]
    parts = [f"M{f(c0[0][0]-dx)} {f(c0[0][1]-dy)}"]
    for c in curves:
        parts.append("C" + " ".join(f"{f(x-dx)} {f(y-dy)}" for x, y in c[1:]))
    return "".join(parts) + "Z"


def raster(curves_list, shape):
    m = np.zeros(shape, np.uint8)
    for curves in curves_list:
        poly = np.concatenate([bez(c, np.linspace(0, 1, 12)) for c in curves])
        one = np.zeros(shape, np.uint8)
        cv2.fillPoly(one, [np.round(poly * 4).astype(np.int32)], 1, lineType=cv2.LINE_8, shift=2)
        m ^= one
    return m


def main():
    a = sys.argv[1:]
    src, dst = a[0], a[1]
    max_err = float(a[a.index("--max-err") + 1]) if "--max-err" in a else 1.0
    min_area = float(a[a.index("--min-area") + 1]) if "--min-area" in a else 60
    g = cv2.imread(src, cv2.IMREAD_GRAYSCALE)
    ink = (g < 128).astype(np.uint8)
    # drop specks (and the tiny holes in ink)
    n, lab, st, _ = cv2.connectedComponentsWithStats(ink, 8)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] < min_area:
            ink[lab == i] = 0
    hole = 1 - ink
    n, lab, st, _ = cv2.connectedComponentsWithStats(hole, 8)
    for i in range(1, n):
        if st[i, cv2.CC_STAT_AREA] < min_area:
            ink[lab == i] = 1
    if ink.sum() == 0:
        print(json.dumps({"ok": False, "why": "no ink"}))
        return
    cnts, _ = cv2.findContours(ink, cv2.RETR_CCOMP, cv2.CHAIN_APPROX_NONE)
    # boundary pixels -> pixel-edge positions (+0.5 centres the outline on the edge)
    all_curves = [contour_curves(c[:, 0, :] + 0.5, max_err) for c in cnts if len(c) >= 8]
    all_curves = [c for c in all_curves if c]
    ys, xs = np.nonzero(ink)
    x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    back = raster(all_curves, ink.shape)
    # Differences within 1 px of the original outline don't count (anti-aliasing / half-pixel line widths).
    k3 = np.ones((3, 3), np.uint8)
    edge = cv2.dilate(ink, k3) ^ cv2.erode(ink, k3)
    diff = float(((back ^ ink) & (1 - edge)).sum() / max(1, ink.sum()))
    d = "".join(to_d(c, x0, y0) for c in all_curves)
    vw, vh = int(x1 - x0), int(y1 - y0)
    open(dst, "w").write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {vw} {vh}"><path fill="#1c1917" fill-rule="evenodd" d="{d}"/></svg>')
    print(json.dumps({"ok": diff < 0.01, "diff": round(diff, 4), "vw": vw, "vh": vh, "nodes": sum(len(c) for c in all_curves), "bytes": len(d)}))


if __name__ == "__main__":
    main()
