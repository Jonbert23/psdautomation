"""The collars of the owner's guide (ONIC 12 collars v23), measured in its close-ups and built with the parts in neck.py.

Measures are close-up pixels (880 x 630): [distance from the middle, row], the left and right side averaged, listed from
the front end upward. `q` is a band's top (inner) edge, `e` its outer edge, the seam on the shirt. Every line goes through
a smoothing fit, every band has one width unless the photo tapers it, and left is the mirror image of right.
"""
import numpy as np
from scipy.interpolate import CubicSpline, PchipInterpolator, RegularGridInterpolator
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
import neck as K
from neck import AX, even, smooth, unit

LEVEL, TAPE = .7205, .0092                     # the neck tape: its lower edge, its height
TOP = [(184, 160), (176, 166.5), (168, 173), (162, 177), (156, 179.5)]          # where every flat band turns over the shoulder (row, distance)


def arc(P): return np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]
def at(l, P, g): return np.stack([np.interp(g, l, P[:, k]) for k in range(P.shape[1])], -1)
def dense(P, step=.5): l = arc(P); return at(l, P, np.linspace(0, l[-1], max(8, int(l[-1] / step))))


def line(points, sig=0., step=.5):
    """A line through measured points [distance, row]; sig smooths it (px), its ends stay."""
    P = dense(np.array(points, float), step)
    if sig: k = int(sig / step); n = min(len(P) - 1, k * 4); G = gaussian_filter1d(np.r_[2 * P[0] - P[n:0:-1], P, 2 * P[-1] - P[-2:-n - 2:-1]], k, axis=0); P = G[n:n + len(P)]
    return P


def curve(rows, off, top, bottom, name=""):
    """Top edge of a V: distance by row, bending one way only, from row `bottom` up to row `top`."""
    f = K.fair(np.array(rows, float), np.array(off, float)); print(f"   {name}top edge: fitted line at most {np.abs(f(np.array(rows, float)) - off).max():.1f} px from the photo"); r = np.linspace(bottom, top, 900); return dense(np.c_[f(r), r])


def offset(q, w):
    """The line w px outside q (down and out)."""
    t = unit(np.gradient(q, axis=0)); n = np.c_[-t[:, 1], t[:, 0]]; n *= np.sign(n[len(n) // 2, 1]); return q + n * np.broadcast_to(w, len(q))[:, None]


def mitred(q, w):
    """Two arms that meet in the middle on a straight seam. q runs on past the middle. Returns matched q, e and how far
    the ribs lean: they stay square to the band up to the seam."""
    e = offset(q, w); l = arc(q); a = np.interp(0, q[:, 0], l); b = np.interp(0, e[:, 0], l); g = np.linspace(a, l[-1], 1100); u = g - (a - b) * (1 - smooth((g - a) / 90)) ** 1.0; return at(l, q, g), at(l, e, u), u - g


def cut(q, w, seam):
    """An arm of width w that ends on the seam line (distance, row: row as a function of distance)."""
    e = offset(q, w); h = np.linspace(0, 1, 500); px = q[:, None] + (e - q)[:, None] * h[None, :, None]; over = px[..., 1] >= np.interp(px[..., 0], seam[:, 0], seam[:, 1]); k = np.where(over.any(1), h[np.argmax(over, 1)], 1.); return q, q + (e - q) * np.maximum(k, .02)[:, None], np.zeros(len(q))


class Neck:
    """What every collar needs: the cloth, the crew's ring, the photo's camera, and lists for the finished parts."""
    def __init__(s, m, mid=437., top=109.5, view=None):
        s.cloth = m["cloth"]; s.ring = m["ring"]; s.V = view or K.View(s.ring, 437., top, 180.); s.mid = s.V.mid; Z = K.extend(s.cloth, s.ring); s.z = lambda xy: Z(xy / .05); s.top = top; s.C, s.acc, s.metal, s.white, s.seam = [], [], [], [], []; s.extra = []
    def scr(s, a, sign): return np.c_[s.mid + sign * a[:, 0], a[:, 1]]

    def back(s, want, wide=1.):
        """The crew's ring behind the shoulders, its top at the photo's height."""
        k = s.ring["az"] >= 110; T = s.ring["top"][k].copy(); T = (T - [0, 0, AX]) * [wide, 1, wide] + [0, 0, AX]; S = s.ring["seam"][k]; p = s.V.px(T)
        for _ in range(4): p = s.V.px(T); T[:, 1] += gaussian_filter1d((p[:, 1] - np.interp(np.abs(p[:, 0] - s.V.mid), *want)) * s.V.k * 1.45, 1, mode="nearest")
        return T, s.cloth.drop(S + unit((S - [0, 0, AX]) * [1, 0, 1]) * .0022)[0]

    def arm(s, q, e, lean, sign, want=None, wide=1., free=10., deg=3, middle=False, goal=.0205, seen=207., given=None, width=None):
        """One half of the collar, front end to the middle of the back: top edge T, seam O, the cloth's normal, metres along it."""
        V, cloth = s.V, s.cloth; T_, S_ = s.back(want or ([0, 135, 150, 165, 176], np.array([0, 0, 1.5, 5.5, 13.5]) + s.top), wide); T_, S_ = (T_, S_) if given is None else given[2:]; g = arc(q); N = 420; gi = np.linspace(0, g[-1], N); q, e, lean = at(g, q, gi), at(g, e, gi), np.interp(gi, g, lean); z = s.z
        T = V.on(s.scr(q, sign), z) if given is None else None
        if given is not None: T, O = (Y * [sign, 1, 1] for Y in given[:2])
        else:                     # its depth is one plain curve: no waves from above or from behind
            x = gi / gi[-1]; A = np.stack([x ** i for i in ((0, 2, 3, 4) if middle else range(deg + 1))], 1); c = np.linalg.lstsq(A, T[:, 2], rcond=None)[0]; zed = A @ c; T = V.on(s.scr(q, sign), lambda xy: zed)
        if given is None: O = V.on(s.scr(e, sign), cloth.front_z)
        ok = q[:, 1] > seen if given is None else np.ones(N, bool)
        R, Q = T_ * [sign, 1, 1], S_ * [sign, 1, 1]; f = np.arange(0, N - 4, 7); fo = f[ok[f]]; lt = arc(T); P, U = np.r_[T[f], R], np.r_[O[fo], Q]; kt = np.r_[lt[f], lt[f[-1]] + arc(np.r_[T[f[-1:]], R])[1:]]; ko = np.r_[kt[:len(fo)], kt[len(f):]]; join = ko[len(fo) - 1]
        mir = lambda Y: np.r_[Y, Y[-2:-6:-1] * [-1, 1, 1]]; km, kq = (np.r_[k, 2 * k[-1] - k[-2:-6:-1]] for k in (kt, ko)); n = int(round(kt[-1] / .0006)); d = np.linspace(0, kt[-1], n); T2 = CubicSpline(km, mir(P))(d); O2 = CubicSpline(kq, mir(U))(d); a = d <= join; O2[a] = np.stack([np.interp(d[a], lt, O[:, k]) for k in range(3)], -1)
        keep = lambda Y, sig, k: Y * (1 - k) + s.sym(Y, sig, middle) * k; free_ = free * V.k * 1.45; far = smooth((d - free_) / .012)[:, None]; T2 = s.sym(T2, 10, middle); O2 = keep(s.sym(O2, 2, middle), 12, far); W = np.linalg.norm(T2 - O2, axis=1); w0 = np.median(W[np.searchsorted(d, join) - 40:np.searchsorted(d, join) - 10]); aim = w0 + (goal - w0) * smooth((d - join - .01) / .06) if given is None else gaussian_filter1d(W, 30, mode="nearest"); k = smooth((d - join + .018) / .018)[:, None]
        for _ in range(10):
            O2 = O2 * (1 - k) + even(O2, 14) * k; p, nn = cloth.drop(O2); c = unit(O2 - T2); c = unit(c - nn * (c * nn).sum(1, keepdims=True)); W = np.linalg.norm(T2 - O2, axis=1); O2 = p * k + O2 * (1 - k) + c * (k[:, 0] * (aim - W))[:, None]
        if width is not None:                   # a given width along the whole arm
            for _ in range(6): w = np.interp(d, lt, width(gi)) ; c = unit(O2 - T2); O2 = s.sym(T2 + c * w[:, None], 6, middle) * (1 - k) + O2 * k; p, _n = cloth.drop(O2); O2 = p * (1 - k) + O2 * k
        O2 = keep(O2, 10, far); p, nn = cloth.drop(O2); O = keep(p, 12, far) * far + O2 * (1 - far); nn = unit(s.sym(nn, 10, middle, True)); W = np.linalg.norm(T2 - O, axis=1); m = d > free_ + .004; print(f"   {'right' if sign > 0 else 'left'}: width {W[m].min() * 1e3:.1f} to {W[m].max() * 1e3:.1f} mm")
        return dict(T=T2, O=O, n=nn, s=d, sign=sign, lean=np.interp(d, lt, lean) * (d <= join) * V.k * 1.45, W=W, join=join, px=np.stack([np.interp(d, lt, q[:, k], right=np.nan) for k in (0, 1)], 1))

    def sym(s, Y, sig, middle, vec=False):
        """Smooths along the collar; a collar that runs through the middle of the front is mirrored there, others keep their end."""
        if not middle: return even(Y, sig, 1) if vec else even(Y, sig)
        m = [-1, 1, 1]; n = sig * 4; G = gaussian_filter1d(np.r_[Y[n:0:-1] * m, Y, Y[-2:-n - 2:-1] * m], sig, axis=0); return G[n:n + len(Y)]

    def rib(s, a, lift=0., low=.0030, tape=True, stitch=True, cap=.6, line_=0., mesh=None, groove=False, seam=True, thick=.0017, deep=.0044, from_=0., tuck=.0022, back=True, tuck_=False, tip=False, slim=False, fold=.0017):
        """The folded rib band on an arm. Inside it ends level round the back, where the neck tape covers its edge."""
        T, O, n, d, sign = a["T"], a["O"], a["n"], a["s"], a["sign"]; c = unit(O - T); c = unit(c - n * (c * n).sum(1, keepdims=True)); rear = smooth((.012 - T[:, 2]) / .03) * back; lo = np.broadcast_to(low, len(d)) * (smooth(d / .012) if tip else 1) * (1 - rear) + rear * np.clip((O[:, 1] - LEVEL) / np.maximum(-c[:, 1], .3), .003, .024); lo = even(np.c_[lo * 0, lo, lo], 8)[:, 1]; lf = np.broadcast_to(lift, len(d)).copy()
        if tip: thick = thick * (.22 + .78 * smooth(d / tip))          # thins out to a clean point
        if groove: lf = lf - .0007 * (1 - smooth(d / .0011))
        kw = dict(thick=thick, deep=deep, fold=fold, flat=.05, cap=cap, slim=slim, hem=np.minimum(.003, a["W"] * .35)); P, o, ln = K.band(s.cloth, O, T, n, d, lo - .0065 * rear, lf, sign, **kw)
        if groove or a.get("middle"): w = (1 - smooth(d / .004))[None, :]; P[..., 0] -= P[:, :1, 0] * w
        M = s.C if mesh is None else mesh; u = np.r_[0, np.cumsum(np.diff(d) * smooth((a["W"][1:] - .005) / .006))] if a["W"][d > .02].min() < .004 or tuck_ else d; M.append(loft(P, u, a["lean"], sign, a.get("middle"), groove)); a.update(P=P, o=o, line=ln, lift=lf, low=lo)
        if tape: Q = K.band(s.cloth, O, T, n, d, lo + .005 * rear, lf, sign, **kw)[0]; a["Q"] = Q; s.C += K.tape(Q - o * a.get("shift", 0.), o, d, T[:, 2] < -.008, LEVEL, TAPE, sign, (7,) if a.get("shift") else (2, 7), .0001 if a.get("shift") else .0003)
        if stitch: k = (d > stitch if stitch is not True else d >= 0) & (a["W"] > .012); h = O + unit(T - O) * .0036 + o * np.broadcast_to(thick + lf, len(d))[:, None]; s.C.append(K.dashes(h[k], o[k]))
        if seam: k = d >= from_; s.seam.append(np.c_[O[k], (lo - np.broadcast_to(line_, len(d)))[k], np.broadcast_to(tuck, len(d))[k]])
        return a

    def closed(s):
        """The seam all the way round, from the two halves."""
        half = [np.concatenate([p for p in s.seam if (p[len(p) // 2, 0] > 0) == side]) for side in (True, False)]; return np.r_[half[0][::-1], half[1][1:]]


def loft(P, d, lean, sign, middle=False, groove=False):
    """A band's skin. The ribs follow `lean` across it; in the middle of front and back the light runs on without a break."""
    m, n = P.shape[:2]; v = np.r_[np.zeros((1, n)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), axis=0)]; W = np.maximum(v[18], 1e-6); a = np.clip(1 - v / W, 0, 1); V, F = K.skin(P, d, -sign); k = m * n; V[:k, 6] = (d + lean * a).ravel(); i = np.arange(k).reshape(m, n)
    ends = [i[:, -1]] + ([i[:, 0]] if middle else [])
    for e in ends: V[e, 3] = 0; V[e, 3:6] = unit(V[e, 3:6])
    if middle: F = F[(F < k).all(1)]
    return V, F


def near_edge(L, h, step):
    """Places along a length L, close together in the last h at both ends (for rounded edges)."""
    r = h * (1 - np.cos(np.linspace(0, np.pi / 2, 5))); n = max(2, int((L - 2 * h) / step)); return np.r_[r, np.linspace(h, L - h, n + 1)[1:-1], L - r[::-1]]


def sheet(C, th, d=None, out=None, open_=(0, 0, 0, 0), plain=False):
    """A piece of cloth of thickness th about the surface C (rows x sections x 3), its edges rounded. open_: edges
    (first row, last row, first section, last section) that run on into something else and stay flat."""
    m, n = C.shape[:2]; r = np.r_[np.zeros((1, n)), np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=2), axis=0)]; c = np.c_[np.zeros(m), np.cumsum(np.linalg.norm(np.diff(C, axis=1), axis=2), axis=1)]; h = th / 2; e = np.full((m, n), 1.)
    for x, o in zip((r, r[-1:] - r, c, c[:, -1:] - c), open_): e = np.minimum(e, 1. if o else x)
    w = h * np.sqrt(np.clip(1 - (1 - np.clip(e / h, 0, 1)) ** 2, 0, 1)); N = unit(np.cross(np.gradient(C, axis=0), np.gradient(C, axis=1)))
    if out is not None and (N * out).sum() < 0: N = -N; flip = True
    else: flip = False
    i = np.arange(m * n).reshape(m, n); A, B, D, E = i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel(); F = np.r_[np.c_[A, B, D], np.c_[A, D, E]]; F = F[:, ::-1] if flip else F; X = np.r_[(C + N * w[..., None]).reshape(-1, 3), (C - N * w[..., None]).reshape(-1, 3)]; F = np.r_[F, F[:, ::-1] + m * n]; uv = np.full((m * n, 2), .5) if plain else np.c_[(c if d is None else np.broadcast_to(d, (m, n))).ravel(), r.ravel()]; return np.c_[X, K.normals(X, F), np.r_[uv, uv]], F


def box(c, x, y, z):
    """A small block with its own flat faces; x, y, z are half sizes as vectors."""
    V, F = [], []
    for a, b, n in ((x, y, z), (y, z, x), (z, x, y)):
        for g in (1, -1): k = len(V); q = [c + n * g - a * g - b, c + n * g + a * g - b, c + n * g + a * g + b, c + n * g - a * g + b]; V += [np.r_[p, unit(n * g), .5, .5] for p in q]; F += [[k, k + 1, k + 2], [k, k + 2, k + 3]]
    return np.array(V), np.array(F)


def rise(N, a, corner, high=.012, front=.001):
    """A polo collar stands up before it folds over: lifts the band's top from where the leaf starts, and evens its rim."""
    d, T = a["s"], a["T"]; px = N.V.px(T); px = np.c_[a["sign"] * (px[:, 0] - N.mid), px[:, 1]]; i0 = np.where(T[:, 2] > .02, np.linalg.norm(px - corner, axis=1), 1e9).argmin(); g = d - d[i0]
    T = T + np.array([0, 1., 0]) * (front * smooth((g + .035) / .035) + (high - front) * smooth(g / .085))[:, None]; k = g > 0; z = (T[:, 2] - .02) / .08; fit = np.poly1d(np.polyfit(z[k], T[k, 1], 4, w=1 + 3 * (g[k] < .02))); w = smooth(g / .035); T[:, 1] = T[:, 1] * (1 - w) + fit(z) * w
    a["T"] = s_ = even(T, 8); a["W"] = np.linalg.norm(s_ - a["O"], axis=1); a["i0"] = i0; print(f"   fold stands {a['W'][-1] * 1e3:.0f} mm behind"); return a


ROLL = dict(thick=.0034, fold=.0026)             # a soft fold for the polos


def leaf(N, a, corner, edge, back=.020, lift=.0030):
    """The fold-over part of a polo collar: from its edge on the shirt up, over the band's top and down inside to the tape.
    corner: [distance, row] where it starts on the band's top edge; edge: its outer edge, from the tip up to the shoulder."""
    cloth, V, sign = N.cloth, N.V, a["sign"]; P, o, d = a["P"], a["o"], a["s"]; px = V.px(a["T"]); px = np.c_[sign * (px[:, 0] - N.mid), px[:, 1]]; front = a["T"][:, 2] > .02; i0 = a.get("i0", np.where(front, np.linalg.norm(px - corner, axis=1), 1e9).argmin()); T = a["T"]
    # its outer edge: measured in front, then round over the shoulder to a level line behind
    E = V.on(N.scr(line(edge, 6), sign), cloth.front_z); k = N.ring["az"] >= 125; S = cloth.drop(N.ring["seam"][k] * [sign, 1, 1])[0]; out = unit((S - [0, 0, AX]) * [1, 0, 1]); w = smooth((N.ring["az"][k] - 90) / 60); S = cloth.drop(S + (out * .6 + [0, -.8, 0]) * (back * (1.15 - .15 * w))[:, None], 8)[0]; B = np.r_[E[:: max(1, len(E) // 14)], S]; l = arc(B); m = np.r_[B, B[-2:-6:-1] * [-1, 1, 1]]; lm = np.r_[l, 2 * l[-1] - l[-2:-6:-1]]; E = CubicSpline(lm, m)(np.linspace(0, l[-1], 900))
    for _ in range(4): p = cloth.drop(E)[0]; h = smooth(np.linspace(0, 1, 900) / .1)[:, None]; E = even(p, 30) * h + p * (1 - h)
    E, en = cloth.drop(E); E = E + en * (.0014 + lift)
    L = d[-1] - d[i0]; u = near_edge(L, .0009, .0011); u = u[u <= L - .0009]; u = np.r_[u, L]; f = lambda Y: np.stack([np.interp(d[i0] + u, d, Y[:, j]) for j in range(3)], -1); le = arc(E); x = u / L; Et = at(le / le[-1], E, x)
    # the band's own skin, moved out a little, carries the leaf over the fold and down inside
    rows = np.array([*range(21, 33), *range(33, 55, 1)]); gs = np.gradient(P, axis=1); gr = np.gradient(P, axis=0); nr = unit(np.cross(gs, gr)); nr = nr if (nr[12] * o).sum() > 0 else -nr; H = P[rows] + nr[rows] * .0019; H = np.stack([f(even(h, 6)) for h in H]); A = H[0]; up = unit(H[2] - H[0]); n_ = f(o); dist = np.linalg.norm(A - Et, axis=1)
    v = near_edge(1, .012, 1 / 34); v = v[v < .985]; c, push, qns = [], [], []
    for t in v:
        h00, h10, h01, h11 = 2 * t ** 3 - 3 * t * t + 1, t ** 3 - 2 * t * t + t, -2 * t ** 3 + 3 * t * t, t ** 3 - t * t; y = Et * h00 + (A - Et) * h10 + A * h01 + up * dist[:, None] * .85 * h11; q, qn = cloth.drop(y, 4); g = ((y - q) * qn).sum(1); need = .0011 + lift + .0016 * np.sin(np.pi * t); c.append(y); push.append(np.maximum(need - g, 0)); qns.append(qn)
    push = np.stack(push); wide_ = gaussian_filter1d(gaussian_filter1d(push, 14, axis=1, mode="nearest"), 5, axis=0, mode="nearest"); push = np.maximum(push * (1 - smooth(u / .02)) , wide_ * 1.25); c = np.stack(c) + np.stack(qns) * push[..., None]; k = smooth(u / .006)[None, :, None]; sm = np.stack([even(r, 7) for r in c]); c = c * (1 - k) + sm * k; C = np.concatenate([c, H]); g = d[i0] + u; piece = sheet(C, .0026, g - d[-1], np.concatenate([np.tile(n_, (len(v), 1, 1)), np.tile(n_, (len(H), 1, 1)) * 0]), (0, 0, 0, 1)); mid = np.arange(len(u) - 1, len(piece[0]), len(u)); piece[0][mid, 3] = 0; piece[0][mid, 3:6] = unit(piece[0][mid, 3:6]); N.C.append(piece)          # no crease in the middle of the back
    # one row of stitches round its edge
    G = c; gn = unit(np.cross(np.gradient(G, axis=0), np.gradient(G, axis=1))); gn = gn if (gn * n_[None]).sum() > 0 else -gn; gl = np.cumsum(np.r_[np.zeros((1, len(u))), np.linalg.norm(np.diff(G, axis=0), axis=2)], axis=0); pick = lambda Y, j, w: np.array([np.interp(w, gl[:, j], Y[:, j, k]) for k in range(3)]); js = np.flatnonzero(u >= .0042); row = np.array([pick(G, j, .0042) + pick(gn, j, .0042) * .00132 for j in js]); rn = np.array([pick(gn, j, .0042) for j in js]); N.C.append(K.dashes(row, unit(rn))); j = js[0]; k = (gl[:, j] >= .0042) & (v < .86); N.C.append(K.dashes((G[:, j] + gn[:, j] * .00132)[k], gn[:, j][k])); return a


def patch(N, top, bottom, sink, th=.0013, rows=26, mesh=None, z=None):
    """A flat piece between two lines in the photo (matched, left to right), lying `sink` under the surface."""
    zz = z or N.z; l = np.linalg.norm(np.diff(top, axis=0), axis=1).sum() * N.V.k * 1.45; n = np.unique(np.r_[near_edge(1, .0008 / l, 1 / 110), .5]); q, e = (at(arc(p) / arc(p)[-1], p, n) for p in (top, bottom)); v = near_edge(1, .010, 1 / rows); C = []
    for t in v: p = q * (1 - t) + e * t; C.append(N.V.on(np.c_[N.mid + p[:, 0], p[:, 1]], lambda xy: zz(xy) - sink))
    C = np.stack(C); x, y = C[..., 0].ravel() / .05, (C[..., 1].ravel() - .67) / .05; A = np.stack([x ** i * y ** j for i in (0, 2, 4) for j in range(4) if i + j < 6], 1); zs = A @ np.linalg.lstsq(A, C[..., 2].ravel(), rcond=None)[0]; C = np.stack([N.V.on(np.c_[N.mid + (q * (1 - t) + e * t)[:, 0], (q * (1 - t) + e * t)[:, 1]], lambda xy, w=w: w) for t, w in zip(v, zs.reshape(C.shape[:2]))]); (N.acc if mesh is None else mesh).append(sheet(C, th, None, np.array([0, 0, 1.]))); return C


def on_cloth(N, p, up): P = N.V.on(np.c_[N.mid + p[:, 0], p[:, 1]], N.cloth.front_z); q, n = N.cloth.drop(P); return q + n * up, n


def strip(N, half, r0, r1, up=.0009, th=.0016, mesh=None):
    """A straight band down the middle of the front, lying on the shirt."""
    w = near_edge(2 * half, 1.6, 1.5) - half; r = near_edge(r1 - r0, 1.6, 4) + r0; C = np.stack([on_cloth(N, np.c_[w, np.full(len(w), y)], up)[0] for y in r]); C[..., 2] = gaussian_filter1d(C[..., 2], 3, axis=0, mode="nearest"); (N.C if mesh is None else mesh).append(sheet(C, th, None, np.array([0, 0, 1.]), plain=True)); return C[:, len(w) // 2], r


def zipper(N, r0, r1, base, pull=True):
    """Metal teeth down the middle, a stop at the end, and the slider with its tab."""
    px = N.V.k * 1.45; r = np.arange(r0, r1 - 3, .00135 / px); C, rc = base; P = np.stack([np.interp(r, rc, gaussian_filter1d(C[:, k], 3, mode="nearest")) for k in range(3)], 1); P[:, 0] = 0; X = np.array([1., 0, 0]); t = unit(gaussian_filter1d(np.gradient(P, axis=0), 6, axis=0, mode="nearest")); n = unit(np.cross(t, X)); n *= np.sign(n[:, 2:]); P = P + n * .0008
    for i in range(len(r)): g = 1 if i % 2 else -1; N.metal.append(box(P[i] + X * g * .0007 + n[i] * .0005, X * .0014, t[i] * .00040, n[i] * .0006))
    N.metal.append(box(P[-1] + t[-1] * .0016 + n[-1] * .0005, X * .0030, t[-1] * .0009, n[-1] * .0008))
    if not pull: return
    c, m, y = P[3], n[3], -t[3]; Z = lambda pts, h, th: N.metal.append(slab(c + m * h, X, y, m, pts, th)); Z(bar(.0042, .0034, .0070), .0024, .0024); Z(bar(.0016, .0013, .0060), .0044, .0016)          # slider, and the loop that holds the tab
    tab = bar(.0023, .0033, .0230); tab[:, 1] -= .0135; hole = bar(.0011, .0011, .0026)[::-1]; Z(tab, .0052, .0013); grip = bar(.0015, .0021, .0100); grip[:, 1] -= .0165; Z(grip, .0060, .0006); ring = bar(.0016, .0016, .0036); ring[:, 1] -= .0042; Z(ring, .0058, .0010)


def bar(top, bottom, high, n=8):
    """Outline of an upright rounded bar: half widths at the top and the bottom, full height."""
    o = []
    for x, y, a0 in ((bottom, -high / 2, -90), (top, high / 2, 0), (-top, high / 2, 90), (-bottom, -high / 2, 180)):
        r = min(abs(x) * .7, high * .3); cx, cy = x - np.sign(x) * r, y - np.sign(y) * r; a = np.radians(np.linspace(a0, a0 + 90, n)); o.append(np.c_[cx + r * np.cos(a), cy + r * np.sin(a)])
    return np.concatenate(o)


def slab(c, x, y, z, pts, th, bevel=.0003):
    """A flat shape with softened edges."""
    m = pts.mean(0); R = [(pts, -th / 2), (pts, th / 2 - bevel), (m + (pts - m) * (1 - bevel / np.abs(pts - m).max() * 1.6), th / 2)]; rows = [c + p[:, :1] * x + p[:, 1:] * y + z * h for p, h in R]; n = len(pts); V = np.concatenate(rows + [(c + m[0] * x + m[1] * y + z * th / 2)[None]]); F = []
    for k in range(2):
        i = np.arange(n); j = (i + 1) % n; F += [np.c_[k * n + i, k * n + j, (k + 1) * n + j], np.c_[k * n + i, (k + 1) * n + j, (k + 1) * n + i]]
    i = np.arange(n); F.append(np.c_[2 * n + i, 2 * n + (i + 1) % n, np.full(n, 3 * n)]); F = np.concatenate(F); N = K.normals(V, F); mid = V[F].mean(1) - (c + m[0] * x + m[1] * y)
    if (np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]) * mid).sum() < 0: F, N = F[:, ::-1], -N
    V2 = V[F].reshape(-1, 3); f = unit(np.cross(V2[1::3] - V2[::3], V2[2::3] - V2[::3])).repeat(3, 0); N2 = N[F].reshape(-1, 3); return np.c_[V2, unit(f * .7 + N2 * .3), np.full((len(V2), 2), .5)], np.arange(len(V2)).reshape(-1, 3)


def both(f): [f(sign) for sign in (1, -1)]


def up_to_shoulder(rows, off): return list(rows) + [r for r, _ in TOP], list(off) + [o for _, o in TOP]


# ---------------------------------------------------------------- the collars
def crew(N):
    """C01: one even band, round in front."""
    half = np.array([(0, 271), (38, 268.5), (72, 260.5), (101, 248), (121, 236), (136.5, 224), (149, 212), (158.5, 200), (166, 188), (171.5, 178), (176, 168.5), (179.5, 158)], float)
    full = np.r_[half[::-1] * [-1, 1], half[1:]]; l = arc(full); c = CubicSpline(l, full)(np.linspace(0, l[-1], 1600)); c = gaussian_filter1d(c, 45, axis=0, mode="nearest"); c = (c + c[::-1] * [-1, 1]) / 2; q = dense(c[800:]); q[0, 0] = 0; e = offset(q, 53.); e[0, 0] = 0
    def f(sign): a = N.arm(q, e, np.zeros(len(q)), sign, middle=True, free=-30); a["middle"] = True; N.rib(a)
    both(f)


def classic_edges(name=""):
    """C02's top edge and seam. The owner's measure for every neck opening: "it has perfect collar proportion"."""
    rows, off = up_to_shoulder([330, 322, 310, 298, 286, 274, 262, 250, 238, 226, 214, 202, 190], [0, 10, 26.5, 41.5, 57, 71, 85.5, 99, 112, 124.5, 136, 146.5, 155.5]); q = curve(rows[::-1], off[::-1], 158, 330, name)
    q = np.r_[line([(q[0] - (q[40] - q[0]) / np.linalg.norm(q[40] - q[0]) * 60), q[0]])[:-1], q]; return mitred(q, 51.)


def classic_v(N):
    """C02: a V with a seam down its point."""
    Q, E, lean = classic_edges()
    both(lambda sign: N.rib(N.arm(Q, E, lean, sign, free=70), groove=True))


SEAM7 = np.array([(-60, 364), (0, 384), (5, 382.5), (40, 370), (71, 358), (100, 346), (125, 334.5), (146, 321), (200, 280)], float)


def angular(N, narrow=11., shift=0., prep=None, **kw):
    """C07: straight arms that end on the seam, with a panel of the front's colour between them."""
    rows, off = up_to_shoulder([382, 370, 358, 346, 334, 322, 310, 298, 286, 274, 262, 250, 238, 226, 214, 202, 190], np.array([23.5, 32, 41, 49.5, 58, 66.5, 75.3, 84, 93, 101.5, 110, 118.7, 127.5, 136, 144.5, 152.5, 159]) - narrow * (.3 + .7 * smooth((np.array([382, 370, 358, 346, 334, 322, 310, 298, 286, 274, 262, 250, 238, 226, 214, 202, 190.]) - 185) / 65))); q = curve(rows[::-1], off[::-1], 158, 380, ""); seam = line(SEAM7, 5); Q, E, lean = cut(q, 51., seam); k = np.linalg.norm(E - Q, axis=1) > 2.; Q, E, lean = Q[k], E[k], lean[k]
    A = []; prep = prep or (lambda a: a)
    def point(a):                               # its end lies on the shirt, so that it closes in a sharp point
        k = a["s"] < .032; w = smooth(a["s"][k] / .03)[:, None]; a["T"][k] = N.V.on(N.V.px(a["T"][k]), N.cloth.front_z) * (1 - w) + a["T"][k] * w; a["W"] = np.linalg.norm(a["T"] - a["O"], axis=1); return a
    both(lambda sign: A.append(N.rib(point(prep(dict(N.arm(Q, E, lean, sign, free=110), **(dict(shift=shift) if shift else {})))), low=.003, stitch=.030, tuck=.0012, tip=.020, **kw)))
    t = line([(-116 + narrow, 272), (116 - narrow, 272)]); s = seam[seam[:, 0] >= 0]; b = s[s[:, 0] <= 62]; b = np.r_[b[::-1] * [-1, 1], b[1:]]; patch(N, t, b + [0, 9], .0024); j = s[s[:, 0] < E[0, 0] - 1][::6]; low = N.V.on(np.c_[N.mid + j[:, 0], j[:, 1]], N.cloth.front_z); N.front = lambda sign: np.c_[low * [sign, 1, 1], np.full((len(j), 2), [-.009, .0003])]
    x0, y0 = Q[0] * .15 + E[0] * .85 + [3, -1.5]; v = line([(-x0, y0), (0, 382.5), (x0, y0)], 1.2); P = on_cloth(N, v, 0)[0]; P[:, 2] = np.poly1d(np.polyfit(v[:, 0], P[:, 2], 4))(v[:, 0]); P = N.V.on(np.c_[N.mid + v[:, 0], v[:, 1]], lambda xy: P[:, 2] + .0002); N.C.append(K.cord(P, .00045))          # the collar shows as a thin line along the panel's seam
    run_on(N)
    return A, None


def run_on(N):
    """Gives the panel the front's own UVs, run on past its seam, so the front's artwork goes straight up into it. Left and
    right are mirrored; up the panel the print keeps the scale it has on the chest."""
    c, n = N.cloth, len(N.acc); V, F = N.acc[-1]; X = V[:, :3]; front = np.unique(c.F[c.part == c.names.index("front_body")]); P = c.V[front]; low = X[:, 1].min(); k = (P[:, 8] < .5) & (np.abs(P[:, 0]) < .05) & (P[:, 1] > low - .035) & (P[:, 1] < low + .02) & (P[:, 5] > .2); P = P[k]
    mid = X[np.abs(X[:, 0]) < .002]; mid = mid[np.argsort(mid[:, 1])]; y = np.linspace(low, X[:, 1].max(), 60); z = np.poly1d(np.polyfit(mid[:, 1], mid[:, 2], 3))(y); up = np.r_[0, np.cumsum(np.hypot(np.diff(y), np.diff(z)))]; old = P[np.abs(P[:, 0]) < .006]; slope = np.polyfit(old[:, 1], old[:, 2], 1)[0]
    along = lambda q: np.where(q > low, np.interp(q, y, up), (q - low) * np.hypot(1, slope)); f = lambda x, h: (np.stack([x, x * h, x ** 3], 1), np.stack([1 + 0 * x, h, x ** 2], 1)); A, B = f(P[:, 0], along(P[:, 1])); u0 = P[:, 6] - .5; a, b = np.linalg.lstsq(A, u0, rcond=None)[0], np.linalg.lstsq(B, P[:, 7], rcond=None)[0]; a[1] = 0; a[[0, 2]] = np.linalg.lstsq(A[:, [0, 2]], u0, rcond=None)[0]
    A2, B2 = f(X[:, 0], along(X[:, 1])); V[:, 6], V[:, 7] = .5 + A2 @ a, B2 @ b; print(f"   panel print: {n} piece, off by at most {np.abs(A @ a - u0).max() * 1e3:.1f} / {np.abs(B @ b - P[:, 7]).max() * 1e3:.1f} thousandths; u {V[:, 6].min():.3f}-{V[:, 6].max():.3f}, v {V[:, 7].min():.3f}-{V[:, 7].max():.3f}")


def insert_v(N):
    """C04 on C02's neck: the same opening and the same seam. The band runs out to a point on each side; a V of the front's
    colour fills the rest."""
    Q, E, _ = classic_edges(); u = arc(Q); u0, u1 = 78., 232.; x = np.clip((u - u0) / (u1 - u0), 0, 1); f = 1 - (1 - x) ** 2; k = u > u0 + 3
    top = (E + (Q - E) * f[:, None])[k]; both(lambda sign: N.rib(N.arm(top, E[k], np.zeros(k.sum()), sign, free=40, seen=172), stitch=.02, low=.0026, tuck=.0012, tuck_=True, tip=.034))
    m = u < u1 + 6; away = unit(E - Q); hide = smooth((u - u1 + 16) / 22)[:, None]; t = (Q + (E - Q) * .28 * hide)[m]; s = (E + away * (8 - 13 * smooth((u - u0 - 8) / 30))[:, None])[m]; t[0, 0] = s[0, 0] = 0; s[:, 0] = np.maximum(s[:, 0], 0); mir = lambda p: np.r_[p[::-1] * [-1, 1], p[1:]]; patch(N, mir(t), mir(s), .0016, rows=34)
    le = arc(E); e = E[u <= u0 + 3]; e = at(arc(e), e, np.arange(0, arc(e)[-1] - 2, 3.)); low = N.V.on(N.scr(e, 1), N.cloth.front_z); N.front = lambda sign: np.c_[low * [sign, 1, 1], np.full((len(e), 2), [-.009, .0003])]


# A standing collar, after the owner's close-up (2027-01-01). It sits on the crew neck's own line, high at the throat; all in
# metres, because the collar is built standing, not laid on the chest as it looks in a photo.
CORNER = np.array([(0, 0), (1.8, 3), (3.7, 9.5), (5.6, 17), (9.3, 24.5), (15.5, 30.2), (25, 34.3), (36, 36.3), (48, 37)]) * 1e-3          # its free front edge: along the seam, height
HIGH = [.036, .0345, .0300, .0330, .0425]       # how high it stands, from the middle of the front (every 45 degrees) to the back: a round bowl, low at the sides
TILT = np.radians(10)                          # a neck leans forward, and the collar with it


def narrower(N, by):
    """Draws the shirt in round the neck, most at the sides, so that the neck hole is smaller. The cloth slides along its own
    surface and takes its place in the print from where it ends up, so the print stays straight; its outer border stays put."""
    c = N.cloth; X = c.V[:, :3].copy(); uv = c.V[:, 6:8].copy(); lay = np.zeros(len(X), int)
    for i, n in enumerate(c.names): lay[np.unique(c.F[c.part == i])] = i
    zone = np.where(lay == c.names.index("front_body"), K.zone("front_body", X), K.zone("back_body", X)); a = np.arctan2(X[:, 0], X[:, 2] - AX)
    def move(P, n, w, a): q = np.c_[-np.sin(a), 0 * a, 0 * a]; q = q - n * (q * n).sum(1, keepdims=True); return q * (by * w * np.sin(a) ** 2)[:, None]
    D = move(X, c.V[:, 3:6], smooth(-zone / .50), a); ring = N.ring["seam"]; Y, n = c.drop(ring); ra = np.arctan2(Y[:, 0], Y[:, 2] - AX); N.ring = dict(N.ring, seam=Y + move(Y, n, np.ones(len(Y)), ra))
    layer = lay * 2 + (c.V[:, 8] > .5); hot = np.linalg.norm(D, axis=1) > 1e-7
    for g in np.unique(layer):
        k = np.flatnonzero(layer == g); h = np.flatnonzero((layer == g) & hot); _, j = cKDTree(X[k]).query(X[h], k=60); P = X[k][j]; U = uv[k][j]; p = P - P.mean(1, keepdims=True); u_ = U - U.mean(1, keepdims=True); A = np.einsum("nki,nkj->nij", p, p); A += np.eye(3) * (np.trace(A, axis1=1, axis2=2) * 1e-3)[:, None, None]; G = np.linalg.solve(A, np.einsum("nki,nkj->nij", p, u_)); c.V[h, 6:8] = uv[h] + np.einsum("ni,nij->nj", D[h], G)
    c.V[:, :3] = X + D; out = (c.V[:, 8] < .5) & K.faces_out(c.V[:, :3], c.V[:, 3:6]); c.O, c.On = c.V[out, :3], c.V[out, 3:6]; c.tree = cKDTree(c.O); k = (c.V[:, 8] > .5) & K.faces_out(c.V[:, :3], -c.V[:, 3:6]); c.L, c.Ln = c.V[k, :3], c.V[k, 3:6]; c.ltree = cKDTree(c.L)


def stand(N, gap, thick=.0027):
    """A collar that stands up round the neck, about as high everywhere: it leaves the shirt in a soft flare, then goes
    straight up. Its front edges rise from the seam and turn a round corner. gap: half the space between them, metres."""
    narrower(N, .0088); cloth, V = N.cloth, N.V; u = np.array([0, np.cos(TILT), np.sin(TILT)]); az = lambda P: np.arctan2(P[:, 0], P[:, 2] - AX); rad = lambda P: np.hypot(P[:, 0], P[:, 2] - AX); mir = [-1, 1, 1]
    # the seam, from the middle of the front to the middle of the back
    R = N.ring["seam"]; R = cloth.drop(R + unit((R - [0, 0, AX]) * [1, 0, 1]) * .0034 - [0, .0026, 0])[0]; A = az(R); k = (A > .02) & (A < np.pi - .02); g = np.linspace(0, np.pi, 1000)
    fr, fy = (CubicSpline(np.r_[-A[k][:3][::-1], A[k], 2 * np.pi - A[k][-3:][::-1]], np.r_[y[k][:3][::-1], y[k], y[k][-3:][::-1]])(g) for y in (rad(R), R[:, 1]))
    def round_(Y, sig): n = sig * 4; return gaussian_filter1d(np.r_[Y[n:0:-1] * mir, Y, Y[-2:-n - 2:-1] * mir], sig, axis=0)[n:n + len(Y)]
    C = np.c_[fr * np.sin(g), fy, AX + fr * np.cos(g)]; C = round_(C, 50)
    for _ in range(3): C = round_(cloth.drop(C)[0], 24)
    C = round_(cloth.drop(C)[0], 30); C[[0, -1], 0] = 0; l = arc(C); q = np.linspace(0, l[-1], 1400); C = at(l, C, q); tan = unit(round_(np.gradient(C, axis=0) * mir, 10) * mir); inn = np.cross(u, tan); inn = unit(inn - u * (inn @ u)[:, None]); inn *= np.sign((inn * ([0, .74, AX] - C)).sum(1).mean()); inn = unit(round_(inn, 70)); L = l[-1]
    # its height: the rim is one plain curve round the neck, a gentle dome behind; how far it leans in: most at the sides
    an = np.maximum.accumulate(az(C)); rim = C[:, 1] + np.cos(TILT) * PchipInterpolator(np.radians([0, 45, 90, 135, 180]), HIGH)(an); rim = round_(np.c_[0 * rim, rim, rim], 90)[:, 1]; c = np.cos(an); j = np.searchsorted(an, np.radians(98)); sl = np.polyfit(c[j - 40:j + 40], rim[j - 40:j + 40], 1)[0]; end = C[-1, 1] + HIGH[-1] * np.cos(TILT); x = c - c[j]; arch = rim[j] + sl * x + (end - rim[j] - sl * x[-1]) * (x / x[-1]) ** 2; w = smooth((an - np.radians(84)) / np.radians(28)); rim = round_(np.c_[0 * rim, rim * (1 - w) + arch * w, rim], 40)[:, 1]; print("   behind the shoulder the rim rises", np.round((end - np.interp(np.radians([98, 120, 140, 160]), an, rim)) * 1e3, 1), "mm more"); H = (rim - C[:, 1]) / np.cos(TILT); lean = np.interp(an, np.radians([0, 40, 90, 130, 155, 180]), [.20, .30, .50, .48, .24, .12]); lean = gaussian_filter1d(lean, 110, mode="nearest"); print("   stands", [f"{np.interp(np.radians(x), an, H) * 1e3:.0f}" for x in (0, 45, 90, 135, 180)], "mm; rim is", f"{2e3 * np.max((C + inn * (lean * H)[:, None])[:, 0]):.0f} mm wide, seam {2e3 * C[:, 0].max():.0f}")
    rim = C + u * H[:, None] + inn * (lean * H)[:, None]; D = (round_(rim, 75) - rim) * smooth((an - 1.) / .5)[:, None]          # no corners in the rim behind the shoulders
    on, nn = cloth.drop(C); down = round_(on - nn * .0004 - C, 14)          # its foot follows the cloth closely
    def surf(s, h):
        i = lambda Y: np.stack([np.interp(s, q, Y[:, k]) for k in range(Y.shape[1])], -1) if Y.ndim > 1 else np.interp(s, q, Y)
        HH = i(H); v = np.clip(h / HH, 0, 1.2); return i(C) + u * h[..., None] + i(inn) * (i(lean) * HH * (1 - np.abs(1 - v) ** 2.1))[..., None] + i(D) * (v * v)[..., None] + i(down) * (np.clip(1 - v, 0, 1) ** 5)[..., None]
    def face(s, h): e = 2e-4; a = surf(np.minimum(s + e, L), h) - surf(np.maximum(s - e, 0), h); b = surf(s, h + e) - surf(s, h - e); return unit(np.cross(a, b))
    # its free edge in (along the seam, height), and where on the seam the section through each point of it stands
    top = CORNER + [gap, 0]; top[:, 1] *= np.interp(top[:, 0], q, H) / .037; e = CubicSpline(arc(top), top)(np.linspace(0, arc(top)[-1], 300)); s = np.linspace(e[-1, 0], L, 700)[1:]; e = np.r_[e, np.c_[s, np.interp(s, q, H)]]; le = arc(e); d = np.r_[np.linspace(0, .06, 200)[:-1], np.linspace(.06, le[-1], 420)]; e = at(le, e, d); m = e.copy(); n_ = 8; m = gaussian_filter1d(m, n_, axis=0, mode="nearest"); w = smooth(d / .004)[:, None] * smooth((le[-1] - d) / .01)[:, None]; e = e * (1 - w) + m * w; e[:, 1] = np.maximum(e[:, 1], 0)
    foot = PchipInterpolator(np.array([0, 10, 17.5, 26, 34, 54, 70]) * 1e-3, np.r_[np.array([0, 5.2, 8.3, 13, 20, 39]) * 1e-3 + gap, np.interp(.070, d, e[:, 0])])(np.minimum(d, .07)); foot = np.where(d > .07, e[:, 0], foot); foot = gaussian_filter1d(foot, 4, mode="nearest"); foot[0], foot[-1] = e[0, 0], e[-1, 0]
    te = unit(np.gradient(e, axis=0)); ne = np.c_[te[:, 1], -te[:, 0]]; base = np.c_[foot, 0 * foot]; W = np.linalg.norm(e - base, axis=1); mid = e + ne * (W * .45)[:, None]; mid[:, 1] = np.maximum(mid[:, 1], 0)
    sec = lambda t: (1 - t) ** 2 * base + 2 * t * (1 - t) * mid + t * t * e
    def f(sign):
        M = np.array([sign, 1, 1]); th = np.minimum(thick, W * .4); rows = []; O = surf(foot, 0 * foot); O, nrm = cloth.drop(O); away = np.cross(unit(np.gradient(O, axis=0)), nrm); away = unit(away * np.sign((away * (O - [0, .74, AX])).sum(1).mean())); away = unit(even(away, 6, 1)); r = th / 2; ease = np.minimum(.0012, W * .2); cut = 1 - r / np.maximum(W, 1e-5)
        rows.append(O - nrm * .0012)
        for t in np.r_[np.linspace(.0, .12, 6), np.linspace(.16, 1, 20)]: tt = (t * np.clip(cut, .5, 1))[:, None]; p = sec(tt); rows.append(surf(p[:, 0], p[:, 1]) + face(p[:, 0], p[:, 1]) * ease[:, None])
        tt = np.clip(cut, .5, 1)[:, None]; p = sec(tt); o = face(p[:, 0], p[:, 1]); P1 = surf(p[:, 0], p[:, 1]) + o * ease[:, None]; up = unit(surf(e[:, 0], e[:, 1]) + o * ease[:, None] - P1); up = unit(up - o * (up * o).sum(1, keepdims=True)); ctr = P1 - o * r[:, None]
        for x in np.linspace(0, np.pi, 13)[1:]: rows.append(ctr + o * (r * np.cos(x))[:, None] + up * (r * np.sin(x))[:, None])
        # inside: down again, then past the seam along the lining, behind as far as the neck tape
        Tz = surf(e[:, 0], e[:, 1]); rear = smooth((.012 - Tz[:, 2]) / .03); lo = .0026 * smooth(d / .012) * (1 - rear) + rear * np.clip((O[:, 1] - LEVEL) / np.maximum(-away[:, 1], .3), .003, .024); lo = gaussian_filter1d(lo, 8, mode="nearest"); calm = lambda Y, k=1.: Y + (even(Y, 30) - Y) * rear[:, None] * k; start = len(rows) - 1
        for t in np.linspace(.96, .0, 20):
            tt = (t * np.clip(cut, .5, 1))[:, None]; p = sec(tt); X = surf(p[:, 0], p[:, 1]) - face(p[:, 0], p[:, 1]) * (th - ease)[:, None]; k = smooth((.45 - t) / .45); Ln, n = cloth.drop(O - away * (t * W * .6)[:, None] - nrm * .004, 4, True); X = X * (1 - k) + even(Ln + n * (.0014 * smooth((W - .004) / .008))[:, None], 10) * k if k > 0 else X; rows.append(calm(X, k) if k > 0 else X)
        for t, lift in ((.33, .0014), (.66, .0014), (1, .0014), (1.02, .0004), (.9, -.0010)): Ln, n = cloth.drop(O + away * (lo * t)[:, None] - nrm * .004, 4, True); rows.append(calm(even(Ln + n * (lift * smooth((W - .004) / .008))[:, None], 10)))
        P = np.stack(rows) * M; P[:, -1, 0] = 0; X, G = loft(P, d, 0 * d, sign); X[:, 6:8] = .5; N.C.append((X, G)); o_ = even(face(e[:, 0], np.minimum(e[:, 1], e[:, 1])), 6, 1) * M
        N.C += K.tape(np.r_[P[:26] * 0, P[start:]], o_, d, Tz[:, 2] < -.008, LEVEL, TAPE, sign)
        row = e + ne * .0034; j = (W > .010) & (row[:, 1] > .0015); Z = surf(row[:, 0], row[:, 1]); N.C.append(K.dashes(((Z + face(row[:, 0], row[:, 1]) * .0012) * M)[j], (face(row[:, 0], row[:, 1]) * M)[j], width=.0008, lift=.0004))
        row = np.c_[foot, 0 * foot + .0036]; j = W > .012; N.C.append(K.dashes(((surf(row[:, 0], row[:, 1]) + face(row[:, 0], row[:, 1]) * .0012) * M)[j], (face(row[:, 0], row[:, 1]) * M)[j], width=.0008, lift=.0004))
        N.seam.append(np.c_[O * M, lo, np.full(len(lo), .0006)])
    both(f); return V.px(C[:1])[0, 1]


def mandarin(N):
    """C09: no zip, the two halves meet at the seam."""
    stand(N, .0001)


def chinese(N):
    """C14: a standing collar that closes on a zip."""
    y = stand(N, .0018); zip_(N, y - 7.5, y + 236, 9.5)


def zip_(N, r0, r1, half, gap=0):
    zipper(N, r0 + 1 + gap, r1 - 3, strip(N, half, r0, r1)); N.stitch.append(([(-half, r0 + 14), (-half, r1), (half, r1), (half, r0 + 14)], .0030))


def open_polo(N):
    """C10: a fold-over collar above a narrow open slit with a thin rim."""
    top = line([(7.8, 458), (8.3, 442), (9, 430), (10, 418), (12, 406), (14.2, 394), (17, 382), (20.2, 370), (24, 358), (28.7, 346), (35.5, 334), (45, 322), (58.5, 310), (74.5, 298), (88, 286), (99, 274), (108, 262), (116, 250), (123.5, 238), (130.5, 226), (138, 214), (146, 202), (154, 190), (163, 178), (171.5, 168), (178, 158)], 18); l = arc(top); w = 6.2 + 36 * smooth((l - 205) / 75); E = offset(top, w)
    def f(sign): a = N.arm(top, E, np.zeros(len(top)), sign, free=150, deg=6, width=lambda g: .0026 + .0165 * smooth((g - 205) / 75)); a["shift"] = .0026; d = a["s"]; rise(N, a, (86, 289)); N.rib(a, **ROLL, stitch=False, low=.0045 - .0015 * smooth((d - .09) / .03), deep=.0046, cap=1.7, slim=True, line_=-.0047 * (1 - smooth((d - .09) / .03)), tuck=.0017 + .0005 * smooth((d - .09) / .03)); leaf(N, a, (86, 289), [(213, 357), (218.5, 346), (222.5, 334), (226.5, 322), (230.5, 310), (233, 298), (236, 286), (238, 274), (240.5, 262), (242, 250), (243, 238)])
    both(f); t = line([(-14, 451.5), (14, 451.5)]); patch(N, t, t + [0, 7], -.0008, th=.0026, rows=6, mesh=N.C, z=N.cloth.front_z); patch(N, t * [1.25, 1] + [0, .5], t * [1.25, 1] + [0, 15], .0022, th=.0036, rows=6, mesh=N.C, z=N.cloth.front_z)


def v_polo(N):
    """C11: a V band under a fold-over collar."""
    rows, off = up_to_shoulder([362, 358, 346, 334, 322, 310, 298, 286, 274, 262, 250, 238, 226, 214, 202, 190], [0, 4.5, 19, 33.5, 47, 60.5, 74.5, 87.5, 100, 110, 119, 127.5, 135.5, 142.5, 149.5, 156.5]); q = curve(rows[::-1], off[::-1], 158, 362); q = np.r_[line([(q[0] - (q[40] - q[0]) / np.linalg.norm(q[40] - q[0]) * 60), q[0]])[:-1], q]; Q, E, lean = mitred(q, 46.)
    def f(sign): a = N.arm(Q, E, lean, sign, free=70); a["shift"] = .0026; rise(N, a, (102, 273)); N.rib(a, groove=True, **ROLL); leaf(N, a, (102, 273), LEAF11)
    both(f)


LEAF11 = [(219, 343), (223, 334), (227, 322), (231, 310), (234.5, 298), (237.7, 286), (240.5, 274), (243.3, 262), (245.5, 250), (247, 238)]


def angular_polo(N):
    """C15: the angular V with its panel, under a fold-over collar."""
    A, _ = angular(N, 11., shift=.0026, prep=lambda a: rise(N, a, (97, 260)), **ROLL); [leaf(N, a, (97, 260), [(222, 342), (225.5, 334), (228.5, 322), (231.5, 310), (234, 298), (237, 286), (240, 274), (243, 262), (245.5, 250), (247, 238)]) for a in A]


def zip_polo(N):
    """C12: a fold-over collar closed by a zip on a black strip."""
    rows, off = up_to_shoulder([311, 298, 286, 274, 262, 250, 238, 226, 214, 202, 190], [3, 23, 42.5, 61, 78, 93.5, 107.5, 120.5, 132, 142, 152]); q = curve(rows[::-1], off[::-1], 158, 313); q = np.r_[line([(q[0] - (q[40] - q[0]) / np.linalg.norm(q[40] - q[0]) * 50), q[0]])[:-1], q]; Q, E, lean = mitred(q, 15.)
    def f(sign): a = N.arm(Q, E, lean, sign, free=60); a["shift"] = .0026; rise(N, a, (8, 309), front=.001); N.rib(a, groove=True, stitch=False, **ROLL); leaf(N, a, (8, 309), [(128, 385), (145, 370), (156, 358), (166, 346), (174, 334), (181.5, 322), (189, 310), (196, 298), (202.5, 286), (208, 274), (213.5, 262), (218.5, 250), (222.5, 238)])
    both(f); zip_(N, 314, 512, 21, 1)


def polo(N):
    """The app's own polo, in the open shape the owner approved (measured in its picture): two plackets that cross below
    an open neck, white buttons and stitches."""
    q = curve([128, 140, 148, 156, 164, 172, 180, 188, 196, 204, 212, 220, 228, 236, 244, 252, 260], [177, 174.5, 171.5, 167, 161, 154, 146.5, 138, 130, 122, 112, 102.5, 91.5, 79.5, 65, 49, 31.5], 126, 262.5); full = offset(q, 50.); hide = np.array([(0, 226), (32, 244), (202, 332), (260, 362)], float); Q, E, lean = cut(q, 50., hide); k = np.linalg.norm(E - Q, axis=1) > 12; Q, E, lean = Q[k], E[k], lean[k]; full_lean = np.zeros(len(q))
    def f(sign):
        a = N.arm(Q, E, lean, sign, free=30); a["shift"] = .0026; d = np.abs(N.V.px(a["O"])[:, 0] - N.mid); rise(N, a, (32, 259.5)); N.rib(a, **ROLL, stitch=False, tuck=.0012, from_=a["s"][np.argmax(d > 84)]); b = N.arm(q, full, full_lean, sign, free=30); b["shift"] = .0026; rise(N, b, (32, 259.5), front=.001); N.rib(b, **ROLL, stitch=False, tape=False, seam=False, mesh=[]); leaf(N, b, (32, 259.5), [(202, 347), (212, 325), (220, 308), (227.5, 292), (233, 276), (239, 260), (242, 252), (244, 244), (245.5, 236), (246.5, 228)], lift=.0036)
    both(f); th = .0024
    # the two plackets: [distance, row] of their inner and outer edge, top to bottom; the viewer's right one lies on top
    under = np.array([(-34.5, 253), (20.4, 488.6)]), np.array([(-74.5, 252), (-32.4, 488.6)]), lambda y: .0009 + 0 * y; over = np.array([(35.0, 253), (-30.8, 498.4)]), np.array([(83.4, 252), (36.6, 498.4)]), lambda y: .0012 + .0022 * smooth((y - 300) / 90)
    def put(a, up): a = np.atleast_2d(a); P = N.V.on(np.c_[N.mid + a[:, 0], a[:, 1]], lambda xy: zz(xy)); return P + [0, 0, 1] * up(a[:, 1])[:, None]
    # the surface they lie on: the cloth itself below the old neckline, above it where the cloth would run on; evened out
    gx, gy = np.linspace(-.07, .07, 141), np.linspace(.54, .74, 201); XY = np.stack(np.meshgrid(gx, gy, indexing="ij"), -1).reshape(-1, 2); w = smooth((XY[:, 1] - .622) / .016); Z = (N.z(XY) * w + N.cloth.front_z(XY) * (1 - w)).reshape(141, 201); Z = gaussian_filter1d(gaussian_filter1d((Z + Z[::-1]) / 2, 5, axis=0, mode="nearest"), 7, axis=1, mode="nearest"); on_it = RegularGridInterpolator((gx, gy), Z, method="cubic", bounds_error=False, fill_value=None); zz = lambda xy: on_it(xy)
    for a, b, up in (under, over):
        v = near_edge(1, .006, 1 / 60); w = near_edge(1, .035, 1 / 16); C = np.stack([put((a[0] * (1 - t) + a[1] * t) * (1 - w[:, None]) + (b[0] * (1 - t) + b[1] * t) * w[:, None], up) for t in v]); N.C.append(sheet(C, th, None, np.array([0, 0, 1.]), plain=True))
    fwd = np.array([0, .12, 1.]); top = lambda up: (lambda y: up(y) + th / 2 + .00012)
    for pts, up in (([(-66.1, 279), (-28.8, 480)], under[2]), ([(-38, 268), (-16.1, 353.4)], under[2]), ([(38.3, 268), (-23.9, 491.2)], over[2]), ([(74, 283), (32.1, 491.2)], over[2]), ([(-23.9, 491.2), (32.1, 491.2)], over[2]), ([(-18.5, 475.5), (34.0, 475.5)], over[2])): P = put(line(pts, 0, 1.), top(up)); N.white.append(K.dashes(P, np.tile(unit(fwd), (len(P), 1)), .0024, .0014, .00062, .00022))
    for c in ((-46.2, 303), (-25.2, 373)): P = put(c, lambda y: under[2](y) + th / 2 + .0002)[0]; e = put([(c[0], c[1] - 8), (c[0], c[1] + 8)], under[2]); D, T = button(P, unit(np.cross(e[0] - e[1], [-1., 0, 0]))); N.white.append(D); N.C.append(T)
    def front(sign):
        b = (over if sign > 0 else under)[1]; side = line([(0, 450), (b[1][0] - sign * 13, 450), (b[0][0] - sign * 15, 275)], 0, 2.); side[:, 0] = np.where(side[:, 0] * sign < 0, 0, side[:, 0]); return np.c_[N.V.on(np.c_[N.mid + side[:, 0], side[:, 1]], N.cloth.front_z), np.full((len(side), 2), [.003, .0030])]
    N.front = front


def button(c, n, r=.0053):
    """A four-hole shirt button: white disc with a raised rim; the holes take the collar's colour."""
    e = unit(np.cross([0, 1., 0], n)); f = np.cross(n, e); ring = lambda a: np.cos(a)[None, :, None] * e + np.sin(a)[None, :, None] * f
    def disc(P):
        m, k = P.shape[:2]; i = np.arange(m * k).reshape(m, k); A, B, C, D = i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel(); F = np.r_[np.c_[A, B, C], np.c_[A, C, D]]; X = P.reshape(-1, 3); M = K.normals(X, F)
        if (M @ n).mean() < 0: F, M = F[:, ::-1], -M
        return np.c_[X, M, np.full((len(X), 2), .5)], F
    q = np.array([0, .12, .24, .36, .48, .6, .68, .76, .84, .92, .97, 1.0, 1.0]); h = np.array([.9, .9, .9, .9, .9, .92, 1.15, 1.5, 1.62, 1.5, 1.2, .8, -.6]) * 1e-3; D = disc(c + (r * q)[:, None, None] * ring(np.linspace(0, 2 * np.pi, 49)) + h[:, None, None] * n); T = []
    for g in np.pi / 4 + np.arange(4) * np.pi / 2: T.append(disc(c + (e * np.cos(g) + f * np.sin(g)) * .0014 + n * .00098 + np.array([0, .00052])[:, None, None] * ring(np.linspace(0, 2 * np.pi, 17))))
    return D, K.join(T)


COLLARS = {"crew-neck": crew, "classic-v": classic_v, "v-insert": insert_v, "angular-v": angular, "mandarin": mandarin, "open-polo": open_polo, "v-polo": v_polo, "zip-polo": zip_polo, "chinese": chinese, "angular-polo": angular_polo, "polo": polo}
BACK = {"crew-neck": 113, "classic-v": 112.5, "v-insert": 112.5, "angular-v": 112, "open-polo": 110.5, "v-polo": 110.5, "zip-polo": 102, "angular-polo": 110, "polo": 94}


def build(what, m, cloth, ring):
    N = Neck(dict(cloth=cloth, ring=ring), top=BACK.get(what, 109.5)); N.stitch = []; N.front = None; COLLARS[what](N)
    if N.front: N.seam = [N.front(1), N.front(-1)] + N.seam
    return N
