"""Puts the 12 collars on another shirt (raglan, long sleeve).

The collar pieces stay exactly as approved on the T-shirt. The other shirt's cloth is eased into the T-shirt's neck shape, and the
cloth round each collar gets that shirt's own print and seams.

    python dress.py body <shirt.glb> <body.glb>                     the shirt without its neck, shoulders eased to the T-shirt's
    python dress.py necks <shirt.glb> <out folder> [collar file...]  the cloth round each collar, for that shirt
"""
import os
import sys
import numpy as np
from concurrent.futures import ProcessPoolExecutor
from scipy.sparse import coo_matrix, diags
from scipy.sparse.linalg import splu
from scipy.spatial import cKDTree
import folds
import neck as K

unit, smooth, zone = K.unit, K.smooth, K.zone
M = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../../public/models/")
PARTS = ("front_body", "back_body", "left_sleeve", "right_sleeve")
NECK = dict(front_body="front_neck", back_body="back_neck", left_sleeve="left_neck", right_sleeve="right_neck")
FADE = .085                 # over this distance outside the neck the shirt goes back to its own shape
SHOULDER = (.47, .63)       # a shirt with other shoulders gets the T-shirt's: none of it at the first height, all of it at the second
SINK = .00035               # the shirt's cloth runs on under the neck piece, this deep
COLLARS = ("crew-neck", "classic-v", "crossover-v", "v-insert", "angular-v", "mandarin", "open-polo", "v-polo", "zip-polo", "polo", "chinese-collar", "angular-polo")


class Tee:
    """The T-shirt's cloth round the neck: what every collar was made for."""
    def __init__(s):
        c, b = K.load(M + "crew-neck.glb"), K.load(M + "shirt-body.glb"); P, f = [], []
        for n in ("front_body", "back_body"):
            V = b[n]["V"]; g = far(n, V); P += [c[NECK[n]]["V"], V[g > -2e-5]]; f += [far(n, c[NECK[n]]["V"]), g[g > -2e-5]]          # not the strip under the join
        for n in ("left_sleeve", "right_sleeve"): P.append(b[n]["V"]); f.append(np.full(len(b[n]["V"]), .2))
        V, f = np.concatenate(P), np.concatenate(f); ok = V[:, 1] > .40; V, f = V[ok], f[ok]; s.side = {}; s.line = cKDTree(V[np.abs(f) < 3e-4, :3]); s.plain = None
        A, B = (b[n]["V"][(b[n]["V"][:, 1] > .5) & (b[n]["V"][:, 8] < .5), :3] for n in ("front_body", "back_body")); s.sew = cKDTree(np.concatenate([b_[(cKDTree(a_).query(b_)[0] < 1e-6) & (b_[:, 1] > .6) & (np.abs(b_[:, 0]) > .1)] for a_, b_ in ((A, B), [c[n]["V"][c[n]["V"][:, 8] < .5, :3] for n in ("front_neck", "back_neck")])])); by = (s.sew.query(V[:, :3])[0] < .006) & (V[:, 8] < .5)
        # its shoulder seam is not this shirt's: the cloth runs smoothly over it
        W, g = V[~by & (V[:, 8] < .5)], f[~by & (V[:, 8] < .5)]; _, i = np.unique(np.round(W[:, :3] / .002), axis=0, return_index=True); s.plain = (W[i], g[i], cKDTree(W[i, :3])); V, f = V[~by | (np.abs(f) < 2e-5)], f[~by | (np.abs(f) < 2e-5)]; V = s.heal(V)
        for lining in (False, True): k = (V[:, 8] > .5) == lining; _, i = np.unique(np.round(V[k, :3] / np.where(f[k] > .002, .002, 2e-5)[:, None]) + np.where(f[k] > .002, 1e6, 0)[:, None], axis=0, return_index=True); s.side[lining] = (V[k][i], f[k][i], cKDTree(V[k][i, :3]))          # evenly spread, but every point at the line

    def heal(s, V):
        """Takes the T-shirt's shoulder seam out of the cloth."""
        V = V.copy(); q = s.sew.query(V[:, :3])[0]; k = np.flatnonzero((q < .008) & (V[:, 8] < .5)); Q, N, _, _ = s.under(V[k, :3], V[k, 3:6], None); a = (1 - smooth((q[k] - .004) / .003))[:, None]; V[k, :3] += (Q - V[k, :3]) * a; V[k, 3:6] = unit(V[k, 3:6] * (1 - a) + N * a); return V

    def under(s, P, N, lining):
        """The T-shirt's surface at P: the point, its normal, how far outside the neck piece (metres), and how far P was off sideways."""
        V, f, t = s.plain if lining is None else s.side[lining]; Q = P.copy()
        for _ in range(4):
            d, i = t.query(Q, k=24); w = np.exp(-(d / np.maximum(d[:, 8:9], .0012)) ** 2) * ((V[i, 3:6] * N[:, None]).sum(2) > .2) + 1e-12; w /= w.sum(1, keepdims=True); n = unit((V[i, 3:6] * w[..., None]).sum(1)); c = (V[i, :3] * w[..., None]).sum(1); Q = Q - n * ((Q - c) * n).sum(1, keepdims=True)
        f = (f[i] * w).sum(1); r = s.line.query(Q)[0]; f = np.where((f > 0) & (r > .006), r, f)          # away from the line: the plain distance, which has no steps
        return Q, n, f, np.linalg.norm(c - Q, axis=1)


def far(name, V):
    """Metres outside (+) or inside (-) the line where the neck piece ends."""
    f = zone(name, V); d = .175 if name == "front_body" else .062; g = np.hypot(2 * V[:, 0] / .128 ** 2, 2 * np.minimum(V[:, 1] - .722, 0) / d ** 2); return f / np.maximum(g, 8)


def ease(shirt, tee, shoulders=False):
    """The shirt with its shoulders brought to the T-shirt's shape round the neck, or with `shoulders` all the way over the sleeve tops. Adds to each piece `far`, metres outside the neck piece."""
    out = {n: dict(V=shirt[n]["V"].copy(), F=shirt[n]["F"], far=np.full(len(shirt[n]["V"]), .2)) for n in PARTS}
    for lining in (False, True):
        plan = []
        for n in PARTS:
            V, f = out[n]["V"], out[n]["far"]; near = np.flatnonzero(V[:, 1] > .42); k = near[(V[near, 8] > .5) == lining]; Q, N, d, off = tee.under(V[k, :3], V[k, 3:6], lining); h = np.hypot(N[:, 0], N[:, 2]); go = N * np.c_[np.ones(len(N)), 1 - smooth((h - .45) / .3), np.ones(len(N))]; go = unit(go)          # level where the cloth looks forward or back, so level lines in the print stay level
            move = go * (((Q - V[k, :3]) * N).sum(1) / (go * N).sum(1))[:, None]; move *= np.minimum(1, .03 / np.maximum(np.linalg.norm(move, axis=1, keepdims=True), 1e-9))
            sure = 1 - smooth((off - .008) / .012); f[k] = d; plan.append((n, k, V[k, :3].copy(), move * sure[:, None], N, d, sure))
        X, D = np.concatenate([p[2] for p in plan]), np.concatenate([p[3] for p in plan]); _, one = np.unique(np.round(X / .0022).astype(int), axis=0, return_index=True); X, D = X[one], D[one]; t = cKDTree(X)
        for n, k, P, move, N, d, sure in plan:          # neighbours move together: the further from the neck, the more evenly
            V = out[n]["V"]; high = smooth((P[:, 1] - SHOULDER[0]) / (SHOULDER[1] - SHOULDER[0])) if shoulders else np.zeros(len(P)); go = (d < .004 + FADE) | (high > 0); h = np.clip((d[go] - .002) * .5, .0008, .014 - .0095 * high[go]); q, i = t.query(P[go], k=220); w = np.exp(-.5 * (q / h[:, None]) ** 2); w /= w.sum(1, keepdims=True) + 1e-30; even = (D[i] * w[..., None]).sum(1); a = smooth((d[go] - .002) / .006)[:, None]
            V[k[go], :3] += (move[go] * (1 - a) + even * a) * np.maximum(1 - smooth((d[go] - .004) / FADE), high[go])[:, None]; turn = ((1 - smooth((d - .002) / .02)) * sure)[:, None]; V[k, 3:6] = unit(V[k, 3:6] * (1 - turn) + N * turn)
    # having moved, the cloth may lie beside where it was aimed: settle it on the T-shirt, then see where the neck piece ends
    for n in PARTS:
        V, f = out[n]["V"], out[n]["far"]
        for lining in (False, True):
            k = np.flatnonzero((V[:, 1] > .42) & (f < .06) & ((V[:, 8] > .5) == lining))
            if len(k) == 0: continue
            for _ in range(2): 
                Q, N, d, off = tee.under(V[k, :3], V[k, 3:6], lining); D = (Q - V[k, :3]) * (1 - smooth((off - .008) / .012))[:, None]; b = d < .006; q, i = cKDTree(V[k[b], :3]).query(V[k, :3], k=60); w = np.exp(-.5 * (q / (q[:, :1] * .6 + .0015)) ** 2); w /= w.sum(1, keepdims=True); even = (D[b][i] * w[..., None]).sum(1); a = smooth((d - .001) / .005)[:, None]          # the cloth beyond follows gently
                V[k, :3] += (D * (1 - a) + even * a) * (1 - smooth((d - .004) / .05))[:, None]
            _, N, d, off = tee.under(V[k, :3], V[k, 3:6], lining); f[k] = d; turn = ((1 - smooth((d - .002) / .02)) * (1 - smooth((off - .008) / .012)))[:, None]; V[k, 3:6] = unit(V[k, 3:6] * (1 - turn) + N * turn)
    # the eased stretch gets its light from its new shape
    A = np.concatenate([out[n]["V"] for n in PARTS]); o = np.cumsum([0] + [len(out[n]["V"]) for n in PARTS]); F = np.concatenate([out[n]["F"] + a for n, a in zip(PARTS, o)]); _, first, w = np.unique(np.round(np.concatenate([shirt[n]["V"][:, :3] for n in PARTS]) / 1e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True); w = w.ravel(); G = w[F]; new = K.normals(A[first, :3], G); old = K.normals(np.concatenate([shirt[n]["V"][:, :3] for n in PARTS])[first], G); f = np.concatenate([out[n]["far"] for n in PARTS]); N0 = np.concatenate([shirt[n]["V"][:, 3:6] for n in PARTS]); N1 = unit(N0 + new[w] - old[w]); t = (1 - smooth((f - .002) / .02))[:, None]; N1 = unit(N1 * (1 - t) + A[:, 3:6] * t)
    for n, a, b in zip(PARTS, o[:-1], o[1:]): out[n]["V"][:, 3:6] = N1[a:b]
    return out


def seam_lines(shirt, eased):
    """The shirt's own seams near the neck: points, direction, and the side that points from the first piece into the second."""
    key = lambda n: {tuple(k): i for i, k in enumerate(np.round(shirt[n]["V"][:, :3] / 1e-6).astype(np.int64)) if shirt[n]["V"][i, 8] < .5}; keys = {n: key(n) for n in PARTS}; L = []
    for a, b in (("front_body", "back_body"), ("front_body", "left_sleeve"), ("front_body", "right_sleeve"), ("back_body", "left_sleeve"), ("back_body", "right_sleeve")):
        i = np.array([keys[a][k] for k in keys[a] if k in keys[b]], int)
        if len(i) == 0: continue
        V = eased[a]["V"][i]; V = V[(V[:, 1] > .5) & (eased[a]["far"][i] < .03)]
        for sg in (1, -1):
            P = V[V[:, 0] * sg > 0]
            if len(P) < 12: continue
            c = P[:, :3].mean(0); ax = np.linalg.svd(P[:, :3] - c, full_matrices=False)[2][0]; ax *= np.sign(-ax[0] * sg) or 1; t = (P[:, :3] - c) @ ax; r = t.max() - t.min(); q = np.linspace(t.min(), t.max(), 60); g = np.exp(-((q[:, None] - t) / .006) ** 2) + 1e-12
            fit = lambda Z: np.stack([np.polyval(np.polyfit(t, Z[:, j], 4), q) for j in range(3)], -1); C = fit(P[:, :3]); N = unit(fit(P[:, 3:6]))
            T = unit(np.gradient(C, axis=0)); s = np.arange(1, 31)[:, None] * .002; C = np.r_[C, C[-1] + T[-6:].mean(0) * s]; N = np.r_[N, np.repeat(N[-1:], 30, 0)]; T = unit(np.gradient(C, axis=0)); B = unit(np.cross(N, T))          # runs on into the neck opening
            W = eased[b]["V"]; W = W[(W[:, 8] < .5) & (W[:, 0] * sg > 0), :3]; d, j = cKDTree(C[:60]).query(W); z = (d < .02) & (d > .003); s_ = np.sign(np.median(((W - C[j]) * B[j]).sum(1)[z])); L.append(dict(a=a, b=b, sg=sg, C=C, B=B * s_, t=cKDTree(C))); print(f"   seam {a} / {b} {'+' if sg > 0 else '-'}x: {r * 1e3:.0f} mm long near the neck, off the line by at most {np.abs(((P[:, :3] - C[cKDTree(C).query(P[:, :3])[1]]) * B[cKDTree(C).query(P[:, :3])[1]]).sum(1)).max() * 1e3:.2f} mm")
    return L


def side_of(l, X): d, j = l["t"].query(X[:, :3]); return ((X[:, :3] - l["C"][j]) * l["B"][j]).sum(1), d


class Print:
    """The shirt's print as one smooth sheet per piece, running on under every collar: for a place on the cloth, where that is on a pattern piece."""
    def __init__(s, shirt, eased, tee):
        old = cKDTree(shirt["collar"]["V"][:, :3]); s.at = {}; cloth = []
        for f in COLLARS: c = K.load(M + f + ".glb"); cloth += [tee.heal(c[n]["V"][c[n]["V"][:, 8] < .5]) for n in ("front_neck", "back_neck")]
        cloth = thin(np.concatenate(cloth))
        for n in PARTS:
            V, f = eased[n]["V"], eased[n]["far"]; k = (V[:, 8] < .5) & (f < .075) & (V[:, 1] > .45)
            if k.sum() < 60: continue
            known = old.query(shirt[n]["V"][k, :3])[0] > .010          # by the old collar the cloth curls in and its print wavers
            W = thin(np.c_[V[k], f[k], known]); W = W[(W[:, 9] > 0) | (W[:, 10] > .5)]; X = cloth[(cKDTree(W[:, :3]).query(cloth[:, :3])[0] < .035)]; X = X[cKDTree(W[:, :3]).query(X[:, :3])[0] > .0018]; W = np.r_[W, np.c_[X, np.zeros((len(X), 2))]]; good = W[:, 10] > .5
            mid = W[good, :3].mean(0); A = s.terms(W[:, :3] - mid); co = np.linalg.solve(A[good].T @ A[good] + np.diag([0] + [1e-3] * 3 + [.1] * 6 + [1] * 10) * good.sum() * 1e-3, A[good].T @ W[good, 6:8]); rest = np.where(good[:, None], W[:, 6:8] - A @ co, 0)
            # every point wants to lie evenly between its neighbours; the shirt's own print pulls, gently near the neck and firmly further out
            m = len(W); _, nb = cKDTree(W[:, :3]).query(W[:, :3], k=13); nb = nb[:, 1:]; D = (W[nb, :3] - W[:, None, :3]) / .0025; N = W[:, 3:6]; a = unit(np.cross(N, np.where(np.abs(N[:, 1:2]) < .8, [[0, 1., 0]], [[1., 0, 0]]))); b = np.cross(N, a); B = np.stack([np.ones(D.shape[:2]), (D * a[:, None]).sum(2), (D * b[:, None]).sum(2)], 1); w = np.einsum("nij,ni->nj", B, np.linalg.solve(B @ B.transpose(0, 2, 1) + np.eye(3) * 1e-3, np.tile([[1.], [0], [0]], (m, 1, 1)))[:, :, 0]); w /= w.sum(1, keepdims=True)
            L = coo_matrix((np.r_[np.ones(m), -w.ravel()], (np.r_[np.arange(m), np.repeat(np.arange(m), 12)], np.r_[np.arange(m), nb.ravel()])), (m, m)).tocsr(); pull = good * (.002 + .5 * smooth((W[:, 9] - .02) / .04)); u = splu((L.T @ L + diags(pull + 1e-7)).tocsc()).solve(rest * pull[:, None]); s.at[n] = (W[:, :6], u, cKDTree(W[:, :3]), mid, co); print(f"   {n}: {m} points of print, {good.sum()} from the shirt, evened by at most {np.abs(u - rest)[good].max():.4f}")

    @staticmethod
    def terms(X): x, y, z = (X / .05).T; return np.stack([np.ones_like(x), x, y, z, x * x, y * y, z * z, x * y, x * z, y * z, x ** 3, y ** 3, z ** 3, x * x * y, x * x * z, y * y * x, y * y * z, z * z * x, z * z * y, x * y * z], -1)

    def read(s, n, P, h=.0042, k=36):
        W, u, t, mid, sheet = s.at[n]; out = np.empty((len(P), 2))
        for a in range(0, len(P), 20000):
            p = P[a:a + 20000]; d, i = t.query(p, k=k); w = np.exp(-.5 * (d / np.maximum(h, d[:, 8:9])) ** 2); m = unit((W[i, 3:6] * w[..., None]).sum(1)); e = unit(np.cross(m, np.where(np.abs(m[:, 1:2]) < .8, [[0, 1., 0]], [[1., 0, 0]]))); g = np.cross(m, e); X = (W[i, :3] - p[:, None]) / h; A = np.stack([np.ones_like(d), (X * e[:, None]).sum(2), (X * g[:, None]).sum(2)], -1); G = np.einsum("nki,nk,nkj->nij", A, w, A) + np.einsum("n,ij->nij", w.sum(1) * 1e-3, np.diag([0, 1, 1.])); out[a:a + 20000] = s.terms(p - mid) @ sheet + np.linalg.solve(G, np.einsum("nki,nk,nkc->nic", A, w, u[i]))[:, 0]
        return out


def thin(V, by=.0025): return V[np.unique(np.round(V[:, :3] / by).astype(int), axis=0, return_index=True)[1]]


def label(V, F, lines, eased):
    """Cuts the cloth exactly along the shirt's seams and says which piece each triangle belongs to."""
    for l in lines:
        for o in (0, .0007, -.0007, .0015, -.0015, .0028, -.0028):
            f, d = side_of(l, V); f = f - o; f = np.where(d < .012, f, np.sign(f + 1e-12) * np.maximum(np.abs(f), .004)); f[np.abs(f) < 2e-6] = 2e-6; hot = (d[F] < .010).all(1); A, FA, _ = K.split(V, F[hot], f); V, F = A, np.r_[F[~hot], FA]
    X = V[F, :3].mean(1); P = np.concatenate([eased[n]["V"][(eased[n]["V"][:, 8] < .5) & (eased[n]["far"] < .06), :3] for n in PARTS]); own = np.concatenate([np.full(((eased[n]["V"][:, 8] < .5) & (eased[n]["far"] < .06)).sum(), i) for i, n in enumerate(PARTS)]); part = own[cKDTree(P).query(X)[1]]; best = np.full(len(X), 1.)
    for l in lines:          # beside a seam the seam decides
        f, d = side_of(l, X); k = (d < .014) & (d < best) & (X[:, 0] * l["sg"] > 0); part[k] = np.where(f[k] > 0, PARTS.index(l["b"]), PARTS.index(l["a"])); best[k] = d[k]
    return V, F, part


def groove(V, lines, much=1):
    """The fine dent of the shirt's seams."""
    deep, wide = folds.SEAM; out = V[:, 8] < .5
    for l in lines: f, d = side_of(l, V); g = np.where(out & (d < .012), np.exp(-(f / wide) ** 2), 0) * much; j = l["t"].query(V[:, :3])[1]; V[:, :3] -= V[:, 3:6] * (deep * g)[:, None]; V[:, 3:6] = unit(V[:, 3:6] - l["B"][j] * (2 * f / wide ** 2 * deep * g)[:, None])
    return V


def dress(args):
    """One collar's cloth, for this shirt."""
    pr, eased, lines, tee, file, dst = args; c = K.load(M + file + ".glb"); out = {}; V, F = K.join([(c[n]["V"], c[n]["F"]) for n in ("front_neck", "back_neck")]); V, F, part = label(tee.heal(V), F, lines, eased)
    for i, n in enumerate(PARTS):
        if (part == i).sum() == 0: continue
        v, f = K.take(V, F[part == i]); v = v.copy(); _, first, w = np.unique(np.round(v[:, :3] / 1e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True); v[:, 6:8] = pr.read(n, v[first, :3])[w.ravel()]; out[NECK[n]] = dict(V=groove(v, lines), F=f)
    ms = [K.mesh(n, q["V"], q["F"]) for n, q in out.items()]
    if file.startswith("angular"):          # the panel shows the front's design running on: its places on the front, for this shirt
        A = c["accent"]["V"].copy(); T = c["front_neck"]["V"]; T = T[(T[:, 8] < .5) & (cKDTree(A[:, :3]).query(T[:, :3])[0] < .006)]; U = pr.read("front_body", T[:, :3]); X = lambda q: (lambda x, y: np.c_[np.ones(len(q)), x, y, x * x, x * y, y * y])(*(q - [.5, .2]).T); co = np.linalg.lstsq(X(T[:, 6:8]), U, rcond=None)[0]; print(f"   {file}: panel print fits to {np.abs(X(T[:, 6:8]) @ co - U).max():.4f}"); A[:, 6:8] = X(A[:, 6:8]) @ co; ms.append(K.mesh("accent", A, c["accent"]["F"]))
    K.save(os.path.join(dst, file + ".glb"), ms); return file


def main(what, src, dst, *files):
    shirt, tee = K.load(src), Tee(); eased = ease(shirt, tee, shoulders="long-sleeve" in src); lines = seam_lines(shirt, eased)
    if what == "body":
        pr = Print(shirt, eased, tee)
        for n in pr.at:          # the print runs evenly up to the collar
            V, f = eased[n]["V"], eased[n]["far"]; k = np.flatnonzero((V[:, 8] < .5) & (f < .05) & (V[:, 1] > .45)); u = pr.read(n, V[k, :3]); w = (1 - smooth((f[k] - .004) / .045))[:, None]; print(f"   {n}: print evened by at most {np.abs((u - V[k, 6:8]) * w)[f[k] > 0].max():.4f}"); V[k, 6:8] += (u - V[k, 6:8]) * w
        for n in PARTS: eased[n]["V"] = groove(eased[n]["V"], lines, 1 - smooth((eased[n]["far"] - .004) / .02))          # settling pressed the seams flat here
        ms = []
        for n in PARTS:          # the cloth runs on a little under the neck piece, sinking
            V, F, f = eased[n]["V"].copy(), eased[n]["F"], eased[n]["far"]; moved = np.linalg.norm(V[:, :3] - shirt[n]["V"][:, :3], axis=1); V[:, :3] -= V[:, 3:6] * (SINK * smooth(-f / .002))[:, None]; f2 = f + .005; f2[np.abs(f2) < 2e-6] = 2e-6; V, F, s = K.split(V, F, f2); V, F = K.take(V, F[s > 0]); ms.append(K.mesh(n, V, F)); print(f"   {n}: eased by at most {moved[f > 0].max() * 1e3:.1f} mm")
        return K.save(dst, ms + [K.mesh("stitches", shirt["stitches"]["V"], shirt["stitches"]["F"])])
    os.makedirs(dst, exist_ok=True)
    pr = Print(shirt, eased, tee)
    with ProcessPoolExecutor(4) as ex: print("  ", list(ex.map(dress, [(pr, eased, lines, tee, f, dst) for f in files or COLLARS])))


if __name__ == "__main__": main(*sys.argv[1:])
