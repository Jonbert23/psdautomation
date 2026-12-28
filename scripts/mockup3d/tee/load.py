import numpy as np, json
def part(w, i):
    P = np.fromfile(f"{w}/p{i}_P.f64").reshape(-1, 3)
    N = np.fromfile(f"{w}/p{i}_N.f64").reshape(-1, 3)
    I = np.fromfile(f"{w}/p{i}_I.f64").astype(np.int64).reshape(-1, 3)
    # Tripo: +X is the front, +Y up. Turn so the front faces +Z (x' = -z, z' = x).
    R = lambda A: np.c_[-A[:, 2], A[:, 1], A[:, 0]]
    return R(P), R(N), I
def weld(P, I, tol=1e-6):
    key = np.round(P / tol).astype(np.int64)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    return P[first], inv.ravel()[I], first
def boundary_loops(I):
    E = np.r_[I[:, [0, 1]], I[:, [1, 2]], I[:, [2, 0]]]
    s = np.sort(E, 1); u, c = np.unique(s, axis=0, return_counts=True)
    bset = set(map(tuple, u[c == 1]))
    nxt = {}
    for a, b in E:
        if (min(a, b), max(a, b)) in bset: nxt[a] = b
    loops, seen = [], set()
    for v in list(nxt):
        if v in seen: continue
        L = [v]; seen.add(v); w = nxt[v]
        while w != v and w not in seen and w in nxt: L.append(w); seen.add(w); w = nxt[w]
        loops.append(np.array(L))
    return loops, (c > 2).sum()
