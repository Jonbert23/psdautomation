"""Soft, clean folds for the shirt body: the small bumps and torn fold edges go, the big folds stay.

The whole shirt is one skin here (front, back, sleeves and lining, joined where their points meet). A fairing filter takes
out every wave shorter than about `WAVE` and leaves longer ones alone. Cloth that ends up a little to the side
reads its place in the print anew (`reprint`), so straight lines in a design stay straight. Round the neck nothing moves (nor at the hems' edges): the collars are cut from the same shirt and must keep fitting.
"""
import numpy as np
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
import neck as K

WAVE = .042                 # metres; the shirt is .71 high
NECK = .03                  # over this distance from the neck's cut the filter comes in
PRINT = .09                 # kinks in the print shorter than this go too
SEAM = (.0007, .0009)       # the seams between the pieces: how deep and how wide
GAP = .0012                 # the lining stays at least this far under the cloth


def solver(M): return splu(M.tocsc(), permc_spec="MMD_AT_PLUS_A", diag_pivot_thresh=.01, options=dict(SymmetricMode=True))


def laplacian(X, F):
    """Cotangent weights and each point's area."""
    n = len(X); I, J, W = [], [], []; A = np.zeros(n)
    for a, b, c in ((0, 1, 2), (1, 2, 0), (2, 0, 1)):
        u, v = X[F[:, a]] - X[F[:, c]], X[F[:, b]] - X[F[:, c]]; cr = np.linalg.norm(np.cross(u, v), axis=1); w = np.clip((u * v).sum(1) / np.maximum(cr, 1e-12), .02, 8) / 2
        I += [F[:, a], F[:, b]]; J += [F[:, b], F[:, a]]; W += [w, w]; np.add.at(A, F[:, a], cr / 6); 
    W = coo_matrix((np.concatenate(W), (np.concatenate(I), np.concatenate(J))), (n, n)).tocsr(); return diags(np.asarray(W.sum(1)).ravel()) - W, np.maximum(A, np.median(A) * .05)


def fair(X, F, wave, free, what=None):
    """Waves shorter than `wave` fade out of the cloth itself, or of `what` lies on it; `free` 0 holds a point."""
    L, A = laplacian(X, F); k = (wave / (2 * np.pi)) ** 4; M = diags(A); hold = diags(A * 1e4 * (1 - free) ** 2); return solver(M + hold + k * (L @ diags(free / A) @ L)).solve((M + hold) @ (X if what is None else what))


def plug(m, most=12):
    """Closes pinholes in the cloth, each with a little fan."""
    names = [n for n in m if n.endswith(("body", "sleeve"))]; V = np.concatenate([m[n]["V"] for n in names]); off = np.cumsum([0] + [len(m[n]["V"]) for n in names]); F = np.concatenate([m[n]["F"] + o for n, o in zip(names, off)]); part = np.concatenate([np.full(len(m[n]["F"]), i) for i, n in enumerate(names)])
    w = np.unique(np.round(V[:, :3] / 1e-6).astype(np.int64), axis=0, return_inverse=True)[1].ravel(); G = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]; H = w[G]; part = np.tile(part, 3); _, e, c = np.unique(np.sort(H, 1), axis=0, return_inverse=True, return_counts=True); k = (c[e.ravel()] == 1) & (H[:, 0] != H[:, 1]); G, H, part = G[k], H[k], part[k]; n = w.max() + 1; _, l = connected_components(coo_matrix((np.ones(len(H)), H.T), (n, n)), directed=False); l = l[H[:, 0]]; done = 0
    for a in np.unique(l):
        q = np.flatnonzero(l == a)
        if len(q) < 3 or len(q) > most or (np.bincount(np.unique(H[q], return_inverse=True)[1].ravel()) != 2).any(): continue
        done += 1; g = np.unique(G[q]); mid = V[g, :3].mean(0)
        for p in np.unique(part[q]):
            z = G[q[part[q] == p]]; x = V[np.unique(z)].mean(0); x[:3] = mid; x[3:6] = K.unit(x[3:6]); x[8] = V[g, 8].mean() > .5; M = m[names[p]]; M["F"] = np.r_[M["F"], np.c_[z[:, 1] - off[p], z[:, 0] - off[p], np.full(len(z), len(M["V"]))]]; M["V"] = np.r_[M["V"], x[None]]
    print(f"   {done} pinholes closed"); return m


def mend(m, near=None):
    """The model has two small tunnels in an armpit, where the outside cloth runs straight into the lining (so the lining showed from
    outside, and the seam ended there). Both layers are cut apart along each tunnel's rim and closed.
    `near` (a whole shirt): how far a point is from the nearest opening; there cloth and lining do meet."""
    names = [n for n in m if n.endswith(("body", "sleeve"))]; V = np.concatenate([m[n]["V"] for n in names]); off = np.cumsum([0] + [len(m[n]["V"]) for n in names]); F = np.concatenate([m[n]["F"] + o for n, o in zip(names, off)]); part = np.concatenate([np.full(len(m[n]["F"]), i) for i, n in enumerate(names)])
    w = np.unique(np.round(V[:, :3] / 1e-6).astype(np.int64), axis=0, return_inverse=True)[1].ravel(); G = w[F]; inner = V[F, 8].mean(1) > .5; X = np.zeros((w.max() + 1, 3)); X[w] = V[:, :3]
    H = np.concatenate([G[:, [0, 1]], G[:, [1, 2]], G[:, [2, 0]]]); own = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); f = np.tile(np.arange(len(F)), 3); _, e = np.unique(np.sort(H, 1), axis=0, return_inverse=True); e = e.ravel(); mixed = (np.bincount(e, inner[f]) > 0) & (np.bincount(e, ~inner[f]) > 0)
    c = X[H].mean(1); where = (c[:, 1] > .46) & (c[:, 1] < .60) & (np.abs(c[:, 0]) < .195) if near is None else near(c) > .03; rim = np.flatnonzero(mixed[e] & where & (H[:, 0] != H[:, 1])); a = H[rim]; n, lab = connected_components(coo_matrix((np.ones(len(a)), a.T), (len(X),) * 2), directed=False); lab = lab[a[:, 0]]; Vn, Fn, Pn = [V], [], []; top = len(V); gone = 0
    for l in np.unique(lab):
        k = rim[lab == l]; pts = np.unique(H[k]); gone += 1; mid = X[pts].mean(0)
        for side in (False, True):
            touch = np.flatnonzero((inner == side) & np.isin(G, pts).any(1)); old = np.unique(F[touch][np.isin(G[touch], pts)]); C = np.concatenate(Vn)[old].copy(); C[:, 8] = side; push = np.zeros(3)
            if side: push = K.unit(C[:, 3:6].mean(0)) * .0015; C[:, :3] += push
            new = np.arange(top, top + len(old)); top += len(old); Vn.append(C); swap = lambda q: np.where(np.isin(q, old), new[np.searchsorted(old, q).clip(0, len(old) - 1)], q); F[touch] = swap(F[touch])
            s = k[inner[f[k]] == side]; ab = own[s]; ab = swap(ab); ps = part[f[s]]
            for p in np.unique(ps):
                q = ab[ps == p]; c_ = np.concatenate(Vn)[np.unique(q)].mean(0); c_[:3] = mid + push; c_[3:6] = K.unit(c_[3:6]); c_[8] = side; Vn.append(c_[None]); Fn.append(np.c_[q[:, 1], q[:, 0], np.full(len(q), top)]); Pn.append(np.full(len(q), p)); top += 1
    V = np.concatenate(Vn); F = np.r_[F, np.concatenate(Fn)] if Fn else F; part = np.concatenate([part] + Pn); print(f"   {gone} tunnels between cloth and lining closed")
    for i, n in enumerate(names): v, f_ = K.take(V, F[part == i]); m[n] = dict(V=v, F=f_)
    return m


def local_print(P, uv, N, Q, M, near, k=56, width=.0055):
    """The print at the points Q (normals M), read from the cloth P around each: a flat local fit, so it is as even as the cloth is.
    `near` is where each point was in the print: cloth of another fold close by is left out."""
    out = np.empty((len(Q), 2)); t = cKDTree(P)
    for s in range(0, len(Q), 20000):
        q, n0 = Q[s:s + 20000], near[s:s + 20000]; d, i = t.query(q, k=k); D = (P[i] - q[:, None]) / width; h = np.maximum(d[:, 11:12] / 1.2, width)
        w = np.exp(-.5 * (d / h) ** 2) * ((N[i] * M[s:s + 20000, None]).sum(-1) > .1) * (np.linalg.norm((uv[i] - n0[:, None]) * [.7, .7], axis=2) < .03) + 1e-9
        A = np.concatenate([np.ones(D.shape[:2] + (1,)), D], 2); G = np.einsum("nki,nk,nkj->nij", A, w, A); G += np.einsum("n,ij->nij", w.sum(1), np.diag([0, .02, .02, .02]))
        out[s:s + 20000] = n0 + np.linalg.solve(G, np.einsum("nki,nk,nkc->nic", A, w, uv[i] - n0[:, None]))[:, 0]
    return out


def reprint(old, new, free):
    """Gives the smoothed piece `new` the print of the cloth that lay where each of its points is now."""
    v = new.copy()
    for side in (False, True):
        k = (old[:, 8] > .5) == side
        if k.sum() > 60: t = K.smooth(free[k] * 4)[:, None]; v[k, 6:8] = old[k, 6:8] * (1 - t) + np.clip(local_print(old[k, :3], old[k, 6:8], old[k, 3:6], new[k, :3], new[k, 3:6], old[k, 6:8]), np.minimum(old[:, 6:8].min(0), .001), np.maximum(old[:, 6:8].max(0), .999)) * t
    return v


def even(v, F, free, wave=PRINT):
    """Takes the kinks out of the upright lines at the sides of the body, where they run over the folds. Level lines and the middle are
    straight already; at the seams nothing moves, so front and back keep meeting."""
    F = F[v[F, 8].max(1) < .5]; _, first, w = np.unique(np.round(v[:, :3] / 1e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True); w = w.ravel(); G = w[F]; G = G[(G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 2] != G[:, 0])]
    u, g = np.unique(G, return_inverse=True); uv = np.zeros((len(first), 2)); uv[w] = v[:, 6:8]; f = np.ones(len(first)); np.minimum.at(f, w, free); new = uv.copy(); new[u] = fair(v[first[u], :3], g.reshape(-1, 3), wave, f[u], uv[u]); k = (v[:, 8] < .5) & np.isin(w, u); v = v.copy(); s = K.smooth((np.abs(v[k, 0]) - .085) / .055); v[k, 6] = np.clip(v[k, 6] * (1 - s) + new[w[k], 0] * s, min(v[:, 6].min(), .001), max(v[:, 6].max(), .999)); return v


def calm(v, free, wide=.011, k=170):
    """Level, even print where tight folds were opened: round each point a gently curved sheet through the print, wider than `local_print`
    and deaf to points that stand out. `free` 0..1 says how much of it each point takes."""
    o = np.flatnonzero(v[:, 8] < .5); P = v[o]; _, s = np.unique(np.round(np.c_[P[:, :3] / .0016, P[:, 6:8] / .08]).astype(int), axis=0, return_index=True); C = P[s]; t = cKDTree(C[:, :3]); ask = o[free[o] > 0]; _, first, back = np.unique(np.round(np.c_[v[ask, :3] / 1e-6, v[ask, 6:8] / .05]).astype(np.int64), axis=0, return_index=True, return_inverse=True); q = v[ask[first]]; out = np.empty((len(q), 2))
    for a in range(0, len(q), 4000):
        p = q[a:a + 4000]; d, i = t.query(p[:, :3], k=min(k, len(C))); D = C[i]; X = (D[:, :, :3] - p[:, None, :3]) / wide; n = p[:, 3:6]; e = K.unit(np.cross(n, np.where(np.abs(n[:, 1:2]) < .8, [[0, 1., 0]], [[1., 0, 0]]))); g = np.cross(n, e); x, y = (X * e[:, None]).sum(2), (X * g[:, None]).sum(2); dv = D[:, :, 6:8] - p[:, None, 6:8]
        w = np.exp(-.5 * (d / wide) ** 2) * ((D[:, :, 3:6] * n[:, None]).sum(2) > .25) * (np.abs(dv).max(2) < .14) + 1e-9; A = np.stack([np.ones_like(x), x, y, x * x, x * y, y * y], -1); z = w
        for _ in range(5):
            G = np.einsum("nki,nk,nkj->nij", A, z, A) + np.einsum("n,ij->nij", z.sum(1), np.diag([0, .002, .002, .02, .02, .02])); co = np.linalg.solve(G, np.einsum("nki,nk,nkc->nic", A, z, dv)); e_ = np.linalg.norm(dv - A @ co, axis=2); m = np.maximum((e_ * w).sum(1) / w.sum(1), 3e-4)[:, None]; z = w / (1 + (e_ / m) ** 2) ** 2
        out[a:a + 4000] = p[:, 6:8] + co[:, 0]
    f = free[ask][:, None]; v = v.copy(); lo, hi = np.minimum(v[:, 6:8].min(0), .001), np.maximum(v[:, 6:8].max(0), .999); v[ask, 6:8] = v[ask, 6:8] * (1 - f) + np.clip(out[back.ravel()], lo, hi) * f; return v


class Openings:
    """For a shirt that keeps its own collar: how far a point is from the collar, and from the nearest edge (bottom, cuffs)."""
    def __init__(s, m):
        import hems
        s.collar = cKDTree(m["collar"]["V"][:, :3]); s.edge = [hems.edge_of(m, n, a) for n, a in ((("front_body", "back_body"), (0, 1, 0)), (("left_sleeve",), None), (("right_sleeve",), None))]
    def hem(s, X, name=None): return s.edge[0 if name.endswith("body") else 1 if name.startswith("left") else 2](X)
    def neck(s, X): return s.collar.query(X)[0]
    def __call__(s, X):
        d = np.minimum(s.neck(X), np.abs(s.edge[0](X))); arm = np.abs(X[:, 0]) > .17
        for i in (1, 2): h = s.edge[i](X); d = np.where(arm & (np.sign(X[:, 0]) == s.edge[i].side), np.minimum(d, np.abs(h)), d)
        return d


def smooth(m, wave=WAVE, whole=False):
    """Smooths front_body, back_body and both sleeves of the full shirt, in place. `whole`: the shirt keeps its own collar."""
    near = Openings(m) if whole else None; m = mend(plug(m) if whole else m, near); names = [n for n in m if n.endswith(("body", "sleeve"))]; V = np.concatenate([m[n]["V"] for n in names]); off = np.cumsum([0] + [len(m[n]["V"]) for n in names]); F = np.concatenate([m[n]["F"] + o for n, o in zip(names, off)])
    _, first, w = np.unique(np.round(V[:, :3] / 1e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True); w = w.ravel(); X = V[first, :3]; G = w[F]; G = G[(G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 2] != G[:, 0])]
    z = np.full(len(X), 1.)                       # how far outside the neck's cut, in metres
    for i, n in enumerate(names):
        if whole: np.minimum.at(z, w[off[i]:off[i + 1]], near.neck(m[n]["V"][:, :3]))
        elif n.endswith("body"): P = m[n]["V"]; f = K.zone(n, P); depth = .175 if n == "front_body" else .062; g = np.hypot(2 * P[:, 0] / .128 ** 2, 2 * np.minimum(P[:, 1] - .722, 0) / depth ** 2); np.minimum.at(z, w[off[i]:off[i + 1]], f / np.maximum(g, 8))
    hem = np.full(len(X), 1.)                     # height above the nearest opening: the hems are laid new afterwards, their edges stay
    for i, n in enumerate(names): np.minimum.at(hem, w[off[i]:off[i + 1]], near.hem(m[n]["V"][:, :3], n) if whole else (.998 - m[n]["V"][:, 7]) * (.704 if n.endswith("body") else .215))
    free = K.smooth((z - .004) / NECK) * K.smooth((hem - .014) / .020); inside = np.zeros(len(X)); np.maximum.at(inside, w, V[:, 8]); owner = np.zeros((len(X), len(names)), bool)
    for i in range(len(names)): owner[w[off[i]:off[i + 1]], i] = True
    Y = fair(X, G, wave, free); sewn = (owner.sum(1) > 1) & (inside < .5)
    for a, b in ((.11, .7), (.11, .5)): Y = fair(straighten(Y, G, sewn, free, a), G, wave * b, free)      # each round measures the calmer cloth anew
    Y = straighten(Y, G, sewn, free, .07, .006); Y = patch(Y, G, [w[m[n]["F"] + o] for n, o in zip(names, off)], sewn, free); Y[free == 0] = X[free == 0]
    N = K.normals(Y, G); ib = [i for i, n in enumerate(names) if n.endswith("body")]; both = owner[:, ib].all(1)          # where front and back meet
    for i, n in enumerate(names):
        k = w[off[i]:off[i + 1]]; v = m[n]["V"].copy(); t = K.smooth(free[k] * 2)[:, None]; v[:, :3] = Y[k]; v[:, 3:6] = K.unit(v[:, 3:6] * (1 - t) + N[k] * t); v = reprint(m[n]["V"], v, free[k]); v = even(v, m[n]["F"], free[k] * ~sewn[k]) if n.endswith("body") else v
        if whole:
            f = free[k] * (K.smooth((np.abs(v[:, 0]) - .09) / .04) * K.smooth((cKDTree(Y[both]).query(v[:, :3])[0] - .004) / .016) if n.endswith("body") else 1); v = calm(v, f)
        m[n] = dict(V=v, F=m[n]["F"])
    d = np.linalg.norm(Y - X, axis=1); print(f"   folds: cloth moved {np.median(d) * 1e3:.2f} mm in the middle, {np.percentile(d, 99) * 1e3:.1f} mm at most places, {d.max() * 1e3:.1f} mm at worst; neck held {(free == 0).sum()} points")
    return seams(m, names, near)


def straighten(X, F, on, free, wave, reach=.009):
    """Takes the wobble out of the seam lines; the cloth beside them comes along, less and less over `reach`."""
    L, A = laplacian(X, F); E = np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1); u, c = np.unique(E, axis=0, return_counts=True); u = u[on[u].all(1)]; s = np.unique(u); at = np.full(len(X), -1); at[s] = np.arange(len(s)); a, b = at[u].T; n = len(s)
    l = np.maximum(np.linalg.norm(X[u[:, 0]] - X[u[:, 1]], axis=1), 2e-4); W = coo_matrix((np.r_[1 / l, 1 / l], (np.r_[a, b], np.r_[b, a])), (n, n)).tocsr(); L1 = diags(np.asarray(W.sum(1)).ravel()) - W; M = np.zeros(n); np.add.at(M, a, l / 2); np.add.at(M, b, l / 2)
    f = free[s]; H = diags(M) + diags(M * 1e4 * (1 - f) ** 2); T = solver(H + (wave / 2 / np.pi) ** 4 * (L1 @ diags(f / M) @ L1)).solve(H @ X[s]) - X[s]; T *= f[:, None]; print(f"   seam lines straightened by {np.median(np.linalg.norm(T, axis=1)) * 1e3:.2f} mm, {np.linalg.norm(T, axis=1).max() * 1e3:.1f} mm at worst")
    hold = np.zeros(len(X)); hold[s] = 1e6; D = np.zeros_like(X); D[s] = T; return X + solver(L + diags(A / reach ** 2) + diags(hold)).solve(hold[:, None] * D) * free[:, None]


def patch(X, F, pieces, sewn, free, reach=.003):
    """Knots where the cloth is folded over itself can't be filtered: they are laid new, as flat as the cloth round them allows."""
    for turn in range(2):
        bad = np.zeros(len(X), bool)
        for f in pieces:
            f = f[(f[:, 0] != f[:, 1]) & (f[:, 1] != f[:, 2]) & (f[:, 2] != f[:, 0])]; c = np.cross(X[f[:, 1]] - X[f[:, 0]], X[f[:, 2]] - X[f[:, 0]]); N = np.zeros_like(X); [np.add.at(N, f[:, k], c) for k in range(3)]
            e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]; W = coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (len(X),) * 2).tocsr(); N = K.unit(N); u = np.zeros(len(X), bool); u[f.ravel()] = True
            for _ in range(25): N[u] = K.unit((N + .5 * (W @ N))[u])
            k = (K.unit(c) * K.unit(N[f].mean(1))).sum(1) < .35; bad[f[k].ravel()] = True
        bad &= free > .05
        if not bad.any(): break
        grow = cKDTree(X[bad]).query(X)[0] < reach * (1 + turn); b = np.flatnonzero(grow & ~sewn & (free > .05)); e = np.unique(np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1), axis=0); W = coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (len(X),) * 2).tocsr(); n = np.maximum(np.asarray(W.sum(1)).ravel(), 1); L = diags(np.ones(len(X))) - diags(1 / n) @ W; Q = (L.T @ L).tocsr()[b]; rest = np.ones(len(X), bool); rest[b] = False; X = X.copy(); X[b] = solver(Q[:, b] + diags(np.full(len(b), 1e-6))).solve(1e-6 * X[b] - Q[:, rest] @ X[rest]); print(f"   {bad.sum()} points in knots, {len(b)} laid new")
    return X


def tuck(V, F, flat):
    """The lining stays under the cloth it lies back to back with (not the other side of an armpit)."""
    o = V[:, 8] < .5; t = cKDTree(V[o, :3]); N = V[o, 3:6]; P = V[o, :3]; w = np.unique(np.round(V[:, :3] / 1e-6).astype(np.int64), axis=0, return_inverse=True)[1].ravel(); low = np.ones(w.max() + 1); np.minimum.at(low, w, V[:, 8]); k = np.flatnonzero(low[w] > .5); moved = 0     # not where cloth and lining share an edge
    for _ in range(3):
        d, q = t.query(V[k, :3], k=6); gap = ((P[q] - V[k, None, :3]) * N[q]).sum(-1); near = (d < .005) & ((N[q] * V[k, None, 3:6]).sum(-1) < -.5); gap = np.where(near, gap, 1).min(1); push = np.clip(GAP - gap, 0, .003) * flat[k]; best = N[np.take_along_axis(q, np.argmax(near, 1)[:, None], 1)[:, 0]]; V[k, :3] -= best * push[:, None]; moved = max(moved, (push > 1e-4).sum())
    print(f"   lining tucked in at {moved} of {len(k)} points"); return V


def seams(m, names, near=None):
    """One fine, even groove wherever two pieces are sewn together: round the armholes and down the sides."""
    key = lambda V: [tuple(k) for k in np.round(V[:, :3] / 1e-6).astype(np.int64)]; owner = {}
    for i, n in enumerate(names):
        for k, inside in zip(key(m[n]["V"]), m[n]["V"][:, 8]):
            if inside < .5: owner.setdefault(k, set()).add(i)
    P, O = [], []; side = {}                     # O: how open the seam is, 1 flat to 0 folded shut (in the armpits)
    for n in names:
        V = m[n]["V"]; N = K.normals(V[:, :3], m[n]["F"])
        for k, q, inside in zip(key(V), N, V[:, 8]):
            if inside < .5 and len(owner[k]) > 1: side.setdefault(k, []).append(q)
    for i, n in enumerate(names):
        V, F = m[n]["V"], m[n]["F"]; ks = key(V); s = np.array([len(owner.get(k, ())) > 1 for k in ks]); opened = np.array([min(a @ b for a in side[k] for b in side[k]) if k in side else 1. for k in ks]); E = np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1); u, c = np.unique(E, axis=0, return_counts=True); u = u[(c == 1) & s[u].all(1)]; P += [V[u[:, 0], :3] * (1 - q) + V[u[:, 1], :3] * q for q in np.linspace(0, 1, 12)]; O += [opened[u].min(1)] * 12
    P, O = np.concatenate(P), np.concatenate(O); line = cKDTree(P); O = K.smooth((np.array([O[i].mean() for i in line.query_ball_point(P, .005)]) - .3) / .5); deep, wide = SEAM; open_ = (lambda X: K.smooth((np.abs(X[:, 0]) - .145) / .02)) if near is None else lambda X: K.smooth((near.neck(X) - .002) / .006); away = lambda X: line.query(X)[0] + .02 * (1 - open_(X))     # never into the neck's cut
    for n in names:
        V, F = m[n]["V"], m[n]["F"]
        for w in (.45, .9, 1.5, 2.4):
            f = away(V[:, :3]) - w * wide; f[np.abs(f) < 2e-5] = 2e-5; V, F, _ = K.split(V, F, f); F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 2] != F[:, 0])]
        m[n] = dict(V=V, F=F)
    V = np.concatenate([m[n]["V"] for n in names]); off = np.cumsum([0] + [len(m[n]["V"]) for n in names]); F = np.concatenate([m[n]["F"] + o for n, o in zip(names, off)]); N = K.normals(V[:, :3], F); d = away(V[:, :3]); hit = (d < 3 * wide) & (V[:, 8] < .5); V[hit, :3] -= N[hit] * (deep * np.exp(-(d[hit] / wide) ** 2) * O[line.query(V[hit, :3])[1]])[:, None]; guard = open_(V[:, :3]); free = guard > 0; q, j = line.query(V[:, :3]); flat = np.where(q < .012, O[j], 1); U = tuck(V.copy(), F, flat); V[free, :3] = U[free, :3]; N = K.normals(V[:, :3], F); alone = np.concatenate([K.normals(V[off[i]:off[i + 1], :3], m[n]["F"]) for i, n in enumerate(names)]); N = K.unit(N * flat[:, None] + alone * (1 - flat[:, None])); by = (q < .012) & free; V[by, 3:6] = K.unit(V[by, 3:6] * (1 - guard[by, None]) + N[by] * guard[by, None])
    # deep in the armpits the shading is taken from the cloth around, so no tiny facet catches the light
    fold = (1 - np.where(q < .025, O[j], 1)) * K.smooth(2 * (1 - q / .025)) * guard
    for i, n in enumerate(names):
        s = slice(off[i], off[i + 1]); f = m[n]["F"]; w = np.unique(np.c_[np.round(V[s, :3] / 1e-6).astype(np.int64), V[s, 8] > .5], axis=0, return_inverse=True)[1].ravel(); f = w[f]; c = w.max() + 1; e = np.r_[f[:, [0, 1]], f[:, [1, 2]], f[:, [2, 0]]]; W = coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), (c, c)).tocsr(); B = np.zeros((c, 3)); B[w] = V[s, 3:6]
        for _ in range(60): B = K.unit(B + W @ B)
        V[s, 3:6] = K.unit(V[s, 3:6] * (1 - fold[s, None]) + B[w] * fold[s, None])
    for i, n in enumerate(names): m[n] = dict(V=V[off[i]:off[i + 1]], F=m[n]["F"])
    return m
