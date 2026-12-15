"""Design 103: a cyan-and-navy mandala crowning a navy-to-steel jersey, cyan dry-brush splashes fanning down, a
navy hex-dot halftone that grows toward the hem, and white ladder frames on both sides (reference "esport
template/images/167_909445718523334704.jpg", 2738 x 4096 px). No lettering or marks are on the reference.

Units: x = X * 100/2738, y = Y * 125/4096 (reference px). Measured (scratchpad d103/):
  colours   cyan #01ccfe, navy #010066 (mandala, dots, stripes), white #e6e6e6, steel #336799 (swirls and the
            hem end of the base fade), base top #060a6c (medians of flat areas).
  base      a vertical fade, measured per row from the bare base between the marks: (6,10,108) at y 1230 px
            to steel (51,103,153) at y 3560 px, linear (mid-row check y 2400: G 57 measured, 57 modelled).
            Drawn as 26 equal composite steps: steel rectangles from y_k to the hem, opacity 1/(27-k).
  frame     mirrored about x 1369.0 (vertical bars 422.6-475.5 px and 2262.5-2315.4 px, sub-pixel edges).
            Four white bars, all edges at slope 0.4270 px/px (least squares over 81 columns each, rms < 0.6 px),
            tops at y 1873.70 + 344.446 b + 0.427 x, 133.3 px thick; a navy stripe 58.2 px under each;
            the vertical bar's top continues bar 0's top edge.
  dots      pointy-top hexagons on a staggered lattice fitted to 953 dot components: rows every 47.48 px
            (y = 21.98 + 47.48 j, j = 38..86, nothing above j 38), columns every 124.6 px, even rows at
            x = 28.12 + 124.6 i, odd rows at 91.63 + 124.6 i; size grows linearly by row:
            w = 0.6944 j - 14.78 px, h = 1.0797 j - 25.68 px (area check 0.75 w h = measured to 0.1 %).
  mandala   my own mandala drawn on the reference's layout (not traced): centre on the axis at the top edge
            (circle fits of the inner rings: y -3..4 px half-res), 8 big pointed petals on the axes and the
            diagonals reaching r 832 half-res px (the bottom tip measured 783 + its 45 px navy point), 8 scalloped
            petals between (r 712), 8 inner petals with leaf fans (r 530), and rings at the measured radii
            (15.5, 25.5, 41, 89.5, 98.5, 330, 352, 362 half-res px) with 32 beads, 40 hearts and 16 scroll cups.
            The mandala is round in panel units, not in the reference's px (its 45-degree tips sit at 50.6 units
            from the centre, the bottom tip at 50.8): one mandala px = 0.06104 units both ways. The petals on the
            horizontal are 1.2 times longer and the scalloped petals beside them reach r 820, so the panel sides
            stay covered down to y 27 units as on the reference.
            Every band is an exact distance offset of its petal (even widths). Painted at 3 samples per
            half-res reference px, split into nesting levels (navy, cyan, navy, ...) and written as smoothed outlines.
  textures  my own, seeded (none of the reference's marks are copied):
            splashes  tapered dry-brush slivers with splinter teeth, laid greedily until the cyan cover of every
                      2.5-unit cell matches the reference's measured cover (outside the mandala and frame;
                      24 % overall), directions from the measured stroke orientation field (about 17 degrees
                      either side of vertical, fanning outward from the centre).
            swirls    curved tapered steel brush marks and curls, near-horizontal, 33 % cover (measured 20-43 %).
  verify    render vs reference (800 x 1000, nearest of five colours): white IoU 0.95; navy 0.47 (dots and stripes
            below y 50 units: 0.86); mandala area (cyan or navy, top 41 units) 0.78; the fade's median G per band
            within 4 levels; cyan / steel 0.38 / 0.44 (own textures, cover matched: 28 / 27 % vs 29 / 27 %).
            The smallest dots (rows 38-44, under 0.8 units) are slightly distorted by the 0.1-unit path precision.
"""
import json
import os

import cv2
import numpy as np

from elements import *  # noqa: F401,F403

_RW, _RH = 2738, 4096
_SX, _SY = 100 / _RW, 125 / _RH
_NAVY, _CYAN, _WHITE, _STEEL, _BASE = "#010066", "#01ccfe", "#e6e6e6", "#336799", "#060a6c"
_C103 = [_BASE, _CYAN, _STEEL, _WHITE]


def _u(P):
    P = np.asarray(P, float).reshape(-1, 2)
    return np.c_[P[:, 0] * _SX, P[:, 1] * _SY]


# ───────── the mandala (own drawing; reference half-res px, centre (0, 0)) ─────────

_MS = 3                       # samples per half-res px
_MX0, _MX1, _MY0, _MY1 = -880, 880, -80, 900
_MW, _MH = (_MX1 - _MX0) * _MS, (_MY1 - _MY0) * _MS


def _Mto_img(P):
    P = np.asarray(P, float)
    return np.round(((P - [_MX0, _MY0]) * _MS) * 16).astype(np.int32)


def _Mblank():
    return np.zeros((_MH, _MW), np.uint8)


def _Mfill(m, P, v=255):
    cv2.fillPoly(m, [_Mto_img(P)], v, cv2.LINE_8, shift=4)
    return m


def _Moffset_mask(m, d):
    """grow (d>0) / shrink (d<0) a mask by d half-res px, exactly even (distance transform)."""
    if d == 0:
        return m.copy()
    if d > 0:
        dist = cv2.distanceTransform((m == 0).astype(np.uint8), cv2.DIST_L2, cv2.DIST_MASK_PRECISE)
        return np.where((m > 0) | (dist <= d * _MS), 255, 0).astype(np.uint8)
    dist = cv2.distanceTransform((m > 0).astype(np.uint8), cv2.DIST_L2, cv2.DIST_MASK_PRECISE)
    return np.where(dist > -d * _MS, 255, 0).astype(np.uint8)


def _Mrot(P, th):
    c, s = np.cos(th), np.sin(th)
    P = np.asarray(P, float)
    return np.c_[P[:, 0] * c - P[:, 1] * s, P[:, 0] * s + P[:, 1] * c]


def _Mlocal(u, v, thc):
    """local _Mpetal frame (u outward along the axis at angle thc, v lateral) -> xy"""
    u, v = np.asarray(u, float), np.asarray(v, float)
    return np.c_[u * np.cos(thc) - v * np.sin(thc), u * np.sin(thc) + v * np.cos(thc)]


def _Mbez(p0, c1, c2, p3, n=200):
    t = np.linspace(0, 1, n)[:, None]
    p0, c1, c2, p3 = map(lambda q: np.asarray(q, float), (p0, c1, c2, p3))
    return (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * c1 + 3 * (1 - t) * t * t * c2 + t ** 3 * p3


def _Mpetal(thc, side, n=240):
    """closed _Mpetal from the origin: one side (tip -> base, _Mlocal uv, v>=0) and its mirror."""
    s = _Mbez(*side, n=n)
    L = np.vstack([s, [[0, 0]], s[::-1] * [1, -1]])
    return _Mlocal(L[:, 0], L[:, 1], thc)


def _Mdisc(r, n=720, c=(0, 0)):
    t = np.linspace(0, 2 * np.pi, n, endpoint=False)
    return np.c_[c[0] + r * np.cos(t), c[1] + r * np.sin(t)]



def _Mdrop_shape(u0, w, h):
    """teardrop in _Mlocal uv: round end centred at (u0, 0) radius w, point at u0 + h"""
    t = np.linspace(-np.pi / 2, np.pi / 2, 60)
    roundp = np.c_[u0 - w * np.cos(t), w * np.sin(t)]          # (u0,-w) -> (u0-w,0) -> (u0,w)
    side1 = _Mbez([u0, w], [u0 + h * 0.4, w * 0.98], [u0 + h * 0.8, w * 0.3], [u0 + h, 0], 50)
    side2 = side1[::-1] * [1, -1]
    return np.vstack([roundp, side1[1:], side2[1:-1]])


def _Mplace(L, c, ax):
    """local shape L (u along ax, v across) placed with origin at c"""
    ax = np.asarray(ax, float) / np.linalg.norm(ax)
    perp = np.array([-ax[1], ax[0]])
    return np.asarray(c, float) + np.outer(L[:, 0], ax) + np.outer(L[:, 1], perp)


def _Mpaint(lab, P_or_m, c, th=None):
    m = P_or_m if isinstance(P_or_m, np.ndarray) and P_or_m.ndim == 2 and P_or_m.shape == lab.shape else _Mfill(_Mblank(), P_or_m if th is None else _Mrot(P_or_m, th))
    lab[m > 0] = c
    return m


def _Mbanded(lab, shape, bands):
    """shape mask, bands [(d, colour)]: _Mpaint the shape shrunk by each d, in order"""
    for d, c in bands:
        lab[_Moffset_mask(shape, -d) > 0] = c


def _Mside_curve(side, n=2000):
    return _Mbez(*side, n=n)


def _Mbuild(P):
    deg = np.pi / 180
    TH = [k * 45 * deg for k in range(8)]
    SEAM = [(22.5 + k * 45) * deg for k in range(8)]
    lab = np.zeros((_MH, _MW), np.uint8)
    # small petals at the seams
    for th in SEAM:
        # the scalloped petals next to the horizontal reach further (the reference's side lobes)
        Q = dict(P)
        if abs(np.cos(th)) > 0.8:
            Q.update(sp_r1=P["sp_r1_side"], cr_r=P["cr_r_side"])
        sp = _Mfill(_Mblank(), _Msmall_petal(th, Q))
        _Mbanded(lab, sp, Q["sp_bands"])
        _Mcres(lab, th, Q)
    # big petals
    for th in TH:
        Q = dict(P)
        if abs(np.cos(th)) > 0.9:
            # the petals on the horizontal run off the panel's sides: drawn 1.2 times longer so the side edges
            # stay covered down to y 27 units, as on the reference
            Q["big"] = [[q[0] * 1.2, q[1] * 1.2] for q in P["big"]]
        one = _Mfill(_Mblank(), _Mpetal(th, Q["big"]))
        _Mbanded(lab, one, P["big_bands"])
        _Mdrops(lab, th, Q, one)
        # three teardrops on the petal's axis, in its navy point
        for u in P["axis_drops"]:
            u = u * (1.2 if abs(np.cos(th)) > 0.9 else 1.0)
            _Mpaint(lab, _Mdrop_shape(u, P["drop_w"] * 1.3, P["drop_h"] * 0.9), 1, th)
    # inner petals with fans
    for th in TH:
        _MlayerA(lab, th, P)
    for th in SEAM:
        _Mchain(lab, th, P)
    _Mcore_rings(lab, P)
    return lab


def _Msmall_petal(th, P):
    r0, r1, half, ns = P["sp_r0"], P["sp_r1"], P["sp_half"] * np.pi / 180, P["sp_n"]
    def rim(phi):
        u = np.abs(phi) / half
        return r0 + (r1 - r0) * np.clip(1 - u ** 2, 0, 1) ** 0.5
    a = np.linspace(-half, half, ns + 1)
    pts = [[0.0, 0.0]]
    for i in range(ns):
        p0, p1 = a[i], a[i + 1]
        A = np.array([rim(p0) * np.cos(p0), rim(p0) * np.sin(p0)])
        Bq = np.array([rim(p1) * np.cos(p1), rim(p1) * np.sin(p1)])
        mid = (A + Bq) / 2
        ch = Bq - A
        nrm = np.array([ch[1], -ch[0]]) / np.linalg.norm(ch)
        if nrm @ mid < 0:
            nrm = -nrm
        # circular arc through A and Bq with sagitta h
        c = np.linalg.norm(ch) / 2
        h = P["sp_bulge"] * 2 * c
        R = (c * c + h * h) / (2 * h)
        cen = mid - nrm * (R - h)
        a0 = np.arctan2(*(A - cen)[::-1]); a1 = np.arctan2(*(Bq - cen)[::-1])
        if a1 < a0:
            a1 += 2 * np.pi
        if a1 - a0 > np.pi * 1.999:
            a1 -= 2 * np.pi
        # choose the arc that passes the outer side
        t = np.linspace(a0, a1, 50)
        arc = cen + np.c_[np.cos(t), np.sin(t)] * R
        if (arc[25] - mid) @ nrm < 0:
            t = np.linspace(a0, a1 - 2 * np.pi, 50)
            arc = cen + np.c_[np.cos(t), np.sin(t)] * R
        pts += arc.tolist()
    return _Mrot(np.array(pts), th)


def _Mcres(lab, th, P):
    rc, R1 = P["cr_r"], P["cr_R"]
    R2, dd = R1 * 0.8, R1 * 0.45
    m1 = _Mfill(_Mblank(), _Mrot(_Mdisc(R1, 240, (rc, 0)), th))
    m2 = _Mfill(_Mblank(), _Mrot(_Mdisc(R2, 240, (rc - dd, 0)), th))
    lab[(m1 > 0) & (m2 == 0)] = 2
    _Mpaint(lab, _Mdrop_shape(rc - R1 - 14, 8, 26)[:, ::1] * [-1, 1] + [2 * (rc - R1 - 14), 0], 2, th)


def _Mdrops(lab, th, P, one):
    """cyan teardrops in the navy band of a big _Mpetal, along both sides, pointing to the _Mpetal edge"""
    d_out, d_in = P["drop_band"]
    band = (_Moffset_mask(one, -d_out) > 0) & (_Moffset_mask(one, -d_in) == 0)
    side = _Mside_curve(P["big"])
    tg = np.gradient(side, axis=0)
    nrm = np.c_[tg[:, 1], -tg[:, 0]]
    nrm /= np.linalg.norm(nrm, axis=1)[:, None]
    if (nrm[len(nrm) // 2] @ np.array([0, -1])) < 0:
        nrm = -nrm                       # inward = toward the axis (v decreasing)
    mid = side + nrm * (d_out + d_in) / 2
    arc = np.r_[0, np.cumsum(np.hypot(*np.diff(mid, axis=0).T))]
    m = _Mblank()
    w, h = P["drop_w"], P["drop_h"]
    for sgn in (1, -1):
        s = P["drop_start"]
        while s < arc[-1] - P["drop_end"]:
            i = np.searchsorted(arc, s)
            if mid[i][1] < P["drop_clear"]:
                s += P["drop_step"]
                continue
            c = mid[i] * [1, sgn]
            ax = -nrm[i] * [1, sgn]      # toward the edge
            L = _Mdrop_shape(-h * 0.45, w, h)
            Q = _Mplace(L, c, ax)
            _Mfill(m, _Mlocal(Q[:, 0], Q[:, 1], th))
            s += P["drop_step"]
    lab[(m > 0) & band] = 1


def _MlayerA(lab, th, P):
    one = _Mfill(_Mblank(), _Mpetal(th, P["A"]))
    _Mbanded(lab, one, P["A_bands"])
    for ang, ln, w in P["fan"]:
        for sgn in ((1,) if ang == 0 else (1, -1)):
            a = ang * sgn * np.pi / 180
            d = np.array([np.cos(a), np.sin(a)])
            root = np.array([P["fan_r"], 0.0])
            L = _Mdrop_shape(ln - w, w, -(ln - w))      # round end outward at ln, point at the root
            L = _Mdrop_shape(0, w, ln - w)
            L[:, 0] = (ln - w) - L[:, 0] + P["fan_gap"]  # point near the root, round end outward
            Q = _Mplace(L, root, d)
            _Mpaint(lab, _Mlocal(Q[:, 0], Q[:, 1], th), 2)
    _Mpaint(lab, _Mdisc(P["fan_dot"], 60, (P["fan_r"] - P["fan_dot"] - 8, 0)), 2, th)


def _Mchain(lab, th, P):
    w = P["ch_w"]
    _Mpaint(lab, np.array([[P["ch_r"], -w / 2], [P["ch_end"], -w / 2], [P["ch_end"], w / 2], [P["ch_r"], w / 2]]), 2, th)
    _Mpaint(lab, _Mdisc(P["ch_ring"], 90, (P["ch_ringr"], 0)), 2, th)
    _Mpaint(lab, _Mdisc(P["ch_ring"] * 0.5, 90, (P["ch_ringr"], 0)), 1, th)


def _Mcore_rings(lab, P):
    for r, c in P["rings"]:                 # largest first
        _Mpaint(lab, _Mdisc(r, 1440), c)
    n, r0, r1, wf = P["beads"]
    for i in range(n):
        _Mpaint(lab, _Mbead(r0, r1, wf * 2 * np.pi * (r0 + r1) / 2 / n), 2, (i + 0.5) * 2 * np.pi / n)
    n, r0, r1, wf = P["hearts"]
    for i in range(n):
        th = i * 2 * np.pi / n
        for Q in _Mheart(r0, r1, wf * 2 * np.pi * (r0 + r1) / 2 / n):
            _Mpaint(lab, Q, 2, th)
    n, r0, r1 = P["scroll"]
    for i in range(n):
        _Mcup(lab, (i + 0.5) * 2 * np.pi / n, r0, r1, 2 * np.pi * (r0 + r1) / 2 / n * P["cup_w"], P)


def _Mbead(r0, r1, w):
    t = np.linspace(np.pi / 2, -np.pi / 2, 50)
    rr = w / 2
    rnd = np.c_[r1 - rr + rr * np.cos(t), rr * np.sin(t)]
    return np.vstack([[[r0, -rr * 0.85]], rnd[::-1], [[r0, rr * 0.85]]])


def _Mheart(r0, r1, w):
    q = w / 4
    lobes = [_Mdisc(q * 1.05, 60, (r0 + q * 1.05, q * 0.95)), _Mdisc(q * 1.05, 60, (r0 + q * 1.05, -q * 0.95))]
    tri = _Mbez([r0 + q * 1.05, 2 * q], [r0 + (r1 - r0) * 0.55, 1.9 * q], [r1 - (r1 - r0) * 0.2, 0.4 * q], [r1, 0], 50)
    body = np.vstack([[[r0 + q * 1.05, 0]], tri, tri[::-1][1:] * [1, -1]])
    return lobes + [body]


def _Mcup(lab, th, r0, r1, w, P):
    o = _Mbez([r0, w * 0.5], [r0 + (r1 - r0) * 0.75, w * 0.56], [r1, w * 0.3], [r1, 0], 80)
    _Mpaint(lab, np.vstack([o, o[::-1][1:-1] * [1, -1]]), 2, th)
    li = P["cup_line"]
    ri = r1 - li
    i_ = _Mbez([r0, w * 0.5 - li], [r0 + (ri - r0) * 0.75, w * 0.56 - li], [ri, w * 0.3 - li * 0.7], [ri, 0], 80)
    _Mpaint(lab, np.vstack([i_, i_[::-1][1:-1] * [1, -1]]), 1, th)
    _Mpaint(lab, _Mdrop_shape(r0 + (r1 - r0) * 0.3, w * 0.13, (r1 - r0) * 0.4), 2, th)

_MP = dict(
    big=[[832, 0], [745, 55], [575, 255], [395, 164]],
    sp_r0=470, sp_r1=712, sp_r1_side=820, cr_r_side=700, sp_half=21, sp_n=3, sp_bulge=0.28,
    sp_bands=[(0, 2), (22, 1), (34, 2), (46, 1)],
    big_bands=[(0, 2), (22, 1), (34, 2), (46, 1), (76, 2), (190, 1)],
    drop_band=(76, 150), drop_step=30, drop_start=40, drop_end=60, drop_w=8, drop_h=46, drop_clear=22,
    axis_drops=[610, 680],
    cr_r=610, cr_R=30,
    A=[[530, 0], [495, 70], [430, 165], [340, 141]], A_bands=[(0, 2), (24, 1)],
    fan=[(0, 95, 10), (18, 88, 9), (36, 76, 8), (54, 60, 7)], fan_r=392, fan_dot=7, fan_gap=12,
    ch_r=360, ch_end=470, ch_ring=15, ch_ringr=410, ch_w=7,
    rings=[(362, 1), (352, 2), (330, 1), (98.5, 2), (89.5, 1), (41, 2), (25.5, 1), (15.5, 2)],
    beads=(32, 110, 134, 0.75),
    hearts=(40, 178, 215, 0.95),
    scroll=(16, 232, 326), cup_w=0.92, cup_line=14,
)

_CACHE = {}


def _smooth_ring(C, sigma):
    from scipy.ndimage import gaussian_filter1d
    return np.c_[gaussian_filter1d(C[:, 0], sigma, mode="wrap"), gaussian_filter1d(C[:, 1], sigma, mode="wrap")]


def _mandala_levels():
    """Nesting levels of the painted mandala: [navy silhouette, cyan, navy, cyan, ...], each a list of
    outlines in panel units (filled, no holes; each level is drawn over the one before)."""
    if "lv" in _CACHE:
        return _CACHE["lv"]
    lab = _Mbuild(_MP)
    M = (lab > 0).astype(np.uint8)
    C = (lab == 1).astype(np.uint8)

    def conv(c):
        P = c[:, 0, :].astype(float)
        P = _smooth_ring(P, 1.2)
        half = P / _MS + [_MX0, _MY0]
        # the mandala is round in panel units (its 45-degree tips sit at the same unit radius as the bottom
        # tip, 50.6 vs 50.8): one mandala px = 2 reference px down = 0.06104 units both ways
        U = np.c_[50 + half[:, 0] * 2 * _SY, half[:, 1] * 2 * _SY]
        # keep every 2nd sample (0.05 units apart); the writer fits curves through them
        return U[::2]

    levels = [[conv(c) for c in cv2.findContours(M, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)[0] if len(c) > 12]]
    cs, hier = cv2.findContours(C, cv2.RETR_TREE, cv2.CHAIN_APPROX_NONE)
    hier = hier[0]
    for i, c in enumerate(cs):
        if len(c) < 12 or cv2.contourArea(c) < 20:
            continue
        d, p = 0, hier[i][3]
        while p >= 0:
            d += 1
            p = hier[p][3]
        while len(levels) <= d + 1:
            levels.append([])
        levels[d + 1].append(conv(c))
    _CACHE["lv"] = levels
    return levels


def _mlevel(i):
    def draw(k):
        for P in _mandala_levels()[i]:
            k.poly(P)
    return draw


# ───────── base fade ─────────
_FA, _FB, _NF = 1230.0, 3560.0, 26


def _fade(kk):
    """step kk (1.._NF): steel from y_k to the hem at opacity 1/(_NF + 1 - kk): composite kk/_NF below y_k"""
    y = (_FA + (_FB - _FA) * (kk - 0.5) / _NF) * _SY

    def draw(k):
        k.poly([[-1, y], [101, y], [101, 126], [-1, 126]])
    return draw


# ───────── the frame (left half; mirrored) ─────────
_SL, _T0, _PER, _TH, _NV = 0.4270, 1873.70, 344.446, 133.3, 58.2
_XL, _XR = 422.63, 475.51


def _bar(b, d0, d1, x1):
    t = _T0 + _PER * b
    return _u([[-40, t - 40 * _SL + d0], [x1, t + x1 * _SL + d0], [x1, t + x1 * _SL + d1], [-40, t - 40 * _SL + d1]])


# ───────── hex dots ─────────

def _dots(k):
    for j in range(38, 87):
        y = 21.98 + 47.48 * j
        w, h = 0.6944 * j - 14.78, 1.0797 * j - 25.68
        x0 = 28.12 if j % 2 == 0 else 91.63
        for i in range(-1, 24):
            x = x0 + 124.6 * i
            if x < -w or x > _RW + w:
                continue
            V = [[x, y - h / 2], [x + w / 2, y - h / 4], [x + w / 2, y + h / 4], [x, y + h / 2], [x - w / 2, y + h / 4], [x - w / 2, y - h / 4]]
            k.poly(_u(V))


# ───────── splashes (own, seeded; fitted to the measured cover map) ─────────
_DATA = os.path.join(os.path.dirname(os.path.abspath(__file__)), "ref_data")


def _stroke(rng, c, ang, L, w):
    """a tapered dry-brush sliver (reference px): centre c, direction ang (deg, y down), length L, width w,
    with small splinter teeth along both edges pointing along the stroke."""
    d = np.array([np.cos(np.radians(ang)), np.sin(np.radians(ang))])
    n = np.array([-d[1], d[0]])
    bend = rng.uniform(-0.04, 0.04) * L
    t = np.linspace(0, 1, 14)
    head = rng.uniform(0.15, 0.4)
    prof = np.where(t < head, (t / head) ** 0.6, ((1 - t) / (1 - head)) ** 0.9)
    C = c + np.outer((t - 0.5) * L, d) + np.outer(bend * np.sin(np.pi * t), n)
    sides = []
    for sgn in (1, -1):
        E = []
        for i in range(len(t)):
            p = C[i] + sgn * n * w / 2 * prof[i] * rng.uniform(0.85, 1.0)
            E.append(p)
            if 0 < i < len(t) - 1 and rng.random() < 0.12:
                tl = rng.uniform(0.3, 1.0) * w * 0.5 + 6
                E.append(p + d * tl * 1.6 + sgn * n * tl * 0.35)
                E.append(C[i] + sgn * n * w / 2 * prof[i] * 0.8 + d * 4)
        sides.append(np.array(E))
    return np.vstack([sides[0], sides[1][::-1]])


def _splash_polys():
    if "sp" in _CACHE:
        return _CACHE["sp"]
    with open(os.path.join(_DATA, "d103.json")) as f:
        D = json.load(f)
    cov = np.array([[0.25 if v is None else v for v in r] for r in D["splash_cover"]], float)  # 50 x 40 cells, 68.45 x 81.92 px
    ny, nx = cov.shape
    cw, ch = _RW / nx, _RH / ny
    f = 8                                          # coverage raster: 1/8 px
    R = np.zeros((_RH // f, _RW // f), np.uint8)

    def cells(img):
        return cv2.resize(img.astype(np.float32), (nx, ny), interpolation=cv2.INTER_AREA)
    rng = np.random.default_rng(103)
    polys = []
    err = ((cells(R) - cov) ** 2).sum()
    for it in range(4000):
        cur = cells(R)
        deficit = np.clip(cov - cur, 0, None) ** 2
        if deficit.sum() < 1e-3:
            break
        p = (deficit / deficit.sum()).ravel()
        idx = rng.choice(len(p), p=p)
        cy_, cx_ = divmod(idx, nx)
        c = np.array([(cx_ + rng.random()) * cw, (cy_ + rng.random()) * ch])
        ang = 90 + 17 * np.tanh((1369 - c[0]) / 150) + rng.normal(0, 3)
        L = rng.uniform(400, 1000)
        w = rng.choice([rng.uniform(10, 28), rng.uniform(30, 120)], p=[0.45, 0.55])
        P = _stroke(rng, c, ang, L, w)
        T = R.copy()
        cv2.fillPoly(T, [np.round(P / f * 16).astype(np.int32)], 1, cv2.LINE_8, shift=4)
        e2 = ((cells(T) - cov) ** 2).sum()
        if e2 < err:
            R, err = T, e2
            polys.append(P)
    _CACHE["sp"] = polys
    return polys


# ───────── swirls (own, seeded stripe field) ─────────

def _swirl_marks():
    """Curved tapered brush marks (panel units), seeded: mostly near-horizontal sweeps (angle sd 22 degrees) with
    a bend, about one in six a curl (an arc of 200-300 degrees), laid until they cover 33 % of the body below
    the mandala (the reference's swirl cover, 20-43 % per band)."""
    if "sw" in _CACHE:
        return _CACHE["sw"]
    rng = np.random.default_rng(1031)
    f = 8                                        # coverage raster, px per unit
    R = np.zeros((126 * f, 101 * f), np.uint8)
    out = []
    while R[30 * f:].mean() < 0.33 * 1 and len(out) < 2000:
        c = np.array([rng.uniform(-3, 103), rng.uniform(20, 128)])
        w = rng.uniform(0.7, 2.6)
        t = np.linspace(0, 1, 22)
        if rng.random() < 0.17:
            r0 = rng.uniform(1.6, 4.0)
            sweep = np.radians(rng.uniform(200, 300)) * rng.choice([-1, 1])
            a0 = rng.uniform(0, 2 * np.pi)
            rr = r0 * (1 - 0.35 * t)
            C = c + np.c_[rr * np.cos(a0 + sweep * t), rr * np.sin(a0 + sweep * t)]
            w *= 0.7
        else:
            L = rng.uniform(7, 18)
            ang = np.radians(rng.normal(-8, 22))
            d = np.array([np.cos(ang), np.sin(ang)])
            n = np.array([-d[1], d[0]])
            bend = rng.uniform(-0.25, 0.25) * L
            C = c + np.outer((t - 0.5) * L, d) + np.outer(bend * (np.sin(np.pi * t) - 0.5), n)
        pk = rng.uniform(0.25, 0.6)
        prof = np.where(t < pk, np.sin(np.pi / 2 * t / pk), np.cos(np.pi / 2 * (t - pk) / (1 - pk))).clip(0, 1) ** 0.8
        sh = rng.uniform(-0.3, 0.3)
        lw, rw = w / 2 * prof * (1 + sh), w / 2 * prof * (1 - sh)
        tg = np.gradient(C, axis=0)
        N = np.c_[-tg[:, 1], tg[:, 0]] / (np.linalg.norm(tg, axis=1)[:, None] + 1e-9)
        P = np.vstack([C + N * lw[:, None], (C - N * rw[:, None])[::-1]])
        out.append(P)
        cv2.fillPoly(R, [np.round(P * f * 16).astype(np.int32)], 1, cv2.LINE_8, shift=4)
    _CACHE["sw"] = out
    return out


def _swirls(k):
    for P in _swirl_marks():
        k.poly(P)


def _cover(m):
    gy, gx = np.gradient(m)
    return np.clip(0.5 + m / (np.hypot(gx, gy) + 1e-9), 0, 1)


# ───────── pieces ─────────

@el(103, "Cyan mandala over navy halftone splashes", MA, "panel", colors=_C103, texture=["none", 0, 0], role="a", z=51, mirror=False)
def _(k):
    _mlevel(1)(k)


@el("103m", "Mandala navy silhouette", MA, "panel", role=_NAVY, z=50, mirror=False)
def _(k):
    _mlevel(0)(k)


for _i in range(2, len(_mandala_levels())):
    el(f"103m{_i}", f"Mandala level {_i}", MA, "panel", role=(_NAVY if _i % 2 == 0 else "a"), z=50 + _i, mirror=False)(_mlevel(_i))

for _kk in range(1, _NF + 1):
    el(f"103f{_kk:02d}", f"Steel fade step {_kk}", PA, "panel", role="b", z=_kk, mirror=False, opacity=round(1 / (_NF + 1 - _kk), 4))(_fade(_kk))


@el("103s", "Steel swirls", BL, "panel", role="b", z=40, mirror=False)
def _(k):
    _swirls(k)


@el("103c", "Cyan dry-brush splashes", BL, "panel", role="a", z=41, mirror=False)
def _(k):
    for P in _splash_polys():
        k.poly(_u(P))


@el("103d", "Navy hex halftone", HU, "panel", role=_NAVY, z=42, mirror=False)
def _(k):
    _dots(k)


@el("103n", "Navy stripes under the frame bars", PA, "panel", role=_NAVY, z=43, mirror=True)
def _(k):
    for b in range(4):
        k.poly(_bar(b, _TH, _TH + _NV, _XL))


@el("103w", "White ladder frame", PA, "panel", role="l", z=44, mirror=True)
def _(k):
    for b in range(4):
        k.poly(_bar(b, 0, _TH, _XL + 5))
    t0 = _T0
    k.poly(_u([[_XL, t0 + _XL * _SL], [_XR, t0 + _XR * _SL], [_XR, _RH + 60], [_XL, _RH + 60]]))
