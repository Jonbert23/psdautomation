"""Design 32: black jersey with dark grey vine linework, a blue low-poly panel on the upper right edged by a white band
and a black line with a lightning notch, and a grey ornamental panel with black claw slashes between them
(reference "esport template/images/043_969470257286332582.jpg", 428 x 626 px). Not mirrored.

The art occupies y 12.5-626 px (a white margin and a 1-px mock-up line sit above it), mapped to the panel by _u:
x * 100 / 428, (y - 12.5) * 125 / 613.5. "SPONSOR", "LOGO CLUB", the crest and the dragon illustration are not
drawn: the dragon and the dark creature on the left are replaced by my own procedural linework of matched tone and
density. Scratch scripts: scratchpad d032/ (m1-m6.py).
  colours   black #030303 (k-means), blue facets (RGB) base (33,49,98) 37%, (33,53,111) 23%, (28,41,84) 21%,
            (39,60,122) 10%, (49,69,127) 9%; band white with #d2d2d2 marbling (band mean grey 209: 47% at 200-220,
            26% above 240); grey panel: 24% black line (<40), 30% mid grey 70-100, 14% 100-130, 25% light 130-190.
            Left: dark grey lines #181818 covering 30-35% (median lit grey 24), lines ~3 px, gaps ~4-8 px.
  blue      region fitted with checks/fit_shapes.py (organic, corners kept; LOGO filled; where the crest spike and
            the SPONSOR outline cross its edge, the edge was re-measured row by row and bridged with a monotone
            cubic from the rows either side). Its inner edge (top edge to right edge) is the master curve:
  band      white band = the inner edge offset 15.8 px (perpendicular-profile median over 160 samples, IQR 15.3-16.0)
  line      black line = the next 15.0 px (horizontal run medians: band 20 px, line 19 px); offsets are mitred at
            the lightning notch's corners.
  facets    pixels classed to the nearest of the 5 blue tones (blur 2 px, median 11 px, specks under 250 px merged),
            each facet outlined as a straight-sided polygon (Douglas-Peucker 2.2 px) and the corners shared by
            neighbouring facets snapped together (within 7 px); the 4 non-base tones are drawn as white or black
            overlays whose luminance matches the measured colours.
  panel     grey panel outline (two regions: the main panel with the top-left blade, and the narrow left spike)
            fitted from the closed light-pixel mask (fit_shapes organic, 0.7 px); under SPONSOR and the crest its
            edges are bridged with monotone cubics from the measured rows/columns either side (hidden in the
            reference). The black claw slashes are the gaps between the panel's pieces.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import OR, T, iso_lines, pat

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d032.json")) as _f:
    _D = json.load(_f)
_W, _H, _Y0 = _D["W"], _D["H"], _D["Y0"]
_HA = _H - _Y0
_C32 = ["#030303", "#213162", "#5c5c5c", "#f5f5f5"]


def _u(P):
    P = np.asarray(P, float)
    return np.c_[P[:, 0] * 100 / _W, (P[:, 1] - _Y0) * 125 / _HA]


def _bez(s, step):
    p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
    n = max(6, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / step)))
    t = np.linspace(0, 1, n, endpoint=False)[:, None]
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3


def _px_segs(segs):
    """Fitted segments (units of the full 428 x 626 image) as cubic ["C", p0, c1, c2, p3] in reference pixels."""
    sc = np.array([_W / 100, _H / 125])
    res = []
    for s in segs:
        if s[0] == "L":
            a, b = np.array(s[1], float) * sc, np.array(s[2], float) * sc
            res.append(["C", a, a + (b - a) / 3, a + 2 * (b - a) / 3, b])
        else:
            res.append(["C"] + [np.array(v, float) * sc for v in s[1:5]])
    return res


def _angle(a, b):
    tin = a[4] - a[3]
    tout = b[2] - b[1]
    if np.linalg.norm(tin) < 1e-9:
        tin = a[4] - a[1]
    if np.linalg.norm(tout) < 1e-9:
        tout = b[4] - b[1]
    c = tin @ tout / (np.linalg.norm(tin) * np.linalg.norm(tout) + 1e-12)
    return np.degrees(np.arccos(np.clip(c, -1, 1)))


def _smooth(R, sigma, step=0.25):
    """Average a run along its length (Gaussian, sigma px) with both ends held; twiced so bends keep their size."""
    from scipy.ndimage import gaussian_filter1d
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(R, axis=0).T))]
    if d[-1] < 2:
        return R
    t = np.linspace(0, d[-1], max(8, int(d[-1] / step)))
    Q = np.c_[np.interp(t, d, R[:, 0]), np.interp(t, d, R[:, 1])]
    sg = min(sigma / step, len(Q) / 6)
    ch = Q[0] + (Q[-1] - Q[0]) * (t / t[-1])[:, None]
    off = Q - ch
    pad = int(4 * sg) + 1
    ext = np.vstack([-off[1:pad + 1][::-1], off, -off[-pad - 1:-1][::-1]])
    G = lambda A: np.c_[gaussian_filter1d(A[:, 0], sg, mode="nearest"), gaussian_filter1d(A[:, 1], sg, mode="nearest")]  # noqa: E731
    g1 = G(ext)
    return ch + (g1 + G(ext - g1))[pad:pad + len(Q)]


def _runs(segs, corner, sigma, step=0.25):
    """Closed outline as runs between corners (joins turning more than `corner` degrees), each smoothed."""
    n = len(segs)
    cs = [i for i in range(n) if _angle(segs[i - 1], segs[i]) > corner] or [0]
    runs = []
    for a, b in zip(cs, cs[1:] + [cs[0] + n]):
        R = np.vstack([_bez(segs[i % n], step) for i in range(a, b)] + [segs[(b - 1) % n][4][None]])
        runs.append(_smooth(R, sigma, step) if sigma else R)
    return runs


# ── the blue panel's inner edge (the master curve), in reference pixels ──
def _on_border(P):
    return (P[:, 1] < _Y0 + 2.0) | (P[:, 0] > _W - 1.5) | (P[:, 1] > _H - 1.5)


def _inner_runs():
    """The blue panel's inner edge as three runs: the smooth curve from the top edge down to the notch, the
    notch's short edge, and the curve on to the right edge. The notch itself is three measured straight lines
    (sub-pixel edge, line fits within 0.85 / 0.22 / 0.66 px) meeting at sharp corners T1 and T2."""
    segs = _px_segs(_D["blue"][0]["segs"])
    n = len(segs)
    onb = [bool(_on_border(_bez(s, 1.0)).all()) for s in segs]
    k0 = next(i for i in range(n) if onb[i - 1] and not onb[i])
    inner = []
    for j in range(n):
        i = (k0 + j) % n
        if onb[i]:
            break
        inner.append(i)
    P = np.vstack([_bez(segs[i], 0.25) for i in inner] + [segs[inner[-1]][4][None]])
    if P[0][1] > P[-1][1]:
        P = P[::-1]
    nt = _D["notch"]
    T1, T2 = np.array(nt["T1"]), np.array(nt["T2"])
    k_a = int(np.nonzero(P[:, 1] > 398)[0][0])
    A = _smooth(P[:k_a], 4.0)
    tail = np.nonzero(P[:, 1] > 432)[0]
    C = _smooth(P[tail[0]:], 4.0)
    # A runs on to T1 along the measured line La, C starts at T2 along Lc
    A = np.vstack([A, T1[None]])
    C = np.vstack([T2[None], C])
    B = np.vstack([T1, T2])
    a = A
    d0 = a[0] - a[min(20, len(a) - 1)]
    A = np.vstack([a[0] + d0 / np.linalg.norm(d0) * 60, a])
    d1 = C[-1] - C[max(0, len(C) - 21)]
    C = np.vstack([C, C[-1] + d1 / np.linalg.norm(d1) * 60])
    return [A, B, C]


def _normals(R):
    t = np.gradient(R, axis=0)
    t /= np.linalg.norm(t, axis=1)[:, None] + 1e-12
    return np.c_[t[:, 1], -t[:, 0]]


def _xline(p, dp, q, dq):
    M = np.array([dp, -dq]).T
    s = np.linalg.solve(M, q - p)
    return p + dp * s[0]


def _offset(runs, d):
    """The inner edge moved d px to the art side. Each run is offset along its normals; consecutive runs meet at
    the intersection of their end tangent lines (a mitre where they part, a trim where they cross)."""
    N0 = _normals(runs[0])
    sgn = -1.0 if np.mean(N0[:, 0]) > 0 else 1.0  # the art side is to the left (smaller x)
    ds = list(d) if np.ndim(d) else [d] * len(runs)
    O = []
    for R, dd in zip(runs, ds):
        if len(R) == 2:
            t = (R[1] - R[0]) / np.linalg.norm(R[1] - R[0])
            nrm = np.array([t[1], -t[0]])
            O.append(R + sgn * nrm * dd)
        else:
            O.append(R + sgn * _normals(R) * dd)
    if max(ds) == 0:
        return np.vstack(O)

    def end_dir(R, start):
        k = min(len(R) - 1, 24)
        v = (R[k] - R[0]) if start else (R[-1] - R[-1 - k])
        return v / np.linalg.norm(v)
    dirs = [(end_dir(R, True), end_dir(R, False)) for R in O]
    # corners between consecutive runs, from the offset lines (the notch edge is a single straight segment)
    Xs = [_xline(O[i][-1], dirs[i][1], O[i + 1][0], dirs[i + 1][0]) for i in range(len(O) - 1)]
    keep = list(range(len(O)))
    # a middle run shorter than its own corners (its two corners in reverse order) drops out
    for i in range(1, len(O) - 1):
        if (Xs[i] - Xs[i - 1]) @ dirs[i][0] <= 0:
            keep = [j for j in keep if j != i]
    if len(keep) < len(O):
        Xs = [_xline(O[a][-1], dirs[a][1], O[b][0], dirs[b][0]) for a, b in zip(keep, keep[1:])]
    res = []
    for m, i in enumerate(keep):
        R = O[i]
        if m > 0:
            R = R[(R - Xs[m - 1]) @ dirs[i][0] > 0]
            R = np.vstack([Xs[m - 1][None], R]) if len(R) else Xs[m - 1][None]
        if m < len(keep) - 1:
            R = R[(R - Xs[m]) @ dirs[i][1] < 0]
            R = np.vstack([R, Xs[m][None]]) if len(R) else Xs[m][None]
        res.append(R)
    return np.vstack(res)


_INNER = None


def _curves():
    global _INNER
    if _INNER is None:
        runs = _inner_runs()
        b, w = _D["band_px"], _D["line_px"]
        # along the notch's short edge the band and the line are thinner: 10.3 and 12.1 px (column scans x 324-360)
        _INNER = (_offset(runs, 0), _offset(runs, [b, 10.3, b]), _offset(runs, [b + w, 22.4, b + w]))
    return _INNER


def _strip(c0, c1):
    return _u(np.vstack([c0, c1[::-1]]))


def _blue_poly():
    c0 = _curves()[0]
    return _u(np.vstack([c0, [[_W + 80, c0[-1][1]], [_W + 80, -80], [c0[0][0], -80]]]))


# ── the grey panel ──
def _art_polys():
    out = []
    for r in _D["art"]:
        if r["hole"]:
            continue
        segs = _px_segs(r["segs"])
        P = np.vstack([R[:-1] for R in _runs(segs, 30, 3.0)])
        P = P.copy()
        P[P[:, 0] > _W - 2.5, 0] = _W + 4
        P[P[:, 1] > _H - 2.5, 1] = _H + 4
        P[P[:, 1] < _Y0 + 2.0, 1] = _Y0 - 4
        out.append(_u(P))
    return out


# ── procedural textures (my own; nothing of the reference's drawings) ──
def _aniso(shape, scale_px, ratio, ang, seed, periodic=False):
    """Smooth noise stretched `ratio` times along direction `ang` (radians), feature size ~scale_px pixels."""
    h, w = shape
    r = np.random.default_rng(seed)
    F = np.fft.fft2(r.standard_normal((h, w)))
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.fftfreq(w)[None, :]
    c, s = np.cos(ang), np.sin(ang)
    fa = fx * c + fy * s  # along the stretch
    fb = -fx * s + fy * c
    Hf = np.exp(-((fa * scale_px * ratio) ** 2 + (fb * scale_px) ** 2))
    Hf[0, 0] = 0
    out = np.real(np.fft.ifft2(F * Hf))
    return out / (out.std() + 1e-9)


_GS = 4.0  # field samples per panel unit
_GM = 6    # margin (units) around the panel


def _panel_field(scale_u, ratio, ang, seed, fine=None):
    """Smooth noise over the panel (plus margin) on a _GS-per-unit grid; scale in panel units."""
    h, w = int((125 + 2 * _GM) * _GS), int((100 + 2 * _GM) * _GS)
    f = _aniso((h, w), scale_u * _GS, ratio, ang, seed)
    if fine:
        f = f + fine[0] * _aniso((h, w), fine[1] * _GS, fine[2], fine[3], seed + 1)
    return f


def _to_units(C):
    """find_contours (row, col) on the field grid -> panel units."""
    return np.c_[C[:, 1] / _GS - _GM, C[:, 0] / _GS - _GM]


def _resample(P, step=0.25):
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
    if d[-1] < step * 3:
        return None
    t = np.linspace(0, d[-1], max(4, int(d[-1] / step)))
    return np.c_[np.interp(t, d, P[:, 0]), np.interp(t, d, P[:, 1])]


def _rings(f, level, min_area=0.15):
    """Closed outlines of {f > level} as (signed area, ring): positive = solid, negative = hole."""
    from skimage.measure import find_contours
    pad = np.pad(f, 1, constant_values=f.min() - 1)
    out = []
    for C in find_contours(pad, level):
        P = _to_units(C - 1)
        R = _resample(P)
        if R is None:
            continue
        A = 0.5 * np.sum(R[:, 0] * np.roll(R[:, 1], -1) - np.roll(R[:, 0], -1) * R[:, 1])
        if abs(A) >= min_area:
            out.append((A, R))
    # skimage walks solid regions one way round; make "solid" positive
    return out


def _solid_sign(f, level, rings):
    """+1 if positive-area rings enclose f > level."""
    import cv2
    for A, R in sorted(rings, key=lambda r: -abs(r[0])):
        m = np.zeros(f.shape, np.uint8)
        q = np.round((R + _GM) * _GS * 16).astype(np.int32)
        cv2.fillPoly(m, [q], 1, shift=4)
        er = cv2.erode(m, np.ones((5, 5), np.uint8))
        if er.sum() > 20:
            inside = f[er > 0].mean() > level
            return (1 if A > 0 else -1) * (1 if inside else -1)
    return 1


def _draw_regions(k, f, level):
    """{f > level} drawn exactly: solids added and holes cut, largest first (nesting stays right)."""
    rings = _rings(f, level)
    sg = _solid_sign(f, level, rings)
    for A, R in sorted(rings, key=lambda r: -abs(r[0])):
        if A * sg > 0:
            k.poly(R)
        else:
            k.cut(R)


def _draw_isolines(k, f, levels, width):
    from skimage.measure import find_contours
    for lv in levels:
        for C in find_contours(f, lv):
            R = _resample(_to_units(C), 0.25)
            if R is None or len(R) < 6:
                continue
            closed = np.hypot(*(R[0] - R[-1])) < 0.3
            if closed:
                R = np.vstack([R, R[:1]])
            k.line(R, width)


def _keep_only(k, polys):
    """Cut away everything outside the given outlines (panel units): one frame with the outlines as holes."""
    F = np.array([[-20.0, -20.0], [120.0, -20.0], [120.0, 145.0], [-20.0, 145.0]])
    path = [F, F[:1]]
    for P in polys:
        P = np.asarray(P, float)
        j = int(np.argmin(P[:, 0] + P[:, 1]))
        Q = np.roll(P, -j, 0)[::-1]
        Q = np.vstack([Q, Q[:1]])
        path += [Q, F[:1]]
    k.cut(np.vstack(path))


def _blade_cut(k):
    """The plain mid-grey blade at the panel's top left carries no ornament: cut along the straight line through
    (95, 245) and (175, 160) px (where the reference's plain blade meets its ornamented part)."""
    a, b = _u(np.array([[95.0, 245.0]]))[0], _u(np.array([[175.0, 160.0]]))[0]
    d = (b - a) / np.linalg.norm(b - a)
    n = np.array([-d[1], d[0]])
    if n @ (_u(np.array([[30.0, 100.0]]))[0] - a) < 0:
        n = -n
    k.cut([a - d * 200, b + d * 200, b + d * 200 + n * 200, a - d * 200 + n * 200])


_ARTF = None


def _art_field():
    global _ARTF
    if _ARTF is None:
        from scipy.ndimage import gaussian_filter
        # a light 0.5-unit blur takes the saddle zig-zags out of the contours (no notches at zoom)
        _ARTF = gaussian_filter(_panel_field(2.7, 5.0, np.radians(62), 3201, fine=(0.06, 1.4, 2.0, np.radians(50))), 2.0)
    return _ARTF


# light patches: the top 32% of the field; black lines: its contours every 1/0.38 field-sd, 0.62 units wide
_LIGHT_Q, _LINE_W, _LINE_LEV = 0.68, 0.62, 0.38


@el(32, "Black vines with blue low-poly and claw panel", SP, "panel", colors=_C32, role="a", mirror=False, z=4,
    texture=["es-tx-d032-vines", 0.5, 1.0, "#181818"])
def _(k):
    k.poly(_blue_poly())


_FAC = {"f1": ("#ffffff", 0.03), "f2": ("#000000", 0.16), "f3": ("#ffffff", 0.052), "f4": ("#ffffff", 0.10)}


def _facet_piece(name):
    def draw(k):
        for q in _D["facet_polys"][name]:
            P = np.array(q, float)
            P[P[:, 0] > _W - 3, 0] = _W + 4
            P[P[:, 1] < _Y0 + 5, 1] = _Y0 - 4
            k.poly(_u(P))
    return draw


for _n, (_col, _op) in _FAC.items():
    el(f"032{_n}", f"Blue facet tone {_n[1]}", SP, "panel", role=_col, mirror=False, z=5 + int(_n[1]) / 100,
       opacity=_op)(_facet_piece(_n))


@el("032g", "Grey claw panel", SP, "panel", role="b", mirror=False, z=1)
def _(k):
    for P in _art_polys():
        k.poly(P)


@el("032h", "Light grey ornament in the claw panel", OR, "panel", role="#a8a8a8", mirror=False, z=1.1)
def _(k):
    f = _art_field()
    _draw_regions(k, f, np.quantile(f, _LIGHT_Q))
    _blade_cut(k)
    _keep_only(k, _art_polys())


@el("032k", "Black linework in the claw panel", OR, "panel", role="m", mirror=False, z=1.2)
def _(k):
    f = _art_field()
    t = np.quantile(f, _LIGHT_Q)
    step = 1 / _LINE_LEV
    levels = t + step * np.arange(-8, 9)
    _draw_isolines(k, f, levels, _LINE_W)
    _blade_cut(k)
    _keep_only(k, _art_polys())


@el("032w", "White band around the blue panel", SP, "panel", role="l", mirror=False, z=6)
def _(k):
    c0, c1, _c2 = _curves()
    k.poly(_strip(c0, c1))


@el("032x", "Grey marbling in the white band", OR, "panel", role="#d2d2d2", mirror=False, z=6.1)
def _(k):
    c0, c1, _c2 = _curves()
    f = _panel_field(1.6, 4.0, np.radians(60), 3203)
    _draw_regions(k, f, np.quantile(f, 0.35))
    _keep_only(k, [_strip(c0, c1)])


@el("032n", "Black line with the lightning notch", SP, "panel", role="m", mirror=False, z=7)
def _(k):
    _c0, c1, c2 = _curves()
    k.poly(_strip(c1, c2))


@pat("d032-vines", "Dark flowing vine lines", OR, "vines lines organic flowing dark linework", scale=0.5)
def _():
    """Contour lines of smooth periodic noise stretched 2.5 times along 70 degrees: lines 0.7 panel units wide
    (3 px on the reference), mean spacing ~2.1 units, covering about a third of the ground."""
    k = T()
    f = _aniso((700, 700), 70.0, 5.0, np.radians(70), 3204)
    gy, gx = np.gradient(f)
    g = np.hypot(gx, gy)
    levels = 1 / (29.4 * np.median(g))
    # drawn as exact even-width lines along the contours (no traced raster): the periodic field is padded by
    # wrapping so every line runs on past the tile edge, and the neighbouring cells overlap it seamlessly
    from skimage.measure import find_contours
    M = 40
    F = np.pad(f, M, mode="wrap")
    for n in np.arange(np.floor(f.min() * levels), np.ceil(f.max() * levels) + 1):
        for C in find_contours(F, (n - 0.2) / levels):
            R = _resample((C[:, ::-1] - M) / 7.0, 0.35)
            if R is None or len(R) < 6:
                continue
            if np.all((R < -1.4) | (R > 101.4), axis=1).all() or (R.max(0) < -1.4).any() or (R.min(0) > 101.4).any():
                continue
            if np.hypot(*(R[0] - R[-1])) < 0.4:
                R = np.vstack([R, R[:1]])
            k.line(R, 1.4)
    return k
