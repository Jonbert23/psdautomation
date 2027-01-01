"""Gives the built polo an open collar: two placket strips that fall apart in a V, buttons on the under strip, wide leaves.

    python open_collar.py <polo.glb as first built> <out.glb>        then ../tee/straight_uv.py on the result

Everything is measured from the owner's reference photo (2027-01-01). The old closed collar and placket are cut out of the
front, the cloth round them is evened out, and new smooth pieces are laid on it: `collar` (stand, fold, leaves, strips:
they take the collar colour) and `buttons` (buttons and stitching: white, no part paints them).
"""
import importlib.util, os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, "..", "tee"))
import glb
import numpy as np
from scipy.interpolate import PchipInterpolator, CubicSpline
from scipy.ndimage import gaussian_filter1d
from scipy.spatial import cKDTree
_s = importlib.util.spec_from_file_location("straight_raglan", os.path.join(HERE, "..", "raglan", "straight_uv.py")); R = importlib.util.module_from_spec(_s); _s.loader.exec_module(R); smooth = R.smooth

AX = -0.01                                    # the neck's middle, z
TOP, END = 0.6640, 0.570                       # the strips: height of the top and of the bottom edge
LINE = lambda a, b: (lambda y: b + (a - b) * (y - END) / (TOP - END))      # x at the top, x at the bottom
UNDER = (LINE(-0.0290, -0.0122), LINE(-0.0130, 0.0100))       # under strip (viewer's left): outer and inner edge
FLAP = (LINE(0.0130, -0.0122), LINE(0.0325, 0.0145))          # flap (viewer's right), lies on top
BUTTONS = [(-0.0182, 0.6480), (-0.0100, 0.6200)]
SLIT = 0.600                                  # the cloth under the strips is open only above this height (the strips cross at .61)
BOX = (-0.024, 0.024, 0.503)                  # the old placket: left, right, bottom
# How high the strips lie above the cloth: u across (0 left, 1 right), y height. The flap only rises where it crosses the under strip.
UL = lambda u, y: 0.0018 + 0.0004 * u * (1 - smooth((y - 0.625) / 0.025))
FL = lambda u, y: 0.0019 + 0.0031 * (1 - u) * (1 - smooth((y - 0.605) / 0.040))
GRIP = (0.0126, 0.0000)                       # the collar's front ends: how far from the middle, how far the fold stands above the strips' top
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-15)


def sheet(P, flip=False):
    """Triangles and normals of a grid of points."""
    m, n = P.shape[:2]; i = np.arange(m * n).reshape(m, n); a, b, c, d = i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel()
    F = np.r_[np.c_[a, b, c], np.c_[a, c, d]]; X = P.reshape(-1, 3); f = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]]); N = np.zeros_like(X); [np.add.at(N, F[:, k], f) for k in range(3)]
    return (X, -unit(N), F[:, ::-1]) if flip else (X, unit(N), F)


def join(*S):
    o = np.cumsum([0] + [len(s[0]) for s in S]); return np.concatenate([s[0] for s in S]), np.concatenate([s[1] for s in S]), np.concatenate([s[2] + o[i] for i, s in enumerate(S)])


def pillow(M, half, edge, out):
    """A piece of cloth from its middle surface: half the thickness, rounded off where `edge` (distance to the rim) is small. out: a way its outside faces."""
    N = sheet(M)[1].reshape(M.shape); sg = np.sign((N * out).sum(-1).mean()); N = N * sg; e = np.clip(edge / half, 0, 1); h = (half * np.sqrt(1 - (1 - e) ** 2))[..., None]
    a, b = sheet(M + N * h, sg < 0), sheet(M - N * h, sg > 0); q = join(a, b)
    _, inv = np.unique(np.round(q[0] / 1e-7).astype(np.int64), axis=0, return_inverse=True); S = np.zeros((inv.max() + 1, 3)); np.add.at(S, inv.ravel(), q[1]); return q[0], unit(S[inv.ravel()]), q[2]


def rim(n, length, half):
    """Even steps along a length, with a few close ones at both rims for the rounding."""
    e = half * np.array([0, .04, .15, .35, .65, 1.0]); return np.r_[e, np.linspace(half, length - half, n)[1:-1], length - e[::-1]] / length


class Front:
    """The front's cloth round the placket as a smooth surface z(x, y)."""
    def __init__(s, X, Y0=0.49):
        k = (np.abs(X[:, 0]) > 0.030) & (np.abs(X[:, 0]) < 0.085) & (X[:, 1] > Y0) & (X[:, 1] < 0.668) & (X[:, 2] > 0.02); X = X[k]; w = np.ones(len(X)); A = s.basis(X[:, 0], X[:, 1])
        for _ in range(10): s.c = np.linalg.lstsq(A * w[:, None], X[:, 2] * w, rcond=None)[0]; e = np.abs(A @ s.c - X[:, 2]); w = 1 / (1 + (e / 0.002) ** 2) ** .5
        print(f"   front: {k.sum()} points, median {np.median(e) * 1e3:.2f} mm off the smooth surface, middle z {s.z(0., .66):.3f} at the neck, {s.z(0., .5):.3f} low")
    def basis(s, x, y):
        x, t = np.asarray(x, float) / .08, (np.asarray(y, float) - .58) / .09; return np.stack([x ** i * t ** j for i, m in ((0, 3), (1, 1), (2, 3), (4, 2)) for j in range(m + 1)], -1)
    def z(s, x, y): return s.basis(x, y) @ s.c
    def at(s, x, y): return np.stack([x, y, s.z(x, y)], -1)
    def n(s, x, y): h = 1e-4; return unit(np.stack([-(s.z(x + h, y) - s.z(x - h, y)) / 2 / h, -(s.z(x, y + h) - s.z(x, y - h)) / 2 / h, np.ones_like(np.asarray(x, float))], -1))


def new_front(m):
    """Cuts the old placket out and closes the front under and beside the new one."""
    s = R.Shell({"front_body": m}); old = m["uv"]; tree = cKDTree(m["pos"]); near = lambda X: old[tree.query(X)[1]]
    out = np.zeros(len(s.X), bool); out[np.unique(s.F[~s.lin])] = True; lin = np.zeros(len(s.X), bool); lin[np.unique(s.F[s.lin])] = True; A, B = Front(s.X[out & ~lin]), Front(s.X[lin & ~out]); print(f"   cloth {1e3 * (A.z(0.03, .6) - B.z(0.03, .6)):.1f} mm deep")
    front = lambda: (s.X[s.F][:, :, 2].min(1) > 0) & (s.X[s.F][:, :, 1].min(1) > 0.45)
    for f in (lambda X: X[:, 0] - BOX[0], lambda X: X[:, 0] - BOX[1], lambda X: X[:, 1] - BOX[2]): s.split(f(s.X), front())
    c = s.X[s.F].mean(1); hole = front() & (c[:, 0] > BOX[0]) & (c[:, 0] < BOX[1]) & (c[:, 1] > BOX[2])
    # The new opening is wider than the old box near the neck: cut along the strips, 4 mm inside their outer edges; the lining 8 mm, so it hides the cloth's cut edge.
    edges = {g: ((lambda y, k=k: UNDER[0](y) + k), (lambda y, k=k: FLAP[1](y) - k)) for g, k in ((0., 0.004), (1., 0.008))}
    keep = ~hole; s.F, s.lin, s.part = s.F[keep], s.lin[keep], s.part[keep]
    for f in (e for g in edges.values() for e in g): s.split(s.X[:, 0] - f(s.X[:, 1]), front())
    c = s.X[s.F].mean(1); keep = ~(front() & (c[:, 0] > np.where(s.lin, edges[1.][0](c[:, 1]), edges[0.][0](c[:, 1]))) & (c[:, 0] < np.where(s.lin, edges[1.][1](c[:, 1]), edges[0.][1](c[:, 1]))) & (c[:, 1] > SLIT)); s.F, s.lin = s.F[keep], s.lin[keep]
    # The cloth round it: folds from the closed button and the old stitch ridges are evened out.
    x, y = np.abs(s.X[:, 0]), s.X[:, 1]; w = (1 - smooth((x - 0.034) / 0.034)) * smooth((y - 0.485) / 0.018) * (s.X[:, 2] > 0); li = np.zeros(len(s.X), bool); li[np.unique(s.F[s.lin])] = True
    for S, k in ((A, ~li), (B, li)): k = k & (w > 0); s.X[k, 2] += w[k] * (S.z(s.X[k, 0], s.X[k, 1]) - s.X[k, 2]); s.N[k] = unit(s.N[k] * (1 - w[k, None]) + w[k, None] * S.n(s.X[k, 0], s.X[k, 1]) * (1 if S is A else -1))
    got = [(s.X[(u := np.unique(s.F[s.lin == g]))], s.N[u], np.searchsorted(u, s.F[s.lin == g])) for g in (False, True)]; flags = [0., 1.]; Y = np.r_[np.linspace(BOX[2], SLIT, 60), np.linspace(SLIT, 0.70, 90)[1:]]
    ytop = {-1: s.X[(np.abs(s.X[:, 0] - BOX[0]) < 1e-6) & (s.X[:, 2] > 0), 1].max(), 1: s.X[(np.abs(s.X[:, 0] - BOX[1]) < 1e-6) & (s.X[:, 2] > 0), 1].max()}; print("   neck edge beside the placket", {k: round(v, 4) for k, v in ytop.items()})
    for S, g in ((A, 0.), (B, 1.)):
        L, Q = edges[g]; lo = Y[:60]; X = np.linspace(BOX[0], BOX[1], 49); P = S.at(*np.meshgrid(X, lo, indexing="ij")); parts = [sheet(P)]
        for d, a, b in ((-1, lambda y: np.full_like(y, BOX[0]), L), (1, Q, lambda y: np.full_like(y, BOX[1]))):
            yy = Y[59:]; yy = yy[(b(yy) - a(yy) > 1e-5) & (yy < ytop[d])]; t = np.linspace(0, 1, 9)[:, None]; xx = a(yy) + (b(yy) - a(yy)) * t; parts.append(sheet(S.at(xx, np.broadcast_to(yy, xx.shape))))
        for X_, N_, F_ in parts:
            if (N_[:, 2].mean() > 0) != (g == 0): N_, F_ = -N_, F_[:, ::-1]
            got.append((X_, S.n(X_[:, 0], X_[:, 1]) * (1 if g == 0 else -1), F_)); flags.append(g)
    X, N, F = join(*got); ins = np.concatenate([np.full(len(q[0]), g) for q, g in zip(got, flags)]); return dict(name="front_body", pos=X, nrm=N, uv=near(X), idx=F, inside=ins), A


def strip(S, a, b, lift, half, top, end):
    """One placket strip lying on the front: edges a(y), b(y), its middle lift(u, y) above the cloth."""
    v = rim(90, top - end, half); y = end + v * (top - end); w = b(y) - a(y); u = rim(26, 0.022, half)[:, None]; x = a(y) + w * u; yy = np.broadcast_to(y, x.shape); M = S.at(x, yy) + np.array([0, 0, 1.]) * lift(u, yy)[..., None]
    return pillow(M, half, np.minimum(np.minimum(u, 1 - u) * w, np.broadcast_to(np.minimum(v, 1 - v) * (top - end), x.shape)), np.array([0, 0, 1.]))


def button(c, n, r=0.0053):
    """A four-hole shirt button: white disc with a raised rim; the thread goes to the collar's colour."""
    e = unit(np.cross([0, 1., 0], n)); f = np.cross(n, e); q = np.array([0, .12, .24, .36, .48, .6, .68, .76, .84, .92, .97, 1.0, 1.0]); h = np.array([.9, .9, .9, .9, .9, .92, 1.15, 1.5, 1.62, 1.5, 1.2, .8, -.6]) * 1e-3; a = np.linspace(0, 2 * np.pi, 49)
    P = c + (r * q)[:, None, None] * (np.cos(a)[None, :, None] * e + np.sin(a)[None, :, None] * f) + h[:, None, None] * n; D = sheet(P); D = D if (D[1] @ n)[:200].mean() > 0 else sheet(P, True); T = []
    for g in range(4):               # the holes, as flat dots
        o = c + (e * np.cos(g * np.pi / 2 + np.pi / 4) + f * np.sin(g * np.pi / 2 + np.pi / 4)) * .0014 + n * .00098; w = np.linspace(0, 2 * np.pi, 17); B = o + np.array([0, .00052])[:, None, None] * (np.cos(w)[None, :, None] * e + np.sin(w)[None, :, None] * f); q = sheet(B); T.append(q if (q[1] @ n).mean() > 0 else sheet(B, True))
    return D, join(*T)


def stitches(path, normal, dash=0.0024, gap=0.0014, width=0.00062, lift=0.00022):
    l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; at = lambda t, Z: np.stack([np.interp(t, l, Z[:, k]) for k in range(3)], -1); n = max(1, round((l[-1] + gap) / (dash + gap))); step = (l[-1] + gap) / n; S = []
    for i in range(n):
        t = np.linspace(i * step, i * step + step - gap, 4); c, m = at(t, path), unit(at(t, normal)); d = unit(np.gradient(c, axis=0)); b = np.cross(m, d); P = np.stack([c - b * width / 2, c + m * lift, c + b * width / 2]) + m * lift * .5; q = sheet(P); S.append(q if (q[1] * np.tile(m, (3, 1))).sum() > 0 else sheet(P, True))
    return join(*S)


def collar(m, S, body):
    """Stand, fold and leaves as one smooth surface over three curves: neck seam N, fold K, leaf edge E."""
    P = m["collar"]["pos"].astype(float); az, r = np.degrees(np.arctan2(np.abs(P[:, 0]), P[:, 2] - AX)), np.hypot(P[:, 0], P[:, 2] - AX); ang = np.arange(18, 181, 3.)
    k_ = [P[(np.abs(az - a) < 2) & (P[:, 1] > .64)] for a in ang]; top = [q[np.argsort(-q[:, 1])[:12]].mean(0) for q in k_]; Kr = np.array([np.hypot(t[0], 0) for t in top]) * 0 + [np.hypot(q[np.argsort(-q[:, 1])[:12], 0], q[np.argsort(-q[:, 1])[:12], 2] - AX).mean() for q in k_]; Ky = np.array([q[:, 1].max() for q in k_])
    # the neck seam: the highest cloth of the body all round (its lining side, where the stand is sewn in)
    X, lin = np.concatenate([b["pos"] for b in body]), np.concatenate([b["inside"] for b in body]) > .5; X = X[lin].astype(float); a2 = np.degrees(np.arctan2(np.abs(X[:, 0]), X[:, 2] - AX)); q2 = np.hypot(X[:, 0], X[:, 2] - AX); Nr, Ny = [], []
    for a in ang: k = np.where((np.abs(a2 - a) < 2.2) & (X[:, 1] > .64) & (q2 < .11))[0]; k = k[X[k, 1] > np.quantile(X[k, 1], .9) - .002]; Nr.append(np.median(q2[k])); Ny.append(X[k, 1].max())
    sm = lambda v, g=1.6: gaussian_filter1d(np.array(v), g, mode="nearest"); Nr, Ny, Kr, Ky = sm(Nr), sm(Ny), sm(Kr), sm(Ky); print("   seam r, y:", [(int(a), round(r_, 4), round(y_, 4)) for a, r_, y_ in list(zip(ang, Nr, Ny))[::9]])
    Ny = np.where(ang > 135, np.maximum(Ny, .7085), Ny)
    f = 1 - smooth((ang - 16) / 42); Ky = Ky - 0.0165 * f; Kr = Kr - 0.0115 * f; a0 = 8.0; half = 0.0017
    q = np.linspace(0, 1, 400); aK = a0 + (180 - a0) * q; aE = 47 + 133 * q ** 1.05; polar = lambda a, r_, y_: np.stack([r_ * np.sin(np.radians(a)), y_, AX + r_ * np.cos(np.radians(a))], -1); I = lambda a, v: CubicSpline(ang, v)(np.clip(a, ang[0], 180)) + np.minimum(a - ang[0], 0) * (v[3] - v[0]) / (ang[3] - ang[0])
    N = polar(aK, I(aK, Nr) - .0010, I(aK, Ny) - .0045); K = polar(aK, I(aK, Kr), np.maximum(I(aK, Ky), I(aK, Ny) + .0055))
    # The front end closes over the strip: the stand behind it, the fold over its top edge, the leaf in front.
    # Both curves run into it as one cubic each, from where the collar leaves the neck's round.
    gx = GRIP[0]
    def run_in(Z, end, at, slope):
        i = np.searchsorted(aK, at); d = (Z[i + 1] - Z[i - 1]) / 2 * i; u = (np.arange(i) / i)[:, None]; c = (Z[i] - end) * slope
        Z[:i] = end * (2 * u ** 3 - 3 * u ** 2 + 1) + c * (u ** 3 - 2 * u ** 2 + u) + Z[i] * (3 * u ** 2 - 2 * u ** 3) + d * (u ** 3 - u ** 2)
    run_in(N, np.array([gx, TOP - .009, S.z(gx, TOP - .009) - .0045]), 40, np.array([1., .5, 1])); run_in(K, np.array([gx, TOP + GRIP[1], S.z(gx, TOP) + .0012]), 52, np.array([1.1, .45, .8]))
    ea = [47, 60, 75, 90, 105, 120, 135, 150, 165, 180]; E = polar(aE, PchipInterpolator(ea, [.1085, .1052, .1030, .1045, .1050, .1015, .0905, .0800, .0738, .0722])(aE), gaussian_filter1d(PchipInterpolator(ea, [.6255, .6505, .6735, .6900, .7010, .7055, .7080, .7090, .7093, .7093])(aE), 6, mode="nearest"))
    # beside and behind the neck the edge hangs just over the shoulder
    O = np.concatenate([b["pos"][b["inside"] < .5] for b in body]).astype(float); On = np.concatenate([b["nrm"][b["inside"] < .5] for b in body]).astype(float); up_ = On[:, 1] > .15; flat = cKDTree(O[up_][:, [0, 2]]); d, i = flat.query(E[:, [0, 2]], k=8); ground = np.median(O[up_][i, 1], 1); lay = smooth((aE - 62) / 15); E[:, 1] = E[:, 1] * (1 - lay) + lay * np.minimum(gaussian_filter1d(ground, 20, mode="nearest") + .0027, .7085 - .0045 * smooth((aE - 115) / 40))
    tree = cKDTree(O[up_ | (O[:, 2] > .03)]); Oc, Nc = O[up_ | (O[:, 2] > .03)], On[up_ | (O[:, 2] > .03)]
    for _ in range(12):          # in front and behind the leaves rest on the cloth: the edge is lifted off it as one smooth curve
        d, i = tree.query(E, k=12); n = unit(Nc[i].mean(1)); e = ((E - Oc[i].mean(1)) * n).sum(1); E += gaussian_filter1d(np.clip(.0042 - e, 0, .01)[:, None] * n * (1 - lay * (1 - smooth((aE - 112) / 20)))[:, None], 16, axis=0, mode="nearest")
    print(f"   leaf edge over the chest: {e[lay < .3].min() * 1e3:.1f} to {e[lay < .3].max() * 1e3:.1f} mm; tip at {E[0].round(3)}")
    side = [np.concatenate([(Z * [-1, 1, 1])[:-1], Z[::-1]]) for Z in (N, K, E, np.repeat(1 - smooth((aK - a0) / 24), 3).reshape(-1, 3))]        # viewer's left front end, round the back, to the right one
    l = np.r_[0, np.cumsum(np.linalg.norm(np.diff((side[1] + side[2]) / 2, axis=0), axis=1))]; t = rim(300, l[-1], half) * l[-1]; N, K, E, w = (CubicSpline(l, Z)(t) for Z in side); w = np.abs(w[:, :1]).clip(0, 1)
    up = unit(K - (N + E) / 2); o = E - N; o = unit(o - up * (o * up).sum(-1, keepdims=True)); hs = np.linalg.norm(K - N, axis=1)[:, None]; rho = np.clip(hs * .55, .0012, .0115); rho = rho * (1 - w) + .0062 * w; o = unit(o * (1 - w) + w * np.array([0, .10, 1.]))
    def hermite(p, a, b, c, u): u = u[:, None, None]; return p * (2 * u ** 3 - 3 * u ** 2 + 1) + a * (u ** 3 - 2 * u ** 2 + u) + b * (3 * u ** 2 - 2 * u ** 3) + c * (u ** 3 - u ** 2)
    le = np.linalg.norm(E - K, axis=1).mean(); us = np.r_[0, .002, .008, .02, .035, np.linspace(.06, 1, 32)]; ul = np.r_[np.linspace(0, 1, 46)[1:-1] ** 1.25 * (1 - half / le), 1 - half / le * np.array([1, .65, .35, .15, .04, 0])]
    stand = hermite(N, (K - N) * (1 - w) + w * hs * np.array([0, 1.25, 0]), K, o * rho * 1.6, us); leaf = hermite(K, o * rho * 1.6, E, (E - K) * 1.0, ul); M = np.concatenate([stand, leaf])
    along = np.minimum(t, t[-1] - t)[None, :]; down = np.r_[us * .04, (1 - ul) * le][:, None]; edge = np.minimum(along, down) * np.ones(M.shape[:2]); mid = M[len(us) + 20]; outw = np.zeros(3)
    Ng = sheet(M)[1].reshape(M.shape); sg = np.sign((Ng[len(us) + 25] * (mid - [0, 0, AX]) * [1, 0, 1]).sum(-1).mean()); e = np.clip(edge / half, 0, 1); h = (half * np.sqrt(1 - (1 - e) ** 2))[..., None]; Ng = Ng * sg
    A, B = sheet(M + Ng * h, sg < 0), sheet(M - Ng * h, sg > 0); return join(A, B)


def tidy_rim(m):
    """Drops what the old collar left on the neck seam: loose scraps and flaps that stand up from the shoulder."""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components
    X, F = m["pos"].astype(float), m["idx"]; _, w = np.unique(np.round(X / 1e-6).astype(np.int64), axis=0, return_inverse=True); w = w.ravel(); lin = m["inside"][F].max(1) > .5; c = X[F].mean(1); rr = np.hypot(c[:, 0], c[:, 2] - AX); neck = (c[:, 1] > .655) & (rr < .108); drop = np.zeros(len(F), bool)
    n = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]]); ar = np.linalg.norm(n, axis=1); n = unit(n); side = np.abs(np.degrees(np.arctan2(c[:, 0], c[:, 2] - AX))); ar[:] += 1e-15
    drop |= neck & ~lin & (n[:, 1] < .15) & (side > 58)            # faces that turn down or in: the lip of the old seam
    G = F[~lin & ~drop]; id_ = np.where(~lin & ~drop)[0]; g = w[G]; k = w.max() + 1; _, lab = connected_components(coo_matrix((np.ones(2 * len(g)), (np.r_[g[:, 0], g[:, 1]], np.r_[g[:, 1], g[:, 2]])), shape=(k, k)), directed=False); l = lab[g[:, 0]]; big = np.bincount(l); drop[id_[(big[l] < 3000) & neck[id_]]] = True
    print(f"   {m['name']}: {drop.sum()} faces of the old neck seam dropped"); m["idx"] = F[~drop]


def main(src, dst):
    j, b = glb.read(src); m = {}
    for q in j["meshes"]:
        p = q["primitives"][0]; a = p["attributes"]; g = lambda k: glb.accessor(j, b, a[k]).copy() if k in a else None; m[q["name"]] = dict(name=q["name"], pos=g("POSITION"), nrm=g("NORMAL"), uv=g("TEXCOORD_0"), inside=g("_INSIDE"), idx=glb.accessor(j, b, p["indices"]).reshape(-1, 3).astype(int), material=p["material"])
    for q in ("front_body", "back_body"): tidy_rim(m[q])
    front, S = new_front(m["front_body"]); front["material"] = m["front_body"]["material"]
    C = [collar(m, S, [front, m["back_body"]]), strip(S, *UNDER, UL, .0011, TOP + .0011, END + .004), strip(S, *FLAP, FL, .0013, TOP + .0011, END)]; W = []
    for x, y in BUTTONS:
        n = S.n(np.array(x), np.array(y)); D, T = button(S.at(np.array(x), np.array(y)) + np.array([0, 0, .0031]), n); W.append(D); C.append(T)
    def seam(xf, y0, y1, L, u, half): y = np.linspace(y0, y1, 120); x = xf(y); n = S.n(x, y); W.append(stitches(S.at(x, y) + np.array([0, 0, 1.]) * L(u, y)[:, None] + n * (half + .00012), n))
    e = .0022; seam(lambda y: UNDER[0](y) + e, END + .008, TOP - e, UL, .1, .0011); seam(lambda y: UNDER[1](y) - e, .628, TOP - e, UL, .9, .0011); seam(lambda y: FLAP[0](y) + e, END + e, TOP - e, FL, .1, .0013); seam(lambda y: FLAP[1](y) - e, END + e, TOP - e, FL, .9, .0013)
    for yc in (END + .0085, END + e): x = np.linspace(FLAP[0](yc) + e, FLAP[1](yc) - e, 40); y = np.full_like(x, yc); n = S.n(x, y); W.append(stitches(S.at(x, y) + [0, 0, 1.] * FL(np.linspace(.1, .9, 40), y)[:, None] + n * .00142, n))
    out = []
    for n in (q["name"] for q in j["meshes"]):
        if n == "front_body": out.append(front)
        elif n == "collar": X, N, F = join(*C); out.append(dict(name=n, pos=X, nrm=N, uv=np.full((len(X), 2), .5), idx=F, inside=None, material=m[n]["material"])); X, N, F = join(*W); out.append(dict(name="buttons", pos=X, nrm=N, uv=np.full((len(X), 2), .5), idx=F, inside=None, material=m[n]["material"]))
        else: out.append(m[n])
    print("   ", {q["name"]: len(q["idx"]) for q in out}); glb.write(dst, out, j["materials"], extras=j.get("extras"))


if __name__ == "__main__": main(*sys.argv[1:3])
