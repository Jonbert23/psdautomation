"""Design 93: yellow S-sweep between a cell-textured navy corner and white/grey blades
(reference "esport template/images/144_844002786462805325.jpg", 736 x 1179 px). Left out: the colour swatches and
"Seamless Pattern" (box 218-522 x 1062-1158 px; every shape under it continued column by column).

Asymmetric. Measured in scratchpad d093/ (prep.py, fit_shapes_d093.py = fit_shapes.py + precomputed membership
fields, pack.py). Flat colours (Lab medians): dark navy #0b172e, mid navy #1d2c48, yellow #fbb52c, grey #eeeeec,
white #fdfdfd. Every shape is a fitted outline of smooth Beziers (organic, smooth 2 px, worst fit 0.6 px).
Each lower layer is fitted from its own colour plus the higher layer's colour within 4 px, so it runs under its
neighbour and no seam can show:
  yellow    the big S-sweep (top-left down to the right edge), the middle blade, the lower blade (top layer)
  navy      the upper-right corner region (mid navy) and five blades: 2 dark (tone measured by majority), 3 mid
  dark zone the dark navy part of the corner: where the mid-navy fraction (averaged over 30 px) is under 0.8
  white     two lower-right white bands (white fraction averaged over 6 px, > 0.5)
Textures (own procedural marks, seeded; only the density, roundness and pitch are measured, on 8 px grids):
  cells     jittered hexagonal sites, pitch 18 px (measured: one mark per ~300 px2 in the dense cell areas), each
            Voronoi cell shrunk about its centre to the measured local fraction and rounded (two Chaikin passes);
            where the measured roundness (4 pi A / P2 of the reference's marks) is low the cell is pinched into an
            irregular fleck. Sparse areas keep fewer, larger marks (keep chance sqrt-ish of the density).
  mid-navy marks on the dark zone (fraction 0.58 in the cell area at left, ~0.25 in the grunge band), dark-navy
  flecks on the mid navy beyond it, white cells on the grey (0.41 dense top-left, 0.07 sparse lower left), grey
  flecks along the white bands' grunge edge.
"""
import json
import os

import numpy as np
from scipy.spatial import Voronoi

from elements import *  # noqa: F401,F403
from vectorkit import clip_rect

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d093.json")) as _f:
    _D = json.load(_f)
_G = _D["grids"]
_W, _H, _CELL = _G["W"], _G["H"], _G["cell"]
_C93 = ["#eeeeec", "#fbb52c", "#0b172e", "#0b172e"]
_MID = "#1d2c48"


def _outline(r):
    pts = []
    for s in r["segs"]:
        if s[0] == "L":
            pts.append(s[1])
        else:
            p0, c1, c2, p3 = (np.array(v, float) for v in s[1:5])
            n = max(8, int(np.ceil((np.linalg.norm(c1 - p0) + np.linalg.norm(c2 - c1) + np.linalg.norm(p3 - c2)) / 0.25)))
            t = np.linspace(0, 1, n, endpoint=False)[:, None]
            pts.extend(((1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3).tolist())
    return np.array(pts)


def _draw(k, regs):
    for r in regs:
        P = clip_rect(_outline(r), 0, 0, 100, 125)
        if P is not None:
            k.poly(P)


# ───────── generated cell / fleck marks ─────────
def _grid(name):
    return np.asarray(_G[name], float) / 100


def _at(g, x, y):
    i = np.clip((np.asarray(y) / _CELL).astype(int), 0, g.shape[0] - 1)
    j = np.clip((np.asarray(x) / _CELL).astype(int), 0, g.shape[1] - 1)
    return g[i, j]


def _sites(seed, pitch=20.0, jit=0.36):
    r = np.random.default_rng(seed)
    rows = np.arange(-2, _H / (pitch * 0.866) + 3)
    pts = []
    for i in rows:
        xs = np.arange(-2, _W / pitch + 3) * pitch + (i % 2) * pitch / 2
        pts.append(np.c_[xs, np.full(len(xs), i * pitch * 0.866)])
    P = np.vstack(pts)
    return P + r.uniform(-jit, jit, P.shape) * pitch


def _chaikin(P, n):
    for _ in range(n):
        Q = np.roll(P, -1, 0)
        P = np.vstack([np.c_[0.75 * P + 0.25 * Q], np.c_[0.25 * P + 0.75 * Q]]).reshape(2, -1, 2).transpose(1, 0, 2).reshape(-1, 2)
    return P


def _marks(dens, rnd, ok, seed, rnd_default=0.4, cap=0.84):
    """Marks in panel units: one per Voronoi cell where `ok`, sized to the local density, rounded or pinched."""
    P = _sites(seed)
    vor = Voronoi(P)
    rng = np.random.default_rng(seed + 1)
    out = []
    for i, ri in enumerate(vor.point_region):
        reg = vor.regions[ri]
        u = rng.random(8)
        if not reg or -1 in reg:
            continue
        C = vor.vertices[reg]
        c = C.mean(0)
        if not (-20 < c[0] < _W + 20 and -20 < c[1] < _H + 20) or not _at(ok, *c):
            continue
        d = float(_at(dens, *c))
        if d < 0.03:
            continue
        keep = min(1.0, (d / 0.55) ** 0.6)
        if u[0] > keep:
            continue
        f = min(cap, np.sqrt(d / keep))
        ro = float(_at(rnd, *c)) or rnd_default
        amp = float(np.clip((0.62 - ro) / 0.45, 0, 0.75))
        # order the corners round the centre, round them off, pull the outline toward a pebble (round cells) or
        # push it into a smooth irregular squiggle (flecks), then scale to the local density
        a = np.arctan2(C[:, 1] - c[1], C[:, 0] - c[0])
        C = C[np.argsort(a)]
        Q = _chaikin(C, 3) - c
        ang = np.arctan2(Q[:, 1], Q[:, 0])
        rad = np.hypot(*Q.T)
        rad = 0.55 * rad + 0.45 * rad.mean()
        ph = u[1:4] * 2 * np.pi
        wav = (np.sin(2 * ang + ph[0]) * 0.55 + np.sin(3 * ang + ph[1]) * 0.35 + np.sin(5 * ang + ph[2]) * 0.2) * (0.6 + 0.4 * u[4])
        rad = rad * np.clip(1 + amp * 1.1 * wav, 0.25, 2)
        Q = np.c_[np.cos(ang), np.sin(ang)] * rad[:, None]
        area = 0.5 * abs(np.sum(Q[:, 0] * np.roll(Q[:, 1], -1) - np.roll(Q[:, 0], -1) * Q[:, 1]))
        cell = 0.5 * abs(np.sum((C - c)[:, 0] * np.roll((C - c)[:, 1], -1) - np.roll((C - c)[:, 0], -1) * (C - c)[:, 1]))
        Q = c + Q * (f * (0.82 + 0.3 * u[5]) * np.sqrt(cell / max(area, 1e-9)))
        Q = Q * [100 / _W, 125 / _H]
        Q = clip_rect(Q, 0, 0, 100, 125)
        if Q is not None:
            out.append(Q)
    return out


_UP, _DZ = _grid("up"), _grid("dz") > 0.5
_FM = _grid("fM")


@el(93, "Yellow S-sweep on cell-textured navy", BL, "panel", colors=_C93, texture=["none", 0, 0], role="a", mirror=False, z=9)
def _(k):
    _draw(k, _D["yellow"])


@el("093b", "Mid navy corner and blades", BL, "panel", role=_MID, mirror=False, z=4)
def _(k):
    _draw(k, [r for r in _D["navy"] if r["tone"] == "M"])


@el("093c", "Dark navy cell zone", BL, "panel", role="b", mirror=False, z=5)
def _(k):
    _draw(k, _D["dzone"])


@el("093d", "Mid navy cells on the dark zone", MA, "panel", role=_MID, mirror=False, z=6)
def _(k):
    for Q in _marks(_FM, _grid("rM"), _DZ & (_UP > 0.5), 9301):
        k.poly(Q)


@el("093e", "Dark navy blades and flecks", BL, "panel", role="b", mirror=False, z=7)
def _(k):
    _draw(k, [r for r in _D["navy"] if r["tone"] == "D"])
    for Q in _marks(np.where(_UP > 0.5, 1 - _FM, 0), _grid("rD"), ~_DZ & (_UP > 0.5), 9302):
        k.poly(Q)


@el("093f", "White cells on the grey", MA, "panel", role="#ffffff", mirror=False, z=1)
def _(k):
    fw = _grid("fW")
    for Q in _marks(fw, _grid("rW"), fw > 0.03, 9303):
        k.poly(Q)


@el("093g", "White lower bands", BL, "panel", role="#ffffff", mirror=False, z=2)
def _(k):
    _draw(k, _D["wband"])


@el("093h", "Grey flecks on the white bands", MA, "panel", role="m", mirror=False, z=3)
def _(k):
    fg = _grid("fG")
    for Q in _marks(fg, np.zeros_like(fg), fg > 0.03, 9304, rnd_default=0.3):
        k.poly(Q)
