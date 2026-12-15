"""Design 27: white and silver jersey with smooth chrome sweeps, a black honeycomb crown and fangs.

Reference 029_969470257291136552.jpg (436 x 626 px), mirrored about x 218 (pixel edge). Lettering, the crest and
"LOGO CLUB" are left out (the horn under the crest is taken from its twin above "LOGO"; under "SPONSOR" the edges
run on as their fitted curves). Pixel centres at integers: X = (x + 0.5) 100/436, Y = (y + 0.5) 125/626.
(Measurement scripts: scratchpad d027/v2/curves.py, shapes.py, bands.py; textures: d027/tex27.py, hexphase.py.)

  edges     18 edges between the sweeps, each traced along the gradient ridge of the reference with its
            textures averaged out, every point moved to the sub-pixel gradient peak, then ONE cubic smoothing
            spline by chord length (residual ~0.3 px, robustly reweighted; median fit residuals 0.13-0.37 px).
            Ends run on straight along their tangents to the panel edges, to where two edges cross (sharp tips),
            or as one cubic where an edge fades out (the white sweep's lower edge; the arch's soft inner edge).
  shapes    nine sweeps, each ONE clean shape between two edges A(t), B(t): the crown arch, the thin grey
            stroke, the silver sweep and its dark grey under-band, the white sweep, the grey band, the white line,
            the side panel and the grey strip by the wedge. Neighbours share their edge exactly.
  black     the hero: everything left of the white body (blades, horn, honeycomb band, fangs), drawn under the
            sweeps; where a sweep meets the white it stops 1.2 px inside that sweep, so no black can peek out.
  edges     where a sweep meets black or white, a thin strip of that ground (up to 1.5 px wide) is drawn back
            over the sweep's bands along its fitted edge, so every such edge is one continuous smooth curve.
  shading   each sweep's metal: the reference (textures removed) sampled on its own grid P(s,t) = A + s (B - A)
            (2 px in from a hard edge, right up to a soft one), smoothed 5 px along the sweep and 2.5 cells
            across, then cut into fine bands that follow the sweep: band j holds 17 + 10 j <= f < 30 + 10 j, one
            piece per grey (24 greys, all sweeps together), lightest on top so every band edge is covered by the
            next (no seams). Each band is halved by a faint veil (white over the upper half of dark bands, black
            over the lower half of light bands, opacity set to move the grey 5 levels): 5-level steps, about
            1-2 px wide at full size. Every outer edge is a fitted curve; the band edges are smooth contours of
            the smoothed field. Mean error inside the sweeps 1.1-3.3 grey levels.
  pinstripes  vertical, each measured from the zone's column profile: centre, equivalent width and contrast
            (23 grey ones on the upper body, contrast 5-14 grey levels; 24 light ones on the side panels, 8-24)
  honeycombs   pointy-top, lattices from 2-D Fourier peaks (three waves at 30/90/150 degrees) and phases from the
            Fourier coefficients: crown 17.1 x 14.85 px (symmetric about the axis), upper body 10.22 x 8.85 px,
            side panels 8.57 x 7.42 px. Every edge's contrast is measured (line minus the two cell middles beside
            it) and mapped smoothly (Gaussian 1.2 cells); the faint ones fade in two opacity steps.
  checker   lower body: period 30.1 px both ways, squares of 15.05 px from x, y = 7.0 px, each halved by a
            diagonal; the darker half (232 against 242) turns round the cell's four squares (averaged cell of
            ~50 repeats). Not mirror-symmetric, so drawn across the whole panel.
"""
import json
import os

import numpy as np

from elements import *  # noqa: F401,F403

_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")
with open(os.path.join(_DATA, "d027.json")) as _f:
    _D = json.load(_f)
_S = _D["shade"]

_BASE = "#f5f5f5"
_C27 = [_BASE, "#0a0a0a", "#9a9a9a", "#111111"]
_AXIS = 50.03   # mirrored pieces stop a hair past the axis, so the two halves overlap instead of leaving a seam


def _area(P):
    P = np.asarray(P)
    return 0.5 * np.sum(P[:, 0] * np.roll(P[:, 1], -1) - np.roll(P[:, 0], -1) * P[:, 1])


def _half(P):
    """A ring cut at the axis (keep x <= _AXIS): exact crossings, straight along the axis between them."""
    P = np.asarray(P, float)
    if P[:, 0].max() <= _AXIS:
        return P
    out = []
    for j in range(len(P)):
        p, q = P[j - 1], P[j]
        if q[0] <= _AXIS:
            if p[0] > _AXIS:
                out.append(p + (q - p) * (p[0] - _AXIS) / (p[0] - q[0]))
            out.append(q)
        elif p[0] <= _AXIS:
            out.append(p + (q - p) * (_AXIS - p[0]) / (q[0] - p[0]))
    return np.array(out)


def _rings(rings):
    def draw(k):
        for R in rings:
            R = _half(R)
            if len(R) >= 3 and abs(_area(R)) > 1e-3:
                k.poly(R)
    return draw


def _grey(v):
    v = int(round(min(255, max(0, v))))
    return "#%02x%02x%02x" % (v, v, v)


@el(27, "Silver sweeps with black honeycomb fangs", BL, "panel", colors=_C27, role="a", mirror=True, z=2,
    texture=["none", 0, 0])
def _(k):
    _rings([_S["hero"]])(k)


# the sweeps' metal: one piece per grey (every sweep's band of that grey together), lightest on top
for _j, _lo in enumerate(sorted(_S["solid"], key=int)):
    el(f"027s{int(_lo):03d}", f"Chrome sweep shading {_lo}", BL, "panel", role=_grey(_S["colour"][_lo]),
       mirror=True, z=10 + _j)(_rings(_S["solid"][_lo]))

# edge keepers: where a sweep meets the black or the white, its bands run 0.6 px past its edge and a thin strip
# of that ground (up to 1.5 px, narrower where the ground narrows) is laid back over it along the ONE fitted edge,
# so the visible edge is a single smooth curve rather than the bands' many short ends
el("027e", "Black edge keepers", BL, "panel", role="a", mirror=True, z=37)(_rings(_S["black"]))
el("027f", "White edge keepers", BL, "panel", role="m", mirror=True, z=37)(_rings(_S["white"]))

# half-step veils: each band's upper (dark greys, white veil) or lower (light greys, black veil) half
for _ri in sorted(_S["over"], key=int):
    el(f"027v{_ri}", f"Chrome half-step veil {_ri}", BL, "panel",
       role="#ffffff" if _S["kind"][_ri] == "w" else "#000000", mirror=True, z=36,
       opacity=round(_S["alpha"][_ri], 4))(_rings(_S["over"][_ri]))


# ───────── textures, each clipped to its measured zone ─────────
_PX, _PY = 100 / 436, 125 / 626   # reference px -> panel units


def _clip(subject, clipper):
    """Sutherland-Hodgman: the (possibly concave) subject ring cut by a convex clipper ring."""
    out = np.asarray(subject, float)
    C = np.asarray(clipper, float)
    if _area(C) < 0:
        C = C[::-1]
    for i in range(len(C)):
        a, b = C[i - 1], C[i]
        if len(out) == 0:
            break
        d = b - a
        f = (out - a) @ np.array([-d[1], d[0]])  # >= 0 inside (left of a->b, counter-clockwise ring)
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
    """Even-odd point-in-polygon for many points."""
    P = np.asarray(P, float)
    R = np.asarray(ring, float)
    x, y = P[:, 0][:, None], P[:, 1][:, None]
    x0, y0 = R[:, 0][None], R[:, 1][None]
    x1, y1 = np.roll(R[:, 0], -1)[None], np.roll(R[:, 1], -1)[None]
    c = ((y0 > y) != (y1 > y)) & (x < x0 + (y - y0) * (x1 - x0) / (y1 - y0 + 1e-12))
    return c.sum(1) % 2 == 1


def _intervals(p, q, ring):
    """Parameter intervals [t0, t1] of the segment p->q that lie inside the ring (exact crossings)."""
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
    """A measured zone (one ring, panel units), cut at the axis for mirrored pieces."""

    def __init__(self, ring, half=True):
        R = np.asarray(ring, float)
        if half:
            R = _clip(R, [[-50, -50], [50, -50], [50, 200], [-50, 200]])
        self.R = R
        self.lo, self.hi = R.min(0), R.max(0)

    def band(self, k, p, q, w, min_len=0.0):
        """An even band w wide along p->q, kept where it lies in the zone. Each inside stretch is cut at the
        zone's edge along the chord between the band's two sides, so a stretch is always one clean 4-sided piece."""
        p, q = np.asarray(p, float), np.asarray(q, float)
        lo, hi = np.minimum(p, q) - w, np.maximum(p, q) + w
        if (hi < self.lo).any() or (lo > self.hi).any():
            return
        d = q - p
        L = np.linalg.norm(d)
        n = np.array([-d[1], d[0]]) / L * w / 2
        sides = [_intervals(p + n, q + n, self.R), _intervals(p - n, q - n, self.R)]
        for t0, t1 in _intervals(p, q, self.R):
            if (t1 - t0) * L < min_len:
                continue
            ends = []
            for iv in sides:
                best = max(iv, key=lambda s: min(s[1], t1) - max(s[0], t0), default=None)
                if best is None or min(best[1], t1) - max(best[0], t0) <= 0:
                    break
                ends.append(best)
            if len(ends) < 2:
                continue
            (a0, a1), (b0, b1) = ends
            k.poly([p + n + d * a0, p + n + d * a1, p - n + d * b1, p - n + d * b0])


_Z = {key: _Zone(_D["zones"][key]) for key in ("upper", "lower", "panel", "hexband")}


def _stripes(key, zone, lo, hi):
    """Vertical stripes measured as [centre px, equivalent width px, contrast]; those with lo <= contrast < hi."""
    def draw(k):
        for c, w, con in _D["stripes"][key]:
            if lo <= con < hi:
                zone.band(k, [c * _PX, -1], [c * _PX, 126], w * _PX)
    return draw


def _has(key, zone, lo, hi):
    S_ = np.array(_D["hexsegs"][key]["segs"])
    S_ = S_[(S_[:, 4] >= lo) & (S_[:, 4] < hi)]
    return len(S_) > 0 and _inside((S_[:, :2] + S_[:, 2:4]) / 2, zone.R).any()


def _hexlines(key, zone, lo, hi, w):
    """The hex lattice's edges (measured lattice, ref px -> units) whose measured strength is in [lo, hi), each an
    even band w units wide, run on past its ends so three meet without a notch."""
    def draw(k):
        for x0, y0, x1, y1, lv in _D["hexsegs"][key]["segs"]:
            if not (lo <= lv < hi):
                continue
            p, q = np.array([x0, y0]), np.array([x1, y1])
            d = (q - p) / np.linalg.norm(q - p)
            n = np.array([-d[1], d[0]]) * w / 2
            zone.band(k, p - d * w * 0.29, q + d * w * 0.29, w, min_len=0.35 * np.linalg.norm(q - p))
    return draw


# The white body's textures lie under the black (z 1) and the crown's honeycomb under the sweeps (z 5), so each
# shows only where its own ground is visible.
# upper body: grey pinstripes (23 measured, contrast 5-14 grey levels on white) and a faint honeycomb
# (pointy-top cells 10.22 px across, rows 8.85 px apart; lines fade with their measured strength, 4 steps)
for _i, (_lo, _hi) in enumerate(((0, 9), (9, 99))):
    el(f"027u{_i}", f"Pale pinstripes on the white {_i}", PA, "panel", role="#000000", mirror=True, z=1,
       opacity=round(((_lo + min(_hi, 14)) / 2) / 245 * 1.0, 3))(_stripes("upper", _Z["upper"], _lo, _hi))
for _i, (_lo, _hi) in enumerate(((0.15, 0.575), (0.575, 9))):
    if not _has("upper", _Z["upper"], _lo, _hi):
        continue
    el(f"027x{_i}", f"Faint honeycomb on the white {_i}", HU, "panel", role="#000000", mirror=True, z=1,
       opacity=round(_D["hexsegs"]["upper"]["contrast"] / 245 * (2 * _i + 1) / 4, 3))(
        _hexlines("upper", _Z["upper"], _lo, _hi, 0.21))

# side panels: light pinstripes (24 measured, contrast 8-24 over a ~100 grey ground) and a small honeycomb
# (cells 8.57 px across, rows 7.42 px apart), strongest high in the panel and fading down and out
for _i, (_lo, _hi) in enumerate(((0, 15), (15, 99))):
    el(f"027p{_i}", f"Light pinstripes on the side panels {_i}", PA, "panel", role="#ffffff", mirror=True, z=40,
       opacity=round(((_lo + min(_hi, 24)) / 2 + 2) / 150, 3))(_stripes("panel", _Z["panel"], _lo, _hi))
for _i, (_lo, _hi) in enumerate(((0.15, 0.575), (0.575, 9))):
    if not _has("panel", _Z["panel"], _lo, _hi):
        continue
    el(f"027y{_i}", f"Honeycomb on the side panels {_i}", HU, "panel", role="#ffffff", mirror=True, z=41,
       opacity=round(_D["hexsegs"]["panel"]["contrast"] / 150 * (2 * _i + 1) / 4, 3))(
        _hexlines("panel", _Z["panel"], _lo, _hi, 0.21))

# black crown: grey honeycomb (cells 17.1 px across, rows 14.85 px apart, symmetric about the axis), lines 1.2 px
el("027c", "Grey honeycomb in the black crown", HU, "panel", role="#4a4a4a", mirror=True, z=5)(
    _hexlines("band", _Z["hexband"], -9, 9, 0.26))


def _checker(k):
    """The lower body's pinwheel checker: squares 15.05 px (period 30.1 px) from x, y = 7.0 px, each halved by a
    diagonal, the darker half turning round the four squares of a cell (measured on the averaged cell)."""
    P, o = 30.1, 7.0
    tri = [[(0, 0), (15.05, 0), (0, 15.05)],                  # top-left square: dark upper-left half
           [(15.05, 0), (15.05, 15.05), (30.1, 15.05)],       # top-right: dark lower-left half
           [(0, 15.05), (15.05, 15.05), (15.05, 30.1)],       # bottom-left: dark upper-right half
           [(30.1, 15.05), (30.1, 30.1), (15.05, 30.1)]]      # bottom-right: dark lower-right half
    for zone, flip in ((_ZL, False), (_ZR, True)):
        for j in range(-1, 22):
            for i in range(-1, 16):
                for T_ in tri:
                    V = np.array([[o + i * P + a, o + j * P + b] for a, b in T_]) * [_PX, _PY]
                    zone.tri(k, V)


class _TriZone(_Zone):
    def tri(self, k, V):
        """A checker triangle: whole when inside the zone, else cut along the zone edge as one clean piece
        (the zone is convex wherever it crosses a 3.5-unit triangle)."""
        V = np.asarray(V, float)
        if (V.max(0) < self.lo).any() or (V.min(0) > self.hi).any():
            return
        ins = _inside(V, self.R)
        e = self.R
        crossing = ((e[:, 0] > V[:, 0].min()) & (e[:, 0] < V[:, 0].max()) & (e[:, 1] > V[:, 1].min()) & (e[:, 1] < V[:, 1].max())).any()
        if ins.all() and not crossing:
            k.poly(V)
        elif ins.any() or crossing:
            P = _clip(self.R, V)
            if len(P) >= 3 and abs(_area(P)) > 1e-4:
                k.poly(P)


_ZL = _TriZone(_D["zones"]["lower"], half=False)
_ZR = _TriZone(np.asarray(_D["zones"]["lower"]) * [-1, 1] + [100, 0], half=False)


@el("027k", "Pale pinwheel checker on the lower body", PA, "panel", role="#e8e8e8", mirror=False, z=1)
def _(k):
    _checker(k)
