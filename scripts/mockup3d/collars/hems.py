"""Sewn hems for a shirt body: each opening (the bottom, both cuffs) gets a clean folded band with two rows of stitches.

The model's own hems have lumpy, uneven stitches moulded into the cloth. Below a line a few cm above the edge the cloth is
taken away and laid new on a smooth surface fitted to the old one: same shape, same print, one even band. The new cloth
starts on exactly the points where the old one is cut, so the join can't be seen.

Words: `th` the angle round the opening, `h` the height above its edge along the axis, `r` the distance from the axis.
"""
import numpy as np
from scipy.interpolate import RectBivariateSpline
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
import neck as K

unit, smooth = K.unit, K.smooth
THICK = .0022                                        # the folded edge
BODY = dict(rows=(.0200, .0265), cut=.046)           # height of the two stitch rows; where the new cloth begins
SLEEVE = dict(rows=(.0150, .0205), cut=.040)


def area_of(V, F):
    A = np.linalg.norm(np.cross(V[F[:, 1], :3] - V[F[:, 0], :3], V[F[:, 2], :3] - V[F[:, 0], :3]), axis=1); w = np.zeros(len(V)); [np.add.at(w, F[:, k], A) for k in range(3)]; return w


def local(s, h, w, Y, Sq, Hq, ss, sh, quad=True, k=420):
    """A smooth fit through scattered points: round every asked place a small curved sheet, near points count most."""
    t = cKDTree(np.c_[s / ss, h / sh]); k = min(k, len(s)); d, i = t.query(np.c_[Sq / ss, Hq / sh], k=k); g = np.exp(-d ** 2 / 2) * w[i]; x, y = s[i] / ss - (Sq / ss)[:, None], h[i] / sh - (Hq / sh)[:, None]
    A = np.stack([np.ones_like(x), x, y] + ([x * x] if quad else []), -1); B = np.einsum("nki,nk,nkj->nij", A, g, A); B += np.eye(A.shape[-1]) * 1e-7 * np.trace(B, axis1=1, axis2=2)[:, None, None]; return np.linalg.solve(B, np.einsum("nki,nk,nkj->nij", A, g, Y[i]))[:, 0]


def edge_of(m, names, axis=None):
    """Height of any point above an opening's edge."""
    V = np.concatenate([m[n]["V"] for n in names])
    if axis is None: a, c = mouth(V)
    else: a, c = np.asarray(axis, float), np.zeros(3)
    a = unit(a); e = unit(np.cross(a, [0, 0, 1.])); g = np.cross(a, e); _, edge = rim((V[:, :3] - c) @ a, np.arctan2((V[:, :3] - c) @ g, (V[:, :3] - c) @ e), bins=narrow(V, a, c)); f = lambda X: (X - c) @ a - edge(np.arctan2((X - c) @ g, (X - c) @ e)); f.side = np.sign(c[0]); return f


def mouth(V):
    """A cuff's axis and middle, from the cloth close to its edge."""
    q = V[V[:, 7] > .985, :3]; a = np.linalg.svd(q - q.mean(0), full_matrices=False)[2][2]; return a * np.sign(a[1]), q.mean(0)


def narrow(V, a, c):
    d = V[:, :3] - c; h = d @ a; r = np.linalg.norm(d - h[:, None] * a, axis=1); R = np.median(r[h < np.percentile(h, 4)]); return 48 if R < .05 else None


def rim(t, th, n=360, bins=None):
    """The edge: one plain closed curve, a few waves at most. Few `bins` for a narrow cuff, so each really holds a point of the edge."""
    bins = bins or n; top = (np.arange(n) + .5) / n * 2 * np.pi; n = bins; b = np.floor(th % (2 * np.pi) / (2 * np.pi) * n).astype(int) % n; low = np.full(n, np.inf); np.minimum.at(low, b, t); mid = (np.arange(n) + .5) / n * 2 * np.pi; k = np.isfinite(low)
    X = lambda th: np.stack([f(k * th) for k in range(0, 5) for f in ((np.cos, np.sin) if k else (np.cos,))], -1)
    co = np.linalg.lstsq(X(mid[k]), low[k], rcond=None)[0]; f = lambda th: X(th) @ co; f.off = np.abs(X(mid[k]) @ co - low[k]).max(); return top, f


class Opening:
    def __init__(s, m, names, rows, cut, axis=None):
        s.m, s.names, s.rows = m, names, rows; V = np.concatenate([m[n]["V"] for n in names])
        if axis is None:
            axis, s.c = mouth(V)
        else: s.c = np.array([0, 0, 0.])
        s.a = unit(np.asarray(axis, float)); s.e = unit(np.cross(s.a, [0, 0, 1.])); s.g = np.cross(s.a, s.e)
        t, th, _ = s.flat(V[:, :3]); n = 360; mid, s.edge = rim(t, th, bins=None if len(names) > 1 else narrow(V, s.a, s.c))
        print(f"   {names[0]}: edge evened out by at most {s.edge.off * 1e3:.1f} mm")
        # smooth surface
        D = []
        for n_ in names: D.append(s.measure(n_))
        s.D = D; A = np.concatenate(D); k = (A[:, 3] > .3) & (A[:, 1] > .0045) & (A[:, 1] < .075); A = A[k]; s.R = np.median(A[:, 2]); s.top = cut + .006
        thq = np.linspace(-np.pi, np.pi, 361); hq = np.linspace(0, s.top, 19); G = np.stack(np.meshgrid(thq, hq, indexing="ij"), -1).reshape(-1, 2); W = np.concatenate([np.c_[A[:, :1] + o, A[:, 1:]] for o in (-2 * np.pi, 0, 2 * np.pi)]); W = W[np.abs(W[:, 0]) < np.pi + .5]
        r = local(W[:, 0] * s.R, W[:, 1], W[:, 4], W[:, 2:3], G[:, 0] * s.R, G[:, 1], .0075, .0085)[:, 0].reshape(361, 19); r[-1] = r[0]; p = 30; s.rad = RectBivariateSpline(np.r_[thq[-p - 1:-1] - 2 * np.pi, thq, thq[1:p + 1] + 2 * np.pi], hq, np.r_[r[-p - 1:-1], r, r[1:p + 1]])
        # where the new cloth begins: lower where a seam comes down to the cuff
        s.cut = np.full(n, cut); E = s.open_edge() if len(names) < 2 else np.zeros((0, 3)); t, th, _ = s.flat(E); h = t - s.edge(th)
        for x, y in zip(th[h < cut + .01], h[h < cut + .01]): d = np.abs((mid - x + np.pi) % (2 * np.pi) - np.pi); s.cut = np.minimum(s.cut, y - .0014 + np.maximum(d - .03, 0) ** 2 * .05)
        s.cut = gaussian_filter1d(s.cut, 1.5, mode="wrap"); s.mid = mid; assert s.cut.min() > rows[1] + .0015, s.cut.min()

    def measure(s, n): v, F = s.m[n]["V"], s.m[n]["F"]; t, th, r = s.flat(v[:, :3]); return np.c_[th, t - s.edge(th), r, (v[:, 3:6] * s.out(th)).sum(1), area_of(v, F), v[:, 6:8]]
    def smooth_r(s, th, h): return s.rad(((th + np.pi) % (2 * np.pi) - np.pi).ravel(), np.maximum(h, 0).ravel(), grid=False).reshape(np.shape(th))
    def flat(s, P): d = P - s.c; x, y = d @ s.e, d @ s.g; return d @ s.a, np.arctan2(y, x), np.hypot(x, y)
    def out(s, th): return np.cos(th)[..., None] * s.e + np.sin(th)[..., None] * s.g
    def at(s, th, h, r): return s.c + s.a * (s.edge(th) + h)[..., None] + s.out(th) * r[..., None]
    def line(s, th): return np.interp(th % (2 * np.pi), np.r_[s.mid - 2 * np.pi, s.mid, s.mid + 2 * np.pi], np.tile(s.cut, 3))

    def open_edge(s):
        V = np.concatenate([s.m[n]["V"] for n in s.names]); off = np.cumsum([0] + [len(s.m[n]["V"]) for n in s.names]); F = np.concatenate([s.m[n]["F"] + o for n, o in zip(s.names, off)]); w = np.unique(np.round(V[:, :3] / 1e-6).astype(np.int64), axis=0, return_inverse=True)[1].ravel(); G = w[F]; E = np.sort(np.r_[G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]], 1); u, c = np.unique(E, axis=0, return_counts=True); X = np.zeros((w.max() + 1, 3)); X[w] = V[:, :3]; return X[np.unique(u[c == 1])]

    def relief(s, h):
        """How the stitches shape the cloth: two fine grooves, the strip between them and the band below slightly full."""
        a, b = s.rows; dent = lambda x, w: np.exp(-(x / w) ** 2); full = np.where((h > a) & (h < b), np.sin(np.pi * np.clip((h - a) / (b - a), 0, 1)) ** 1.5, 0)
        return -.00085 * dent(h - a, .0009) - .00075 * dent(h - b, .0009) + .00050 * full + .00045 * smooth((a - h) / .004) * smooth((h + .002) / .008) + .00030 * np.where(h > b, smooth((h - b) / .0022) * (1 - smooth((h - b - .0022) / .009)), 0)

    def profile(s, top):
        """Down the outside, round the fold, up the inside: (height, depth from the outer surface, inside?) for each column."""
        a, b = s.rows; near = lambda c: c + .0009 * np.array([-2.4, -1.7, -1.2, -.8, -.4, 0, .4, .8, 1.2, 1.7, 2.4]); r = THICK / 2
        h = np.r_[np.linspace(r, a - .0026, 8), near(a), np.linspace(a + .003, b - .003, 3)[1:-1] if b - a > .007 else [(a + b) / 2], near(b)]; h = np.unique(h); h = h[h < b + .0009]; up = np.linspace(0, 1, 14)[1:]; n = len(top); H = np.r_[np.repeat(h[:, None], n, 1), h[-1] + (top - h[-1]) * up[:, None]]
        f = np.linspace(0, np.pi, 9)[1:]; fold = np.repeat((r - r * np.sin(f))[:, None], n, 1); return H, fold, np.repeat((-r * (1 - np.cos(f)))[:, None], n, 1)

    def side_seams(s):
        """Where front and back meet: the seam runs on down through the hem. Cuts a few upright lines beside it, so the groove is fine."""
        s.seams, s.dip = [], []
        if len(s.names) < 2: return
        key = lambda V: {tuple(k): i for i, k in enumerate(np.round(V[:, :3] / 1e-6).astype(np.int64))}; A, B = (key(s.m[n]["V"]) for n in s.names); i = np.array([A[k] for k in A if k in B]); D = s.D[0][i]; k = (D[:, 3] > -.5) & (D[:, 1] > .03) & (D[:, 1] < .065)
        for sg in (1, -1):
            d = D[k & (np.cos(D[:, 0]) * sg > 0)]; d = d[np.argsort(d[:, 1])]; s.seams.append(np.interp(s.cut[0], d[:, 1], d[:, 0]))
            A = np.concatenate(s.D); A = A[(A[:, 3] > .3) & (A[:, 1] > s.cut[0]) & (A[:, 1] < s.cut[0] + .02)]; b = s.beside(A[:, 0], s.seams[-1]); dip = np.median(A[(b > .002) & (b < .005), 2]) - np.median(A[b < .0006, 2]); s.dip.append(np.clip(dip, .0002, .0008)); print(f"   side seam {dip * 1e3:.2f} mm deep above the hem")
        for n in s.names:
            M = s.m[n]; V, F = M["V"], M["F"]
            for q in s.seams:
                for w in (.0003, .0006, .0010, .0016, .0030):
                    t, th, _ = s.flat(V[:, :3]); f = s.beside(th, q) - w + 3 * np.maximum(t - s.edge(th) - .052, 0); f[np.abs(f) < 2e-6] = 2e-6; V, F, _ = K.split(V, F, f)
            s.m[n] = dict(V=V, F=F)
        s.D = [s.measure(n) for n in s.names]

    def beside(s, th, q): return np.abs((th - q + np.pi) % (2 * np.pi) - np.pi) * s.R

    def seam(s, th, h):
        """The side seam's groove, as deep as it is in the cloth above."""
        return sum((-k * np.exp(-(s.beside(th, q) / .0006) ** 2) for q, k in zip(s.seams, s.dip)), np.zeros(np.shape(th))) * smooth((np.asarray(h) + .0005) / .003)

    def settle(s, pieces):
        """Folds that end at the hem: their height above the smooth surface, spreading and fading on the way down."""
        a = np.concatenate([p[0] for p in pieces]); d = np.concatenate([p[1] for p in pieces]); q = np.argsort(a % (2 * np.pi)); a, d = (a % (2 * np.pi))[q], d[q]; n = 1440; g = np.arange(n) / n * 2 * np.pi; d = np.interp(g, np.r_[a[-9:] - 2 * np.pi, a, a[:9] + 2 * np.pi], np.r_[d[-9:], d, d[:9]]); step = s.R * 2 * np.pi / n
        sig = np.array([0, .001, .002, .004, .007, .011, .016]); T = np.stack([gaussian_filter1d(d, max(x / step, 1e-3), mode="wrap") for x in sig]); T = np.c_[T, T[:, :1]]; f = RectBivariateSpline(sig, np.arange(n + 1) / n * 2 * np.pi, T, kx=1, ky=1); return lambda x, th: f(np.clip(x, 0, sig[-1]).ravel(), (th % (2 * np.pi)).ravel(), grid=False).reshape(x.shape)

    def sew(s):
        """New cloth for every piece of the opening, and the thread."""
        s.side_seams(); add = {}; ring = []; lining = []; cuts = []
        for name, D in zip(s.names, s.D):          # the folds where the cloth will be cut, all round
            V, F = s.m[name]["V"], s.m[name]["F"]; h = D[:, 1]; f = np.where(h < s.top + .03, h - s.line(D[:, 0]), .05); f[np.abs(f) < 2e-6] = 2e-6; n0 = len(V); v, _, _ = K.split(V, F, f); v = v[n0:]; cuts.append(v); t, th, r = s.flat(v[:, :3]); k = (v[:, 3:6] * s.out(th)).sum(1) > 0; ring.append((th[k], (r - s.smooth_r(th, t - s.edge(th)) - s.seam(th, t - s.edge(th)))[k])); lining.append((th[~k], (s.smooth_r(th, t - s.edge(th)) - r)[~k]))
        fold_of = s.settle(ring); wall_of = s.settle(lining); ends = {}          # one point per side seam that front and back share, outside and inside
        if s.seams:
            key = lambda v: np.round(v[:, :3] / 1e-6).astype(np.int64); both = set(map(tuple, key(cuts[0]))) & set(map(tuple, key(cuts[1]))); v = cuts[0][[tuple(k) in both for k in key(cuts[0])]]; _, th, _ = s.flat(v[:, :3]); o = (v[:, 3:6] * s.out(th)).sum(1) > 0
            for outer in (True, False): ends[outer] = [v[o == outer][np.argmin(s.beside(th[o == outer], q))][:3] for q in s.seams]
        for name, D in zip(s.names, s.D):
            M = s.m[name]; V, F = M["V"], M["F"]; h = D[:, 1]; f = np.where(h < s.top + .03, h - s.line(D[:, 0]), .05); f[np.abs(f) < 2e-6] = 2e-6; n0 = len(V); V2, F2, side = K.split(V, F, f); keep = F2[side > 0]
            new = np.unique(keep[keep >= n0]); P = V2[new]; t, th, r = s.flat(P[:, :3]); o = (P[:, 3:6] * s.out(th)).sum(1) > 0
            # the print: fitted over the cloth above and below, as one sheet from edge to edge of the piece
            tear = None; k = (D[:, 3] > .3) & (h > .004) & (h < .07); Q = D[k]; th0 = np.sort(th[o]); gap = np.diff(np.r_[th0, th0[0] + 2 * np.pi]); i = np.argmax(gap)
            if gap[i] > .2: start = th0[(i + 1) % len(th0)]          # front or back: it ends at the side seams
            else:                                                   # a sleeve: torn open where the print jumps
                q = np.argsort(th[o]); u = P[o][q, 6]; j = np.argmax(np.abs(np.diff(u))); start = (th[o][q][j] + th[o][q][j + 1]) / 2; tear = True
            turn = lambda x: (x - start + 1e-4) % (2 * np.pi)
            def place(x, u):
                x = turn(x)
                if tear: lo = np.median(Q[turn(Q[:, 0]) < .4, 5]) < .5; x = np.where((x < .5) & ((u > .5) == lo), x + 2 * np.pi, np.where((x > 2 * np.pi - .5) & ((u < .5) == lo), x - 2 * np.pi, x))
                return x
            xq = place(Q[:, 0], Q[:, 5]); out = []
            for outer in (True, False):
                p = P[o == outer]; x = place(th[o == outer], p[:, 6]); q = np.argsort(x); p, x = p[q], x[q]; k = np.r_[True, np.linalg.norm(np.diff(p[:, :3], axis=0), axis=1) > 2e-5]; p, x = p[k], x[k]
                if s.seams:                                         # from seam point to seam point, nothing beyond
                    p0, x0 = P[o == outer], place(th[o == outer], P[o == outer][:, 6]); e = sorted((int(np.argmin(np.linalg.norm(p0[:, :3] - y, axis=1))) for y in ends[outer]), key=lambda i: x0[i]); assert max(np.linalg.norm(p0[:, :3] - y, axis=1).min() for y in ends[outer]) < 1e-6; k = (x > x0[e[0]] + 3e-5) & (x < x0[e[1]] - 3e-5); p, x = np.r_[p0[e[:1]], p[k], p0[e[1:]]], np.r_[x0[e[0]], x[k], x0[e[1]]]
                out.append((p, x))
            grids = []
            for (p, x), outer in zip(out, (True, False)):
                t, a, r = s.flat(p[:, :3]); a = np.unwrap(a); top = t - s.edge(a); H, fold, deep = s.profile(s.line(a)); H[-1] = top; base = lambda h: s.rad(((a + np.pi) % (2 * np.pi) - np.pi)[None].repeat(len(h), 0).ravel(), h.ravel(), grid=False).reshape(h.shape); reach = np.maximum(.010, top - s.rows[1] - .004); w = smooth(1 - (top - H) / reach)
                xs = np.broadcast_to(x, H.shape)
                if outer:
                    H2 = np.r_[fold[::-1], H]; d = np.r_[deep[::-1], s.relief(H)]; A = np.broadcast_to(a, H2.shape); below = top - H2; fade = smooth(1 - below / np.maximum(.016, top - s.rows[0])); R = base(np.maximum(H2, 0)) + d + s.seam(A, H2) + fold_of(below * .7, A) * fade; off = r - R[-1]; R = R + off * smooth(1 - below / .002); X = s.at(np.broadcast_to(a, H2.shape), H2, R); xs = np.broadcast_to(x, H2.shape); ins = np.zeros(H2.shape)
                else:
                    below = top - H; A = np.broadcast_to(a, H.shape); g = smooth(1 - below / np.maximum(top - np.minimum(s.rows[1], top - .012), 1e-4)); R = base(H) - THICK * (1 - g) - wall_of(below, A) * g; off = r - R[-1]; R = R + off * smooth(1 - below / .0015); H = H.copy(); H[0] *= .55; R[0] += .0003;          # tucked into the fold
                    H2 = H; X = s.at(np.broadcast_to(a, H.shape), H, R); ins = np.repeat(smooth((H[:, :1] - .0012) / .0015), len(x), 1); ins[-1] = p[:, 8]
                X[-1] = p[:, :3]; N = unit(np.cross(np.gradient(X, axis=1), np.gradient(X, axis=0))); sg = np.sign(np.median((N[len(N) // 2] * s.out(a)).sum(1))) * (1 if outer else -1); N = N * sg
                wn = smooth(1 - (top - H2) / .006)[..., None]; N = unit(N * (1 - wn) + p[:, 3:6] * wn)
                xx, hh = np.linspace(x[0], x[-1], max(12, int((x[-1] - x[0]) * s.R / .006))), np.linspace(0, s.top, 14); G = np.stack(np.meshgrid(xx, hh, indexing="ij"), -1).reshape(-1, 2); uv = local(xq * s.R, Q[:, 1], Q[:, 4], Q[:, 5:7], G[:, 0] * s.R, G[:, 1], .007, .006).reshape(len(xx), len(hh), 2); UV = np.stack([RectBivariateSpline(xx, hh, uv[..., i])(xs.ravel(), np.maximum(H2, 0).ravel(), grid=False).reshape(H2.shape) for i in (0, 1)], -1)
                UV = UV + (p[:, 6:8] - UV[-1]) * smooth(1 - (top - H2) / .012)[..., None]; UV = np.clip(UV, np.minimum(.001, V[:, 6:8].min(0)), np.maximum(.999, V[:, 6:8].max(0)))
                m_, n_ = H2.shape; i = np.arange(m_ * n_).reshape(m_, n_); A, B, C, E = i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel(); T = np.r_[np.c_[A, B, C], np.c_[A, C, E]]; Xf, Nf = X.reshape(-1, 3), N.reshape(-1, 3)
                if (np.cross(Xf[T[:, 1]] - Xf[T[:, 0]], Xf[T[:, 2]] - Xf[T[:, 0]]) * Nf[T].mean(1)).sum() < 0: T = T[:, ::-1]
                grids.append((np.c_[Xf, Nf, UV.reshape(-1, 2), ins.ravel()], T)); print(f"   {name} {'out' if outer else 'in '}: {len(x)} columns, widest step {np.diff(x).max() * s.R * 1e3:.1f} mm, print off by {np.abs(p[:, 6:8] - UV[-1]).max():.4f}, depth at the join moved {np.abs(off).max() * 1e3 if outer else 0:.2f} mm")
            V3, F3 = K.take(V2, keep); add[name] = K.join([(V3, F3)] + grids)
        for n_, (v, f) in add.items(): s.m[n_] = dict(V=v, F=f)
        return K.join([s.thread(h) for h in s.rows])

    def thread(s, h, pitch=.0027, dash=.0021, width=.00048, lift=.00034):
        """One row: short rounded stitches that dip into the cloth at both ends."""
        th = np.linspace(-np.pi, np.pi, 4001); hh = np.full(len(th), h); r = s.rad(th, hh, grid=False) + s.relief(hh) + s.seam(th, hh); C = s.at(th, hh, r); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; k = round(l[-1] / pitch); g = (np.arange(k)[:, None] + np.linspace(0, dash / pitch, 6)) * l[-1] / k
        at = lambda Z: np.stack([np.interp(g.ravel(), l, Z[:, i]) for i in range(3)], -1).reshape(k, 6, 3); c, n = at(C), unit(at(s.out(th))); t = unit(np.gradient(c, axis=1)); b = np.cross(n, t); rise = np.array([-.15, .75, 1, 1, .75, -.15])[None, :, None] * lift; thin = np.array([.55, .95, 1, 1, .95, .55])[None, :, None]
        q = np.linspace(0, np.pi, 7); X = np.stack([c + n * (rise + np.sin(a) * width / 2 * thin - width * .15) + b * np.cos(a) * width / 2 * thin for a in q], 2); N = np.stack([n * np.sin(a) + b * np.cos(a) for a in q], 2); N = unit(N + t[:, :, None] * np.array([-.7, -.2, 0, 0, .2, .7])[None, :, None, None])
        i = np.arange(42).reshape(6, 7); A, B, D, E = i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel(); T = np.r_[np.c_[A, B, D], np.c_[A, D, E]]; T = (T[None] + np.arange(k)[:, None, None] * 42).reshape(-1, 3); X, N = X.reshape(-1, 3), N.reshape(-1, 3)
        if (np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]) * N[T].mean(1)).sum() < 0: T = T[:, ::-1]
        return np.c_[X, N, np.full((len(X), 2), .5)], T


def gusset(m, name, top=.052):
    """Where the armpit comes down to the cuff there is no sleeve left to sew a hem on: the sleeve runs on, straight up inside the
    shirt where nobody sees it, from the armpit seam to `top`. Outside cloth and lining alike."""
    M = m[name]; V, F = M["V"], M["F"]; f = edge_of(m, (name,)); a = mouth(V)[0]; w = np.unique(np.round(V[:, :3] / 1e-6).astype(np.int64), axis=0, return_inverse=True)[1].ravel(); G = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]; H = w[G]; _, e, c = np.unique(np.sort(H, 1), axis=0, return_inverse=True, return_counts=True); E = G[(c[e.ravel()] == 1) & (H[:, 0] != H[:, 1])]; h = f(V[:, :3]); E = E[(h[E] < top - .0005).all(1) & (h[E] > .002).all(1)]
    if len(E) == 0 or h[E].min() > SLEEVE["cut"] + .002: return
    k = (V[:, 8] < .5) & (h < .07) & (h > .004); slope = np.polyfit(h[k], V[k, 7], 1)[0]; u, i = np.unique(E, return_inverse=True); i = i.reshape(-1, 2); n, rows = len(u), 9; q = np.linspace(0, 1, rows)[:, None]; up = (q * (top - h[u])[None]).ravel(); W = np.tile(V[u], (rows, 1)); W[:, :3] += a * up[:, None]; W[:, 7] += slope * up
    # a clean round tube: from the seam it goes over to the cuff's own smooth shape, the lining a little inside it
    c0 = mouth(V)[1]; e0 = unit(np.cross(a, [0, 0, 1.])); g0 = np.cross(a, e0); pol = lambda P: (np.arctan2((P - c0) @ g0, (P - c0) @ e0), np.hypot((P - c0) @ g0, (P - c0) @ e0)); X = lambda th: np.stack([f_(j * th) for j in range(0, 5) for f_ in ((np.cos, np.sin) if j else (np.cos,))], -1)
    th, rad = pol(V[:, :3]); k = (V[:, 8] < .5) & (h > .001) & (h < .03) & ((V[:, 3:6] @ e0) * np.cos(th) + (V[:, 3:6] @ g0) * np.sin(th) > .5); co = np.linalg.lstsq(X(th[k]), rad[k], rcond=None)[0]; th, rad = pol(W[:, :3]); lin = W[:, 8] > .5; want = X(th) @ co - np.where(lin, .0028, 0); out_ = np.cos(th)[:, None] * e0 + np.sin(th)[:, None] * g0; go = smooth(up / .006); W[:, :3] += out_ * ((want - rad) * go)[:, None]; W[:, 3:6] = out_ * np.where(lin, -1, 1)[:, None]; A = len(V) + np.r_[[i + n * j for j in range(rows - 1)]].reshape(-1, 2); T = np.r_[np.c_[A[:, 1], A[:, 0], A[:, 0] + n], np.c_[A[:, 1], A[:, 0] + n, A[:, 1] + n]]; m[name] = dict(V=np.r_[V, W], F=np.r_[F, T]); print(f"   {name}: armpit {h[E].min() * 1e3:.0f} mm above the cuff, sleeve continued inside"); u = V[np.unique(E)]; return u[f(u[:, :3]) < SLEEVE["cut"] + .003, :3]


def join_armpit(m, s, seam):
    """Such a low armpit: the body's edge, once sewn to the sleeve, goes over to the new cuff, so nobody sees in between them."""
    key = lambda X: np.round(X[:, :3] / 1e-6).astype(np.int64); on = set(map(tuple, key(seam)))
    for n in ("front_body", "back_body"):
        V, F = m[n]["V"], m[n]["F"]; hit = np.array([tuple(k) in on for k in key(V)]) & (V[:, 8] < .5); G = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]; G = G[hit[G].all(1)]
        if len(G) == 0: continue
        back = set(map(tuple, G[:, ::-1])); G = np.array([g for g in G if tuple(g) not in back]); u, i = np.unique(G, return_inverse=True); i = i.reshape(-1, 2); W = V[u]; t, th, r = s.flat(W[:, :3]); h = t - s.edge(th); goal = s.smooth_r(th, h) - .0015; rows = 5; k = len(u)
        new = np.concatenate([np.c_[W[:, :3] + s.out(th) * ((goal - r) * q)[:, None], W[:, 3:]] for q in np.linspace(0, 1, rows)[1:]]); far = np.abs(goal - r).max(); ids = np.r_[u, len(V) + np.arange(len(new))].reshape(rows, k); T = []
        for j in range(rows - 1): a, b, c, d = ids[j][i[:, 0]], ids[j][i[:, 1]], ids[j + 1][i[:, 0]], ids[j + 1][i[:, 1]]; T += [np.c_[b, a, c], np.c_[b, c, d]]
        m[n] = dict(V=np.r_[V, new], F=np.r_[F, np.concatenate(T)]); print(f"   {n}: {len(G)} armpit edges joined to the cuff, at most {far * 1e3:.1f} mm away")


def sew(m):
    """Hems for front_body, back_body and both sleeves, in place. Returns the thread (one mesh)."""
    names = ("left_sleeve", "right_sleeve"); seam = [gusset(m, n) if "collar" in m else None for n in names]; T = [Opening(m, ["front_body", "back_body"], axis=(0, 1, 0), **BODY).sew()]
    for n, e in zip(names, seam):
        s = Opening(m, [n], **SLEEVE); T.append(s.sew())
        if e is not None: join_armpit(m, s, e)
    return K.join(T)
