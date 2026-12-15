"""Design 54: black jersey with an engraved peach acanthus field over the lower half, white feathered plumes in the
top corners and dark-grey Polynesian bands behind (reference "esport template/images/075_873979871430637034.jpg",
417 x 626 px; mapped by x*100/417, y*125/626). Top symmetric (mirror), floral field asymmetric. Scratch: d054/.

Everything here is ornament texture, so only its look is measured and the marks are generated (seeded):
  colours  k-means / masks: base #030303, peach #f4cea5, white #f8f8f8, tribal grey #363636, drop shadow #696969.
  zones    coverage grids (2.5-unit cells, lettering box masked and filled from its neighbours) in ref_data/d054.json:
           peach 0.176 of the panel (y > ~47), white 0.075 (top corners, x < 25, y < 47), tribal 0.122
           (upper centre arch x 20-80 y 0-38, side swoops y 40-80), shadow 0.032.
  sizes    black engraving lines 0.46 units, peach strokes median 0.92 (0.46-1.11), white strands 0.46-0.92,
           tribal lines 0.46; hatch marks 0.14 u^2 median; drop shadow offset (0.7, 1.8) units down-right.
Generated: acanthus fronds (a C-scroll stem ending in a spiral, serrated leaves on its outer side, engraved hatching
on each leaf's shaded side), seven-petal flowers, all painted back to front with a 0.5-unit black outline cut round
every shape; white feathered strands from the top edge; tribal arches of solid bands and shark-teeth rows.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_D = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data", "d054.json")))
_C54 = ["#030303", "#f4cea5", "#f8f8f8", "#ffffff"]
_OUT = 0.5  # black outline round every ornament shape
_SHOFF = np.array(_D["shadow_offset"])


def _grid(name, x, y):
    G = np.asarray(_D[name])
    i = int(np.clip(x / 2.5, 0, G.shape[1] - 1))
    j = int(np.clip(y / 2.5, 0, G.shape[0] - 1))
    return G[j, i]


def _bez(p0, c1, c2, p3, n=48):
    t = np.linspace(0, 1, n)[:, None]
    p0, c1, c2, p3 = (np.asarray(v, float) for v in (p0, c1, c2, p3))
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t ** 2 * c2 + t ** 3 * p3


def _nrm(C):
    d = np.gradient(C, axis=0)
    d /= np.linalg.norm(d, axis=1, keepdims=True) + 1e-12
    return np.stack([-d[:, 1], d[:, 0]], 1)


def _arclen(C):
    return np.concatenate([[0], np.cumsum(np.hypot(*np.diff(C, axis=0).T))])


def _resample(C, n):
    L = _arclen(C)
    s = np.linspace(0, L[-1], n)
    return np.stack([np.interp(s, L, C[:, 0]), np.interp(s, L, C[:, 1])], 1)


def _extend(C, a, b):
    """Run the centreline on a units before its start and b after its end (straight)."""
    d0 = C[0] - C[1]
    d0 /= np.linalg.norm(d0)
    d1 = C[-1] - C[-2]
    d1 /= np.linalg.norm(d1)
    return np.vstack([C[0] + d0 * a, C, C[-1] + d1 * b])


class _Leaf:
    """A serrated leaf along centreline C: half widths from profile, pointed lobes on each side pointing to the tip."""

    def __init__(self, C, w, lobes=(4, 3), lobe_depth=0.32, tip=0.0, skew=0.0, round_base=True, rng=None):
        self.C = _resample(np.asarray(C, float), 90)
        self.w, self.lobes, self.depth, self.skew = w, lobes, lobe_depth, skew
        self.round_base = round_base
        self.rng = rng if rng is not None else np.random.default_rng(0)
        self.ph = self.rng.uniform(0, 0.4, 2)

    def _hw(self, t, side):
        base = np.sin(np.pi * np.clip(t, 0, 1) ** 0.75) ** 0.7
        if not self.round_base:
            base = np.maximum(base, 0.55 * (1 - t))
        hw = self.w * base * (1 + (self.skew if side > 0 else -self.skew))
        n = self.lobes[0 if side > 0 else 1]
        if n:
            u = (t * n + self.ph[0 if side > 0 else 1]) % 1.0
            mod = 1 - self.depth * (1 - np.sin(np.pi / 2 * u)) ** 1.5  # a round scallop rising to its point, then a sharp drop
            hw = hw * np.where(t > 0.12, mod, 1 - self.depth + self.depth * np.clip(t / 0.12, 0, 1))
        return hw

    def outline(self, pad=0.0):
        C = self.C
        n = len(C)
        t = np.linspace(0, 1, n)
        N = _nrm(C)
        L = _arclen(C)[-1]
        # dense along t so lobe drops stay sharp
        tt = np.linspace(0, 1, 220)
        Cx = np.stack([np.interp(tt, t, C[:, 0]), np.interp(tt, t, C[:, 1])], 1)
        Nx = np.stack([np.interp(tt, t, N[:, 0]), np.interp(tt, t, N[:, 1])], 1)
        Nx /= np.linalg.norm(Nx, axis=1, keepdims=True)
        l = Cx + Nx * np.maximum(self._hw(tt, 1) + pad, 0.02)[:, None]
        r = Cx - Nx * np.maximum(self._hw(tt, -1) + pad, 0.02)[:, None]
        d0 = (C[0] - C[1]) / np.linalg.norm(C[0] - C[1])
        d1 = (C[-1] - C[-2]) / np.linalg.norm(C[-1] - C[-2])
        tipP = C[-1] + d1 * pad * 1.6
        baseP = C[0] + d0 * max(pad + (0.35 * self.w if self.round_base else 0), -0.5)
        return np.vstack([[baseP], l[1:-1], [tipP], r[1:-1][::-1]])

    def strokes(self, rng, side=1, pitch=1.0, rim=0.9, fl=(0.75, 1.2), wl=0.75):
        """Reverse engraving: tapered strokes from the lit edge in toward the midrib, leaning to the tip, plus short
        ones from the shaded edge."""
        out = []
        C = self.C
        n = len(C)
        t = np.linspace(0, 1, n)
        N = _nrm(C)
        Ls = _arclen(C)
        L = Ls[-1]
        def at(tq, sd, f):
            i = np.interp(tq, t, np.arange(n))
            i0 = int(np.clip(np.floor(i), 0, n - 2))
            a = i - i0
            c = C[i0] * (1 - a) + C[i0 + 1] * a
            nv = N[i0] * (1 - a) + N[i0 + 1] * a
            nv /= np.linalg.norm(nv)
            return c + nv * sd * self._hw(np.array([tq]), sd)[0] * f
        s0 = rng.uniform(0, pitch)
        for j, sl in enumerate(np.arange(s0, L, pitch)):
            tq = sl / L
            if tq < 0.08 or tq > 0.9:
                continue
            for sd, (f0, f1), wmax in ((side, fl, wl),):
                if self._hw(np.array([tq]), sd)[0] < rim * 1.6:
                    continue
                f = rng.uniform(f0, f1)
                t2 = min(0.97, tq + rng.uniform(1.8, 2.6) / L)
                A = at(tq, sd, 1.0) - (at(tq, sd, 1.0) - at(tq, sd, 0.0)) / max(self._hw(np.array([tq]), sd)[0], 1e-6) * rim * 0.5
                B = at(t2, sd, 1 - f)
                M = (A + B) / 2 + (at(t2, sd, 1.0) - at(t2, sd, 0.0)) * 0.08
                u = np.linspace(0, 1, 14)[:, None]
                P = (1 - u) ** 2 * A + 2 * (1 - u) * u * M + u ** 2 * B
                out.append(_taper(P, rng.uniform(0.85, 1.0) * wmax * (1 - u[:, 0]) ** 1.1 + 0.07))
        return out

    def render(self, k, rng, side=1, rim=0.9, pitch=1.3):
        k.cut(self.outline(_OUT))
        k.poly(self.outline())
        if self.w > rim * 1.4:
            k.cut(self.outline(-rim))
            for s_ in self.strokes(rng, side, pitch, rim):
                k.poly(s_)

    def hatches(self, rng, dens=1.0, side=1):
        """Engraving: tapered strokes along the leaf on its shaded side, in short parallel groups."""
        out = []
        C, n = self.C, len(self.C)
        t = np.linspace(0, 1, n)
        N = _nrm(C)
        L = _arclen(C)[-1]
        k = int(round(dens * (2 + L * self.w * 0.32)))
        for _ in range(k):
            s = side * rng.uniform(-0.15, 0.8)
            t0 = rng.uniform(0.05, 0.75)
            t1 = min(0.97, t0 + rng.uniform(4.0, 9.0) / max(L, 1))
            m = (t >= t0) & (t <= t1)
            if m.sum() < 3:
                continue
            tm = t[m]
            hw = np.where(s > 0, self._hw(tm, 1), self._hw(tm, -1))
            P = C[m] + N[m] * (s * hw * 0.85)[:, None]
            u = np.linspace(0, 1, len(P))
            wid = rng.uniform(0.32, 0.46) * (1 - u) ** 0.9 + 0.05
            out.append(_taper(P, wid))
        # midrib
        m = (t > 0.06) & (t < 0.7)
        P = C[m] + N[m] * (side * 0.12 * self._hw(t[m], side))[:, None]
        out.append(_taper(P, 0.4 * (1 - np.linspace(0, 1, len(P))) + 0.06))
        return out


def _taper(P, wid):
    P = np.asarray(P, float)
    N = _nrm(P)
    w = np.asarray(wid, float)[:, None] / 2
    return np.vstack([P + N * w, (P - N * w)[::-1]])


def _spiral(c, r0, a0, turns, sign, n=80):
    """A log spiral from radius r0 at angle a0 winding in by `turns`."""
    th = np.linspace(0, turns * 2 * np.pi, n)
    r = r0 * np.exp(-0.22 * th)
    ang = a0 + sign * th
    return np.stack([c[0] + r * np.cos(ang), c[1] + r * np.sin(ang)], 1)


# ───────── the acanthus field ─────────

def _frond(rng, start, ang, length, size, curl):
    """A stem sweeping from start along ang, bending by curl, ending in a spiral; leaves on its outer side."""
    d = np.array([np.cos(ang), np.sin(ang)])
    nrm = np.array([-d[1], d[0]]) * curl
    p0 = np.asarray(start, float)
    p3 = p0 + d * length + nrm * length * 0.35
    C = _bez(p0, p0 + d * length * 0.4, p3 - d * length * 0.15 + nrm * length * 0.25, p3, 60)
    # spiral end: continue turning in the bend direction
    td = C[-1] - C[-2]
    td /= np.linalg.norm(td)
    sign = 1 if curl > 0 else -1
    inward = np.array([-td[1], td[0]]) * sign
    r0 = size * 1.5
    cc = C[-1] + inward * r0
    a0 = np.arctan2(C[-1][1] - cc[1], C[-1][0] - cc[0])
    S = _spiral(cc, r0, a0, 1.15, sign)
    stem_c = np.vstack([C, S[1:]])
    shapes = []
    stem = _Leaf(stem_c, size * 0.55, lobes=(0, 0), round_base=False, rng=rng)
    stem._hw = (lambda base_w: (lambda t, side: base_w * (0.95 - 0.7 * t ** 1.3)))(size * 0.55)
    # leaves along the outer side of the stem
    nl = int(rng.integers(3, 6))
    ts = np.sort(rng.uniform(0.05, 0.9, nl))
    Nst = _nrm(C)
    for t in ts:
        i = int(t * (len(C) - 1))
        tang = np.gradient(C, axis=0)[i]
        tang /= np.linalg.norm(tang)
        out = -Nst[i] * sign
        L = size * rng.uniform(4.5, 6.5) * (1.15 - 0.4 * t)
        lw = size * rng.uniform(1.1, 1.5) * (1.1 - 0.35 * t)
        dirv = tang * 1.0 + out * 0.4
        dirv /= np.linalg.norm(dirv)
        q0 = C[i] + out * size * 0.2
        bend = np.array([-dirv[1], dirv[0]]) * sign * L * rng.uniform(0.2, 0.45)
        q3 = q0 + dirv * L + bend
        LC = _bez(q0, q0 + dirv * L * 0.45, q3 - dirv * L * 0.2 + bend * 0.4, q3)
        shapes.append(_Leaf(LC, lw, lobes=(int(rng.integers(3, 6)), 0) if sign > 0 else (0, int(rng.integers(3, 6))), lobe_depth=rng.uniform(0.3, 0.45),
                            skew=rng.uniform(-0.15, 0.15), rng=rng))
    # inner curl leaves (small, inside the bend)
    if rng.random() < 0.7:
        i = int(rng.uniform(0.3, 0.7) * (len(C) - 1))
        tang = np.gradient(C, axis=0)[i]
        tang /= np.linalg.norm(tang)
        inn = Nst[i] * sign
        L = size * rng.uniform(2.0, 3.2)
        dirv = tang * 0.8 + inn * 0.6
        dirv /= np.linalg.norm(dirv)
        q0 = C[i]
        q3 = q0 + dirv * L
        shapes.append(_Leaf(_bez(q0, q0 + dirv * L * 0.4, q3 - dirv * L * 0.3 + inn * L * 0.3, q3), size * 0.8,
                            lobes=(3, 2), lobe_depth=0.3, rng=rng))
    return [stem] + shapes


def _flower(rng, c, r):
    shapes = []
    n = 7
    a0 = rng.uniform(0, 2 * np.pi)
    for i in range(n):
        a = a0 + i * 2 * np.pi / n + rng.uniform(-0.08, 0.08)
        d = np.array([np.cos(a), np.sin(a)])
        e = np.array([-d[1], d[0]])
        p0 = np.asarray(c) + d * r * 0.25
        p3 = np.asarray(c) + d * r * rng.uniform(0.9, 1.05)
        shapes.append(_Leaf(_bez(p0, p0 + d * r * 0.3 + e * r * 0.08, p3 - d * r * 0.3 + e * r * 0.1, p3), r * 0.38,
                            lobes=(2, 2), lobe_depth=0.22, rng=rng))
    return shapes


def _disc(c, r, n=40):
    a = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.stack([c[0] + r * np.cos(a), c[1] + r * np.sin(a)], 1)


def _floral():
    """Fronds and flowers placed greedily where the measured peach coverage is still short."""
    rng = np.random.default_rng(5401)
    S = 4  # occupancy raster px per unit
    occ = np.zeros((125 * S, 100 * S), np.float32)
    from scipy.ndimage import gaussian_filter
    G = np.minimum(gaussian_filter(np.asarray(_D["peach"]) + np.asarray(_D["shadow"]) * 0.3, 1.2) / 0.55, 0.95)
    items = []  # (kind, shapes, extra discs)
    import cv2

    def cover(shapes):
        m = np.zeros_like(occ)
        for sh in shapes:
            cv2.fillPoly(m, [np.round(sh.outline() * S * 16).astype(np.int32)], 1.0, cv2.LINE_AA, shift=4)
        return np.clip(m, 0, 1)

    def deficit():
        cur = cv2.resize(occ, (40, 50), interpolation=cv2.INTER_AREA)
        return G * 0.92 - cur

    # flowers are reserved first (their area counts) and drawn last, on top
    flowers = []
    for c, r in [((56.0, 75.5), 8.6), ((5.0, 116.0), 6.4), ((94.0, 121.0), 6.0)]:
        sh = _flower(rng, c, r)
        flowers.append(("flower", sh, [(c, r * 0.24)]))
        occ = np.maximum(occ, cover(sh))
    for it in range(3000):
        D = deficit()
        if D.max() < 0.04 or len(items) > 48:
            break
        # pick a cell with deficit, weighted
        w = np.clip(D, 0, None).ravel() ** 2
        j = rng.choice(len(w), p=w / w.sum())
        cy, cx = divmod(j, 40)
        x, y = (cx + rng.random()) * 2.5, (cy + rng.random()) * 2.5
        size = (rng.uniform(3.2, 4.2) if y > 62 else rng.uniform(2.4, 3.2)) * (1 - 0.35 * it / 3000)
        cx_, cy_, sg = min(_SWIRLS, key=lambda c: np.hypot(x - c[0], y - c[1]) / c[3])[:3]
        ang = np.arctan2(y - cy_, x - cx_) + sg * np.pi / 2 + rng.normal(0, 0.25)
        length = size * rng.uniform(6, 9)
        start = np.array([x, y]) - np.array([np.cos(ang), np.sin(ang)]) * length * 0.5
        sh = _frond(rng, start, ang, length, size, sg * rng.uniform(0.6, 1.0))
        m = cover(sh)
        cur = cv2.resize(occ, (40, 50), interpolation=cv2.INTER_AREA)
        new = cv2.resize(np.maximum(occ, m), (40, 50), interpolation=cv2.INTER_AREA)
        gain = (np.minimum(new, G) - np.minimum(cur, G)).sum()
        over = np.clip(new - G * 1.1, 0, None).sum() - np.clip(cur - G * 1.1, 0, None).sum()
        if gain > 0.8 * over and gain > 0.25:
            items.append(("frond", sh, []))
            occ = np.maximum(occ, m)
    return items + flowers


_FLORAL = None
_UNION = np.array([[-3.0, -3.0], [-2.9, -3.0], [-3.0, -2.9]])  # a cut off the panel: forces one merged outline
_SWIRLS = [(30, 96, 1, 1.0), (80, 102, -1, 1.0), (8, 72, -1, 0.8), (52, 60, 1, 0.9), (60, 122, -1, 0.8)]


def _floral_items():
    global _FLORAL
    if _FLORAL is None:
        _FLORAL = _floral()
    return _FLORAL


@el(54, "Engraved peach acanthus on black", MA, "panel", colors=_C54, role="a", mirror=False, z=5,
    texture=["none", 0, 0])
def _(k):
    rng = np.random.default_rng(5402)
    for kind, shapes, discs in _floral_items():
        for sh in shapes:
            sh.render(k, rng, side=1 if rng.random() < 0.5 else -1)
        for c, r in discs:
            k.cut(_disc(c, r + _OUT))
            k.poly(_disc(c, r))
            k.cut(_disc(c, r * 0.62))
            k.poly(_disc(c, max(r * 0.25, 0.8), 48))


@el("054k", "Acanthus outline", MA, "panel", role="m", mirror=False, z=4)
def _(k):
    for kind, shapes, discs in _floral_items():
        for sh in shapes:
            k.poly(sh.outline(_OUT))
        for c, r in discs:
            k.poly(_disc(c, r + _OUT))
    k.cut(_UNION)  # traced as one merged outline rather than written shape by shape


@el("054s", "Acanthus drop shadow", MA, "panel", role="#696969", mirror=False, z=3)
def _(k):
    for kind, shapes, discs in _floral_items():
        for sh in shapes:
            k.poly(sh.outline(_OUT) + _SHOFF)
        for c, r in discs:
            k.poly(_disc(np.asarray(c) + _SHOFF, r + _OUT))
    k.cut(_UNION)


# ───────── white plumes (left top; mirrored) ─────────

def _plumes():
    """A hanging mane of broad flame strands rooted along the top edge: the further in, the lower they hang;
    a second, smaller row in front."""
    rng = np.random.default_rng(5403)
    out = []
    for layer in range(2):
        xs = np.linspace(40, 0, 7 if layer == 0 else 6) + (3.0 if layer else 0)
        for x in xs:
            u = (41 - x) / 42
            p0 = np.array([x, -2.0 + 2 * layer])
            tip = np.array([x * 0.4 - 3.5 + rng.uniform(-1, 1), 16 + u * 35 + rng.uniform(-1.5, 1.5) - 7 * layer])
            d = tip - p0
            L = np.linalg.norm(d)
            d /= L
            e = np.array([-d[1], d[0]])
            bulge = e * L * rng.uniform(0.14, 0.24)
            C = _bez(p0, p0 + d * L * 0.3 + bulge, tip - d * L * 0.25 + bulge * 1.1, tip)
            w = (4.6 + 1.0 * rng.random()) * (0.72 if layer else 1.0)
            out.append(_Leaf(C, w, lobes=(int(rng.integers(3, 5)), int(rng.integers(2, 4))), lobe_depth=rng.uniform(0.22, 0.32),
                             skew=rng.uniform(0.0, 0.2), round_base=False, rng=rng))
    return out


_PL = None


def _plume_lines(sh, rng):
    """Long engraving lines along a strand at even spacing across it (never touching), denser on the shaded side."""
    C, n = sh.C, len(sh.C)
    t = np.linspace(0, 1, n)
    N = _nrm(C)
    out = []
    m = max(2, int(sh.w / 0.95))
    for i in range(m):
        for sd, lo, hi in ((-1, 0.12, 0.85), (1, 0.25, 0.6)):
            if sd > 0 and i % 2:
                continue
            f = lo + (hi - lo) * i / max(m - 1, 1)
            t0 = rng.uniform(0.08, 0.45)
            t1 = min(0.9, t0 + rng.uniform(0.3, 0.5))
            msk = (t >= t0) & (t <= t1)
            if msk.sum() < 4:
                continue
            P = C[msk] + N[msk] * (sd * f * sh._hw(t[msk], sd))[:, None]
            u = np.linspace(0, 1, len(P))
            out.append(_taper(P, 0.42 * (1 - u) ** 1.0 + 0.07))
    return out


def _plume_items():
    global _PL
    if _PL is None:
        _PL = _plumes()
    return _PL


@el("054w", "White feathered plumes", MA, "panel", role="b", mirror=True, z=8)
def _(k):
    rng = np.random.default_rng(5404)
    for sh in _plume_items():
        k.cut(sh.outline(_OUT))
        k.poly(sh.outline())
        for h in _plume_lines(sh, rng):
            k.cut(h)


@el("054v", "Plume outline", MA, "panel", role="m", mirror=True, z=7)
def _(k):
    for sh in _plume_items():
        k.poly(sh.outline(_OUT))


# ───────── tribal bands (dark grey, mirrored) ─────────

_TC = np.array([50.0, 3.0])


def _ell(R, a, asp=1.12):
    return np.stack([_TC[0] + R * np.cos(a), _TC[1] + R * asp * np.sin(a)], -1)


def _ring_band(R0, R1, a0, a1, n=120):
    a = np.linspace(a0, a1, n)
    return np.vstack([_ell(R0, a), _ell(R1, a)[::-1]])


def _teeth(R0, R1, a0, a1, pitch):
    """Shark teeth: triangles standing on R0 with points at R1."""
    out = []
    Rm = (R0 + R1) / 2
    da = pitch / Rm
    a = a0
    while a + da <= a1:
        b0, b1, tip = _ell(R0, a + da * 0.05), _ell(R0, a + da * 0.95), _ell(R1, a + da * 0.5)
        out.append(np.array([b0, tip, b1]))
        a += da
    return out


def _tribal_cuts():
    """Black motifs cut from the filled mask inside the inner arch: two koru eyes, a brow band and a wave row."""
    out = []
    S = _spiral((44.0, 16.5), 2.6, np.pi * 1.1, 1.6, 1)
    out.append(_taper(S, 0.85 * (1 - np.linspace(0, 1, len(S))) + 0.3))
    a = np.linspace(np.pi * 0.62, np.pi * 1.0, 40)
    out.append(np.vstack(_ell_pair(7.0, 8.0, a)))
    for i in range(5):
        x = 49.2 - i * 2.0
        out.append(np.array([[x, 20.6], [x - 0.9, 22.0], [x - 1.8, 20.6], [x - 1.4, 20.6], [x - 0.9, 21.3], [x - 0.4, 20.6]]))
    return out


def _ell_pair(R0, R1, a):
    return [_ell(R0, a), _ell(R1, a)[::-1]]


def _tribal():
    P = []
    a0, a1 = np.pi * 0.5, np.pi * 1.02  # left half: from straight down (pi/2) round to the left
    P.append(_ring_band(0.0, 11.4, a0, a1))  # the filled mask inside the inner frame
    # inner mask frame
    P.append(_ring_band(12.0, 13.2, a0, a1))
    P += _teeth(13.8, 16.2, a0, a1, 1.9)
    P.append(_ring_band(16.6, 17.8, a0, a1))
    P += _teeth(20.6, 18.3, a0, a1, 1.6)
    P.append(_ring_band(21.0, 22.0, a0, a1))
    P.append(_ring_band(22.6, 25.8, a0, a1))
    P += _teeth(26.3, 28.6, a0, a1, 2.2)
    P.append(_ring_band(29.0, 30.0, a0, a1))
    # U band and koru inside the inner frame
    a = np.linspace(np.pi * 0.5, np.pi * 1.0, 60)
    U = np.stack([50 + 7.5 * np.cos(a), 9.5 + 9.0 * np.sin(a)], 1)
    U2 = np.stack([50 + 6.2 * np.cos(a), 9.5 + 7.6 * np.sin(a)], 1)
    P.append(np.vstack([U, U2[::-1]]))
    S = _spiral((43.5, 12.0), 3.2, np.pi * 0.2, 1.8, -1)
    P.append(_taper(S, 0.9 * (1 - np.linspace(0, 1, len(S))) + 0.35))
    # pillars below the arch
    for x in (36.5, 39.5, 43.0):
        P.append(np.array([[x, 30.5], [x + 1.0, 30.5], [x + 1.0, 38.5], [x, 38.5]]))
        P.append(np.array([[x - 0.8, 38.5], [x + 1.0, 38.5], [x + 1.0, 39.5], [x - 0.8, 39.5]]))
    # side swoop: a broad crescent band from under the plumes down the side
    C = _bez((40, 44), (24, 41), (6, 52), (14, 82), 80)
    N = _nrm(C)
    t = np.linspace(0, 1, len(C))
    w = 2.8 * np.sin(np.pi * np.clip(t * 0.9 + 0.05, 0, 1)) ** 0.6 + 0.4
    P.append(np.vstack([C + N * w[:, None], (C + N * 0.0)[::-1]]))
    P.append(np.vstack([C - N * 0.6, (C - N * 1.3)[::-1]]))
    for i in range(6, len(C) - 6, 3):
        q = C[i] - N[i] * 1.6
        d = C[i + 1] - C[i]
        d /= np.linalg.norm(d)
        P.append(np.array([q - d * 0.8, q + d * 0.8, q - N[i] * 1.6]))
    C2 = _bez((30, 60), (24, 64), (22, 72), (27, 82), 60)
    N2 = _nrm(C2)
    P.append(np.vstack([C2 + N2 * 1.3, (C2 - N2 * 1.3)[::-1]]))
    return P


@el("054t", "Tribal bands", PA, "panel", role="#363636", mirror=True, z=2)
def _(k):
    for p in _tribal():
        k.poly(p)
    for p in _tribal_cuts():
        k.cut(p)
