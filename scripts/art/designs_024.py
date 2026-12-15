"""Design 24: black carbon jersey with grey and white claw blades around a glowing honeycomb V.

Reference: Downloads/esport template/images/022_969470257290772307.jpg (436 x 626 px, greyscale), mirrored about
x 218 (grey-level mirror difference 7.5, the lettering and crest only). Every number below is a measurement of the
reference, converted to panel units (x*100/436, y*125/626); the crest, "LOGO CLUB" and "SPONSOR" are masked out.

  base       black; vertical stripes #141414 every 9.77 px (2.241 units, Fourier), a light stripe centred on the seam,
             their width a fraction 0.51 - 0.28 cos(2 pi k / 10) of the period (stripe k from the seam; fitted to the
             44 stripes of the plain top band, rms 0.06), so the pattern swells and thins every 10 stripes
  honeycomb  pointy-top cells 16.48 px across (3.780 units), rows 14.52 px apart (2.899 units), a row centred at
             y 16.1 px whose cells meet on the seam (lattice fit on the V interior); lines 0.26 units. Black lines
             everywhere (they cut the stripes: line 6 against stripes 20 below the V); light lines #7c7c7c that fade in
             from y 5, are strongest at y 38.4 and gone by y 71 (line level over the background, rows of 12 px)
  top zone   above the dark-grey chevron's lower edge (run on to the seam at y 8.03) everything is 17-18 levels
             lighter (gaps 0 -> 18, stripes 20 -> 36): white at 7 % opacity
  shapes     checks/fit_shapes.py, left half (straight sides, worst fit 0.6 px = 0.14 units; corners within 0.12 units
             of a straight run merged): chevron #414141, claws #b5b5b5 (interiors 178-183), lower blade #a6a6a6 (166),
             side band #929292 (146), light claws #e5e5e5 (229-230), the sweep white fading below y 99.9 by 2.62 levels
             per unit (255 -> 189 at the hem; row medians, bands every unit). The sweep runs on under the lower grey
             blade along that blade's own outline, so the two never leave a gap
  hatch      the side panel's four sides from the fit; its ground fades along -0.474 x - 1.193 y + 578 (px; rms 4.1
             levels, capped at white) drawn as bands every 6 levels at 0.93 of the fitted level (the fit is of local maxima; the
             ground between the lines reads 7 % darker in the line-phase profile); lines #4a4a4a at normal 142.9 deg in px,
             every 4.615 px, 1.2 px wide (line darkness against the ground: 0.85 px of full dark on white, 0.5 px
             on grey 126, which a fixed mid-dark line gives)
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import pat, T, TX

_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DIR, "d024.json")) as _f:
    _D24 = json.load(_f)

_C24 = ["#000000", "#b5b5b5", "#ffffff", "#ffffff"]
_SX, _SY = 100 / 436, 125 / 626

# ── textures ──
_STR = 9.77 * _SX * 10            # 10 stripes per tile: 22.41 units
_HEX_L = 23 * 16.48 * _SX         # 23 cells across: 86.94 units (30 rows: 86.98, 0.05 % apart)
_ROW = _HEX_L / 30
_HEX_Y0 = 16.1 * _SY              # a row whose cells meet on the seam
_HEX_N = 33.0 / _HEX_L            # light lines fade over 33 units each way (n*L)
_HEX_BAND = (62.5 - 7 * 2 * _ROW) + _HEX_N * _HEX_L / 2  # 38.42: the tiles then start on the same rows


@pat("d024-stripes", "Swelling carbon pinstripes", TX, "carbon pinstripe vertical stripes lines swell", scale=round(_STR / 100, 5))
def _():
    k = T()
    for i in range(10):
        f = 0.51 - 0.28 * np.cos(2 * np.pi * i / 10)
        x0, x1 = 10 * i - 5 * f, 10 * i + 5 * f
        k.poly([[x0, -1], [x1, -1], [x1, 101], [x0, 101]])
    return k


@pat("d024-hex", "Flat honeycomb lines", TX, "honeycomb hex hexagon mesh carbon", scale=round(_HEX_L / 100, 5))
def _():
    """Pointy-top cells as measured on the panel (3.780 x 2.899 units per cell and row); tile (0, 0) on the panel
    centre, the cells meeting on the seam in the rows of the same parity as the measured row at y 3.21."""
    k = T()
    w, r = 100 / 23, 100 / 30
    R = r / 1.5
    lw = 0.26 / _HEX_L * 100
    e = 0.3 * lw
    j0 = (_HEX_Y0 - 62.5) / _ROW          # measured row index relative to the tile origin
    jf = j0 - np.floor(j0)                # fractional offset of the rows
    par = int(np.floor(j0)) % 2           # parity of the row just above the origin
    for j in range(30):
        cy = (j + jf) * r
        even = (j + par) % 2 == 0         # same parity as the measured row: cells meet on the seam (x 0)
        for i in range(23):
            cx = (i + 0.5) * w if even else i * w
            V = {"t": (cx, cy - R), "ur": (cx + w / 2, cy - R / 2), "ll": (cx - w / 2, cy + R / 2), "ul": (cx - w / 2, cy - R / 2)}
            for p, q in ((V["ul"], V["t"]), (V["t"], V["ur"]), (V["ll"], V["ul"])):
                p, q = np.array(p), np.array(q)
                d = (q - p) / np.linalg.norm(q - p)
                nv = np.array([-d[1], d[0]]) * lw / 2
                a0, b0 = p - d * e, q + d * e
                k.poly([a0 + nv, b0 + nv, b0 - nv, a0 - nv])
    return k


# ── helpers ──
def _clip(P, n, c):
    """Keep the part of polygon P where n.p <= c (Sutherland-Hodgman, one half-plane)."""
    P = np.asarray(P, float)
    out = []
    for i in range(len(P)):
        p, q = P[i - 1], P[i]
        fp, fq = c - p @ n, c - q @ n
        if fq >= 0:
            if fp < 0:
                out.append(p + (q - p) * fp / (fp - fq))
            out.append(q)
        elif fp >= 0:
            out.append(p + (q - p) * fp / (fp - fq))
    return np.array(out)


def _grey(v):
    v = int(round(min(255, max(0, v))))
    return "#%02x%02x%02x" % (v, v, v)


_HL = _D24["hatch_lines"]
_BX, _BY, _B0 = _HL["bg"]
_HATCH = np.array(_D24["hatch"][0])


def _bg_units(p):
    """The hatch ground level at panel point p (the fit is in continuous reference px)."""
    return _BX * p[0] / _SX + _BY * p[1] / _SY + _B0


# the ground's gradient direction in panel units: B = gx*x + gy*y + B0
_G = np.array([_BX / _SX, _BY / _SY])


@el(24, "Grey claws on carbon honeycomb", SH, "panel", colors=_C24, role="a", mirror=True, z=20,
    texture=[["es-tx-d024-stripes", round(_STR / 100, 5), 1.0, "#141414"],
             ["es-tx-d024-hex", round(_HEX_L / 100, 5), 1.0, "#000000"],
             ["es-tx-d024-hex", round(_HEX_L / 100, 5), 1.0, "#7c7c7c", round(_HEX_BAND, 4), round(_HEX_N, 5)]])
def _(k):
    for P in _D24["grey_hi"]:
        k.poly(P)


@el("024z", "Lighter top zone", PA, "panel", role="#ffffff", mirror=False, z=1, opacity=0.07)
def _(k):
    k.poly(_D24["light_zone"])


@el("024w", "Dark grey chevron", BL, "panel", role="#414141", mirror=True, z=2)
def _(k):
    for P in _D24["wedge"]:
        k.poly(P)


@el("024s", "Dark grey side band", BL, "panel", role="#929292", mirror=True, z=3)
def _(k):
    for P in _D24["grey_lo"]:
        k.poly(P)


@el("024l", "Light grey claws", SH, "panel", role="#e5e5e5", mirror=True, z=21)
def _(k):
    for P in _D24["white_soft"]:
        k.poly(P)


@el("024v", "White sweep", BL, "panel", role="b", mirror=True, z=4)
def _(k):
    k.poly(_D24["sweep"][0])


# the sweep's fade: bands every unit below y 99.9, each covering everything below it
_FADE = [(99.9 + i, 255 - 2.62 * (i + 0.5)) for i in range(27)]
for _i, (_y, _v) in enumerate(_FADE):
    def _mk(y):
        def draw(k):
            Q = _clip(_D24["sweep"][0], np.array([0.0, -1.0]), -y)
            if len(Q) >= 3:
                k.poly(Q)
        return draw
    el(f"024f{_i:02d}", "White sweep fade", BL, "panel", role=_grey(_v), mirror=True, z=5 + _i)(_mk(_y))


@el("024m", "Lower grey blade", BL, "panel", role="#a6a6a6", mirror=True, z=40)
def _(k):
    for P in _D24["grey_mid"]:
        k.poly(P)


# hatch ground: the whole panel at its lightest level, then each darker band over everything darker than it
_LV = [_bg_units(p) for p in _HATCH]
_LEVELS = list(range(255, int(min(_LV)) + 2, -6))
for _i, _lv in enumerate(_LEVELS):
    def _mkh(lv):
        def draw(k):
            Q = _clip(_HATCH, _G, lv - _B0) if lv < 255 else _HATCH
            if len(Q) >= 3:
                k.poly(Q)
        return draw
    el(f"024h{_i:02d}", "Hatch panel fade", PA, "panel", role=_grey(0.93 * (min(255, _lv - 3) if _lv < 255 else 255)), mirror=True, z=41 + _i)(_mkh(_lv))


@el("024k", "Hatch panel lines", PA, "panel", role="#4a4a4a", mirror=True, z=80)
def _(k):
    a = np.radians(_HL["normal_deg"])
    npx = np.array([np.cos(a), np.sin(a)])          # line normal in px
    dpx = np.array([-npx[1], npx[0]])               # along the line in px
    S = np.array([_SX, _SY])
    Hp = _HATCH / S                                 # hatch corners in px
    u = Hp @ npx
    per, c0 = _HL["period_px"], _HL["centre_u_px"]
    t = Hp @ dpx
    for j in range(int(np.floor((u.min() - c0) / per)) - 1, int(np.ceil((u.max() - c0) / per)) + 2):
        uc = c0 + j * per
        p0 = npx * uc + dpx * (t.min() - 5)
        p1 = npx * uc + dpx * (t.max() + 5)
        w0 = w1 = 1.2
        # the line as a quad in px, then to panel units, cut to the hatch panel by its four sides
        Q = np.array([p0 - npx * w0 / 2, p1 - npx * w1 / 2, p1 + npx * w1 / 2, p0 + npx * w0 / 2]) * S
        R = _HATCH.copy()
        for i in range(4):
            e0, e1 = Q[i], Q[(i + 1) % 4]
            d = e1 - e0
            nrm = np.array([d[1], -d[0]])           # outward for a clockwise-in-screen quad: checked below
            if nrm @ (Q.mean(0) - e0) > 0:
                nrm = -nrm
            R = _clip(R, nrm, nrm @ e0)
            if len(R) < 3:
                break
        if len(R) >= 3:
            k.poly(R)
