"""Fit measured edges with as few Pen points as possible (least-squares cubic Beziers, Schneider's method).

A run of edge samples between two true corners becomes one cubic curve with fitted handles; only when one curve
cannot follow the edge within `tol` is it split, at the worst point, into two curves that meet smoothly there
(the handles of the new point are collinear, as a smooth Pen point). Straight runs become plain lines.

Output of fit_run: a list of segments [p0, c1, c2] (start point and its two handles; the end point is the next
segment's start), or [p0] for a straight line.
"""
import numpy as np


def _unit(v):
    n = np.hypot(*v)
    return v / n if n > 1e-9 else v


def _bez(ctrl, t):
    t = np.asarray(t)[:, None]
    mt = 1 - t
    return mt ** 3 * ctrl[0] + 3 * mt * mt * t * ctrl[1] + 3 * mt * t * t * ctrl[2] + t ** 3 * ctrl[3]


def _bez1(ctrl, t):
    t = np.asarray(t)[:, None]
    mt = 1 - t
    return 3 * mt * mt * (ctrl[1] - ctrl[0]) + 6 * mt * t * (ctrl[2] - ctrl[1]) + 3 * t * t * (ctrl[3] - ctrl[2])


def _bez2(ctrl, t):
    t = np.asarray(t)[:, None]
    return 6 * (1 - t) * (ctrl[2] - 2 * ctrl[1] + ctrl[0]) + 6 * t * (ctrl[3] - 2 * ctrl[2] + ctrl[1])


def _chord(p):
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    return d / d[-1] if d[-1] > 0 else d


def _generate(p, u, t1, t2):
    """Best cubic with end tangents t1 (out of the start) and t2 (into the end, pointing back)."""
    a0, a1 = t1, t2
    C = np.zeros((2, 2))
    X = np.zeros(2)
    for i, ui in enumerate(u):
        b0, b1, b2, b3 = (1 - ui) ** 3, 3 * ui * (1 - ui) ** 2, 3 * ui * ui * (1 - ui), ui ** 3
        A0, A1 = a0 * b1, a1 * b2
        C[0, 0] += A0 @ A0
        C[0, 1] += A0 @ A1
        C[1, 1] += A1 @ A1
        tmp = p[i] - (p[0] * (b0 + b1) + p[-1] * (b2 + b3))
        X[0] += A0 @ tmp
        X[1] += A1 @ tmp
    C[1, 0] = C[0, 1]
    det = C[0, 0] * C[1, 1] - C[0, 1] * C[1, 0]
    seg = np.hypot(*(p[-1] - p[0]))
    if abs(det) > 1e-12:
        al = (X[0] * C[1, 1] - X[1] * C[0, 1]) / det
        ar = (C[0, 0] * X[1] - C[1, 0] * X[0]) / det
    else:
        al = ar = seg / 3
    if al < 1e-6 * seg or ar < 1e-6 * seg:
        al = ar = seg / 3
    return np.array([p[0], p[0] + a0 * al, p[-1] + a1 * ar, p[-1]])


def _reparam(ctrl, p, u):
    q, q1, q2 = _bez(ctrl, u), _bez1(ctrl, u), _bez2(ctrl, u)
    num = np.sum((q - p) * q1, axis=1)
    den = np.sum(q1 * q1, axis=1) + np.sum((q - p) * q2, axis=1)
    nu = u - np.where(np.abs(den) > 1e-12, num / np.where(den == 0, 1, den), 0)
    return np.clip(nu, 0, 1)


def _fit(p, t1, t2, tol, depth=0):
    if len(p) <= 3:
        seg = np.hypot(*(p[-1] - p[0])) / 3
        return [np.array([p[0], p[0] + t1 * seg, p[-1] + t2 * seg, p[-1]])]
    u = _chord(p)
    ctrl = _generate(p, u, t1, t2)
    for _ in range(6):
        err = np.hypot(*(_bez(ctrl, u) - p).T)
        if err.max() <= tol:
            return [ctrl]
        u = _reparam(ctrl, p, u)
        ctrl = _generate(p, u, t1, t2)
    err = np.hypot(*(_bez(ctrl, u) - p).T)
    if err.max() <= tol or depth > 12:
        return [ctrl]
    # Split at the worst point; the new Pen point is smooth (one tangent through it).
    i = int(np.clip(np.argmax(err), 2, len(p) - 3))
    k = min(4, i, len(p) - 1 - i)
    tc = _unit(p[i + k] - p[i - k])
    return _fit(p[: i + 1], t1, -tc, tol, depth + 1) + _fit(p[i:], tc, t2, tol, depth + 1)


def _line_dev(p):
    a, b = p[0], p[-1]
    ch = b - a
    L = np.hypot(*ch)
    if L < 1e-9:
        return np.hypot(*(p - a).T)
    return np.abs(ch[0] * (p[:, 1] - a[1]) - ch[1] * (p[:, 0] - a[0])) / L


def end_tangent(p, skip=3, span=8):
    """Tangent out of p[0], measured past the few samples a blurred corner rounds off."""
    n = len(p)
    s = min(skip, max(0, n // 4))
    e = min(n - 1, s + span)
    return _unit(p[e] - p[s]) if e > s else _unit(p[-1] - p[0])


def smooth_edge(p, sigma, closed=False):
    """Take the pixel noise off a measured edge (Gaussian along it); the end points stay where they are."""
    from scipy.ndimage import gaussian_filter1d
    if sigma <= 0 or len(p) < 8:
        return p
    q = gaussian_filter1d(p, sigma, axis=0, mode="wrap" if closed else "nearest")
    if not closed:
        # Blend back to the measured points at the ends, so corners do not move.
        n = len(p)
        w = np.clip(np.minimum(np.arange(n), np.arange(n)[::-1]) / (3 * sigma), 0, 1)[:, None]
        q = p * (1 - w) + q * w
    return q


def fit_run(p, tol=1.0, line_tol=1.2, closed=False, sigma=2.0):
    """Segments for one run of edge samples (first and last sample are the run's end points)."""
    p = smooth_edge(np.asarray(p, float), sigma, closed)
    core = p[4:-4] if len(p) > 24 else p
    if not closed and _line_dev(np.vstack([p[:1], core, p[-1:]])).max() < line_tol:
        return [[p[0]]]
    if closed:
        t = end_tangent(np.vstack([p[-5:-1], p[:9]]), skip=0, span=8)
        t1, t2 = t, -t
    else:
        t1 = end_tangent(p)
        t2 = end_tangent(p[::-1])
    return [[c[0], c[1], c[2]] for c in _fit(p, t1, t2, tol)]
