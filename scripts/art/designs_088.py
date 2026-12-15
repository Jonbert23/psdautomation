"""Design 88: dark teal shirt with a stepped green-lined yoke under a white geometric top, and green/white HUD
columns down both sides (reference "esport template/images/136_687713805646755531.jpg", 436 x 626 px).
Left out: the "JERSEY VECTOR" box.

Mirrored about x 217.5 px (column c <-> 435 - c; body rows differ by 3.2 levels on average). Measured in scratchpad
d088/ (fields.py: Lab nearest-colour membership fields; yoke.py / ornament.py: every side a least-squares line
through its sub-pixel edge crossings, rms 0.0-0.23 px, corners where neighbouring lines meet; motifs.py: repeated
marks as one averaged cell on the measured pitch). Pixel-centre coordinates (ref_data/d088.json); panel units =
(x + .5) 100/436, (y + .5) 125/626.
  colours   teal #1b3638 (base), green #74ee7b, white #fafafa, near-black outlines #03110a, plus marks #325255,
            top pattern #c8c8c8, top grid #f1f1f1 (flat medians / k-means centres)
  yoke      white top: stepped edge (steps at x 53.6-64.0 and 90.2-101.0 px), V notch to (217.5, 173.8); a 1.2 px black
            hairline under it. Green band: horizontal runs at y 193.5 / 200.5 and 174-181, needle to (8.5, 216.5),
            tapering to a point on the axis at y 181.9
  HUD       4 green and 5 white bars fitted side by side; averaged motifs: 3 down-chevrons (pitch 11.85), 4 down
            triangles alternating green/white (10 x 9.2, pitch 15.1), 3 up-chevrons (pitch 7.75), 9 white hatch bars
            (slope -0.677, 4.8 thick, pitch 7.865), 9 green teeth (top slope -0.479, bottom -0.846, pitch 4.392).
            Every bar and mark has a 0.8 px near-black outline (drawn as an outward offset underneath).
  plus      marks 10 px arms, 2 px thick, every 17.525 px across (one on the axis) and 16.621 px down (a row at
            y 270.81): a seamless tile of 5 x 6 marks
  top       grid lines 1 px every 8.91 px across (one on the axis) / 8.90 px down; pattern cell 131.45 x 103.01 px:
            concentric squares at (21.0, 36.8) and every 65.725 px across (crisp, 2.7 px lines, half sizes 12.0/12.25
            and 4), diamonds (half diagonals 21.25 x 21.0) at (53.75, 70.0) and (+65.725, +32.5), each ringed by four
            chevrons 41-42 px out. Diamonds and chevrons are soft in the reference: drawn as a 4.6 px core over a 7.6 px
            band at 0.5 opacity.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403
from patterns import TX, T, pat

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d088.json")) as _f:
    _D = json.load(_f)

_C88 = ["#1b3638", "#74ee7b", "#fafafa", "#fafafa"]
_SX, _SY = 100 / 436, 125 / 626
_INK = "#03110a"


def _p(P):
    P = np.asarray(P, float).reshape(-1, 2)
    return np.c_[(P[:, 0] + 0.5) * _SX, (P[:, 1] + 0.5) * _SY]


def _mir(P):
    return [[435 - x, y] for x, y in P]


def _area(P):
    P = np.asarray(P, float)
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


def _dedupe(P, eps=0.05):
    out = []
    for p in np.asarray(P, float):
        if not out or np.hypot(*(p - out[-1])) > eps:
            out.append(p)
    if len(out) > 2 and np.hypot(*(out[0] - out[-1])) <= eps:
        out.pop()
    return np.array(out)


def _offset(P, d, limit=2.5):
    """Outward offset by d (px): mitred corners, bevelled where the mitre would run past `limit` d."""
    P = _dedupe(P)
    s = 1 if _area(P) > 0 else -1
    out = []
    for i in range(len(P)):
        p0, p1, p2 = P[i - 1], P[i], P[(i + 1) % len(P)]
        e1 = (p1 - p0) / np.linalg.norm(p1 - p0)
        e2 = (p2 - p1) / np.linalg.norm(p2 - p1)
        n1 = np.array([e1[1], -e1[0]]) * s
        n2 = np.array([e2[1], -e2[0]]) * s
        m = n1 + n2
        if np.linalg.norm(m) < 1e-9:
            out.append(p1 + n1 * d)
            continue
        m /= np.linalg.norm(m)
        c = float(np.dot(m, n1))
        if 1 / c > limit:
            out += [p1 + n1 * d, p1 + n2 * d]
        else:
            out.append(p1 + m * d / c)
    return np.array(out)


# ───────── clipping (stroke quads cut exactly to the convex parts of the white top) ─────────
def _cross(p, q, a, b):
    d, e = q - p, b - a
    t = ((a[0] - p[0]) * e[1] - (a[1] - p[1]) * e[0]) / (d[0] * e[1] - d[1] * e[0])
    return p + t * d


def _clip(subject, clip):
    clip = np.asarray(clip, float)
    if _area(clip) < 0:
        clip = clip[::-1]
    out = [np.asarray(p, float) for p in subject]
    for i in range(len(clip)):
        a, b = clip[i], clip[(i + 1) % len(clip)]
        inside = lambda p: (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]) >= 0  # noqa: E731
        src, out = out, []
        if not src:
            break
        for j in range(len(src)):
            p, q = src[j - 1], src[j]
            ip, iq = inside(p), inside(q)
            if iq:
                if not ip:
                    out.append(_cross(p, q, a, b))
                out.append(q)
            elif ip:
                out.append(_cross(p, q, a, b))
    return np.array(out)


def _convex_parts(P):
    """Ear-clipping triangulation, then neighbours merged while they stay convex (Hertel-Mehlhorn)."""
    P = [np.asarray(p, float) for p in (P if _area(np.asarray(P)) > 0 else P[::-1])]
    cr = lambda a, b, c: (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])  # noqa: E731
    idx, tris = list(range(len(P))), []
    while len(idx) > 3:
        for k in range(len(idx)):
            i0, i1, i2 = idx[k - 1], idx[k], idx[(k + 1) % len(idx)]
            a, b, c = P[i0], P[i1], P[i2]
            if cr(a, b, c) <= 1e-12:
                continue
            if any(cr(a, b, P[j]) >= 0 and cr(b, c, P[j]) >= 0 and cr(c, a, P[j]) >= 0 for j in idx if j not in (i0, i1, i2)):
                continue
            tris.append([i0, i1, i2])
            idx.pop(k)
            break
    tris.append(idx)
    parts = [t[:] for t in tris]

    def convex(r):
        return all(cr(P[r[k - 2]], P[r[k - 1]], P[r[k]]) >= -1e-12 for k in range(len(r)))
    merged = True
    while merged:
        merged = False
        for i in range(len(parts)):
            for j in range(i + 1, len(parts)):
                a, b = parts[i], parts[j]
                for u in range(len(a)):
                    e0, e1 = a[u], a[(u + 1) % len(a)]
                    if e1 in b and b[(b.index(e1) + 1) % len(b)] == e0:
                        v = b.index(e1)
                        r = a[:u + 1] + [b[(v + 1 + t) % len(b)] for t in range(1, len(b) - 1)] + a[u + 1:]
                        if convex(r):
                            parts[i] = r
                            parts.pop(j)
                            merged = True
                        break
                if merged:
                    break
            if merged:
                break
    return [np.array([P[i] for i in r]) for r in parts]


_TOP = _D["top"]                                         # left half of the white top (px)
_TOP_FULL = _dedupe([_TOP[0], [440, -5]] + _mir(_TOP[8:2:-1]) + [_TOP[2]] + _TOP[3:9])
_PARTS = _convex_parts(_TOP_FULL)
_BOX = [(Q.min(0), Q.max(0)) for Q in _PARTS]


def _cut(quads):
    out = []
    for Q in quads:
        Q = np.asarray(Q, float)
        lo, hi = Q.min(0), Q.max(0)
        for C, (blo, bhi) in zip(_PARTS, _BOX):
            if (hi < blo).any() or (lo > bhi).any():
                continue
            R = _clip(Q, C)
            if len(R) >= 3 and abs(_area(R)) > 1e-3:
                out.append(_p(R))
    return out


def _band(p, q, w):
    p, q = np.asarray(p, float), np.asarray(q, float)
    d = (q - p) / np.linalg.norm(q - p)
    n = np.array([-d[1], d[0]]) * w / 2
    return [p + n, q + n, q - n, p - n]


def _vee(a, apex, b, w):
    """Two arms a-apex-b of an even band w wide, mitred at the apex, as two convex quads."""
    a, apex, b = (np.asarray(v, float) for v in (a, apex, b))
    u1, u2 = (apex - a) / np.linalg.norm(apex - a), (b - apex) / np.linalg.norm(b - apex)
    n1, n2 = np.array([-u1[1], u1[0]]) * w / 2, np.array([-u2[1], u2[0]]) * w / 2

    def meet(p, d1, q, d2):
        t = np.linalg.solve(np.array([d1, -d2]).T, q - p)
        return p + t[0] * d1
    L = meet(a + n1, u1, b + n2, u2)
    R = meet(a - n1, u1, b - n2, u2)
    return [[a + n1, L, R, a - n1], [L, b + n2, b - n2, R]]


def _ring(c, hx, hy, w, diamond):
    """A square or diamond outline (line centre half sizes hx, hy; line w) as four convex trapezoids."""
    cx, cy = c
    if diamond:
        k = w / 2 * np.sqrt(1 / hx ** 2 + 1 / hy ** 2)
        V = lambda s: [(cx - hx * s, cy), (cx, cy - hy * s), (cx + hx * s, cy), (cx, cy + hy * s)]  # noqa: E731
        O, I = V(1 + k), V(1 - k)
    else:
        O = [(cx - hx - w / 2, cy - hy - w / 2), (cx + hx + w / 2, cy - hy - w / 2), (cx + hx + w / 2, cy + hy + w / 2), (cx - hx - w / 2, cy + hy + w / 2)]
        I = [(cx - hx + w / 2, cy - hy + w / 2), (cx + hx - w / 2, cy - hy + w / 2), (cx + hx - w / 2, cy + hy - w / 2), (cx - hx + w / 2, cy + hy - w / 2)]
    return [[O[i], O[(i + 1) % 4], I[(i + 1) % 4], I[i]] for i in range(4)]


_M = _D["motif"]


def _pattern():
    """(crisp/core quads, soft-band quads) of the top pattern, px."""
    core, soft = [], []
    PX, PY = _M["PX"], _M["PY"]
    hx, hy = _M["dia_half"]
    ox, oy = _M["chev_off"]
    arm = _M["chev_arm"]
    ax = arm * hx / hy
    for j in range(-1, 3):
        for i in range(-2, 9):
            sc = (_M["sq"][0] + _M["sq_dx"] * i, _M["sq"][1] + PY * j)
            for h in (_M["sq_out"], _M["sq_in"]):
                core += _ring(sc, h[0], h[1], _M["sq_w"], False)
        for i in range(-2, 5):
            for dx, dy in ((0, 0), _M["dia_b"]):
                cx, cy = _M["dia"][0] + PX * i + dx, _M["dia"][1] + PY * j + dy
                if cy - 60 > 220:
                    continue
                vees = [((cx - ox + ax, cy - arm), (cx - ox, cy), (cx - ox + ax, cy + arm)),
                        ((cx + ox - ax, cy - arm), (cx + ox, cy), (cx + ox - ax, cy + arm)),
                        ((cx - ax, cy - oy + arm), (cx, cy - oy), (cx + ax, cy - oy + arm)),
                        ((cx - ax, cy + oy - arm), (cx, cy + oy), (cx + ax, cy + oy - arm))]
                for w, dst in ((_M["core"], core), (_M["flank"], soft)):
                    dst += _ring((cx, cy), hx, hy, w, True)
                    for v in vees:
                        dst += _vee(*v, w)
    return core, soft


def _grid():
    G = _D["grid"]
    q = []
    for k in range(-1, 51):
        x = G["x0"] + G["px"] * k
        q.append(_band((x, -6), (x, 222), G["w"]))
    for k in range(-1, 26):
        y = G["y0"] + G["py"] * k
        q.append(_band((-6, y), (441, y), G["w"]))
    return q


# ───────── plus marks: a seamless tile, 5 across x 6 down ─────────
_PL = _D["plus"]
_PXU, _PYU = _PL["px"] * _SX, _PL["py"] * _SY
_PTILE = (5 * _PXU + 6 * _PYU) / 2


@pat("d088-plus", "Plus marks (design 88)", TX, "plus cross marks grid hud tech esports", scale=_PTILE / 100)
def _():
    k = T()
    cw, rh = 100 / 5, 100 / 6
    yc = (_PL["y0"] + 0.5) * _SY
    oy = ((yc - 62.5) % _PYU) / _PYU * rh
    s = 100 / _PTILE
    hl, ht = _PL["arm"] / 2 * _SX * s, _PL["thick"] / 2 * _SY * s     # horizontal arm: half length, half thickness
    vl, vt = _PL["arm"] / 2 * _SY * s, _PL["thick"] / 2 * _SX * s     # vertical arm
    for r in range(6):
        for c in range(5):
            x, y = c * cw, oy + r * rh
            k.poly([[x - hl, y - ht], [x + hl, y - ht], [x + hl, y + ht], [x - hl, y + ht]])
            k.poly([[x - vt, y - vl], [x + vt, y - vl], [x + vt, y + vl], [x - vt, y + vl]])
    return k


# ───────── pieces ─────────
_OUT = _D["outline_px"]
_HATCH = len(_D["white"]) - 9                              # the 9 hatch bars sit over green: outlined on top of it


@el("088b", "Black hairline under the white top", PA, "panel", role=_INK, mirror=True, z=1)
def _(k):
    k.poly(_p(_offset(_TOP, 1.2)))


@el("088c", "White top with stepped yoke edge", PA, "panel", role="b", mirror=True, z=2)
def _(k):
    k.poly(_p(_TOP))


@el("088d", "Fine grid on the white top", TX, "panel", role="#f1f1f1", mirror=False, z=3)
def _(k):
    for P in _cut(_grid()):
        k.poly(P)


_CORE, _SOFT = _pattern()


@el("088e", "Soft edges of the top diamonds and chevrons", TX, "panel", role=_M["ink"], mirror=False, z=4,
    opacity=_M["flank_op"])
def _(k):
    for P in _cut(_SOFT):
        k.poly(P)


@el("088f", "Grey squares, diamonds and chevrons on the top", TX, "panel", role=_M["ink"], mirror=False, z=5)
def _(k):
    for P in _cut(_CORE):
        k.poly(P)


@el("088g", "Black outlines of the yoke line and HUD bars", HU, "panel", role=_INK, mirror=True, z=6)
def _(k):
    k.poly(_p(_offset(_D["yoke"], _OUT)))
    for P in _D["green"] + _D["white"][:_HATCH]:
        k.poly(_p(_offset(P, _OUT)))


@el("088i", "Black gaps around the white hatching", HU, "panel", role=_INK, mirror=True, z=8)
def _(k):
    for P in _D["white"][_HATCH:]:
        k.poly(_p(_offset(P, _OUT)))


@el(88, "Teal HUD columns with green stepped yoke", HU, "panel", colors=_C88, role="a", mirror=True, z=7,
    texture=["es-tx-d088-plus", round(_PTILE / 100, 5), 1.0, _PL["ink"]])
def _(k):
    k.poly(_p(_dedupe(_D["yoke"])))
    for P in _D["green"]:
        k.poly(_p(P))


@el("088h", "White HUD bars, chevrons and hatching", HU, "panel", role="b", mirror=True, z=9)
def _(k):
    for P in _D["white"]:
        k.poly(_p(P))
