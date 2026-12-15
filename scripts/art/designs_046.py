"""Design 46: red and black flowing sweeps over a white hex-and-bar field
(reference 063_969470257291115377.jpg, 436 x 626).

Every number is a measurement of the reference (px, converted to panel units: x * 100/436, y * 125/626; pixel
index i has its centre at i + 0.5). Not mirrored: drawn as it stands. The crest, "LOGO CLUB" and "SPONSOR" are
filled from their surroundings (nearest outside colour) before measuring, so the shapes run on under them; nothing
of them is drawn.
  shapes    checks/fit_shapes.py (organic: smooth cubic Bezier edges, worst fit 0.6 px): red #f30806 (4 regions),
            black #060505 (9), light grey #cac9c9 (2), white swooshes over the colour (3) and one white opening in
            the red; drawn in containment order (a shape lying inside another's outline goes above it; the grey shadow lies under the red). Edges on
            the panel border run on past it. ref_data/d046.json.
  bars      the white field: grey #ededed bars on #fcfcfc, a 89.86 px repeat (column-profile fold, rms 1.7 grey
            levels), ten bars per repeat, symmetric about x 218 (the bar at 37.72-38.97 px is centred on it).
            The same bars run over the white swooshes. The black field has its own bars: #141414 on black, 20
            measured stripes (column medians away from the hex lines, crossings of the half level).
  hex       three pointy-top hex meshes, each fitted as a line model against the reference (pitch across, pitch
            down, a cell centre): white field 17.156 x 14.850 px at (3.61, 8.57) (a side on the axis, as in design
            9), red 11.396 x 9.819 at (3.93, 13.41), black 10.950 x 9.478 at (4.70, 10.00). Each fades as a
            Gaussian of the line contrast (block medians on/off the lines, robust fit): white grey lines peak 49
            grey levels at (217, 257) sigma 79 x 106 px; red lighter lines peak 43 at (92, 186) sigma 60 x 67;
            black grey lines peak 79 at (362, 485) sigma 28 x 69. 8 opacity steps each; red and black lines are
            clipped to their colour's shapes. The faintest step (g < 1/8) is left out.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import T, TX, pat

_SX, _SY = 100 / 436, 125 / 626
_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d046.json")) as _f:
    _D = json.load(_f)

_C46 = ["#fcfcfc", "#f30806", "#060505", "#ffffff"]
_ROLE = {"red": "a", "black": "b", "grey": "#cac9c9", "white": "m", "hole": "m"}
_ORDER = {"grey": 0, "red": 1, "black": 2, "hole": 3, "white": 5}
_REG = [dict(r, poly=np.array(r["poly"])) for r in _D["regions"]]


def _u(P):
    return np.asarray(P, float) * [_SX, _SY]


def _pip(P, Q):
    """Even-odd point in polygon for many points Q."""
    Q = np.atleast_2d(Q)
    c = np.zeros(len(Q), bool)
    for (x0, y0), (x1, y1) in zip(P, np.roll(P, -1, 0)):
        cond = (y0 > Q[:, 1]) != (y1 > Q[:, 1])
        xi = x0 + (Q[:, 1] - y0) * (x1 - x0) / ((y1 - y0) if y1 != y0 else 1e-12)
        c ^= cond & (Q[:, 0] < xi)
    return c


class _Clip:
    """The union of some outlines (px): its edges, for exact crossings, and a fine raster for inside tests."""

    def __init__(self, polys):
        import cv2
        self.E = np.vstack([np.c_[P, np.roll(P, -1, 0)] for P in polys])
        self.K = 8
        self.m = np.zeros((640 * self.K, 450 * self.K), np.uint8)
        for P in polys:
            cv2.fillPoly(self.m, [np.round((P + 2) * self.K * 16).astype(np.int32)], 1, shift=4)

    def inside(self, Q):
        i = np.clip(np.floor((Q + 2) * self.K).astype(int), 0, [self.m.shape[1] - 1, self.m.shape[0] - 1])
        return self.m[i[:, 1], i[:, 0]] > 0

    def runs(self, p, q):
        """Parts (t0, t1) of segment p-q inside the union."""
        E = self.E
        lo, hi = np.minimum(p, q) - 0.01, np.maximum(p, q) + 0.01
        near = (np.maximum(E[:, 0], E[:, 2]) >= lo[0]) & (np.minimum(E[:, 0], E[:, 2]) <= hi[0]) & \
               (np.maximum(E[:, 1], E[:, 3]) >= lo[1]) & (np.minimum(E[:, 1], E[:, 3]) <= hi[1])
        E = E[near]
        d = q - p
        ts = [0.0, 1.0]
        if len(E):
            A, e = E[:, :2], E[:, 2:] - E[:, :2]
            den = d[0] * e[:, 1] - d[1] * e[:, 0]
            ok = np.abs(den) > 1e-12
            w = A - p
            dd = np.where(ok, den, 1)
            t = (w[:, 0] * e[:, 1] - w[:, 1] * e[:, 0]) / dd
            s = (w[:, 0] * d[1] - w[:, 1] * d[0]) / dd
            hit = ok & (t > 0) & (t < 1) & (s >= 0) & (s <= 1)
            ts += t[hit].tolist()
        ts = np.unique(ts)
        ins = self.inside(p + np.outer((ts[:-1] + ts[1:]) / 2, d))
        runs, cur = [], None
        for (a, b), i in zip(zip(ts[:-1], ts[1:]), ins):
            if i:
                cur = [a, b] if cur is None else [cur[0], b]
            elif cur is not None:
                runs.append(cur)
                cur = None
        if cur is not None:
            runs.append(cur)
        return runs


# ───────── white field bars (texture) ─────────
_BP = _D["bars"]["P"]
_BS = round(_BP * _SX * 4 / 100, 5)  # four repeats per tile


@pat("d046-bars", "Grey barcode bars", TX, "vertical bars stripes barcode lines esports", scale=_BS)
def _():
    """Ten bars per 89.86 px repeat, four repeats per tile; tile x 0 sits on the panel axis (x 218 px), which is
    the centre of the bar at 37.72-38.97 px."""
    k = T()
    f = 100 / (4 * _BP)
    for rep in range(4):
        for a, b in _D["bars"]["iv"]:
            x0, x1 = (rep * _BP + a - 218) * f, (rep * _BP + b - 218) * f
            k.poly([[x0, -1], [x1, -1], [x1, 101], [x0, 101]])
    return k


# ───────── the coloured shapes ─────────

def _group(col, depth):
    def draw(k):
        for r in _REG:
            if r["col"] == col and r["depth"] == depth:
                k.poly(r["poly"])
    return draw


_first = True
for _col in ("grey", "red", "black", "hole", "white"):
    for _dp in sorted({r["depth"] for r in _REG if r["col"] == _col}):
        _z = _dp * 100 + _ORDER[_col] * 10
        _lab = {"red": "Red sweeps", "black": "Black sweeps and field", "hole": "White opening in the red",
                "grey": "Light grey swoosh", "white": "White swooshes"}[_col]
        if _first:
            el(46, "Red and black sweeps on white hex bars", BL, "panel", colors=_C46, role=_ROLE[_col], mirror=False, z=_z,
               texture=[["es-tx-d046-bars", _BS, 1.0, "#ededed"]])(_group(_col, _dp))
            _first = False
        else:
            el(f"046{_col[0]}{_dp}", _lab, BL, "panel", role=_ROLE[_col], mirror=False, z=_z)(_group(_col, _dp))


# bars over the white swooshes (the base texture is hidden under them)
def _white_bars(depth):
    polys = [r["poly"] for r in _REG if r["col"] in ("white", "hole") and r["depth"] == depth]

    def draw(k):
        for P in polys:
            for rep in range(-3, 4):
                for a, b in _D["bars"]["iv"]:
                    x0, x1 = (rep * _BP + a) * _SX, (rep * _BP + b) * _SX
                    for Q in _clipx(P, x0, x1):
                        k.poly(Q)
    return draw


def _halfclip(P, sgn, c):
    """The part of simple polygon P with sgn * (x - c) >= 0, as separate polygons (no zero-width seams): the
    inside chains are joined along the line x = c by pairing the crossings in order of y."""
    P = np.asarray(P, float)
    f = sgn * (P[:, 0] - c)
    f = np.where(np.abs(f) < 1e-9, 1e-9, f)
    if (f > 0).all():
        return [P]
    if (f < 0).all():
        return []
    n = len(P)
    k0 = int(np.argmax(f < 0))  # start walking from an outside vertex
    chains, cur = [], None
    for s_ in range(n):
        i, j = (k0 + s_) % n, (k0 + s_ + 1) % n
        p, q, fp, fq = P[i], P[j], f[i], f[j]
        if fp < 0 <= fq or fp >= 0 > fq:
            x = p + (q - p) * fp / (fp - fq)
            x[0] = c
            if fq >= 0:
                cur = [x]
            else:
                cur.append(x)
                chains.append(cur)
                cur = None
        if fq >= 0 and cur is not None:
            cur.append(q)
    # crossings in order along the line pair up; each pair bounds a stretch of line inside P
    ends = sorted([(ch[0][1], ci, 0) for ci, ch in enumerate(chains)] + [(ch[-1][1], ci, 1) for ci, ch in enumerate(chains)])
    partner = {}
    for u in range(0, len(ends), 2):
        a_, b_ = ends[u], ends[u + 1]
        partner[(a_[1], a_[2])] = b_[1:]
        partner[(b_[1], b_[2])] = a_[1:]
    out, used = [], set()
    for ci in range(len(chains)):
        if ci in used:
            continue
        ring, k = [], ci
        while k not in used:
            used.add(k)
            ring += chains[k]
            k, side = partner[(k, 1)]
        if len(ring) >= 3:
            out.append(np.array(ring))
    return out


def _clipx(P, x0, x1):
    """P inside the strip x0 <= x <= x1, as a list of polygons."""
    return [Q for R in _halfclip(P, 1, x0) for Q in _halfclip(R, -1, x1) if abs(_area(Q)) > 1e-4]


def _area(Q):
    return 0.5 * np.sum(Q[:, 0] * np.roll(Q[:, 1], -1) - np.roll(Q[:, 0], -1) * Q[:, 1])


for _dp in sorted({r["depth"] for r in _REG if r["col"] in ("white", "hole")}):
    el(f"046v{_dp}", "Grey bars on the white swooshes", TX, "panel", role="#ededed", mirror=False,
       z=_dp * 100 + 55)(_white_bars(_dp))

# black field: its own bars, then its hex lines
_BIG = [r["poly"] for r in _REG if r["col"] == "black" and r["idx"] in (6, 7)]


@el("046k", "Dark bars on the black field", TX, "panel", role="#141414", mirror=False, z=25)
def _(k):
    for P in _BIG:
        for a, b in _D["blackbars_px"]:
            for Q in _clipx(P, a * _SX, b * _SX):
                k.poly(Q)


# ───────── hex meshes ─────────

def _hex_edges(a, r, ox, oy):
    """Every edge once (a cell owns its upper two slants and its left side), px, covering the panel."""
    out = []
    for j in range(-2, int(626 / r) + 3):
        cy = oy + j * r
        sh = a / 2 if j % 2 else 0.0
        for i in range(-2, int(436 / a) + 3):
            cx = ox + i * a + sh
            top, ul, ll, ur = (cx, cy - 2 * r / 3), (cx - a / 2, cy - r / 3), (cx - a / 2, cy + r / 3), (cx + a / 2, cy - r / 3)
            out += [(ul, top), (top, ur), (ll, ul)]
    return [(np.array(p), np.array(q)) for p, q in out]


def _quad(p, q, w):
    """A band w px wide along p-q (px), run on 0.3 w past each end, in panel units."""
    d = (q - p) / np.linalg.norm(q - p)
    n = np.array([-d[1], d[0]]) * w / 2
    a, b = p - d * 0.3 * w, q + d * 0.3 * w
    return _u([a + n, b + n, b - n, a - n])


_LV = 8


def _mesh(key, width, clip):
    """Hex line bands per opacity step: the Gaussian fade at each band's middle picks its step."""
    a, r, ox, oy = _D["hex"][key]
    A, x0, y0, sx, sy = _D["fade"][key]
    steps = [[] for _ in range(_LV)]
    clip_px = _Clip([P / [_SX, _SY] for P in clip]) if clip else None
    for p, q in _hex_edges(a, r, ox, oy):
        m = (p + q) / 2
        if m[0] < -12 or m[0] > 448 or m[1] < -12 or m[1] > 638:
            continue
        runs = clip_px.runs(p, q) if clip_px else [[0.0, 1.0]]
        for t0, t1 in runs:
            pa, pb = p + (q - p) * t0, p + (q - p) * t1
            if np.linalg.norm(pb - pa) < 0.3:
                continue
            c = (pa + pb) / 2
            g = np.exp(-((c[0] - x0) ** 2 / (2 * sx ** 2) + (c[1] - y0) ** 2 / (2 * sy ** 2)))
            lv = min(int(g * _LV), _LV - 1)
            if g < 1.0 / _LV:  # the faintest step (under ~4 grey levels) is left out
                continue
            ea, eb = (0.3 * width if t0 == 0 else 0), (0.3 * width if t1 == 1 else 0)
            d = (pb - pa) / np.linalg.norm(pb - pa)
            n = np.array([-d[1], d[0]]) * width / 2
            u0, u1 = pa - d * ea, pb + d * eb
            steps[lv].append(_u([u0 + n, u1 + n, u1 - n, u0 - n]))
    return steps


def _mesh_pieces(key, width, clip, colour, peak, z, label, tag=""):
    steps = _mesh(key, width, clip)
    for lv, quads in enumerate(steps):
        if not quads:
            continue

        def draw(k, quads=quads):
            for Q in quads:
                k.poly(Q)
        el(f"046{key[0]}h{tag}{lv}", label, TX, "panel", role=colour, mirror=False, z=z,
           opacity=round(peak * (lv + 0.5) / _LV, 4))(draw)


# line colours and peak opacities from the measured contrast (line-centre medians are ~0.8 of the drawn line's)
_mesh_pieces("white", 1.05, None, "#8c8c8c", 0.536, 5, "Grey hex lines on the white field")
# the white sweep rebuilt under SPONSOR (idx 99) lies over the field mesh; the mesh runs on over it
_mesh_pieces("white", 1.05, [r["poly"] for r in _REG if r["col"] == "white" and r["idx"] == 99], "#8c8c8c", 0.536,
             165, "Grey hex lines on the white sweep", tag="s")
_mesh_pieces("red", 1.2, [r["poly"] for r in _REG if r["col"] == "red"], "#ff4434", 0.85, 15, "Light hex lines on the red")
_mesh_pieces("black", 1.3, _BIG, "#9a9a9a", 0.66, 27, "Grey hex lines on the black field")
