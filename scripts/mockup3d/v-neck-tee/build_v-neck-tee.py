"""Tripo part-split V-neck tee -> app-ready GLB whose UVs follow the Men R-Neck T-Shirt layout's pattern pieces.

usage: build_v-neck-tee.py <decoded dir> <preset dir> <out.glb>

Tripo gives 12 clean parts (image-to-model, parts on): body outside front / back, body lining front / back, hem fold
band, V collar (rib, both walls), and per sleeve outside, lining and cuff fold band. Tripo's own part borders sit on
the sewn seams (side seams, shoulder seams, armholes, collar seam, hem and cuff stitches) but are ragged, so every
visible border is re-cut on a smooth curve that follows it. See README.md.
"""
import sys, json, os, numpy as np, scipy.sparse as sp, scipy.sparse.linalg as spl, scipy.sparse.csgraph as csg
from scipy.spatial import cKDTree
from skimage import measure
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tee")); import glb                       # shared GLB writer (read only)
from load import part

wdir, preset, out = sys.argv[1:4]
ENV = lambda k, d: float(os.environ.get(k, d))

# labels
FRONT, BACK, FRONT_IN, BACK_IN = 10, 11, 12, 13          # body outside / lining
HEM, COL = 3, 4                                          # hem fold band (both walls), V collar
LS, RS = 1, 2                                            # sleeve outside (+X wearer's left, -X right)
LS_IN, RS_IN, LS_CUFF, RS_CUFF = 5, 6, 7, 8              # sleeve lining, cuff fold band
HEM_F, HEM_B = 30, 31                                    # hem band, inner wall (turned-up), front / back
SL_OUT = {LS: 20, RS: 21}; SL_IN = {LS: 22, RS: 23}

# ---------- helpers
def edge_faces(F):
    E = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]
    fi = np.tile(np.arange(len(F)), 3)
    s = np.sort(E, 1); o = np.lexsort((s[:, 1], s[:, 0])); s, fi = s[o], fi[o]
    same = (s[1:] == s[:-1]).all(1)
    return np.c_[fi[:-1][same], fi[1:][same]]

def cut(V, F, f, mask):
    """Split the faces in mask along the zero line of the per-vertex field f (new vertices interpolate V)."""
    f = np.where(np.abs(f) < 1e-12, -1e-12, f)
    pos = f > 0; s = pos[F]; mixed = s.any(1) & ~s.all(1) & mask
    keep, M = np.where(~mixed)[0], F[mixed]
    sm = pos[M]
    lone = np.where(sm.sum(1) == 1, np.argmax(sm, 1), np.argmin(sm, 1))
    M = M[np.arange(len(M))[:, None], (lone[:, None] + np.arange(3)) % 3]
    a, b, c = M[:, 0], M[:, 1], M[:, 2]
    uniq, inv = np.unique(np.sort(np.r_[np.c_[a, b], np.c_[a, c]], 1), axis=0, return_inverse=True); inv = inv.ravel()
    t = f[uniq[:, 0]] / (f[uniq[:, 0]] - f[uniq[:, 1]])
    newv = V[uniq[:, 0]] + (V[uniq[:, 1]] - V[uniq[:, 0]]) * t[:, None]
    pab, pac = len(V) + inv[:len(M)], len(V) + inv[len(M):]
    nf = np.r_[np.c_[a, pab, pac], np.c_[pab, b, c], np.c_[pab, c, pac]]
    return np.r_[V, newv], np.r_[F[keep], nf], np.r_[keep, np.tile(np.where(mixed)[0], 3)], np.r_[f, np.zeros(len(newv))]

def verts_of(F, m): return np.unique(F[m])
def shared(F, lab, A, B):
    return np.intersect1d(verts_of(F, np.isin(lab, A)), verts_of(F, np.isin(lab, B)))
def edge_graph(V, F, m):
    sub = F[m]; E = np.unique(np.sort(np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]], 1), axis=0)
    w = np.linalg.norm(V[E[:, 0], :3] - V[E[:, 1], :3], axis=1) + 1e-12
    return sp.coo_matrix((np.r_[w, w], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),) * 2).tocsr()
def geodesic(V, F, m, seeds, limit=np.inf):
    return csg.dijkstra(edge_graph(V, F, m), indices=seeds, min_only=True, limit=limit)

def cotan_parts(X, T):
    I, J, W_ = [], [], []
    for k in range(3):
        i, j, o = T[:, k], T[:, (k + 1) % 3], T[:, (k + 2) % 3]
        e1, e2 = X[i] - X[o], X[j] - X[o]
        cot = (e1 * e2).sum(1) / (np.linalg.norm(np.cross(e1, e2), axis=1) + 1e-20)
        I += [i, j]; J += [j, i]; W_ += [cot / 2, cot / 2]
    n = len(X)
    Wm = sp.coo_matrix((np.concatenate(W_), (np.concatenate(I), np.concatenate(J))), shape=(n, n)).tocsr()
    return sp.diags(np.asarray(Wm.sum(1)).ravel()) - Wm

def heat_geodesic(V, F, m, seeds, tfac=2.0):
    """Smooth geodesic distance (heat method, Crane et al.) from seed vertices over the faces in m.
    Unlike Dijkstra along edges its level lines don't zig-zag with the mesh, so they make clean cut lines."""
    sub = F[m]; verts = np.unique(sub); idx = np.full(len(V), -1); idx[verts] = np.arange(len(verts))
    T = idx[sub]; X = V[verts, :3]; n = len(verts)
    L = cotan_parts(X, T)
    e = np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]); A2 = np.linalg.norm(e, axis=1) + 1e-20; Nf = e / A2[:, None]
    Mv = np.zeros(n); np.add.at(Mv, T.ravel(), np.repeat(A2 / 6, 3))
    h = np.mean(np.linalg.norm(X[T[:, 1]] - X[T[:, 0]], axis=1)); t = tfac * h * h
    s = idx[seeds]; s = s[s >= 0]; d0 = np.zeros(n); d0[s] = 1.0
    u = spl.spsolve((sp.diags(Mv) + t * L).tocsc(), Mv * d0)
    g = np.zeros((len(T), 3))
    for k in range(3):                                   # grad u = sum u_i (N x e_i) / 2A, e_i opposite vertex i
        ei = X[T[:, (k + 2) % 3]] - X[T[:, (k + 1) % 3]]
        g += u[T[:, k], None] * np.cross(Nf, ei)
    g /= A2[:, None]; Xf = -g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-30)
    div = np.zeros(n)
    for k in range(3):
        i, j, o = T[:, k], T[:, (k + 1) % 3], T[:, (k + 2) % 3]
        # vertex i: 1/2 (cot(angle at o) (x_j - x_i).X + cot(angle at j) (x_o - x_i).X)
        def cot_at(a, b, c):
            e1, e2 = X[b] - X[a], X[c] - X[a]
            return (e1 * e2).sum(1) / (np.linalg.norm(np.cross(e1, e2), axis=1) + 1e-20)
        c_o, c_j = cot_at(o, i, j), cot_at(j, o, i)
        np.add.at(div, i, 0.5 * (c_o * ((X[j] - X[i]) * Xf).sum(1) + c_j * ((X[o] - X[i]) * Xf).sum(1)))
    # L phi = -div (L = D - W is the positive cotan matrix); pin the first seed
    keep = np.ones(n, bool); keep[s[0]] = False; kk = np.where(keep)[0]
    phi = np.zeros(n); phi[kk] = spl.spsolve(L[kk][:, kk].tocsc(), -div[kk])
    phi -= phi[s].mean()
    if np.median(phi) < 0: phi = -phi
    phi -= phi[s].min()
    out_ = np.full(len(V), np.inf); out_[verts] = phi
    return out_

def clean_islands(F, lab, labels, size=400, rounds=6):
    """Small connected patches of a label take the label most of their neighbours have."""
    pr = edge_faces(F); fixed = 0
    for _ in range(rounds):
        same = lab[pr[:, 0]] == lab[pr[:, 1]]; ps = pr[same]
        G = sp.coo_matrix((np.ones(len(ps)), (ps[:, 0], ps[:, 1])), shape=(len(F), len(F)))
        _, cid = csg.connected_components(G, directed=False)
        sz = np.bincount(cid); small = sz[cid] < size
        cand = np.unique(cid[small & np.isin(lab, labels)])
        if not len(cand): break
        dp = pr[~same]; changed = 0
        for c_ in cand:
            m_ = cid == c_
            nb = np.r_[lab[dp[m_[dp[:, 0]], 1]], lab[dp[m_[dp[:, 1]], 0]]]
            nb = nb[np.isin(nb, labels)]
            if len(nb):
                new = np.bincount(nb).argmax()
                if new != lab[m_][0]: lab[m_] = new; changed += int(m_.sum())
        fixed += changed
        if not changed: break
    return lab, fixed

# ---------- 1. one closed shell, labels per face, from Tripo's parts sorted by where they sit
Ps, Ns, Fs, Ls = [], [], [], []; base = 0
NPARTS = len(json.load(open(f"{wdir}/info.json")))
assert NPARTS == 12, "expected Tripo's 12-part V-neck split"
for i in range(NPARTS):
    P, N, I = part(wdir, i)
    Ps.append(P); Ns.append(N); Fs.append(I + base); Ls.append(np.full(len(I), i)); base += len(P)
cent = np.array([p.mean(0) for p in Ps]); ext = np.array([np.ptp(p, 0) for p in Ps]); nv = np.array([len(p) for p in Ps])
nmean = np.array([(n / np.linalg.norm(n, axis=1, keepdims=True)).mean(0) for n in Ns])
ymax_all = max(p[:, 1].max() for p in Ps); ymin_all = min(p[:, 1].min() for p in Ps)
tri = {}
body4 = np.argsort(-nv)[:4]                                          # the four big body sheets
for i in body4:
    front_ = cent[i, 2] > 0
    outward = np.sign(nmean[i, 2]) == (1 if front_ else -1)          # outside wall: normals point away from the body
    tri[i] = (FRONT if outward else FRONT_IN) if front_ else (BACK if outward else BACK_IN)
for i in range(NPARTS):
    if i in tri: continue
    c = cent[i]
    if abs(c[0]) < 0.1 and c[1] > ymax_all - 0.2: tri[i] = COL
    elif abs(c[0]) < 0.1 and c[1] < ymin_all + 0.1: tri[i] = HEM
    else:
        plus = c[0] > 0
        if ext[i, 1] < 0.08: tri[i] = LS_CUFF if plus else RS_CUFF
        else:
            outward = np.sign(nmean[i, 0]) == (1 if plus else -1)
            tri[i] = (LS if plus else RS) if outward else (LS_IN if plus else RS_IN)
print("Tripo parts -> labels", tri)
assert sorted(tri.values()) == sorted([FRONT, BACK, FRONT_IN, BACK_IN, HEM, COL, LS, RS, LS_IN, RS_IN, LS_CUFF, RS_CUFF])
P = np.concatenate(Ps); N = np.concatenate(Ns); F = np.concatenate(Fs); lab = np.array([tri[i] for i in np.concatenate(Ls)])
# parts were quantized separately, so shared border points differ by ~1e-5: join points closer than 1e-4
pairs = cKDTree(P).query_pairs(1e-4, output_type="ndarray")
_, cl = csg.connected_components(sp.coo_matrix((np.ones(len(pairs)), (pairs[:, 0], pairs[:, 1])), shape=(len(P),) * 2), directed=False)
first = np.zeros(cl.max() + 1, np.int64); first[cl[::-1]] = np.arange(len(P))[::-1]
V = np.c_[P[first], N[first]]; F = cl[F]
good = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, lab = F[good], lab[good]
V[:, 3:6] /= np.linalg.norm(V[:, 3:6], axis=1, keepdims=True) + 1e-20
print("welded", len(V), "verts", len(F), "faces")

def face_normals(V, F):
    fn = np.cross(V[F[:, 1], :3] - V[F[:, 0], :3], V[F[:, 2], :3] - V[F[:, 0], :3])
    return fn / (np.linalg.norm(fn, axis=1, keepdims=True) + 1e-20)

def fold_field(V, F, lab, band, outer_labs, inner_labs, near=(0.003, 0.008)):
    """For a folded band (collar rib, hem, cuff): > 0 on the outer wall, < 0 on the turned-in wall, 0 on the fold.
    Each wall's own facing direction is read a few mm in from its seam; at the fold the cloth faces neither way."""
    m = lab == band; bv = verts_of(F, m)
    bo = shared(F, lab, [band], outer_labs); bi = shared(F, lab, [band], inner_labs)
    do = geodesic(V, F, m, bo, limit=0.03); di = geodesic(V, F, m, bi, limit=0.03)
    ro = bv[(do[bv] > near[0]) & (do[bv] < near[1]) & (do[bv] < di[bv])]
    ri = bv[(di[bv] > near[0]) & (di[bv] < near[1]) & (di[bv] < do[bv])]
    n = V[:, 3:6]
    _, ko = cKDTree(V[ro, :3]).query(V[:, :3], k=8); _, ki = cKDTree(V[ri, :3]).query(V[:, :3], k=8)
    no = n[ro][ko].mean(1); ni = n[ri][ki].mean(1)
    no /= np.linalg.norm(no, axis=1, keepdims=True); ni /= np.linalg.norm(ni, axis=1, keepdims=True)
    f = (n * no).sum(1) - (n * ni).sum(1)
    # a few rounds of averaging over the band take out single-vertex noise in the normals
    sub = F[m]; E = np.unique(np.sort(np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]], 1), axis=0)
    A = sp.coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),) * 2).tocsr()
    dg = np.asarray(A.sum(1)).ravel(); inb = dg > 0
    for _ in range(int(ENV("FOLD_SMOOTH", "6"))):
        f = np.where(inb, 0.5 * f + 0.5 * (A @ f) / np.maximum(dg, 1), f)
    f[~inb] = 0
    return f, bo, bi

COLORS = {FRONT: (220, 40, 40), BACK: (60, 100, 230), FRONT_IN: (255, 160, 160), BACK_IN: (160, 180, 255), HEM: (40, 200, 80),
          COL: (25, 25, 25), LS: (245, 245, 245), RS: (245, 245, 245), LS_IN: (200, 200, 200), RS_IN: (200, 200, 200),
          LS_CUFF: (250, 200, 0), RS_CUFF: (250, 200, 0), HEM_F: (255, 120, 0), HEM_B: (0, 200, 220),
          20: (245, 245, 245), 21: (245, 245, 245), 22: (190, 190, 190), 23: (190, 190, 190), 99: (255, 0, 255)}
def debug_labels(path, V, F, lab):
    """one mesh per label (scaled like the final GLB) plus a flat colour PNG per label next to it, for the viewer"""
    ms, mats = [], []
    y0 = V[:, 1].min(); S = 0.75 / np.ptp(V[:, 1]); cx = (V[:, 0].max() + V[:, 0].min()) / 2; cz = (V[:, 2].max() + V[:, 2].min()) / 2
    for k, L in enumerate(np.unique(lab)):
        sub = F[lab == L]; vs, inv = np.unique(sub, return_inverse=True)
        ms.append(dict(name=f"L{L}", pos=(V[vs, :3] - [cx, y0, cz]) * S, nrm=V[vs, 3:6], uv=np.zeros((len(vs), 2)), idx=inv.reshape(-1, 3), material=k))
        mats.append({"name": f"L{L}", "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 0.85}})
        Image.new("RGB", (4, 4), COLORS.get(int(L), (255, 0, 255))).save(os.path.join(os.path.dirname(path), f"L{L}.png"))
    glb.write(path, ms, mats)

# ---------- 2. folds: split each folded band (collar, hem, cuffs) at its fold line
f, bo_c, bi_c = fold_field(V, F, lab, COL, [FRONT, BACK], [FRONT_IN, BACK_IN])
nV0 = len(V)
V, F, src, _ = cut(V, F, f, lab == COL); lab = lab[src]
fold_c = np.arange(nV0, len(V)); f_col = np.r_[f, np.zeros(len(V) - len(f))]                                     # the collar's top fold (new points on f = 0)
print(f"collar fold: {len(fold_c)} points")
f, _, _ = fold_field(V, F, lab, HEM, [FRONT, BACK], [FRONT_IN, BACK_IN])
nV0 = len(V); V, F, src, ff = cut(V, F, f, lab == HEM); lab = lab[src]
fold_h = np.arange(nV0, len(V))
f = np.r_[f, np.zeros(len(V) - len(f))]
HEM_OUT = 32
lab = np.where((lab == HEM) & (f[F].sum(1) > 0), HEM_OUT, lab)
print(f"hem fold: {len(fold_h)} points")
fold_s = {}
for s_, s_in, cuff in ((LS, LS_IN, LS_CUFF), (RS, RS_IN, RS_CUFF)):
    f, _, _ = fold_field(V, F, lab, cuff, [s_], [s_in])
    nV0 = len(V); V, F, src, _ = cut(V, F, f, lab == cuff); lab = lab[src]; fold_s[s_] = np.arange(nV0, len(V))
    f = np.r_[f, np.zeros(len(V) - len(f))]
    lab = np.where(lab == cuff, np.where(f[F].sum(1) > 0, s_, s_in), lab)
    print(f"cuff {s_} fold: {len(fold_s[s_])} points")
f_col = np.r_[f_col, np.zeros(len(V) - len(f_col))]
if os.environ.get("STOP") == "fold":
    debug_labels(os.environ["DEBUG_GLB"], V, F, np.where((lab == COL) & (f_col[F].sum(1) < 0), 99, lab)); sys.exit()

# ---------- 3. collar seams: a rib collar is one even width, so each seam (outside and lining) sits at a constant
# distance along the cloth from the collar's top fold. Tripo's own border wanders round the stitch row.
OUT_SIDE, IN_SIDE = [FRONT, BACK], [FRONT_IN, BACK_IN]
cz = V[F, :3].mean(1)
bo_c = shared(F, lab, [COL], OUT_SIDE); bi_c = shared(F, lab, [COL], IN_SIDE)
dB, _ = cKDTree(V[np.r_[bo_c, bi_c], :3]).query(cz)
zone_c = (lab == COL) | (np.isin(lab, OUT_SIDE + IN_SIDE) & (dB < 0.05))
gd = heat_geodesic(V, F, zone_c, fold_c, tfac=ENV("HEAT_T", "2"))
# which wall each face is on: collar faces by the fold field, body faces by their own label
outer_face = np.where(lab == COL, f_col[F].sum(1) > 0, np.isin(lab, OUT_SIDE))
for nm, bv in (("outside", bo_c), ("lining", bi_c)):
    print(f"   Tripo collar border ({nm}): distance from fold p10/50/90 = {np.round(np.percentile(gd[bv], [10, 50, 90]) * 1000, 1).tolist()} mm-units")
# the V point: the mitre runs straight down from the fold's lowest front point. A constant-distance line would round
# the V off there; real V-neck seams stay sharp (each branch keeps its own straight width down to the mitre), so near
# the point the distance is measured to each straight fold branch, extended past the tip
fv = fold_c[V[fold_c, 2] > np.median(V[fold_c, 2])]; tip = V[fv[np.argmin(V[fv, 1])], :3]
R1, R2 = ENV("MITRE_R1", "0.035"), ENV("MITRE_R2", "0.06")
lines = {}
for sg in (-1, 1):
    q = V[fold_c, :3]; dq = np.linalg.norm(q - tip, axis=1)
    sel = (dq > 0.006) & (dq < R1 + 0.01) & (sg * (q[:, 0] - tip[0]) > 0)
    c0 = q[sel].mean(0); _, _, vt = np.linalg.svd(q[sel] - c0); lines[sg] = (c0, vt[0])
    print(f"   V branch {'+' if sg > 0 else '-'}x: {int(sel.sum())} fold points, rms off line {1000 * np.sqrt(((q[sel] - c0) - np.outer((q[sel] - c0) @ vt[0], vt[0])).__pow__(2).sum(1).mean()):.2f} mm-units")
def line_dist(X):
    out_ = np.zeros(len(X))
    for sg, (c0, d) in lines.items():
        m_ = sg * (X[:, 0] - tip[0]) >= 0
        R = X[m_] - c0; out_[m_] = np.linalg.norm(R - np.outer(R @ d, d), axis=1)
    return out_
dt = np.linalg.norm(V[:, :3] - tip, axis=1); wv = np.clip((R2 - dt) / (R2 - R1), 0, 1); wv = wv * wv * (3 - 2 * wv)
gd2 = np.where(np.isfinite(gd), wv * line_dist(V[:, :3]) + (1 - wv) * np.where(np.isfinite(gd), gd, 0), np.inf)
if os.environ.get("COLLAR_DBG"):
    for nm, bv in (("outside", bo_c), ("lining", bi_c)):
        ang = np.degrees(np.arctan2(V[bv, 0], V[bv, 2] - V[fold_c, 2].mean())); o = np.argsort(ang)
        for a0 in range(-180, 180, 20):
            m_ = (ang >= a0) & (ang < a0 + 20)
            if m_.sum(): print(f"     {nm} angle {a0:4d}: n {int(m_.sum()):3d} gd2 median {1000 * np.median(gd2[bv[m_]]):.1f} min {1000 * gd2[bv[m_]].min():.1f} max {1000 * gd2[bv[m_]].max():.1f}  tip-dist {1000 * dt[bv[m_]].min():.0f}")
# Tripo's stitch row is not one width all round: the band is ~40 mm-units deep at the back, ~33.5 down the V's
# sides and a little less at the point. Follow that with a width that changes slowly round the neck (median of
# Tripo's border distance per 5 deg, Gaussian-smoothed over COLLAR_SIG deg), so the seam stays a clean offset of the
# fold with no ragged wander. COLLAR_W_OUT / COLLAR_W_IN > 0 force one constant width instead.
zc_neck = V[fold_c, 2].mean()
ang_of = lambda X: np.arctan2(X[:, 0], X[:, 2] - zc_neck)
def width_fun(bv, sig):
    a = ang_of(V[bv, :3]); nb = 72; bi_ = ((a + np.pi) / (2 * np.pi) * nb).astype(int) % nb
    med = np.array([np.median(gd2[bv[bi_ == b]]) if (bi_ == b).sum() >= 2 else np.nan for b in range(nb)])
    ok = np.isfinite(med); xs = np.arange(nb)
    med = np.interp(xs, np.r_[xs[ok] - nb, xs[ok], xs[ok] + nb], np.r_[med[ok], med[ok], med[ok]])
    k = np.arange(-nb // 2, nb // 2 + 1); g = np.exp(-0.5 * (k * 5.0 / sig) ** 2); g /= g.sum()
    sm = np.array([np.sum(g * med[(i + k) % nb]) for i in range(nb)])
    ctr = -np.pi + (xs + 0.5) * 2 * np.pi / nb
    return lambda X: np.interp(ang_of(X), np.r_[ctr - 2 * np.pi, ctr, ctr + 2 * np.pi], np.r_[sm, sm, sm]), sm
SIG = ENV("COLLAR_SIG", "12")
W_FUN = {}
for outward, bv, key in ((True, bo_c, "COLLAR_W_OUT"), (False, bi_c, "COLLAR_W_IN")):
    if ENV(key, "0") > 0: W_FUN[outward] = (lambda X, w=ENV(key, "0"): np.full(len(X), w)); continue
    W_FUN[outward], sm = width_fun(bv, SIG)
    print(f"   collar width ({'outside' if outward else 'lining'}) round the neck: min {1000 * sm.min():.1f}, max {1000 * sm.max():.1f} mm-units")
moved = [0, 0]
for outward, side_labs in ((True, OUT_SIDE), (False, IN_SIDE)):
    fld = np.where(np.isfinite(gd2), W_FUN[outward](V[:, :3]) - gd2, -1.0)           # > 0: inside the collar
    zone = zone_c & (outer_face == outward)
    V, F, src, _ = cut(V, F, fld, zone); lab = lab[src]; zone_c = zone_c[src]; outer_face = outer_face[src]; zone = zone[src]
    f_col = np.r_[f_col, np.zeros(len(V) - len(f_col))]
    gd2 = np.r_[gd2, np.zeros(len(V) - len(gd2))]
    fld = np.r_[fld, np.zeros(len(V) - len(fld))]
    fc = fld[F].sum(1)
    to_col = zone & (fc > 0) & (lab != COL); to_body = zone & (fc < 0) & (lab == COL)
    lab[to_col] = COL
    if to_body.any():
        czz = V[F, :3].mean(1); don = np.where(np.isin(lab, side_labs))[0]; tb = np.where(to_body)[0]
        _, nn_ = cKDTree(czz[don]).query(czz[tb]); lab[tb] = lab[don[nn_]]
    moved[0] += int(to_col.sum()); moved[1] += int(to_body.sum())
print(f"   collar re-cut: {moved[0]} faces to collar, {moved[1]} to body")
lab, nfix = clean_islands(F, lab, [COL, FRONT, BACK, FRONT_IN, BACK_IN]); print(f"   neck islands relabelled: {nfix} faces")
if os.environ.get("STOP") == "collar":
    debug_labels(os.environ["DEBUG_GLB"], V, F, lab); sys.exit()

# ---------- 4. front / back seams (side seams and shoulder seams). Tripo's front/back border lies on the sewn seam
# (checked against the plain render: the side crease and the shoulder stitch) but is ragged, so each run of it is
# re-cut on a smooth curve fitted to it. The hem band's outer wall is split with the panels: it takes the label of
# the nearest panel face first, so the side seams run on down to the hem fold.
cz = V[F, :3].mean(1)
hb = np.where(lab == HEM_OUT)[0]; don = np.where(np.isin(lab, OUT_SIDE))[0]
_, nn_ = cKDTree(cz[don]).query(cz[hb]); lab[hb] = lab[don[nn_]]

def border_runs(F, lab, A, B):
    """ordered vertex paths along the border between labels A and B"""
    pr = edge_faces(F); pr = pr[((lab[pr[:, 0]] == A) & (lab[pr[:, 1]] == B)) | ((lab[pr[:, 0]] == B) & (lab[pr[:, 1]] == A))]
    E = []
    for a, b in pr:
        e = np.intersect1d(F[a], F[b])
        if len(e) == 2: E.append(e)
    E = np.array(E); vs = np.unique(E); idx = {v: i for i, v in enumerate(vs)}
    G = sp.coo_matrix((np.ones(2 * len(E)), (np.r_[[idx[v] for v in E[:, 0]], [idx[v] for v in E[:, 1]]], np.r_[[idx[v] for v in E[:, 1]], [idx[v] for v in E[:, 0]]])), shape=(len(vs),) * 2).tocsr()
    nc, cc = csg.connected_components(G, directed=False); runs = []
    for c in range(nc):
        mem = np.where(cc == c)[0]
        if len(mem) < 8: continue
        deg = np.asarray(G[mem][:, mem].sum(1)).ravel()
        start = mem[np.argmin(deg)] if (deg == 1).any() else mem[0]
        # walk: farthest point from start by hops, then the path back (handles small side branches)
        d, pred = csg.shortest_path(G, indices=start, unweighted=True, return_predecessors=True)
        end = mem[np.argmax(np.where(np.isfinite(d[mem]), d[mem], -1))]
        d, pred = csg.shortest_path(G, indices=end, unweighted=True, return_predecessors=True)
        far = mem[np.argmax(np.where(np.isfinite(d[mem]), d[mem], -1))]
        path = [far]
        while path[-1] != end: path.append(pred[path[-1]])
        runs.append(vs[np.array(path)])
    return runs

def recut_border(V, F, lab, A, B, zone_r=0.02, name=""):
    """Re-cut every run of the A|B border (a front/back seam) on a smooth curve. A seam runs mostly along one axis
    (y for a side seam, x for a shoulder seam) and splits front from back, so its depth z is fitted as a low-order
    polynomial of that coordinate and the cut is z = fit(t). Folds of the cloth bulge sideways, not in z, so the
    cut follows the real surface across them (a curve fitted in 3D would cut straight through the folds)."""
    for run in border_runs(F, lab, A, B):
        X = V[run, :3]; ax = 1 if np.ptp(X[:, 1]) > np.ptp(X[:, 0]) else 0
        t = X[:, ax]; t0, t1 = t.min(), t.max(); Lr = t1 - t0
        deg = int(ENV("SEAM_DEG_SIDE", "5")) if ax == 1 else int(ENV("SEAM_DEG_SHOULDER", "3"))
        tn = lambda tt: 2 * (tt - t0) / Lr - 1
        keep_ = np.ones(len(t), bool)
        for _ in range(3):
            cf = np.polyfit(tn(t[keep_]), X[keep_, 2], deg); res = X[:, 2] - np.polyval(cf, tn(t))
            keep_ = np.abs(res) < 2.5 * res[keep_].std() + 2e-4
        if ax == 1 and ENV("SEAM_CREASE", "1"):
            # follow the sewn crease itself, not Tripo's part border: in each 6 mm band of height take the sharpest
            # fold of the cloth within 12 mm (in z) of the border fit, and fit the same polynomial through those
            fn_ = face_normals(V, F); pr_ = edge_faces(F); mA = np.isin(lab, [A, B])
            ok_ = mA[pr_[:, 0]] & mA[pr_[:, 1]]; pr_ = pr_[ok_]
            sharp = 1 - (fn_[pr_[:, 0]] * fn_[pr_[:, 1]]).sum(1)
            ev = np.array([np.intersect1d(F[a_], F[b_])[:2] for a_, b_ in pr_[sharp > np.percentile(sharp, 90)]])
            if len(ev):
                Pm = V[ev, :3].mean(1); sh = 1 - (fn_[pr_[sharp > np.percentile(sharp, 90)][:, 0]] * fn_[pr_[sharp > np.percentile(sharp, 90)][:, 1]]).sum(1)
                zf = np.polyval(cf, tn(Pm[:, 1])); near_ = (np.abs(Pm[:, 2] - zf) < 0.012) & (Pm[:, 1] >= t0) & (Pm[:, 1] <= t1)
                near_ &= np.abs(Pm[:, 0] - np.interp(Pm[:, 1], np.sort(X[:, 1]), X[np.argsort(X[:, 1]), 0])) < 0.02
                cy, cz = [], []
                for y0 in np.arange(t0, t1, 0.006):
                    mb = near_ & (Pm[:, 1] >= y0) & (Pm[:, 1] < y0 + 0.006)
                    if mb.sum() >= 3:
                        w_ = sh[mb] ** 2; cy.append(y0 + 0.003); cz.append((Pm[mb, 2] * w_).sum() / w_.sum())
                if len(cy) > 3 * deg:
                    cy, cz = np.array(cy), np.array(cz); kk = np.ones(len(cy), bool)
                    for _ in range(3):
                        c2 = np.polyfit(tn(cy[kk]), cz[kk], deg); r2 = cz - np.polyval(c2, tn(cy)); kk = np.abs(r2) < 2.5 * r2[kk].std() + 2e-4
                    dz = np.polyval(c2, tn(t)) - np.polyval(cf, tn(t))
                    print(f"   {name}: crease found in {len(cy)} bands, rms {1000 * r2[kk].std():.2f}; moves the seam by z {1000 * np.abs(dz).mean():.1f} mean, {1000 * np.abs(dz).max():.1f} max")
                    cf = c2
        vz = np.unique(F[np.isin(lab, [A, B])])
        dq, _ = cKDTree(X).query(V[vz, :3]); vz = vz[(dq < zone_r) & (V[vz, ax] >= t0) & (V[vz, ax] <= t1)]
        fld = np.zeros(len(V)); fld[vz] = V[vz, 2] - np.polyval(cf, tn(V[vz, ax]))
        inz = np.zeros(len(V), bool); inz[vz] = True
        zone = np.isin(lab, [A, B]) & inz[F].all(1)
        fld *= np.sign(np.median(fld[np.unique(F[zone & (lab == A)])]))
        V, F, src, _ = cut(V, F, fld, zone); lab = lab[src]; zone = zone[src]
        fld = np.r_[fld, np.zeros(len(V) - len(fld))]; fc = fld[F].sum(1)
        ch = int((zone & (fc > 0) & (lab == B)).sum() + (zone & (fc < 0) & (lab == A)).sum())
        lab = np.where(zone, np.where(fc > 0, A, B), lab)
        print(f"   {name} run along {'xy'[ax]}: {len(run)} points, {Lr * 1000:.0f} mm-units, degree {deg}, Tripo border off the curve (z) rms {1000 * res[keep_].std():.2f}, max {1000 * np.abs(res).max():.2f}, {ch} faces moved")
    return V, F, lab

V, F, lab = recut_border(V, F, lab, FRONT, BACK, name="front/back (outside)")
V, F, lab = recut_border(V, F, lab, FRONT_IN, BACK_IN, name="front/back (lining)")
lab, nfix = clean_islands(F, lab, [COL, FRONT, BACK, FRONT_IN, BACK_IN]); print(f"   islands relabelled: {nfix} faces")

# ---------- 5. armholes: keep Tripo's sleeve seam (it is sewn into the model) but re-cut its ragged line on a smooth
# curve: offset from the armhole's best-fit plane as a Fourier curve of the angle round it, outside and lining apart,
# only where the curve really fits (the underarm dip keeps Tripo's line; smoothing it there made spikes on the tee)
def fourier(th, K=6): return np.c_[[np.ones_like(th)] + [g(k * th) for k in range(1, K + 1) for g in (np.cos, np.sin)]].T
for s_, s_in in ((LS, LS_IN), (RS, RS_IN)):
    for sl, side_labs, nm in ((s_, OUT_SIDE, "outside"), (s_in, IN_SIDE, "lining")):
        bv = shared(F, lab, [sl], side_labs)
        if len(bv) < 30: print("   armhole: too few border points"); continue
        Ca = V[bv, :3].mean(0); _, _, Va = np.linalg.svd(V[bv, :3] - Ca, full_matrices=False)
        na = Va[2] * np.sign(Va[2][0] if s_ == LS else -Va[2][0]); a1 = Va[0]; a2 = np.cross(na, a1)
        def tha(P): R = P - Ca; return np.arctan2(R @ a2, R @ a1), R @ na
        th, hh = tha(V[bv, :3]); k_ = np.ones(len(bv), bool)
        for _ in range(3):
            ca_, *_ = np.linalg.lstsq(fourier(th[k_], 8), hh[k_], rcond=None)
            rs_ = hh - fourier(th, 8) @ ca_; k_ = np.abs(rs_) < 2.5 * rs_[k_].std() + 1e-4
        if os.environ.get("ARMDBG"):
            o_ = np.argsort(th)
            for a0 in np.arange(-np.pi, np.pi, np.pi / 9):
                m_ = (th >= a0) & (th < a0 + np.pi / 9)
                if m_.sum(): print(f"     {nm} th {np.degrees(a0):5.0f}: n {int(m_.sum()):3d} |res| med {1000 * np.median(np.abs(rs_[m_])):.1f} max {1000 * np.abs(rs_[m_]).max():.1f} y {V[bv[m_], 1].mean():.3f} z {V[bv[m_], 2].mean():.3f}")
        thv, hv = tha(V[:, :3]); fld = hv - fourier(thv, 8) @ ca_                   # > 0: toward the cuff
        czs = V[F, :3].mean(1); dB, iB = cKDTree(V[bv, :3]).query(czs)
        # upper armhole only (ARM_LOW below its centre); lower down Tripo's line follows an overhanging lip the curve cannot
        fits = (np.abs(rs_)[iB] < ENV("ARM_FIT_TOL", "0.003")) & (V[bv[iB], 1] > Ca[1] - ENV("ARM_LOW", "0.0"))
        zone = np.isin(lab, [sl] + side_labs) & (dB < 0.03) & fits
        V, F, src, _ = cut(V, F, fld, zone); lab = lab[src]; zone = zone[src]
        czs = V[F, :3].mean(1); tc, hc = tha(czs); fc = hc - fourier(tc, 8) @ ca_
        to_s = zone & (fc > 0) & (lab != sl); to_b = zone & (fc < 0) & (lab == sl)
        lab[to_s] = sl
        if to_b.any():
            don = np.where(np.isin(lab, side_labs) & ~zone)[0]; tb = np.where(to_b)[0]
            _, nn_ = cKDTree(czs[don]).query(czs[tb]); lab[tb] = lab[don[nn_]]
        print(f"   armhole {s_} ({nm}): {len(bv)} border points, curve rms {1000 * rs_[k_].std():.1f}, {int(to_s.sum())} faces to sleeve, {int(to_b.sum())} to body")
ALL = [COL, FRONT, BACK, FRONT_IN, BACK_IN, LS, RS, LS_IN, RS_IN]
lab, nfix = clean_islands(F, lab, ALL); print(f"   islands relabelled: {nfix} faces")

def smooth_border(V, F, lab, A, Bs, band=0.012, rounds=None, name=""):
    """Take the saw teeth out of a kept Tripo border without moving it off its crease: the indicator of label A is
    averaged over the cloth near the border for a few rounds (a curve-shortening flow: teeth melt, straight or smoothly
    curved stretches stay put) and the border is re-cut where it crosses one half."""
    rounds = int(ENV("BORDER_SMOOTH", "40")) if rounds is None else rounds
    bv = shared(F, lab, [A], Bs)
    if len(bv) < 10 or rounds <= 0: return V, F, lab
    m = np.isin(lab, [A] + Bs)
    d = geodesic(V, F, m, bv, limit=band)
    chi = np.zeros(len(V)); cnt = np.zeros(len(V))
    np.add.at(chi, F[m].ravel(), np.repeat((lab[m] == A).astype(float), 3)); np.add.at(cnt, F[m].ravel(), 1)
    chi = chi / np.maximum(cnt, 1)
    inb = np.isfinite(d) & (cnt > 0)
    sub = F[m]; E = np.unique(np.sort(np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]], 1), axis=0)
    Ad = sp.coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),) * 2).tocsr()
    dg = np.maximum(np.asarray(Ad.sum(1)).ravel(), 1)
    for _ in range(rounds): chi = np.where(inb, 0.5 * chi + 0.5 * (Ad @ chi) / dg, chi)
    fld = chi - 0.5
    zone = m & inb[F].all(1)
    V, F, src, _ = cut(V, F, fld, zone); lab = lab[src]; zone = zone[src]
    fld = np.r_[fld, np.zeros(len(V) - len(fld))]; fc = fld[F].sum(1)
    to_a = zone & (fc > 0) & (lab != A); to_b = zone & (fc < 0) & (lab == A)
    lab[to_a] = A
    if to_b.any():
        cz_ = V[F, :3].mean(1); don = np.where(np.isin(lab, Bs) & ~zone)[0]; tb = np.where(to_b)[0]
        _, nn_ = cKDTree(cz_[don]).query(cz_[tb]); lab[tb] = lab[don[nn_]]
    print(f"   {name} border smoothed: {len(bv)} points, {int(to_a.sum())} faces in, {int(to_b.sum())} out")
    return V, F, lab
def crease_islands(F, lab, A, Bs, cos_max=ENV("CREASE_COS", "0.5"), size=4000):
    """Patches of A cut off from the rest of A by a sharp crease (the overhanging lip on the back armhole, where
    Tripo's line climbs over the lip edge) go to the neighbouring B label: the lip edge is the seam."""
    fn = face_normals(V, F); pr = edge_faces(F)
    both = (lab[pr[:, 0]] == A) & (lab[pr[:, 1]] == A) & ((fn[pr[:, 0]] * fn[pr[:, 1]]).sum(1) > cos_max)
    ps = pr[both]; G = sp.coo_matrix((np.ones(len(ps)), (ps[:, 0], ps[:, 1])), shape=(len(F), len(F)))
    _, cid = csg.connected_components(G, directed=False)
    am = lab == A; sz = np.bincount(cid[am], minlength=cid.max() + 1); main = np.argmax(sz)
    moved = 0
    for c in np.unique(cid[am]):
        if c == main or sz[c] > size or sz[c] < 20: continue
        m_ = am & (cid == c)
        nb = np.r_[lab[pr[m_[pr[:, 0]], 1]], lab[pr[m_[pr[:, 1]], 0]]]; nb = nb[np.isin(nb, Bs)]
        if len(nb) and np.isin(nb, Bs).mean() > 0: lab[m_] = np.bincount(nb).argmax(); moved += int(m_.sum())
    print(f"   {A}: {moved} faces beyond a crease returned to the body")
    return lab
for s_ in (LS, RS): lab = crease_islands(F, lab, s_, OUT_SIDE)
for s_, s_in in ((LS, LS_IN), (RS, RS_IN)):
    V, F, lab = smooth_border(V, F, lab, s_, OUT_SIDE, name=f"armhole {s_} (outside)")
    V, F, lab = smooth_border(V, F, lab, s_in, IN_SIDE, name=f"armhole {s_} (lining)")
def border_paths(F, lab, A, Bs):
    """The A|B border as ordered vertex runs: closed loops (closed=True) and open runs, longest first."""
    pr = edge_faces(F); la, lb = lab[pr[:, 0]], lab[pr[:, 1]]
    m_ = ((la == A) & np.isin(lb, Bs)) | ((lb == A) & np.isin(la, Bs))
    E = [c for c in (np.intersect1d(F[f0], F[f1]) for f0, f1 in pr[m_]) if len(c) == 2]
    nb = {}
    for a, b in E: nb.setdefault(a, []).append(b); nb.setdefault(b, []).append(a)
    seen = set(); out = []
    starts = [v for v in nb if len(nb[v]) == 1] + [v for v in nb if len(nb[v]) == 2]
    for st in starts:
        if st in seen: continue
        run = [st]; seen.add(st); prev, cur = None, st; closed = False
        while True:
            nxt = [w for w in nb[cur] if w != prev and (w not in seen or (w == st and len(run) > 2))]
            if not nxt or len(nb[cur]) > 2: break
            prev, cur = cur, nxt[0]
            if cur == st: closed = True; break
            seen.add(cur); run.append(cur)
        out.append((np.array(run), closed))
    return sorted(out, key=lambda r: -len(r[0]))

def snake_border(V, F, lab, A, Bs, sigma=ENV("SNAKE_SIGMA", "0.006"), band=0.008, name=""):
    """One clean stitch line along the lip: the border loop is smoothed as a 1-D curve (Gaussian along its arclength,
    so mm-scale saw teeth go and the run of the lip stays), and the cloth within band of it is re-cut on the signed
    distance to that curve in the surface (tangent x normal), only on cloth that faces the same way as the curve."""
    runs = [r for r in border_paths(F, lab, A, Bs) if len(r[0]) >= 30]
    if not runs: print(f"   {name}: no border run, kept"); return V, F, lab
    Ps_l, Ts_l, idx_l, old = [], [], [], []
    for loop, closed in runs:
        P = V[loop, :3]; seg = np.linalg.norm(np.diff(P, axis=0, append=P[:1] if closed else P[-1:]), axis=1)
        s = np.r_[0, np.cumsum(seg)[:-1]]; L = seg.sum()
        ds = s[None, :] - s[:, None]
        if closed: ds = (ds + L / 2) % L - L / 2
        W = np.exp(-ds ** 2 / (2 * sigma ** 2)); W /= W.sum(1, keepdims=True)
        Ps = W @ P
        if not closed:                                   # open run: ease back to the raw ends (they meet other seams)
            e = np.minimum(s, s[-1] - s); wt = np.clip(e / (2 * sigma), 0, 1)[:, None]; Ps = P + wt * (Ps - P)
        Ts = np.gradient(Ps, axis=0)
        if closed: Ts = np.roll(Ps, -1, 0) - np.roll(Ps, 1, 0)
        Ps_l.append(Ps); Ts_l.append(Ts / np.maximum(np.linalg.norm(Ts, axis=1, keepdims=True), 1e-12)); idx_l.append(loop)
        old.append(np.linalg.norm(P - Ps, axis=1))
    loop = np.concatenate(idx_l); Ps = np.concatenate(Ps_l); Ts = np.concatenate(Ts_l); old = np.concatenate(old)
    L = sum(np.linalg.norm(np.diff(p_, axis=0), axis=1).sum() for p_ in Ps_l)
    Wn = None
    vn = np.zeros((len(V), 3)); fn = face_normals(V, F)
    for k in range(3): np.add.at(vn, F[:, k], fn)
    vn /= np.maximum(np.linalg.norm(vn, axis=1, keepdims=True), 1e-12)
    _, jn = cKDTree(V[loop, :3]).query(V[loop, :3], k=12); Ns = vn[loop][jn].mean(1); Ns /= np.linalg.norm(Ns, axis=1, keepdims=True)
    Bn = np.cross(Ns, Ts)
    # dense curve so the nearest point is exact to well under a mm
    k = 8; tt = np.arange(k) / k
    Pn = np.concatenate([np.roll(p_, -1, 0) if c else np.r_[p_[1:], p_[-1:]] for p_, (_, c) in zip(Ps_l, runs)])
    Pd = (Ps[:, None] * (1 - tt)[None, :, None] + Pn[:, None] * tt[None, :, None]).reshape(-1, 3)
    Bd = np.repeat(Bn, k, 0); Nd = np.repeat(Ns, k, 0)
    m = np.isin(lab, [A] + Bs)
    d = geodesic(V, F, m, loop, limit=band)
    near = np.isfinite(d)
    dist, j = cKDTree(Pd).query(V[:, :3])
    fld = ((V[:, :3] - Pd[j]) * Bd[j]).sum(1)
    near &= ((vn * Nd[j]).sum(1) > 0.3)
    # orient: positive toward A
    fa = np.where(m & (lab == A))[0]; ca = V[F[fa], :3].mean(1); _, ja = cKDTree(Pd).query(ca)
    rid = np.repeat(np.concatenate([np.full(len(r), i) for i, (r, _) in enumerate(runs)]), k)
    sa = ((ca - Pd[ja]) * Bd[ja]).sum(1); okf = np.isin(F[fa], np.where(near)[0]).all(1)
    sg = np.array([np.sign(np.median(sa[okf & (rid[ja] == i)])) if (okf & (rid[ja] == i)).any() else 1.0 for i in range(len(runs))])
    fld *= sg[rid[j]]
    zone = m & near[F].all(1)
    V, F, src, _ = cut(V, F, fld, zone); lab = lab[src]; zone = zone[src]
    fld = np.r_[fld, np.zeros(len(V) - len(fld))]; fc = fld[F].sum(1)
    to_a = zone & (fc > 0) & (lab != A); to_b = zone & (fc < 0) & (lab == A)
    lab[to_a] = A
    if to_b.any():
        cz_ = V[F, :3].mean(1); don = np.where(np.isin(lab, Bs) & ~zone)[0]; tb = np.where(to_b)[0]
        _, nn_ = cKDTree(cz_[don]).query(cz_[tb]); lab[tb] = lab[don[nn_]]
    print(f"   {name} stitch line: {len(runs)} runs {[len(r) for r, _ in runs]} ({sum(c for _, c in runs)} closed), {1000 * L:.0f} mm, teeth removed mm med {1000 * np.median(old):.2f} max {1000 * old.max():.2f}, {int(to_a.sum())} faces in, {int(to_b.sum())} out")
    return V, F, lab
for _pass in range(int(ENV("SNAKE", "1"))):
    for s_, s_in in ((LS, LS_IN), (RS, RS_IN)):
        V, F, lab = snake_border(V, F, lab, s_, OUT_SIDE, name=f"armhole {s_} (outside)")
        V, F, lab = snake_border(V, F, lab, s_in, IN_SIDE, name=f"armhole {s_} (lining)")
lab, nfix = clean_islands(F, lab, ALL); print(f"   islands relabelled: {nfix} faces")
# hem band inner (turned-up) wall: front / back from the outer wall right in front of it
cz = V[F, :3].mean(1); hb = np.where(lab == HEM)[0]; don = np.where(np.isin(lab, OUT_SIDE) & (cz[:, 1] < V[:, 1].min() + 0.08))[0]
_, nn_ = cKDTree(cz[don]).query(cz[hb]); lab[hb] = np.where(lab[don[nn_]] == FRONT, HEM_F, HEM_B)
if os.environ.get("STOP") == "arm":
    debug_labels(os.environ["DEBUG_GLB"], V, F, lab); sys.exit()

# ---------- 6. sleeves: open each one along the underarm (a plane through the sleeve axis and the armpit), as sewn
for s_, s_in in ((LS, LS_IN), (RS, RS_IN)):
    lab = np.where(lab == s_, SL_OUT[s_], np.where(lab == s_in, SL_IN[s_], lab))
seam_info = {}
for s in (LS, RS):
    arm = shared(F, lab, [SL_OUT[s]], [FRONT, BACK]); cuffv = shared(F, lab, [SL_OUT[s]], [SL_IN[s]])
    ca, cc = V[arm, :3].mean(0), V[cuffv, :3].mean(0)
    ax = (cc - ca) / np.linalg.norm(cc - ca)
    pit = V[arm[np.argmin(V[arm, 1])], :3]                    # lowest point of the armhole = armpit
    print(f"   sleeve {s}: armhole centre {np.round(ca, 3)}, cuff centre {np.round(cc, 3)}, armpit {np.round(pit, 3)}")
    d = pit - ca; d -= ax * (d @ ax); d /= np.linalg.norm(d)
    n = np.cross(ax, d)
    msl = np.isin(lab, [SL_OUT[s], SL_IN[s]])
    V, F, src, f = cut(V, F, (V[:, :3] - ca) @ n, msl); lab = lab[src]
    f = (V[:, :3] - ca) @ n
    msl = np.isin(lab, [SL_OUT[s], SL_IN[s]])
    zero = (np.abs(f) < 1e-9) & (((V[:, :3] - ca) @ d) > 0)
    zero &= np.isin(np.arange(len(V)), F[msl])
    # keep only the zero line that starts at the armpit: wrinkles can cross the plane elsewhere
    sub = F[msl]; E = np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]]
    E = E[zero[E[:, 0]] & zero[E[:, 1]]]
    G = sp.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(len(V),) * 2)
    nc, cl = csg.connected_components(G, directed=False)
    zv_all = np.where(zero)[0]
    armv = shared(F, lab, [SL_OUT[s]], [FRONT, BACK])
    start = zv_all[np.argmin(np.linalg.norm(V[zv_all, :3] - pit, axis=1))]
    comps = {c: (cl[zv_all] == c).sum() for c in np.unique(cl[zv_all])}
    # the longest piece that comes within 2 cm of the armpit (a tiny piece can sit nearer to it)
    dpit = {c: np.linalg.norm(V[zv_all[cl[zv_all] == c], :3] - pit, axis=1).min() for c in comps}
    cand = [c for c in comps if dpit[c] < 0.02] or list(comps)
    keep_c = max(cand, key=lambda c: comps[c])
    zero = np.zeros(len(V), bool); zero[zv_all[cl[zv_all] == keep_c]] = True
    print(f"   seam line pieces {sorted(comps.values(), reverse=True)[:5]}, kept {zero.sum()}")
    pos_face = msl & (f[F] > 1e-9).any(1)
    zv = np.where(zero)[0]; copy = np.full(len(V), -1); copy[zv] = len(V) + np.arange(len(zv))
    V = np.r_[V, V[zv]]
    sel = pos_face[:, None] & zero[F]
    F = np.where(sel, copy[F], F)
    seam_info[s] = dict(ax=ax, d=d, n=n, ca=ca, copies=set(copy[zv].tolist()), originals=set(zv.tolist()))
    print(f"sleeve {s}: armhole {len(arm)} cuff {len(cuffv)} seam verts {len(zv)}")

if os.environ.get("STOP") == "sleeve":
    debug_labels(os.environ["DEBUG_GLB"], V, F, lab); sys.exit()

# ---------- 7. pattern outlines from the layout's preset PNGs (as the tee)
def outline(path):
    im = np.array(Image.open(path).convert("RGBA"))[:, :, 3] > 128
    H, W = im.shape
    c = max(measure.find_contours(np.pad(im, 1).astype(float), 0.5), key=len) - 1   # (row, col)
    xy = np.c_[c[:, 1], c[:, 0]].clip([0, 0], [W - 1, H - 1])
    return xy, W, H
def cyc(xy, i, j):
    return xy[i:j + 1] if j >= i else np.r_[xy[i:], xy[:j + 1]]
def body_landmarks(xy, W, H):
    top = np.where(xy[:, 1] <= 1.5)[0]
    nl = top[np.argmin(np.abs(xy[top, 0] - W * 0.33))]; nr = top[np.argmin(np.abs(xy[top, 0] - W * 0.67))]
    left = np.where(xy[:, 0] <= 1.5)[0]; right = np.where(xy[:, 0] >= W - 2.5)[0]
    al = left[np.argmin(xy[left, 1])]; ar = right[np.argmin(xy[right, 1])]
    hl = np.argmin(np.hypot(xy[:, 0], xy[:, 1] - H)); hr = np.argmin(np.hypot(xy[:, 0] - W, xy[:, 1] - H))
    def tip(a, b):
        seg = cyc(xy, a, b) if True else None
        idx = (np.arange(a, a + len(seg)) % len(xy))
        p0, p1 = xy[a], xy[b]; dn = np.abs(np.cross(p1 - p0, seg - p0)) / np.linalg.norm(p1 - p0)
        return idx[np.argmax(dn)]
    return dict(NL=nl, NR=nr, AL=al, AR=ar, HL=hl, HR=hr), tip
def ordered(xy, names, L):
    """Return the landmark names in contour order starting at names[0]."""
    return sorted(names, key=lambda k: (L[k] - L[names[0]]) % len(xy))

def body_target(path):
    xy, W, H = outline(path)
    L, tip = body_landmarks(xy, W, H)
    # make the contour run NL -> NR along the neck (the short way across the top between them)
    if not (ordered(xy, ["NL", "NR", "AR", "HR", "HL", "AL"], L) == ["NL", "NR", "AR", "HR", "HL", "AL"]):
        xy = xy[::-1].copy(); L, tip = body_landmarks(xy, W, H)
    assert ordered(xy, ["NL", "NR", "AR", "HR", "HL", "AL"], L) == ["NL", "NR", "AR", "HR", "HL", "AL"], "body contour order"
    L["SR"] = tip(L["NR"], L["AR"]); L["SL"] = tip(L["AL"], L["NL"])
    seq = ["NL", "NR", "SR", "AR", "HR", "HL", "AL", "SL"]
    segs = {f"{a}-{b}": cyc(xy, L[a], L[b]) for a, b in zip(seq, seq[1:] + seq[:1])}
    return segs, W, H
def sleeve_target(path):
    xy, W, H = outline(path)
    def lm(xy):
        cl = np.argmin(xy[:, 0] + 0.01 * xy[:, 1]); cr = np.argmax(xy[:, 0] - 0.01 * xy[:, 1])
        top = np.argmin(xy[:, 1] + 0.001 * np.abs(xy[:, 0] - W / 2))
        bl = np.argmin(np.hypot(xy[:, 0] - W * 0.33, xy[:, 1] - H)); br = np.argmin(np.hypot(xy[:, 0] - W * 0.67, xy[:, 1] - H))
        return dict(CL=cl, TOP=top, CR=cr, BR=br, BL=bl)
    L = lm(xy)
    if ordered(xy, ["CL", "TOP", "CR", "BR", "BL"], L) != ["CL", "TOP", "CR", "BR", "BL"]:
        xy = xy[::-1].copy(); L = lm(xy)
    assert ordered(xy, ["CL", "TOP", "CR", "BR", "BL"], L) == ["CL", "TOP", "CR", "BR", "BL"], "sleeve contour order"
    seq = ["CL", "TOP", "CR", "BR", "BL"]
    return {f"{a}-{b}": cyc(xy, L[a], L[b]) for a, b in zip(seq, seq[1:] + seq[:1])}, W, H

def arclen(p, win=9):
    """Arc-length share along a 3D polyline, measured on a smoothed copy so wrinkle zig-zags don't count."""
    if len(p) > 2 * win:
        k = np.ones(win) / win
        p = np.c_[[np.convolve(np.pad(p[:, i], win // 2, mode="edge"), k, mode="valid") for i in range(3)]].T
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    return d / d[-1]
def resample(poly, t):
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(poly, axis=0), axis=1))]
    d /= d[-1] if d[-1] > 0 else 1
    return np.c_[np.interp(t, d, poly[:, 0]), np.interp(t, d, poly[:, 1])]

# ---------- 8. harmonic map of each body panel with its boundary pinned to the pattern outline (as the tee)
def disk_loop(F, m):
    sub = F[m]; E = np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]]
    s = np.sort(E, 1); u, c = np.unique(s, axis=0, return_counts=True)
    b = set(map(tuple, u[c == 1])); nxt = {}
    for a, bb in E:
        if (min(a, bb), max(a, bb)) in b: nxt[a] = bb
    loops, seen = [], set()
    for v in list(nxt):
        if v in seen: continue
        Lp = [v]; seen.add(v); w = nxt[v]
        while w != v and w in nxt and w not in seen: Lp.append(w); seen.add(w); w = nxt[w]
        loops.append(Lp)
    loops.sort(key=len, reverse=True)
    if len(loops) > 1: print("   note: extra boundary loops", [(len(l), V[l, :3].mean(0).round(3).tolist()) for l in loops[1:6]])
    if len(loops) > 1 and os.environ.get("LOOPDBG"):
        for Lp in loops[1:3]:
            S_ = set(Lp); ff = np.where(~m & np.isin(F, Lp).sum(1).astype(bool))[0]
            print("      loop", len(Lp), "labels outside:", dict(zip(*np.unique(lab[ff], return_counts=True))), "inside m faces touching:", int((m & np.isin(F, Lp).any(1)).sum()))
    return np.array(loops[0])

def harmonic(V, F, m, bidx, bxy):
    sub = F[m]; verts = np.unique(sub); idx = np.full(len(V), -1); idx[verts] = np.arange(len(verts))
    T = idx[sub]; X = VS[verts, :3]; n = len(verts)
    I, J, W_ = [], [], []
    for k in range(3):
        i, j, o = T[:, k], T[:, (k + 1) % 3], T[:, (k + 2) % 3]
        e1, e2 = X[i] - X[o], X[j] - X[o]
        cot = (e1 * e2).sum(1) / (np.linalg.norm(np.cross(e1, e2), axis=1) + 1e-20)
        w = np.maximum(cot, 1e-3) / 2
        I += [i, j]; J += [j, i]; W_ += [w, w]
    Wm = sp.coo_matrix((np.concatenate(W_), (np.concatenate(I), np.concatenate(J))), shape=(n, n)).tocsr()
    Lap = sp.diags(np.asarray(Wm.sum(1)).ravel()) - Wm
    b = idx[bidx]; isb = np.zeros(n, bool); isb[b] = True; fr = np.where(~isb)[0]
    U = np.zeros((n, 2)); U[b] = bxy
    A = Lap[fr][:, fr].tocsc(); rhs = -Lap[fr][:, b] @ bxy
    solve = spl.factorized(A)
    U[fr, 0] = solve(rhs[:, 0]); U[fr, 1] = solve(rhs[:, 1])
    # light uniform smoothing of the inside (edges stay pinned) to take out wrinkle noise. Off for v2: its mesh
    # spacing is uneven, so graph smoothing pulls the UVs off the true surface distances and the print wobbles
    Au = (Wm > 0).astype(float); du = np.asarray(Au.sum(1)).ravel()
    for _ in range(int(os.environ.get("UV_ROUNDS", "0"))):
        Us = (Au @ U) / du[:, None]; U[fr] = 0.5 * U[fr] + 0.5 * Us[fr]
    h = float(os.environ.get("UV_FIT", "0.008"))
    f0 = int(flip_mask(U, T).sum())
    U = repair_flips(U, T, Au, isb); U = untangle(U, T, Au, isb); U = repair_flips(U, T, Au, isb)
    fm_ = flip_mask(U, T); npin = isb[T[fm_]].sum(1)
    a_ = U[T[:, 1]] - U[T[:, 0]]; c_ = U[T[:, 2]] - U[T[:, 0]]; ua = np.abs(a_[:, 0] * c_[:, 1] - a_[:, 1] * c_[:, 0])
    print(f"   flipped share: {100 * fm_.mean():.3f}% of faces, {100 * ua[fm_].sum() / ua.sum():.4f}% of the panel area")
    if os.environ.get("DUMP"): np.savez(os.environ["DUMP"] + f"_{n}.npz", U=U, T=T, isb=isb, X=X, b=b)
    print(f"   harmonic map flips: cotan {f0}, after untangling {int(fm_.sum())} (by pinned corners 0/1/2/3: {np.bincount(npin, minlength=4).tolist()})")
    if h > 0: U = fit3d(V[verts, :3], U, isb, h, Nrm=V[verts, 3:6], T=T)
    a = U[T[:, 1]] - U[T[:, 0]]; c = U[T[:, 2]] - U[T[:, 0]]; ar = a[:, 0] * c[:, 1] - a[:, 1] * c[:, 0]
    flips = min((ar > 0).sum(), (ar < 0).sum())
    if os.environ.get("FLIPDBG"):
        fl = (ar > 0) if (ar > 0).sum() < (ar < 0).sum() else (ar < 0)
        cf = V[verts[T[fl]], :3].mean(1); cl_ = np.round(cf / 0.02).astype(int)
        u_, c_ = np.unique(cl_, axis=0, return_counts=True); o_ = np.argsort(-c_)[:8]
        print("   flipped clusters (2 cm cells):", [(tuple(np.round(u_[k] * 0.02, 2)), int(c_[k])) for k in o_])
    return verts, U, flips

def repair_flips(U, T, Au, pinned, rounds=60):
    """Free points of flipped faces try a few spots (where they are, their neighbours' average, and mirrored to the
    inside of a pinned border edge) and keep the one that turns over the fewest faces round them."""
    U = U.copy(); n = len(U)
    vf = sp.coo_matrix((np.ones(T.size), (T.ravel(), np.repeat(np.arange(len(T)), 3))), shape=(n, len(T))).tocsr()
    du = np.asarray(Au.sum(1)).ravel()
    def area(tris, P): a = P[tris[:, 1]] - P[tris[:, 0]]; c = P[tris[:, 2]] - P[tris[:, 0]]; return a[:, 0] * c[:, 1] - a[:, 1] * c[:, 0]
    good = np.sign(np.median(area(T, U)))
    for _ in range(rounds):
        fm = area(T, U) * good <= 0
        cand_v = np.unique(T[fm]); cand_v = cand_v[~pinned[cand_v]]
        if not len(cand_v): break
        avg = (Au @ U) / du[:, None]; changed = 0
        for v in cand_v:
            fs = vf[v].indices; tris = T[fs]
            opts = [U[v].copy(), avg[v]]
            for t in tris:
                if pinned[t].sum() == 2:
                    a_, b_ = U[t[pinned[t]]]; d_ = b_ - a_; nrm = np.array([-d_[1], d_[0]]) / (np.linalg.norm(d_) + 1e-12)
                    p = U[v] - a_; off = p @ nrm; opts.append(U[v] - 2 * off * nrm); opts.append(0.5 * (a_ + b_) - np.sign(off) * nrm * 0.05 * np.linalg.norm(d_))
            for t_ in (0.25, 0.5, 0.75): opts.append(U[v] + t_ * (avg[v] - U[v]))
            ring = np.unique(tris); ring = ring[ring != v]
            for w_ in ring: opts.append(U[v] + 0.4 * (U[w_] - U[v]))
            for t in tris: opts.append(U[t].mean(0))
            best, bs = U[v].copy(), None
            for o in opts:
                U[v] = o; sc = ((area(tris, U) * good) <= 0).sum()
                if bs is None or sc < bs: bs, best = sc, o.copy()
            if not np.allclose(best, opts[0]): changed += 1
            U[v] = best
        if not changed: break
    return U

def untangle(U, T, Au, pinned, iters=int(ENV('UNTANGLE', '30'))):
    """Fold-free repair: where the cotan map flips a face (tight lip folds, thin slivers next to a re-cut seam), the
    free points round it are re-solved as a Tutte map (uniform positive weights, so convex combinations of their
    neighbours) with the ring outside the patch held; the patch grows until nothing in it is flipped."""
    U = U.copy(); n = len(U); grow = 1
    for it in range(iters):
        fm = flip_mask(U, T) & (pinned[T].sum(1) < 2)        # seam slivers with two pinned corners can't move
        if not fm.any(): break
        reg = np.zeros(n, bool); reg[np.unique(T[fm])] = True
        for _ in range(grow): reg = reg | ((Au @ reg.astype(float)) > 0)
        fr = np.where(reg & ~pinned)[0]
        if not len(fr): break
        hold = np.where(~reg | pinned)[0]
        Lu = sp.diags(np.asarray(Au.sum(1)).ravel()) - Au
        A = Lu[fr][:, fr].tocsc(); rhs = -Lu[fr][:, hold] @ U[hold]
        sol = spl.factorized(A); U[fr, 0] = sol(rhs[:, 0]); U[fr, 1] = sol(rhs[:, 1])
        grow += 1
    return U

def flip_mask(U, T):
    a = U[T[:, 1]] - U[T[:, 0]]; c = U[T[:, 2]] - U[T[:, 0]]; ar = a[:, 0] * c[:, 1] - a[:, 1] * c[:, 0]
    return (ar > 0) if (ar > 0).sum() < (ar < 0).sum() else (ar < 0)

def fit3d(X, U, pinned, h, wrap=0.0, Nrm=None, T=None, group=None, ujump=0.0):
    """Make the UVs a smooth function of 3D position: each point takes the value of a Gaussian-weighted local
    linear fit (radius h) of its neighbours' UVs, so uneven mesh spacing and surface noise can't make printed lines
    wobble. Pattern edges stay pinned; the change ramps in over 2h from them. Prints the wobble removed (px at 1536).
    With normals, neighbours facing away (the other side of a tight fold, e.g. the armhole lip) are left out; with
    triangles, any face the fit would flip is eased back toward the harmonic map until it isn't flipped."""
    tree = cKDTree(X); out = U.copy(); n = len(X)
    for s0 in range(0, n, 4000):
        q = np.arange(s0, min(n, s0 + 4000))
        nb = tree.query_ball_point(X[q], 2.5 * h)
        for j, (i, ids) in enumerate(zip(q, nb)):
            ids = np.asarray(ids)
            if Nrm is not None: ids = ids[(Nrm[ids] @ Nrm[i]) > 0.3]
            if group is not None: ids = ids[group[ids] == group[i]]
            if ujump: ids = ids[np.abs(U[ids, 0] - U[i, 0]) < ujump]           # never across the opened sleeve seam
            D = X[ids] - X[i]
            w = np.exp(-(D ** 2).sum(1) / (2 * h * h))
            A = np.c_[np.ones(len(ids)), D] * np.sqrt(w)[:, None]
            Ui = U[ids].copy()
            if wrap: Ui[:, 0] = U[i, 0] + (Ui[:, 0] - U[i, 0] + wrap / 2) % wrap - wrap / 2   # sleeve: u wraps round
            coef, *_ = np.linalg.lstsq(A, Ui * np.sqrt(w)[:, None], rcond=None)
            out[i] = coef[0]
    bd, _ = cKDTree(X[pinned]).query(X) if pinned.any() else (np.full(n, 1e9), None)
    t = np.clip(bd / (2 * h), 0, 1)
    if T is not None:
        U0f = int(flip_mask(U, T).sum())
        for _ in range(12):
            cur = U + t[:, None] * (out - U); fm = flip_mask(cur, T)
            if wrap: fm &= np.ptp(cur[T, 0], axis=1) < wrap / 2
            bad = np.unique(T[fm])
            if not len(bad): break
            t[bad] *= 0.5
        t[bad] = 0 if len(bad) else t[bad]
    out = U + t[:, None] * (out - U); out[pinned] = U[pinned]
    k = 1536 / max(np.ptp(U[:, 0]), np.ptp(U[:, 1]), 1e-9)
    dv = np.linalg.norm(out - U, axis=1) * k
    msg = f", flips before {U0f} after {int(flip_mask(out, T).sum())}" if T is not None else ""
    print(f"   3D fit (h {h}): wobble removed px median {np.median(dv):.2f}, p95 {np.percentile(dv, 95):.2f}{msg}")
    return out

def runs_of(types, short=45):
    """Cyclic runs of equal types -> list of (type, start, end) over edge indices.
    A short run squeezed between two runs of one type (or any run under 4 edges) takes their type."""
    types = types.copy(); n = len(types)
    def split():
        if not (types != types[0]).any(): return [[types[0], 0, n - 1]]
        i0 = int(np.argmax(types != np.roll(types, 1))); r = []; i = i0
        while True:
            j = i
            while types[(j + 1) % n] == types[i] and (j + 1) % n != i0: j += 1
            r.append([types[i], i, j % n]); i = (j + 1) % n
            if i == i0: return r
    for _ in range(400):
        r = split(); k_ = len(r); done = True
        for k, (t, a, b) in enumerate(r):
            ln = ((b - a) % n) + 1; pt, nt = r[k - 1][0], r[(k + 1) % k_][0]
            if k_ > 1 and (ln < 4 or (ln < short and pt == nt)):
                for e in range(a, a + ln): types[e % n] = pt
                done = False; break
        if done: return r
    return split()

UV = np.full((len(V), 2), np.nan); UVS = {}; CUR = [None]
# the maps are solved on a smoothed copy of the surface: Tripo's fine crinkle noise skews the cotan weights and
# arc lengths, which shows up as wavy lines in the print (UV_SMOOTH rounds of Taubin, 0 = solve on the raw surface)
VS = V.copy()
def uv_noise(verts, U, W, H):
    """median / 95th percentile distance (canvas px at 1536) between a point's UV and its neighbours' mean"""
    sub = F[np.isin(F, verts).all(1)]; E = np.unique(np.sort(np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]], 1), axis=0)
    idx = np.full(len(V), -1); idx[verts] = np.arange(len(verts)); e = idx[E]
    A = sp.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(verts),) * 2).tocsr()
    dg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)[:, None]
    P = U / [W, H] * 1536; dev = np.linalg.norm(P - (A @ P) / dg, axis=1)
    return np.round(np.percentile(dev, [50, 95]), 2).tolist()
def fill_unknown(c, unk):
    """border edges with no known neighbour (open edges, tiny slivers where three parts meet) join the run before them"""
    c = c.copy(); n = len(c)
    if (c == unk).all(): return c
    i0 = int(np.argmax(c != unk))
    for k in range(1, n + 1):
        i = (i0 + k) % n
        if c[i] == unk: c[i] = c[(i - 1) % n]
    return c
def map_body(face_label, preset_png, side, mirror):
    """side: neighbour labels; mirror False = seen from the front (image left = -X)."""
    m = lab == face_label
    loop = disk_loop(F, m)
    nb_lab = {}
    pairs = edge_faces(F)
    ek = {}
    for a, b in pairs:
        for x, y in ((a, b), (b, a)):
            if m[x] and not m[y]:
                for e in ((F[x, 0], F[x, 1]), (F[x, 1], F[x, 2]), (F[x, 2], F[x, 0])):
                    if set(e) <= set(F[y]): ek[(min(e), max(e))] = lab[y]
    types = np.array([ek.get((min(loop[i], loop[(i + 1) % len(loop)]), max(loop[i], loop[(i + 1) % len(loop)])), -1) for i in range(len(loop))])
    name = {COL: "neck", HEM_F: "hem", HEM_B: "hem", FRONT_IN: "hem", BACK_IN: "hem", SL_OUT[LS]: "arm+", SL_OUT[RS]: "arm-", SL_IN[LS]: "arm+", SL_IN[RS]: "arm-", side: "seam"}
    tnames = np.array([name.get(t, "seam" if t in (FRONT, BACK) else "?") for t in types])
    codes = {k: i for i, k in enumerate(["neck", "hem", "arm+", "arm-", "seam", "?"])}
    r = runs_of(fill_unknown(np.array([codes[t] for t in tnames]), codes['?']))
    inv_codes = {v: k for k, v in codes.items()}
    r = [(inv_codes[t], a, b) for t, a, b in r]
    print("   runs", [(t, (b - a) % len(loop) + 1) for t, a, b in r])
    print("   run centres", [(t, V[loop[a:b+1], :3].mean(0).round(3).tolist()) for t, a, b in r if b >= a])
    print("   neighbour labels", dict(zip(*np.unique(types, return_counts=True))))
    assert len(r) == 8, "expected 8 boundary runs on a body panel"
    # rotate so the neck run comes first
    k = [t for t, _, _ in r].index("neck"); r = r[k:] + r[:k]
    # image-left armhole: seen from the front image-left is -X ('arm-'); seen from behind it's +X
    left_arm = "arm+" if mirror else "arm-"
    seqtypes = [t for t, _, _ in r]
    # expected after neck: shoulder R, arm R, side R, hem, side L, arm L, shoulder L  (pattern order NL->NR->SR->AR...)
    if seqtypes[2] == left_arm:                                    # loop runs the other way: reverse it
        loop = loop[::-1]; return map_body_loop(m, loop, ek, preset_png, left_arm, name)
    return map_body_loop(m, loop, ek, preset_png, left_arm, name)
def map_body_loop(m, loop, ek, preset_png, left_arm, name):
    n = len(loop)
    types = np.array([ek.get((min(loop[i], loop[(i + 1) % n]), max(loop[i], loop[(i + 1) % n])), -1) for i in range(n)])
    codes = {"neck": 0, "hem": 1, "arm+": 2, "arm-": 3, "seam": 4, "?": 5}
    tn = [name.get(t, "seam" if t in (FRONT, BACK) else "?") for t in types]
    r = runs_of(fill_unknown(np.array([codes[t] for t in tn]), codes['?'])); ic = {v: k for k, v in codes.items()}
    r = [(ic[t], a, b) for t, a, b in r]
    k = [t for t, _, _ in r].index("neck"); r = r[k:] + r[:k]
    assert r[2][0] != left_arm and r[6][0] == left_arm, f"orientation {[t for t,_,_ in r]}"
    segs, W, H = body_target(preset_png)
    order = ["NL-NR", "NR-SR", "SR-AR", "AR-HR", "HR-HL", "HL-AL", "AL-SL", "SL-NL"]
    bidx, bxy = [], []
    for (t, a, b), sname in zip(r, order):
        vs = [loop[(a + e) % n] for e in range(((b - a) % n) + 2)]           # run edges a..b -> vertices a..b+1
        if sname == "NL-NR" and CUR[0] == FRONT:
            # V neck on a round-neck pattern: the V point goes to the pattern's centre-front neck (lowest point of
            # its neck curve), each side of the V to its half of the curve
            vi = int(np.argmin(V[vs, 1])); seg = segs[sname]; ci = int(np.argmax(seg[:, 1]))
            print(f"   V point -> pattern neck point {seg[ci].round(1).tolist()} (side lengths {vi} / {len(vs) - 1 - vi} edges)")
            for part_vs, part_seg in ((vs[:vi + 1], seg[:ci + 1]), (vs[vi:], seg[ci:])):
                xy = resample(part_seg, arclen(VS[part_vs, :3])); bidx += part_vs[:-1]; bxy.append(xy[:-1])
            continue
        d = arclen(VS[vs, :3])
        xy = resample(segs[sname], d)
        bidx += vs[:-1]; bxy.append(xy[:-1])
    bxy = np.concatenate(bxy)
    verts, U, flips = harmonic(V, F, m, np.array(bidx), bxy)
    UV[verts] = U / [W, H]; UVS[CUR[0]] = (verts, U / [W, H])
    print(f"   mapped {len(verts)} verts, flipped faces {flips}, uv noise px {uv_noise(verts, U, W, H)}")


def give_ears(lab, P, others, rounds=4):
    """A panel face with all three corners on the panel's border (an 'ear' the seam re-cut leaves behind) cannot be
    laid flat on a concave pattern edge (armhole, neck) without turning over, so it goes to the piece across the seam,
    where that edge is convex. Changes the seam by under a face width."""
    tot = 0
    for _ in range(rounds):
        pr = edge_faces(F); m = lab == P
        x = pr[m[pr[:, 0]] != m[pr[:, 1]]]
        nin = np.bincount(pr[m[pr[:, 0]] & m[pr[:, 1]]].ravel(), minlength=len(F))   # edges shared inside the panel
        ear = m & (nin == 1)                                                          # two border edges, one inside
        if not ear.any(): break
        moved = 0
        for a, b in x:
            for f, g in ((a, b), (b, a)):
                if ear[f] and lab[g] in others and lab[f] == P: lab[f] = lab[g]; moved += 1
        tot += moved
        if not moved: break
    print(f"   {P}: {tot} ear faces handed across the seam")
    return lab
if ENV("EARS", "1"):
    for P_ in (FRONT, BACK): lab = give_ears(lab, P_, [SL_OUT[LS], SL_OUT[RS], COL])
print("front:"); CUR[0] = FRONT; map_body(FRONT, f"{preset}/front.png", BACK, mirror=False)
print("back:"); CUR[0] = BACK; map_body(BACK, f"{preset}/back.png", FRONT, mirror=True)

def map_sleeve_cyl(s, preset_png):
    """v2 sleeves: unwrap round the sleeve's axis. u = angle (opened at the underarm seam, seen from outside),
    v = from the armhole to the cuff at that angle; the pattern's top curve takes the armhole, its bottom the cuff."""
    m = lab == SL_OUT[s]; vs = verts_of(F, m); info = seam_info[s]
    ax, d, n_, ca = info["ax"], info["d"], info["n"], info["ca"]
    r = V[vs, :3] - ca; t = r @ ax
    phi = np.mod(np.arctan2(r @ n_, r @ d), 2 * np.pi)
    cp = np.isin(vs, list(info["copies"])); og = np.isin(vs, list(info["originals"]))
    phi[cp] = 0; phi[og] = 2 * np.pi                         # seam copies (the +n side) sit at angle 0, originals at 2 pi
    PHI[s] = (vs, phi.copy())
    u = phi / (2 * np.pi)
    front_at_quarter = n_[2] > 0                                # phi = pi/2 lies toward +n
    if (s == LS) != front_at_quarter: u = 1 - u                 # +X sleeve: image-left = front; -X: image-left = back
    bins = 72; bi = np.clip((u * bins).astype(int), 0, bins - 1)
    tmin = np.full(bins, np.inf); tmax = np.full(bins, -np.inf)
    np.minimum.at(tmin, bi, t); np.maximum.at(tmax, bi, t)
    k = np.ones(5) / 5
    sm = lambda a: np.convolve(np.pad(a, 2, mode="wrap"), k, mode="valid")
    tmin, tmax = sm(tmin), sm(tmax)
    uc = (np.arange(bins) + 0.5) / bins
    tt, tb = np.interp(u, uc, tmin), np.interp(u, uc, tmax)
    v = np.clip((t - tt) / np.maximum(tb - tt, 1e-6), 0, 1)
    im = np.array(Image.open(preset_png).convert("RGBA"))[:, :, 3] > 128; H, W = im.shape
    cols = np.clip((u * (W - 1)).astype(int), 0, W - 1)
    first = np.where(im.any(0), im.argmax(0), 0); last = np.where(im.any(0), H - 1 - im[::-1].argmax(0), H - 1)
    if os.environ.get("SLEEVE_V", "cuff") == "cuff":
        # Sewn like the pattern: a Coons patch from the four pattern edges. Underarm seam (u = 0 / 1) = the two
        # slanted side edges, cuff = the hem line, armhole = the cap curve between the underarm corners.
        ys, xs = np.where(im)
        row = lambda yy: np.where(im[int(np.clip(round(yy), 0, H - 1))])[0]
        cnt = im.sum(1); yh = ys.max()                                          # hem = last full-width row
        while yh > 0 and cnt[yh] < 0.97 * cnt[max(yh - 30, 0)]: yh -= 1
        xlh, xrh = row(yh).min(), row(yh).max()
        xl_ua, xr_ua = xs.min(), xs.max()
        yl_ua = ys[xs == xl_ua].mean(); yr_ua = ys[xs == xr_ua].mean()
        def T(uu):                                                              # cap curve, by x
            x = xl_ua + uu * (xr_ua - xl_ua); return x, first[np.clip(np.round(x).astype(int), 0, W - 1)].astype(float)
        def side(ss, y_ua, left):                                               # slanted edge, hem -> underarm
            yy = yh + ss * (y_ua - yh)
            xx = np.array([row(v_).min() if left else row(v_).max() for v_ in np.atleast_1d(yy)], float)
            return xx, yy
        # s = how far up from the cuff, measured in real distance near the cuff (one px/m scale all round), easing
        # into the cap curve at the armhole: s = a q + (1 - a) q^M, kept increasing (a < M / (M - 1)).
        Lb = np.maximum(tmax - tmin, 1e-6)
        rb = np.maximum(yh - T(uc)[1], 1) / Lb; sc = float(np.median(rb))
        M = 3.0; amax = 0.95 * M / (M - 1)
        L_ = np.maximum(tb - tt, 1e-6); P_ = np.maximum(yh - T(u)[1], 1)
        q = np.clip((tb - t) / L_, 0, 1); a_ = np.minimum(sc * L_ / P_, amax)
        sv = np.clip(a_ * q + (1 - a_) * q ** M, 0, 1)
        sq = np.linspace(0, 1, 257)                                             # side edges, tabulated
        Lx, Ly = side(sq, yl_ua, True); Rx, Ry = side(sq, yr_ua, False)
        lx, ly = np.interp(sv, sq, Lx), np.interp(sv, sq, Ly); rx, ry = np.interp(sv, sq, Rx), np.interp(sv, sq, Ry)
        bx, by = xlh + u * (xrh - xlh), np.full(len(u), float(yh))
        tx, ty = T(u)
        t0x, t0y = T(np.zeros(1)); t1x, t1y = T(np.ones(1))
        X = (1 - sv) * bx + sv * tx + (1 - u) * lx + u * rx - ((1 - u) * (1 - sv) * xlh + u * (1 - sv) * xrh + (1 - u) * sv * t0x + u * sv * t1x)
        Y = (1 - sv) * by + sv * ty + (1 - u) * ly + u * ry - ((1 - u) * (1 - sv) * yh + u * (1 - sv) * yh + (1 - u) * sv * t0y + u * sv * t1y)
        U = np.c_[X, Y]
        print(f"   sleeve sewn map: hem {xlh}..{xrh}, underarm corners x {xl_ua}/{xr_ua} y {yl_ua:.0f}/{yr_ua:.0f}, "
              f"{sc:.0f} px/m at the cuff, capped {100 * np.mean(sc / rb > amax):.0f}% of angles")
    else:
        y = first[cols] + v * (last[cols] - first[cols])
        U = np.c_[u * (W - 1), y]
    h = float(os.environ.get("UV_FIT", "0.008"))
    if h > 0:
        U = fit3d(V[vs, :3], U, cp | og, h, ujump=0.5 * (W - 1))
        U[:, 0] = np.clip(U[:, 0], 0, W - 1)
    UV[vs] = U / [W, H]; UVS[CUR[0]] = (vs, U / [W, H])
    print(f"   cylinder-mapped {len(vs)} verts")

def sleeve_side(vs, s):
    """Which side of the opened underarm seam each sleeve point is on (the seam's copies count as the + side)."""
    info = seam_info[s]
    o_ = ((V[vs, :3] - info["ca"]) @ info["n"]) > 0
    o_ |= np.isin(vs, list(info["copies"])); o_ &= ~np.isin(vs, list(info["originals"]))
    return o_

def seam_group(vs, s):
    """fit3d neighbourhoods: the two sides of the underarm seam apart, the top half of the sleeve (away from the
    seam, where the cut plane also passes) one group, so the fit stays continuous there."""
    info = seam_info[s]; under = ((V[vs, :3] - info["ca"]) @ info["d"]) > 0
    return np.where(under, sleeve_side(vs, s).astype(int), 2)
PHI = {}
sl_png = {LS: f"{preset}/left_sleeve.png", RS: f"{preset}/right_sleeve.png"}
for s in (LS, RS):
    print("sleeve", s); CUR[0] = SL_OUT[s]; map_sleeve_cyl(s, sl_png[s])

def side_sign(vs, s):
    info = seam_info[s]; return ((V[vs, :3] - info["ca"]) @ info["n"]) > 0
def copy_uv(dst_label, src_label, split=None):
    dv = verts_of(F, lab == dst_label); sv, suv = UVS[src_label]
    out = np.zeros((len(dv), 2))
    def near(src_v, src_uv, q):                 # blend the 6 nearest outside points (inverse distance)
        d, i = cKDTree(V[src_v, :3]).query(V[q, :3], k=6)
        w = 1 / (d + 1e-5); w /= w.sum(1, keepdims=True)
        return (src_uv[i] * w[:, :, None]).sum(1)
    if split is None:
        out[:] = near(sv, suv, dv)
    else:
        for sgn in (True, False):
            dm = split(dv) == sgn; sm = split(sv) == sgn
            if dm.any() and sm.sum() >= 6: out[dm] = near(sv[sm], suv[sm], dv[dm])
    UVS[dst_label] = (dv, out)
def lining_phi(dv, s):
    info = seam_info[s]; r = V[dv, :3] - info["ca"]
    phi = np.mod(np.arctan2(r @ info["n"], r @ info["d"]), 2 * np.pi)
    # unwrap the angle continuously over the lining's own (opened) mesh, so it jumps only at the sewn seam cut and
    # not where a wrinkle crosses the cut plane elsewhere
    ix = np.full(len(V), -1); ix[dv] = np.arange(len(dv)); T_ = ix[F[lab == SL_IN[s]]]
    E = np.r_[T_[:, [0, 1]], T_[:, [1, 2]], T_[:, [2, 0]]]
    G_ = sp.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(len(dv),) * 2).tocsr(); G_ = G_ + G_.T
    out = np.full(len(dv), np.nan)
    _, lbl = csg.connected_components(G_, directed=False)
    for c in np.unique(lbl):
        mem = np.where(lbl == c)[0]; root = mem[np.argmin(np.abs(phi[mem] - np.pi))]
        order, pred = csg.breadth_first_order(G_, root, directed=False)
        out[root] = phi[root]
        for v in order[1:]:
            pv = pred[v]; out[v] = out[pv] + (phi[v] - phi[pv] + np.pi) % (2 * np.pi) - np.pi
    print(f"   lining {s}: unwrapped angle range {out.min():.2f}..{out.max():.2f}, components {lbl.max() + 1}")
    return out
def copy_sleeve_lining(s):
    """Sleeve lining: the nearest outside points, but only those on the same side of the opened underarm seam
    (angle round the sleeve within half a turn), so no lining face takes values from both pattern edges."""
    dv = verts_of(F, lab == SL_IN[s]); sv, suv = UVS[SL_OUT[s]]; pv, po = PHI[s]
    assert np.array_equal(pv, sv)
    pi_ = lining_phi(dv, s)
    d, i = cKDTree(V[sv, :3]).query(V[dv, :3], k=16)
    ok = np.abs(po[i] - pi_[:, None]) < np.pi
    far = np.where(~ok[:, :6].all(1))[0]                 # near the seam: search wider for same-side outside points
    if len(far):
        tr = cKDTree(V[sv, :3])
        for side in (False, True):
            ms = (po >= np.pi) == side; qs = far[(pi_[far] >= np.pi) == side]
            if len(qs) and ms.sum() >= 6:
                d2, i2 = cKDTree(V[sv[ms], :3]).query(V[dv[qs], :3], k=16)
                d[qs], i[qs] = d2, np.where(ms)[0][i2]; ok[qs] = True
    ok[:, 0] |= ~ok.any(1)
    w = np.where(ok, 1 / (d + 1e-5), 0); w[:, 6:] *= np.cumsum(ok, 1)[:, 6:] <= 6   # keep the 6 nearest that qualify
    w /= w.sum(1, keepdims=True)
    uv_ = (suv[i] * w[:, :, None]).sum(1)
    # lining points far from the outside cloth (up inside the armhole, where the lining runs on under the body)
    # have no good outside partner: fill them by a harmonic (smooth) extension from the lining that does sit
    # right behind the outside; the lining is opened at the seam, so the two pattern edges never mix
    far_ = d[:, 0] > ENV("LINING_NEAR", "0.007")
    if far_.any() and (~far_).sum() > 10:
        ix = np.full(len(V), -1); ix[dv] = np.arange(len(dv)); T_ = ix[F[lab == SL_IN[s]]]
        E = np.r_[T_[:, [0, 1]], T_[:, [1, 2]], T_[:, [2, 0]]]
        A_ = sp.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(len(dv),) * 2).tocsr(); A_ = ((A_ + A_.T) > 0).astype(float)
        Lu = sp.diags(np.asarray(A_.sum(1)).ravel()) - A_
        fr = np.where(far_)[0]; fx = np.where(~far_)[0]
        sol = spl.factorized(Lu[fr][:, fr].tocsc()); rhs = -Lu[fr][:, fx] @ uv_[fx]
        uv_[fr, 0] = sol(rhs[:, 0]); uv_[fr, 1] = sol(rhs[:, 1])
        print(f"   lining {s}: {len(fr)} points away from the outside filled smoothly")
    UVS[SL_IN[s]] = (dv, uv_)
    ix = np.full(len(V), -1); ix[dv] = np.arange(len(dv)); Tf = ix[F[lab == SL_IN[s]]]; uu = UVS[SL_IN[s]][1]
    bad = np.ptp(uu[Tf, 0], axis=1) > 0.5; pb = np.ptp(pi_[Tf], axis=1)
    if bad.any() and os.environ.get("LINDBG"):
        q = V[dv[Tf[bad][0]], :3].mean(0); mo = np.linalg.norm(V[sv, :3] - q, axis=1) < 0.01; ml = np.linalg.norm(V[dv, :3] - q, axis=1) < 0.01
        print("     outer near: phi", np.round(po[mo][:12], 2).tolist(), "u", np.round(suv[mo][:12, 0], 2).tolist())
        print("     lining near: phi", np.round(pi_[ml][:12], 2).tolist(), "u", np.round(uu[ml][:12, 0], 2).tolist())
    print(f"   lining {s} copy: {int(bad.sum())} faces span > 0.5 in u; their angle span median {np.median(pb[bad]) if bad.any() else 0:.2f}; "
          f"near {np.round(V[dv[Tf[bad]], :3].mean(1)[:5], 3).tolist() if bad.any() else []}")
copy_uv(FRONT_IN, FRONT); copy_uv(BACK_IN, BACK)
# hem band inner wall: it sits right behind the outer wall, so the nearest outside points mirror the design at the
# fold line (the cloth turns up there), with no streaks
copy_uv(HEM_F, FRONT); copy_uv(HEM_B, BACK)
for s in (LS, RS):
    info = seam_info[s]
    copy_sleeve_lining(s)
if ENV("UV_FIT", "0.008") > 0:
    # the inside layers (seen through the neck, cuffs and hem) get the same smooth 3D fit as the outside
    for L_ in (FRONT_IN, BACK_IN, HEM_F, HEM_B, SL_IN[LS], SL_IN[RS]):
        dv, uv_ = UVS[L_]
        if len(dv) < 4: continue
        sid = {SL_IN[LS]: LS, SL_IN[RS]: RS}.get(L_)
        pin = np.zeros(len(dv), bool) if sid is None else np.isin(dv, list(seam_info[sid]["copies"] | seam_info[sid]["originals"]))
        UVS[L_] = (dv, fit3d(V[dv, :3], uv_, pin, ENV("UV_FIT", "0.008"), ujump=0.0 if sid is None else 0.5))

if os.environ.get("SLDUMP"):
    dvo, uvo = UVS[SL_OUT[LS]]; dvi, uvi = UVS[SL_IN[LS]]
    np.savez(os.environ["SLDUMP"], Xo=V[dvo, :3], uvo=uvo, so=seam_group(dvo, LS), Xi=V[dvi, :3], uvi=uvi, si=seam_group(dvi, LS),
             Fo=F[lab == SL_OUT[LS]], Fi=F[lab == SL_IN[LS]], dvo=dvo, dvi=dvi, No=V[dvo, 3:6], Ni=V[dvi, 3:6])
if os.environ.get("STRETCHDBG"):
    for L_ in (SL_OUT[LS], SL_IN[LS], SL_OUT[RS], SL_IN[RS], FRONT, BACK):
        dv, uv_ = UVS[L_]; ix = np.full(len(V), -1); ix[dv] = np.arange(len(dv)); Tf = ix[F[lab == L_]]; Tf = Tf[(Tf >= 0).all(1)]
        P_ = uv_ * 1536; a_ = P_[Tf[:, 1]] - P_[Tf[:, 0]]; c_ = P_[Tf[:, 2]] - P_[Tf[:, 0]]; ua = np.abs(a_[:, 0] * c_[:, 1] - a_[:, 1] * c_[:, 0])
        X_ = V[dv, :3]; ta = np.linalg.norm(np.cross(X_[Tf[:, 1]] - X_[Tf[:, 0]], X_[Tf[:, 2]] - X_[Tf[:, 0]]), axis=1)
        ok = ta > np.median(ta) * 0.2; r = np.sqrt(ua[ok] / ta[ok]); med = np.median(r)
        lo = r < 0.25 * med; hi = r > 4 * med; cz = X_[Tf[ok]].mean(1)
        def cl(mk):
            if not mk.any(): return []
            u_, c_ = np.unique(np.round(cz[mk] / 0.02).astype(int), axis=0, return_counts=True); o_ = np.argsort(-c_)[:4]
            return [(tuple(np.round(u_[k] * 0.02, 2)), int(c_[k])) for k in o_]
        print(f"   stretch {L_}: px/m median {med:.0f}, squeezed <1/4 {lo.sum()} {cl(lo)}, stretched >4x {hi.sum()} {cl(hi)}")
# sleeve lining: points the copy + fit put just outside the sleeve piece (deep in the armpit) go to the nearest
# point of the piece, so no blank (out-of-piece) colour shows up the sleeve
from scipy import ndimage
for s in (LS, RS):
    im_ = np.array(Image.open(sl_png[s]).convert("RGBA"))[:, :, 3] > 128; H_, W_ = im_.shape
    inner = ndimage.binary_erosion(im_, iterations=2)
    _, (iy, ix_) = ndimage.distance_transform_edt(~inner, return_indices=True)
    dv, uv_ = UVS[SL_IN[s]]; px = np.clip(np.round(uv_ * [W_, H_]).astype(int), 0, [W_ - 1, H_ - 1])
    out_ = ~inner[px[:, 1], px[:, 0]]
    uv_ = uv_.copy(); uv_[out_] = np.c_[ix_[px[out_, 1], px[out_, 0]] / W_, iy[px[out_, 1], px[out_, 0]] / H_]
    UVS[SL_IN[s]] = (dv, uv_); print(f"   lining {s}: {int(out_.sum())} points pulled back onto the sleeve piece")
for L_ in (SL_OUT[LS], SL_IN[LS], SL_OUT[RS], SL_IN[RS]):
    dv, uv_ = UVS[L_]; ix = np.full(len(V), -1); ix[dv] = np.arange(len(dv)); Tf = ix[F[lab == L_]]
    bad_ = np.ptp(uv_[Tf, 0], axis=1) > 0.5
    print(f"   sleeve layer {L_}: faces with u-span > 0.5: {int(bad_.sum())}" + (f" at {np.round(V[dv[Tf[bad_]], :3].mean(1)[::max(1, bad_.sum() // 4)], 3).tolist()}" if bad_.any() else ""))
if os.environ.get("DBG_LINING_FLAT"):
    dv, uv_ = UVS[SL_IN[LS]]; UVS[SL_IN[LS]] = (dv, np.tile([0.02, 0.02], (len(dv), 1)))
# collar (trim colour): u round the neck (seam at the back centre), v = distance from the top fold
cv = verts_of(F, lab == COL)
dfold, _ = cKDTree(V[fold_c, :3]).query(V[cv, :3])
UVS[COL] = (cv, np.c_[0.5 + np.arctan2(V[cv, 0], V[cv, 2] - zc_neck) / (2 * np.pi), dfold / max(dfold.max(), 1e-9)])

# ---------- 9. write one mesh per layout part (metres, Y up, front +Z, 0.75 m tall, centred)
groups = {"front_body": [FRONT_IN, HEM_F, FRONT], "back_body": [BACK_IN, HEM_B, BACK],     # outside last: it wins on shared points
          "left_sleeve": [SL_IN[LS], SL_OUT[LS]], "right_sleeve": [SL_IN[RS], SL_OUT[RS]], "collar": [COL]}
left = set(np.unique(lab)) - set(sum(groups.values(), []))
assert not left, f"unassigned labels {left}"
y0 = V[:, 1].min(); H3 = V[:, 1].max() - y0; SCALE = 0.75 / H3
cx = (V[:, 0].max() + V[:, 0].min()) / 2; czz = (V[:, 2].max() + V[:, 2].min()) / 2
meshes, materials = [], []
for k, (name, labs) in enumerate(groups.items()):
    fm = np.isin(lab, labs); sub = F[fm]
    vs, inv = np.unique(sub, return_inverse=True); idx = inv.reshape(-1, 3)
    pos = (V[vs, :3] - [cx, y0, czz]) * SCALE
    nrm = V[vs, 3:6]; nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-20
    uv = np.full((len(vs), 2), np.nan); where = np.full(len(V), -1); where[vs] = np.arange(len(vs))
    for L in labs:
        lv, luv = UVS[L]; ok_ = where[lv] >= 0; uv[where[lv[ok_]]] = luv[ok_]
    bad = int(np.isnan(uv[:, 0]).sum()); uv = np.nan_to_num(uv, nan=0.5)
    if name == "collar":                                   # faces across the back seam: lift their low u by 1
        fu = uv[idx, 0]; wrap = (fu.max(1) - fu.min(1)) > 0.5
        for f_ in np.where(wrap)[0]:
            for c in range(3):
                if uv[idx[f_, c], 0] < 0.5:
                    uv = np.r_[uv, (uv[idx[f_, c]] + [1, 0])[None]]; pos = np.r_[pos, pos[idx[f_, c]][None]]
                    nrm = np.r_[nrm, nrm[idx[f_, c]][None]]; idx[f_, c] = len(uv) - 1
    ins = np.zeros(len(V), bool)                           # lining: the app prints it at 35%
    for L in (FRONT_IN, BACK_IN, SL_IN[LS], SL_IN[RS]): ins[verts_of(F, lab == L)] = True
    for L in (FRONT, BACK, HEM_F, HEM_B, SL_OUT[LS], SL_OUT[RS], COL): ins[verts_of(F, lab == L)] = False
    inside = ins[vs].astype(np.float32)
    if len(pos) > len(vs): inside = np.r_[inside, np.zeros(len(pos) - len(vs), np.float32)]
    print(f"{name:13s} verts {len(pos):6d} faces {len(idx):6d}  uv missing {bad}  inside {int(inside.sum())}")
    meshes.append(dict(name=name, pos=pos, nrm=nrm, uv=uv, idx=idx, material=k, inside=inside))
    materials.append({"name": name, "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 0.85}})
extras = {"shuzee": {"garment": "V-neck short-sleeve T-shirt", "layout": "Men R-Neck T-Shirt",
          "parts": {"front_body": "Front body", "back_body": "Back body", "left_sleeve": "Left sleeve (wearer's left, +X)",
                    "right_sleeve": "Right sleeve (wearer's right, -X)", "collar": "trim (V rib collar)"},
          "uv": "UV (0,0) = top-left of the part's canvas (flipY false). Each panel's edges are pinned to the layout's pattern piece; the V point sits on the pattern's centre-front neck; the inside takes the same design.",
          "units": "metres, Y up, front faces +Z"}}
glb.write(out, meshes, materials, extras=extras)
print("wrote", out, os.path.getsize(out), "bytes")
