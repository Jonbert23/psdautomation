"""Design 60: white flow with grey feather blades and blue swooshes (reference 090_1087549010042711828.jpg, 1364 x 1920).

Asymmetric (drawn once). Pixels map to the panel as x * 100 / 1364, y * 125 / 1920. The lettering, the two logos and
the mock-up border lines are not drawn.
  blue     twelve tapering swooshes #22ade2, each fitted as a smoothing-spline centreline through its skeleton plus
           smooth (degree-6) left / right edge offsets measured across it at 400 stations (width rms 0.24-0.51 px);
           the one under the lettering is fitted through its visible pieces and bridged under the letters
           (ref_data/d060blue.json, scratch blades.py)
  grey     #e6e6e6 texture, OUR OWN generated version (seeded), matching what was measured, not the marks:
             repeat    599 px down (autocorrelation 0.58), none across
             flow      direction field measured per (x, y mod 599) from the structure tensor, folded over three
                       repeats (ref_data/d060flow.json); streamlines follow it, about 10 per repeat (measured
                       grey runs per 599 px down a column: 8-13)
             marks     thin lines 7 px (skeleton width peak 6-8), blades up to ~90 px (widths 14-90), grey 27% of
                       the panel, white marks inside the wide blades: bars 8.7 x 24-44 px on a 14 px pitch at
                       about 70 degrees to the flow, chevron stacks and slash pairs
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from vectorkit import clip_rect

_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
_BL = json.load(open(os.path.join(_DIR, "d060blue.json")))
_FL = json.load(open(os.path.join(_DIR, "d060flow.json")))
_W, _H = 1364.0, 1920.0
_C60 = ["#ffffff", "#22ade2", "#e6e6e6", "#000000"]


def _u(P):
    P = np.asarray(P, float).reshape(-1, 2)
    return np.c_[P[:, 0] * 100 / _W, P[:, 1] * 125 / _H]


def _put(k, P_px):
    Q = clip_rect(_u(P_px), -1.0, -1.0, 101.0, 126.0)
    if Q is not None and len(Q) >= 3:
        k.poly(Q)


# ───────── blue swooshes ─────────

def _blade_outline(b):
    C = np.array(b["C"])
    lw, rw = np.array(b["lw"]), np.array(b["rw"])
    # every 6th station (about 0.5 units apart): written at 0.1-unit precision, denser points would ripple
    sel = np.r_[np.arange(0, len(C) - 1, 6), len(C) - 1]
    C, lw, rw = C[sel], lw[sel], rw[sel]
    d = np.gradient(C, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    n = np.c_[-d[:, 1], d[:, 0]]
    # an end within 8 px of the image side runs on past it (the swoosh leaves the panel there)
    for end in (0, -1):
        p = C[end]
        if p[0] < 8 or p[0] > _W - 8:
            t = -d[0] if end == 0 else d[-1]
            ext = np.array([p + t * s for s in (10, 20, 30, 40)])
            if end == 0:
                C, lw, rw, n = np.vstack([ext[::-1], C]), np.r_[[lw[0]] * 4, lw], np.r_[[rw[0]] * 4, rw], np.vstack([[n[0]] * 4, n])
            else:
                C, lw, rw, n = np.vstack([C, ext]), np.r_[lw, [lw[-1]] * 4], np.r_[rw, [rw[-1]] * 4], np.vstack([n, [n[-1]] * 4])
    keep = (lw + rw) > 0.05
    keep[[0, -1]] = True
    C, lw, rw, n = C[keep], lw[keep], rw[keep], n[keep]
    # the side offsets are signed along n: left edge at -lw, right edge at +rw
    return np.vstack([C - n * lw[:, None], (C + n * rw[:, None])[::-1]])


@el(60, "White flow with blue swooshes", BL, "panel", colors=_C60, role="a", mirror=False, z=5,
    texture=["none", 0, 0])
def _(k):
    for b in _BL["blades"]:
        _put(k, _blade_outline(b))


# ───────── grey feather texture (own, seeded) ─────────

_P = float(_FL["P"])
_FC, _FS = np.array(_FL["c"]), np.array(_FL["s"])
_STEP = float(_FL["step"])


def _dir(x, y):
    """Unit flow direction (pointing right) at a pixel, from the measured doubled-angle field."""
    gy = ((y - _FL["y0"]) % _P) / _STEP
    gx = np.clip(x / _STEP, 0, _FC.shape[1] - 1.001)
    i0, j0 = int(np.floor(gy)), int(gx)
    fy, fx = gy - i0, gx - j0
    i0 %= _FC.shape[0]
    i1 = (i0 + 1) % _FC.shape[0]
    c = (_FC[i0, j0] * (1 - fx) + _FC[i0, j0 + 1] * fx) * (1 - fy) + (_FC[i1, j0] * (1 - fx) + _FC[i1, j0 + 1] * fx) * fy
    s = (_FS[i0, j0] * (1 - fx) + _FS[i0, j0 + 1] * fx) * (1 - fy) + (_FS[i1, j0] * (1 - fx) + _FS[i1, j0 + 1] * fx) * fy
    th = 0.5 * np.arctan2(s, c) + np.pi / 2   # gradient-tensor angle + 90 = along the bands
    v = np.array([np.cos(th), np.sin(th)])
    return v if v[0] >= 0 else -v


def _stream(x, y, length, step=6.0):
    pts = [np.array([x, y])]
    p = pts[0]
    for _ in range(int(length / step)):
        a = _dir(*p)
        b = _dir(*(p + a * step / 2))
        p = p + b * step
        pts.append(p)
    # the field is interpolated bilinearly (its direction bends in small kinks at grid lines): smooth the path
    # along its own length (sigma 36 px) so every edge built on it curves evenly
    from scipy.ndimage import gaussian_filter1d
    P = np.array(pts)
    return np.c_[gaussian_filter1d(P[:, 0], 6, mode="nearest"), gaussian_filter1d(P[:, 1], 6, mode="nearest")]


def _resample(C, step):
    L = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]
    t = np.arange(0, L[-1] + 1e-9, step)
    if t[-1] < L[-1]:
        t = np.r_[t, L[-1]]
    return np.c_[np.interp(t, L, C[:, 0]), np.interp(t, L, C[:, 1])], t


def _normals(C):
    d = np.gradient(C, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True)
    return d, np.c_[-d[:, 1], d[:, 0]]


def _ribbon(C, wl, wr):
    _, n = _normals(C)
    return np.vstack([C + n * wl[:, None], (C - n * wr[:, None])[::-1]])


def _thin(C, w=7.0, taper=70.0):
    C, s = _resample(C, 12.0)
    L = s[-1]
    h = w / 2 * np.clip(np.minimum(s, L - s) / taper, 0, 1) ** 0.6
    return _ribbon(C, h, h)


def _blade(C, wmax, bulge, peak):
    """A crescent feather: zero at both tips, widest at `peak` (0-1), one edge bulging by `bulge`."""
    C, s = _resample(C, 12.0)
    t = s / s[-1]
    env = np.where(t < peak, np.sin(np.pi / 2 * t / peak), np.sin(np.pi / 2 * (1 - t) / (1 - peak))) ** 0.9
    w = wmax * env
    return _ribbon(C, w * (0.5 + bulge), w * (0.5 - bulge)), C, w, t


def _capsule(a, b, w):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    n = np.array([-d[1], d[0]])
    ang = np.linspace(-np.pi / 2, np.pi / 2, 9)
    capb = [b + (d * np.cos(q) + n * np.sin(q)) * w / 2 for q in ang]
    capa = [a + (-d * np.cos(q) - n * np.sin(q)) * w / 2 for q in ang]
    return np.array(capb + capa)


def _bar(a, b, w):
    a, b = np.asarray(a, float), np.asarray(b, float)
    d = (b - a) / np.linalg.norm(b - a)
    n = np.array([-d[1], d[0]]) * w / 2
    return np.array([a + n, b + n, b - n, a - n])


def _marks(C, w, t, wl_frac, rng):
    """White marks along the widest part of a blade (centre of the grey, inside its edges)."""
    out = []
    d, n = _normals(C)
    ok = np.nonzero((w > 30) & (t > 0.15) & (t < 0.85))[0]
    if len(ok) < 4:
        return out
    i0, i1 = ok[0], ok[-1]
    L = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]
    kind = rng.choice(["ticks", "ticks", "chevrons", "slashes"])
    s0 = L[i0] + rng.uniform(0, 20)
    s1 = min(L[i1], s0 + rng.uniform(180, 380))
    pitch = 14.0
    ss = np.arange(s0, s1, pitch if kind != "chevrons" else 21.0)
    if kind == "slashes":
        # groups of two or three long bars with a gap between groups
        ss = np.concatenate([g + np.arange(int(rng.integers(2, 4))) * pitch for g in np.arange(s0, s1, 70.0)])
        ss = ss[ss < s1]
    rot = np.radians(-70.0)
    for s in ss:
        # interpolate along the centreline (the marks keep their exact pitch, not the 12 px sample spacing)
        i = int(np.clip(np.searchsorted(L, s), 1, len(C) - 1))
        f = (s - L[i - 1]) / max(L[i] - L[i - 1], 1e-9)
        p = C[i - 1] * (1 - f) + C[i] * f
        wi = w[i - 1] * (1 - f) + w[i] * f
        di = d[i - 1] * (1 - f) + d[i] * f
        di /= np.linalg.norm(di)
        ni = np.array([-di[1], di[0]])
        p = p + ni * (wl_frac - 0.5) * wi     # centre of the grey band (the bulge shifts it)
        u = di * np.cos(rot) + ni * np.sin(rot)  # bar direction, 70 degrees off the flow
        half = min(0.62 * wi / 2 / max(abs(np.sin(rot)), 0.3), 22.0)
        if kind == "ticks":
            out.append(_capsule(p - u * half * 0.75, p + u * half * 0.75, 7.0))
        elif kind == "slashes":
            out.append(_capsule(p - u * half, p + u * half, 7.0))
        else:
            h = min(0.34 * wi, 22.0)
            tip = p + di * h * 0.5
            out.append(_bar(tip - di * h + ni * h, tip, 7.0))
            out.append(_bar(tip, tip - di * h - ni * h, 7.0))
            out.append(np.array([tip + (ni * 3.5) - di * 0.1, tip + di * 4.95, tip - ni * 3.5 - di * 0.1]))
    return out


def _cells(occ, polys):
    import cv2
    m = np.zeros_like(occ)
    for p in polys:
        for dy in (-_P, 0.0, _P):
            q = (p + [120.0, dy]) / 2.0
            cv2.fillPoly(m, [np.round(q * 4).astype(np.int32)], 1, shift=2)
    return cv2.dilate(m, np.ones((5, 5), np.uint8))


def _free(occ, polys):
    return not np.any(occ & _cells(occ, polys))


def _take(occ, polys):
    occ |= _cells(occ, polys)


def _texture():
    """One repeat (599 px) of grey shapes and white marks, as polygons in reference px, y around 0..599."""
    rng = np.random.default_rng(60)
    grey, white = [], []
    occ = np.zeros((int(_P) // 2 + 1, 1500 // 2), np.uint8)  # where marks already are (2 px cells, wraps down)
    n_lines = 11
    for j in range(n_lines):
        y0 = j * _P / n_lines + rng.uniform(-12, 12)
        C = _stream(-120.0, y0 - 140.0, 1900.0)
        L = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]
        s = rng.uniform(0, 200)
        while s < L[-1]:
            kind = rng.choice(["thin", "thin", "thin", "blade", "blade"]) if s > 0 else "blade"
            ln = rng.uniform(260, 700) if kind == "thin" else rng.uniform(380, 760)
            seg = C[(L >= s) & (L <= s + ln)]
            if len(seg) > 4:
                if kind == "thin":
                    grey.append(_thin(seg))
                    if rng.random() < 0.6:       # a second line beside it
                        _, nn = _normals(seg)
                        grey.append(_thin(seg + nn * rng.choice([-15.0, 15.0])))
                else:
                    wmax = float(np.clip(rng.gamma(2.4, 22.0), 18, 92))
                    bulge = rng.uniform(-0.25, 0.25)
                    poly, Cb, w, t = _blade(seg, wmax, bulge, rng.uniform(0.35, 0.65))
                    grey.append(poly)
                    if rng.random() < 0.55:      # a thin line running along one edge
                        _, nn = _normals(seg)
                        side = rng.choice([-1.0, 1.0])
                        grey.append(_thin(seg + nn * side * (wmax * 0.6 + 14.0)))
                    if wmax > 36:
                        row = _marks(Cb, w, t, 0.5 + bulge, rng)
                        if row and _free(occ, row):    # one row of marks never crosses another
                            white += row
                            _take(occ, row)
            s += ln + rng.uniform(20, 110)
    return grey, white


_TEX = _texture()


def _tiled(k, polys):
    for m in range(-3, 6):
        dy = m * _P
        for p in polys:
            q = p + [0.0, dy]
            if q[:, 1].max() < -20 or q[:, 1].min() > _H + 20:
                continue
            _put(k, q)


@el("060b", "Grey feather flow", BL, "panel", role="b", mirror=False, z=1)
def _(k):
    _tiled(k, _TEX[0])


@el("060c", "White marks in the feathers", BL, "panel", role="m", mirror=False, z=2)
def _(k):
    _tiled(k, _TEX[1])
