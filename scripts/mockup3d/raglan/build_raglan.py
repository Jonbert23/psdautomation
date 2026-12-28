"""Tripo part-split raglan tee -> app-ready GLB whose UVs follow the "Men R-Neck Cupsleeve Raglan T-shirt" layout.

usage: build_raglan.py <decoded dir> <preset dir> <out.glb>

Tripo gave 18 parts (image-to-model, parts on). They are only a rough guide: the front body, the back body (outside and
lining), the collar, the hem band, two cuff bands and several sleeve pieces per arm (Tripo split each sleeve along its
top, which the pattern doesn't have). Each face is first sorted outside / lining, then every seam is placed on the
model's stitch line:

- raglan seams (front and back, both sides): Tripo's sleeve / body border refitted as a smooth spline of the angle
  round the torso against height (front per side; back one joint fit for both sides, its stitch is faint), laid on the
  cloth as a 3D polyline, continued under the arm by the shortest path along the cloth to the underarm point;
- side seams: the sewn crease down each side (sharpest fold per height), below the underarm;
- collar: constant along-cloth width from the rib's top fold (median of Tripo's own border), Fourier-smoothed;
- hem: Tripo's hem band border refitted as a Fourier curve of the angle round the hem; band UV mirrored at that line;
- sleeves: opened along the underarm (shortest path from the underarm point to the cuff fold and up the lining);
  boundary correspondence as the Coons patch (underarm seam -> side edges, cuff -> hem row, raglan seams -> slanted
  top edges, neck edge -> short top edge; raglan/neck points placed by position along the smooth seam curves), the
  inside filled by a cotan harmonic map + fit3d (an angle/height Coons interior was unstable on the raglan cap).
"""
import sys, json, os, numpy as np, scipy.sparse as sp, scipy.sparse.linalg as spl, scipy.sparse.csgraph as csg
from scipy.spatial import cKDTree
from scipy.interpolate import UnivariateSpline
from skimage import measure
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tee"))
import glb
from load import part

wdir, preset, out = sys.argv[1:4]
env = lambda k, d: os.environ.get(k, d)
COL, HEM = 4, 3
FRONT, BACK, FRONT_IN, BACK_IN = 10, 11, 12, 13
SO = {1: 20, -1: 21}; SI = {1: 22, -1: 23}           # sleeve outside / lining, by side (+1 = +X = wearer's left)
# the layout's "Left sleeve" piece has its long (back) raglan edge on the image left; seen from outside, image left is
# the back only on the -X arm, so that piece (and the mesh name left_sleeve) goes on -X; "Right sleeve" on +X. No UV
# mirroring (it would reverse text)
LS, RS = -1, 1
HEM_F, HEM_B = 30, 31
OUTSIDE = [FRONT, BACK, SO[1], SO[-1]]; INSIDE = [FRONT_IN, BACK_IN, SI[1], SI[-1]]

# ---------- 1. one welded shell, Tripo part per face
Ps, Ns, Fs, Ls = [], [], [], []; base = 0
NPARTS = len(json.load(open(f"{wdir}/info.json")))
for i in range(NPARTS):
    P_, N_, I_ = part(wdir, i)
    Ps.append(P_); Ns.append(N_); Fs.append(I_ + base); Ls.append(np.full(len(I_), i)); base += len(P_)
P = np.concatenate(Ps); N = np.concatenate(Ns); F = np.concatenate(Fs); raw = np.concatenate(Ls)
pairs = cKDTree(P).query_pairs(1e-4, output_type="ndarray")
_, cl = csg.connected_components(sp.coo_matrix((np.ones(len(pairs)), (pairs[:, 0], pairs[:, 1])), shape=(len(P),) * 2), directed=False)
first = np.zeros(cl.max() + 1, np.int64); first[cl[::-1]] = np.arange(len(P))[::-1]
V = np.c_[P[first], N[first]]; F = cl[F]
good = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, raw = F[good], raw[good]
# Tripo's winding is not consistent between its pieces. The welded shell is one closed surface, so orient it
# properly: walk the face graph and give every face the winding of its neighbour (a face pair is consistent when they
# run their shared edge in opposite directions), then turn the whole shell to agree with Tripo's normals overall
def orient(F):
    E = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]; fi_ = np.tile(np.arange(len(F)), 3)
    fwd = E[:, 0] < E[:, 1]; s_ = np.sort(E, 1); o = np.lexsort((s_[:, 1], s_[:, 0])); s_, fi_, fwd = s_[o], fi_[o], fwd[o]
    same = (s_[1:] == s_[:-1]).all(1)
    a_, b_ = fi_[:-1][same], fi_[1:][same]; par = (fwd[:-1][same] == fwd[1:][same]).astype(np.int8)   # 1 = must flip
    G = sp.coo_matrix((np.r_[par, par].astype(float) + 1, (np.r_[a_, b_], np.r_[b_, a_])), shape=(len(F),) * 2).tocsr()
    flip = np.full(len(F), -1, np.int8); from collections import deque
    for root in range(len(F)):
        if flip[root] >= 0: continue
        flip[root] = 0; dq = deque([root])
        while dq:
            f_ = dq.popleft()
            for k_ in range(G.indptr[f_], G.indptr[f_ + 1]):
                g_ = G.indices[k_]
                if flip[g_] < 0: flip[g_] = flip[f_] ^ (int(G.data[k_]) - 1); dq.append(g_)
    F = F.copy(); F[flip == 1] = F[flip == 1][:, ::-1]
    return F, int((flip == 1).sum())
F, nturn = orient(F)
fn0 = np.cross(V[F[:, 1], :3] - V[F[:, 0], :3], V[F[:, 2], :3] - V[F[:, 0], :3])
agree = (fn0 * V[F, 3:6].sum(1)).sum(1) > 0
if agree.mean() < 0.5: F = F[:, ::-1].copy(); agree = ~agree
flipw = ~agree
print(f"oriented the shell: {nturn} faces turned; {100 * agree.mean():.1f}% now agree with Tripo's normals")
_E = np.unique(np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1), axis=0)
print("welded", len(V), "verts", len(F), "faces; euler", len(V) - len(_E) + len(F), "(genus 3 expected: -4)")
if env("STOP_AFTER", "") == "weld": np.savez(out, V=V, F=F, raw=raw); sys.exit(0)

def verts_of(F, m): return np.unique(F[m])
def shared(F, lab, A, B): return np.intersect1d(verts_of(F, np.isin(lab, A)), verts_of(F, np.isin(lab, B)))
def edge_faces(F):
    E = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]; fi = np.tile(np.arange(len(F)), 3)
    s = np.sort(E, 1); o = np.lexsort((s[:, 1], s[:, 0])); s, fi = s[o], fi[o]
    same = (s[1:] == s[:-1]).all(1)
    return np.c_[fi[:-1][same], fi[1:][same]]
def face_graph(F):
    pr = edge_faces(F)
    return sp.coo_matrix((np.ones(2 * len(pr)), (np.r_[pr[:, 0], pr[:, 1]], np.r_[pr[:, 1], pr[:, 0]])), shape=(len(F),) * 2).tocsr()
def vert_normals(V, F):
    fn = np.cross(V[F[:, 1], :3] - V[F[:, 0], :3], V[F[:, 2], :3] - V[F[:, 0], :3]); vn = np.zeros((len(V), 3))
    for k in range(3): np.add.at(vn, F[:, k], fn)
    return vn / (np.linalg.norm(vn, axis=1, keepdims=True) + 1e-20)
def geodesic(V, F, m, seeds):
    sub = F[m]; E = np.unique(np.sort(np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]], 1), axis=0)
    w = np.linalg.norm(V[E[:, 0], :3] - V[E[:, 1], :3], axis=1) + 1e-12
    G = sp.coo_matrix((np.r_[w, w], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),) * 2).tocsr()
    return csg.dijkstra(G, indices=seeds, min_only=True)
def cut(V, F, f, mask):
    """Split the faces in mask along the zero line of the per-vertex field f (new vertices interpolate V). Faces
    outside the mask that share a split edge are split on that edge too, so the mesh stays watertight."""
    f = np.where(np.abs(f) < 1e-12, -1e-12, f)
    pos = f > 0; s = pos[F]; mixed = s.any(1) & ~s.all(1) & mask
    M = F[mixed]; sm = pos[M]
    lone = np.where(sm.sum(1) == 1, np.argmax(sm, 1), np.argmin(sm, 1))
    M = M[np.arange(len(M))[:, None], (lone[:, None] + np.arange(3)) % 3]
    a, b, c = M[:, 0], M[:, 1], M[:, 2]
    uniq, inv = np.unique(np.sort(np.r_[np.c_[a, b], np.c_[a, c]], 1), axis=0, return_inverse=True); inv = inv.ravel()
    t = f[uniq[:, 0]] / (f[uniq[:, 0]] - f[uniq[:, 1]])
    newv = V[uniq[:, 0]] + (V[uniq[:, 1]] - V[uniq[:, 0]]) * t[:, None]
    pab, pac = len(V) + inv[:len(M)], len(V) + inv[len(M):]
    nf = [np.c_[a, pab, pac], np.c_[pab, b, c], np.c_[pab, c, pac]]; nsrc = [np.tile(np.where(mixed)[0], 3)]
    # neighbours across a split edge
    key = uniq[:, 0].astype(np.int64) * (len(V) + 1) + uniq[:, 1]
    def lookup(x, y):
        k_ = np.minimum(x, y).astype(np.int64) * (len(V) + 1) + np.maximum(x, y)
        i_ = np.searchsorted(key, k_); i_ = np.clip(i_, 0, len(key) - 1)
        return np.where(key[i_] == k_, len(V) + i_, -1)
    rest = np.where(~mixed)[0]; R = F[rest]
    sp_ = np.c_[lookup(R[:, 0], R[:, 1]), lookup(R[:, 1], R[:, 2]), lookup(R[:, 2], R[:, 0])]
    ns = (sp_ >= 0).sum(1)
    keep = rest[ns == 0]
    for kk in (1, 2, 3):
        sel = np.where(ns == kk)[0]
        for j in sel:
            fi_ = rest[j]; v_ = R[j]; e_ = sp_[j]
            if kk == 1:
                k0 = int(np.argmax(e_ >= 0)); A_, B_, C_ = v_[k0], v_[(k0 + 1) % 3], v_[(k0 + 2) % 3]; P_ = e_[k0]
                nf.append(np.array([[A_, P_, C_], [P_, B_, C_]])); nsrc.append(np.array([fi_, fi_]))
            elif kk == 2:
                k0 = int(np.argmin(e_ >= 0))           # unsplit edge k0: (v[k0], v[k0+1]); shared vertex = v[k0+2]
                A_ = v_[(k0 + 2) % 3]; B_ = v_[k0]; C_ = v_[(k0 + 1) % 3]
                Pq = e_[(k0 + 2) % 3]; Pp = e_[(k0 + 1) % 3]  # Pq on (A,B) edge = edge index k0+2; Pp on (C,A) = k0+1
                nf.append(np.array([[A_, Pq, Pp], [Pq, B_, C_], [Pq, C_, Pp]])); nsrc.append(np.array([fi_] * 3))
            else:
                A_, B_, C_ = v_; pab_, pbc_, pca_ = e_
                nf.append(np.array([[A_, pab_, pca_], [pab_, B_, pbc_], [pca_, pbc_, C_], [pab_, pbc_, pca_]])); nsrc.append(np.array([fi_] * 4))
    return np.r_[V, newv], np.r_[F[keep], np.concatenate(nf)], np.r_[keep, np.concatenate(nsrc)]
def relabel_islands(F, lab, labels, small=400, rounds=6):
    """Any small connected patch of a label takes the label most of its neighbours have."""
    pr = edge_faces(F); fixed = 0
    for _ in range(rounds):
        same = lab[pr[:, 0]] == lab[pr[:, 1]]; ps = pr[same]
        G = sp.coo_matrix((np.ones(len(ps)), (ps[:, 0], ps[:, 1])), shape=(len(F), len(F)))
        _, cid = csg.connected_components(G, directed=False)
        size = np.bincount(cid); sm_ = size[cid] < small
        cand = np.unique(cid[sm_ & np.isin(lab, labels)])
        if not len(cand): break
        dp = pr[~same]; changed = 0
        # neighbour labels per component, vectorised
        a_c, b_c = cid[dp[:, 0]], cid[dp[:, 1]]
        nbl = np.r_[lab[dp[:, 1]], lab[dp[:, 0]]]; own = np.r_[a_c, b_c]
        ok = np.isin(own, cand) & np.isin(nbl, labels)
        own, nbl = own[ok], nbl[ok]
        if not len(own): break
        key = own * 100 + nbl; u, cnt = np.unique(key, return_counts=True)
        best = {}
        for k_, c_ in zip(u, cnt):
            o_ = k_ // 100
            if c_ > best.get(o_, (0, 0))[0]: best[o_] = (c_, k_ % 100)
        newlab = lab.copy()
        for o_, (_, l_) in best.items():
            m_ = cid == o_; newlab[m_] = l_; changed += int(m_.sum())
        lab = newlab; fixed += changed
        if not changed: break
    return lab, fixed

# ---------- 2. outside / lining. Every point has a partner on the other wall (nearest point whose normal faces the
# other way, ~5 mm off); the outside is the one further from the body's skeleton (torso axis + two arm axes)
vn = vert_normals(V, F)
zc0 = float(np.median(V[:, 2]))
cuffs = {}
for i in range(NPARTS):
    c = V[verts_of(F, raw == i), :3].mean(0); n_ = (raw == i).sum()
    if 0.05 < c[1] < 0.15 and abs(c[0]) > 0.2 and n_ > 2000: cuffs[int(np.sign(c[0]))] = c
torso_seg = (np.array([0, V[:, 1].min(), zc0]), np.array([0, V[:, 1].max() - 0.06, zc0]))
arm_seg = {sg: (np.array([sg * 0.10, 0.33, zc0]), c) for sg, c in cuffs.items()}
def seg_dist(Q, a, b):
    ab = b - a; t = np.clip(((Q - a) @ ab) / (ab @ ab), 0, 1); return np.linalg.norm(Q - a - t[:, None] * ab, axis=1)
# which axis a point belongs to comes from Tripo's piece (body pieces: torso axis; sleeve pieces: that arm's axis);
# taking the nearest axis fails at the torso sides under the arm, where the arm axis runs just outside the cloth
pcx = np.array([V[verts_of(F, raw == i), 0].mean() for i in range(NPARTS)])
vpart = np.zeros(len(V), int); vpart[F[:, 0]] = raw; vpart[F[:, 1]] = raw; vpart[F[:, 2]] = raw
def dskel(Q, idx):
    cx = pcx[vpart[idx]]; o = seg_dist(Q, *torso_seg)
    for sg in (1, -1):
        m = (np.abs(cx) >= 0.06) & (np.sign(cx) == sg)
        if m.any(): o[m] = seg_dist(Q[m], *arm_seg[sg])
    return o
dd, nn = cKDTree(V[:, :3]).query(V[:, :3], k=64, distance_upper_bound=0.03)
ok = np.isfinite(dd); nn = np.where(ok, nn, 0)
behind = ((V[nn, :3] - V[:, None, :3]) * vn[:, None]).sum(2) < 0     # the other wall lies behind the cloth,
opp = ok & ((vn[nn] * vn[:, None]).sum(2) < -0.3) & behind          # never in front (that is a fold's facing wall)
print(f"   partners behind {int((ok & ((vn[nn] * vn[:, None]).sum(2) < -0.3) & behind).any(1).sum())}, in front {int((ok & ((vn[nn] * vn[:, None]).sum(2) < -0.3) & ~behind).any(1).sum())}")
fi = np.where(opp.any(1), opp.argmax(1), -1)
q = np.where(fi[:, None] >= 0, V[nn[np.arange(len(V)), np.maximum(fi, 0)], :3], V[:, :3])
allv = np.arange(len(V)); sv = np.where(fi >= 0, np.sign(dskel(V[:, :3], allv) - dskel(q, allv)), 0.0)
fsc = sv[F].sum(1); FG = face_graph(F); dg = np.maximum(np.asarray(FG.sum(1)).ravel(), 1)
for _ in range(20): fsc = 0.5 * fsc + 0.5 * (FG @ fsc) / dg
outside = (fsc >= 0).astype(int)
outside, nfix = relabel_islands(F, outside, [0, 1], small=int(env("SIDE_ISLAND", "3000")))
outside = outside.astype(bool)
print(f"outside/lining: {int(outside.sum())} / {int((~outside).sum())} faces, {nfix} island faces flipped, partnerless {int((fi < 0).sum())}")
if env("STOP_AFTER", "") == "side": np.savez(out, V=V, F=F, raw=raw, outside=outside); sys.exit(0)

# ---------- 3. first labels from Tripo's parts
cz = V[F, :3].mean(1)
pc = {i: cz[raw == i].mean(0) for i in range(NPARTS)}; pn = {i: int((raw == i).sum()) for i in range(NPARTS)}
lab = np.zeros(len(F), int)
big = sorted(range(NPARTS), key=lambda i: -pn[i])
for i in range(NPARTS):
    c = pc[i]; m = raw == i
    if c[1] > V[:, 1].max() - 0.15 and abs(c[0]) < 0.06: lab[m] = COL
    elif c[1] < V[:, 1].min() + 0.08: lab[m] = HEM
    elif abs(c[0]) < 0.06 and pn[i] > 30000: lab[m] = np.where(outside[m], FRONT if c[2] > zc0 + 0.03 else BACK, FRONT_IN if c[2] > zc0 + 0.03 else BACK_IN)
    else:
        sg = 1 if c[0] > 0 else -1; lab[m] = np.where(outside[m], SO[sg], SI[sg])
# Tripo's big front piece holds the front outside and the front lining; its back pieces swap walls at the sides
front_parts = [i for i in range(NPARTS) if abs(pc[i][0]) < 0.06 and pn[i] > 30000 and pc[i][2] > zc0 + 0.03]
back_parts = [i for i in range(NPARTS) if abs(pc[i][0]) < 0.06 and pn[i] > 30000 and pc[i][2] <= zc0 + 0.03]
bodym = np.isin(raw, front_parts + back_parts)
lab[bodym & outside] = np.where(np.isin(raw[bodym & outside], front_parts), FRONT, BACK)
print("Tripo parts: front", front_parts, "back", back_parts, "collar", [i for i in range(NPARTS) if (lab[raw == i] == COL).all()],
      "hem", [i for i in range(NPARTS) if (lab[raw == i] == HEM).all()])

if env("DBG3", ""):
    m = np.isin(lab, [FRONT, BACK]) & (np.abs(cz[:, 0]) > 0.235)
    print("DBG body faces beyond the torso:", int(m.sum()), "raw parts", dict(zip(*np.unique(raw[m], return_counts=True))), "y range", cz[m, 1].min() if m.any() else None, cz[m, 1].max() if m.any() else None)
# ---------- 4. torso middle and side seams (the sewn crease down each side, below the underarm)
qo = V[verts_of(F, np.isin(lab, [FRONT, BACK])), :3]
yb = np.arange(qo[:, 1].min(), qo[:, 1].max() + 0.01, 0.01); zm = []
for y in yb:
    s = qo[np.abs(qo[:, 1] - y) < 0.01]
    zm.append((s[:, 2].max() + s[:, 2].min()) / 2 if len(s) > 10 else np.nan)
zm = np.array(zm); okz = ~np.isnan(zm); zm = np.interp(yb, yb[okz], zm[okz])
zm = np.convolve(np.pad(zm, 4, mode="edge"), np.ones(9) / 9, mode="valid")
zmid = lambda y: np.interp(y, yb, zm)
# underarm point per side: lowest point where sleeve outside meets body outside
pit = {}
for sg in (1, -1):
    b_ = shared(F, lab, [SO[sg]], [FRONT, BACK]); b_ = b_[V[b_, 0] * sg > 0.1]
    # only the main border line counts (a stray touch between a few faces lower down is not the underarm)
    G_ = csg.connected_components(cKDTree(V[b_, :3]).sparse_distance_matrix(cKDTree(V[b_, :3]), 0.015), directed=False)[1]
    b_ = b_[np.bincount(G_)[G_] >= 20]
    fold_ = shared(F, lab, [SO[sg]], [SI[sg]])
    if len(fold_): b_ = b_[cKDTree(V[fold_, :3]).query(V[b_, :3])[0] > 0.02]
    pit[sg] = V[b_[np.argmin(V[b_, 1])], :3]
    print(f"   underarm {'+' if sg > 0 else '-'}X: {np.round(pit[sg], 3)}")
Fo = F[np.isin(lab, [FRONT, BACK])]
fn2 = np.cross(V[Fo[:, 1], :3] - V[Fo[:, 0], :3], V[Fo[:, 2], :3] - V[Fo[:, 0], :3]); fn2 /= np.linalg.norm(fn2, axis=1, keepdims=True) + 1e-20
vnn = np.zeros((len(V), 3)); np.add.at(vnn, Fo.ravel(), np.repeat(fn2, 3, 0)); vnn /= np.linalg.norm(vnn, axis=1, keepdims=True) + 1e-20
sharp = np.zeros(len(V)); np.maximum.at(sharp, Fo.ravel(), 1 - (np.repeat(fn2, 3, 0) * vnn[Fo.ravel()]).sum(1))
ov = np.unique(Fo); Po = V[ov, :3]
seam_tab = {}
for sg in (1, -1):
    ys_, zs_ = [], []
    for y in np.arange(Po[:, 1].min() + 0.04, pit[sg][1] - 0.005, 0.01):
        band = ov[(np.abs(Po[:, 1] - y) < 0.006) & (sg * Po[:, 0] > 0)]
        if len(band) < 30: continue
        xm = np.abs(V[band, 0]).max(); side = band[np.abs(V[band, 0]) > xm - 0.03]
        near = side[np.abs(V[side, 2] - zmid(np.array([y]))[0]) < 0.04]
        if len(near) < 10: continue
        top = near[sharp[near] >= np.percentile(sharp[near], 90)]
        ys_.append(y); zs_.append(np.median(V[top, 2]))
    ys_, zs_ = np.array(ys_), np.array(zs_)
    cf = np.polyfit(ys_, zs_, 3); rs = zs_ - np.polyval(cf, ys_)
    ok_ = np.abs(rs) < 2.5 * rs.std() + 1e-4; cf = np.polyfit(ys_[ok_], zs_[ok_], 3)
    seam_tab[sg] = (cf, ys_.min(), ys_.max())
    print(f"   side seam {'+' if sg > 0 else '-'}X: {len(ys_)} heights, rms {1000 * np.std(zs_[ok_] - np.polyval(cf, ys_[ok_])):.1f} mm, "
          f"offset from middle (mm):", np.round(1000 * (np.polyval(cf, ys_) - zmid(ys_)), 0).astype(int).tolist())
def split_z(Q):
    y = Q[:, 1]; o = zmid(y).copy()
    for sg, (cf, y0, y1) in seam_tab.items():
        m_ = sg * Q[:, 0] > 0; yc = np.clip(y[m_], y0, y1); zs = np.polyval(cf, yc)
        w = np.clip((y[m_] - y1) / 0.05, 0, 1); o[m_] = (1 - w) * zs + w * zmid(y[m_])
    return o
# below the underarm the body halves meet on the seam: split the outside body there. Above it the halves never meet
# (the sleeves run between them), so there each body face just takes the half it lies in (Tripo swaps pieces in creases)
cz = V[F, :3].mean(1)
ytop = {sg: pit[sg][1] + 0.01 for sg in (1, -1)}
bodyo = np.isin(lab, [FRONT, BACK])
below = bodyo & (cz[:, 1] < np.where(cz[:, 0] > 0, ytop[1], ytop[-1]))
V, F, src = cut(V, F, V[:, 2] - split_z(V[:, :3]), below); lab = lab[src]; raw = raw[src]; outside = outside[src]
cz = V[F, :3].mean(1); bodyo = np.isin(lab, [FRONT, BACK])
lab[bodyo] = np.where(cz[bodyo, 2] > split_z(cz[bodyo]), FRONT, BACK)
# sleeve pieces: Tripo's +X sleeve piece runs across the back of the neck; sort sleeve faces by side
for grp in (SO, SI):
    m = np.isin(lab, list(grp.values())); lab[m] = np.where(cz[m, 0] > 0, grp[1], grp[-1])

# ---------- 5. raglan seams. Chart: angle round the torso axis (from the centre front, or centre back) against height.
# Fit Tripo's sleeve/body border as a smooth spline angle(y), cut on it; under the arm (the dip) keep Tripo's line.
def ang(Q, half):   # half +1 front, -1 back; returns |angle| from the centre line, radians
    return np.abs(np.arctan2(Q[:, 0], half * (Q[:, 2] - zmid(Q[:, 1]))))
RAG_LOW = float(env("RAG_LOW", "0.10"))            # re-cut only from this far above the underarm point
SMOOTH = {1: float(env("RAG_S_FRONT", "0.006")), -1: float(env("RAG_S_BACK", "0.02"))}   # spline residual rms (rad)
rag_fit = {}
RAG_JOINT = {1: env("RAG_JOINT_FRONT", "0") == "1", -1: env("RAG_JOINT_BACK", "1") == "1"}
LOWS = {1: RAG_LOW, -1: float(env("RAG_LOW_BACK", "0.12"))}
def rag_samples(half, body_l, sg):
    bv = shared(F, lab, [body_l], [SO[sg]]); bv = bv[(V[bv, 0] * sg > 0)]
    y = V[bv, 1]; a = ang(V[bv, :3], half)
    keep = (y > pit[sg][1] + LOWS[half]) & (y < float(env("RAG_TOP", "0.445")))
    return y[keep], a[keep]
def robust_spline(y, a, smooth):
    o = np.argsort(y); y, a = y[o], a[o]
    yb_ = np.arange(y.min(), y.max() + 0.002, 0.002); ym, am = [], []
    for yy in yb_:                                       # one value per 2 mm of height (median)
        m_ = np.abs(y - yy) < 0.002
        if m_.sum() >= 2: ym.append(yy); am.append(np.median(a[m_]))
    ym, am = np.array(ym), np.array(am); w = np.ones(len(ym))
    for _ in range(5):
        spf = UnivariateSpline(ym, am, w=w, k=3, s=float(np.sum(w ** 2)) * smooth ** 2)
        r = am - spf(ym); sd = 1.4826 * np.median(np.abs(r)) + 1e-4
        w = 1 / np.maximum(1, np.abs(r) / (2 * sd))
    return spf, ym, am, r
for half, body_l in ((1, FRONT), (-1, BACK)):
    if RAG_JOINT[half]:
        # weak evidence (back: Tripo's border is ragged, the stitch barely shows): both sides' borders in one fit
        ya, aa = zip(*[rag_samples(half, body_l, sg) for sg in (1, -1)])
        spf, ym, am, r = robust_spline(np.concatenate(ya), np.concatenate(aa), SMOOTH[half])
        for sg in (1, -1): rag_fit[(half, sg)] = (spf, ym.min(), ym.max())
        for sg, y_, a_ in zip((1, -1), ya, aa):
            rr = a_ - spf(y_)
            print(f"   raglan {'front' if half > 0 else 'back'} {'+' if sg > 0 else '-'}X (joint fit): {len(y_)} border pts, "
                  f"Tripo border off the curve: median {1000 * 0.2 * np.median(np.abs(rr)):.1f} mm, p90 {1000 * 0.2 * np.percentile(np.abs(rr), 90):.0f} mm")
            if env("RAG_DBG", ""): np.savez(f"{env('RAG_DBG','')}_{half}_{sg}.npz", y=y_, a=a_, ym=ym, am=am, fit=spf(ym))
        continue
    for sg in (1, -1):
        y, a = rag_samples(half, body_l, sg)
        spf, ym, am, r = robust_spline(y, a, SMOOTH[half])
        rag_fit[(half, sg)] = (spf, ym.min(), ym.max())
        if env("RAG_DBG", ""): np.savez(f"{env('RAG_DBG','')}_{half}_{sg}.npz", y=y, a=a, ym=ym, am=am, fit=spf(ym))
        print(f"   raglan {'front' if half > 0 else 'back'} {'+' if sg > 0 else '-'}X: {len(y)} border pts, y {ym.min():.3f}..{ym.max():.3f}, "
              f"fit rms {1000 * np.sqrt(np.mean(r ** 2)) * 0.2:.1f} mm (at r 0.2), max {1000 * np.abs(r).max() * 0.2:.0f} mm")
if env("RAG_BACK_PRIOR", "1") == "1":
    # the back stitch barely shows and Tripo's back border is ragged: take the shape of the front fit (both sides
    # averaged; the shirt is symmetric left/right) and fit only a smooth offset a + b y + c y^2 to the back border
    (s1, a1, b1), (s2, a2, b2) = rag_fit[(1, 1)], rag_fit[(1, -1)]
    flo, fhi = max(a1, a2), min(b1, b2); fprior = lambda y: 0.5 * (s1(np.clip(y, flo, fhi)) + s2(np.clip(y, flo, fhi)))
    ya, aa = zip(*[rag_samples(-1, BACK, sg) for sg in (1, -1)]); y_ = np.concatenate(ya); a_ = np.concatenate(aa)
    ymu = y_.mean(); blo, bhi = np.percentile(y_, 0.5), y_.max(); yy = np.linspace(blo, bhi, 200)
    def robust_fit(base, deg):
        A_ = np.vander(y_ - ymu, deg + 1); w = np.ones(len(y_))
        for _ in range(6):
            cf, *_ = np.linalg.lstsq(A_ * w[:, None], (a_ - base(y_)) * w, rcond=None)
            r = a_ - base(y_) - A_ @ cf; sd = 1.4826 * np.median(np.abs(r)) + 1e-4; w = 1 / np.maximum(1, np.abs(r) / (2 * sd))
        return base(yy) + np.vander(yy - ymu, deg + 1) @ cf, np.median(np.abs(r))
    # candidates: the front curve's shape + a quadratic offset, or a plain cubic (both far stiffer than a spline:
    # no S-wiggles from the ragged border); keep the one closer to Tripo's back border
    cands = {"front shape + quadratic offset": robust_fit(fprior, 2), "cubic": robust_fit(lambda y: 0 * y, 3)}
    for k_, (_, md) in cands.items(): print(f"   raglan back prior '{k_}': median {1000 * 0.2 * md:.1f} mm off Tripo's border")
    best = min(cands, key=lambda k_: cands[k_][1]); spf = UnivariateSpline(yy, cands[best][0], k=3, s=0)
    # each side then gets its own straight offset (Tripo's shirt is not exactly centred on x = 0)
    for sg, yq, aq in zip((1, -1), ya, aa):
        A_ = np.c_[np.ones_like(yq), yq - ymu]; w = np.ones(len(yq))
        for _ in range(6):
            cf, *_ = np.linalg.lstsq(A_ * w[:, None], (aq - spf(yq)) * w, rcond=None)
            r = aq - spf(yq) - A_ @ cf; sd = 1.4826 * np.median(np.abs(r)) + 1e-4; w = 1 / np.maximum(1, np.abs(r) / (2 * sd))
        sps = UnivariateSpline(yy, spf(yy) + cf[0] + cf[1] * (yy - ymu), k=3, s=0)
        rr = aq - sps(yq); rag_fit[(-1, sg)] = (sps, blo, bhi)
        print(f"   raglan back {'+' if sg > 0 else '-'}X ({best} shared, side offset {1000 * 0.2 * cf[0]:.1f} mm): Tripo border off the curve: "
              f"median {1000 * 0.2 * np.median(np.abs(rr)):.1f} mm, p90 {1000 * 0.2 * np.percentile(np.abs(rr), 90):.0f} mm")
if env("RAG_SYM", "0") == "1":
    # the garment is symmetric: average the two sides' curves (back: Tripo's border is ragged, each side alone wanders)
    for half in (1, -1):
        (s1, a1, b1), (s2, a2, b2) = rag_fit[(half, 1)], rag_fit[(half, -1)]
        lo, hi = max(a1, a2), min(b1, b2); yy = np.linspace(lo, hi, 200)
        avg = 0.5 * (s1(yy) + s2(yy)); spf = UnivariateSpline(yy, avg, k=3, s=0)
        print(f"   raglan {'front' if half > 0 else 'back'}: sides differ by max {1000 * 0.2 * np.abs(s1(yy) - s2(yy)).max():.0f} mm; averaged")
        for sg in (1, -1): rag_fit[(half, sg)] = (spf, lo, hi)
R0 = 0.2
def edge_graph(V, F, m):
    sub = F[m]; E = np.unique(np.sort(np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]], 1), axis=0)
    w = np.linalg.norm(V[E[:, 0], :3] - V[E[:, 1], :3], axis=1) + 1e-12
    return sp.coo_matrix((np.r_[w, w], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),) * 2).tocsr()
def smooth_poly(C, win=7, rounds=3):
    C = C.copy()
    for _ in range(rounds):
        P_ = np.pad(C, ((win // 2, win // 2), (0, 0)), mode="edge")
        Cs = np.c_[[np.convolve(P_[:, i], np.ones(win) / win, mode="valid") for i in range(3)]].T
        Cs[0], Cs[-1] = C[0], C[-1]; C = Cs
    return C
def seam_field(Q, Nq, C):
    """Signed distance from points Q to the 3D seam polyline C (side by tangent x surface normal)."""
    A = C[:-1]; D = C[1:] - A; L2 = (D ** 2).sum(1) + 1e-20
    out_ = np.zeros(len(Q))
    for s0 in range(0, len(Q), 5000):
        q_ = Q[s0:s0 + 5000]
        t = np.clip(((q_[:, None, :] - A[None]) * D[None]).sum(2) / L2[None], 0, 1)
        P_ = A[None] + t[:, :, None] * D[None]; d2 = ((q_[:, None, :] - P_) ** 2).sum(2); k = d2.argmin(1)
        c = P_[np.arange(len(q_)), k]; side = np.cross(D[k], Nq[s0:s0 + 5000])
        out_[s0:s0 + 5000] = np.sqrt(d2[np.arange(len(q_)), k]) * np.sign(((q_ - c) * side).sum(1))
    return out_
seams3d = {}
for half, body_l in ((1, FRONT), (-1, BACK)):
    for sg in (1, -1):
        spf, ylo, yhi = rag_fit[(half, sg)]
        bv = shared(F, lab, [body_l], [SO[sg]]); bv = bv[V[bv, 0] * sg > 0]
        ovs = verts_of(F, np.isin(lab, [body_l, SO[sg]])); ovs = ovs[V[ovs, 0] * sg > 0]
        dB, _ = cKDTree(V[bv, :3]).query(V[ovs, :3]); ovs = ovs[dB < 0.04]; dB = dB[dB < 0.04]
        # 1) the fitted curve on the cloth: per height the point near Tripo's border whose angle matches the curve
        C = []
        for y in np.linspace(ylo, yhi, 120):
            m_ = np.abs(V[ovs, 1] - y) < 0.003
            if m_.sum() < 3: continue
            cost = R0 * np.abs(ang(V[ovs[m_], :3], half) - spf(y)) + 0.5 * dB[m_]
            C.append(V[ovs[m_][np.argmin(cost)], :3])
        C = smooth_poly(np.array(C))
        # 2) under the arm: shortest path along the cloth from the curve's lowest point to the underarm point
        G = edge_graph(V, F, np.isin(lab, [FRONT, BACK, SO[sg]]))
        i0 = ovs[np.argmin(np.linalg.norm(V[ovs, :3] - C[0], axis=1))]
        pv = verts_of(F, np.isin(lab, [FRONT, BACK, SO[sg]])); ip = pv[np.argmin(np.linalg.norm(V[pv, :3] - pit[sg], axis=1))]
        _, pred = csg.dijkstra(G, indices=i0, return_predecessors=True)
        path = [ip]
        while path[-1] != i0 and pred[path[-1]] >= 0: path.append(pred[path[-1]])
        low = smooth_poly(V[path, :3], win=5, rounds=2)            # underarm -> curve start
        top = C[-1] + (C[-1] - C[-4]) / np.linalg.norm(C[-1] - C[-4]) * np.linspace(0.005, 0.05, 10)[:, None]
        Cfull = np.r_[low, C[1:], top]
        seams3d[(half, sg)] = Cfull
        cz = V[F, :3].mean(1)
        dC, _ = cKDTree(Cfull).query(cz)
        zone = np.isin(lab, [body_l, SO[sg]]) & (cz[:, 0] * sg > 0) & (dC < float(env("RAG_BAND", "0.05"))) & (cz[:, 1] > pit[sg][1] - 0.01)
        zv = verts_of(F, zone); fld = np.zeros(len(V))
        vnz = vert_normals(V, F)[zv]                                   # winding agrees with Tripo's normals (step 1)
        fld[zv] = seam_field(V[zv, :3], vnz, Cfull)                   # side: seam tangent x surface normal
        # orientation: Tripo's sleeve faces near the middle of the seam should come out positive
        ref = zone & (lab == SO[sg]) & (dC < 0.03)
        if np.median(fld[F[ref]].mean(1)) < 0: fld = -fld
        V, F, src = cut(V, F, fld, zone); lab = lab[src]; raw = raw[src]; outside = outside[src]; zone = zone[src]
        fld = np.r_[fld, np.zeros(len(V) - len(fld))]; fc = fld[F].sum(1)
        to_s = zone & (fc > 0) & (lab != SO[sg]); to_b = zone & (fc < 0) & (lab == SO[sg])
        lab[to_s] = SO[sg]; lab[to_b] = body_l
        print(f"   raglan cut {'front' if half > 0 else 'back'} {'+' if sg > 0 else '-'}X: seam {len(Cfull)} pts "
              f"({len(low)} under the arm), {int(to_s.sum())} faces to sleeve, {int(to_b.sum())} to body")
lab, nfix = relabel_islands(F, lab, OUTSIDE + [COL, HEM], small=400)
print(f"   outside islands relabelled: {nfix}")
# ---------- 6. lining labels follow the outside: each lining face takes the label of the nearest outside face
cz = V[F, :3].mean(1)
ins = np.isin(lab, INSIDE); outs = np.isin(lab, OUTSIDE)
_, j = cKDTree(cz[outs]).query(cz[ins])
to_in = {FRONT: FRONT_IN, BACK: BACK_IN, SO[1]: SI[1], SO[-1]: SI[-1]}
lab[np.where(ins)[0]] = np.vectorize(to_in.get)(lab[np.where(outs)[0][j]])
lab, nfix = relabel_islands(F, lab, INSIDE, small=400)
print(f"   lining labels from the outside; islands relabelled {nfix}")


def fourier(th, K=6): return np.c_[[np.ones_like(th)] + [g(k * th) for k in range(1, K + 1) for g in (np.cos, np.sin)]].T
def robust_fourier(th, h, K, rounds=3):
    keep_ = np.ones(len(th), bool)
    for _ in range(rounds):
        coef, *_ = np.linalg.lstsq(fourier(th[keep_], K), h[keep_], rcond=None)
        res = h - fourier(th, K) @ coef; keep_ = np.abs(res) < 2.5 * res[keep_].std() + 1e-4
    return coef, res[keep_].std()
def carry(V, F, f, mask):
    """cut() plus every per-face array that has to follow the faces."""
    global lab, raw, outside
    V, F, src = cut(V, F, f, mask); lab = lab[src]; raw = raw[src]; outside = outside[src]
    return V, F, src

# ---------- 7. hem: Tripo's hem band border, refitted as a smooth curve: height as a Fourier curve of the angle round
# the torso, outside and lining apart. The band below it is the folded hem (front / back by the side seams)
tang = lambda Q: np.arctan2(Q[:, 0], Q[:, 2] - zmid(Q[:, 1]))          # 0 = centre front
HEM_K = int(env("HEM_K", "6")); hem_coef = {}; HEM_LINE_OUT = float(env("HEM_LINE_OUT", "0.003"))
for wall, labs in ((True, [FRONT, BACK]), (False, [FRONT_IN, BACK_IN])):
    bv = shared(F, lab, [HEM], labs)
    coef, rms = robust_fourier(tang(V[bv, :3]), V[bv, 1], HEM_K)
    cz = V[F, :3].mean(1); dB, _ = cKDTree(V[bv, :3]).query(cz)
    zone = np.isin(lab, labs + [HEM]) & (outside == wall) & (dB < 0.03)
    if wall and HEM_LINE_OUT > 0:
        # outside: the panel runs on down over the hem band to HEM_LINE_OUT above the bottom fold (as on the tee), so
        # the pattern's lower edge sits in the fold, not on the band's stitch line
        hv_ = verts_of(F, lab == HEM); th_ = tang(V[hv_, :3]); bins_ = np.floor((th_ + np.pi) / (2 * np.pi) * 96).astype(int)
        lo_ = np.array([hv_[bins_ == k][np.argmin(V[hv_[bins_ == k], 1])] for k in range(96) if (bins_ == k).any()])
        cb_, rb_ = robust_fourier(tang(V[lo_, :3]), V[lo_, 1], HEM_K)
        coef = cb_.copy(); coef[0] += HEM_LINE_OUT * np.ptp(V[:, 1]) / 0.75
        zone = np.isin(lab, labs + [HEM]) & (outside == wall) & ((dB < 0.03) | (lab == HEM))
        print(f"   hem line (outside) moved down to {1000 * HEM_LINE_OUT:.0f} mm above the bottom fold (fold curve rms {1000 * rb_:.1f} mm)")
    hem_coef[wall] = coef
    fld = V[:, 1] - fourier(tang(V[:, :3]), HEM_K) @ coef            # > 0: the wall above the hem
    V, F, src = carry(V, F, fld, zone); zone = zone[src]
    cz = V[F, :3].mean(1); fc = cz[:, 1] - fourier(tang(cz), HEM_K) @ coef
    up = zone & (fc > 0) & (lab == HEM); dn = zone & (fc < 0) & (lab != HEM)
    fr = cz[:, 2] > split_z(cz)
    lab[up] = np.where(fr[up], labs[0], labs[1]); lab[dn] = HEM
    print(f"   hem seam ({'outside' if wall else 'lining'}): {len(bv)} border points, curve rms {1000 * rms:.1f} mm, "
          f"{int(up.sum())} faces to the wall, {int(dn.sum())} to the hem band")

# ---------- 8. collar: one even rib width. Each seam sits at a constant distance along the cloth from the rib's top
# fold (the median of Tripo's own border distance, outside and lining apart), smoothed as a Fourier curve
cvs = verts_of(F, lab == COL); C0 = V[cvs, :3].mean(0)
_, _, Vt = np.linalg.svd(V[cvs, :3] - C0, full_matrices=False); nax = Vt[2] * np.sign(Vt[2][1])
e1 = np.cross(nax, [0, 0, 1.0]); e1 /= np.linalg.norm(e1); e2 = np.cross(nax, e1)
def th_h(P):
    R = P - C0; return np.arctan2(R @ e2, R @ e1), R @ nax
KC = int(env("COLLAR_K", "6"))
SIDES = {True: [FRONT, BACK, SO[1], SO[-1]], False: [FRONT_IN, BACK_IN, SI[1], SI[-1]]}
borders = {w: shared(F, lab, [COL], labs) for w, labs in SIDES.items()}
ctv = verts_of(F, lab == COL); tht, ht = th_h(V[ctv, :3]); nb_ = 72
bi_ = ((tht + np.pi) / (2 * np.pi) * nb_).astype(int) % nb_
ridge = np.concatenate([ctv[bi_ == b][ht[bi_ == b] >= np.percentile(ht[bi_ == b], 97)] for b in range(nb_) if (bi_ == b).sum() > 5])
msk = np.isin(lab, [COL] + SIDES[True] + SIDES[False])
gd = geodesic(V, F, msk, ridge)
d_o0 = geodesic(V, F, msk, borders[True]); d_i0 = geodesic(V, F, msk, borders[False])
thv0, hv0 = th_h(V[:, :3]); curves = {}
for wall in (True, False):
    w_env = env("COLLAR_W_OUT" if wall else "COLLAR_W_IN", "")
    W_ = float(w_env) if w_env else float(np.median(gd[borders[wall]]))
    sel = np.isfinite(gd) & (np.abs(gd - W_) < 0.0015) & ((d_o0 < d_i0) == wall)
    coef, rms = robust_fourier(thv0[sel], hv0[sel], KC); curves[wall] = coef
    print(f"   collar seam ({'outside' if wall else 'lining'}): width {1000 * W_:.1f} mm from the top fold "
          f"(Tripo's border {1000 * np.percentile(gd[borders[wall]], 10):.1f}..{1000 * np.percentile(gd[borders[wall]], 90):.1f}), "
          f"{int(sel.sum())} points, rms {1000 * rms:.1f} mm")
neckish = msk.copy()
cz = V[F, :3].mean(1); allb = np.r_[borders[True], borders[False]]
dB, _ = cKDTree(V[allb, :3]).query(cz); zone_all = (neckish & (dB < 0.04)) | (lab == COL)
d_o = geodesic(V, F, zone_all, borders[True]); d_i = geodesic(V, F, zone_all, borders[False])
outer_face = d_o[F].min(1) < d_i[F].min(1)
outer_face = np.where(np.isin(lab, SIDES[True]), True, np.where(np.isin(lab, SIDES[False]), False, outer_face))
for wall, side_labs in SIDES.items():
    coef = curves[wall]
    thv, hv = th_h(V[:, :3]); fld = hv - fourier(thv, KC) @ coef
    zone = zone_all & (outer_face == wall)
    V, F, src = carry(V, F, fld, zone); zone_all = zone_all[src]; outer_face = outer_face[src]; zone = zone[src]
    cz = V[F, :3].mean(1); thc, hc = th_h(cz); fc = hc - fourier(thc, KC) @ coef
    to_col = zone & (fc > 0) & (lab != COL); to_body = zone & (fc < 0) & (lab == COL)
    lab[to_col] = COL
    donors = np.where(np.isin(lab, side_labs))[0]
    if to_body.any():
        tb = np.where(to_body)[0]; _, nn_ = cKDTree(cz[donors]).query(cz[tb]); lab[tb] = lab[donors[nn_]]
    print(f"   collar re-cut ({'outside' if wall else 'lining'}): {int(to_col.sum())} faces to the collar, {int(to_body.sum())} to the body")
ALL = OUTSIDE + INSIDE + [COL, HEM]
lab, nfix = relabel_islands(F, lab, ALL, small=400)
print(f"   islands relabelled after the collar / hem: {nfix}")

def keep_largest(F, lab, labels, rounds=4):
    """Each label keeps only its biggest connected piece; stray pieces take the label most of their neighbours have."""
    tot = 0
    for _ in range(rounds):
        pr = edge_faces(F); same = lab[pr[:, 0]] == lab[pr[:, 1]]; ps = pr[same]
        _, cid = csg.connected_components(sp.coo_matrix((np.ones(len(ps)), (ps[:, 0], ps[:, 1])), shape=(len(F),) * 2), directed=False)
        size = np.bincount(cid); stray = np.zeros(len(F), bool)
        for L_ in labels:
            m_ = lab == L_
            if not m_.any(): continue
            big = np.bincount(cid[m_]).argmax(); stray |= m_ & (cid != big)
        if not stray.any(): break
        dp = pr[~same]; own = np.r_[cid[dp[:, 0]], cid[dp[:, 1]]]; nbl = np.r_[lab[dp[:, 1]], lab[dp[:, 0]]]
        sc = np.unique(cid[stray]); ok = np.isin(own, sc); own, nbl = own[ok], nbl[ok]
        key = own.astype(np.int64) * 100 + nbl; u, cnt = np.unique(key, return_counts=True)
        best = {}
        for k_, c_ in zip(u, cnt):
            o_ = int(k_ // 100)
            if c_ > best.get(o_, (0, 0))[0]: best[o_] = (c_, int(k_ % 100))
        newlab = lab.copy(); comp_lab = np.full(len(size), -1)
        for o_, (_, l_) in best.items(): comp_lab[o_] = l_
        ch = stray & (comp_lab[cid] >= 0); newlab[ch] = comp_lab[cid[ch]]; lab = newlab; tot += int(ch.sum())
    return lab, tot
lab, nfix = keep_largest(F, lab, ALL)
print(f"   stray pieces relabelled: {nfix} faces")

# ---------- 9. sleeves: open each along the underarm, on the plane through the arm's axis and the underarm point
# (where the front body, the back body and the sleeve meet), from there down to the cuff and up the lining
seam_info = {}
for sg in (1, -1):
    so, si = SO[sg], SI[sg]
    arm = shared(F, lab, [so], [FRONT, BACK]); arm = arm[V[arm, 0] * sg > 0]
    pt = pit[sg]                                   # both raglan seams were cut to end here
    cuffv = shared(F, lab, [so], [si]); cuffv = cuffv[(V[cuffv, 0] * sg > abs(pt[0])) & (V[cuffv, 1] < pt[1] + 0.03)]
    cc = V[cuffv, :3].mean(0); A0 = np.array([sg * 0.10, 0.33, zc0])        # arm axis: shoulder -> cuff centre
    ax = (cc - A0) / np.linalg.norm(cc - A0)
    ca = A0 + ax * ((pt - A0) @ ax)                                           # axis point level with the underarm
    d = pt - ca; d /= np.linalg.norm(d); n = np.cross(ax, d)
    print(f"   sleeve {'+' if sg > 0 else '-'}X: seams centre {np.round(ca, 3)}, cuff centre {np.round(cc, 3)}, underarm {np.round(pt, 3)}")
    # the opening runs along the cloth: shortest path from the outside underarm point down to the cuff fold and back
    # up the lining to the lining's underarm point (a plane cut breaks up in the crumpled cloth under the arm)
    msl = np.isin(lab, [so, si])
    tri_i = np.intersect1d(shared(F, lab, [si], [FRONT_IN]), shared(F, lab, [si], [BACK_IN])); tri_i = tri_i[V[tri_i, 0] * sg > 0]
    ro = shared(F, lab, [so], [FRONT, BACK]); p_out = ro[np.argmin(np.linalg.norm(V[ro, :3] - pt, axis=1))]
    pin_ = V[tri_i[np.argmin(np.linalg.norm(V[tri_i, :3] - pt, axis=1))], :3] if len(tri_i) else pt
    ri = shared(F, lab, [si], [FRONT_IN, BACK_IN]); p_in = ri[np.argmin(np.linalg.norm(V[ri, :3] - pin_, axis=1))]
    # the fold point on the cuff right below the underarm
    fold = shared(F, lab, [so], [si]); fold = fold[np.abs((V[fold, :3] - cc) @ ax) < 0.03]
    rel = V[fold, :3] - ca; cand = fold[np.abs(rel @ n) < 0.004]
    if not len(cand): cand = fold
    p_cuff = cand[np.argmax((V[cand, :3] - ca) @ d)]
    rim = np.zeros(len(V), bool); rim[verts_of(F, ~msl)] = True
    def leg(region, a_, b_):
        sub = F[region]; E = np.unique(np.sort(np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]], 1), axis=0)
        mid = (V[E[:, 0], :3] + V[E[:, 1], :3]) / 2
        # keep it straight down the underarm (in the plane of the axis and the underarm point), off the region's border
        w = np.linalg.norm(V[E[:, 0], :3] - V[E[:, 1], :3], axis=1) * (1 + 40 * np.abs((mid - ca) @ n)) + 1e-12
        rb = np.zeros(len(V), bool); rb[verts_of(F, ~region)] = True; rb[[a_, b_]] = False
        w = np.where(rb[E[:, 0]] | rb[E[:, 1]], 1e3, w)
        G = sp.coo_matrix((np.r_[w, w], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),) * 2).tocsr()
        _, pred = csg.dijkstra(G, indices=a_, return_predecessors=True)
        pth = [b_]
        while pth[-1] != a_ and pred[pth[-1]] >= 0: pth.append(pred[pth[-1]])
        assert pth[-1] == a_, "no path along the sleeve"
        return pth[::-1]
    # the fold point belongs to both walls: let each leg cross the fold only there
    path = leg(lab == so, p_out, p_cuff) + leg(lab == si, p_cuff, p_in)[1:]
    assert path[0] == p_out, "no path along the sleeve"
    # side of each face along the path: the face holding the directed edge a->b is on the left
    fidx = np.where(msl)[0]; side = np.zeros(len(F), int)
    Fd = F[fidx]; dir_e = {}
    for k in range(3):
        for i_, (a_, b_) in enumerate(zip(Fd[:, k], Fd[:, (k + 1) % 3])): dir_e.setdefault((a_, b_), []).append(fidx[i_])
    # (Tripo's winding is not consistent between pieces, so the side comes from the geometry: which side of the
    # opening plane the face lies, measured from the path edge it touches)
    PE = set(); czf = V[F, :3].mean(1)
    for a_, b_ in zip(path[:-1], path[1:]):
        PE.add((min(a_, b_), max(a_, b_))); mpt = (V[a_, :3] + V[b_, :3]) / 2
        for f_ in dir_e.get((a_, b_), []) + dir_e.get((b_, a_), []):
            side[f_] = 1 if (czf[f_] - mpt) @ n > 0 else -1
    pset = np.zeros(len(V), bool); pset[path] = True
    touch = fidx[pset[F[fidx]].any(1)]
    # flood the side to every face round the path's points without crossing the path
    tm = np.full(len(F), -1); tm[touch] = np.arange(len(touch)); Ft = F[touch]
    ee = []
    for k in range(3):
        a_, b_ = Ft[:, k], Ft[:, (k + 1) % 3]; ee.append(np.c_[np.minimum(a_, b_), np.maximum(a_, b_), np.arange(len(touch))])
    ee = np.concatenate(ee); o = np.lexsort((ee[:, 1], ee[:, 0])); ee = ee[o]
    same = (ee[1:, :2] == ee[:-1, :2]).all(1)
    pr_ = np.c_[ee[:-1, 2][same], ee[1:, 2][same]]; ed_ = ee[:-1, :2][same]
    okp = np.array([(int(x), int(y)) not in PE for x, y in ed_], bool) if len(ed_) else np.zeros(0, bool)
    pr_ = pr_[okp]
    nc_, cl_ = csg.connected_components(sp.coo_matrix((np.ones(len(pr_)), (pr_[:, 0], pr_[:, 1])), shape=(len(touch),) * 2), directed=False)
    for c_ in range(nc_):
        mm = cl_ == c_; sv_ = side[touch[mm]]; sv_ = sv_[sv_ != 0]
        if len(sv_): side[touch[mm]] = 1 if (sv_ > 0).sum() >= (sv_ < 0).sum() else -1
    zv = np.array(path); copy = np.full(len(V), -1); copy[zv] = len(V) + np.arange(len(zv))
    V = np.r_[V, V[zv]]
    sel = (side > 0)[:, None] & pset[F]; F = np.where(sel, copy[F], F)
    seam_info[sg] = dict(ax=ax, d=d, n=n, ca=ca, cc=cc, pt=pt, copies=set(copy[zv].tolist()), originals=set(zv.tolist()))
    if env("OPENDBG", ""):
        Eall = np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1); ua, ca_n = np.unique(Eall, axis=0, return_counts=True)
        free = ua[ca_n == 1]
        print("     free edges", len(free), "on path", int((np.isin(free[:, 0], np.r_[zv, copy[zv]]) & np.isin(free[:, 1], np.r_[zv, copy[zv]])).sum()),
              "side counts", int((side > 0).sum()), int((side < 0).sum()), "path on so/si", [int(np.isin(path, verts_of(F, lab == L_)).sum()) for L_ in (so, si)])
    print(f"   opened along a {len(path)}-point path, {np.linalg.norm(np.diff(V[path, :3], axis=0), axis=1).sum() * 1000:.0f} mm "
          f"(underarm out {np.round(V[p_out, :3], 3)}, in {np.round(V[p_in, :3], 3)}), unsided faces {int((side[touch] == 0).sum())}")

# hem band: front / back by the side seams
cz = V[F, :3].mean(1)
lab = np.where(lab == HEM, np.where(cz[:, 2] > split_z(cz), HEM_F, HEM_B), lab)
# no holes in the outside panels: the outside wall is one piece with edges only at the openings and seams, so any
# patch of other faces that a panel surrounds completely (a lining patch seen through it, or a stray bit of another
# panel) belongs to that panel
def fill_holes(lab, L, limit=4000):
    FG_ = face_graph(F); notL = lab != L; idx = np.where(notL)[0]
    sub = FG_[idx][:, idx]; nc, cl = csg.connected_components(sub, directed=False)
    sizes = np.bincount(cl); cand = np.where(sizes < limit)[0]
    if not len(cand): return lab, 0
    # neighbours of each candidate component that are not L and not in the component -> it touches something else
    rows, cols = FG_[idx].nonzero(); other = notL[cols]
    comp_of = np.full(len(F), -1); comp_of[idx] = cl
    touch_other = np.zeros(nc, bool); m_ = other & (comp_of[cols] != cl[rows]); touch_other[cl[rows[m_]]] = True
    fill = np.isin(cl, cand[~touch_other[cand]]) & (sizes[cl] < limit)
    lab = lab.copy(); lab[idx[fill]] = L
    return lab, int(fill.sum())
for L_ in OUTSIDE:
    lab, nf_ = fill_holes(lab, L_)
    if nf_: print(f"   filled {nf_} faces enclosed by {L_}")
# peel "ears": a panel face with two of its edges on a seam sticks out of the seam line; on a concave pattern edge
# it would land turned over in the UV, and it makes the seam zig-zag. Give it to the panel on the other side.
def peel_ears(lab, labels, rounds=8):
    pr = edge_faces(F); tot = 0
    for _ in range(rounds):
        a_, b_ = pr[:, 0], pr[:, 1]; diff = (lab[a_] != lab[b_]) & np.isin(lab[a_], labels) & np.isin(lab[b_], labels)
        cnt = np.bincount(np.r_[a_[diff], b_[diff]], minlength=len(F))
        ear = np.where(cnt >= 2)[0]
        if not len(ear): break
        # the label most of an ear's seam neighbours have
        nb = np.r_[b_[diff], a_[diff]]; me = np.r_[a_[diff], b_[diff]]
        sel = np.isin(me, ear); new_ = {}
        for f_, g_ in zip(me[sel], nb[sel]): new_.setdefault(int(f_), []).append(int(lab[g_]))
        lab = lab.copy()
        for f_, ls in new_.items(): lab[f_] = max(set(ls), key=ls.count)
        tot += len(ear)
    return lab, tot
def boundary_loops(F, m):
    """Boundary loops of region m, traced with the faces' winding, so a region that touches itself at a single point
    (a pinch) is still followed round correctly."""
    sub = F[m]
    E = np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]]          # directed edges, face winding
    opp = sub[:, [2, 0, 1]]; opp = np.r_[opp[:, 0], opp[:, 1], opp[:, 2]]   # third vertex of each directed edge's face
    key = lambda a, b: a.astype(np.int64) * (len(V) + 7) + b
    dk = key(E[:, 0], E[:, 1]); rk = key(E[:, 1], E[:, 0])
    srt = np.sort(dk); has_rev = np.isin(rk, srt)
    bnd = np.where(~has_rev)[0]                                         # boundary edges (no twin in the region)
    # from a directed edge a->b in face (a, b, w): the face's other edge at b is b->w; if b->w has a twin w->b in
    # another face, keep turning round b, else b->w is the next boundary edge
    by_key = dict(zip(dk.tolist(), range(len(dk))))
    def next_b(e):
        a_, b_ = E[e]; w = opp[e]
        for _ in range(64):
            e2 = by_key.get(int(key(np.array(b_), np.array(w))))
            if e2 is None: return None
            if not has_rev[e2]: return e2
            t = by_key.get(int(key(np.array(w), np.array(b_))))   # twin w->b, in the next face round b
            if t is None: return None
            w = opp[t]
        return None
    seen = np.zeros(len(E), bool); loops = []
    for e0 in bnd:
        if seen[e0]: continue
        lp = []; e = e0
        while e is not None and not seen[e]:
            seen[e] = True; lp.append(int(E[e, 0])); e = next_b(e)
        loops.append(lp)
    loops.sort(key=len, reverse=True)
    return loops

# ---------- 9b. clean walls. Tripo's marching cubes left small tunnels through the thin double wall: tubes of faces
# that bridge the outside to the lining, so a panel has holes (tunnel mouths) and handles. Each panel and sleeve
# piece (outside and lining) is made a clean disk: the cloth round each hole (TUN_R) is taken away, faces that run
# across the gap (normal along the wall) are taken away where that removes a handle, and every hole left is closed
# with a fan of new faces. Faces within TUN_KEEP of the panel's outer seam are never touched.
TUN_R = float(env("TUN_R", "0.004")); TUN_KEEP = float(env("TUN_KEEP", "0.003")); UNIT = np.ptp(V[:, 1]) / 0.75
def euler_of(sub):
    E_ = np.unique(np.sort(np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]], 1), axis=0)
    return len(np.unique(sub)) - len(E_) + len(sub)
def loop_len(lp): P_ = V[lp, :3]; return float(np.linalg.norm(P_ - np.roll(P_, -1, 0), axis=1).sum())
def region_state(L):
    m = lab == L; lps = [l for l in boundary_loops(F, m) if len(l) >= 2]
    lps.sort(key=loop_len, reverse=True)
    chi = euler_of(F[m]); return m, lps, chi, (2 - chi - len(lps)) / 2
def across_gap(fi, r):
    """faces whose normal lies along the wall (|n . wall normal| small), the wall normal from the local spread"""
    C_ = V[F, :3].mean(1); fn_ = np.cross(V[F[fi, 1], :3] - V[F[fi, 0], :3], V[F[fi, 2], :3] - V[F[fi, 0], :3])
    fn_ /= np.linalg.norm(fn_, axis=1, keepdims=True) + 1e-20
    tr = cKDTree(C_); s_ = np.ones(len(fi))
    for k, ids in enumerate(tr.query_ball_point(C_[fi], r)):
        P_ = C_[ids] - C_[ids].mean(0); w_, v_ = np.linalg.eigh(P_.T @ P_); s_[k] = abs(fn_[k] @ v_[:, 0])
    return s_
DEAD = -999
def drop_strays(L):
    """pieces of L cut off from its largest piece by the clean-up (tunnel remains) are taken away"""
    fi = np.where(lab == L)[0]; nc_, cl_ = csg.connected_components(face_graph(F)[fi][:, fi], directed=False)
    if nc_ > 1: lab[fi[cl_ != np.argmax(np.bincount(cl_))]] = DEAD
def fill_holes_of(L):
    """close every boundary loop of L but its longest (the panel's seams) with a fan round a new centre point"""
    global V, F, lab, raw, outside
    drop_strays(L); m, lps, chi, g = region_state(L); nV, nF, nl = [], [], []
    for lp in lps[1:]:
        lp = np.array(lp); c_ = len(V) + len(nV); nV.append(V[lp].mean(0))
        nF.append(np.c_[np.roll(lp, -1), lp, np.full(len(lp), c_)]); nl.append(len(lp))
    if nV:
        rf = raw[np.where(m)[0][0]]; of = outside[np.where(m)[0][0]]
        add = np.concatenate(nF); V = np.r_[V, np.array(nV)]; F = np.r_[F, add]
        lab = np.r_[lab, np.full(len(add), L)]; raw = np.r_[raw, np.full(len(add), rf)]; outside = np.r_[outside, np.full(len(add), of)]
    FILLS.extend(nl); return nl
FILLS = []
def tube_balls(L, r, dO):
    """(vertex, faces) for balls of radius r in L (vertices taken on an r/2 grid) whose piece round the vertex is
    not a disk, away from the panel's own seams"""
    m = lab == L; fi = np.where(m)[0]; vs = np.unique(F[fi])
    dO = np.r_[dO, np.full(len(V) - len(dO), np.inf)]; vs = vs[dO[vs] > r + TUN_KEEP * UNIT]
    if not len(vs): return []
    g_ = np.floor(V[vs, :3] / (r / 2)).astype(np.int64); _, first_ = np.unique(g_, axis=0, return_index=True); seeds = vs[first_]
    VF = sp.coo_matrix((np.ones(3 * len(fi)), (F[fi].ravel(), np.repeat(np.arange(len(fi)), 3))), shape=(len(V), len(fi))).tocsr()
    tr = cKDTree(V[vs, :3]); out_ = []
    for v_ in seeds:
        ids = vs[tr.query_ball_point(V[v_, :3], r)]; inb = np.zeros(len(V), bool); inb[ids] = True
        loc = np.unique(VF[ids].indices); loc = loc[inb[F[fi[loc]]].all(1)]
        if len(loc) < 4: continue
        sub = F[fi[loc]]; E_ = np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]]
        uv_, inv_ = np.unique(E_, return_inverse=True); inv_ = inv_.reshape(-1, 2)
        nc_, cl_ = csg.connected_components(sp.coo_matrix((np.ones(len(inv_)), (inv_[:, 0], inv_[:, 1])), shape=(len(uv_),) * 2), directed=False)
        k_ = np.searchsorted(uv_, v_)
        if k_ >= len(uv_) or uv_[k_] != v_: continue
        own = cl_[np.searchsorted(uv_, sub[:, 0])] == cl_[k_]
        if euler_of(sub[own]) <= 0: out_.append((v_, fi[loc[own]]))
    return out_
def clean_region(L, name):
    global V, F, lab, raw, outside
    dead0 = int((lab == DEAD).sum())
    m, lps, chi0, g0 = region_state(L); h0 = len(lps) - 1
    fi = np.where(m)[0]; outer = np.array(lps[0])
    dO = geodesic(V, F, m, outer)
    # (2) handles. With the holes closed, any small ball of cloth that is not a disk wraps round a tunnel's tube: the
    # ball's faces are taken away (cutting the tube; the two ends are closed again in step 3) when that lowers the genus
    fill_holes_of(L)
    m, lps, chi, g = region_state(L); tried = 0; cut_h = 0
    for r_mm in (3, 5, 8):
        if g <= 0: break
        r_ = r_mm / 1000 * UNIT
        for v_, fs in tube_balls(L, r_, dO):
            if g <= 0 or tried > 300: break
            if not (lab[fs] == L).all(): continue
            tried += 1; keep_l = lab.copy(); lab[fs] = DEAD; drop_strays(L)
            m2, lps2, chi2, g2 = region_state(L)
            if g2 < g: g = g2; cut_h += 1
            else: lab[:] = keep_l
    nl = fill_holes_of(L)
    m, lps, chi, g = region_state(L)
    CLEAN_LOG[name] = dict(holes=h0, genus=g0, removed=int((lab == DEAD).sum()) - dead0, fans=len(nl), euler=chi, loops=len(lps))
    print(f"   clean {name}: {h0} holes, genus {g0:.1f} -> {CLEAN_LOG[name]['removed']} faces taken away "
          f"({cut_h} handle cuts of {tried} tried), {len(nl)} fans (largest loop {max(nl) if nl else 0}); "
          f"now euler {chi}, loops {len(lps)}, genus {g:.1f}{'  (disk)' if chi == 1 and len(lps) == 1 else ''}")
CLEAN_LOG = {}
def collapse_short_edges(eps):
    """the cuts leave points a hair away from old ones (and faces with no area): edges shorter than eps are
    collapsed. Only joined points merge, so the opened underarm seams (copies with no edge to their originals) stay open."""
    global F, lab, raw, outside
    E_ = np.unique(np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1), axis=0)
    sh = E_[np.linalg.norm(V[E_[:, 0], :3] - V[E_[:, 1], :3], axis=1) < eps]
    if not len(sh): return 0, 0
    G_ = sp.coo_matrix((np.ones(len(sh)), (sh[:, 0], sh[:, 1])), shape=(len(V),) * 2)
    nc_, cl_ = csg.connected_components(G_, directed=False)
    rep = np.full(nc_, -1); order_ = np.arange(len(V))[::-1]; rep[cl_[order_]] = order_      # lowest index of each group
    F = rep[cl_][F]
    ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])
    _, first_ = np.unique(np.sort(F, 1), axis=0, return_index=True); uq = np.zeros(len(F), bool); uq[first_] = True
    keep_ = ok & uq; F = F[keep_]; lab = lab[keep_]; raw = raw[keep_]; outside = outside[keep_]
    for info in seam_info.values():
        info["copies"] = set(rep[cl_[list(info["copies"])]].tolist()); info["originals"] = set(rep[cl_[list(info["originals"])]].tolist())
    return len(sh), int((~keep_).sum())
def open_labels(labs, k):
    """morphological opening of each panel label on the face graph: fingers and shreds thinner than about 2k face
    rings (the underarm spikes that make handles and turned faces) go to the label round them"""
    global lab
    A_ = face_graph(F); A_.data[:] = 1; moved = 0
    for L_ in labs:
        same_ = [x for x in (OUTSIDE if L_ in OUTSIDE else INSIDE) if x != L_]      # never to the collar, hem or other wall
        orig = lab == L_; cur = orig.copy()
        for _ in range(k): cur = cur & (A_ @ (~cur).astype(float) == 0)
        for _ in range(k): cur = cur | ((A_ @ cur.astype(float) > 0) & orig)
        rem = orig & ~cur
        if not rem.any(): continue
        lab[rem] = -5
        for _ in range(200):
            todo = np.where(lab == -5)[0]
            if not len(todo): break
            nb_ = A_[todo]; got = 0
            for r_, f_ in enumerate(todo):
                ls = lab[nb_.indices[nb_.indptr[r_]:nb_.indptr[r_ + 1]]]; ls = ls[(ls != -5) & (ls != L_) & np.isin(ls, same_)]
                if len(ls): v_, c_ = np.unique(ls, return_counts=True); lab[f_] = v_[np.argmax(c_)]; got += 1
            if not got: break
        lab[lab == -5] = L_; moved += int(rem.sum())
        dst_, cnt_ = np.unique(lab[rem], return_counts=True); print(f"      opening {L_}: ->", dict(zip(dst_.tolist(), cnt_.tolist())))
    return moved
def absorb_islands(labs, maxf=3000):
    """pieces of other labels enclosed by one panel (touching nothing else) become part of it"""
    global lab
    A_ = face_graph(F); n_ = 0
    for L_ in labs:
        oth = np.where(lab != L_)[0]; nc_, cl_ = csg.connected_components(A_[oth][:, oth], directed=False)
        sz = np.bincount(cl_)
        for c in np.where(sz <= maxf)[0]:
            fs = oth[cl_ == c]; nb_ = np.unique(A_[fs].indices); nb_ = nb_[lab[nb_] != lab[fs[0]]] if False else nb_
            outside_nb = np.setdiff1d(nb_, fs)
            if len(outside_nb) and (lab[outside_nb] == L_).all() and np.isin(lab[fs], OUTSIDE if L_ in OUTSIDE else INSIDE).all():
                lab[fs] = L_; n_ += len(fs)
    return n_
def merge_strays(labs):
    """every piece of a panel label apart from its largest goes to the label most of its neighbours carry"""
    global lab
    FG_ = face_graph(F); moved = 0
    for L_ in labs:
        fi = np.where(lab == L_)[0]; nc_, cl_ = csg.connected_components(FG_[fi][:, fi], directed=False)
        if nc_ < 2: continue
        big = np.argmax(np.bincount(cl_))
        for c in range(nc_):
            if c == big: continue
            fs = fi[cl_ == c]; nb_ = np.unique(FG_[fs].indices); nb_ = nb_[lab[nb_] != L_]
            if len(nb_): lab[fs] = np.bincount(lab[nb_] - lab[nb_].min()).argmax() + lab[nb_].min(); moved += len(fs)
    return moved
if env("COLLAPSE", "0") == "1":
    ne_, nf_ = collapse_short_edges(1e-5 * UNIT); print(f"   {ne_} edges under 0.01 mm collapsed, {nf_} empty faces dropped")
TOPO0 = {n_: region_state(L_)[2:] for L_, n_ in ((FRONT, "front"), (BACK, "back"), (SO[LS], "left sleeve"), (SO[RS], "right sleeve"))}
print("   panel topology before opening (euler, handles):", TOPO0)
OPEN_K = int(env("OPEN_K", "0"))
if OPEN_K:
    OPEN_L = {"body": [FRONT, BACK], "out": OUTSIDE, "all": OUTSIDE + INSIDE}[env("OPEN_LABELS", "body")]
    print(f"   label opening ({OPEN_K} rings, {env('OPEN_LABELS', 'body')}): {open_labels(OPEN_L, OPEN_K)} faces moved")
    print("   enclosed islands absorbed:", absorb_islands(OUTSIDE), "faces")
if env("CLEAN", "0") == "1":
    print("   stray panel pieces merged:", merge_strays(OUTSIDE + INSIDE), "faces,", merge_strays(OUTSIDE + INSIDE), "on the second pass")
    for L_, n_ in ((FRONT, "front"), (BACK, "back"), (SO[LS], "left sleeve"), (SO[RS], "right sleeve"),
                   (FRONT_IN, "front lining"), (BACK_IN, "back lining"), (SI[LS], "left sleeve lining"), (SI[RS], "right sleeve lining")):
        clean_region(L_, n_)
    keep_ = lab != DEAD; F = F[keep_]; lab = lab[keep_]; raw = raw[keep_]; outside = outside[keep_]
TOPO = {}
for L_, n_ in ((FRONT, "front"), (BACK, "back"), (SO[LS], "left sleeve"), (SO[RS], "right sleeve")):
    m_, lps_, chi_, g_ = region_state(L_); TOPO[n_] = (chi_, len(lps_) - 1, g_)
print("   panel topology (euler, holes, handles):", TOPO)
print("labels:", {k: int((lab == v).sum()) for k, v in dict(front=FRONT, back=BACK, lsleeve=SO[1], rsleeve=SO[-1], collar=COL,
      hem_f=HEM_F, hem_b=HEM_B, front_in=FRONT_IN, back_in=BACK_IN, lsleeve_in=SI[1], rsleeve_in=SI[-1]).items()}, "faces", len(F))

if env("STOP_AFTER", "") == "labels":
    y0 = V[:, 1].min(); S = 0.75 / np.ptp(V[:, 1]); ms = []; mats = []
    names = {FRONT: "front_body", BACK: "back_body", SO[LS]: "left_sleeve", SO[RS]: "right_sleeve", COL: "collar", HEM_F: "hem",
             HEM_B: "hemb", FRONT_IN: "front_in", BACK_IN: "back_in", SI[1]: "lsi", SI[-1]: "rsi"}
    vn_ = vert_normals(V, F)
    for L_, n_ in names.items():
        m = lab == L_
        if not m.any(): continue
        vs, inv = np.unique(F[m], return_inverse=True)
        ms.append(dict(name=n_, pos=(V[vs, :3] - [0, y0, 0]) * S, nrm=vn_[vs], uv=np.zeros((len(vs), 2)), idx=inv.reshape(-1, 3), material=len(mats)))
        mats.append({"name": n_})
    glb.write(out, ms, mats); print("wrote label debug", out); sys.exit(0)

# ---------- 10. pattern outlines from the layout's preset PNGs
def outline(path):
    im = np.array(Image.open(path).convert("RGBA"))[:, :, 3] > 128
    H, W = im.shape
    c = max(measure.find_contours(np.pad(im, 1).astype(float), 0.5), key=len) - 1
    return np.c_[c[:, 1], c[:, 0]].clip([0, 0], [W - 1, H - 1]), W, H, im
INSET = float(env("UV_INSET", "3.5"))
def inset(xy, im, d=None):
    """Move outline points d px inside the piece's alpha (pushed up the distance field), so edge texels never sample
    the background; corners end d px from both edges."""
    from scipy.ndimage import distance_transform_edt, gaussian_filter, map_coordinates
    d = INSET if d is None else d
    if d <= 0: return xy
    dt = gaussian_filter(distance_transform_edt(np.pad(im, 4)), 1.0); gy, gx = np.gradient(dt)
    P = xy.astype(float) + 4
    for _ in range(40):
        cur = map_coordinates(dt, [P[:, 1], P[:, 0]], order=1)
        lo = cur < d
        if not lo.any(): break
        g = np.c_[map_coordinates(gx, [P[:, 1], P[:, 0]], order=1), map_coordinates(gy, [P[:, 1], P[:, 0]], order=1)]
        g /= np.linalg.norm(g, axis=1, keepdims=True) + 1e-9
        P[lo] += g[lo] * np.clip(d - cur[lo], 0.1, 1.0)[:, None]
    cur = map_coordinates(dt, [P[:, 1], P[:, 0]], order=1)
    print(f"   inset {d} px: min distance inside the alpha now {cur.min():.2f} px")
    return P - 4
def cyc(xy, i, j): return xy[i:j + 1] if j >= i else np.r_[xy[i:], xy[:j + 1]]
def ordered(n, names, L): return sorted(names, key=lambda k: (L[k] - L[names[0]]) % n)
def tip(xy, a, b):
    seg = cyc(xy, a, b); idx = np.arange(a, a + len(seg)) % len(xy)
    p0, p1 = xy[a], xy[b]; dn = np.abs(np.cross(p1 - p0, seg - p0)) / np.linalg.norm(p1 - p0)
    return idx[np.argmax(dn)]
def body_target(path):
    """Raglan body piece: neck NL-NR, raglan NR-AR, side AR-HR, hem HR-HL, side HL-AL, raglan AL-NL."""
    xy, W, H, im = outline(path)
    def lm(xy):
        top = np.where(xy[:, 1] <= 2.5)[0]
        nl = top[np.argmin(np.abs(xy[top, 0] - W * 0.33))]; nr = top[np.argmin(np.abs(xy[top, 0] - W * 0.67))]
        left = np.where(xy[:, 0] <= 2.5)[0]; right = np.where(xy[:, 0] >= W - 3.5)[0]
        al = left[np.argmin(xy[left, 1])]; ar = right[np.argmin(xy[right, 1])]
        hl = np.argmin(np.hypot(xy[:, 0], xy[:, 1] - H)); hr = np.argmin(np.hypot(xy[:, 0] - W, xy[:, 1] - H))
        return dict(NL=nl, NR=nr, AR=ar, HR=hr, HL=hl, AL=al)
    L = lm(xy); seq = ["NL", "NR", "AR", "HR", "HL", "AL"]
    if ordered(len(xy), seq, L) != seq: xy = xy[::-1].copy(); L = lm(xy)
    assert ordered(len(xy), seq, L) == seq, "body contour order"
    print("   pattern", os.path.basename(path), {k: np.round(xy[v]).astype(int).tolist() for k, v in L.items()})
    xy = inset(xy, im)
    return {f"{a}-{b}": cyc(xy, L[a], L[b]) for a, b in zip(seq, seq[1:] + seq[:1])}, W, H
def sleeve_target(path):
    """Raglan sleeve piece: left raglan CL-P1, neck P1-P2, right raglan P2-CR, right side CR-HR, hem HR-HL, left side HL-CL."""
    xy, W, H, im = outline(path)
    def lm(xy):
        cl = np.argmin(xy[:, 0] + 0.01 * xy[:, 1]); cr = np.argmax(xy[:, 0] - 0.01 * xy[:, 1])
        hl = np.argmin(np.hypot(xy[:, 0], xy[:, 1] - H)); hr = np.argmin(np.hypot(xy[:, 0] - W, xy[:, 1] - H))
        top = np.argmin(xy[:, 1] + 1e-3 * np.abs(xy[:, 0] - W / 2))
        return dict(CL=cl, TOP=top, CR=cr, HR=hr, HL=hl)
    L = lm(xy); seq = ["CL", "TOP", "CR", "HR", "HL"]
    if ordered(len(xy), seq, L) != seq: xy = xy[::-1].copy(); L = lm(xy)
    assert ordered(len(xy), seq, L) == seq, "sleeve contour order"
    # the other neck corner: the sharpest point between the top corner and the far underarm corner
    if xy[L["TOP"], 0] < W / 2: L["P1"] = L.pop("TOP"); L["P2"] = tip(xy, L["P1"], L["CR"])
    else: L["P2"] = L.pop("TOP"); L["P1"] = tip(xy, L["CL"], L["P2"])
    seq = ["CL", "P1", "P2", "CR", "HR", "HL"]
    assert ordered(len(xy), seq, L) == seq, "sleeve corner order"
    print("   pattern", os.path.basename(path), {k: np.round(xy[v]).astype(int).tolist() for k, v in L.items()})
    xy = inset(xy, im)
    return {f"{a}-{b}": cyc(xy, L[a], L[b]) for a, b in zip(seq, seq[1:] + seq[:1])}, W, H, im
def arclen(p, win=9):
    if len(p) > 2 * win:
        k = np.ones(win) / win
        p = np.c_[[np.convolve(np.pad(p[:, i], win // 2, mode="edge"), k, mode="valid") for i in range(3)]].T
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    return d / d[-1]
def resample(poly, t):
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(poly, axis=0), axis=1))]; d /= d[-1] if d[-1] > 0 else 1
    return np.c_[np.interp(t, d, poly[:, 0]), np.interp(t, d, poly[:, 1])]

# ---------- 11. harmonic map of a disk with its boundary pinned to the pattern outline, then the 3D fit
def disk_loop(F, m, name):
    loops = boundary_loops(F, m)
    if len(loops) > 1: print(f"   note ({name}): extra boundary loops", [(len(l), np.round(V[l, :3].mean(0), 3).tolist()) for l in loops[1:6]])
    return np.array(loops[0])
def tri_area(U, T):
    a = U[T[:, 1]] - U[T[:, 0]]; c = U[T[:, 2]] - U[T[:, 0]]; return a[:, 0] * c[:, 1] - a[:, 1] * c[:, 0]
def untangle(U, T, pinned, iters=300):
    """Faces still turned over: move their free corners (and a ring round them) to the mean of their neighbours,
    a few steps at a time, until no face is turned (border corners stay put)."""
    n = len(U); E = np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]
    A = sp.coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(n, n)).tocsr()
    A.data[:] = 1; deg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
    sgn = np.sign(np.median(tri_area(U, T))); U = U.copy(); n0 = None
    for it in range(iters):
        bad = tri_area(U, T) * sgn <= 0
        if n0 is None: n0 = int(bad.sum())
        if not bad.any(): break
        mv = np.zeros(n, bool); mv[T[bad]] = True
        for _ in range(1 + min(it // 100, 2)): mv = mv | (A @ mv > 0)   # widen the ring if it does not settle
        mv &= ~pinned
        U[mv] = 0.5 * U[mv] + 0.5 * (A @ U)[mv] / deg[mv, None]
    ar_ = tri_area(U, T) * sgn; left = int((ar_ <= 0).sum())
    allp = pinned[T].all(1); scale_ = np.median(np.abs(ar_))
    print(f"   untangle: {n0} turned faces -> {left} (of them all-border {int((allp & (ar_ <= 0)).sum())}, "
          f"near zero area {int((np.abs(ar_) < 1e-3 * scale_).sum())}, border-touching {int((pinned[T].any(1) & (ar_ <= 0)).sum())})")
    return U
def fit3d(X, U, pinned, h, wrap=0.0, T=None):
    """UV as a smooth function of 3D position (Gaussian-weighted local linear fit, radius h); pinned points stay,
    the change ramps in over 2h from them. With the faces T: neighbours whose UV is far off what their 3D distance
    allows (the facing wall of a deep fold) are left out, and any update that would turn a face over is undone."""
    tree = cKDTree(X); out = U.copy(); n = len(X)
    if T is not None:
        el = np.linalg.norm(X[T[:, 1]] - X[T[:, 0]], axis=1); ul = np.linalg.norm(U[T[:, 1]] - U[T[:, 0]], axis=1)
        kuv = float(np.median(ul / (el + 1e-12)))
    for s0 in range(0, n, 4000):
        q = np.arange(s0, min(n, s0 + 4000))
        nb = tree.query_ball_point(X[q], 2.5 * h)
        for i, ids in zip(q, nb):
            ids = np.asarray(ids); D = X[ids] - X[i]; Ui = U[ids]
            ok_ = np.ones(len(ids), bool)
            if wrap: ok_ &= np.abs(Ui[:, 0] - U[i, 0]) < wrap / 2         # sleeve: not across the opened seam
            if T is not None: ok_ &= np.linalg.norm(Ui - U[i], axis=1) < 2.5 * kuv * np.linalg.norm(D, axis=1) + 1e-3 * kuv
            ids, D, Ui = ids[ok_], D[ok_], Ui[ok_]
            w = np.exp(-(D ** 2).sum(1) / (2 * h * h))
            A = np.c_[np.ones(len(ids)), D] * np.sqrt(w)[:, None]
            coef, *_ = np.linalg.lstsq(A, Ui * np.sqrt(w)[:, None], rcond=None)
            out[i] = coef[0]
    bd = cKDTree(X[pinned]).query(X)[0] if pinned.any() else np.full(n, 1e9)
    t = np.clip(bd / (2 * h), 0, 1)[:, None]; out = U + t * (out - U); out[pinned] = U[pinned]
    if T is not None:
        s0_ = np.sign(np.median(tri_area(U, T))); keep = np.zeros(n, bool)
        for it in range(30):
            bad = (tri_area(out, T) * s0_ <= 0) & (tri_area(U, T) * s0_ > 0)
            if not bad.any(): break
            vb = np.unique(T[bad]); keep[vb] = True
            out[vb] = U[vb] if it >= 20 else 0.5 * (out[vb] + U[vb])
        print(f"   3D fit: {int(keep.sum())} points held back to keep faces from turning over")
    k = 1536 / max(np.ptp(U[:, 0]), np.ptp(U[:, 1]), 1e-9)
    dv = np.linalg.norm(out - U, axis=1) * k
    print(f"   3D fit (h {h}): moved px median {np.median(dv):.2f}, p95 {np.percentile(dv, 95):.2f}")
    return out
UV_FIT = float(env("UV_FIT", "0.008"))
def harmonic(m, bidx, bxy, post=None):
    sub = F[m]; verts = np.unique(sub); idx = np.full(len(V), -1); idx[verts] = np.arange(len(verts))
    T = idx[sub]; X = V[verts, :3]; n0 = len(verts)
    # holes inside the panel (Tripo's small tunnels through the cloth): closed for the solve with a fan round a
    # virtual centre point, so their edges are held like the rest of the inside instead of floating free
    bset = set(np.asarray(bidx).tolist()); fans, cps_ = [], []
    for lp in boundary_loops(F, m):
        if len(lp) < 3 or len(bset.intersection(lp)) > len(lp) // 2: continue
        c_ = n0 + len(cps_); cps_.append(X[idx[lp]].mean(0)); li = idx[lp]
        fans.append(np.c_[np.roll(li, -1), li, np.full(len(li), c_)])
    Tr = T
    if fans: X = np.r_[X, np.array(cps_)]; T = np.r_[T, np.concatenate(fans)]
    n = len(X)
    Ee_ = np.unique(np.sort(np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]], 1), axis=0)
    Ec_ = np.unique(np.sort(np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]], 1), axis=0, return_counts=True)[1]
    print(f"   solve mesh: euler {len(np.unique(T)) - len(Ee_) + len(T)} (disk = 1), edges with >2 faces {int((Ec_ > 2).sum())}, "
          f"unused verts {n - len(np.unique(T))}")
    I, J, W_ = [], [], []
    if env("HARM_W", "mvc") == "mvc":
        # mean-value weights: always positive (a fold-free map on a convex outline), unlike clamped cotangents
        for k in range(3):
            i, j, o = T[:, k], T[:, (k + 1) % 3], T[:, (k + 2) % 3]
            a1, a2 = X[j] - X[i], X[o] - X[i]; la, lb = np.linalg.norm(a1, axis=1) + 1e-12, np.linalg.norm(a2, axis=1) + 1e-12
            th = np.arccos(np.clip((a1 * a2).sum(1) / (la * lb), -1, 1)); t2 = np.tan(th / 2)
            I += [i, i]; J += [j, o]; W_ += [t2 / la, t2 / lb]
    else:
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
    solve = spl.splu(Lap[fr][:, fr].tocsc()).solve; rhs = -Lap[fr][:, b] @ bxy
    U[fr, 0] = solve(rhs[:, 0]); U[fr, 1] = solve(rhs[:, 1])
    if post is not None: U = post(verts, X, T, U, isb, Lap)
    ar = tri_area(U, T); print(f"   before the 3D fit: {int(min((ar > 0).sum(), (ar < 0).sum()))} faces turned over")
    if env("FLIPDBG", ""):
        bad = (ar * np.sign(np.median(ar))) <= 0; c_ = X[T[bad]].mean(1)
        isbf = isb[T[bad]].any(1); print("     FLIPDBG on border", int(isbf.sum()), "of", int(bad.sum()))
        k_ = np.round(c_ / 0.03).astype(int); u_, n_ = np.unique(k_, axis=0, return_counts=True)
        for o_ in np.argsort(-n_)[:8]: print("     FLIPDBG", (u_[o_] * 0.03).round(2).tolist(), n_[o_])
    if UV_FIT > 0: U = fit3d(X, U, isb, UV_FIT, T=T)
    if env("UNTANGLE", "1") == "1":
        U2 = untangle(U, T, isb)
        if (tri_area(U2, T) * np.sign(np.median(tri_area(U2, T))) <= 0).sum() < (tri_area(U, T) * np.sign(np.median(tri_area(U, T))) <= 0).sum(): U = U2
        else: print("   untangle did not help; kept the fit")
    if fans: print(f"   {len(fans)} holes closed for the solve")
    U = U[:n0]; ar = tri_area(U, Tr)
    return verts, U, int(min((ar > 0).sum(), (ar < 0).sum()))
def runs_of(types, short=45, wild=None):
    """Cyclic runs of equal types -> (type, start, end) over edge indices; short runs squeezed between two runs of
    one type (or any run under 4 edges) take that type."""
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
            ln = ((b - a) % n) + 1; pt_, nt_ = r[k - 1][0], r[(k + 1) % k_][0]
            if k_ > 1 and (ln < 4 or (ln < short and pt_ == nt_) or t == wild):
                if t == wild and pt_ == wild: pt_ = nt_
                for e in range(a, a + ln): types[e % n] = pt_
                done = False; break
        if done: return r
    return split()
def edge_owner(m):
    """label of the face across each boundary edge of region m"""
    ek = {}
    pr = edge_faces(F)
    for x, y in np.r_[pr, pr[:, ::-1]]:
        if m[x] and not m[y]:
            fx = F[x]
            for e in ((fx[0], fx[1]), (fx[1], fx[2]), (fx[2], fx[0])):
                if e[0] in F[y] and e[1] in F[y]: ek[(min(e), max(e))] = lab[y]
    return ek
UVS = {}
def map_body(face_label, preset_png, mirror):
    """mirror False = seen from the front (image left = -X); True = seen from behind (image left = +X)."""
    m = lab == face_label; loop = disk_loop(F, m, "body"); ek = edge_owner(m)
    codes = {"neck": 0, "hem": 1, "arm+": 2, "arm-": 3, "seam": 4, "?": 5}
    name = {COL: "neck", HEM_F: "hem", HEM_B: "hem", SO[1]: "arm+", SO[-1]: "arm-", SI[1]: "arm+", SI[-1]: "arm-", FRONT: "seam", BACK: "seam"}
    def runs(loop):
        n = len(loop)
        tn = [name.get(ek.get((min(loop[i], loop[(i + 1) % n]), max(loop[i], loop[(i + 1) % n]))), "?") for i in range(n)]
        r = runs_of(np.array([codes[t] for t in tn]), wild=codes["?"]); ic = {v: k for k, v in codes.items()}
        r = [(ic[t], a, b) for t, a, b in r]; k = [t for t, _, _ in r].index("neck"); return r[k:] + r[:k]
    r = runs(loop)
    nl_ = len(loop); own = [ek.get((min(loop[i], loop[(i + 1) % nl_]), max(loop[i], loop[(i + 1) % nl_])), -1) for i in range(nl_)]
    print("   neighbour labels", dict(zip(*np.unique(own, return_counts=True))))
    for t, a, b in r:
        if t == "?": print("     ? run at", np.round(V[loop[a:b + 1], :3].mean(0), 3).tolist() if b >= a else "wrap")
    print("   runs", [(t, (b - a) % len(loop) + 1) for t, a, b in r])
    right_arm = "arm-" if mirror else "arm+"                       # pattern order NL -> NR -> AR: image-right raglan second
    if r[1][0] != right_arm: loop = loop[::-1].copy(); r = runs(loop)
    assert [t for t, _, _ in r] == ["neck", right_arm, "seam", "hem", "seam", "arm+" if mirror else "arm-"], f"body runs {[t for t, _, _ in r]}"
    segs, W, H = body_target(preset_png); n = len(loop)
    bidx, bxy = [], []
    for (t, a, b), sname in zip(r, ["NL-NR", "NR-AR", "AR-HR", "HR-HL", "HL-AL", "AL-NL"]):
        vs = [loop[(a + e) % n] for e in range(((b - a) % n) + 2)]
        xy = resample(segs[sname], arclen(V[vs, :3])); bidx += vs[:-1]; bxy.append(xy[:-1])
        print(f"     {sname}: {len(vs)} pts, {np.linalg.norm(np.diff(V[vs, :3], axis=0), axis=1).sum() * 1000:.0f} mm in 3D, "
              f"{np.linalg.norm(np.diff(segs[sname], axis=0), axis=1).sum():.0f} px on the pattern")
    verts, U, flips = harmonic(m, np.array(bidx), np.concatenate(bxy))
    UVS[face_label] = (verts, U / [W, H])
    print(f"   mapped {len(verts)} verts, flipped faces {flips}")
if env("LOOPDBG", ""):
    for L_ in (FRONT, BACK, SO[1], SO[-1]):
        m = lab == L_; ek = edge_owner(m); lps = boundary_loops(F, m)
        pr = edge_faces(F); pp = pr[m[pr[:, 0]] & m[pr[:, 1]]]
        idx = np.where(m)[0]; mm = np.full(len(F), -1); mm[idx] = np.arange(len(idx))
        nc, cl_ = csg.connected_components(sp.coo_matrix((np.ones(len(pp)), (mm[pp[:, 0]], mm[pp[:, 1]])), shape=(len(idx),) * 2), directed=False)
        sub_ = F[m]; Ec = np.unique(np.sort(np.r_[sub_[:, [0, 1]], sub_[:, [1, 2]], sub_[:, [2, 0]]], 1), axis=0)
        chi = len(np.unique(sub_)) - len(Ec) + len(sub_)
        print("LOOPDBG", L_, "components", sorted(np.bincount(cl_).tolist(), reverse=True)[:6], "euler", chi, "loops", len(lps), "genus", (2 - chi - len(lps)) / 2)
        for lp in lps[:8]:
            n_ = len(lp); own = [ek.get((min(lp[i], lp[(i + 1) % n_]), max(lp[i], lp[(i + 1) % n_])), -1) for i in range(n_)]
            print("   loop", n_, dict(zip(*np.unique(own, return_counts=True))), np.round(V[lp, :3].mean(0), 3).tolist())
print("front:"); map_body(FRONT, f"{preset}/front.png", mirror=False)
print("back:"); map_body(BACK, f"{preset}/back.png", mirror=True)

# ---------- 12. sleeves: a Coons patch from the pattern's edges. u = angle round the arm (0 / 1 on the opened underarm
# seam, seen from outside), s = up from the cuff. Underarm seam -> the pattern's side edges, cuff -> its hem row,
# raglan seams and neck edge -> its top edges, each top run matched point by point by length along the seam
def cotan_lap(m):
    sub = F[m]; verts = np.unique(sub); idx = np.full(len(V), -1); idx[verts] = np.arange(len(verts))
    T = idx[sub]; X = V[verts, :3]; n = len(verts); I, J, W_ = [], [], []
    for k in range(3):
        i, j, o = T[:, k], T[:, (k + 1) % 3], T[:, (k + 2) % 3]
        e1, e2 = X[i] - X[o], X[j] - X[o]
        w = np.maximum((e1 * e2).sum(1) / (np.linalg.norm(np.cross(e1, e2), axis=1) + 1e-20), 1e-3) / 2
        I += [i, j]; J += [j, i]; W_ += [w, w]
    Wm = sp.coo_matrix((np.concatenate(W_), (np.concatenate(I), np.concatenate(J))), shape=(n, n)).tocsr()
    return verts, (sp.diags(np.asarray(Wm.sum(1)).ravel()) - Wm).tocsr()
SLEEVE_PNG = {LS: f"{preset}/left_sleeve.png", RS: f"{preset}/right_sleeve.png"}
def arm_angle(sg, vs):
    info = seam_info[sg]; r = V[vs, :3] - info["ca"]
    return np.mod(np.arctan2(r @ info["n"], r @ info["d"]), 2 * np.pi), r @ info["ax"]
def seam_ends(sg):
    """phi for the copies / originals (0 or 2 pi) and the orientation u = phi / 2pi or 1 - phi / 2pi."""
    info = seam_info[sg]; so = SO[sg]
    cps = np.array(sorted(info["copies"])); ogs = np.array(sorted(info["originals"]))
    def side_phi(pts):
        fm = np.isin(lab, [so, SI[sg]]) & np.isin(F, pts).any(1); nb = np.setdiff1d(np.unique(F[fm]), np.r_[cps, ogs])
        ph, _ = arm_angle(sg, nb); return np.median(np.where(ph > np.pi, ph - 2 * np.pi, ph))
    cp_end = 0.0 if side_phi(cps) > 0 else 2 * np.pi
    vs = verts_of(F, lab == so); ph, _ = arm_angle(sg, vs)
    z_lo = V[vs[(ph > 0.2) & (ph < np.pi - 0.2)], 2].mean(); z_hi = V[vs[(ph > np.pi + 0.2) & (ph < 2 * np.pi - 0.2)], 2].mean()
    want_left_front = sg > 0                                    # +X seen from outside: image left = front (+Z)
    flip = (z_lo > z_hi) != want_left_front
    return cp_end, flip
def sleeve_u(sg, vs):
    info = seam_info[sg]; cp_end, flip = seam_ends(sg)
    ph, t = arm_angle(sg, vs)
    ph[np.isin(vs, list(info["copies"]))] = cp_end; ph[np.isin(vs, list(info["originals"]))] = 2 * np.pi - cp_end
    u = ph / (2 * np.pi); return (1 - u if flip else u), t
def map_sleeve(sg, png):
    so = SO[sg]; m = lab == so; info = seam_info[sg]
    loop = disk_loop(F, m, "sleeve"); ek = edge_owner(m); n = len(loop)
    cps = info["copies"]
    def types(loop):
        out = []
        for i in range(len(loop)):
            a, b = loop[i], loop[(i + 1) % len(loop)]; t = ek.get((min(a, b), max(a, b)))
            if t == FRONT: out.append(0)
            elif t == BACK: out.append(1)
            elif t == COL: out.append(2)
            elif t == SI[sg] and abs((V[a, :3] - info["cc"]) @ info["ax"]) < 0.05: out.append(3)
            elif t is None: out.append(4 if (a in cps or b in cps) else 5)
            else: out.append(6)
        return np.array(out)
    left_rag = 0 if sg > 0 else 1; right_rag = 1 - left_rag
    def longest(mask):
        """longest cyclic run of True edges -> (start, length)"""
        n_ = len(mask)
        if mask.all(): return 0, n_
        i0 = int(np.argmin(mask)); m2 = np.roll(mask, -i0); best = (0, 0); i = 0
        while i < n_:
            if m2[i]:
                j = i
                while j < n_ and m2[j]: j += 1
                if j - i > best[1]: best = ((i + i0) % n_, j - i)
                i = j
            else: i += 1
        return best
    def runs(loop):
        """The two opened seam sides split the loop into the cuff arc and the top arc (raglan, neck, raglan). The top
        is split at the neck; each side takes the body label most of its edges have (bits of other labels near the
        underarm count as raglan)."""
        n_ = len(loop); ty = types(loop)
        if env("RUNDBG", ""):
            ch = np.r_[0, np.where(np.diff(ty) != 0)[0] + 1]; print("     RUNDBG", [(int(ty[c]), int(l)) for c, l in zip(ch, np.diff(np.r_[ch, n_]))])
        s4, l4 = longest(ty == 4); s5, l5 = longest(ty == 5)
        arcA = [(s4 + l4 + e) % n_ for e in range((s5 - (s4 + l4)) % n_)]
        arcB = [(s5 + l5 + e) % n_ for e in range((s4 - (s5 + l5)) % n_)]
        top_is_A = (ty[arcA] == 2).sum() > (ty[arcB] == 2).sum()
        top_e, cuff_e = (arcA, arcB) if top_is_A else (arcB, arcA)
        left_seam = [loop[(s4 + e) % n_] for e in range(l4 + 1)] if top_is_A else [loop[(s5 + e) % n_] for e in range(l5 + 1)]
        right_seam = [loop[(s5 + e) % n_] for e in range(l5 + 1)] if top_is_A else [loop[(s4 + e) % n_] for e in range(l4 + 1)]
        top_e = np.array(top_e); isneck = ty[top_e] == 2
        nk = np.where(isneck)[0]; segs_ = np.split(nk, np.where(np.diff(nk) > 1)[0] + 1); nk = max(segs_, key=len)
        p1 = top_e[:nk[0]]; pn = top_e[nk[0]:nk[-1] + 1]; p2 = top_e[nk[-1] + 1:]
        lab1 = np.bincount(ty[p1][np.isin(ty[p1], [0, 1])], minlength=2).argmax()
        print("   runs: cuff", len(cuff_e), "(cuff edges", int((ty[cuff_e] == 3).sum()), ") seams", l4, l5, "top", len(p1), len(pn), len(p2),
              "top labels", dict(zip(*np.unique(ty[top_e], return_counts=True))))
        return np.array(cuff_e), p1, pn, p2, lab1, left_seam, right_seam
    cuff_e, p1, pn, p2, lab1, lseam, rseam = runs(loop)
    if lab1 != left_rag: loop = loop[::-1].copy(); cuff_e, p1, pn, p2, lab1, lseam, rseam = runs(loop)
    n = len(loop)
    assert lab1 == left_rag and len(pn) > 20, "sleeve top"
    segs, W, H, im = sleeve_target(png)
    def curve_param(vs, C):
        """position along the smooth 3D seam curve C of each point (by its nearest point), as a 0..1 share between
        the run's two ends, kept increasing: a ragged border still lands in order along the pattern edge"""
        seg_len = np.linalg.norm(np.diff(C, axis=0), axis=1); cum = np.r_[0, np.cumsum(seg_len)]
        A = C[:-1]; D = C[1:] - A; L2 = (D ** 2).sum(1) + 1e-20; Q = V[vs, :3]
        t = np.clip(((Q[:, None, :] - A[None]) * D[None]).sum(2) / L2[None], 0, 1)
        d2 = ((Q[:, None, :] - (A[None] + t[:, :, None] * D[None])) ** 2).sum(2); k = d2.argmin(1)
        pos = cum[k] + t[np.arange(len(vs)), k] * seg_len[k]
        if pos[-1] < pos[0]: pos = -pos
        pos = np.maximum.accumulate(pos); return (pos - pos[0]) / max(pos[-1] - pos[0], 1e-9)
    def neck_param(vs):
        th, _ = th_h(V[vs, :3]); th = np.unwrap(th)
        if th[-1] < th[0]: th = -th
        th = np.maximum.accumulate(th); return (th - th[0]) / max(th[-1] - th[0], 1e-9)
    front_half = {0: 1, 1: -1}                                   # body label of the raglan run -> half for seams3d
    bidx, bxy = [], []
    for edges_, sname, kind in ((p1, "CL-P1", left_rag), (pn, "P1-P2", 2), (p2, "P2-CR", right_rag)):
        vs = [loop[e] for e in edges_] + [loop[(edges_[-1] + 1) % n]]
        tpar = neck_param(np.array(vs)) if kind == 2 else curve_param(np.array(vs), seams3d[(front_half[kind], sg)])
        xy = resample(segs[sname], tpar); bidx += vs[:-1]; bxy.append(xy[:-1])
        print(f"     {sname}: {len(vs)} pts, {np.linalg.norm(np.diff(V[vs, :3], axis=0), axis=1).sum() * 1000:.0f} mm along the border "
              f"(smooth seam {'neck' if kind == 2 else 'raglan'}), {np.linalg.norm(np.diff(segs[sname], axis=0), axis=1).sum():.0f} px on the pattern")
    # right seam (top -> cuff), cuff, left seam (cuff -> top), each by length along it
    rest = [(loop[(edges_[-1] + 1) % n], None) for edges_ in [p2]]
    k0 = (p2[-1] + 1) % n                                       # loop index where the right seam starts
    tail = [(k0 + e) % n for e in range((p1[0] - k0) % n + 1)]  # loop indices: right seam, cuff, left seam
    tail_v = np.array([loop[i] for i in tail])
    rs_n, cf_n = len(rseam), len(cuff_e)
    parts = ((tail_v[:rs_n], "CR-HR"), (tail_v[rs_n - 1:rs_n + cf_n], "HR-HL"), (tail_v[rs_n + cf_n - 1:], "HL-CL"))
    for vs, sname in parts:
        xy = resample(segs[sname], arclen(V[vs, :3])); bidx += list(vs[:-1]); bxy.append(xy[:-1])
        print(f"     {sname}: {len(vs)} pts, {np.linalg.norm(np.diff(V[vs, :3], axis=0), axis=1).sum() * 1000:.0f} mm, "
              f"{np.linalg.norm(np.diff(segs[sname], axis=0), axis=1).sum():.0f} px on the pattern")
    assert len(bidx) == n, f"boundary {len(bidx)} of {n}"
    # Coons patch, sewn like the pattern (as the crew-neck tee): u across (0 on the left side edge, 1 on the right),
    # s up from the cuff. Edges: B(u) = hem row, T(u) = top outline CL -> P1 -> P2 -> CR, L(s) / R(s) = side edges.
    top_poly = np.r_[segs["CL-P1"], segs["P1-P2"][1:], segs["P2-CR"][1:]]
    hem_poly = segs["HR-HL"][::-1]; left_poly = segs["HL-CL"]; right_poly = segs["CR-HR"][::-1]   # all cuff -> top / left -> right
    def at(poly, f):
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(poly, axis=0), axis=1))]; d /= d[-1]
        return np.c_[np.interp(f, d, poly[:, 0]), np.interp(f, d, poly[:, 1])]
    def tau(poly, P):                      # arc-length share of the nearest point on poly
        d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(poly, axis=0), axis=1))]; d /= d[-1]
        j = cKDTree(poly).query(P)[1]; return d[j]
    bidx_a = np.array(bidx); bxy_a = np.concatenate(bxy)
    top_v = np.array([loop[e] for e in np.r_[p1, pn, p2]]); cuff_v = tail_v[rs_n - 1:rs_n + cf_n]
    lseam_v = tail_v[rs_n + cf_n - 1:]; rseam_v = tail_v[:rs_n]
    def coons(verts, X, T, U0, isb, Lap):
        idx = np.full(len(V), -1); idx[verts] = np.arange(len(verts)); nv = len(X)
        pos = {int(v): xy for v, xy in zip(bidx_a, bxy_a)}
        ub = np.full(nv, np.nan)
        ub[idx[top_v]] = tau(top_poly, np.array([pos[int(v)] for v in top_v]))
        ub[idx[cuff_v]] = 1 - arclen(V[cuff_v, :3])                 # cuff runs HR -> HL
        ub[idx[lseam_v]] = 0.0; ub[idx[rseam_v]] = 1.0
        b = np.where(isb)[0]; fr = np.where(~isb)[0]
        miss = np.isnan(ub[b])
        if miss.any():
            have = b[~miss]; ub[b[miss]] = ub[have[cKDTree(X[have]).query(X[b[miss]])[1]]]; print(f"   {int(miss.sum())} border points without u")
        u = ub.copy(); u[fr] = spl.splu(Lap[fr][:, fr].tocsc()).solve(-Lap[fr][:, b] @ ub[b])
        # geodesic distances (edge graph) to the cuff and to the top edge
        E = np.unique(np.sort(np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]], 1), axis=0)
        wl = np.linalg.norm(X[E[:, 0]] - X[E[:, 1]], axis=1) + 1e-12
        G = sp.coo_matrix((np.r_[wl, wl], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(nv, nv)).tocsr()
        g_c = csg.dijkstra(G, indices=idx[cuff_v], min_only=True); g_t = csg.dijkstra(G, indices=idx[top_v], min_only=True)
        Lr = g_c + g_t; q = np.clip(g_c / np.maximum(Lr, 1e-9), 0, 1)
        # the edge-graph distances zig-zag; a few smoothing sweeps (cuff 0 and top 1 held) take the waves out
        Wm_ = sp.diags(Lap.diagonal()) - Lap; deg_ = np.asarray(Wm_.sum(1)).ravel() + 1e-20
        held = np.zeros(nv, bool); held[idx[top_v]] = True; held[idx[cuff_v]] = True
        def smooth_(f, it):
            f = f.copy()
            for _ in range(it): g_ = (Wm_ @ f) / deg_; f[~held] = g_[~held]
            return f
        NS = int(env("SLEEVE_SMOOTH", "60")); q = np.clip(smooth_(q, NS), 0, 1)
        Bu, Tu = at(hem_poly, u), at(top_poly, u); Pp = np.maximum(np.linalg.norm(Tu - Bu, axis=1), 1)
        sc = float(np.median(Pp / np.maximum(Lr, 1e-6))); amax = float(env("SLEEVE_AMAX", "1.6"))
        a_ = np.clip(sc * Lr / Pp, 0.3, amax)
        held_a = held; held = np.zeros(nv, bool); a_ = smooth_(a_, NS); held = held_a
        # s(0) = 0 with slope a and no bend (the pattern's px/m right at the cuff, so stripes run parallel to it),
        # s(1) = 1 with slope 1: s' = 1 + (a - 1)(1 - 9q^2 + 8q^3) never drops below 1 - 0.69 (a - 1), so the cap
        # by the neck is never squeezed into the pattern's edge
        sv = np.clip(q + (a_ - 1) * (q - 3 * q ** 3 + 2 * q ** 4), 0, 1)
        Ls, Rs = at(left_poly, sv), at(right_poly, sv)
        C00, C10, C01, C11 = hem_poly[0], hem_poly[-1], top_poly[0], top_poly[-1]
        uu, ss = u[:, None], sv[:, None]
        Uc = (1 - ss) * Bu + ss * Tu + (1 - uu) * Ls + uu * Rs - ((1 - uu) * (1 - ss) * C00 + uu * (1 - ss) * C10 + (1 - uu) * ss * C01 + uu * ss * C11)
        # the cap: the top edge (both raglans and the neck) closes round it on three sides, so distance-to-the-top
        # flattens there; the Coons map hands over to the plain fold-free harmonic map (U0) going up from the cuff
        q0_, q1_ = float(env("SLEEVE_BLEND0", "0.12")), float(env("SLEEVE_BLEND1", "0.45"))
        t_ = np.clip((q - q0_) / (q1_ - q0_), 0, 1); wc = 1 - t_ * t_ * (3 - 2 * t_)
        Uc = wc[:, None] * Uc + (1 - wc[:, None]) * U0
        tc = np.zeros(nv, bool); tc[idx[top_v]] = True; tc[idx[cuff_v]] = True
        Uc[tc] = U0[tc]                                   # top and cuff stay where the border match put them;
        # the underarm seam sides follow the same height-from-the-cuff rule as the inside (by s along the side edges)
        near_ = (g_c < 0.04) & (g_c > 0.003) & np.isfinite(g_c) & ~isb[:nv]
        dev = Uc[near_, 1] - (hem_poly[:, 1].mean() - sc * g_c[near_])
        print(f"   cuff check: pattern height vs {sc:.0f} px/m x distance from the cuff, within 4 cm: median offset {np.median(dev):.1f} px, "
              f"spread (p5..p95) {np.percentile(dev, 5):.1f}..{np.percentile(dev, 95):.1f} px; by u quarter "
              + " ".join(f"{np.median(dev[(u[near_] >= k / 4) & (u[near_] < (k + 1) / 4)]):.1f}" for k in range(4)))
        ar = tri_area(Uc, T); nflip = int(min((ar > 0).sum(), (ar < 0).sum()))
        print(f"   Coons sleeve: {sc:.0f} px/m from the cuff, capped {100 * np.mean(sc * Lr / Pp > amax):.0f}%, turned faces {nflip}")
        if env("SLEEVE_COONS", "1") != "1": return U0
        return Uc
    verts, U, flips = harmonic(m, bidx_a, bxy_a, post=coons)
    UVS[so] = (verts, U / [W, H])
    print(f"   mapped {len(verts)} verts, flipped faces {flips}")
for sg in (LS, RS):
    print("sleeve", "+X" if sg > 0 else "-X"); map_sleeve(sg, SLEEVE_PNG[sg])

# ---------- 13. lining, hem band and sleeve lining take the UV of the nearest outside point (same side of the seam)
def near_uv(src_v, src_uv, q, k=6):
    d, i = cKDTree(V[src_v, :3]).query(q, k=k); w = 1 / (d + 1e-5); w /= w.sum(1, keepdims=True)
    return (src_uv[i] * w[:, :, None]).sum(1)
for dst, src_l in ((FRONT_IN, FRONT), (BACK_IN, BACK)):
    dv = verts_of(F, lab == dst); sv_, suv = UVS[src_l]; UVS[dst] = (dv, near_uv(sv_, suv, V[dv, :3]))
# hem band: mirrored at the hem line, as the cloth folds there (a point d below the line takes the UV found d above it)
for hl, src_l in ((HEM_F, FRONT), (HEM_B, BACK)):
    dv = verts_of(F, lab == hl); sv_, suv = UVS[src_l]
    q = V[dv, :3].copy(); c_ = fourier(tang(q), HEM_K) @ hem_coef[True]; q[:, 1] = c_ + np.abs(c_ - q[:, 1])
    UVS[hl] = (dv, near_uv(sv_, suv, q))
# sleeve lining: each lining point copies the outside on its own side of the opened underarm seam. The side comes
# from the cloth itself (flooded out from the two cut edges without crossing the cut), not from the angle round the
# arm, so a lining face never takes u from both ends of the pattern; the cut points are pinned to the seam's u.
LIN_PIN = {}
def side_flood(m, A0, B0):
    """faces of m -> True (side of the vertex set A0) / False (side of B0): multi-source BFS on the face graph"""
    fi = np.where(m)[0]; FG_ = face_graph(F)[fi][:, fi]
    src_a = np.isin(F[fi], list(A0)).any(1); src_b = np.isin(F[fi], list(B0)).any(1)
    da = csg.dijkstra(FG_, unweighted=True, indices=np.where(src_a)[0], min_only=True)
    db = csg.dijkstra(FG_, unweighted=True, indices=np.where(src_b)[0], min_only=True)
    return fi, da <= db
for sg in (LS, RS):
    info = seam_info[sg]; cps, ogs = info["copies"], info["originals"]
    sv_, suv = UVS[SO[sg]]
    u_cp = float(np.median(suv[np.isin(sv_, list(cps)), 0])); u_og = float(np.median(suv[np.isin(sv_, list(ogs)), 0]))
    hs = (suv[:, 0] < 0.5) == (u_cp < 0.5)                       # outside points on the copies' side
    fi, sideA = side_flood(lab == SI[sg], cps, ogs)
    dv = verts_of(F, lab == SI[sg]); pos_ = np.searchsorted(dv, F[fi])
    votes = np.zeros(len(dv)); np.add.at(votes, pos_.ravel(), np.repeat(np.where(sideA, 1.0, -1.0), 3))
    hd = votes > 0
    hd[np.isin(dv, list(cps))] = True; hd[np.isin(dv, list(ogs))] = False
    out_ = np.zeros((len(dv), 2))
    for side_ in (True, False):
        out_[hd == side_] = near_uv(sv_[hs == side_], suv[hs == side_], V[dv[hd == side_], :3])
    pin_ = np.isin(dv, list(cps)) | np.isin(dv, list(ogs))
    out_[np.isin(dv, list(cps)), 0] = u_cp; out_[np.isin(dv, list(ogs)), 0] = u_og
    UVS[SI[sg]] = (dv, out_); LIN_PIN[SI[sg]] = pin_
    print(f"   sleeve lining {'+' if sg > 0 else '-'}X: {int(hd.sum())} / {int((~hd).sum())} points by side, {int(pin_.sum())} seam points pinned (u {u_cp:.3f} / {u_og:.3f})")
if UV_FIT > 0:
    for L_ in INSIDE + [HEM_F, HEM_B]:
        dv, uv_ = UVS[L_]
        pin_ = LIN_PIN.get(L_, np.zeros(len(dv), bool))
        UVS[L_] = (dv, fit3d(V[dv, :3], uv_, pin_, UV_FIT, wrap=0.8 if L_ in (SI[1], SI[-1]) else 0.0))
# collar: u round the neck (seam at the back centre), v from the top edge down
cv = verts_of(F, lab == COL); c0 = V[cv, :3].mean(0)
cuv = np.c_[0.5 + np.arctan2(V[cv, 0] - c0[0], V[cv, 2] - c0[2]) / (2 * np.pi), 0.0 * cv]
yy = V[cv, 1]; cuv[:, 1] = 1 - (yy - yy.min()) / (yy.max() - yy.min()); UVS[COL] = (cv, cuv)

# ---------- 13b. last guards. (1) sleeve lining faces must not span the opened seam: a corner that ended up at the
# far end of the pattern is put at the near end. (2) every UV sits at least UV_INSET px inside its piece's alpha: a
# point that still lands outside (in a deep fold) moves to the nearest such pixel, so no seam ever shows background.
from scipy.ndimage import distance_transform_edt
PNG_OF = {FRONT: "front", FRONT_IN: "front", HEM_F: "front", BACK: "back", BACK_IN: "back", HEM_B: "back",
          SO[LS]: "left_sleeve", SI[LS]: "left_sleeve", SO[RS]: "right_sleeve", SI[RS]: "right_sleeve"}
_snap = {}
for L_, pn in PNG_OF.items():
    if pn not in _snap:
        im_ = np.array(Image.open(f"{preset}/{pn}.png").convert("RGBA"))[:, :, 3] > 128
        ok_ = distance_transform_edt(np.pad(im_, 1))[1:-1, 1:-1] >= max(INSET - 1.5, 1.0)   # pixel test: 2 px clear
        _, (iy, ix) = distance_transform_edt(~ok_, return_indices=True); _snap[pn] = (ok_, iy, ix)
    ok_, iy, ix = _snap[pn]; H_, W_ = ok_.shape
    dv, uv_ = UVS[L_]; px = np.clip(uv_[:, 0] * W_, 0, W_ - 1).astype(int); py = np.clip(uv_[:, 1] * H_, 0, H_ - 1).astype(int)
    bad = ~ok_[py, px]
    if bad.any():
        uv_ = uv_.copy(); uv_[bad, 0] = (ix[py[bad], px[bad]] + 0.5) / W_; uv_[bad, 1] = (iy[py[bad], px[bad]] + 0.5) / H_
        UVS[L_] = (dv, uv_)
    print(f"   {pn} label {L_}: {int(bad.sum())} points pulled inside the alpha")

for sg in (1, -1):
    L_ = SI[sg]; dv, uv_ = UVS[L_]; uv_ = uv_.copy(); sub = np.searchsorted(dv, F[lab == L_]); nfix_ = 0
    sv_, suv = UVS[SO[sg]]; sh = np.isin(dv, sv_)                 # points shared with the outside take its UV
    uv_[sh] = suv[np.searchsorted(sv_, dv[sh])]
    for _ in range(4):
        su = uv_[sub, 0]; bad = np.where(np.ptp(su, axis=1) > 0.5)[0]
        if not len(bad): break
        for f_ in bad:
            vs_ = sub[f_]; lk = sh[vs_]; ref = uv_[vs_[lk], 0].mean() if lk.any() else np.median(uv_[vs_, 0])
            mv_ = (~lk) & (np.abs(uv_[vs_, 0] - ref) > 0.5); uv_[vs_[mv_], 0] = ref; nfix_ += int(mv_.sum())
    UVS[L_] = (dv, uv_); print(f"   sleeve lining: {nfix_} corners moved off the far side of the seam")

# ---------- 14. write one mesh per layout part (metres, Y up, front +Z, 0.75 m tall, centred)
groups = {"front_body": [FRONT_IN, HEM_F, FRONT], "back_body": [BACK_IN, HEM_B, BACK],      # outside last: it wins on shared points
          "left_sleeve": [SI[LS], SO[LS]], "right_sleeve": [SI[RS], SO[RS]], "collar": [COL]}
vn_all = vert_normals(V, F)
y0 = V[:, 1].min(); SCALE = 0.75 / (V[:, 1].max() - y0)
cx = (V[:, 0].max() + V[:, 0].min()) / 2; czz = (V[:, 2].max() + V[:, 2].min()) / 2
ins_all = np.zeros(len(V), bool)
for L_ in INSIDE: ins_all[verts_of(F, lab == L_)] = True
for L_ in OUTSIDE + [HEM_F, HEM_B, COL]: ins_all[verts_of(F, lab == L_)] = False
meshes, materials = [], []; nf_tot = 0
for k, (name, labs) in enumerate(groups.items()):
    fm = np.isin(lab, labs); sub = F[fm]
    vs, inv = np.unique(sub, return_inverse=True); idx = inv.reshape(-1, 3)
    pos = (V[vs, :3] - [cx, y0, czz]) * SCALE; nrm = vn_all[vs]
    uv = np.full((len(vs), 2), np.nan); where = np.full(len(V), -1); where[vs] = np.arange(len(vs))
    for L_ in labs:
        lv, luv = UVS[L_]; ok_ = where[lv] >= 0; uv[where[lv[ok_]]] = luv[ok_]
    bad = int(np.isnan(uv[:, 0]).sum()); uv = np.nan_to_num(uv, nan=0.5)
    inside = ins_all[vs].astype(np.float32)
    if name == "collar":                                   # faces across the back seam: lift their low u by 1
        fu = uv[idx, 0]; wrap = (fu.max(1) - fu.min(1)) > 0.5
        for f_ in np.where(wrap)[0]:
            for c in range(3):
                if uv[idx[f_, c], 0] < 0.5:
                    uv = np.r_[uv, (uv[idx[f_, c]] + [1, 0])[None]]; pos = np.r_[pos, pos[idx[f_, c]][None]]
                    nrm = np.r_[nrm, nrm[idx[f_, c]][None]]; inside = np.r_[inside, np.float32(0)]; idx[f_, c] = len(uv) - 1
    print(f"{name:13s} verts {len(pos):6d} faces {len(idx):6d}  uv missing {bad}  inside {int(inside.sum())}")
    nf_tot += len(idx)
    meshes.append(dict(name=name, pos=pos, nrm=nrm, uv=uv, idx=idx, material=k, inside=inside))
    materials.append({"name": name, "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 0.85}})
extras = {"shuzee": {"garment": "raglan T-shirt", "layout": "Men R-Neck Cupsleeve Raglan T-shirt",
          "parts": {"front_body": "Front body", "back_body": "Back body", "left_sleeve": "Left sleeve (layout's Left sleeve piece; on the -X arm, where its long back raglan fits)",
                    "right_sleeve": "Right sleeve (layout's Right sleeve piece; on the +X arm)", "collar": "trim"},
          "uv": "UV (0,0) = top-left of the part's canvas (flipY false). Each panel's edges are pinned to the layout's pattern piece; the inside takes the same design.",
          "units": "metres, Y up, front faces +Z"}}
glb.write(out, meshes, materials, extras=extras)
print(f"wrote {out}: {nf_tot} faces, {os.path.getsize(out) / 1e6:.1f} MB")
