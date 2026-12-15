"""Design 39: green honeycomb jersey with white forked horns, yellow fangs and dark green chevron plates
(reference "esport template/images/055_969470257285795260.jpg", 436 x 626 px).

Mirrored about x 218 px (flip difference minimum at 217.5 px-centre = the image centre). The crest, "LOGO CLUB" and
"SPONSOR" are masked out and not drawn. Every number is measured on the reference's pixels and mapped to panel units
by x * 100/436, y * 125/626. Scratch scripts: scratchpad d039/ (hexfit.py, claw*.py, edges*.py, fitpanels.py,
colfit.py, steps.py).

  base       #035f42 (median of the cells, y 0-160 px)
  honeycomb  pointy-top cell lines #288a6b (93rd percentile of the line pixels), lattice from the autocorrelation peaks
             (6 cells 100.24 px, 8 rows 115.76 px: pitch 16.71 px = 3.832 units, row 14.47 px = 2.889 units) and a
             template correlation (0.94 at 1.0 px line width): cells meet on the seam in the rows at y 16.5 + 28.94 j px.
             Drawn as a 3 x 4 cell tile 11.526 units (pitch and row each within 0.26 %), lines 0.22 units.
  fades      line contrast over the cells (93rd minus 40th percentile, rows of 20 px): 33 levels to y 230 px, then
             21 / 16 / 9 / 4 / 1 at y 300 / 340 / 400 / 440 / 470. The ground darkens from (3,95,66) at y 170 px to
             (8,63,44) at y 610 px, linearly (G 95 -> 63; medians of the centre columns). Drawn as two solid textures
             over the honeycomb: the base colour rising from y 54 to 99.8 units (fades the lines, invisible on the
             ground) and #083f2c rising from y 34 to 122 units.
  white      the forked horn: checks/fit_shapes.py (organic, worst fit 0.58 px). The thin claw beside the yellow
             fang runs under "SPONSOR": its two edges are smoothing splines x(y) through the measured sub-pixel edges
             above and below the lettering (rms 0.35 px), meeting at the tips (93.6, 227.5) and (150.8, 388.5) px.
  yellow     fit_shapes (organic, worst fit 0.58 px). Its shading is a plane (rms 2.5 levels): R .064x - .147y + 288,
             G .1056x - .2567y + 263, B .194x - .490y + 197 (px), drawn as bands 3.3 G-levels apart.
  rims       the white and yellow shapes carry a dark rim about 1 px wide: white (10,60,40), yellow (33,68,10).
  plates     four chevron edges, each a curve from the side seam to its apex (cubic y(x) through column edge positions,
             rms 0.1-0.4 px) and a straight line down from the apex (row edge positions, max 0.8 px):
               upper plate   top y = curve E1, right x = .3795 y - 43.78; bottom = the dark line's top
                             colour plane G -.180x + .243y - 6.0, R/B likewise (rms 1.1): bands 4.8 G-levels apart
               dark line     between E2 and E3, x = .5368 y - 131.52 and .6062 y - 171.11; (10,58,37)
               lower plate   top E4, right x = .6021 y - 179.45, on to the hem; G 224.6 - .2685 y (rms 2.3), flat
                             across: bands 4.8 levels apart, down to the ground colour at y 600 px
             the ground (with faded cells) shows between the line and the lower plate and right of the upper plate.
  check      render vs reference (lettering masked): IoU white 0.955, yellow 0.957, dark line 0.856, light plate 0.80;
             mean colour difference 2.3 levels (blurred 2 px), the rest at the shapes' edges.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import T, TX, pat

_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DIR, "d039.json")) as _f:
    _D = json.load(_f)

_SX, _SY = 100 / 436, 125 / 626
_C39 = ["#035f42", "#fecc52", "#f8f8f8", "#f5b82e"]

# ── honeycomb tile: 3 cells across, 4 rows down ──
_HEX_L = 11.526
_ROW_Y = 3.2947 + 2 * 7 * 2.8894      # a measured row whose cells meet on the seam (y 43.75 units)


@pat("d039-hex", "Green honeycomb lines", TX, "honeycomb hex hexagon mesh lines", scale=round(_HEX_L / 100, 5))
def _():
    k = T()
    w, r = 100 / 3, 100 / 4
    R = r / 1.5
    lw = 0.22 / _HEX_L * 100
    e = 0.3 * lw
    y0 = ((_ROW_Y - 62.5) / _HEX_L * 100) % 100     # tile (0, 0) sits on the panel centre
    for j in range(4):
        cy = y0 + j * r
        meet = j % 2 == 0                              # same parity as the measured row
        for i in range(3):
            cx = (i + 0.5) * w if meet else i * w
            V = {"t": (cx, cy - R), "ur": (cx + w / 2, cy - R / 2), "ll": (cx - w / 2, cy + R / 2), "ul": (cx - w / 2, cy - R / 2)}
            for p, q in ((V["ul"], V["t"]), (V["t"], V["ur"]), (V["ll"], V["ul"])):
                p, q = np.array(p), np.array(q)
                d = (q - p) / np.linalg.norm(q - p)
                nv = np.array([-d[1], d[0]]) * lw / 2
                a0, b0 = p - d * e, q + d * e
                k.poly([a0 + nv, b0 + nv, b0 - nv, a0 - nv])
    return k


@pat("d039-solid", "Solid fill", TX, "solid fill fade gradient", scale=0.46)
def _():
    k = T()
    k.poly([[-0.2, -0.2], [100.2, -0.2], [100.2, 100.2], [-0.2, 100.2]])
    return k


# ── helpers ──
def _clip_parts(P, n, c):
    """The parts of simple polygon P where n.p <= c, each as its own polygon (a concave shape cut by a line can fall
    into several pieces; joining them along the cut would leave zero-width bridges)."""
    P = np.asarray(P, float)
    f = c - P @ n
    N = len(P)
    if (f >= 0).all():
        return [P]
    if (f < 0).all():
        return []
    d = n[::-1] * [1, -1]                       # direction along the cut
    start = int(np.argmax(f < 0))               # begin from an outside vertex: every chain then starts on the cut
    chains, cur = [], None
    for k in range(N):
        i, j = (start + k) % N, (start + k + 1) % N
        p, q, fp, fq = P[i], P[j], f[i], f[j]
        if fp >= 0 and cur is not None:
            cur.append(p)
        if (fp >= 0) != (fq >= 0):
            x = p + (q - p) * fp / (fp - fq)
            if fq >= 0:
                cur = [x]
            else:
                cur.append(x)
                chains.append(np.array(cur))
                cur = None
    # pair the crossings along the cut: entries and exits alternate in order along the line
    ends = sorted([(ch[-1] @ d, "x", i) for i, ch in enumerate(chains)] + [(ch[0] @ d, "e", i) for i, ch in enumerate(chains)])
    nxt = {}
    for a_, b_ in zip(ends[0::2], ends[1::2]):
        ex, en = (a_, b_) if a_[1] == "x" else (b_, a_)
        nxt[ex[2]] = en[2]
    out, seen = [], set()
    for i in range(len(chains)):
        if i in seen:
            continue
        ring, j = [], i
        while j not in seen:
            seen.add(j)
            ring.extend(chains[j].tolist())
            j = nxt.get(j, j)
        out.append(np.array(ring))
    return [r for r in out if len(r) >= 3]


def _clip(P, n, c):
    """Kept for convex cuts (a single part)."""
    parts = _clip_parts(P, n, c)
    return max(parts, key=len) if parts else np.zeros((0, 2))


def _outline(r):
    """A fit_shapes region as one closed outline: straight sides exactly, curves sampled every 0.25 units."""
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


def _hex(c):
    c = np.clip(np.round(c), 0, 255).astype(int)
    return "#%02x%02x%02x" % tuple(c)


def _bands(key, P, plane, step, z0, label, group):
    """Shade polygon P (panel units) by a colour plane (RGB rows a x + b y + c, reference px) in bands `step`
    G-levels apart: the whole shape at its darkest band's colour, then each lighter band over the part of the shape
    where G reaches its level. A band's colour is the plane's at the middle of its level range."""
    pl = np.array(plane, float)
    pu = pl[:, :2] / np.array([_SX, _SY])            # per panel unit
    g = pu[1]
    P = np.asarray(P, float)
    G = P @ g + pl[1, 2]
    lo, hi = G.min(), G.max()
    n = max(1, int(round((hi - lo) / step)))
    edges = np.linspace(lo, hi, n + 1)
    c0 = P.mean(0)
    for i in range(n):
        Q = [P] if i == 0 else _clip_parts(P, -g, pl[1, 2] - edges[i])
        if not Q:
            continue
        gm = (edges[i] + edges[i + 1]) / 2
        p = c0 + g * (gm - (g @ c0 + pl[1, 2])) / (g @ g)   # a point of the plane at that level
        col = pu @ p + pl[:, 2]

        def draw(k, Q=Q):
            for q in Q:
                k.poly(q)
        el(f"039{key}{i:02d}", label, group, "panel", role=_hex(col), mirror=True, z=z0 + i)(draw)
    return n


# ── the textures: honeycomb, the base fading the lines out below the chest, the hem darkening ──
_TEX = [["es-tx-d039-hex", round(_HEX_L / 100, 5), 1.0, "#288a6b"],
        ["es-tx-d039-solid", 0.46, 1.0, "#035f42", 99.8, 1],
        ["es-tx-d039-solid", 0.88, 1.0, "#083f2c", 122.0, 1]]

_YEL = _D["yellow"][0]
_WHITE = _D["white"][0]


@el(39, "Green honeycomb with white horns and yellow fangs", BL, "panel", colors=_C39, role="b", mirror=True, z=80,
    texture=_TEX)
def _(k):
    k.poly(_outline(_WHITE))
    k.poly(_D["claw"])


@el("039r", "Dark rim of the white horns", BL, "panel", role="#0a3c28", mirror=True, z=79)
def _(k):
    k.line(np.vstack([_outline(_WHITE), _outline(_WHITE)[:1]]), 0.5)
    C = np.array(_D["claw"])
    k.line(np.vstack([C, C[:1]]), 0.5)


@el("039y", "Yellow fangs", BL, "panel", role="a", mirror=True, z=60)
def _(k):
    k.poly(_outline(_YEL))


@el("039q", "Dark rim of the yellow fangs", BL, "panel", role="#21440a", mirror=True, z=59)
def _(k):
    O = _outline(_YEL)
    k.line(np.vstack([O, O[:1]]), 0.5)


# yellow shading: darker bands towards the fang tips (G 204 at the top -> 160 at the tip); the shape itself is the
# top colour (role a), each band covers the part of the fang darker than its level
_YP = np.array([[0.064, -0.147, 288.4], [0.1056, -0.2567, 262.8], [0.1936, -0.490, 196.8]])
_YPU = _YP[:, :2] / np.array([_SX, _SY])
for _i, _L in enumerate(np.arange(200.7, 158.0, -3.3)):
    def _mky(L):
        def draw(k):
            for Q in _clip_parts(_outline(_YEL), _YPU[1], L - _YP[1, 2]):     # where G <= L
                k.poly(Q)
        return draw
    _g = _L - 1.65
    # colour on the plane at that G level along the steepest direction through the fang's middle line
    _p = np.array([110.0, 380.0])
    _p = _p + _YP[1, :2] * (_g - (_YP[1, :2] @ _p + 262.8)) / (_YP[1, :2] @ _YP[1, :2])
    _col = _YP[:, :2] @ _p + _YP[:, 2]
    el(f"039y{_i:02d}", "Yellow fang shading", BL, "panel", role=_hex(_col), mirror=True, z=61 + _i)(_mky(_L))

# the plates: the lower plate first (its top band runs under the dark line), then the line, then the upper plate
_LOWER = _clip(_D["lower"], np.array([0.0, 1.0]), 600 * _SY)   # below y 600 px it is the ground colour
_N_LO = _bands("l", _LOWER, _D["cols_px"]["lower"], 4.8, 1, "Lower plate", PA)


@el("039n", "Dark chevron line", PA, "panel", role="#0a3a25", mirror=True, z=1 + _N_LO)
def _(k):
    k.poly(_D["line"])


_bands("u", _D["upper"], _D["cols_px"]["upper"], 4.8, 2 + _N_LO, "Upper dark plate", PA)
