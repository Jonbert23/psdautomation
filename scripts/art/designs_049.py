"""Design 49: teal sea with a white breaking wave rolling in from the right and bottom, a pale ship's wheel on the
left edge and a pale spray of droplets (reference "esport template/images/069_649644315046806667.jpg",
2731 x 4096 px; mapped to the panel by x*100/2731, y*125/4096). Asymmetric (mirror=False).

The reference's swordfish over the wheel is a creature and is left out; the wheel is continued underneath it.
Every number is measured on the reference's pixels (scratch scripts: scratchpad d049/s/):
  colours  teal #3e9199, white #fefefe, pale teal #95c5cf (nearest-colour labels; the 8 px mock-up frame replaced
           by its neighbours before measuring).
  wave     an original stylised drawing, not fitted from the reference's foam: only its placement was measured
           (lowest teal pixel per column gives the white body's top edge, y 113 at the left rising to 78 at the
           right; white coverage per 10-unit cell, 0.30 of the panel). Drawn from parametric curves: a white body
           under a Catmull-Rom edge; a big curl at the right (a spiral band whose radius 27 -> 4 and width 15 -> 0
           follow angle knots, its lip rolling left over a teal hollow) on a streaked face; a smaller mirrored curl
           at the lower left; seeded foam claws along each crest (longer toward the lip, leaning forward), seeded
           teal streaks along the band and the face's flow lines, trailing foam streams, a few small spiral curls
           and seeded spray drops.
  wheel    a regular 8-spoke wheel in its own plane (outer ring radius 1) under one affine map, fitted jointly to
           the pale mask (marlin masked out; differential evolution, then Powell; IoU 0.90 on the visible wheel):
           centre (-20.2, 615.5) px of a 683 x 1024 frame, scale 167.4, aspect 0.954, turn 13.2 deg, shear -0.051;
           inner ring 0.761, spoke 0.039 -> 0.098 half-width, collar to 1.20 (0.093 -> 0.053), neck 0.046 widening
           to 0.070 at 1.376, rounded tip 0.166 long; first spoke at -177.9 deg.
  spray    151 pale droplets measured (centre, area, major/minor axis, angle; anti-aliased wave edges and the
           swordfish left out); redrawn as new teardrops on a 5 x 5 unit
           grid with each cell's own count and size/angle mix, at new seeded positions (none of the reference's marks
           are copied).
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

with open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d049.json")) as _f:
    _D = json.load(_f)
_C49 = ["#3e9199", "#fefefe", "#95c5cf", "#fefefe"]


# ───────── wheel ─────────
_Q = np.array(_D["wheel"])
_FW, _FH = _D["wheel_frame"]


def _wheel_map(P):
    tx, ty, s, asp, rot, sh = _Q[:6]
    R = np.array([[np.cos(rot), -np.sin(rot)], [np.sin(rot), np.cos(rot)]])
    A = R @ np.array([[s, s * sh], [0, s * asp]])
    return (np.asarray(P, float) @ A.T + [tx, ty]) * [100 / _FW, 125 / _FH]


def _arc(r0, r1, a0, a1, n=90):
    t = np.linspace(a0, a1, n)
    return np.vstack([np.c_[r1 * np.cos(t), r1 * np.sin(t)], np.c_[r0 * np.cos(t), r0 * np.sin(t)][::-1]])


def _spoke(ang):
    _, ws0, ws1, rc, wc0, wc1, wn, rt, wt, le = _Q[7:17]
    ws0 = max(ws0, 0.04)
    d = np.array([np.cos(ang), np.sin(ang)])
    nv = np.array([-d[1], d[0]])
    prof = [(0, ws0), (1, ws1), (1, wc0), (rc, wc1), (rc, wn), (rt, wt)]
    prof += [(rt + le * np.sin(a), wt * np.cos(a)) for a in np.linspace(0, np.pi / 2, 24)[1:]]
    return np.array([d * r + nv * w for r, w in prof] + [d * r - nv * w for r, w in prof][::-1])


@el("049w", "Pale ship's wheel", MA, "panel", role="b", mirror=False, z=2)
def _(k):
    Ri = _Q[6]
    for i in range(4):  # the ring as four quarter bands (each a simple outline)
        k.poly(_wheel_map(_arc(Ri, 1.0, i * np.pi / 2 - 0.01, (i + 1) * np.pi / 2 + 0.01)))
    t = np.linspace(0, 2 * np.pi, 72, endpoint=False)
    k.poly(_wheel_map(np.c_[0.2 * np.cos(t), 0.2 * np.sin(t)]))  # hub
    for j in range(8):
        k.poly(_wheel_map(_spoke(_Q[17] + j * np.pi / 4)))


# ───────── spray ─────────
def _drop(cx, cy, a, b, ang):
    t = np.linspace(0, 2 * np.pi, 28, endpoint=False)
    x = a * np.cos(t)
    y = b * np.sin(t) * (0.55 + 0.45 * (1 + np.cos(t)) / 2)  # full at the head, pointed toward the tail
    c, s = np.cos(np.radians(ang)), np.sin(np.radians(ang))
    return np.c_[cx + x * c - y * s, cy + x * s + y * c]


def _spray():
    S = np.array(_D["specks"])
    rng = np.random.default_rng(49)
    G = 5.0
    cells = {}
    for s in S:
        cells.setdefault((int(s[0] // G), int(s[1] // G)), []).append(s)
    out = []
    for (i, j), lst in sorted(cells.items()):
        placed = []
        for s in lst:
            a, b = max(s[3], 0.3), max(s[4], 0.25)  # semi-axes (2 sd of the measured mark)
            f = np.sqrt(s[2] / (np.pi * a * b * 0.775))  # keep the measured area (teardrop fill 0.775)
            a, b = a * f, b * f
            for _ in range(30):
                x, y = (i + rng.random()) * G, (j + rng.random()) * G
                if all(np.hypot(x - px, y - py) > a + pa + 0.3 for px, py, pa in placed):
                    break
            placed.append((x, y, a))
            out.append(_drop(x, y, a, b, s[5] + rng.normal(0, 8)))
    return out


@el("049s", "Pale spray droplets", MA, "panel", role="b", mirror=False, z=1)
def _(k):
    for P in _spray():
        k.poly(P)


# ───────── wave: an original drawing from parametric curves and seeded marks ─────────
def _cr(P, n=10):
    """Catmull-Rom curve through points P."""
    P = np.asarray(P, float)
    Q = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]])
    out = []
    for i in range(1, len(Q) - 2):
        p0, p1, p2, p3 = Q[i - 1], Q[i], Q[i + 1], Q[i + 2]
        t = np.linspace(0, 1, n, endpoint=False)[:, None]
        out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t ** 2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3))
    out.append(P[-1:])
    return np.vstack(out)


def _bz(p0, c1, c2, p3, n=30):
    t = np.linspace(0, 1, n)[:, None]
    p0, c1, c2, p3 = (np.asarray(v, float) for v in (p0, c1, c2, p3))
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3


def _nrm(C):
    d = np.gradient(C, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-12
    return np.c_[-d[:, 1], d[:, 0]], d


def _rib(C, lw, rw):
    N, _ = _nrm(C)
    return np.vstack([C + N * np.asarray(lw)[:, None], (C - N * np.asarray(rw)[:, None])[::-1]])


def _band(c, th_deg, r_kn, w_kn, n=240):
    """A spiral band: outer radius and width follow knots over the angle (degrees, counter-clockwise on screen)."""
    from scipy.interpolate import PchipInterpolator
    kt = np.radians(th_deg)
    th = np.linspace(kt[0], kt[-1], n)
    r, w = PchipInterpolator(kt, r_kn)(th), PchipInterpolator(kt, w_kn)(th)
    u = np.c_[np.cos(th), -np.sin(th)]
    O, I = c + u * r[:, None], c + u * np.maximum(r - w, 0)[:, None]
    return np.vstack([O, I[::-1]]), O, r, w


def _finger(p, n, t, L, w, bend):
    """A foam claw from p: out along n, bending forward along t, half-width w at the root to a round tip."""
    C = _bz(p - n * 0.6, p + n * L * 0.45, p + n * L * 0.85 + t * L * bend * 0.35, p + n * L * (0.75 - 0.35 * bend) + t * L * bend)
    s = np.linspace(0, 1, len(C))
    hw = w * (1 - s) ** 0.75 + 0.12
    P = _rib(C, hw, hw)
    N, D = _nrm(C)
    a = np.linspace(-np.pi / 2, np.pi / 2, 9)
    tip = C[-1] + np.cos(a)[:, None] * D[-1] * 0.12 + np.sin(a)[:, None] * N[-1] * 0.12
    m = len(C)
    return np.vstack([P[:m], tip[::-1], P[m:]])


def _hook(c, r, a0, w=0.7):
    """A small foam curl: a spiral band of 1.25 turns, r -> r/4, width w -> fine."""
    t = np.linspace(0, 1, 90)
    th = a0 + t * 2.5 * np.pi
    rr, ww = r * 0.25 ** t, w + (0.08 - w) * t
    u = np.c_[np.cos(th), -np.sin(th)]
    c = np.asarray(c, float)
    return np.vstack([c + u * rr[:, None], (c + u * (rr - ww)[:, None])[::-1]])


def _blob(cx, cy, r, ang, el):
    t = np.linspace(0, 2 * np.pi, 40, endpoint=False)
    x, y = r * el * np.cos(t), r * np.sin(t)
    c, s = np.cos(ang), np.sin(ang)
    return np.c_[cx + x * c - y * s, cy + x * s + y * c]


def _sliver(p0, p1, w, bow):
    p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
    d = p1 - p0
    nv = np.array([-d[1], d[0]]) / np.linalg.norm(d)
    C = _bz(p0, p0 + d / 3 + nv * bow, p0 + 2 * d / 3 + nv * bow, p1)
    s = np.linspace(0, 1, len(C))
    hw = w * np.sin(np.pi * s) ** 0.8 * (1.15 - 0.3 * s) + 0.04
    return _rib(C, hw, hw)


def _along(C, s):
    L = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]
    i = int(np.clip(np.searchsorted(L, s * L[-1]), 1, len(C) - 2))
    N, D = _nrm(C)
    return C[i], D[i], N[i]


def _fringe(k, rng, C, s0, s1, L0, L1, w, bend, gap=(0.03, 0.07)):
    """Seeded foam claws along C from fraction s0 to s1, on its left (+normal) side."""
    s, tips = s0, []
    while s < s1:
        p, d, nv = _along(C, s)
        f = (s - s0) / (s1 - s0)
        F = _finger(p, nv, d, (L0 + (L1 - L0) * f) * rng.uniform(0.6, 1.3), w * rng.uniform(0.75, 1.2), bend * rng.uniform(0.6, 1.3))
        k.top(F)
        tips.append(F[len(F) // 2])
        s += rng.uniform(*gap)
    return tips


class _Frame:
    """Draws through a scale (and optional x-mirror) that moves `anchor` to `to`."""

    def __init__(self, k, anchor, to, s, flip):
        self.k, self.a, self.t, self.s, self.f = k, np.asarray(anchor, float), np.asarray(to, float), s, flip

    def _T(self, P):
        P = (np.asarray(P, float) - self.a) * self.s
        if self.f:
            P[:, 0] *= -1
        return P + self.t

    def poly(self, P):
        self.k.poly(self._T(P))

    def teal(self, P):
        self.k.teal(self._T(P))

    def top(self, P):
        self.k.top(self._T(P))


class _Rec:
    """Collects the wave's marks by layer: white masses, teal streaks over them, white foam details on top."""

    def __init__(self):
        self.L = {"w": [], "t": [], "d": []}

    def poly(self, P):
        self.L["w"].append(np.asarray(P, float))

    def teal(self, P):
        self.L["t"].append(np.asarray(P, float))

    def top(self, P):
        self.L["d"].append(np.asarray(P, float))


def _curl(k, rng, spray=26, trail=True):
    """One breaking wave in its own frame: the lip rolls over to the LEFT round a hollow centred at (82, 64)."""
    c = np.array([82.0, 64.0])
    P, O, r, w = _band(c, [-25, 40, 90, 150, 200, 250, 300, 350], [27, 22, 19.5, 17.5, 13.5, 9.6, 6.6, 4.0],
                       [13, 11, 8.6, 6.8, 5.1, 3.4, 1.9, 0.0])
    k.poly(P)
    face = _cr([(104, 55), (98, 66), (89, 73), (78, 75.5), (70, 75.5), (66, 77), (60, 80.5), (54, 86), (49, 93), (46, 101)])
    k.poly(np.vstack([face, [(70, 101), (104, 101)]]))
    n = len(O)
    for _ in range(14):  # teal streaks running along the curl band
        i0 = rng.integers(5, int(n * 0.72))
        i1 = min(i0 + int(rng.integers(18, 45)), n - 25)
        if i1 - i0 < 10:
            continue
        f = rng.uniform(0.28, 0.85)
        idx = np.arange(i0, i1)
        C = c + (O[idx] - c) * (1 - f * w[idx] / r[idx])[:, None]
        s = np.linspace(0, 1, len(C))
        hw = rng.uniform(0.18, 0.42) * np.sin(np.pi * s) ** 0.7 * np.minimum(1, w[idx] / 6) + 0.03
        k.teal(_rib(C, hw, hw))
    for _ in range(22):  # teal streaks across the face, on flow lines between its top edge and the body
        v = rng.uniform(0.04, 0.75)
        C = _cr([(104, 60 + v * 20), (97, 69 + v * 16), (88, 74 + v * 12), (78, 75.5 + v * 12), (70, 76 + v * 13),
                 (63, 78.5 + v * 14), (57, 84 + v * 12)], 8)
        s0 = rng.uniform(0.0, 0.85)
        i0, i1 = int(s0 * len(C)), int(min(1, s0 + rng.uniform(0.12, 0.3)) * len(C))
        if i1 - i0 < 6:
            continue
        s = np.linspace(0, 1, i1 - i0)
        hw = rng.uniform(0.25, 0.65) * np.sin(np.pi * s) ** 0.6 * (1.2 - 0.5 * s) + 0.03
        k.teal(_rib(C[i0:i1], hw, hw))
    Oc = O[: int(n * 0.8)]
    s = 0.1
    while s < 0.86:  # foam claws in seeded clumps on the crest, longer toward the lip, leaning forward
        p, d, nv = _along(Oc, s)
        lip = np.clip((s - 0.1) / 0.75, 0, 1)
        L = (2.2 + 4.2 * lip ** 1.3) * rng.uniform(0.65, 1.25)
        wr = (0.75 + 0.5 * lip) * rng.uniform(0.8, 1.2)
        F = _finger(p, nv, d, L, wr, (0.9 + 0.5 * lip) * rng.uniform(0.7, 1.25))
        k.top(F)
        if L > 4 and rng.random() < 0.5:  # a small branch off a long claw
            q, _, _ = _along(F[: len(F) // 2], 0.45)
            k.top(_finger(q, nv * 0.6 - d * 0.8, nv, L * 0.4, wr * 0.45, 0.8))
        s += rng.uniform(0.022, 0.05) + (0.03 if rng.random() < 0.2 else 0)
    for _ in range(spray):  # spray thrown off ahead of the crest
        p, d, nv = _along(Oc, rng.uniform(0.15, 0.95))
        q = p + nv * rng.uniform(4, 10) + d * rng.uniform(-1, 3)
        k.top(_blob(q[0], q[1], rng.uniform(0.35, 0.8), np.arctan2(d[1], d[0]), rng.uniform(1.0, 1.8)))
    if trail:  # foam trailing off the face's left side: claws, long streams and a few curls
        _fringe(k, rng, face[np.argmin(np.abs(face[:, 0] - 74)):], 0.05, 0.9, 3.5, 2.2, 0.7, 0.9)
        for i in range(12):
            y = rng.uniform(63, 84)
            x1 = rng.uniform(57, 65) - (y - 63) * 0.25
            L = rng.uniform(6, 11)
            e = (x1 - L, y + L * rng.uniform(0.02, 0.15))
            k.top(_sliver((x1, y), e, rng.uniform(0.3, 0.5), rng.uniform(-0.7, 0.7)))
            if i % 3 == 0:
                rc = rng.uniform(1.7, 2.3)
                k.top(_hook((e[0] - rc * 0.2, e[1] - rc * 0.9), rc, -0.45 * np.pi, w=0.6))


def _wave():
    k = _Rec()
    rng = np.random.default_rng(49)
    B = _cr([(-2, 113), (10, 110.5), (24, 107), (38, 103), (50, 99.5), (59, 94.5), (68, 89), (78, 85), (90, 82), (102, 78)])
    k.poly(np.vstack([B, [(102, 127), (-2, 127)]]))
    _curl(_Frame(k, (82, 64), (85, 67), 0.93, False), rng)  # the big wave at the right
    _curl(_Frame(k, (82, 64), (22, 98.5), 0.62, True), rng, spray=14, trail=False)  # the small one, curling right
    k.poly(np.vstack([_cr([(10, 93), (6, 96), (2, 98.5), (-2, 99.5)]), [(-2, 116), (12, 116)]]))  # its back slope
    tips = _fringe(k, rng, B[::-1], 0.36, 0.74, 2.6, 4.0, 0.75, 0.9, gap=(0.02, 0.05))  # foam between the waves
    for t in tips[3::7]:
        k.top(_hook((t[0] - 1.4, t[1] - 0.8), 1.8, 0.1 * np.pi, w=0.7))
    return k.L


_W = _wave()


@el(49, "Teal sea with white great wave and helm", BL, "panel", colors=_C49, role="a", mirror=False, z=3,
    texture=["none", 0, 0])
def _(k):
    for P in _W["w"]:
        k.poly(P)


@el("049h", "Teal streaks in the wave", BL, "panel", role="m", mirror=False, z=4)
def _(k):
    for P in _W["t"]:
        k.poly(P)


@el("049i", "White foam claws, streams and spray", BL, "panel", role="a", mirror=False, z=5)
def _(k):
    for P in _W["d"]:
        k.poly(P)
