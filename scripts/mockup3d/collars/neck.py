"""One shared shirt body, and collars that are laid on it.

    python neck.py body <crew-neck-tee.glb> <out body.glb>             the shirt without its neck
    python neck.py whole <shirt.glb> <out.glb>                         a shirt with its own collar: clean folds, sewn hems
    python neck.py <collar id> <crew-neck-tee.glb> <out collar.glb>    the neck of one collar: cloth, collar, trim

Both files are cut from the cleaned crew neck along the same line (`zone`), with the same points, normals and UVs on it,
so the join can't be seen. Meshes in a collar file: front_neck, back_neck (take the front's and the back's design),
collar (collar colour, UV in metres along and across for the rib), accent (second colour: piping).
Shapes are measured from the owner's collar guide (ONIC 12 collars v23): see `View`.
"""
import os, sys
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, "..", "tee"))
import glb
import numpy as np
from scipy.interpolate import CubicSpline, RBFInterpolator
from scipy.ndimage import gaussian_filter1d
from scipy.sparse import coo_matrix, diags
from scipy.spatial import cKDTree

AX = -0.01                                     # the neck's middle, z
unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-15)
smooth = lambda t: (lambda t: t * t * (3 - 2 * t))(np.clip(t, 0, 1))


def faces_out(X, N):
    """Really the outside: some faces under the shoulders are marked outside but look into the shirt."""
    return (N * (unit((X - [0, 0, AX]) * [1, 0, 1]) * .7 + [0, .7, 0])).sum(1) > .15


# ---------------------------------------------------------------- meshes
def load(path):
    j, b = glb.read(path); m = {}
    for q in j["meshes"]:
        p = q["primitives"][0]; a = p["attributes"]; g = lambda k: glb.accessor(j, b, a[k]).astype(float)
        m[q["name"]] = dict(V=np.c_[g("POSITION"), g("NORMAL"), g("TEXCOORD_0"), g("_INSIDE") if "_INSIDE" in a else np.zeros(len(g("POSITION")))], F=glb.accessor(j, b, p["indices"]).reshape(-1, 3).astype(int))
    return m


def split(V, F, f):
    """Cuts triangles along f = 0. Points with the same place get the same cut, whatever mesh they are in."""
    s = np.where(f >= 0, 1, -1); hot = np.abs(s[F].sum(1)) != 3; H = F[hot]
    lone = np.argmax(s[H] == -np.sign(s[H].sum(1))[:, None], 1); r = np.arange(len(H)); p, q, t = H[r, lone], H[r, (lone + 1) % 3], H[r, (lone + 2) % 3]
    def cut(a, b):
        swap = f[a] > f[b]; a, b = np.where(swap, b, a), np.where(swap, a, b); w = (f[a] / (f[a] - f[b]))[:, None]; X = V[a] * (1 - w) + V[b] * w; X[:, 3:6] = unit(X[:, 3:6]); return X
    n = len(V); i, k = n + r, n + len(H) + r; V = np.r_[V, cut(p, q), cut(p, t)]
    F = np.r_[F[~hot], np.c_[p, i, k], np.c_[i, q, t], np.c_[i, t, k]]; side = np.r_[s[F[:(~hot).sum(), 0]], s[p], -s[p], -s[p]]; return V, F, side


def take(V, F): u, i = np.unique(F, return_inverse=True); return V[u], i.reshape(-1, 3)


def zone(name, X):
    """> 0 outside the neck piece. Deep enough in front for the longest zip."""
    depth = 0.175 if name == "front_body" else 0.062; return (X[:, 0] / 0.128) ** 2 + (np.minimum(X[:, 1] - 0.722, 0) / depth) ** 2 - 1


def mesh(name, V, F, mat=0): return dict(name=name, pos=V[:, :3], nrm=V[:, 3:6], uv=V[:, 6:8], idx=F, material=mat, inside=V[:, 8] if V.shape[1] > 8 and name.startswith(("front", "back", "left", "right")) else None)


def save(path, ms): glb.write(path, ms, [{"name": "cloth", "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 0.92}}]); print("   ", {q["name"]: len(q["idx"]) for q in ms}, f"{os.path.getsize(path) / 1e6:.2f} MB")


def cut_neck(m):
    """The body without the neck, and the neck's cloth."""
    body, neck = {}, {}
    for n in ("front_body", "back_body"):
        V, F, s = split(m[n]["V"], m[n]["F"], zone(n, m[n]["V"])); body[n] = take(V, F[s > 0]); neck[n] = take(V, F[s < 0])
    return body, neck


# ---------------------------------------------------------------- the neck's cloth
class Cloth:
    """Front and back of the neck piece as one skin, evened out: no old stitch row, no ripples; its border stays put."""
    def __init__(s, neck):
        s.names = list(neck); s.V = np.concatenate([neck[n][0] for n in s.names]); off = np.cumsum([0] + [len(neck[n][0]) for n in s.names])
        s.F = np.concatenate([neck[n][1] + off[i] for i, n in enumerate(s.names)]); s.part = np.concatenate([np.full(len(neck[n][1]), i) for i, n in enumerate(s.names)])
        z = np.concatenate([zone(n, neck[n][0]) for n in s.names]); _, first, w = np.unique(np.round(s.V[:, :3] / 1e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True); w = w.ravel()
        X = s.V[first, :3]; z = z[first]; G = w[s.F]; n = len(X); E = np.r_[G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]; u, c = np.unique(np.sort(E, 1), axis=0, return_counts=True); u, c = u[u[:, 0] != u[:, 1]], c[u[:, 0] != u[:, 1]]
        rim = np.zeros(n, bool); rim[u[c == 1]] = True
        # Inner points follow all neighbours; points on an open edge only those along the edge.
        ok = ~(rim[u[:, 0]] & rim[u[:, 1]] & (c > 1)); a, b = u[ok].T; into = lambda i, j: ~rim[i] | (rim[j]); r = np.r_[a[into(a, b)], b[into(b, a)]]; q = np.r_[b[into(a, b)], a[into(b, a)]]
        ln = 1 / (np.linalg.norm(X[r] - X[q], axis=1) + 2e-5); A = coo_matrix((ln, (r, q)), shape=(n, n)).tocsr(); d = np.asarray(A.sum(1)).ravel(); A = diags(1 / np.maximum(d, 1e-12)) @ A
        k = (smooth(-z / 0.45) * (d > 0))[:, None]; Y = X.copy()
        for _ in range(160): Y = Y + 0.6 * k * (A @ Y - Y); Y = Y - 0.61 * k * (A @ Y - Y)
        # Only in and out, never sideways: a point that slides along the cloth takes the print with it and straight lines wobble.
        area = lambda Y: (lambda f: unit(sum(coo_matrix((f.ravel(), (np.repeat(G[:, i], 3), np.tile([0, 1, 2], len(G)))), shape=(n, 3)).toarray() for i in range(3))))(np.cross(Y[G[:, 1]] - Y[G[:, 0]], Y[G[:, 2]] - Y[G[:, 0]]))
        M = area(Y); Y = X + M * ((Y - X) * M).sum(1, keepdims=True)
        move = np.linalg.norm(Y - X, axis=1); print(f"   cloth evened out by {np.median(move[k[:, 0] > .5]) * 1e3:.2f} mm, at most {move.max() * 1e3:.1f}")
        N = area(Y); k = smooth(-z / 0.25)[:, None]
        s.V[:, :3] = Y[w]; s.V[:, 3:6] = unit(s.V[:, 3:6] * (1 - k[w]) + N[w] * k[w]); out = (s.V[:, 8] < .5) & faces_out(s.V[:, :3], s.V[:, 3:6]); s.O, s.On = s.V[out, :3], s.V[out, 3:6]; s.tree = cKDTree(s.O); k = (s.V[:, 8] > .5) & faces_out(s.V[:, :3], -s.V[:, 3:6]); s.L, s.Ln = s.V[k, :3], s.V[k, 3:6]; s.ltree = cKDTree(s.L)

    def drop(s, P, rounds=5, lining=False):
        """The point of the outer cloth (or the lining) under P, and the normal there."""
        tree, X, N = (s.ltree, s.L, s.Ln) if lining else (s.tree, s.O, s.On)
        for _ in range(rounds):
            d, i = tree.query(P, k=24); w = np.exp(-(d / (d[:, -1:] * .6 + 1e-9)) ** 2)[..., None]; c = (X[i] * w).sum(1) / w.sum(1); n = unit((N[i] * w).sum(1)); P = P - n * ((P - c) * n).sum(1, keepdims=True)
        return P, n

    def front_z(s, xy):
        """The cloth's z seen from the front."""
        k = (s.On[:, 2] > .15) & (s.O[:, 2] > -.01); t = cKDTree(s.O[k][:, :2]); d, i = t.query(xy, k=16); w = 1 / (d + 2e-4) ** 2; return (s.O[k][i, 2] * w).sum(1) / w.sum(1)

    def trim(s, edge, out, tuck, lining):
        """Takes the cloth inside the neckline away, all but `tuck` of it, which the collar covers; the lining by its own measure."""
        t = cKDTree(edge); d, i = t.query(s.V[:, :3], k=3); w = 1 / (d + 1e-5); w /= w.sum(1, keepdims=True); f = (((s.V[:, None, :3] - edge[i]) * out[i]).sum(-1) * w).sum(1) + (np.where(s.V[:, 8:] > .5, lining[i], tuck[i]) * w).sum(1); f = np.where(d[:, 0] > .05, np.where(s.V[:, 1] > .8, -1, np.sign(f) * .05), f)
        old = s.V; part = np.concatenate([s.part]); V, F, side = split(old, s.F, f); hot = np.abs(np.where(f >= 0, 1, -1)[s.F].sum(1)) != 3; part = np.r_[part[~hot], part[hot], part[hot], part[hot]]; k = side > 0; s.V, s.F, s.part = V, F[k], part[k]

    def pieces(s, extra): return [mesh(n.replace("body", "neck"), *join([take(s.V, s.F[s.part == i])] + extra.get(n, []))) for i, n in enumerate(s.names)]


def join(P): o = np.cumsum([0] + [len(p[0]) for p in P]); return np.concatenate([p[0] for p in P]), np.concatenate([p[1] + o[i] for i, p in enumerate(P)])


# ---------------------------------------------------------------- collar parts
def crew_ring(m):
    """The crew neck's own seam and top edge round the neck, the same left and right, for the sides and the back."""
    X = m["collar"]["V"][:, :3]; az = np.degrees(np.arctan2(np.abs(X[:, 0]), X[:, 2] - AX)); r = np.hypot(X[:, 0], X[:, 2] - AX); A = np.arange(0, 181, 5.); R = []
    B = np.concatenate([m[n]["V"] for n in ("front_body", "back_body")]); key = lambda P: list(map(tuple, np.round(P / 1e-6).astype(np.int64))); c = set(key(X)); hit = np.array([k in c for k in key(B[:, :3])]); Q = B[hit]
    qa = np.degrees(np.arctan2(np.abs(Q[:, 0]), Q[:, 2] - AX)); qr = np.hypot(Q[:, 0], Q[:, 2] - AX); o = (Q[:, 8] < .5) & faces_out(Q[:, :3], Q[:, 3:6])
    for a in A:             # every 5 degrees
        k = np.abs(az - a) < 3; t = np.argsort(-X[k, 1])[:12]; e = (np.abs(qa - a) < 3) & o; R.append([r[k][t].mean(), X[k, 1][t].mean(), np.median(qr[e]), np.median(Q[e, 1])])
    R = gaussian_filter1d(np.array(R), 1.2, axis=0, mode="mirror"); p = lambda r, y: np.c_[r * np.sin(np.radians(A)), y, AX + r * np.cos(np.radians(A))]; return dict(az=A, top=p(R[:, 0], R[:, 1]), seam=p(R[:, 2], R[:, 3]))


def arm(cloth, ring, front, side, sign, n, back_at=90):
    """One arm of the collar, from its front end to the middle of the back. front: pairs (outer edge x, y, top edge x, y)
    seen from the front. Returns outer edge O, top edge T and the cloth's normal along it, n sections."""
    A = ring["az"]; k = A >= back_at; S, T = ring["seam"][k] * [sign, 1, 1], ring["top"][k] * [sign, 1, 1]; out = unit((S - [0, 0, AX]) * [1, 0, 1]); S = cloth.drop(S + out * .0022)[0]
    q = np.array(front, float); o = np.c_[q[:, :2], cloth.front_z(q[:, :2])]; t = np.c_[q[:, 2:], side(q[:, 2:])]; O, T = np.r_[o, S], np.r_[t, T]
    P = np.r_[O, O[-2:-5:-1] * [-1, 1, 1]], np.r_[T, T[-2:-5:-1] * [-1, 1, 1]]; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff((P[0] + P[1]) / 2, axis=0), axis=1))]; end = l[len(O) - 1]; s = np.linspace(0, end, n)
    O, T = (CubicSpline(l, Z)(s) for Z in P); return O, T, s


def even(Z, sig, mirror=-1):
    """Smooths along the collar, keeping the front end and the middle of the back."""
    G = gaussian_filter1d(np.r_[2 * Z[0] - Z[sig * 4:0:-1], Z, Z[-2:-sig * 4 - 2:-1] * [-1, 1, 1]], sig, axis=0); return G[sig * 4:sig * 4 + len(Z)]


class View:
    """The app's own front camera, set against a close-up of the guide: a pixel of the photo is a ray onto the shirt."""
    def __init__(s, ring, mid=437.0, top=109.5, side=180.0):
        r = .495; dist = r / np.sin(np.radians(15)) * .8; s.at = np.array([0, .375, 0]); s.eye = s.at + dist * np.array([0, np.sin(.1), np.cos(.1)]); s.f = unit(s.at - s.eye); s.r = np.array([1., 0, 0]); s.u = np.cross(s.r, s.f); s.mid = mid
        A = ring["az"]; u, _ = s.flat(ring["top"][A == 90]); s.k = u[0] / side; _, v = s.flat(ring["top"][A == 180]); s.v0 = v[0] + top * s.k
    def flat(s, P): q = P - s.eye; w = q @ s.f; return q @ s.r / w, q @ s.u / w
    def px(s, P): u, v = s.flat(P); return np.c_[s.mid + u / s.k, (s.v0 - v) / s.k]
    def ray(s, px): return unit(s.f + np.outer((px[:, 0] - s.mid) * s.k, s.r) + np.outer(s.v0 - px[:, 1] * s.k, s.u))
    def on(s, px, z):
        """Where the rays meet the surface z(x, y)."""
        d = s.ray(px); w = np.full(len(px), 1.45)
        for _ in range(40): P = s.eye + d * w[:, None]; w = w + .8 * (z(P[:, :2]) - P[:, 2]) / d[:, 2]
        return s.eye + d * w[:, None]


def band(cloth, O, T, nrm, s, low, lift=0., sign=1, flat=.050, base=.0006, thick=.0017, deep=.0044, fold=.0017, cap=.6, slim=False, hem=.003):
    """A folded rib band as one solid: on the cloth outside, over a slim top edge, down inside past the lining's edge.
    Also returns the lines for piping on its outer and inner face, `rim` below the top edge."""
    d = T - O; W = np.linalg.norm(d, axis=1); d = unit(d); t = unit(np.gradient(T, axis=0)); o = np.cross(t, d) * sign; o = unit(o - d * (o * d).sum(1, keepdims=True)); o = even(o, 8, 1); k = smooth((flat - s) / .03)[:, None]; o = unit(o * (1 - k) + nrm * k); o = unit(o - d * (o * d).sum(1, keepdims=True))
    lift = np.broadcast_to(lift, W.shape); k = np.ones_like(W) if slim else smooth((W - .007) / .008); low = low * k - hem * (1 - k); rows = []
    r = np.minimum(fold, W * .48); up = np.minimum(thick, W * .45); e = np.minimum(.0009, W * .3); back = -np.minimum(deep + np.maximum(lift, 0) * 1.2, W * cap)
    put = lambda a, b: O + d * a[:, None] + o * (b + lift)[:, None]; pt = lambda a, b: rows.append(put(a, b)); one = np.ones_like(W)
    pt(one * .0004, -base * 2 - lift); [pt(e * (1 - np.cos(x)), (up + base * 2) * np.sin(x) - base * 2) for x in np.linspace(.25, np.pi / 2, 5)]
    for u in np.linspace(.08, 1, 13): pt(e + (W - r - e) * u, up)
    for x in np.linspace(0, np.pi, 15)[1:]: pt(W - r + r * np.sin(x), up - r + r * np.cos(x))
    c = -d + nrm * (d * nrm).sum(1, keepdims=True); c = unit(even(unit(c), 8, 1)); thin = np.ones_like(W) if slim else smooth((W - .007) / .008); side = lambda a: up - 2 * r + (back - up + 2 * r) * smooth((W - r - a) / np.maximum(W - r, 1e-6) * 1.3)
    # Inside, past the seam, the facing turns to follow the lining (it would come out through the back otherwise).
    def inner(a, rise=0.):
        w = smooth((.006 - a) / .010)[:, None]; A = put(a, side(a))
        if w.max() > 0: L, n = cloth.drop(O - c * a[:, None] - nrm * .004, 4, True); B = even(L + n * ((.0014 - rise) * thin)[:, None], 14); A = A * (1 - w) + B * w
        rows.append(A)
    for u in np.linspace(.06, 1, 22): inner((W - r) * (1 - u) - low * u)
    inner(-low - .0004, .0010); inner(-low + .0006, .0024)
    return np.stack(rows), o, lambda rim, sink: (put(W - rim, up - sink), put(W - rim, side(W - rim) + sink), W)


def skin(P, s, sign):
    """Points, normals, UV (metres along, metres across) and triangles of a loft; the ends are capped."""
    m, n = P.shape[:2]; v = np.r_[np.zeros((1, n)), np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=2), axis=0)]; i = np.arange(m * n).reshape(m, n); a, b, c, d = i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel(); F = np.r_[np.c_[a, b, c], np.c_[a, c, d]]
    if sign < 0: F = F[:, ::-1]
    X = P.reshape(-1, 3); N = normals(X, F); V = np.c_[X, N, np.broadcast_to(s, (m, n)).ravel(), v.ravel()]
    cap = np.c_[np.broadcast_to(P[:, 0].mean(0), (1, 3))]; ring = P[:, 0]; t = unit(P[:, 0].mean(0) - P[:, 3].mean(0)); C = np.c_[np.r_[cap, ring], np.tile(t, (m + 1, 1)), np.full((m + 1, 2), .5)]; g = np.c_[np.zeros(m - 1, int), np.arange(1, m), np.arange(2, m + 1)]; x = np.cross(C[g[:, 1], :3] - C[0, :3], C[g[:, 2], :3] - C[0, :3]).sum(0) @ t; return join([(V, F), (C, g if x > 0 else g[:, ::-1])])


def normals(X, F):
    f = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]]); _, w = np.unique(np.round(X / 1e-7).astype(np.int64), axis=0, return_inverse=True); w = w.ravel(); N = np.zeros((w.max() + 1, 3)); [np.add.at(N, w[F[:, k]], f) for k in range(3)]; return unit(N)[w]


def cord(C, r, caps=True):
    """A round piping along C; r may shrink to nothing at an end."""
    t = unit(np.gradient(C, axis=0)); a = unit(np.cross(t, [0, 1., .3])); b = np.cross(t, a); q = np.linspace(0, 2 * np.pi, 15); P = C + (np.cos(q)[:, None, None] * a + np.sin(q)[:, None, None] * b) * np.broadcast_to(r, len(C))[None, :, None]; m, n = P.shape[:2]; i = np.arange(m * n).reshape(m, n)
    A, B, D, E = i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel(); F = np.r_[np.c_[A, B, D], np.c_[A, D, E]]; X = P.reshape(-1, 3); N = normals(X, F)
    if (N * (X - np.tile(C, (m, 1)))).sum() < 0: F, N = F[:, ::-1], -N
    return np.c_[X, N, np.full((len(X), 2), .5)], F


def stitches(cloth, path, out, off=.0032, dash=.0023, gap=.0013, width=.0009, lift=.00045):
    """A row of stitches on the cloth beside the seam, in the cloth's own print."""
    C, n = cloth.drop(path + out * off); C = gaussian_filter1d(C, 2, axis=0, mode="nearest"); l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]; at = lambda t, Z: np.stack([np.interp(t, l, Z[:, k]) for k in range(Z.shape[1])], -1); k = max(1, round(l[-1] / (dash + gap))); step = l[-1] / k; R = {"front_body": [], "back_body": []}
    near = cKDTree(np.concatenate([cloth.V[np.unique(cloth.F[(cloth.part == i) & (cloth.V[cloth.F, 8].max(1) < .5)]), :3] for i in (0, 1)])); ids = np.concatenate([np.unique(cloth.F[(cloth.part == i) & (cloth.V[cloth.F, 8].max(1) < .5)]) for i in (0, 1)]); own = np.concatenate([np.full(len(np.unique(cloth.F[(cloth.part == i) & (cloth.V[cloth.F, 8].max(1) < .5)])), i) for i in (0, 1)])
    for i in range(k):
        t = np.linspace(i * step, i * step + step - gap, 5); c, m = at(t, C), unit(at(t, n)); b = np.cross(m, unit(np.gradient(c, axis=0))); h = np.array([.1, .8, 1, .8, .1])[:, None] * lift; P = np.stack([c - b * width / 2 - m * .0001, c - b * width / 4 + m * h * .8, c + m * h, c + b * width / 4 + m * h * .8, c + b * width / 2 - m * .0001]); q = np.arange(25).reshape(5, 5); a_, b_, c_, d_ = q[:-1, :-1].ravel(), q[1:, :-1].ravel(), q[1:, 1:].ravel(), q[:-1, 1:].ravel(); F = np.r_[np.c_[a_, b_, c_], np.c_[a_, c_, d_]]; X = P.reshape(-1, 3); N = normals(X, F)
        if (N * np.tile(m, (5, 1))).sum() < 0: F, N = F[:, ::-1], -N
        j = own[near.query(c[2])[1]]; g, q = near.query(X, k=12); w = (own[q] == j) / (g + 2e-4) ** 2; R[cloth.names[j]].append((np.c_[X, N, (cloth.V[ids[q], 6:8] * w[..., None]).sum(1) / w.sum(1, keepdims=True), np.zeros(25)], F))
    return R


def extend(cloth, ring):
    """Where the cloth would be inside the neck opening, seen from the front: runs on from the cloth to the crew's top edge."""
    k = np.where((cloth.On[:, 2] > .2) & (cloth.O[:, 1] > .60) & (np.abs(cloth.O[:, 0]) < .09) & (cloth.O[:, 2] > .0))[0]; k = k[:: max(1, len(k) // 700)]; t = ring["top"][ring["az"] <= 92]; t = np.r_[t, t[1:] * [-1, 1, 1]]; P = np.r_[cloth.O[k], t]; return RBFInterpolator(P[:, :2] / .05, P[:, 2], smoothing=.02, kernel="thin_plate_spline")


# ---------------------------------------------------------------- the collars
def tape(P, o, s, keep, level, high, sign, rows=(2, 7), lift=.0003):
    """The neck tape: a flat band over the facing's lower end, level at both edges, with a stitch line along each."""
    I = P[26:-2]; X = []; ys = level + high * np.array([0, .02, .08, .2, .4, .6, .8, .92, .98, 1]); up = np.array([-.3, .6, .9, 1, 1, 1, 1, .9, .6, -.3]) * .0016; idx = np.where(keep)[0]; end = smooth((np.arange(len(idx)) + 1) / 25)
    for y, h in zip(ys, up): X.append(np.array([[np.interp(-y, -I[:, i, 1], I[:, i, k]) for k in range(3)] for i in idx]) - o[idx] * (h * end)[:, None])
    X = np.stack([even(x, 6) for x in X]); m, n = X.shape[:2]; q = np.arange(m * n).reshape(m, n); a, b, c, d = q[:-1, :-1].ravel(), q[1:, :-1].ravel(), q[1:, 1:].ravel(), q[:-1, 1:].ravel(); F = np.r_[np.c_[a, b, c], np.c_[a, c, d]]; Y = X.reshape(-1, 3); N = normals(Y, F)
    if (N * np.tile(o[idx], (m, 1))).sum() > 0: F, N = F[:, ::-1], -N
    return [(np.c_[Y, N, np.full((len(Y), 2), .5)], F)] + [dashes(X[i], -o[idx], lift=lift) for i in rows]


def dashes(path, nrm, dash=.0021, gap=.0012, width=.0006, lift=.0003):
    """A row of stitches along a line, in the piece's own colour."""
    l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; k = max(1, round(l[-1] / (dash + gap))); step = l[-1] / k; at = lambda t, Z: np.stack([np.interp(t, l, Z[:, j]) for j in range(3)], -1); R = []
    for i in range(k):
        t = np.linspace(i * step, (i + 1) * step - gap, 4); c, m = at(t, path), unit(at(t, nrm)); b = np.cross(m, unit(np.gradient(c, axis=0))); X = np.stack([c - b * width / 2, c + m * lift, c + b * width / 2]); q = np.arange(12).reshape(3, 4); A, B, C, D = q[:-1, :-1].ravel(), q[1:, :-1].ravel(), q[1:, 1:].ravel(), q[:-1, 1:].ravel(); F = np.r_[np.c_[A, B, C], np.c_[A, C, D]]; X = X.reshape(-1, 3); N = normals(X, F)
        if (N * np.tile(m, (3, 1))).sum() < 0: F, N = F[:, ::-1], -N
        R.append((np.c_[X, N, np.full((12, 2), .5)], F))
    return join(R)


def fair(x, y, stiff=3e5):
    """The smoothest curve through measured points that bends one way only: no waves."""
    from scipy.optimize import lsq_linear
    g = np.arange(x.min(), x.max() + 4.5, 4.); h = np.eye(len(g)); A = np.stack([np.interp(x, g, q) for q in h], 1); D3 = np.diff(h, 3, axis=0) * np.sqrt(stiff) / 64
    # unknowns: first value, first slope, and the bends, all of one sign
    n = len(g); B = np.zeros((n, n)); B[:, 0] = 1; B[:, 1] = np.arange(n); [B.__setitem__((slice(k, None), k), np.arange(1, n - k + 1)) for k in range(2, n)]
    f = B @ lsq_linear(np.r_[A @ B, D3 @ B], np.r_[y, np.zeros(len(D3))], (np.r_[-np.inf, -np.inf, np.full(n - 2, -np.inf)], np.r_[np.inf, np.inf, np.zeros(n - 2)])).x; return CubicSpline(g, f)


def crossover(m, cloth, ring):
    """C03: the viewer's right arm lies over the left one; a flat cut closes both at the seam. Piping below the rim."""
    Z = extend(cloth, ring); z = lambda xy: Z(xy / .05); V = View(ring); A = ring["az"]
    # Measured in the photo: the top edge (distance from the middle at each row), one width for the whole band, the flat cut.
    row = np.array([156, 162, 168, 176, 184, 192, 200, 208, 216, 230, 240, 250, 260, 270, 280, 290, 300, 310, 320, 330, 339, 344, 352, 360, 368, 376.]); off = np.array([179.5, 178.5, 176, 172, 166, 161, 154.5, 148, 140.5, 125.5, 115, 104, 92.5, 80.5, 68.5, 56, 43.5, 31, 19, 8.5, 0, -5, -14, -23, -33, -43.]); edge = fair(row, off); WIDE = 53.
    print(f"   top edge: fitted line at most {np.abs(edge(row) - off).max():.1f} px from the photo"); CUT = np.array([[300, 377.5], [389, 379.5], [399, 384.5], [412, 386.3], [430, 387], [448, 386.8], [463, 385.5], [476, 380], [560, 372.]])
    # The back: the crew's ring, its top level as in the photo.
    back = A >= 110; T_ = ring["top"][back].copy(); S_ = ring["seam"][back]; want = np.interp(np.abs(V.px(T_)[:, 0] - V.mid), [0, 135, 150, 165, 176], [109.5, 109.5, 111, 115, 123]); T_[:, 1] += gaussian_filter1d((V.px(T_)[:, 1] - want) * V.k * 1.5, 1, mode="nearest"); S_ = cloth.drop(S_ + unit((S_ - [0, 0, AX]) * [1, 0, 1]) * .0022)[0]
    LEVEL = .7205; TAPE = .0092; C, acc, edges = [], [], []
    for sign, over in ((1, True), (-1, False)):
        r = np.linspace(373.5 if over else 350, 158, 300); x = edge(r); q = np.c_[x, r]; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(q, axis=0), axis=1))]; g = np.linspace(0, l[-1], 340); q = np.c_[np.interp(g, l, x), np.interp(g, l, r)]; t = unit(np.gradient(q, axis=0)); n = np.c_[-t[:, 1], t[:, 0]]; n = n * np.sign(n[:, 1:2])
        h = np.linspace(0, WIDE, 400); px = q[:, None] + n[:, None] * h[None, :, None]; bottom = np.interp(V.mid + sign * px[..., 0], CUT[:, 0], CUT[:, 1]) - (0 if over else 12 * smooth((V.mid + sign * px[..., 0] - 392) / 22)); w = np.where((px[..., 1] >= bottom).any(1), h[np.argmax(px[..., 1] >= bottom, 1)], WIDE); w = np.maximum(w, .8); e = q + n * w[:, None]
        scr = lambda a: np.c_[V.mid + sign * a[:, 0], a[:, 1]]; T, O = V.on(scr(q), z), V.on(scr(e), cloth.front_z); seen = q[:, 1] > 207          # further up the lower edge turns over the shoulder
        zed = np.poly1d(np.polyfit(g, T[:, 2], 3)); T = V.on(scr(q), lambda xy: zed(g))          # its depth is one plain curve: no waves from above or behind
        # the ring joins on, one smooth run from the arm round to the middle of the back
        R, Q = T_ * [sign, 1, 1], S_ * [sign, 1, 1]; f = np.arange(0, 336, 6); fo = f[seen[f]]; lt = np.r_[0, np.cumsum(np.linalg.norm(np.diff(T, axis=0), axis=1))]; P, U = np.r_[T[f], R], np.r_[O[fo], Q]; kt = np.r_[lt[f], lt[f[-1]] + np.cumsum(np.linalg.norm(np.diff(np.r_[T[f[-1:]], R], axis=0), axis=1))]
        ko = np.r_[kt[:len(fo)], kt[len(f):]]; join_ = ko[len(fo) - 1]; mir = lambda Y: np.r_[Y, Y[-2:-6:-1] * [-1, 1, 1]]; km = np.r_[kt, 2 * kt[-1] - kt[-2:-6:-1]]; kq = np.r_[ko, 2 * ko[-1] - ko[-2:-6:-1]]; s = np.arange(0, kt[-1], .00055); s = np.r_[s, kt[-1]]; T2 = CubicSpline(km, mir(P))(s)
        arm_ = s <= join_; O2 = CubicSpline(kq, mir(U))(s); O2[arm_] = np.stack([np.interp(s[arm_], lt, O[:, k]) for k in range(3)], -1); cutend = lt[np.argmax(w >= WIDE - .01)]; T2 = even(T2, 10); far = smooth((s - cutend - .004) / .006)[:, None]; O2 = even(O2, 2) * (1 - far) + even(O2, 12) * far
        # behind the shoulders the band keeps its width: its lower edge is moved along the cloth
        W = np.linalg.norm(T2 - O2, axis=1); front = np.median(W[(s > cutend + .005) & (s < cutend + .03)]); goal = front + (.0205 - front) * smooth((s - join_ - .01) / .06); k = smooth((s - join_ + .018) / .018)
        for _ in range(10): O2 = O2 * (1 - k[:, None]) + even(O2, 14) * k[:, None]; d, nn = cloth.drop(O2); c = unit(O2 - T2); c = unit(c - nn * (c * nn).sum(1, keepdims=True)); W = np.linalg.norm(T2 - O2, axis=1); O2 = O2 + c * (k * (goal - W))[:, None]; O2 = d * k[:, None] + O2 * (1 - k)[:, None] + c * (k * (goal - W))[:, None]
        O2 = O2 * (1 - far) + even(O2, 10) * far; O, n = cloth.drop(O2); O = even(O, 12) * far + O2 * (1 - far); n = unit(even(n, 10, 1)); W = np.linalg.norm(T2 - O, axis=1); print(f"   {'over' if over else 'under'}: width {W[s > cutend + .004].min() * 1e3:.1f} to {W[s > cutend + .004].max() * 1e3:.1f} mm")
        lift = .0009 * smooth((.085 - s) / .05) if over else -.0013 * smooth((.075 - s) / .05)          # the lower arm sinks a little, so the upper one lies nearly flat
        # The facing inside ends level round the back, where the neck tape covers its edge.
        c = unit(O - T2); c = unit(c - n * (c * n).sum(1, keepdims=True)); low = .0030 * (1 if over else smooth((s - .030) / .014)); rear = smooth((.012 - T2[:, 2]) / .03); low = low * (1 - rear) + rear * np.clip((O[:, 1] - LEVEL) / np.maximum(-c[:, 1], .3), .003, .024); low = even(np.c_[low * 0, low, low], 8)[:, 1]
        Q_ = band(cloth, O, T2, n, s, low + .005 * rear, lift, sign)[0]; P, o, line = band(cloth, O, T2, n, s, low - .0065 * rear, lift, sign); C.append(skin(P, s, -sign)); edges.append(np.c_[O, low]); C += tape(Q_, o, s, T2[:, 2] < -.008, LEVEL, TAPE, sign)
        h = O + unit(T2 - O) * .0036 + o * (.0017 + lift)[:, None]; C.append(dashes(h[(s > cutend + .002)], o[(s > cutend + .002)]))
        a, b, W = line(.0034, .0008); ok = W > .0050; acc += [cord(a[ok], .0014), cord(line(.0040, .0010)[1][W > .012], .0017)]
    a, b = edges; i = np.argmin(np.linalg.norm((b - a[0])[:, :3], axis=1)); return C, acc, np.r_[a[::-1], b[i + 1:]]


COLLARS = {"crossover-v": crossover}


def around(R, step=.0015):
    """A closed line in even steps."""
    R = np.r_[R, R[:1]]; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(R[:, :3], axis=0), axis=1))]; g = np.arange(0, l[-1] - step / 2, step); R = np.stack([np.interp(g, l, R[:, k]) for k in range(R.shape[1])], -1); return gaussian_filter1d(R, .8, axis=0, mode="wrap")


def outward(cloth, R):
    """Along a closed neckline: the way from the neck out over the cloth."""
    P, n = cloth.drop(R); t = unit(np.roll(R, -3, 0) - np.roll(R, 3, 0)); o = np.cross(t, n); c = np.array([0, .76, AX]); o = o if (o * (R - c)).sum() > 0 else -o; bad = (o * (R - c)).sum(1) <= 0; assert bad.mean() < .03, R[bad]; return unit(gaussian_filter1d(o, 2, axis=0, mode="wrap"))


def refine(cloth, R, near=.011, rounds=2):
    """Smaller triangles along the seam, so the cut is clean in narrow places; the cloth's outer border keeps its points."""
    t = cKDTree(R)
    for _ in range(rounds):
        V, F = cloth.V, cloth.F; E = np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1); u, w, c = np.unique(E, axis=0, return_inverse=True, return_counts=True); w = w.ravel(); M = V[u].mean(1); d = t.query(M[:, :3])[0]; z = (M[:, 0] / .128) ** 2 + (np.minimum(M[:, 1] - .722, 0) / .062) ** 2; long = np.linalg.norm(V[u[:, 0], :3] - V[u[:, 1], :3], axis=1) > .0008
        hit = (d < near) & long & ~((c == 1) & (d > .008) & (z > .9)); M[:, 3:6] = unit(M[:, 3:6]); idx = np.full(len(u), -1); idx[hit] = len(V) + np.arange(hit.sum()); m = idx[w].reshape(3, -1).T; out, part = [], []
        for bits in range(8):
            k = np.flatnonzero(((m >= 0) * [1, 2, 4]).sum(1) == bits); a, b, c_ = F[k].T; x, y, q = m[k].T
            T = {0: [(a, b, c_)], 1: [(a, x, c_), (x, b, c_)], 2: [(a, b, y), (a, y, c_)], 4: [(a, b, q), (q, b, c_)], 3: [(a, x, c_), (x, y, c_), (x, b, y)], 6: [(a, b, y), (a, y, q), (q, y, c_)], 5: [(a, x, q), (x, b, c_), (x, c_, q)], 7: [(a, x, q), (x, b, y), (q, y, c_), (x, y, q)]}[bits]; out += [np.stack(s, 1) for s in T]; part += [cloth.part[k]] * len(T)
        cloth.V, cloth.F, cloth.part = np.r_[V, M[hit]], np.concatenate(out), np.concatenate(part)


def underlay(old, new, name, wide=.0025, deep=.0003):
    """A narrow strip of the same cloth just under the line where the collar piece meets the body: nothing can shine through the join."""
    V, F = old["V"], old["F"]; f = zone(name, V); E = np.r_[F[:, [0, 1]], F[:, [1, 2]]]; g = np.abs(f[E[:, 0]] - f[E[:, 1]]) / np.maximum(np.linalg.norm(V[E[:, 0], :3] - V[E[:, 1], :3], axis=1), 1e-9); near = np.abs(f) < .2; slope = np.percentile(g[near[E].all(1)], 90)
    k = (f[F].min(1) < wide * slope) & (f[F].max(1) > -wide * slope) & (V[F, 8] < .5).all(1); v, s = take(V, F[k]); v[:, :3] -= v[:, 3:6] * deep; new["F"] = np.r_[new["F"], s + len(new["V"])]; new["V"] = np.r_[new["V"], v]; print(f"   {name}: {k.sum()} faces under the join")


def main(what, src, dst):
    m = load(src)
    if what == "whole":
        import folds, hems
        m = folds.smooth(m, float(os.environ.get("WAVE", folds.WAVE)), whole=True); thread = hems.sew(m); return save(dst, [mesh(n, q["V"], q["F"]) for n, q in m.items()] + [mesh("stitches", *thread)])
    if what == "body":
        import folds
        m = folds.smooth(m, float(os.environ.get("WAVE", folds.WAVE)))
    body, neck = cut_neck(m)
    if what == "body":
        import hems
        b = {**{n: dict(V=v, F=f) for n, (v, f) in body.items()}, **{n: m[n] for n in ("left_sleeve", "right_sleeve")}}; thread = hems.sew(b); [underlay(m[n], b[n], n) for n in ("front_body", "back_body")]; return save(dst, [mesh(n, q["V"], q["F"]) for n, q in b.items()] + [mesh("stitches", *thread)])
    cloth = Cloth(neck); ring = crew_ring(m); more = []
    if what in COLLARS: C, acc, R = COLLARS[what](m, cloth, ring); R = np.c_[R, np.full(len(R), .0022)]
    else:
        import shapes
        N = shapes.build(what, m, cloth, ring); C, acc, R = N.C, N.acc, N.closed(); more = [(k, v) for k, v in (("metal", N.metal), ("buttons", N.white)) if v]
    R = around(R); R, low, tuck = R[:, :3], R[:, 3], R[:, 4]; out = outward(cloth, R); st = stitches(cloth, np.r_[R, R[:1]], np.r_[out, out[:1]])
    if what not in COLLARS:
        for p, off in N.stitch:          # rows beside a zip: along a line given in the photo
            q = np.concatenate([shapes.line(p[i:i + 2], 0, 1.) for i in range(len(p) - 1)]); P = shapes.on_cloth(N, q, 0)[0]; c = q - [0, np.mean([x[1] for x in p])]; o = np.where((q[:, 1:] > p[1][1] - .5), [[0, -1., 0]], np.c_[np.sign(q[:, 0]), q[:, 0] * 0, q[:, 0] * 0]); s2 = stitches(cloth, P, o, off); [st[k].extend(s2[k]) for k in st]
        refine(cloth, R)
        if what == "polo": st = {k: [q for q in v if not (q[0][:, 2].mean() > .03 and abs(q[0][:, 0]).max() < .05)] for k, v in st.items()}          # none under the plackets
    cloth.trim(R, out, tuck, tuck - np.maximum(low - .0060, 0) + np.maximum(-low, 0)); ms = cloth.pieces(st) + [mesh("collar", *join(C))] + ([mesh("accent", *join(acc))] if acc else []) + [mesh(k, *join(v)) for k, v in more]; save(dst, ms)


if __name__ == "__main__": main(*sys.argv[1:4])
