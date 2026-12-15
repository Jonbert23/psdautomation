"""Raster -> polished vector, for the esports element and pattern library.

Each piece of artwork is painted as a high-resolution ink mask (original drawings, never traced
from references), vectorized with the image-to-svg skill's contour pipeline, then rebuilt as smooth
cubic beziers:
  1. resample each outline at 1 px,
  2. find real corners (blade tips, block corners) and pin them,
  3. smooth everything between corners (removes the pixel staircase, so no wobble),
  4. simplify (Douglas-Peucker) and fit Catmull-Rom curves through what is left.
Outer outlines wind one way and holes the other, for the app's non-zero fill.
"""
import io
import math
import os
import sys
import contextlib

import cv2
import numpy as np
from scipy.ndimage import gaussian_filter1d, map_coordinates

SKILL = os.path.expanduser("~/.agents/skills/image-to-svg/scripts")
sys.path.insert(0, SKILL)
import pipeline as vec  # noqa: E402

# The skill simplifies with a tolerance of 0.2% of each outline's length, which is several pixels on a
# long outline. Keep it under a pixel so the smoothing below sees the real edge.
_approx = cv2.approxPolyDP
cv2.approxPolyDP = lambda c, eps, closed: _approx(c, min(eps, 0.6), closed)

TMP = os.environ.get("ART_TMP", "/tmp")


# ───────── painting ─────────

def cub(p0, c1, c2, p3, n=220):
    t = np.linspace(0, 1, n)[:, None]
    u = 1 - t
    p0, c1, c2, p3 = (np.asarray(p, float) for p in (p0, c1, c2, p3))
    return u**3 * p0 + 3 * u * u * t * c1 + 3 * u * t * t * c2 + t**3 * p3


def spline(pts, n=40, closed=False):
    """A smooth curve through points (centripetal Catmull-Rom)."""
    P = np.asarray(pts, float)
    if closed:
        P = np.vstack([P[-1], P, P[0], P[1]])
    else:
        P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        t = np.linspace(0, 1, n, endpoint=False)[:, None]
        m1 = (p2 - p0) / 2
        m2 = (p3 - p1) / 2
        h00 = 2 * t**3 - 3 * t**2 + 1
        h10 = t**3 - 2 * t**2 + t
        h01 = -2 * t**3 + 3 * t**2
        h11 = t**3 - t**2
        out.append(h00 * p1 + h10 * m1 + h01 * p2 + h11 * m2)
    if not closed:
        out.append(P[-2][None])
    return np.vstack(out)


def normals(C):
    d = np.gradient(C, axis=0)
    n = np.stack([-d[:, 1], d[:, 0]], 1)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-9)


class Ink:
    """An ink mask in design units. `tile` makes every mark repeat seamlessly over a W x H period."""

    def __init__(self, W=100, H=100, px=1400, pad=0.05, tile=False):
        self.W, self.H, self.tile = W, H, tile
        self.k = px / max(W, H)
        self.m = 0 if tile else int(px * pad)
        self.w = int(round(W * self.k)) + 2 * self.m
        self.h = int(round(H * self.k)) + 2 * self.m
        self.a = np.zeros((self.h, self.w), np.uint8)
        self.hard = False  # True once a hard-edged mask is painted (traced through a smoothed distance field)
        self.ops = []  # every polygon drawn, in design units, so geometric art can be written out exactly

    def _px(self, pts):
        return np.round((np.asarray(pts, float) * self.k + self.m) * 16).astype(np.int32)

    def _offsets(self):
        if not self.tile:
            return [(0, 0)]
        return [(i * self.W, j * self.H) for i in (-1, 0, 1) for j in (-1, 0, 1)]

    def poly(self, pts, v=255):
        pts = np.asarray(pts, float)
        self.ops.append((pts, v))
        for ox, oy in self._offsets():
            cv2.fillPoly(self.a, [self._px(pts + [ox, oy])], v, cv2.LINE_AA, shift=4)
        return self

    def cut(self, pts):
        return self.poly(pts, 0)

    def ribbon(self, C, lw, rw=None, v=255):
        """A band along centreline C, lw to the left and rw to the right (scalars or per-point arrays)."""
        C = np.asarray(C, float)
        lw = np.broadcast_to(np.asarray(lw, float), (len(C),))
        rw = lw if rw is None else np.broadcast_to(np.asarray(rw, float), (len(C),))
        N = normals(C)
        return self.poly(np.vstack([C + N * lw[:, None], (C - N * rw[:, None])[::-1]]), v)

    def blade(self, p0, c1, c2, p3, w0, w1=0.0, shift=0.0, pw=1.0, v=255):
        """A tapering blade along one cubic: w0 wide at the start, w1 at the end. `shift` bends it into a
        crescent (one edge bulges, the other hollows)."""
        C = cub(p0, c1, c2, p3)
        t = np.linspace(0, 1, len(C))
        half = (w0 * (1 - t) ** pw + w1 * t) / 2
        s = shift * np.sin(np.pi * t)
        return self.ribbon(C, half + s, half - s, v)

    def line(self, pts, w, v=255):
        """An even-width line along pts, drawn as one band: square ends, mitred bends (a very sharp bend is
        capped so its point stays short). Exactly w wide everywhere."""
        P = np.asarray(pts, float)
        P = P[np.r_[True, np.hypot(*np.diff(P, axis=0).T) > 1e-9]]
        if len(P) < 2:
            return self
        if len(P) > 8 and np.hypot(*(P[0] - P[-1])) < 1e-6:
            # a closed loop: two overlapping open halves, so the band never folds over its own start
            Q = P[:-1]
            n, h = len(Q), len(Q) // 2
            self._pieces(Q[: h + 3], w, v, caps=False)
            self._pieces(np.vstack([Q[h:], Q[:3]]), w, v, caps=False)
            return self
        return self._pieces(P, w, v)

    def _pieces(self, P, w, v, caps=True):
        """Draw a long or sharply turning line as short overlapping bands (a single band that folds back or
        crosses itself would leave gaps where it overlaps itself under the non-zero fill)."""
        if len(P) > 2:
            d = np.diff(P, axis=0)
            d /= np.hypot(*d.T)[:, None]
            turn = np.sum(d[:-1] * d[1:], 1)  # cos of the turn at each inner point
            sharp = [i + 1 for i in np.nonzero(turn < -0.2)[0]]  # turns of more than ~100 degrees
            if sharp:
                cuts = [0] + sharp + [len(P) - 1]
                for j, (a, b) in enumerate(zip(cuts[:-1], cuts[1:])):
                    self._pieces(P[a: b + 1], w, v, caps=(caps if j == 0 else False, caps if j == len(cuts) - 2 else False))
                for i in sharp:
                    self.disc(P[i][0], P[i][1], w / 2, v)
                return self
        cap0, cap1 = caps if isinstance(caps, tuple) else (caps, caps)
        # a band that turns less than ~150 degrees in all cannot cross itself: split only past that
        n = len(P)
        cuts = [0]
        if n > 3:
            d = np.diff(P, axis=0)
            ang = np.unwrap(np.arctan2(d[:, 1], d[:, 0]))
            base = ang[0]
            for i in range(1, len(ang)):
                if abs(ang[i] - base) > np.radians(150):
                    cuts.append(i)
                    base = ang[i]
        cuts.append(n - 1)
        for j, (a, b) in enumerate(zip(cuts[:-1], cuts[1:])):
            b2 = min(b + 3, n)  # overlap the next piece a little
            self._band(P[a:b2], w, v, (cap0 if j == 0 else False, cap1 if b2 == n else False))
        return self

    def _band(self, P, w, v, caps=True):
        d = np.diff(P, axis=0)
        d /= np.hypot(*d.T)[:, None]
        n = np.stack([-d[:, 1], d[:, 0]], 1)
        h = w / 2
        off = np.empty_like(P)
        off[0], off[-1] = n[0] * h, n[-1] * h
        for j in range(1, len(P) - 1):
            m = n[j - 1] + n[j]
            L = np.hypot(*m)
            if L < 1e-9:
                off[j] = n[j] * h
                continue
            m /= L
            off[j] = m * h / max(float(m @ n[j]), 0.35)
        cap0, cap1 = caps if isinstance(caps, tuple) else (caps, caps)
        Q = P.copy()
        if cap0:
            Q[0] -= d[0] * h
        if cap1:
            Q[-1] += d[-1] * h
        return self.poly(np.vstack([Q + off, (Q - off)[::-1]]), v)

    def disc(self, cx, cy, r, v=255):
        t = np.linspace(0, 2 * np.pi, 96, endpoint=False)
        return self.poly(np.stack([cx + r * np.cos(t), cy + r * np.sin(t)], 1), v)

    def rect(self, x, y, w, h, v=255):
        return self.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], v)

    def field(self, f, v=255):
        """Paint a boolean/float mask already in pixel space (tile mode)."""
        f = np.asarray(f)
        if f.dtype.kind == "f" and v == 255 and np.any((f > 0.02) & (f < 0.98)):
            # anti-aliased coverage: keep the soft edge so it can be traced exactly
            self.a = np.maximum(self.a, np.round(np.clip(f, 0, 1) * 255).astype(np.uint8))
            return self
        m = (f > 0.5) if f.dtype != np.uint8 else f > 127
        self.a[m] = v
        self.hard = True
        return self

    def soften(self, sigma_units):
        """Round off the ink a little (used for brush and splatter art only)."""
        s = sigma_units * self.k
        b = cv2.GaussianBlur(self.a.astype(np.float32), (0, 0), s, borderType=cv2.BORDER_WRAP if self.tile else cv2.BORDER_DEFAULT) if not self.tile else _wrap_blur(self.a.astype(np.float32), s)
        self.a = np.where(b > 127, 255, 0).astype(np.uint8)
        self.hard = True
        return self


def _wrap_blur(a, s):
    p = int(4 * s) + 2
    big = np.pad(a, p, mode="wrap")
    big = cv2.GaussianBlur(big, (0, 0), s)
    return big[p:-p, p:-p]


# ───────── noise (periodic, for tiles) ─────────

def noise(n, f0, seed, band=None):
    """Smooth periodic noise on an n x n grid, roughly f0 waves across, scaled to -1..1."""
    r = np.random.default_rng(seed)
    w = r.standard_normal((n, n))
    F = np.fft.fft2(w)
    fx = np.fft.fftfreq(n) * n
    R = np.hypot(*np.meshgrid(fx, fx))
    if band:
        H = np.exp(-(((R - f0) / band) ** 2))
    else:
        H = np.exp(-((R / f0) ** 2))
    H[0, 0] = 0
    out = np.real(np.fft.ifft2(F * H))
    return out / (np.abs(out).max() + 1e-9)


# ───────── vectorizing ─────────

def _rings_from_skill(a, name):
    """Run the image-to-svg pipeline on the mask; return outlines (pixel coords) grouped per shape."""
    path = os.path.join(TMP, f"{name}.png")
    cv2.imwrite(path, 255 - a)
    with contextlib.redirect_stdout(io.StringIO()):
        _, flow = vec.image_to_svg(path, mode="graphic", svg_width=a.shape[1], pipeline="fill", K=2, bg_clusters=0,
                                   dark_lum=0, compactness_min=0, isolation_filter=False, min_area=10)
    shapes = flow.value(vec.extract_contours)["shapes"]

    def lum(s):
        c = s["color"].lstrip("#")
        return 0.299 * int(c[0:2], 16) + 0.587 * int(c[2:4], 16) + 0.114 * int(c[4:6], 16)
    if not shapes:
        return []
    # Two clusters: paper and ink. Keep the darker one, however little ink there is (with very little ink
    # the sampled cluster centre can come out pale, so compare the two clusters rather than use a fixed level).
    hi = max(map(lum, shapes))
    out = []
    for s in shapes:
        if lum(s) >= hi:
            continue
        rings = []
        for sub in s["path"].split("M")[1:]:
            nums = [float(v) for v in sub.replace("L", " ").replace("Z", " ").replace(",", " ").split()]
            P = np.array(nums).reshape(-1, 2)
            if len(P) >= 3:
                rings.append(P)
        if rings:
            out.append(rings)
    return out


def area(P):
    x, y = P[:, 0], P[:, 1]
    return 0.5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y)


def resample(P, step=1.0, closed=True):
    Q = np.vstack([P, P[:1]]) if closed else P
    seg = np.hypot(*np.diff(Q, axis=0).T)
    L = np.concatenate([[0], np.cumsum(seg)])
    if L[-1] < step * 3:
        return P
    s = np.arange(0, L[-1], step)
    return np.stack([np.interp(s, L, Q[:, 0]), np.interp(s, L, Q[:, 1])], 1)


def corners(Q, k=6, thr=48):
    m = len(Q)
    if m < 4 * k:
        return []
    v1 = Q - np.roll(Q, k, 0)
    v2 = np.roll(Q, -k, 0) - Q
    cos = np.sum(v1 * v2, 1) / (np.linalg.norm(v1, axis=1) * np.linalg.norm(v2, axis=1) + 1e-9)
    ang = np.degrees(np.arccos(np.clip(cos, -1, 1)))
    idx = []
    for i in np.argsort(-ang):
        if ang[i] < thr:
            break
        if all(min(abs(i - j), m - abs(i - j)) > k for j in idx):
            idx.append(int(i))
    return sorted(idx)


def smooth_ring(P, sigma=2.2, thr=48):
    """Smooth one outline; returns (points, corner indices)."""
    Q = resample(P, 1.0)
    if len(Q) < 12:
        return Q, []
    cs = corners(Q, thr=thr)
    if not cs:
        return gaussian_filter1d(Q, sigma, axis=0, mode="wrap"), []
    m = len(Q)
    R = Q.copy()
    for a, b in zip(cs, cs[1:] + [cs[0] + m]):
        ids = np.arange(a, b + 1) % m
        seg = Q[ids]
        if len(seg) < 4:
            continue
        sm = gaussian_filter1d(seg, sigma, axis=0, mode="nearest")
        i = np.arange(len(seg))
        w = np.clip(np.minimum(i, len(seg) - 1 - i) / (2 * sigma), 0, 1)[:, None]
        R[ids[1:-1]] = (seg * (1 - w) + sm * w)[1:-1]
    return R, cs


def rdp(P, tol):
    if len(P) < 3:
        return P
    keep = np.zeros(len(P), bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(P) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        A, B = P[a], P[b]
        d = B - A
        L = np.hypot(*d)
        seg = P[a + 1:b]
        if L < 1e-9:
            dist = np.hypot(*(seg - A).T)
        else:
            dist = np.abs(d[0] * (seg[:, 1] - A[1]) - d[1] * (seg[:, 0] - A[0])) / L
        i = int(np.argmax(dist))
        if dist[i] > tol:
            j = a + 1 + i
            keep[j] = True
            stack += [(a, j), (j, b)]
    return P[keep]


def _unit(v):
    return v / (np.hypot(*v) + 1e-9)


def _bezier(ctrl, t):
    t = t[:, None]
    u = 1 - t
    return u ** 3 * ctrl[0] + 3 * u * u * t * ctrl[1] + 3 * u * t * t * ctrl[2] + t ** 3 * ctrl[3]


def _chord_params(P):
    d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(P, axis=0).T))])
    return d / (d[-1] if d[-1] > 0 else 1)


def _fit_one(P, t, t0, t1):
    """Least-squares cubic from P[0] to P[-1] with fixed end tangent directions t0, t1 (Schneider)."""
    p0, p3 = P[0], P[-1]
    b = np.stack([3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2], 1)
    A1, A2 = b[:, :1] * t0, b[:, 1:] * t1
    C = np.array([[np.sum(A1 * A1), np.sum(A1 * A2)], [np.sum(A1 * A2), np.sum(A2 * A2)]])
    base = _bezier(np.array([p0, p0, p3, p3]), t)
    X = np.array([np.sum(A1 * (P - base)), np.sum(A2 * (P - base))])
    det = C[0, 0] * C[1, 1] - C[0, 1] ** 2
    L = np.hypot(*(p3 - p0))
    if abs(det) > 1e-12:
        a1 = (X[0] * C[1, 1] - X[1] * C[0, 1]) / det
        a2 = (C[0, 0] * X[1] - C[0, 1] * X[0]) / det
    else:
        a1 = a2 = L / 3
    if a1 < 1e-3 * L or a2 < 1e-3 * L or a1 > 2 * L or a2 > 2 * L:
        a1 = a2 = L / 3
    return np.array([p0, p0 + t0 * a1, p3 + t1 * a2, p3])


def _reparam(ctrl, P, t):
    """One Newton step moving each point's parameter to its nearest spot on the curve."""
    d1 = 3 * np.diff(ctrl, axis=0)
    d2 = 2 * np.diff(d1, axis=0)
    tt = t[:, None]
    q = _bezier(ctrl, t)
    q1 = (1 - tt) ** 2 * d1[0] + 2 * (1 - tt) * tt * d1[1] + tt ** 2 * d1[2]
    q2 = (1 - tt) * d2[0] + tt * d2[1]
    num = np.sum((q - P) * q1, 1)
    den = np.sum(q1 * q1, 1) + np.sum((q - P) * q2, 1)
    with np.errstate(divide="ignore", invalid="ignore"):
        nt = np.where(np.abs(den) > 1e-9, t - num / den, t)
    return np.clip(nt, 0, 1)


def _fit_run(P, t0, t1, tol, depth=0):
    """Fit as few smooth cubics as possible to the point run P, splitting where the error passes tol."""
    if len(P) < 3:
        return [(P[0], None, None, P[-1])]
    t = _chord_params(P)
    ctrl = _fit_one(P, t, t0, t1)
    for _ in range(4):
        err = np.hypot(*(_bezier(ctrl, t) - P).T)
        if err.max() <= tol:
            break
        t = _reparam(ctrl, P, t)
        ctrl = _fit_one(P, t, t0, t1)
    err = np.hypot(*(_bezier(ctrl, t) - P).T)
    if err.max() > tol and len(P) < 6:
        return [(P[i], None, None, P[i + 1]) for i in range(len(P) - 1)]
    if err.max() <= tol or depth > 12:
        # a run that is straight within tolerance is written as a line
        A, B = P[0], P[-1]
        d = B - A
        Ld = np.hypot(*d)
        if Ld > 0 and np.max(np.abs(d[0] * (P[:, 1] - A[1]) - d[1] * (P[:, 0] - A[0])) / Ld) <= tol * 0.6:
            return [(A, None, None, B)]
        return [tuple(ctrl)]
    k = int(np.clip(np.argmax(err), 2, len(P) - 3))
    tc = _unit(P[min(k + 2, len(P) - 1)] - P[max(k - 2, 0)])
    return _fit_run(P[: k + 1], t0, -tc, tol, depth + 1) + _fit_run(P[k:], tc, t1, tol, depth + 1)


def _end_tangent(P, start):
    """Direction leaving the first point (start) or arriving at the last, from a few points in."""
    n = min(len(P) - 1, 5)
    return _unit(P[n] - P[0]) if start else _unit(P[-1 - n] - P[-1])


def fit(Q, cs, tol=0.7):
    """Cubic segments [(p0, c1, c2, p1) or (p0, None, None, p1) for straight] for one smoothed outline:
    least-squares Bezier fitting between corners, so curves come out as few, smooth, even segments."""
    m = len(Q)
    tol = max(tol, 0.9) if tol > 0 else 0.4
    if not cs:
        far = int(np.argmax(np.hypot(*(Q - Q[0]).T)))
        halves = [Q[: far + 1], np.vstack([Q[far:], Q[:1]])]
        out = []
        for i, H in enumerate(halves):
            # smooth joins: tangent at a join is the loop's own direction there
            ta = _unit(Q[(0 if i == 0 else far) + 2] - Q[(0 if i == 0 else far) - 2])
            jb = far if i == 0 else 0
            tb = _unit(Q[(jb + 2) % m] - Q[jb - 2])
            out += _fit_run(H, ta, -tb, tol)
        return out
    out = []
    for a, b in zip(cs, cs[1:] + [cs[0] + m]):
        seg = Q[np.arange(a, b + 1) % m]
        if len(seg) < 3:
            out.append((seg[0], None, None, seg[-1]))
            continue
        out += _fit_run(seg, _end_tangent(seg, True), _end_tangent(seg, False), tol)
    return out


def clip_rect(P, x0, y0, x1, y1):
    def clip(poly, inside, inter):
        out = []
        for i in range(len(poly)):
            cur, prev = poly[i], poly[i - 1]
            if inside(cur):
                if not inside(prev):
                    out.append(inter(prev, cur))
                out.append(cur)
            elif inside(prev):
                out.append(inter(prev, cur))
        return out

    def ix(x):
        return lambda a, b: np.array([x, a[1] + (b[1] - a[1]) * (x - a[0]) / (b[0] - a[0])])

    def iy(y):
        return lambda a, b: np.array([a[0] + (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]), y])

    poly = list(P)
    for inside, inter in ((lambda p: p[0] >= x0, ix(x0)), (lambda p: p[0] <= x1, ix(x1)), (lambda p: p[1] >= y0, iy(y0)), (lambda p: p[1] <= y1, iy(y1))):
        if not poly:
            break
        poly = clip(poly, inside, inter)
    return np.array(poly) if len(poly) >= 3 else None


def _fmt(v):
    s = f"{v:.1f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def _emit(segs, to_units, outer):
    # winding from points along the curves themselves (a few long segments make end points alone unreliable)
    ts = np.linspace(0, 1, 6)[:-1]
    pts = np.vstack([_bezier(np.array(s), ts) if s[1] is not None else np.array([s[0]]) for s in segs])
    a = area(pts)
    if (a >= 0) != outer:  # flip winding
        segs = [(s[3], s[2], s[1], s[0]) for s in reversed(segs)]
    P = lambda p: " ".join(_fmt(v) for v in to_units(p))  # noqa: E731
    d = "M" + P(segs[0][0])
    for p0, c1, c2, p1 in segs:
        d += f"L{P(p1)}" if c1 is None else f"C{P(c1)}, {P(c2)}, {P(p1)}"
    return d + "Z"


def _fields(a):
    """Fields for snapping, each with its zero on the drawn edge:
    1. a signed distance to the ink (pixels; negative inside), which reaches the skill's outline wherever it
       is and keeps its zero on the true edge however thin the stroke (a blur would pull thin lines' edges in);
    2. the anti-aliased ink itself, lightly softened, minus 0.5: pins the edge to sub-pixel accuracy."""
    ink = (a > 127).astype(np.uint8)
    d_out = cv2.distanceTransform(1 - ink, cv2.DIST_L2, 5)
    d_in = cv2.distanceTransform(ink, cv2.DIST_L2, 5)
    sdf = cv2.GaussianBlur(d_out - d_in, (0, 0), 1.0)
    F = cv2.GaussianBlur(a.astype(np.float32) / 255, (0, 0), 0.8) - 0.5
    out = []
    for G in (sdf, F):
        gy, gx = np.gradient(G)
        out.append((G, gy, gx))
    return out


def snap_to_edge(P, fields):
    """Move outline points onto the ink's true edge (the 50% line of the anti-aliased mask, to sub-pixel
    accuracy). The skill's mask clean-up (dilate, close, open with a 3x3 kernel) leaves the traced outline
    rippled and a few pixels proud of the drawing; snapping puts it back on the drawn edge, so a curve drawn
    smooth comes out smooth. Each point moves along the gradient, at most 1 px a step."""
    Q = resample(P, 1.0)
    if len(Q) < 4:
        return Q
    for (F, gy, gx), iters, reach, done in zip(fields, (8, 6), (6.0, 1.5), (0.6, 0.08)):
        start = Q.copy()
        for _ in range(iters):
            c = [Q[:, 1], Q[:, 0]]
            f = map_coordinates(F, c, order=1, mode="nearest")
            g = np.stack([map_coordinates(gx, c, order=1, mode="nearest"), map_coordinates(gy, c, order=1, mode="nearest")], 1)
            g2 = np.sum(g * g, 1)
            ok = g2 > 1e-6
            step = np.zeros_like(Q)
            step[ok] = -(f[ok] / g2[ok])[:, None] * g[ok]
            L = np.hypot(*step.T)
            step *= np.minimum(1, 1.0 / (L + 1e-9))[:, None]
            Q = Q + step
        # Keep only points that found the edge without wandering off. At a blade's hair-thin tip the soft field
        # never reaches 50%, so there is no edge to find: those few points are dropped and the outline joins
        # its snapped neighbours (the tip loses a fraction of a pixel). If most points fail, keep the ring as it was.
        c = [Q[:, 1], Q[:, 0]]
        f = np.abs(map_coordinates(F, c, order=1, mode="nearest"))
        good = (f < done) & (np.hypot(*(Q - start).T) < reach)
        Q = Q[good] if good.mean() > 0.6 and good.sum() >= 8 else start
    return Q


def _dedupe(P, eps=1e-6):
    keep = np.r_[True, np.hypot(*np.diff(P, axis=0).T) > eps]
    P = P[keep]
    if len(P) > 2 and np.hypot(*(P[0] - P[-1])) <= eps:
        P = P[:-1]
    return P


def _exact_ring(P, k):
    """Exact smooth path for one drawn polygon (design units): split at its real corners, then fit each
    run with Bezier curves to within 0.03 design units. Nothing is traced, so nothing can wobble."""
    P = _dedupe(np.asarray(P, float))
    if len(P) < 3 or abs(area(P)) < 1e-6:
        return None
    if area(P) < 0:  # one winding for every ring: overlaps then simply add up (non-zero fill = union)
        P = P[::-1]
    n = len(P)
    d_in = P - np.roll(P, 1, 0)
    d_out = np.roll(P, -1, 0) - P
    cosang = np.sum(d_in * d_out, 1) / (np.hypot(*d_in.T) * np.hypot(*d_out.T) + 1e-12)
    # a corner: a sharp turn, or any turn between long edges (a polygon's own vertex, not a curve sample)
    seg = np.maximum(np.hypot(*d_in.T), np.hypot(*d_out.T))
    cs = [i for i in range(n) if cosang[i] < np.cos(np.radians(20)) or (seg[i] > 1.2 and cosang[i] < 0.99995)]
    Q = P * k  # fit in pixels so the tolerance means the same as for traced art
    if not cs:
        segs = fit(Q, [], 0.0)
    else:
        segs = []
        for a, b in zip(cs, cs[1:] + [cs[0] + n]):
            run = Q[np.arange(a, b + 1) % n]
            if len(run) < 3:
                segs.append((run[0], None, None, run[-1]))
                continue
            segs += _fit_run(run, _end_tangent(run, True), _end_tangent(run, False), 0.4)
    return segs


def exact_paths(ink):
    """Path data written straight from the drawn geometry, or None when the art is not pure geometry
    (cut-outs, brush/noise fields, softening, or pixel edits): those are traced instead."""
    if not ink.ops or any(v != 255 for _, v in ink.ops):
        return None
    if ink.tile:
        # a tile of pure geometry: each polygon once; the cells next to it supply the parts that run over its
        # edges, and the app fills all cells as one outline, so the overlaps join without seams
        if ink.hard:
            return None
        k = ink.k
        return "".join(_emit(s, lambda p: (p[0] / k, p[1] / k), True) for s in (_exact_ring(pts, k) for pts, _ in ink.ops) if s)
    # the recorded polygons must account for the whole drawing
    chk = np.zeros_like(ink.a)
    for pts, _ in ink.ops:
        cv2.fillPoly(chk, [ink._px(pts)], 255, cv2.LINE_AA, shift=4)
    a, b = ink.a > 127, chk > 127
    if np.count_nonzero(a ^ b) > max(30, 0.002 * np.count_nonzero(a)):
        return None
    parts = []
    k = ink.k
    for pts, _ in ink.ops:
        segs = _exact_ring(pts, k)
        if segs:
            parts.append(_emit(segs, lambda p: (p[0] / k, p[1] / k), True))
    return "".join(parts)


def contour_paths(ink, min_area=40):
    """Sub-pixel outlines straight from the anti-aliased drawing (marching squares), split at real corners
    and fitted with Bezier curves. Pure-geometry art with cut-outs is re-drawn 3x sharper first. Used for
    everything that is not plain geometry, in place of the image-to-svg trace (whose mask clean-up ripples)."""
    from skimage.measure import find_contours
    geo = ink.ops and np.count_nonzero((ink.a > 127) ^ (_replay(ink, 1) > 127)) <= max(30, 0.002 * np.count_nonzero(ink.a > 127))
    sc = 3 if geo else 1
    a = _replay(ink, sc) if geo else ink.a
    # geometry re-drawn sharp is anti-aliased: trace its 50% edge; brush/noise ink is a hard mask: trace the
    # smoothed middle of its pixel steps
    F = np.pad(a.astype(np.float32) / 255 - 0.5, 2, constant_values=-0.5) if (geo or not ink.hard) else np.pad(_soft_edge(a), 2, constant_values=-9)
    k = ink.k * sc
    parts = []
    for C in find_contours(F, 0.0):
        P = C[:, ::-1] - 2  # (row, col) -> (x, y) pixels
        if len(P) < 8 or abs(area(P)) < min_area * sc * sc:
            continue
        Q = resample(P, 1.0 * sc ** 0.5)
        if len(Q) < 8:
            continue
        cs = corners(Q, k=4 + 2 * sc, thr=28 if geo else 40)
        segs = _sharp_fit(Q, cs, 0.35 * sc) if cs else fit(Q, cs, 0.35 * sc)
        if segs:
            parts.append(_emit(segs, lambda p, k=k, m=ink.m * sc: ((p[0] - m) / k, (p[1] - m) / k), area(Q) >= 0))
    return "".join(parts)


def _line_of(pts, tol):
    """(centre, direction) if the run's middle is straight within tol, else None."""
    # skip only the few points that sit on the slightly rounded corners themselves
    e = min(6, max(0, (len(pts) - 3) // 2))
    mid = pts[e: len(pts) - e]
    c = mid.mean(0)
    _, _, vt = np.linalg.svd(mid - c)
    d = vt[0]
    dev = np.abs((mid - c) @ np.array([-d[1], d[0]]))
    return (c, d) if dev.max() <= tol else None


def _meet(l1, l2, near, reach):
    (c1, d1), (c2, d2) = l1, l2
    cr = d1[0] * d2[1] - d1[1] * d2[0]
    if abs(cr) < 0.08:
        return near
    t = ((c2 - c1)[0] * d2[1] - (c2 - c1)[1] * d2[0]) / cr
    p = c1 + d1 * t
    return p if np.hypot(*(p - near)) <= reach else near


def _sharp_fit(Q, cs, tol):
    """Fit an outline with corners: straight runs become exact lines meeting at their true intersection."""
    m = len(Q)
    runs = [Q[np.arange(a, b + 1) % m] for a, b in zip(cs, cs[1:] + [cs[0] + m])]
    lines = [_line_of(r, tol * 1.4) if len(r) >= 3 else None for r in runs]
    n = len(runs)
    pts = []
    for i in range(n):  # corner i starts run i
        prev, cur = lines[i - 1], lines[i]
        pts.append(_meet(prev, cur, Q[cs[i]], 6 * tol) if prev is not None and cur is not None else Q[cs[i]])
    segs = []
    for i, r in enumerate(runs):
        p0, p1 = pts[i], pts[(i + 1) % n]
        if lines[i] is not None or len(r) < 4:
            segs.append((p0, None, None, p1))
        else:
            r = r.copy()
            r[0], r[-1] = p0, p1
            segs += _fit_run(r, _end_tangent(r, True), _end_tangent(r, False), tol)
    return segs


def _soft_edge(a, sigma=1.6):
    """A hard-edged mask as a smooth signed distance (pixels, positive inside): its zero line runs through
    the middle of every pixel step, so traced edges come out straight and round instead of stepped, and thin
    lines keep their width."""
    ink = (a > 127).astype(np.uint8)
    sd = cv2.distanceTransform(ink, cv2.DIST_L2, 5) - cv2.distanceTransform(1 - ink, cv2.DIST_L2, 5)
    sd = np.where(ink > 0, sd - 0.5, sd + 0.5)
    return cv2.GaussianBlur(sd.astype(np.float32), (0, 0), sigma)


def _replay(ink, sc):
    """Re-draw the recorded polygons (adds and cuts, in order) at sc times the resolution."""
    a = np.zeros((ink.h * sc, ink.w * sc), np.uint8)
    for pts, v in ink.ops:
        q = np.round((np.asarray(pts, float) * ink.k + ink.m) * sc * 16).astype(np.int32)
        cv2.fillPoly(a, [q], v, cv2.LINE_AA, shift=4)
    return a


def vectorize(ink, name, sigma=2.2, tol=0.7, thr=48, min_area=40):
    """Ink -> path data in the ink's design units (elements) or tile units (tiles)."""
    exact = exact_paths(ink)
    if exact:
        return exact
    if not ink.tile:
        return contour_paths(ink, min_area)
    # Tiles: sub-pixel outlines of the drawing repeated around itself, clipped back to one tile.
    from skimage.measure import find_contours
    M = ink.w // 4
    a = np.pad(ink.a, M, mode="wrap")
    # anti-aliased ink: trace its 50% edge; hard-edged masks: trace the smoothed middle of the pixel steps
    F = np.pad(_soft_edge(a), 2, constant_values=-9) if ink.hard else np.pad(a.astype(np.float32) / 255 - 0.5, 2, constant_values=-0.5)
    parts = []
    for Cn in find_contours(F, 0.0):
        P = Cn[:, ::-1] - 2
        if len(P) < 8:
            continue
        C = clip_rect(resample(P, 1.0), M, M, M + ink.w, M + ink.h)
        if C is None or abs(area(C)) < min_area:
            continue
        Q = resample(C, 1.0)
        if len(Q) < 8:
            continue
        cs = corners(Q, k=5, thr=40)
        segs = _sharp_fit(Q, cs, 0.35) if cs else fit(Q, cs, 0.35)
        if segs:
            parts.append(_emit(segs, lambda p: ((p[0] - M) / ink.k, (p[1] - M) / ink.k), area(Q) >= 0))
    return "".join(parts)
