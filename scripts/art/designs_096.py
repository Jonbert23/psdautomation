"""Design 96: navy jersey with a batik floral yoke and side panels (cyan, teal and white flowers, fronds, waves and dots
on navy) framed by a black arc and black side bands, white piping lines and cyan blades down the sides, and three
faint floral stripes down the body (reference "esport template/images/153_676173331597861833.jpg", 2821 x 4096 px,
shapes fitted on a 1376 x 2000 copy, stripes on a 688 x 1000 copy). Mirrored about the reference's axis x 687.5 px
of 1376 (black mask flip IoU 0.993 there).
The pill and "logo" marks and "SPONSOR" are left out. Scratch scripts: scratchpad d096/ (zone.py, clean.py, spec.json).

Measured, then rebuilt (ref_data/d096.json):
  colours   navy #073559, black, white #fbfcfd, cyan #03afc2, teal #067a93, stripe marks #0b4266 (k-means)
  shapes    the black arc, shoulders and bands, the white piping, the cyan blades and the floral zone's outline are
            flat-colour regions fitted with checks/fit_shapes.py (organic: smooth cubic Beziers, corners kept sharp,
            curve_tol 1.2 px on the 2000 px copy), then averaged along their length (sigma 0.9 units) between their
            corners so the pieces join without ripples; the zone is what a flood fill from the panel edges reaches without crossing black
            (black grown 6 px to seal the thin channels, then shrunk back)
  stripes   three bands of faint marks: x 174-254 and 304-383 px (and the mirror), sharp edges, from under the arc
            (its lower edge, sampled every 8 px) to the hem; the marks cover 32 % of a band in the reference
  floral    my own seeded batik: scalloped five- to seven-petal flowers outlined in white (0.55 units) with cyan
            notched fills, frond fans of tapered cyan and teal strokes, groups of cyan waves, cyan dot runs and white
            rings, packed into the zone at the reference's motif sizes (flowers 9-15 units, strokes 0.5-1 units);
            nothing is copied from the reference's own marks
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d096.json")) as _f:
    _D96 = json.load(_f)

_C96 = ["#073559", "#03afc2", "#000000", "#fbfcfd"]
_DX = 50 - _D96["axis_px"] * 100 / _D96["W"]  # the reference's mirror axis onto x 50


def _u(px, py):
    return np.array([(px - _D96["axis_px"]) * 100 / _D96["W"] + 50, py * 125 / _D96["H"]])


def _flat(p0, c1, c2, p3, tol=0.02):
    p0, c1, c2, p3 = (np.array(v, float) for v in (p0, c1, c2, p3))

    def bez(t):
        t = np.asarray(t)[:, None]
        return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3
    ts = [0.0, 1.0]
    for _ in range(12):
        new = []
        for a, b in zip(ts[:-1], ts[1:]):
            new.append(a)
            q = bez(np.linspace(a, b, 7))
            d = q[-1] - q[0]
            n = np.array([-d[1], d[0]]) / (np.hypot(*d) + 1e-12)
            if np.abs((q - q[0]) @ n).max() > tol:
                new.append((a + b) / 2)
        new.append(1.0)
        if len(new) == len(ts):
            break
        ts = new
    return bez(ts[:-1]).tolist()


def _outline(r):
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            pts.extend(_flat(*s[1:5]))
    return np.array(pts) + [_DX, 0]


def _smooth_ring(P, sigma=0.9, corner=25.0):
    """Average the outline along its own length (Gaussian, sigma in units) between its sharp corners, so the
    fitted curve pieces join without small ripples; corners stay where they are."""
    from scipy.ndimage import gaussian_filter1d
    P = np.asarray(P, float)
    Q = np.vstack([P, P[:1]])
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]
    t = np.arange(0, d[-1], 0.1)
    R = np.c_[np.interp(t, d, Q[:, 0]), np.interp(t, d, Q[:, 1])]
    n = len(R)
    k = 6
    u, v = R - np.roll(R, k, 0), np.roll(R, -k, 0) - R
    ang = np.degrees(np.abs(np.arctan2(u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0], (u * v).sum(1))))
    cs = [i for i in range(n) if ang[i] > corner and ang[i] == ang[[(i + j) % n for j in range(-k, k + 1)]].max()]
    if not cs:
        return np.c_[gaussian_filter1d(R[:, 0], sigma / 0.1, mode="wrap"), gaussian_filter1d(R[:, 1], sigma / 0.1, mode="wrap")][::3]
    out = []
    for a, b in zip(cs, cs[1:] + [cs[0] + n]):
        run = R[np.arange(a, b + 1) % n]
        if len(run) > 8:
            sg = min(sigma / 0.1, len(run) / 6)
            S = np.c_[gaussian_filter1d(run[:, 0], sg, mode="nearest"), gaussian_filter1d(run[:, 1], sg, mode="nearest")]
            w = np.clip(np.minimum(np.arange(len(run)), np.arange(len(run))[::-1]) / max(sg, 1), 0, 1)[:, None]
            run = run * (1 - w) + S * w  # the corners themselves do not move
        out.append(run[:-1][::3])
    return np.vstack(out)


def _layer(name):
    out = []
    for r in _D96["shapes"][name]:
        if r["hole"]:
            continue
        P = _smooth_ring(_outline(r))
        # edges on the panel border and on the mirror axis run straight, just outside
        P[P[:, 0] < 0.35, 0] = -0.6
        P[P[:, 0] > 49.9, 0] = 50.6
        P[P[:, 1] < 0.35, 1] = -0.6
        P[P[:, 1] > 124.65, 1] = 125.6
        out.append(P)
    return out


@el(96, "Navy batik yoke with black side bands", PA, "panel", colors=_C96, role="b", mirror=True, z=3,
    texture=["none", 0, 0])
def _(k):
    for P in _layer("black"):
        k.poly(P)


@el("096m", "Body over the batik", PA, "panel", role="m", mirror=True, z=2)
def _(k):
    # the navy body inside the black frame, drawn over the batik so the flowers end exactly at the frame
    for P in _layer("body"):
        k.poly(P)


@el("096w", "White piping", PA, "panel", role="l", mirror=True, z=3.2)
def _(k):
    for P in _layer("white"):
        k.poly(P)


@el("096c", "Cyan side blades", PA, "panel", role="a", mirror=True, z=3.1)
def _(k):
    for P in _layer("cyan"):
        k.poly(P)


# ───────── my own batik: geometry helpers ─────────

def _spline(P, n=None, closed=False, step=0.35):
    """Catmull-Rom through P, sampled about every `step` units."""
    P = np.asarray(P, float)
    if closed:
        Q = np.vstack([P[-1], P, P[0], P[1]])
    else:
        Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(1, len(Q) - 2):
        p0, p1, p2, p3 = Q[i - 1], Q[i], Q[i + 1], Q[i + 2]
        m = max(2, int(np.ceil(np.linalg.norm(p2 - p1) / step)))
        t = np.linspace(0, 1, m, endpoint=False)[:, None]
        out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out = np.vstack(out)
    return out if closed else np.vstack([out, P[-1]])


def _ribbon(C, w):
    """A stroke along C with width w (scalar or per point)."""
    C = np.asarray(C, float)
    w = np.broadcast_to(np.asarray(w, float), (len(C),))
    d = np.gradient(C, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-12
    n = np.c_[-d[:, 1], d[:, 0]]
    return np.vstack([C + n * w[:, None] / 2, (C - n * w[:, None] / 2)[::-1]])


def _ring_stroke(C, w):
    """A closed outline stroke: outer and inner offsets joined by a zero-width slit (inner run backwards)."""
    C = np.asarray(C, float)
    d = np.roll(C, -1, 0) - np.roll(C, 1, 0)
    d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-12
    n = np.c_[-d[:, 1], d[:, 0]]
    A, B = C + n * w / 2, C - n * w / 2
    return np.vstack([A, A[:1], B[:1], B[::-1], B[:1]])


def _taper(C, w, a=0.25, b=0.35):
    t = np.linspace(0, 1, len(C))
    return w * np.clip(np.minimum(t / a, (1 - t) / b), 0.08, 1) ** 0.7


def _disc(c, r, n=None):
    n = n or (8 if r < 0.5 else 12)
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.c_[c[0] + r * np.cos(a), c[1] + r * np.sin(a)]


def _rot(v, a):
    return np.array([v[0] * np.cos(a) - v[1] * np.sin(a), v[0] * np.sin(a) + v[1] * np.cos(a)])


# ───────── where the batik may go: a raster of the zone (left half), and an occupancy raster ─────────
_RS = 5.0  # raster cells per unit


def _raster(polys, grow=0.0):
    import cv2
    m = np.zeros((int(125 * _RS) + 1, int(51 * _RS) + 1), np.uint8)
    for P in polys:
        cv2.fillPoly(m, [np.round(np.asarray(P) * _RS * 16).astype(np.int32)], 1, cv2.LINE_8, shift=4)
    if grow:
        r = int(round(grow * _RS))
        m = cv2.dilate(m, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)))
    return m


def _all_in(m, P):
    P = np.asarray(P)
    ix = np.clip(np.round(P[:, 0] * _RS).astype(int), 0, m.shape[1] - 1)
    iy = np.clip(np.round(P[:, 1] * _RS).astype(int), 0, m.shape[0] - 1)
    inside = (P[:, 0] >= -0.6) & (P[:, 0] <= 51) & (P[:, 1] >= -0.6) & (P[:, 1] <= 125.6)
    return bool(np.all(m[iy, ix][inside] > 0))


def _batik():
    """Every mark of the floral zone, by colour: {"w": [...], "c": [...], "t": [...]} (left half, panel units)."""
    import cv2
    zone = _layer("zone")
    zcore = _raster(zone)
    allowed = np.zeros_like(zcore)
    allowed[:, : int(50.0 * _RS)] = 1  # anywhere left of the axis: the body piece covers what runs inside
    occ = np.zeros_like(zcore)
    out = {"w": [], "c": [], "t": []}
    r = np.random.default_rng(9601)

    def fits(polys, pad=0.6):
        for P in polys:
            if not _all_in(allowed, P):
                return False
        tmp = np.zeros_like(occ)
        for P in polys:
            cv2.fillPoly(tmp, [np.round(np.asarray(P) * _RS * 16).astype(np.int32)], 1, cv2.LINE_8, shift=4)
        g = int(round(pad * _RS))
        tmp = cv2.dilate(tmp, np.ones((2 * g + 1, 2 * g + 1), np.uint8))
        return not np.any(tmp & occ)

    def take(marks):
        for col, P in marks:
            out[col].append(P)
            cv2.fillPoly(occ, [np.round(np.asarray(P) * _RS * 16).astype(np.int32)], 1, cv2.LINE_8, shift=4)

    def flower(c, R, rot):
        n = int(r.integers(5, 8))
        marks = []
        D = np.pi / n * 0.96
        plen = r.uniform(0.78, 1.12, n)
        for i in range(n):
            th = rot + 2 * np.pi * i / n
            t = np.linspace(0, 1, 34)
            ph = th - D + 2 * D * t
            scal = 1 + 0.07 * np.abs(np.sin(3 * np.pi * t))  # scalloped rim
            rr = R * (0.3 + 0.7 * np.sin(np.pi * t) ** 0.6) * scal * plen[i]
            rim = np.c_[c[0] + rr * np.cos(ph), c[1] + rr * np.sin(ph)]
            marks.append(("w", _ribbon(rim, 0.55)))
            kind = r.integers(3)
            mid = c + 0.58 * R * plen[i] * np.array([np.cos(th), np.sin(th)])
            if kind == 0:  # notched cyan fill
                q = np.linspace(0, 2 * np.pi, 28, endpoint=False)
                s = R * plen[i] * 0.27 * (1 + 0.18 * np.sin(3 * q + r.random() * 6)) * (1 - 0.18 * np.clip((np.abs(np.sin(2.5 * q)) - 0.8) / 0.2, 0, 1) ** 2)
                blob = np.c_[s * np.cos(q) * 1.15, s * np.sin(q) * 0.8]
                blob = np.array([_rot(v, th) for v in blob]) + mid
                marks.append(("c", _spline(blob, closed=True, step=0.4)))
            elif kind == 1:  # fronds from the petal base
                for j in range(4):
                    a = th + (j - 1.5) * D * 0.42
                    p0 = c + 0.42 * R * np.array([np.cos(a), np.sin(a)])
                    p1 = c + 0.83 * R * np.array([np.cos(a + 0.12), np.sin(a + 0.12)])
                    C = _spline([p0, (p0 + p1) / 2 + _rot(np.array([0.25, 0]), a + 1.6), p1], step=0.3)
                    marks.append(("c", _ribbon(C, _taper(C, 0.75, 0.15, 0.6))))
            else:  # a dotted line inside the rim
                rim2 = np.c_[c[0] + 0.78 * rr * np.cos(ph), c[1] + 0.78 * rr * np.sin(ph)]
                L = np.r_[0, np.cumsum(np.hypot(*np.diff(rim2, axis=0).T))]
                for s_ in np.arange(0.8, L[-1] - 0.5, 1.15):
                    p = np.array([np.interp(s_, L, rim2[:, 0]), np.interp(s_, L, rim2[:, 1])])
                    marks.append(("c", _disc(p, 0.3, 8)))
        ring = c + 0.0
        marks.append(("w", _ring_stroke(_disc(ring, R * 0.26, 24), 0.5)))
        marks.append(("c", _disc(ring, R * 0.14, 12)))
        return marks

    def fronds(c, L, rot, col):
        marks = []
        k = int(r.integers(5, 9))
        for j in range(k):
            a = rot + (j - (k - 1) / 2) * 0.26
            bend = 0.35 * (j - (k - 1) / 2) / k
            p0 = c + _rot(np.array([0.6, 0]), a)
            p1 = c + _rot(np.array([L * (0.75 + 0.25 * np.cos(j)), 0]), a + bend)
            C = _spline([p0, (p0 + p1) / 2 + _rot(np.array([0, 0.3]), a), p1], step=0.3)
            marks.append((col, _ribbon(C, _taper(C, 0.85, 0.12, 0.55))))
        return marks

    def waves(c, L, rot, col):
        marks = []
        k = int(r.integers(3, 6))
        ph = r.random() * 6
        for j in range(k):
            x = np.linspace(-L / 2, L / 2, 9)
            y = 0.8 * np.sin(x / L * 2 * np.pi * 1.3 + ph) + j * 1.35
            P = np.array([_rot(v, rot) for v in np.c_[x, y]]) + c
            C = _spline(P, step=0.35)
            marks.append((col, _ribbon(C, _taper(C, 0.6, 0.15, 0.15))))
        return marks

    def dots(c, rot):
        marks = []
        nx, ny = int(r.integers(2, 5)), int(r.integers(2, 4))
        for i in range(nx):
            for j in range(ny):
                p = c + _rot(np.array([i * 1.25 + (j % 2) * 0.62, j * 1.1]), rot)
                marks.append(("c", _disc(p, 0.38, 8)))
        return marks

    def cloud(c, R):
        q = np.linspace(0, 2 * np.pi, 40, endpoint=False)
        ph = r.random(3) * 6
        rr = R * (1 + 0.16 * np.sin(2 * q + ph[0]) + 0.1 * np.sin(3 * q + ph[1])) * (1 + 0.06 * np.abs(np.sin(5 * q + ph[2])))
        C = np.c_[c[0] + rr * np.cos(q), c[1] + rr * np.sin(q) * 0.85]
        marks = [("w", _ring_stroke(_spline(C, closed=True, step=0.35), 0.55))]
        s_ = 0.55 * rr * (1 - 0.16 * np.clip((np.abs(np.sin(3.5 * q + ph[0])) - 0.8) / 0.2, 0, 1) ** 2)
        B = np.c_[c[0] + s_ * np.cos(q) + R * 0.08, c[1] + s_ * np.sin(q) * 0.85]
        marks.append(("c", _spline(B, closed=True, step=0.4)))
        return marks

    def ring(c, R):
        marks = [("w", _ring_stroke(_disc(c, R, 28), 0.5))]
        if r.random() < 0.6:
            marks.append(("c", _disc(c, R * 0.55, 14)))
        return marks

    # flowers on a jittered grid (largest first), then fillers into what is left
    H, W = zcore.shape
    cand = [np.array([x, y]) for y in np.arange(4, 125, 12.0) for x in np.arange(3 + (y // 12 % 2) * 6, 50, 12.0)]
    r.shuffle(cand)
    for c in cand:
        c = c + r.uniform(-3.5, 3.5, 2)
        if not _all_in(zcore, [c]):
            continue
        for R in (11.0, 9.5, 8.0, 6.5):
            m = flower(c, R, r.random() * 6.3)
            if fits([P for _, P in m], 0.8):
                take(m)
                break
    for tries in range(4500):
        c = np.array([r.uniform(-1, 50.5), r.uniform(-1, 125)])
        if not _all_in(zcore, [c]):
            continue
        kind = r.random()
        if kind < 0.18:
            m = cloud(c, r.uniform(2.8, 5.5))
        elif kind < 0.42:
            m = fronds(c, r.uniform(2.5, 5.0), r.random() * 6.3, "c" if r.random() < 0.7 else "t")
        elif kind < 0.72:
            m = waves(c, r.uniform(6, 14), r.random() * 6.3, "c" if r.random() < 0.8 else "t")
        elif kind < 0.87:
            m = dots(c, r.random() * 6.3)
        else:
            m = ring(c, r.uniform(1.2, 2.4))
        if fits([P for _, P in m], 0.45):
            take(m)
    return out


_BATIK = None


def _marks(col):
    def f(k):
        global _BATIK
        if _BATIK is None:
            _BATIK = _batik()
        for P in _BATIK[col]:
            k.poly(P)
    return f


el("096f1", "Batik cyan marks", MA, "panel", role="a", mirror=True, z=1.1)(_marks("c"))
el("096f2", "Batik teal marks", MA, "panel", role="#067a93", mirror=True, z=1.0)(_marks("t"))
el("096f3", "Batik white outlines", MA, "panel", role="l", mirror=True, z=1.2)(_marks("w"))


# ───────── the faint floral stripes: the same kind of marks, one colour, clipped to the bands ─────────

def _clip(P, C):
    """Sutherland-Hodgman: polygon P clipped by the convex polygon C (counter-clockwise or not)."""
    C = np.asarray(C, float)
    if 0.5 * np.sum(C[:, 0] * np.roll(C[:, 1], -1) - np.roll(C[:, 0], -1) * C[:, 1]) < 0:
        C = C[::-1]
    out = [np.asarray(p, float) for p in P]
    for i in range(len(C)):
        a, b = C[i], C[(i + 1) % len(C)]
        n = np.array([-(b - a)[1], (b - a)[0]])
        inp, out = out, []
        if not inp:
            break
        for j in range(len(inp)):
            p, q = inp[j - 1], inp[j]
            fp, fq = (p - a) @ n, (q - a) @ n
            if fq >= 0:
                if fp < 0:
                    out.append(p + (q - p) * fp / (fp - fq))
                out.append(q)
            elif fp >= 0:
                out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out) if len(out) >= 3 else None


def _bands():
    arc = np.array(_D96["arc_bottom_px"], float)
    out = []
    for x0, x1 in ((174, 254), (304, 343.5)):
        xs = np.linspace(x0, x1, 9)
        top = [_u(x, np.interp(x, arc[:, 0], arc[:, 1]) - 2) for x in xs]
        out.append(np.vstack([top, [_u(x1, 1001), _u(x0, 1001)]]))
    return out


def _stripe_marks():
    r = np.random.default_rng(9602)
    marks = []
    for B in _bands():
        x0, x1 = B[:, 0].min(), B[:, 0].max()
        y0 = B[:, 1].min()
        for y in np.arange(y0 - 2, 127, 4.2):
            for x in np.arange(x0 - 2, x1 + 2, 4.2):
                c = np.array([x, y]) + r.uniform(-1.6, 1.6, 2)
                kind = r.random()
                a = r.random() * 6.3
                if kind < 0.3:  # frond fan
                    k = int(r.integers(4, 7))
                    for j in range(k):
                        aa = a + (j - (k - 1) / 2) * 0.3
                        p1 = c + _rot(np.array([4.2, 0]), aa)
                        C = _spline([c, (c + p1) / 2 + _rot(np.array([0, 0.35]), aa), p1], step=0.35)
                        marks.append(_ribbon(C, _taper(C, 0.75, 0.12, 0.55)))
                elif kind < 0.55:  # scalloped petal outline
                    t = np.linspace(0, 1, 26)
                    ph = a - 0.9 + 1.8 * t
                    rr = 4.6 * (0.3 + 0.7 * np.sin(np.pi * t) ** 0.6) * (1 + 0.07 * np.abs(np.sin(3 * np.pi * t)))
                    rim = np.c_[c[0] + rr * np.cos(ph), c[1] + rr * np.sin(ph)]
                    marks.append(_ribbon(rim, 0.5))
                elif kind < 0.75:  # wave pair
                    for j in range(2):
                        xx = np.linspace(-3, 3, 7)
                        P = np.array([_rot(v, a) for v in np.c_[xx, 0.6 * np.sin(xx * 1.2) + j * 1.2]]) + c
                        C = _spline(P, step=0.35)
                        marks.append(_ribbon(C, _taper(C, 0.55, 0.15, 0.15)))
                else:  # dot run
                    for j in range(int(r.integers(3, 6))):
                        marks.append(_disc(c + _rot(np.array([j * 1.2, 0.3 * np.sin(j)]), a), 0.36, 8))
    out = []
    for P in marks:
        for B in _bands():
            Q = _clip(P, B)
            if Q is not None and abs(0.5 * np.sum(Q[:, 0] * np.roll(Q[:, 1], -1) - np.roll(Q[:, 0], -1) * Q[:, 1])) > 0.02:
                out.append(Q)
    return out


@el("096s", "Faint floral stripes", MA, "panel", role="#0b4266", mirror=True, z=2.5)
def _(k):
    for P in _stripe_marks():
        k.poly(P)
