"""Design 86: navy glitch stripes over grey pinstripes and dot rows (reference 133_983755112330355599.jpg,
458 x 626 px). Asymmetric: every piece is drawn once (mirror=False).

Measured (ref_data/d086.json), then rebuilt as exact geometry:
  frame     every diagonal runs one way: normal at 48.85 degrees in panel units (squared-up from the reference by
            maximising edge sharpness, then the residual tilt of the band edges taken out: slope under 0.002)
  bands     ten navy bands 2.97 wide in two interleaved sets of five (pitch 6.3645; the right set shifted 3.151
            across, so it fills the gaps of the left set); band centres fitted to the edge crossings (within 0.05)
  combs     where a band stops it splits into four needles: the two outer slits open first, the middle one 2.2
            further on, and every needle narrows straight to its tip. Start and tip of each band measured from its
            coverage ramp (falls from full to nothing over 35-36 units, start staggered about 7 per band)
  grey      26 grey diagonal pinstripes: position, width and fade (full, then tapering to nothing where the
            reference fades) each fitted as a trapezoid to the line's measured darkness profile (rms 0.06-0.11)
  rows      one lattice of light horizontal lines (pitch 1.7924, from 26 sub-pixel peaks, 0.19 px worst error);
            each row's visible stretches measured, the rest hidden. The dot rows sit half way between the lines:
            dots on a measured lattice (0.6343 apart, the two sub-rows 0.4 apart in a zigzag) as a seamless tile,
            cleared with a ground-colour cover outside each dot row's measured stretches
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import GE, T, pat
from vectorkit import clip_rect

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d086.json")) as _f:
    _D86 = json.load(_f)

_C86 = ["#fcfcfc", "#1e2e62", "#94969f", "#1e2e62"]
_TH = np.radians(_D86["frame"]["normal_deg"])
_N = np.array([np.cos(_TH), np.sin(_TH)])
_TV = np.array([-_N[1], _N[0]])


def _xy(pts):
    """(s, t) band coordinates -> panel units."""
    P = np.asarray(pts, float)
    return P[:, :1] * _N + P[:, 1:2] * _TV


def _put(k, st):
    Q = clip_rect(_xy(st), 0, 0, 100, 125)
    if Q is not None and abs(0.5 * np.sum(Q[:, 0] * np.roll(Q[:, 1], -1) - Q[:, 1] * np.roll(Q[:, 0], -1))) > 1e-4:
        k.poly(Q)


# ---- the dot rows: one seamless tile of the measured lattice ----
_DT = _D86["dots"]
_NX, _NY = 34, 12  # dots across (alternate sub-rows) and rows down in one tile
_CELL = (_NX * _DT["dx"] + _NY * _D86["rows"]["pitch"]) / 2  # 21.54 units: 0.13% from both measured pitches


_HW = 2.97 / 2  # band half width
_FAR = 220.0


@el(86, "Navy glitch stripes on grey pinstripes", BL, "panel", colors=_C86, role="a", mirror=False, z=5,
    texture=["es-tx-d086-dots", round(_CELL / 100, 5), 1.0, "#a9abb2"])
def _(k):
    """Each band: solid from the panel edge, then four needles (outer slits open at t_o, the middle slit 2.2
    later), every needle narrowing straight to its tip at t_e."""
    for b in _D86["bands"]:
        c, to, te = b["c"], b["t_o"], b["t_e"]
        d = 1.0 if b["side"] == "L" else -1.0
        far = -d * _FAR
        tm = to + 2.2 * d
        st = [(c - _HW, far), (c - _HW, to), (c - 1.2175, te), (c - 0.95, to), (c - 0.475, te), (c, tm),
              (c + 0.475, te), (c + 0.95, to), (c + 1.2175, te), (c + _HW, to), (c + _HW, far)]
        _put(k, st)


@el("086b", "Dot-free ground", PA, "panel", role="m", mirror=False, z=1)
def _(k):
    """Ground-colour cover over the dot tile wherever a dot row shows no dots (row band = line to line)."""
    R = _D86["rows"]
    y0, p = R["y0"], R["pitch"]
    dots = {int(key): v for key, v in R["dots"].items()}
    # stretch ends moved to the gap half way between two dots, so the cover never cuts a dot in half
    dxt, x0 = _CELL / _NX, 50.0 + (_DT["x0"] - 50.0) % _DT["dx"]
    snap = lambda v: x0 + (np.floor((v - x0) / dxt) + 0.5) * dxt  # noqa: E731
    for kk in range(int(np.floor((-2 - y0) / p)), int(np.ceil((127 - y0) / p)) + 1):
        ya, yb = y0 + kk * p, y0 + (kk + 1) * p
        x = 0.0
        for s, e in [(snap(a), snap(b)) for a, b in dots.get(kk, [])] + [(100.0, 100.0)]:
            if s - x > 0.05:
                Q = clip_rect(np.array([[x, ya], [s, ya], [s, yb], [x, yb]]), 0, 0, 100, 125)
                if Q is not None:
                    k.poly(Q)
            x = max(x, e)


@el("086c", "Light pinstripe rows", PA, "panel", role="#c9cacf", mirror=False, z=2)
def _(k):
    R = _D86["rows"]
    y0, p, w = R["y0"], R["pitch"], 0.24
    for key, ivs in R["lines"].items():
        y = y0 + int(key) * p
        for s, e in ivs:
            Q = clip_rect(np.array([[s, y - w / 2], [e, y - w / 2], [e, y + w / 2], [s, y + w / 2]]), 0, 0, 100, 125)
            if Q is not None:
                k.poly(Q)


@el("086d", "Grey diagonal pinstripes", PA, "panel", role="b", mirror=False, z=3)
def _(k):
    """Each pinstripe full width between a1 and b1, narrowing straight to nothing at a0 and b0 (its fades)."""
    for g in _D86["grey"]:
        s, h = g["s"], g["w"] / 2
        a0, a1, b1, b0 = g["a0"], g["a1"], g["b1"], g["b0"]
        top = [(s - h, a1), (s - h, b1)] if b1 > a1 else [(s - h, a1)]
        bot = [(s + h, b1), (s + h, a1)] if b1 > a1 else [(s + h, a1)]
        st = ([(s, a0)] if a1 - a0 > 0.05 else [(s + h, a0), (s - h, a0)]) + top + \
             ([(s, b0)] if b0 - b1 > 0.05 else [(s - h, b0), (s + h, b0)]) + bot
        _put(k, st)


@pat("d086-dots", "Zigzag dot rows (design 86)", GE, "dots rows halftone zigzag pinstripe", scale=round(_CELL / 100, 5))
def _():
    """Tile (0, 0) sits on the panel centre (50, 62.5). The measured lattice, taken relative to that point:
    a dot every 0.6343 along a row, rows 1.7924 apart, each dot 0.2 above or below its row's centre line
    (alternating, so the row is a zigzag; neighbouring rows start on opposite sub-rows)."""
    k = T()
    u = 100.0 / _CELL
    dx, dy = _CELL / _NX, _CELL / _NY
    R = _D86["rows"]
    x0 = (_DT["x0"] - 50.0) % _DT["dx"]
    yrow = (R["y0"] + 0.5 * R["pitch"] - 62.5) % R["pitch"]
    # parity: which sub-row the dot at m = 0, n = 0 takes, from the reference's own lattice
    j0 = round((50.0 + x0 - _DT["x0"]) / _DT["dx"])
    k0 = round((62.5 + yrow - R["y0"] - 0.5 * R["pitch"]) / R["pitch"])
    r = 0.135
    a = np.linspace(0, 2 * np.pi, 8, endpoint=False) + np.pi / 8
    for m in range(_NX):
        for n in range(_NY):
            up = (m + j0 + n + k0) % 2 == 0
            x = x0 + m * dx
            y = yrow + n * dy + (-_DT["dy"] if up else _DT["dy"])
            k.poly(np.c_[(x + r * np.cos(a)) * u, (y + r * np.sin(a)) * u])
    return k

