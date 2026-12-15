"""Design 30: black jersey with four yellow pinstripes and bars down the left, a dark olive honeycomb, and yellow
angular armour plates with circuit traces down the right side.

Reference "esport template/images/040_1126674031749222412.jpg" (720 x 1280 px), not mirrored. Units: x * 100/720,
y * 125/1280. The reference's right half is a robot character's head (with an eye emblem and faceplate glyphs) and a
small "VAX" mark sits bottom left: neither is drawn. In their place the right side is my own composition of the same
kind of parts (outlined plates pointing left with dark interiors, solid bars, a steep diagonal band, a solid hem block,
vent slashes, circuit traces with pads), in the reference's colours, line widths, edge angles and yellow cover.

  colours   base #0a0901 (median of the background), yellow #ffdd00 (median of the solid yellow), honeycomb lines
            #35341d, plate interiors #100f00, circuit traces #857710 (median of the trace pixels)
  stripes   four yellow stripes, each side a straight line fitted to its sub-pixel edge in 127 rows (rms 0.01-0.08 px):
            px x = c + s y:  31.509 + 0.00433 y | 45.643 + 0.00422 y;  90.498 + 0.00008 y | 156.398 + 0.00477 y;
            181.771 + 0.00035 y | 195.903 + 0.00024 y;  210.270 + 0.00313 y | 224.375 + 0.00304 y
  honeycomb flat-top cells, centres every 40.0 px across (alternate columns 23 px lower) and 46.0 px down (the fold
            contrast peaks at exactly these periods); the averaged cell (all background pixels folded) gives horizontal
            sides 27.4 px long at y 2.89 / 25.87 (mod 46), slants 12.6 px across, a cell centre at (13.64, 25.87) px;
            lines 1.7 px, #35341d (the line's integrated contrast over the 1.7 px width). Tile: 2 columns-pairs x 5
            rows (22.22 x 22.46 units, drawn as one square of 22.34: 0.5% each way).
  plates    (original) edges at the reference's dominant directions (gradient histogram in unit space): rising 17.5 deg
            (slope -0.315), steep 52.4 deg (slope -1.30) and vertical; frame lines 1.2 units (8.6 px), traces 0.32 units
            (2.3 px; median trace colour), pads r 0.6 units. Three outlined plates (top, middle, lower) with solid bars
            inside, a solid wing between top and middle, a steep band growing out of the hem block, data bars off the
            band, five vent slashes. Every frame is an even mitred band; every dark fill's edge lies under yellow.
            Traces: runs at 0 / 17.5 / 45 / 90 deg on a 0.5-unit grid, never crossing, pads 1.7 units apart (seeded).
  cover     yellow fraction per 20 x 25-unit block on the right is within about 0.15 of the reference's.
"""
import numpy as np

from elements import *  # noqa: F401,F403
from patterns import TX, T, pat

_W, _H = 720, 1280
_SX, _SY = 100 / _W, 125 / _H
_C30 = ["#0a0901", "#ffdd00", "#35341d", "#ffdd00"]

# ───────── stripes ─────────
_STRIPES = [((31.509, 0.00433), (45.643, 0.00422)), ((90.498, 0.00008), (156.398, 0.00477)),
            ((181.771, 0.00035), (195.903, 0.00024)), ((210.270, 0.00313), (224.375, 0.00304))]


def _stripe(L, R):
    y0, y1 = 0.0, float(_H)
    P = [[L[0] + L[1] * y0, y0], [R[0] + R[1] * y0, y0], [R[0] + R[1] * y1, y1], [L[0] + L[1] * y1, y1]]
    return np.array(P) * [_SX, _SY]


# ───────── honeycomb tile ─────────
_TILE = 22.34
_HX_PX, _HY_PX = 80.0, 46.0  # a column pair across, one row down (px)
_HW = 1.7  # line width, px


@pat("d030-honeycomb", "Flat honeycomb outlines (design 30)", TX, "honeycomb hex hexagon mesh lines flat esports",
     scale=_TILE / 100)
def _():
    """Flat-top cells, 2 column pairs across and 5 rows down the tile, drawn in the reference's pixels and mapped onto
    the tile (tile units per px: 50/80 across, 20/46 down). The tile's origin is the panel centre; the cell phase is
    the measured one there. Every cell owns its top side and its two upper slants, each an even band (1.7 px) run on
    0.35 w past its ends so three bands close each joint."""
    k = T()
    sx, sy = 100 / (2 * _HX_PX), 100 / (5 * _HY_PX)
    # a cell centre relative to the panel centre, in px, wrapped into the tile
    cx0 = (13.64 - 50 / _SX) % _HX_PX
    cy0 = (25.87 - 62.5 / _SY) % _HY_PX
    e = 0.35 * _HW
    for col in range(-1, 5):
        for r in range(-1, 6):
            xc = cx0 + col * _HX_PX / 2
            yc = cy0 + r * _HY_PX + (_HY_PX / 2) * (col % 2)
            if not (0 <= xc < 2 * _HX_PX and 0 <= yc < 5 * _HY_PX):
                continue
            V = {"tl": (xc - 13.7, yc - 23.0), "tr": (xc + 13.7, yc - 23.0), "l": (xc - 26.3, yc), "r": (xc + 26.3, yc)}
            for p, q in ((V["tl"], V["tr"]), (V["l"], V["tl"]), (V["tr"], V["r"])):  # top side, upper slants
                p, q = np.array(p), np.array(q)
                d = (q - p) / np.linalg.norm(q - p)
                nn = np.array([-d[1], d[0]]) * _HW / 2
                a, b = p - d * e, q + d * e
                k.poly(np.array([a + nn, b + nn, b - nn, a - nn]) * [sx, sy])
    return k


# ───────── right side: original plates ─────────
_R = -0.315  # rising edges: dy per unit x (17.5 deg in unit space)
_S = -1.30  # steep edges (52.4 deg)
_FW = 1.2  # frame line width
_XR = 104.0  # shapes run on past the panel's right edge


def _on_rise(p, x):
    """The point at x on the rising line through p."""
    return [x, p[1] + _R * (x - p[0])]


def _on_steep(p, y):
    return [p[0] + (y - p[1]) / _S, y]


def _area(V):
    V = np.asarray(V, float)
    return 0.5 * np.sum(V[:, 0] * np.roll(V[:, 1], -1) - np.roll(V[:, 0], -1) * V[:, 1])


def _offset_poly(V, d):
    """Mitred inward offset of a convex polygon by d."""
    V = np.asarray(V, float)
    s = 1 if _area(V) > 0 else -1
    n = len(V)
    L = []
    for i in range(n):
        p, q = V[i], V[(i + 1) % n]
        u = (q - p) / np.linalg.norm(q - p)
        nn = -s * np.array([-u[1], u[0]])
        L.append((nn, nn @ p + d))
    return np.array([np.linalg.solve(np.array([L[i - 1][0], L[i][0]]), [L[i - 1][1], L[i][1]]) for i in range(n)])


def _band(p, q, w):
    p, q = np.asarray(p, float), np.asarray(q, float)
    u = (q - p) / np.linalg.norm(q - p)
    nn = np.array([-u[1], u[0]]) * w / 2
    return [p + nn, q + nn, q - nn, p - nn]


def _nose_plate(nx, ty, h, b):
    """A plate pointing left (off the panel on the right): top edge rising from (nx + b, ty), bevel down to the
    nose side x = nx, bottom bevel and a bottom edge rising in parallel, h below the top edge."""
    A = [nx + b, ty]
    B = [nx, ty + b * 1.3]
    C = [nx, ty + h - b * 0.8]
    D = [nx + b * 0.9, ty + h]
    return [_on_rise(D, _XR), D, C, B, A, _on_rise(A, _XR)]


# top plate: an outline from the collar, its nose stepping in, closed off the panel above and to the right
_TOP = [[60.0, -3.0], [51.0, 11.5], [51.0, 27.0], [54.0, 30.5], _on_rise([54.0, 30.5], _XR), [_XR, -3.0]]
# wing: a solid bar under it, and the middle plate (an outline)
_WING = _nose_plate(45.5, 35.0, 9.0, 2.4)
_MID = _nose_plate(48.0, 46.5, 18.5, 3.2)
# the steep diagonal band: its centre line meets the hem block's top edge at (70, 103.31); it is drawn from inside
# the block (y 108) up past the panel's right edge, so it grows out of the block
_D0 = np.array([70.0, 103.31])


def _diag_x(y):
    return _D0[0] + (y - _D0[1]) / _S


_DIAG = _band([_diag_x(108.0), 108.0], [_diag_x(58.0), 58.0], 3.2)
_HEM = [[71.0, 126.0], [64.0, 105.5625], [77.5, 100.5], [83.0, 104.5], _on_rise([83.0, 104.5], _XR), [_XR, 126.0]]


def _solve(f, a, b):
    from scipy.optimize import brentq
    return float(brentq(f, a, b))


# lower plate (an outline) left of the band, its right side parallel to the band 1.8 units clear of it
_GAP = (1.6 + 1.8) * np.hypot(1, 1 / _S)  # half the band plus the clearance, measured across x


def _low_right_x(y):
    return _diag_x(y) - _GAP


_LOW_YT = _solve(lambda y: 67.5 + _R * (_low_right_x(y) - 56.0) - y, 40, 100)
_LOW = [[56.0, 67.5], [50.5, 73.0], [50.5, 86.5], [57.0, 97.0], [_low_right_x(97.0), 97.0], [_low_right_x(_LOW_YT), _LOW_YT]]
# the open field right of the band (no frame, closed by the band's centre line, the panel's right side and the hem
# block): a dark fill for traces and data bars, its every edge under a yellow piece or off the panel
_FIELD_YT = _solve(lambda y: _diag_x(y) - _XR, 30, 110)
_FIELD = [[_XR, _FIELD_YT], [_XR, 102.0], [83.0, 104.5], [77.5, 100.5], [70.0, 103.31]]


def _mid_bar():
    """A solid bar along the bottom of the middle plate, its left end cut parallel to the nose bevel."""
    M = np.asarray(_MID, float)
    a = [M[2][0] + 5.0, M[2][1] - 1.0]
    return [_on_rise([a[0] + 2.5, a[1] - 6.0], _XR), [a[0] + 2.5, a[1] - 6.0], a, _on_rise(a, _XR)]


def _top_bar():
    """A solid bar along the bottom of the top plate, 3 units thick, 1 unit clear of its frame."""
    b = [57.0, 30.5 + _R * 3.0 - _FW - 1.0]
    return [b, [b[0] + 2.0, b[1] - 3.0], _on_rise([b[0] + 2.0, b[1] - 3.0], _XR), _on_rise(b, _XR)]


def _low_bar():
    """A steep solid bar inside the lower plate, parallel to its right side."""
    return _band([_low_right_x(92.5) - 4.6, 92.5], [_low_right_x(73.0) - 4.6, 73.0], 2.6)


def _data_bars():
    """Rising bars 0.7 wide on a 1.6-unit pitch growing out of the band's right side, lengths staggered."""
    out = []
    for i, L in enumerate((7.0, 12.0, 5.0, 16.0, 9.0, 13.0, 6.0)):
        y = 79.0 + i * 1.6
        x0 = _diag_x(y) + 1.0
        out.append(_band([x0, y], _on_rise([x0, y], min(x0 + L, _XR)), 0.7))
    return out


def _vents():
    out = []
    for i in range(5):
        x = 83.0 + i * 2.6
        out.append(_band([x, 16.0 + i * _R * 2.6], _on_steep([x, 16.0 + i * _R * 2.6], 9.0 + i * _R * 2.6), 1.1))
    return out


def _plates():
    return [np.asarray(P, float) for P in (_TOP, _MID, _LOW)]


def _dark_areas():
    return _plates() + [np.asarray(_FIELD, float)]


def _frame(k, P):
    """An even frame line on the inside of the outline (mitred corners), sides off the panel left out."""
    Q = _offset_poly(P, _FW)
    n = len(P)
    for i in range(n):
        p, q = P[i], P[(i + 1) % n]
        if min(p[0], q[0]) >= 100 or max(p[1], q[1]) <= 0:
            continue
        k.poly([p, q, Q[(i + 1) % n], Q[i]])


def _inside(P, pt, margin):
    """At least margin inside P, and the pad (r 0.6) whole on the panel."""
    import cv2
    if not (0.8 <= pt[0] <= 99.2 and 0.8 <= pt[1] <= 124.2):
        return False
    return cv2.pointPolygonTest(np.asarray(P, np.float32), (float(pt[0]), float(pt[1])), True) >= margin


def _traces(P, seed, n, avoid=()):
    """Circuit traces inside plate P: runs along the plate's rising direction and at 45 / 90 degrees, vertices on a
    0.5-unit grid, never crossing (a 0.9-unit occupancy grid), stopping 1.2 units inside the frame; a pad at the
    far end of each run and a smaller one at its start."""
    rng = np.random.default_rng(seed)
    dirs = {0: np.array([1.0, _R]) / np.hypot(1, _R), 1: np.array([1.0, -1.0]) / 2 ** 0.5, 2: np.array([1.0, 1.0]) / 2 ** 0.5,
            3: np.array([1.0, 0.0]), 4: np.array([0.0, 1.0]), 5: np.array([0.0, -1.0])}
    occ = set()
    cell = 0.9
    margin = _FW + 1.2
    xs, ys = P[:, 0], P[:, 1]
    out = []
    pads = []
    tries = 0
    while len(out) < n and tries < n * 60:
        tries += 1
        p = np.array([rng.uniform(max(xs.min(), 40), min(xs.max(), 100)), rng.uniform(max(ys.min(), 0), min(ys.max(), 125))])
        p = np.round(p * 2) / 2
        if not _inside(P, p, margin + 0.6) or _near(avoid, p):
            continue
        key = lambda q: (int(q[0] // cell), int(q[1] // cell))  # noqa: E731
        if key(p) in occ:
            continue
        pts = [p.copy()]
        cells = {key(p)}
        d = int(rng.choice([0, 0, 3, 1, 2]))
        for _ in range(int(rng.integers(2, 6))):
            L = float(rng.choice([2.0, 3.0, 4.0, 6.0, 8.0]))
            q = pts[-1] + dirs[d] * L
            # walk in small steps so a run stops before the frame or another trace
            ok = pts[-1]
            for t in np.arange(0.3, L + 1e-6, 0.3):
                r = pts[-1] + dirs[d] * t
                if not _inside(P, r, margin) or (key(r) in occ and key(r) not in cells) or _near(avoid, r):
                    break
                ok = r
                cells.add(key(r))
            if np.linalg.norm(ok - pts[-1]) < 1.0:
                break
            pts.append(ok)
            if np.linalg.norm(ok - q) > 1e-6:
                break
            d = int(rng.choice({0: [1, 2, 3], 3: [1, 2, 0], 1: [0, 3], 2: [0, 3], 4: [0, 3], 5: [0, 3]}[d]))
        if len(pts) < 2 or sum(np.linalg.norm(np.diff(pts, axis=0), axis=1)) < 3.0:
            continue
        # pads (at both ends) keep 1.7 units apart, and clear of other traces
        if any(np.linalg.norm(e - q) < 1.7 for e in (pts[0], pts[-1]) for q in pads):
            continue
        pads += [pts[0], pts[-1]]
        for c in cells:
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    occ.add((c[0] + dx, c[1] + dy))
        out.append(np.array(pts))
    return out


def _near(polys, pt, gap=1.3):
    """Within gap of (or inside) any of the yellow pieces drawn over the traces."""
    import cv2
    return any(cv2.pointPolygonTest(np.asarray(Q, np.float32), (float(pt[0]), float(pt[1])), True) > -gap for Q in polys)


def _disc(x, y, r, n=28):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.c_[x + r * np.cos(t), y + r * np.sin(t)]


_TRACE_W = 0.32
_PAD = 0.6


def _all_traces():
    T_ = []
    over = [_mid_bar(), _top_bar(), _low_bar(), _DIAG, _HEM, _WING] + _data_bars() + _vents()
    for P, seed, n in ((np.asarray(_TOP, float), 3, 60), (np.asarray(_MID, float), 5, 45), (np.asarray(_LOW, float), 7, 24),
                       (np.asarray(_FIELD, float), 11, 50)):
        T_ += _traces(P, seed, n, over)
    return T_


@el(30, "Yellow pinstripes and circuit plates on honeycomb", HU, "panel", colors=_C30, role="a", mirror=False, z=10,
    texture=["es-tx-d030-honeycomb", _TILE / 100, 1.0, "#35341d"])
def _(k):
    """The four stripes."""
    for L, R in _STRIPES:
        k.poly(_stripe(L, R))


@el("030i", "Dark plate interiors", HU, "panel", role="#100f00", mirror=False, z=3)
def _(k):
    for P in _dark_areas():
        k.poly(P)


@el("030t", "Circuit traces", HU, "panel", role="#857710", mirror=False, z=4)
def _(k):
    for C in _all_traces():
        k.line(C, _TRACE_W)
        k.poly(_disc(C[-1][0], C[-1][1], _PAD))
        k.poly(_disc(C[0][0], C[0][1], _PAD * 0.75))


@el("030p", "Yellow plate frames, wing, diagonal band and hem block", HU, "panel", role="a", mirror=False, z=8)
def _(k):
    for P in _plates():
        _frame(k, P)
    k.poly(_WING)
    k.poly(_mid_bar())
    k.poly(_top_bar())
    k.poly(_low_bar())
    k.poly(_DIAG)
    k.poly(_HEM)
    for Q in _data_bars() + _vents():
        k.poly(Q)
