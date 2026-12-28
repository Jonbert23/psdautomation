"""Fold-free UV solve for one panel (used by build_long_sleeve.py).

grow a disk (Tripo's welded walls leave little tunnels: the faces that cut them are left out), put its border on a
circle at the angles of the outline targets (clamped-cotan Tutte map: no folds), then SLIM (symmetric Dirichlet,
Rabinovich et al. 2017) with springs pulling the outline points onto the pattern outline; every step stops short of
turning a face over, so the map stays fold-free."""
import numpy as np, scipy.sparse as sp, scipy.sparse.linalg as spl, scipy.sparse.csgraph as csg
from collections import deque
ALPHA, LAMG = 0.8, 1.12
RELTRIG = float(__import__('os').environ.get('RELTRIG', '0.5')); RELEASE = float(__import__('os').environ.get('RELEASE', '0.02')); STALL = int(__import__('os').environ.get('STALL', '3')); RELMAX = int(__import__('os').environ.get('RELMAX', '300'))
DIAG = []  if __import__('os').environ.get('DIAG') else None
def uv_area(U, T): a = U[T[:, 1]] - U[T[:, 0]]; c = U[T[:, 2]] - U[T[:, 0]]; return a[:, 0] * c[:, 1] - a[:, 1] * c[:, 0]
def grow_disk(TT, nv, seed_faces):
    nf = len(TT)
    E = np.sort(np.r_[TT[:, [0, 1]], TT[:, [1, 2]], TT[:, [2, 0]]], 1); eu, einv = np.unique(E, axis=0, return_inverse=True)
    einv = einv.ravel(); fe = np.c_[einv[:nf], einv[nf:2 * nf], einv[2 * nf:]]
    order = np.argsort(fe.ravel(), kind="stable"); fo = order // 3; ptr = np.searchsorted(fe.ravel()[order], np.arange(len(eu) + 1))
    ecnt = np.zeros(len(eu), int); vin = np.zeros(nv, bool); fin = np.zeros(nf, bool)
    bv = np.unique(eu[np.bincount(einv, minlength=len(eu)) == 1])
    G = sp.coo_matrix((np.ones(len(eu)), (eu[:, 0], eu[:, 1])), shape=(nv, nv))
    dd = csg.dijkstra(G, directed=False, unweighted=True, indices=bv, min_only=True)
    dd = np.where(np.isfinite(dd), dd, -1); cand = np.where(seed_faces)[0]; seed = cand[np.argmax(dd[TT[cand]].min(1))]
    def add(f_): fin[f_] = True; ecnt[fe[f_]] += 1; vin[TT[f_]] = True
    add(seed); q = deque(fo[ptr[e_]:ptr[e_ + 1]].tolist() for e_ in fe[seed]); q = deque(x for l in q for x in l)
    while q:
        f_ = q.popleft()
        if fin[f_]: continue
        c = ecnt[fe[f_]]
        if (c >= 2).any(): continue
        k = int((c == 1).sum())
        if k == 0: continue
        if k == 1:
            e_ = eu[fe[f_][c == 1][0]]; opp = [v for v in TT[f_] if v != e_[0] and v != e_[1]][0]
            if vin[opp]: continue
        add(f_)
        for e_ in fe[f_]: q.extend(fo[ptr[e_]:ptr[e_ + 1]].tolist())
    return fin
def boundary_loop(TT):
    E = np.r_[TT[:, [0, 1]], TT[:, [1, 2]], TT[:, [2, 0]]]; s = np.sort(E, 1)
    u, c = np.unique(s, axis=0, return_counts=True); be = u[c == 1]
    adj = {}
    for a, b in be: adj.setdefault(int(a), []).append(int(b)); adj.setdefault(int(b), []).append(int(a))
    bad = sum(1 for v in adj if len(adj[v]) != 2)
    st = int(be[0, 0]); L = [st]; prev = -1; cur = st
    while True:
        nx = [w for w in adj[cur] if w != prev]
        if not nx or nx[0] == st: break
        prev, cur = cur, nx[0]; L.append(cur)
        if len(L) > len(be) + 2: break
    if bad: print(f"   warning: {bad} border points with more than two border edges")
    return np.array(L), len(be)
def cotan_W(X, T, floor=1e-2):
    I, J, W_ = [], [], []
    for k in range(3):
        i, j, o = T[:, k], T[:, (k + 1) % 3], T[:, (k + 2) % 3]
        e1_, e2_ = X[i] - X[o], X[j] - X[o]
        cot = (e1_ * e2_).sum(1) / (np.linalg.norm(np.cross(e1_, e2_), axis=1) + 1e-20)
        w = np.clip(cot, floor, 50.0) / 2; I += [i, j]; J += [j, i]; W_ += [w, w]
    n = len(X); Wm = sp.coo_matrix((np.concatenate(W_), (np.concatenate(I), np.concatenate(J))), shape=(n, n)).tocsr()
    return (sp.diags(np.asarray(Wm.sum(1)).ravel()) - Wm).tocsr()
def dirichlet(L, pin, val, used):
    n = L.shape[0]; isb = np.zeros(n, bool); isb[pin] = True; fr = np.where(~isb & used)[0]
    U = np.zeros((n, 2)); U[pin] = val; sol = spl.factorized(L[fr][:, fr].tocsc()); rhs = -L[fr][:, pin] @ val
    U[fr, 0] = sol(rhs[:, 0]); U[fr, 1] = sol(rhs[:, 1]); return U
def slim(X, T, U, b, B, iters=70, log=print, release=0.0, relmax=None):
    sg = 1.0 if np.median(uv_area(U, T)) > 0 else -1.0
    a3 = np.linalg.norm(np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]), axis=1)
    A0 = sg * uv_area(U, T); good = (A0 > 1e-6 * np.median(A0)) & (a3 > 1e-3 * np.median(a3))
    if (~good).any(): log(f"      {int((~good).sum())} faces start folded/flat: left out of the barrier")
    T = T[good]; nf = len(T); i, j, k = T[:, 0], T[:, 1], T[:, 2]
    n = len(U); nf = len(T); i, j, k = T[:, 0], T[:, 1], T[:, 2]
    A3 = 0.5 * np.linalg.norm(np.cross(X[j] - X[i], X[k] - X[i]), axis=1).sum()
    AB = 0.5 * abs(np.sum(B[:, 0] * np.roll(B[:, 1], -1) - np.roll(B[:, 0], -1) * B[:, 1]))
    Xs = X * np.sqrt(AB / A3)
    e1 = Xs[j] - Xs[i]; e2 = Xs[k] - Xs[i]; l1 = np.linalg.norm(e1, axis=1) + 1e-12
    x2 = (e1 * e2).sum(1) / l1; y2 = np.linalg.norm(np.cross(e1, e2), axis=1) / l1
    y2 = np.maximum(y2, 0.05 * l1)                                     # slivers get a little height
    y2 = sg * y2; A = 0.5 * l1 * np.abs(y2)
    P = np.zeros((nf, 2, 2)); P[:, 0, 0] = l1; P[:, 1, 0] = x2; P[:, 1, 1] = y2; M = np.linalg.inv(P)
    cj, ck = M[:, :, 0], M[:, :, 1]; ci = -(cj + ck)
    def jac(U_):
        D1 = U_[j] - U_[i]; D2 = U_[k] - U_[i]; E = np.stack([np.c_[D1[:, 0], D2[:, 0]], np.c_[D1[:, 1], D2[:, 1]]], 1)
        return E @ np.transpose(M, (0, 2, 1))
    def energy(U_, lam):
        Jm = jac(U_)[act]; det = Jm[:, 0, 0] * Jm[:, 1, 1] - Jm[:, 0, 1] * Jm[:, 1, 0]
        if (det <= 0).any(): return np.inf
        fro = (Jm ** 2).sum((1, 2)); return (A[act] * (fro + fro / det ** 2)).sum() + lam * ((U_[b] - B) ** 2).sum()
    def max_step(U_, d):
        D1 = U_[j] - U_[i]; D2 = U_[k] - U_[i]; d1 = d[j] - d[i]; d2 = d[k] - d[i]
        cr = lambda p, q: p[:, 0] * q[:, 1] - p[:, 1] * q[:, 0]
        c0 = sg * cr(D1, D2); c1 = sg * (cr(D1, d2) + cr(d1, D2)); c2 = sg * cr(d1, d2)
        t = np.full(nf, np.inf); lin = np.abs(c2) < 1e-14 * (np.abs(c0) + 1e-30)
        m1 = lin & (c1 < 0); t[m1] = -c0[m1] / c1[m1]
        disc = c1 ** 2 - 4 * c2 * c0; q = ~lin & (disc >= 0); sq = np.sqrt(np.maximum(disc, 0))
        with np.errstate(divide="ignore", invalid="ignore"):
            r1 = np.where(q, (-c1 - sq) / (2 * c2), np.inf); r2 = np.where(q, (-c1 + sq) / (2 * c2), np.inf)
        r1[~(r1 > 0)] = np.inf; r2[~(r2 > 0)] = np.inf; t = np.minimum(t, np.minimum(r1, r2))
        t[~act] = np.inf
        if DIAG is not None: DIAG.append(int(np.argmin(t)))
        return t
    act = np.ones(nf, bool); nrel = 0; stall = 0; bdm = 1e9
    lam0 = 4 * AB / max(((U[b] - B) ** 2).sum(), 1e-9); lam = lam0
    for it in range(iters):
        Jm = jac(U); Uu, S, Vt = np.linalg.svd(Jm); S = np.maximum(S, 1e-8)
        near = np.abs(S - 1) < 1e-5
        w2 = np.where(near, 4.0, (S - S ** -3) / np.where(near, 1, S - 1))
        Wm = Uu @ (np.sqrt(np.clip(w2, 1e-12, 1e14))[:, :, None] * np.transpose(Uu, (0, 2, 1)))
        R = Uu @ Vt; WR = Wm @ R; sa = np.sqrt(A) * act
        cols, vals, rhs = [], [], []
        for a_ in range(2):
            for c in range(2):
                cc = [ci[:, c], cj[:, c], ck[:, c]]
                cols.append(np.c_[i, j, k, n + i, n + j, n + k])
                vals.append(np.c_[cc[0] * Wm[:, a_, 0], cc[1] * Wm[:, a_, 0], cc[2] * Wm[:, a_, 0],
                                  cc[0] * Wm[:, a_, 1], cc[1] * Wm[:, a_, 1], cc[2] * Wm[:, a_, 1]] * sa[:, None])
                rhs.append(WR[:, a_, c] * sa)
        rr = np.repeat(np.arange(4 * nf), 6)
        Am = sp.coo_matrix((np.concatenate(vals).ravel(), (rr, np.concatenate(cols).ravel())), shape=(4 * nf, 2 * n)).tocsr()
        rh = np.concatenate(rhs)
        Pd = np.zeros(2 * n); Pd[b] = lam; Pd[n + b] = lam
        Q = (Am.T @ Am + sp.diags(Pd + 1e-9)).tocsc()
        rr_ = Am.T @ rh; rr_[b] += lam * B[:, 0]; rr_[n + b] += lam * B[:, 1]
        x = spl.spsolve(Q, rr_); d = np.c_[x[:n], x[n:]] - U
        tf = max_step(U, d)
        if release and it >= 10:                                     # faces that pin the whole map in place
            blk = np.where(tf < release)[0]
            if 0 < len(blk) <= 20 and nrel + len(blk) <= (relmax or RELMAX): act[blk] = False; nrel += len(blk); tf[blk] = np.inf
        ms = tf.min(); t = min(1.0, 0.8 * ms); e0 = energy(U, lam)
        if False: log(f"      it {it}: max step {ms:.3g}, e0 {e0:.4g}, e(t) {energy(U + t * d, lam):.4g}, |d| {np.abs(d).max():.3g}")
        for _ in range(20):
            if energy(U + t * d, lam) <= e0: break
            t *= 0.5
        else: t = 0.0
        U = U + t * d; bd = np.linalg.norm(U[b] - B, axis=1)
        stall = stall + 1 if t < 0.02 else 0; bdm = bd.mean()
        if nrel and it % 5 == 0:                                     # released faces that are fine again rejoin
            back = ~act & (sg * uv_area(U, T) > 1e-6 * np.median(A0)); act[back] = True
        if it % 10 == 0 or it == iters - 1:
            log(f"      slim {it}: step {t:.3f}, lam x{lam / lam0:.0e}, border off by max {bd.max():.2f} px (mean {bd.mean():.3f}), folded {int((sg * uv_area(U, T) <= 0).sum())}, released {int((~act).sum())}")
        lam = min(lam * LAMG, lam0 * 1e8)
        if bd.max() < 0.25 and it > 30: break
    if DIAG is not None: DIAG.append(("T", T))
    return U
def untangle_local(U, T, fixed, rounds=60, log=print):
    """move the free corners of folded faces to the middle of their neighbours, keeping only moves that leave fewer
    folded faces around that vertex"""
    U = U.copy(); sg = 1.0 if np.median(uv_area(U, T)) > 0 else -1.0; n = len(U)
    VF = [[] for _ in range(n)]
    for f_, t in enumerate(T):
        for v in t: VF[v].append(f_)
    nb = [set() for _ in range(n)]
    for a_, b_, c_ in T: nb[a_].update((b_, c_)); nb[b_].update((a_, c_)); nb[c_].update((a_, b_))
    fx = np.zeros(n, bool); fx[fixed] = True
    def nbad(fs, U_): return int((sg * uv_area(U_, T[fs]) <= 0).sum())
    bad0 = int((sg * uv_area(U, T) <= 0).sum())
    for r in range(rounds):
        bad = np.where(sg * uv_area(U, T) <= 0)[0]
        if not len(bad): break
        vs = set(T[bad].ravel().tolist()); moved = 0
        for v in vs:
            if fx[v] or not nb[v]: continue
            fs = VF[v]; old = U[v].copy(); b0 = nbad(fs, U)
            nbv = list(nb[v]); best = (b0, old)
            for w in (1.0, 0.6, 0.3):
                U[v] = (1 - w) * old + w * U[nbv].mean(0); bb = nbad(fs, U)
                if bb < best[0]: best = (bb, U[v].copy())
            U[v] = best[1]; moved += best[0] < b0
        if not moved: break
    log(f"      local untangle: folded {bad0} -> {int((sg * uv_area(U, T) <= 0).sum())}")
    return U
def radial_table(P, c, nth=8192):
    """distance from c to the closed polygon P along each of nth directions (first hit) and the hit count"""
    th = np.linspace(-np.pi, np.pi, nth, endpoint=False); d = np.c_[np.cos(th), np.sin(th)]
    A = P - c; Bp = np.roll(P, -1, 0) - c; e = Bp - A
    # ray t*d hits segment A + s e: solve t d - s e = A
    den = d[:, 0:1] * (-e[None, :, 1]) - d[:, 1:2] * (-e[None, :, 0])
    with np.errstate(divide="ignore", invalid="ignore"):
        t = (A[None, :, 0] * (-e[None, :, 1]) - A[None, :, 1] * (-e[None, :, 0])) / den
        s = (d[:, 0:1] * A[None, :, 1] - d[:, 1:2] * A[None, :, 0]) / den
    hit = (t > 1e-9) & (s >= 0) & (s < 1) & np.isfinite(t)
    tt = np.where(hit, t, np.inf)
    return th, tt.min(1), hit.sum(1)
def rho(table, ang):
    th, r = table[0], table[1]; return np.interp(ang, np.r_[th, th[0] + 2 * np.pi], np.r_[r, r[0]], period=2 * np.pi)
def star_center(P):
    c0 = P.mean(0); best = None
    span = P.max(0) - P.min(0)
    for fx in np.linspace(-0.25, 0.25, 11):
        for fy in np.linspace(-0.25, 0.25, 11):
            c = c0 + span * [fx, fy]; th, r, h = radial_table(P, c, 2048)
            bad = int((h != 1).sum())
            if best is None or bad < best[0] or (bad == best[0] and np.hypot(fx, fy) < best[2]): best = (bad, c, np.hypot(fx, fy))
    return best[1], best[0]
def solve_cs(X, T, b, bxy, holes, log=print, iters=60):
    """grown disk; every border point of it on a circle at the angle (from the outline's star centre) of its outline
    target (left-out strip sides in between), Tutte (no folds); radial warp circle -> outline; then SLIM keeps it
    fold-free while it evens out the distortion with the outline pinned by springs"""
    n = len(X); fans = []; Xa = [X]
    dset = set(map(tuple, np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]].tolist()))
    for h_, hl in enumerate(holes):
        if (int(hl[0]), int(hl[1])) in dset: hl = hl[::-1]
        fans.append(np.c_[hl, np.roll(hl, -1), np.full(len(hl), n + h_)]); Xa.append(X[hl].mean(0)[None])
    TT = np.concatenate([T] + fans) if fans else T.copy(); XA = np.concatenate(Xa); na = len(XA)
    keepTT = grow_disk(TT, na, np.r_[np.ones(len(T), bool), np.zeros(len(TT) - len(T), bool)])
    TK = TT[keepTT]; keep = keepTT[:len(T)]
    used = np.zeros(na, bool); used[TK.ravel()] = True
    loop, nbe = boundary_loop(TK)
    c, nbad = star_center(bxy); tabP = radial_table(bxy, c)
    angB = np.unwrap(np.arctan2(bxy[:, 1] - c[1], bxy[:, 0] - c[0]))
    tgt = {int(v): k for k, v in enumerate(b)}
    k0 = next(i for i, v in enumerate(loop) if int(v) in tgt); loop = np.roll(loop, -k0)
    ks = np.array([tgt.get(int(v), -1) for v in loop]); known = ks >= 0
    # loop direction must follow b's order
    kk = ks[known]; fwd = (np.diff(kk) % len(b) < len(b) / 2).mean() > 0.5
    if not fwd: loop = np.r_[loop[:1], loop[1:][::-1]]; ks = np.array([tgt.get(int(v), -1) for v in loop]); known = ks >= 0
    # angle along the loop: the target's angle (unwrapped in b order), strip sides spread between their neighbours
    th_b = angB[ks[known]]; th_b = np.unwrap(th_b)
    seg = np.linalg.norm(np.diff(XA[np.r_[loop, loop[:1]]], axis=0), axis=1); cl = np.r_[0, np.cumsum(seg)]
    idx_known = np.where(known)[0]; sgn = np.sign(th_b[-1] - th_b[0]); th_b = sgn * np.maximum.accumulate(sgn * th_b)
    th_t = np.interp(cl[:-1], np.r_[cl[idx_known], cl[-1]], np.r_[th_b, th_b[0] + sgn * 2 * np.pi])
    th_a = th_b[0] + sgn * 2 * np.pi * cl[:-1] / cl[-1]
    alpha = ALPHA; th = alpha * th_t + (1 - alpha) * th_a
    mono = np.all(np.diff(th) * np.sign(th[-1] - th[0]) >= 0)
    log(f"   disk {int(keep.sum())}/{len(T)} faces, border loop {len(loop)} ({int((~known).sum())} on strip sides), star rays bad {nbad}, angles monotone {mono}")
    Rr = np.sqrt(0.5 * abs(np.sum(bxy[:, 0] * np.roll(bxy[:, 1], -1) - np.roll(bxy[:, 0], -1) * bxy[:, 1])) / np.pi)
    circ = c + Rr * np.c_[np.cos(th), np.sin(th)]
    L = cotan_W(XA, TK); Uc = dirichlet(L, loop, circ, used)
    ar = uv_area(Uc, TK); log(f"   circle Tutte folded {int((np.sign(np.median(ar)) * ar <= 0).sum())}")
    if True:
        bi = np.where(used[b])[0]; U = slim(XA, TK, Uc, b[bi], bxy[bi], iters=iters, log=log)
        off = np.linalg.norm(U[b[bi]] - bxy[bi], axis=1).mean()
        if off > RELTRIG and RELEASE:                                     # stuck: let the few blocking faces go and redo
            log(f"   outline still off by mean {off:.2f} px: SLIM again, releasing the faces that block every step")
            for cap in (15, RELMAX):                                  # as few released faces as will do
                U = slim(XA, TK, Uc, b[bi], bxy[bi], iters=max(iters, 250), log=log, release=RELEASE, relmax=cap)
                off = np.linalg.norm(U[b[bi]] - bxy[bi], axis=1); log(f"   with at most {cap} released: outline off mean {off.mean():.2f}, max {off.max():.1f} px")
                if off.max() < 10: break
        U = untangle_local(U, TK, np.r_[b[bi], loop], log=log); return U[:n], keep, TK
    R_ = Uc - c; r = np.linalg.norm(R_, axis=1); a = np.arctan2(R_[:, 1], R_[:, 0])
    U = c + (r * rho(tabP, a) / Rr)[:, None] * np.c_[np.cos(a), np.sin(a)]
    ar = uv_area(U, TK); log(f"   after the radial warp folded {int((np.sign(np.median(ar)) * ar <= 0).sum())}, border off max {np.abs(U[b[used[b]]] - bxy[used[b]]).max():.2f}")
    bi = np.where(used[b])[0]
    if iters: U = slim(XA, TK, U, b[bi], bxy[bi], iters=iters, log=log)
    return U[:n], keep, TK
