"""Design 28: navy shield with concentric diamond lines, sky blue wing spikes and striped side panels on pale ice.
Reference 030_926334217089511461.jpg (417 x 626 px), mirrored about x 208.5 px (flip-difference minimum at the
image centre). The colour swatches under the shield are left out and the shield's edge runs on straight past them.
(Measurement scripts: scratchpad d028/build_data.py and the inline measurements noted below.)
  outlines   every flat colour (dark outline, bright blue, mid blue) fitted as straight-sided regions on the
             nearest-palette map. The shield is the area more than 2.5 px from any bright colour (its dark border
             is an even 2.5 px offset of the blue and white edges), which keeps its edge clean where the dark
             diamond lines run into the border. The side panels the same way.
  diamonds   concentric, centred (208.5, 214.6) px, sides at 48.6 deg (|dx| cos + |dy| sin = const), line centres
             every 7.08 px from 6.33 px, lines 3.2 px (half-height width of the averaged line profile), colour
             #000d46 on #0e2663. They fade out downwards: full strength above f = y + 0.57 |x - 208.5| = 367 px,
             gone at f = 557 (measured line amplitude in 20 px rows, two column bands), in eight colour steps.
  side stripes   parallel at 24.05 deg (descending to the side), 20 stripes, centres every 15.288 px (normal
             offset 268.07 px + 15.288 i), each an even band whose width grows 4.81 + 0.231 i px (measured per
             stripe from the zone's normal profile); colour #0a2767 on #060c42.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d028.json")) as _f:
    _D = json.load(_f)

_BASE = "#def5fd"
_OUT = "#020621"
_BLUE = "#27a2ec"
_MID = "#1978bb"
_NAVY = "#0e2663"
_C28 = [_BASE, _OUT, _BLUE, "#ffffff"]
_S = np.array([100 / 417, 125 / 626])   # reference px -> panel units
_AX = 208.5                              # mirror axis, px


def _rings(key):
    def draw(k):
        for r in _D[key]:
            k.poly(np.array(r))
    return draw


@el(28, "Navy shield with sky blue wing spikes", BL, "panel", colors=_C28, role="a", mirror=True, z=10,
    texture=["none", 0, 0])
def _(k):
    _rings("sil")(k)


el("028s", "Deep navy side panels", PA, "panel", role="#060c42", mirror=True, z=11)(
    lambda k: k.poly(np.array(_D["side"])))
el("028b", "Sky blue wings and shield rim", SK, "panel", role=_BLUE, mirror=True, z=13)(_rings("blue"))
el("028m", "Mid blue wing facets", SK, "panel", role=_MID, mirror=True, z=14)(_rings("mid"))
el("028n", "Navy shield", BL, "panel", role=_NAVY, mirror=True, z=15)(lambda k: k.poly(np.array(_D["shield"])))


# ───────── line textures, built in reference px and clipped to their zone ─────────
def _area(P):
    P = np.asarray(P)
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


def _clip(subject, clipper):
    """Sutherland-Hodgman: the subject ring cut by a convex clipper ring."""
    out = np.asarray(subject, float)
    C = np.asarray(clipper, float)
    if _area(C) < 0:
        C = C[::-1]
    for i in range(len(C)):
        a, b = C[i - 1], C[i]
        if len(out) == 0:
            break
        d = b - a
        f = (out - a) @ np.array([-d[1], d[0]])
        nxt = []
        for j in range(len(out)):
            p, q, fp, fq = out[j - 1], out[j], f[j - 1], f[j]
            if fq >= 0:
                if fp < 0:
                    nxt.append(p + (q - p) * fp / (fp - fq))
                nxt.append(q)
            elif fp >= 0:
                nxt.append(p + (q - p) * fp / (fp - fq))
        out = np.array(nxt)
    return out


def _inside(P, ring):
    P = np.asarray(P, float)
    R = np.asarray(ring, float)
    x, y = P[:, 0][:, None], P[:, 1][:, None]
    x0, y0 = R[:, 0][None], R[:, 1][None]
    x1, y1 = np.roll(R[:, 0], -1)[None], np.roll(R[:, 1], -1)[None]
    c = ((y0 > y) != (y1 > y)) & (x < x0 + (y - y0) * (x1 - x0) / (y1 - y0 + 1e-12))
    return c.sum(1) % 2 == 1


def _intervals(p, q, ring):
    """Parameter intervals [t0, t1] of the segment p->q inside the ring (exact crossings)."""
    R = np.asarray(ring, float)
    A, B = R, np.roll(R, -1, 0)
    d = q - p
    e = B - A
    den = d[0] * e[:, 1] - d[1] * e[:, 0]
    ok = np.abs(den) > 1e-12
    w = A - p
    t = np.where(ok, (w[:, 0] * e[:, 1] - w[:, 1] * e[:, 0]) / np.where(ok, den, 1), -1)
    u = np.where(ok, (w[:, 0] * d[1] - w[:, 1] * d[0]) / np.where(ok, den, 1), -1)
    ts = np.sort(t[ok & (t > 0) & (t < 1) & (u >= 0) & (u < 1)])
    cuts = np.r_[0.0, ts, 1.0]
    mids = (cuts[:-1] + cuts[1:]) / 2
    ins = _inside(p + mids[:, None] * d, R)
    return [(cuts[i], cuts[i + 1]) for i in range(len(mids)) if ins[i]]


class _Zone:
    """A zone ring in reference px, cut at the axis; bands drawn in px and emitted in panel units."""

    def __init__(self, ring_units, cut=((-500, -500), (_AX, -500), (_AX, 1200), (-500, 1200))):
        R = np.asarray(ring_units, float) / _S
        self.R = _clip(R, cut)
        self.lo, self.hi = self.R.min(0), self.R.max(0)

    def band(self, k, p, q, w):
        """An even band w px wide along p->q, kept where it lies in the zone; each inside stretch is one
        4-sided piece cut along the zone edge."""
        p, q = np.asarray(p, float), np.asarray(q, float)
        lo, hi = np.minimum(p, q) - w, np.maximum(p, q) + w
        if (hi < self.lo).any() or (lo > self.hi).any():
            return
        d = q - p
        L = np.linalg.norm(d)
        n = np.array([-d[1], d[0]]) / L * w / 2
        sides = [_intervals(p + n, q + n, self.R), _intervals(p - n, q - n, self.R)]
        for t0, t1 in _intervals(p, q, self.R):
            ends = []
            for iv in sides:
                best = max(iv, key=lambda s: min(s[1], t1) - max(s[0], t0), default=None)
                if best is None or min(best[1], t1) - max(best[0], t0) <= 0:
                    break
                ends.append(best)
            if len(ends) < 2:
                continue
            (a0, a1), (b0, b1) = ends
            k.poly(np.array([p + n + d * a0, p + n + d * a1, p - n + d * b1, p - n + d * b0]) * _S)


# side panels: 20 parallel stripes, the band along each runs across the whole zone
_ZS = _Zone(_D["side"])


@el("028t", "Slanted stripes on the side panels", PA, "panel", role="#0a2767", mirror=True, z=12)
def _(k):
    t = np.radians(24.05)
    u, nrm = np.array([np.cos(t), np.sin(t)]), np.array([-np.sin(t), np.cos(t)])
    for i in range(20):
        c, w = 268.07 + 15.288 * i, 4.81 + 0.231 * i
        _ZS.band(k, nrm * c - u * 400, nrm * c + u * 400, w)


# shield: concentric diamond lines fading out downwards (eight colour steps between line and ground). The zone is
# split at the diamonds' corner row so each arm, run on past the corner, is cut there level: a clean miter.
_CY, _T, _W = 214.6, np.radians(48.6), 3.2
_ZU = _Zone(_D["shield"], [[-500, -500], [_AX, -500], [_AX, _CY], [-500, _CY]])
_ZL = _Zone(_D["shield"], [[-500, _CY], [_AX, _CY], [_AX, 1200], [-500, 1200]])
_N = 8


def _step(P):
    """Line strength 0.._N at a point: full above f = y + 0.57 |x - axis| = 367 px, gone at f = 557."""
    f = P[1] + 0.57 * abs(P[0] - _AX)
    return int(round(float(np.clip((557 - f) / (557 - 367), 0, 1)) * _N))


def _mix(a):
    g, l_ = np.array([0x0E, 0x26, 0x63]), np.array([0x00, 0x0D, 0x46])
    c = np.round(g + (l_ - g) * a).astype(int)
    return "#%02x%02x%02x" % tuple(c)


def _diamonds(level):
    def draw(k):
        for r in range(40):
            D = 6.325 + 7.08 * r
            top, mid, bot = (np.array([_AX, _CY - D / np.sin(_T)]), np.array([_AX - D / np.cos(_T), _CY]),
                             np.array([_AX, _CY + D / np.sin(_T)]))
            for a, b, zone in ((top, mid, _ZU), (bot, mid, _ZL)):
                e = (b - a) / np.linalg.norm(b - a) * 6.0
                a2, b2 = a - e, b + e
                n_ = max(1, int(np.linalg.norm(b2 - a2) / 4))
                pts = [a2 + (b2 - a2) * i / n_ for i in range(n_ + 1)]
                st = [_step((pts[i] + pts[i + 1]) / 2) for i in range(n_)]
                i = 0
                while i < n_:          # consecutive pieces of the same step are one band
                    j = i
                    while j + 1 < n_ and st[j + 1] == st[i]:
                        j += 1
                    if st[i] == level:
                        zone.band(k, pts[i], pts[j + 1], _W)
                    i = j + 1
    return draw


for _q in range(_N, 0, -1):
    el(f"028d{_N - _q}", f"Diamond lines in the shield {_N - _q}", HU, "panel", role=_mix(_q / _N), mirror=True,
       z=16)(_diamonds(_q))
