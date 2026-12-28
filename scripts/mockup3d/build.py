"""Build the app-ready shirt GLB from the welded Tripo shell.

1. Reduce: vertex clustering, keeping the two cloth layers (1 mm apart, facing opposite ways) apart in every
   cell; each reduced triangle faces the way the original surface did. Then shrink-free Taubin smoothing.
2. Cut the triangles exactly along the measured seams (side/shoulder, armholes, neckline) so part borders are clean.
3. Label parts by rules.py and give each part its UV map:
     front / back : planar, seen from the front / from behind
     sleeves      : sewn-sleeve map, the armhole is the canvas top edge, the cuff the bottom edge, the underarm
                    seam the left/right edges (u wraps: use repeat wrapping), seen from outside
     collar       : unrolled from the wearer's right front edge round the back to the left front edge
4. Write one mesh per part, Y up, front +Z, real size (0.75 m tall)."""
import sys, json, numpy as np, scipy.sparse as sp, scipy.sparse.linalg as spl, scipy.sparse.csgraph as csg
sys.path.insert(0, sys.argv[1]); import glb, rules
w, out_path, cell = sys.argv[2], sys.argv[3], float(sys.argv[4])
smooth_rounds = int(sys.argv[5]) if len(sys.argv) > 5 else 6
z = np.load(w + "/weld.npz"); W, T = z["W"].astype(np.float64), z["T"]
table = np.load(w + "/labels.npz")["table"]
# Smooth the slice table a little so the side seam doesn't jitter from slice to slice.
k = np.ones(5) / 5; pad = np.r_[table[:2], table, table[-2:]]; table = np.convolve(pad, k, "valid")

# ---- 1. reduce
lo = W.min(0)
cid = np.floor((W - lo) / cell).astype(np.int64)
ck = (cid[:, 0] * 4096 + cid[:, 1]) * 4096 + cid[:, 2]
fa = np.cross(W[T[:, 1]] - W[T[:, 0]], W[T[:, 2]] - W[T[:, 0]])
Nw = np.zeros_like(W)
for i in range(3): np.add.at(Nw, T[:, i], fa)
Nw /= np.linalg.norm(Nw, axis=1, keepdims=True) + 1e-20
_, firstv, cinv = np.unique(ck, return_index=True, return_inverse=True)
same = np.einsum("ij,ij->i", Nw, Nw[firstv][cinv]) >= 0
uk, vrep = np.unique(cinv.astype(np.int64) * 2 + same, return_inverse=True)
R = np.zeros((len(uk), 3)); np.add.at(R, vrep, W); R /= np.bincount(vrep)[:, None]
F = vrep[T]
good = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])
F, fa = F[good], fa[good]
_, first, grp = np.unique(np.sort(F, 1), axis=0, return_index=True, return_inverse=True)
want = np.zeros((len(first), 3)); np.add.at(want, grp.ravel(), fa)
F = F[first]
have = np.cross(R[F[:, 1]] - R[F[:, 0]], R[F[:, 2]] - R[F[:, 0]])
flip = np.einsum("ij,ij->i", have, want) < 0; F[flip] = F[flip][:, [0, 2, 1]]
used = np.unique(F); remap = np.full(len(R), -1); remap[used] = np.arange(len(used)); R, F = R[used], remap[F]

def adjacency(n, F):
    E = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]
    A = sp.coo_matrix((np.ones(len(E) * 2), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(n, n)).tocsr()
    A.data[:] = 1.0
    return A
A = adjacency(len(R), F); deg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
for _ in range(smooth_rounds):
    for lam in (0.5, -0.53):
        R = R + lam * ((A @ R) / deg[:, None] - R)
print("reduced", len(R), "verts", len(F), "faces, flipped", int(flip.sum()))

# ---- 2. cut along seams
def cut(R, F, f):
    """Split every triangle the zero line of the per-vertex field f crosses."""
    pos = f > 0
    s = pos[F]; mixed = s.any(1) & ~s.all(1)
    keep, M = F[~mixed], F[mixed]
    sm = pos[M]
    lone = np.where(sm.sum(1) == 1, np.argmax(sm, 1), np.argmin(sm, 1))   # the vertex alone on its side
    idx = np.arange(len(M))[:, None]
    M = M[idx, (lone[:, None] + np.arange(3)) % 3]                         # rotate: lone vertex first, same winding
    a, b, c = M[:, 0], M[:, 1], M[:, 2]
    pairs = np.r_[np.c_[a, b], np.c_[a, c]]
    key = np.sort(pairs, 1)
    uniq, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel()
    fa_, fb_ = f[uniq[:, 0]], f[uniq[:, 1]]
    t = fa_ / (fa_ - fb_)
    newp = R[uniq[:, 0]] + (R[uniq[:, 1]] - R[uniq[:, 0]]) * t[:, None]
    base = len(R)
    pab, pac = base + inv[: len(M)], base + inv[len(M):]
    nf = np.r_[np.c_[a, pab, pac], np.c_[pab, b, c], np.c_[pab, c, pac]]
    return np.r_[R, newp], np.r_[keep, nf], np.r_[f, np.zeros(len(newp))]
fields = [
    lambda P: P[:, 2] - rules.split_z(P, table),                                         # side seams and shoulders
    lambda P: np.abs(P[:, 0]) - np.interp(P[:, 1], rules.SEAM_Y, rules.SEAM_X),          # armholes
    lambda P: np.where(np.abs(P[:, 0]) < 0.024, P[:, 1] - rules.neck_base(P[:, 2]) - 0.0004, -1.0),  # neckline
]
for fn in fields:
    R, F, _ = cut(R, F, fn(R))
part = rules.parts(R[F].mean(1), table)
print("after cuts", len(R), "verts", len(F), "faces")

# Area-weighted normals over the whole shell, so shading runs smoothly across part borders.
fn_ = np.cross(R[F[:, 1]] - R[F[:, 0]], R[F[:, 2]] - R[F[:, 0]])
VN = np.zeros_like(R)
for i in range(3): np.add.at(VN, F[:, i], fn_)
VN /= np.linalg.norm(VN, axis=1, keepdims=True) + 1e-20

# ---- 3. UV maps
def planar(P, p):
    q = R[np.unique(F[part == p])]
    x0, x1, y0, y1 = q[:, 0].min(), q[:, 0].max(), q[:, 1].min(), q[:, 1].max()
    u = (P[:, 0] - x0) / (x1 - x0)
    return np.c_[u if p == 0 else 1 - u, (y1 - P[:, 1]) / (y1 - y0)], [x0, x1, y0, y1]

def sleeve_uv(p):
    """Harmonic 'armhole -> cuff' coordinate for v; angle around the sleeve for u, measured in the armhole's
    plane near the top and the cuff's plane near the bottom, blended by v. Returns per-vertex (u, v) for the
    vertices of this part (dict local index)."""
    f = F[part == p]; vid = np.unique(f); loc = np.full(len(R), -1); loc[vid] = np.arange(len(vid)); lf = loc[f]
    P, N = R[vid], VN[vid]; n = len(vid); side = 1.0 if p == 2 else -1.0
    # the armhole: vertices lying on the armhole cut (the reduction can leave small holes elsewhere, so not
    # "the part's boundary"); the cuff rim: the lowest band, where the cloth turns from outside to lining
    g = np.abs(P[:, 0]) - np.interp(P[:, 1], rules.SEAM_Y, rules.SEAM_X)
    arm = np.abs(g) < 2e-6
    ylow = P[:, 1].min()
    rim = (P[:, 1] < ylow + 0.0025) & (N[:, 1] < -0.6)
    if rim.sum() < 20: rim = P[:, 1] < ylow + 0.0008
    # v = share of the way from the armhole to the cuff, by distance over the surface
    E = np.unique(np.sort(np.r_[lf[:, [0, 1]], lf[:, [1, 2]], lf[:, [2, 0]]], 1), axis=0)
    ln = np.linalg.norm(P[E[:, 0]] - P[E[:, 1]], axis=1) + 1e-9
    G = sp.coo_matrix((np.r_[ln, ln], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(n, n)).tocsr()
    dA, _, src = csg.dijkstra(G, indices=np.where(arm)[0], min_only=True, return_predecessors=True)
    dR = csg.dijkstra(G, indices=np.where(rim)[0], min_only=True)
    big = np.nanmax(np.where(np.isfinite(dA), dA, np.nan))
    dA[~np.isfinite(dA)] = big; dR[~np.isfinite(dR)] = big
    v = dA / (dA + dR + 1e-12)
    # graph distances step a little; relax v towards its neighbours' average, armhole and cuff held fixed
    As = sp.coo_matrix((np.ones(len(E) * 2), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(n, n)).tocsr()
    ds = np.maximum(np.asarray(As.sum(1)).ravel(), 1); hold = arm | rim
    for _ in range(25):
        v = np.where(hold, v, 0.5 * v + 0.5 * (As @ v) / ds)
    print(f"  {['','','left','right'][p]} sleeve: armhole verts {arm.sum()}, cuff rim verts {rim.sum()}")
    # u: angle around the hanging sleeve's axis (cuff centre -> armhole centre), 0 at the outer side, the
    # underarm seam (facing the body) at the canvas edges, 'right' as seen from outside.
    # v: a bell-shaped sleeve pattern; the cap edge is highest (v = 0) at the shoulder line and drops to
    # CAP at the underarm, then runs down to the cuff (v = 1) in proportion to the distance travelled.
    ca = P[arm].mean(0); cc = P[rim].mean(0)
    ax = ca - cc; ax /= np.linalg.norm(ax)
    e1 = np.array([side, 0.0, 0.0]); e1 -= ax * (e1 @ ax); e1 /= np.linalg.norm(e1)
    e2 = np.cross(ax, e1) * (-1.0 if side > 0 else 1.0)
    if e2 @ np.array([0.0, 0.0, -side]) < 0: e2 = -e2
    r = P - cc
    th = np.arctan2(r @ e2, r @ e1)
    # The cap edge's height on the pattern follows the armhole's own height: 0 at the shoulder point,
    # CAP at the armpit. Every point takes the cap height of its nearest armhole point.
    CAP = 0.35
    ya = P[arm, 1]; ytop, ybot = ya.max(), ya.min()
    vA = np.zeros(n); vA[arm] = CAP * (ytop - P[arm, 1]) / (ytop - ybot)
    base = vA[np.where(src >= 0, src, np.where(arm)[0][0])]
    v = base + (1 - base) * v
    u = 0.5 + th / (2 * np.pi)
    out = np.full((len(R), 2), np.nan); out[vid] = np.c_[u, v]
    return out

def collar_uv(P):
    phi = np.arctan2(P[:, 0], -(P[:, 2] + 0.002))          # 0 at the back centre
    h = P[:, 1] - rules.neck_base(P[:, 2])
    return np.c_[0.5 - phi / (2 * np.pi), 1 - np.clip(h / 0.0080, 0, 1)]

SCALE = 5.0
NAMES = ["front_body", "back_body", "left_sleeve", "right_sleeve", "collar"]
LABEL = ["Front body", "Back body", "Left sleeve", "Right sleeve", "Collar"]
meshes, materials, meta = [], [], {}
for p, name in enumerate(NAMES):
    f = F[part == p]
    if p <= 1:
        vuv, meta[name] = planar(R, p)
    elif p <= 3:
        vuv = sleeve_uv(p)
    else:
        vuv = collar_uv(R)
    cuv = vuv[f.ravel()].reshape(-1, 3, 2)
    if p >= 2:   # faces across the u seam take the far side's u + 1 (repeat wrapping makes it continuous)
        span = cuv[:, :, 0].max(1) - cuv[:, :, 0].min(1)
        cross = span > 0.5
        uu = cuv[cross, :, 0]; uu[uu < 0.5] += 1; cuv[cross, :, 0] = uu
    flat = np.c_[f.ravel(), np.round(cuv.reshape(-1, 2) * 1e6)]
    uniq, inv = np.unique(flat, axis=0, return_inverse=True); inv = inv.ravel()
    vid = uniq[:, 0].astype(int)
    uvs = uniq[:, 1:] / 1e6
    materials.append({"name": name, "doubleSided": False,
                      "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 0.85}})
    meshes.append({"name": name, "pos": R[vid] * SCALE, "nrm": VN[vid], "uv": uvs, "idx": inv.reshape(-1, 3), "material": p})
    print(f"{name:14s} verts {len(vid):6d} faces {len(f):6d}")
extras = {"shuzee": {
    "parts": dict(zip(NAMES, LABEL)),
    "uv": {"front_body": "planar, seen from the front", "back_body": "planar, seen from behind",
           "left_sleeve/right_sleeve": "armhole = top edge, cuff = bottom edge, underarm seam = left/right edges, seen from outside; use RepeatWrapping on U",
           "collar": "wearer's right front edge -> round the back -> left front edge; base at the bottom"},
    "layers": "Each part holds the outside and the lining of the cloth shell; both show the design.",
    "units": "metres, Y up, front faces +Z, wearer's left = +X", "boxes": meta}}
glb.write(out_path, meshes, materials, extras=extras)
