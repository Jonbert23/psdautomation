"""Design 74: white jersey with a grey splatter-camo texture: soft grey and pale grey masses with halftone edges,
white splash veins cutting through them and thin grey drips, drops and specks on top (reference
"esport template/images/113_4597682767104485696.jpg", 696 x 980 px). No mirror (the texture is free-form).

The whole design is a texture, so every mark here is generated (seeded noise fields, random walks); nothing is
fitted from or traced over the reference's marks. What was measured and matched (scratchpad d074/f1-f3.py; lettering, logo and the arrow mark masked out):

  colours    white 255, grey 204 (#cccccc, the masses, halftone dots and drips), pale grey 230 (#e6e6e6).
  coverage   of the panel: white 60.5 %, pale grey 21.1 %, grey 17.9 % (thin lines and specks 6 % of it).
  scale      the masses' autocorrelation falls to one half at 4 - 5 units; the fields are noise smoothed with a
             5.5 / 6 unit Gaussian plus a finer 1.6 unit layer for ragged edges.
  halftone   a square lattice turned 31 degrees (atan 3/5), pitch 7.15 px on the reference (FFT peaks (15, 9) and
             (-9, 15) on 128 px patches, about 1.0 unit); drawn at 1.2 units to keep the file modest. Dots grow with
             the same field as the masses up to coverage 0.62 at the mass edge; inside the mass white holes carry the
             halftone on (0.38 at the edge, shrinking inward). Both greys use the lattice; dots hidden under the
             white veins are left out.
  splatter   white veins 1.4 - 4.4 units wide that branch and end in drops, thin white cracks; grey drips
             0.16 - 0.34 units wide, often broken into dashes, with drops of 0.45 - 1.3 units, two bursts, specks.
  result     panel coverage white 61.2 %, pale 20.6 %, grey 18.2 % (8 px/unit render). Path data about 260 KB
             (some 2,200 halftone dots), over the 150 KB aim.
"""
import numpy as np

from elements import *  # noqa: F401,F403

_C74 = ["#ffffff", "#cccccc", "#e6e6e6", "#707070"]
_G = 4  # field samples per unit
_GW, _GH = 104 * _G, 129 * _G  # the field covers x -2..102, y -2..127


def _noise(seed, sigma):
    import cv2
    r = np.random.default_rng(seed)
    a = r.standard_normal((_GH, _GW)).astype(np.float32)
    a = cv2.GaussianBlur(a, (0, 0), sigma * _G, borderType=cv2.BORDER_REFLECT)
    return (a - a.mean()) / a.std()


def _fields():
    g = 0.9 * _noise(7401, 5.5) + 0.14 * _noise(7402, 1.6)
    l = 0.9 * _noise(7403, 6.0) + 0.14 * _noise(7404, 1.7)
    return g / g.std(), l / l.std()


_FG, _FL = _fields()


def _q(F, cover):
    """The level of F above which `cover` of the panel lies."""
    return float(np.quantile(F[2 * _G:-2 * _G, 2 * _G:-2 * _G], 1 - cover))


_TG, _TL = _q(_FG, 0.16), _q(_FL, 0.27)     # solid grey and pale grey masses


def _tone(F, sigma):
    import cv2
    a = cv2.GaussianBlur(F, (0, 0), sigma * _G, borderType=cv2.BORDER_REFLECT)
    return a / a.std()


_TNG, _TNL = _FG, _FL  # the halftone grades on the same field as the masses, so dots, edge and holes agree
_SG0, _SG1, _SG2 = _q(_TNG, 0.37), _TG, _q(_TNG, 0.09)
_SL0, _SL1 = _q(_TNL, 0.34), _TL


def _at(F, x, y):
    i = np.clip(((np.asarray(y) + 2) * _G).astype(int), 0, _GH - 1)
    j = np.clip(((np.asarray(x) + 2) * _G).astype(int), 0, _GW - 1)
    return F[i, j]


def _contours(F, t, min_area=1.0):
    """Smooth outlines of F > t in units: (ring, is_hole)."""
    from skimage.measure import find_contours
    from scipy.ndimage import gaussian_filter1d
    out = []
    P = np.pad(F, 1, constant_values=F.min() - 1)
    for c in find_contours(P, t):
        Q = (c[:, ::-1] - 1) / _G - 2  # (x, y) units
        if len(Q) < 8:
            continue
        d = np.r_[0, np.cumsum(np.hypot(*np.diff(Q, axis=0).T))]
        if d[-1] < 2:
            continue
        s = np.arange(0, d[-1], 0.25)
        R = np.c_[np.interp(s, d, Q[:, 0]), np.interp(s, d, Q[:, 1])]
        R = np.c_[gaussian_filter1d(R[:, 0], 2.0, mode="wrap"), gaussian_filter1d(R[:, 1], 2.0, mode="wrap")][::2]
        a = 0.5 * np.sum(R[:, 0] * np.roll(R[:, 1], -1) - np.roll(R[:, 0], -1) * R[:, 1])
        if abs(a) < min_area:
            continue
        out.append((R, a))
    # find_contours on a padded field: outer rings run one way, holes the other
    sgn = np.sign(sum(a for _, a in out if abs(a) == max(abs(b) for _, b in out))) if out else 1
    return [(R, np.sign(a) != sgn) for R, a in out]


def _masses(k, F, t):
    for R, hole in _contours(F, t):
        if hole:
            k.cut(R)
        else:
            k.poly(R)
    for R, hole in _contours(F, t):  # holes after every outer ring, so a later ring cannot refill them
        if hole:
            k.cut(R)


def _lattice(p=1.0, ang=31.0):
    a = np.radians(ang)
    u, v = np.array([np.cos(a), np.sin(a)]) * p, np.array([-np.sin(a), np.cos(a)]) * p
    n = int(180 / p)
    i, j = np.meshgrid(np.arange(-n, n), np.arange(-n, n))
    P = np.c_[i.ravel(), j.ravel()] @ np.array([u, v]) + [50, 62.5]
    return P[(P[:, 0] > -1) & (P[:, 0] < 101) & (P[:, 1] > -1) & (P[:, 1] < 126)]


def _circle(x, y, r, n=32):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.c_[x + r * np.cos(t), y + r * np.sin(t)]


def _halftone(k, F, t, tone, s0, s1, holes=False, skip=None, p=1.2):
    """Dots on the lattice outside the mass (F < t), sized by the broader tone field: coverage 0 at tone s0 up to
    0.62 at s1. With `holes`: white holes inside the mass (F > t) instead, coverage 0.38 at tone s0 shrinking to
    nothing at s1."""
    P = _lattice(p)
    f = _at(F, P[:, 0], P[:, 1])
    v = _at(tone, P[:, 0], P[:, 1])
    u = np.clip((v - s0) / (s1 - s0), 0, 1)
    c = 0.38 * (1 - u) ** 1.1 if holes else 0.62 * u ** 0.9
    keep = ((f > t) if holes else (f < t)) & (c > 0.1)
    if skip is not None:
        keep &= _at(skip[0], P[:, 0], P[:, 1]) < skip[1]
    a, kk, m = _vein_mask()
    q = np.linspace(0, 2 * np.pi, 8, endpoint=False)
    for (x, y), cc in zip(P[keep], c[keep]):
        r = p * np.sqrt(cc / np.pi)
        if r < 0.2:
            continue
        Q = np.round((np.c_[x + r * np.cos(q), y + r * np.sin(q)] * kk + m)).astype(int)
        ok = (Q[:, 0] >= 0) & (Q[:, 0] < a.shape[1]) & (Q[:, 1] >= 0) & (Q[:, 1] < a.shape[0])
        if ok.all() and (a[Q[:, 1], Q[:, 0]] > 127).all():
            continue  # wholly under a white vein
        k.poly(_circle(x, y, r))


_VM = []


def _vein_mask():
    """The white veins painted once, to leave out dots they hide."""
    if not _VM:
        from vectorkit import Ink
        k = Ink(100, 125, px=1400)
        _veins(k)
        _VM.append((k.a, k.k, k.m))
    return _VM[0]


# ── splatter: random walks, seeded ──

def _walk(r, p0, th, n, step, turn, per=12):
    P = [np.array(p0, float)]
    for _ in range(n):
        th += r.normal(0, turn)
        P.append(P[-1] + step * np.array([np.cos(th), np.sin(th)]))
    from vectorkit import spline
    return spline(np.array(P), n=per * n)


def _taper(k, C, w):
    """A band along C with half-width profile w (array), pointed ends."""
    from vectorkit import normals
    N = normals(C)
    k.poly(np.vstack([C + N * w[:, None], (C - N * w[:, None])[::-1]]))


def _vein(k, r, p0, th, L, w0):
    n = max(3, int(L / 4))
    C = _walk(r, p0, th, n, L / n, 0.26, per=6)
    t = np.linspace(0, 1, len(C))
    w = w0 / 2 * (0.3 + 0.7 * (1 - t) ** 0.8) * np.clip(t / 0.04, 0, 1) ** 0.5
    for _ in range(r.integers(0, 3)):  # swellings
        c, s = r.uniform(0.15, 0.8), r.uniform(0.04, 0.1)
        w = w * (1 + r.uniform(0.3, 0.8) * np.exp(-((t - c) / s) ** 2))
    w = w * np.clip((1 - t) / 0.08, 0, 1) ** 0.5 + 0.02
    _taper(k, C, w)
    if r.random() < 0.6:  # a drop past a thin neck at the end
        d = C[-1] - C[-2]
        d /= np.linalg.norm(d)
        q = C[-1] + d * r.uniform(0.6, 1.6)
        k.poly(_circle(*q, r.uniform(0.35, 0.8) * w0))
    return C


def _veins(k):
    r = np.random.default_rng(7410)
    for _ in range(36):
        p0 = r.uniform([-5, -5], [105, 130])
        th = r.uniform(0, 2 * np.pi)
        w0 = r.uniform(1.4, 4.4)
        C = _vein(k, r, p0, th, r.uniform(16, 46), w0)
        for _ in range(r.integers(1, 4)):  # branches
            i = r.integers(len(C) // 6, len(C) * 4 // 5)
            d = C[i + 1] - C[i]
            th2 = np.arctan2(d[1], d[0]) + r.choice([-1, 1]) * r.uniform(0.4, 1.1)
            _vein(k, r, C[i], th2, r.uniform(4, 14), w0 * r.uniform(0.3, 0.55))
    for _ in range(30):  # thin white cracks
        p0 = r.uniform([-5, -5], [105, 130])
        _drip(k, r, p0, r.uniform(0, 2 * np.pi), r.uniform(6, 22), r.uniform(0.14, 0.3), dashes=False)
    # white specks inside the grey masses
    P = r.uniform([0, 0], [100, 125], (2200, 2))
    P = P[_at(_TNG, P[:, 0], P[:, 1]) > _SG2][:70]
    for x, y in P:
        k.poly(_circle(x, y, r.uniform(0.18, 0.55)))


def _drip(k, r, p0, th, L, w, dashes=True):
    n = max(2, int(L / 5))
    C = _walk(r, p0, th, n, L / n, 0.08)
    t = np.linspace(0, 1, len(C))
    wt = w / 2 * np.clip(np.minimum(t / 0.1, (1 - t) / 0.15), 0, 1) ** 0.6 + 0.01
    if dashes and r.random() < 0.5:  # broken into dashes
        s = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]
        a = 0.0
        while a < s[-1]:
            b = a + r.uniform(1.0, 4.5)
            m = (s >= a) & (s <= b)
            if m.sum() > 2:
                _taper(k, C[m], wt[m])
            a = b + r.uniform(0.35, 1.2)
    else:
        _taper(k, C, wt)
    return C


def _splatter(k):
    r = np.random.default_rng(7420)
    for _ in range(42):  # lone drips, some carrying a drop
        p0 = r.uniform([-5, -5], [105, 130])
        th = r.uniform(0, 2 * np.pi)
        C = _drip(k, r, p0, th, r.uniform(8, 30), r.uniform(0.16, 0.32))
        if r.random() < 0.3:
            i = r.integers(len(C) // 3, len(C))
            k.poly(_circle(*C[i], r.uniform(0.45, 1.3)))
    for _ in range(2):  # bursts: a drop with drips running out of it
        c = r.uniform([5, 5], [95, 120])
        R = r.uniform(1.2, 2.0)
        k.poly(_circle(*c, R))
        for _ in range(r.integers(3, 6)):
            th = r.uniform(0, 2 * np.pi)
            p0 = c + R * 0.8 * np.array([np.cos(th), np.sin(th)])
            C = _drip(k, r, p0, th, r.uniform(4, 14), r.uniform(0.18, 0.32))
            if r.random() < 0.4:
                k.poly(_circle(*C[-1], r.uniform(0.35, 0.8)))
    for _ in range(18):  # loose drops, slightly stretched
        c = r.uniform([0, 0], [100, 125])
        a, b, th = r.uniform(0.4, 1.4), r.uniform(0.55, 0.95), r.uniform(0, np.pi)
        t = np.linspace(0, 2 * np.pi, 32, endpoint=False)
        E = np.c_[a * np.cos(t), a * b * np.sin(t)] @ np.array([[np.cos(th), np.sin(th)], [-np.sin(th), np.cos(th)]])
        k.poly(E + c)
    for _ in range(150):  # specks
        c = r.uniform([0, 0], [100, 125])
        k.poly(_circle(*c, r.uniform(0.2, 0.34)))


@el(74, "White with grey splatter halftone camo", MA, "panel", colors=_C74, role="a", mirror=False, z=3,
    texture=["none", 0, 0])
def _(k):
    """Grey masses (solid part of the grey field)."""
    _masses(k, _FG, _TG)


@el("074b", "Pale grey masses", MA, "panel", role="b", mirror=False, z=1)
def _(k):
    _masses(k, _FL, _TL)


@el("074c", "Pale grey halftone", MA, "panel", role="b", mirror=False, z=2)
def _(k):
    _halftone(k, _FL, _TL, _TNL, _SL0, _SL1, skip=(_FG, _TG))


@el("074d", "Grey halftone", MA, "panel", role="a", mirror=False, z=4)
def _(k):
    _halftone(k, _FG, _TG, _TNG, _SG0, _SG1)


@el("074g", "White halftone holes in the grey", MA, "panel", role="m", mirror=False, z=4)
def _(k):
    _halftone(k, _FG, _TG, _TNG, _SG1, _SG2, holes=True)


@el("074e", "White splash veins", MA, "panel", role="m", mirror=False, z=5)
def _(k):
    _veins(k)


@el("074f", "Grey drips, drops and specks", MA, "panel", role="a", mirror=False, z=6)
def _(k):
    _splatter(k)
