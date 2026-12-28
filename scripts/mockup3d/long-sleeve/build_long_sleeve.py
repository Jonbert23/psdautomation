"""Tripo long-sleeve round-neck jersey -> app-ready GLB whose UVs follow the "Women V-Neck Long Sleeve" layout.

usage: build_long_sleeve.py <decoded dir> <preset dir> <out.glb>

Tripo split this model into 19 parts (image-to-model, parts on). After the shared tee loader turns it so the front
faces +Z, they are:
   1 back outside      12 back lining      2 front outside    13 front lining
   5 side panel +X (both walls)            4 side panel -X (both walls, plus a strip of the back hem band)
   3 sleeve +X outside 14 sleeve +X lining  7 underarm of the +X sleeve (both walls)    9 cuff +X
   0 sleeve -X (both walls)                10 cuff -X
   6 collar rib (both walls)
   8 11 16 front hem band pieces, 15 17 18 back / side hem band pieces
The owner left the side panels out of the layout, so they join the front panel; the front/back split runs on the
panel/back stitch line, the one nearest the true side (see README). The pattern's V neck takes the round neck.
The rest follows the crew-neck tee pipeline (../tee/build_tee.py), whose helpers are copied here.
"""
import sys, os, numpy as np, scipy.sparse as sp, scipy.sparse.linalg as spl, scipy.sparse.csgraph as csg
from scipy.spatial import cKDTree
from skimage import measure
from PIL import Image
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tee"))
import glb
from load import part
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import uvsolve

wdir, preset, out = sys.argv[1:4]
env = lambda k, d: os.environ.get(k, d)
COL, LS, RS = 4, 1, 2
FRONT, BACK, FRONT_IN, BACK_IN = 10, 11, 12, 13
SL_OUT = {LS: 20, RS: 21}; SL_IN = {LS: 22, RS: 23}; HEM_F, HEM_B = 30, 31
RAW_SLEEVE = {LS: [3, 14, 7, 9], RS: [0, 10]}; RAW_CUFF = {LS: 9, RS: 10}; RAW_COLLAR = 6
RAW_BACK_OUT = [1, 17]

# ---------- 1. one closed shell
Ps, Ns, Fs, Ls = [], [], [], []; base = 0
for i in range(19):
    P, N, I = part(wdir, i); Ps.append(P); Ns.append(N); Fs.append(I + base); Ls.append(np.full(len(I), i)); base += len(P)
P = np.concatenate(Ps); N = np.concatenate(Ns); F = np.concatenate(Fs); raw = np.concatenate(Ls)
pairs = cKDTree(P).query_pairs(1e-4, output_type="ndarray")
_, cl = csg.connected_components(sp.coo_matrix((np.ones(len(pairs)), (pairs[:, 0], pairs[:, 1])), shape=(len(P),) * 2), directed=False)
first = np.zeros(cl.max() + 1, np.int64); first[cl[::-1]] = np.arange(len(P))[::-1]
V = np.c_[P[first], N[first]]; F = cl[F]
good = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, raw = F[good], raw[good]
print("welded", len(V), "verts", len(F), "faces")

def edge_faces(F):
    E = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]; fi = np.tile(np.arange(len(F)), 3)
    s = np.sort(E, 1); o = np.lexsort((s[:, 1], s[:, 0])); s, fi = s[o], fi[o]
    same = (s[1:] == s[:-1]).all(1); return np.c_[fi[:-1][same], fi[1:][same]]
def border_types(m, loop):
    pairs = edge_faces(F); ek = {}
    for a, b in pairs:
        for x, y in ((a, b), (b, a)):
            if m[x] and not m[y]:
                for e in ((F[x, 0], F[x, 1]), (F[x, 1], F[x, 2]), (F[x, 2], F[x, 0])):
                    if set(e) <= set(F[y]): ek[(min(e), max(e))] = lab[y]
    return ek
def face_normals(V, F):
    fn = np.cross(V[F[:, 1], :3] - V[F[:, 0], :3], V[F[:, 2], :3] - V[F[:, 0], :3])
    return fn / (np.linalg.norm(fn, axis=1, keepdims=True) + 1e-20)
def edge_graph(V, F, m):
    sub = F[m]; E = np.unique(np.sort(np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]], 1), axis=0)
    w = np.linalg.norm(V[E[:, 0], :3] - V[E[:, 1], :3], axis=1) + 1e-12
    return sp.coo_matrix((np.r_[w, w], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),) * 2).tocsr()
def geodesic(V, F, m, seeds): return csg.dijkstra(edge_graph(V, F, m), indices=seeds, min_only=True)
def verts_of(F, m): return np.unique(F[m])
def shared(F, lab, A, B): return np.intersect1d(verts_of(F, np.isin(lab, A)), verts_of(F, np.isin(lab, B)))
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
def fill_holes(lab, L, cap=3000):
    """Faces of other labels completely enclosed by region L (a small piece of the rest of the shell that touches only
    L) join L, so L has no holes"""
    m = lab == L; pr = edge_faces(F); pc = pr[~m[pr[:, 0]] & ~m[pr[:, 1]]]
    nc, cl = csg.connected_components(sp.coo_matrix((np.ones(len(pc)), (pc[:, 0], pc[:, 1])), shape=(len(F),) * 2), directed=False)
    sz = np.bincount(cl[~m], minlength=nc); small = (sz > 0) & (sz < cap)
    pa = pr[m[pr[:, 0]] ^ m[pr[:, 1]]]; nb = np.where(m[pa[:, 0]], pa[:, 1], pa[:, 0])
    touch = np.zeros(nc, bool); touch[cl[nb]] = True; small &= touch
    fill = ~m & small[cl]; lab = lab.copy(); lab[fill] = L
    if fill.any(): print(f"   label {L}: filled {int(fill.sum())} enclosed faces in {int(small.sum())} holes")
    return lab
def islands(F, lab, labels, limit=400, rounds=6):
    """Small connected patches (< limit faces) of the given labels take the label most of their neighbours have."""
    pr = edge_faces(F); fixed = 0
    for _ in range(rounds):
        same = lab[pr[:, 0]] == lab[pr[:, 1]]; ps = pr[same]
        G = sp.coo_matrix((np.ones(len(ps)), (ps[:, 0], ps[:, 1])), shape=(len(F), len(F)))
        _, cid = csg.connected_components(G, directed=False)
        size = np.bincount(cid); small = size[cid] < limit
        cand = np.unique(cid[small & np.isin(lab, labels)])
        if not len(cand): break
        dp = pr[~same]; changed = 0
        for c_ in cand:
            m_ = cid == c_
            nb = np.r_[lab[dp[m_[dp[:, 0]], 1]], lab[dp[m_[dp[:, 1]], 0]]]
            nb = nb[np.isin(nb, labels)]
            if len(nb): lab[m_] = np.bincount(nb).argmax(); changed += int(m_.sum())
        fixed += changed
        if not changed: break
    return lab, fixed

# ---------- 2. sleeve skeletons: centres of rings at even distance (along the cloth) from the cuff
def skeleton(parts, cuff):
    m = np.isin(raw, parts); sv = verts_of(F, m); border = np.intersect1d(sv, verts_of(F, ~m))
    g = geodesic(V, F, m, verts_of(F, raw == cuff)); gd = g[sv]; bdist = g[border].min(); pts = []
    for k in range(int(gd.max() / 0.01)):
        ring = sv[(gd >= k * 0.01) & (gd < (k + 1) * 0.01)]
        if (k + 1) * 0.01 > bdist - 0.01: break
        if len(ring) >= 30: pts.append(V[ring, :3].mean(0))
    pts = np.array(pts); ker = np.ones(5) / 5
    pts = np.c_[[np.convolve(np.pad(pts[:, i], 2, mode="edge"), ker, mode="valid") for i in range(3)]].T
    t = pts[-1] - pts[-6]; t /= np.linalg.norm(t)
    pts = np.r_[pts, pts[-1] + np.outer(np.arange(1, 26) * 0.01, t)]        # straight on through the cap
    dense = np.concatenate([np.linspace(pts[i], pts[i + 1], 10, endpoint=False) for i in range(len(pts) - 1)] + [pts[-1:]])
    return dense
SKEL = {s: skeleton(RAW_SLEEVE[s], RAW_CUFF[s]) for s in (LS, RS)}
for s in (LS, RS): print(f"sleeve {s} skeleton {SKEL[s][0].round(3)} -> {SKEL[s][-1].round(3)}")

# ---------- 3. which side of the cloth: the outside faces away from the torso axis / the sleeve's skeleton / the neck
# axis; the vote is smoothed over the surface (single faces in creases follow their neighbourhood) and small islands
# take their neighbours' side
cz = V[F, :3].mean(1); fn = face_normals(V, F)
ybot = V[:, 1].min(); zc = float(np.median(V[:, 2]))
r = cz - np.c_[np.zeros(len(F)), np.clip(cz[:, 1], ybot, 0.25), np.full(len(F), zc)]
cm = raw == RAW_COLLAR; r[cm] = np.c_[cz[cm, 0], np.zeros(cm.sum()), cz[cm, 2] - zc]
vote = np.sign((fn * r).sum(1))
for s in (LS, RS):
    m = np.isin(raw, RAW_SLEEVE[s]); _, j = cKDTree(SKEL[s]).query(cz[m])
    vote[m] = np.sign((fn[m] * (cz[m] - SKEL[s][j])).sum(1))
# second opinion, from the cloth itself: every point has a partner on the other wall just behind it (opposite normal,
# within 1.5 cm, behind the point so a touching sleeve doesn't count); the outside wall is the one further from the
# axis. It wins where it exists (it settles the underarm crease, where normals mislead)
Pv = V[:, :3]; Nv = V[:, 3:6] / (np.linalg.norm(V[:, 3:6], axis=1, keepdims=True) + 1e-20)
dd, nn = cKDTree(Pv).query(Pv, k=64, distance_upper_bound=0.015); okk = np.isfinite(dd); nn = np.where(okk, nn, 0)
opp = okk & ((Nv[nn] * Nv[:, None]).sum(2) < -0.5) & (((Pv[nn] - Pv[:, None]) * Nv[:, None]).sum(2) < -0.0005)
fst = np.where(opp.any(1), opp.argmax(1), -1); partner = nn[np.arange(len(Pv)), np.maximum(fst, 0)]
vraw = np.zeros(len(Pv), int); vraw[F.ravel()] = np.repeat(raw, 3)
def dist_axis(Q):
    r_ = np.hypot(Q[:, 0], Q[:, 2] - zc)
    for s in (LS, RS):
        m = np.isin(vraw, RAW_SLEEVE[s]); r_[m] = cKDTree(SKEL[s]).query(Q[m])[0]
    return r_
pvote = np.where(fst >= 0, np.sign(dist_axis(Pv) - dist_axis(Pv[partner])), 0)
vote = 0.5 * vote + pvote[F].sum(1) / 3
pr = edge_faces(F)
Gf = sp.coo_matrix((np.ones(2 * len(pr)), (np.r_[pr[:, 0], pr[:, 1]], np.r_[pr[:, 1], pr[:, 0]])), shape=(len(F),) * 2).tocsr()
dgf = np.maximum(np.asarray(Gf.sum(1)).ravel(), 1)
sc = vote.copy()
for _ in range(30): sc = 0.5 * sc + 0.5 * (Gf @ sc) / dgf
side = np.where(sc >= 0, 1, 0)
side, nfix = islands(F, side, [0, 1], limit=int(env("SIDE_ISLAND", "2500")))
print(f"outside {int(side.sum())} faces, inside {int((1 - side).sum())}; islands flipped {nfix}")
outside = side.astype(bool)
if env("DEBUG_SIDES", ""):
    ms = []
    for k, (nm, msk) in enumerate((("o", outside), ("i", ~outside))):
        sub = F[msk]; vs, inv = np.unique(sub, return_inverse=True)
        ms.append(dict(name=nm, pos=V[vs, :3] * 0.765, nrm=V[vs, 3:6], uv=np.zeros((len(vs), 2)), idx=inv.reshape(-1, 3), material=k))
    glb.write(env("DEBUG_SIDES", ""), ms, [{"name": "o"}, {"name": "i"}])

# ---------- 4. first labels from Tripo's parts
lab = np.full(len(F), -1)
lab[raw == RAW_COLLAR] = COL
for s in (LS, RS): lab[np.isin(raw, RAW_SLEEVE[s])] = s
bodym = lab < 0
lab[bodym & outside] = np.where(np.isin(raw[bodym & outside], RAW_BACK_OUT), BACK, FRONT)
lab[bodym & ~outside] = FRONT_IN                                              # re-sided after the seams are placed
def carry(src):
    global outside, raw
    outside = outside[src]; raw = raw[src]

# ---------- 5. side seams: the back panel meets the side panel on a sewn line near the true side. Tripo's border is
# ragged by a face or two; fit z(y) through it (it runs straight down the side) and re-cut on that curve
seam_tab = {}
bo = shared(F, lab, [FRONT], [BACK])
for sg in (1, -1):
    sv = bo[(sg * V[bo, 0] > 0.15) & (V[bo, 1] < 0.2) & (V[bo, 1] > float(env("SEAM_YMIN", "-0.42")))]
    ys, zs = V[sv, 1], V[sv, 2]
    keep = np.ones(len(sv), bool)
    for _ in range(3):
        cf = np.polyfit(ys[keep], zs[keep], 5); rs = zs - np.polyval(cf, ys); keep = np.abs(rs) < 2.5 * rs[keep].std() + 1e-4
    seam_tab[sg] = (cf, ys.min(), ys.max())
    print(f"   side seam x{'+' if sg > 0 else '-'}: {len(sv)} border points y {ys.min():.3f}..{ys.max():.3f}, fit rms {1000 * rs[keep].std():.2f} (model mm-units)")
def seam_z(sg, y):
    cf, y0, y1 = seam_tab[sg]; yc = np.clip(y, y0, y1)
    return np.polyval(cf, yc) + np.polyval(np.polyder(cf), yc) * 0 * (y - yc)     # held constant past the ends
for sg in (1, -1):
    y1 = seam_tab[sg][2]
    f = V[:, 2] - seam_z(sg, V[:, 1])
    zone = np.isin(lab, [FRONT, BACK]) & (sg * cz[:, 0] > 0.15) & (cz[:, 1] < y1 + 0.002) & (np.abs(cz[:, 2] - seam_z(sg, cz[:, 1])) < 0.03)
    V, F, src, _ = cut(V, F, f, zone); lab = lab[src]; zone = zone[src]; carry(src)
    cz = V[F, :3].mean(1)
    lab[zone] = np.where(cz[zone, 2] > seam_z(sg, cz[zone, 1]), FRONT, BACK)

# ---------- 6. shoulder seams: back meets front on top of each shoulder; Tripo's line is ragged, fit z(x) and re-cut
cz = V[F, :3].mean(1)
bo = shared(F, lab, [FRONT], [BACK])
for sg in (1, -1):
    sv = bo[(sg * V[bo, 0] > 0.0) & (V[bo, 1] > 0.3)]
    xs, zs = V[sv, 0], V[sv, 2]; keep = np.ones(len(sv), bool)
    for _ in range(3):
        cf = np.polyfit(xs[keep], zs[keep], 3); rs = zs - np.polyval(cf, xs); keep = np.abs(rs) < 2.5 * rs[keep].std() + 1e-4
    print(f"   shoulder seam x{'+' if sg > 0 else '-'}: {len(sv)} border points x {xs.min():.3f}..{xs.max():.3f}, fit rms {1000 * rs[keep].std():.2f}")
    x0, x1 = (xs.min(), xs.max())
    f = V[:, 2] - np.polyval(cf, np.clip(V[:, 0], x0, x1))
    zone = np.isin(lab, [FRONT, BACK]) & (sg * cz[:, 0] > 0) & (cz[:, 1] > 0.3) & (cz[:, 0] > x0 - 0.005) & (cz[:, 0] < x1 + 0.005) & \
        (np.abs(cz[:, 2] - np.polyval(cf, np.clip(cz[:, 0], x0, x1))) < 0.03)
    V, F, src, _ = cut(V, F, f, zone); lab = lab[src]; zone = zone[src]; carry(src)
    cz = V[F, :3].mean(1)
    lab[zone] = np.where(cz[zone, 2] > np.polyval(cf, np.clip(cz[zone, 0], x0, x1)), FRONT, BACK)
# the hem band region: front / back by the side seam curve carried straight down (Tripo put a strip of the back hem
# band into the -X side panel)
cz = V[F, :3].mean(1)
low = np.isin(lab, [FRONT, BACK]) & (cz[:, 1] < float(env("SEAM_YMIN", "-0.42")))
sgn = np.where(cz[:, 0] > 0, 1, -1)
for sg in (1, -1):
    mm = low & (sgn == sg); lab[mm] = np.where(cz[mm, 2] > seam_z(sg, cz[mm, 1]), FRONT, BACK)
for sg in (1, -1):                                           # and cut it cleanly there
    zone = np.isin(lab, [FRONT, BACK]) & (sg * cz[:, 0] > 0.15) & (cz[:, 1] < float(env("SEAM_YMIN", "-0.42")) + 0.005)
    V, F, src, _ = cut(V, F, V[:, 2] - seam_z(sg, V[:, 1]), zone); lab = lab[src]; zone = zone[src]; carry(src)
    cz = V[F, :3].mean(1); lab[zone] = np.where(cz[zone, 2] > seam_z(sg, cz[zone, 1]), FRONT, BACK)
lab, nfix = islands(F, lab, [FRONT, BACK], limit=400); print(f"   front/back islands relabelled {nfix}")

# ---------- 7. body lining: front / back by the nearest outside panel point (its partner across the cloth)
cz = V[F, :3].mean(1)
lin = lab == FRONT_IN; don = np.where(np.isin(lab, [FRONT, BACK]))[0]
_, j = cKDTree(cz[don]).query(cz[lin]); lab[lin] = np.where(lab[don[j]] == FRONT, FRONT_IN, BACK_IN)

# ---------- 8. hem: one clean line HEM_LINE above the bottom at each angle round the shirt (the bottom is lower in
# front); the band below mirrors the panel at that line
HEM_LINE = float(env("HEM_LINE", "0.015"))
bodyv = verts_of(F, np.isin(lab, [FRONT, BACK, FRONT_IN, BACK_IN]))
NB = 120; angv = np.arctan2(V[bodyv, 0], V[bodyv, 2] - zc)
bi = np.clip(((angv + np.pi) / (2 * np.pi) * NB).astype(int), 0, NB - 1)
ymin = np.full(NB, np.inf); np.minimum.at(ymin, bi, V[bodyv, 1])
ymin = np.where(np.isfinite(ymin), ymin, np.nanmax(np.where(np.isfinite(ymin), ymin, np.nan)))
def fourier(th, K=6): return np.c_[[np.ones_like(th)] + [g(k * th) for k in range(1, K + 1) for g in (np.cos, np.sin)]].T
thb = -np.pi + (np.arange(NB) + 0.5) * 2 * np.pi / NB
hc_, *_ = np.linalg.lstsq(fourier(thb, 4), ymin, rcond=None)
def ycut_of(P): return fourier(np.arctan2(P[:, 0], P[:, 2] - zc), 4) @ hc_ + HEM_LINE
zone = np.isin(lab, [FRONT, BACK, FRONT_IN, BACK_IN])
V, F, src, _ = cut(V, F, V[:, 1] - ycut_of(V[:, :3]), zone); lab = lab[src]; zone = zone[src]; carry(src)
cz = V[F, :3].mean(1); below = zone & (cz[:, 1] < ycut_of(cz))
lab[below] = np.where(np.isin(lab[below], [FRONT, FRONT_IN]), HEM_F, HEM_B)
print(f"hem line {HEM_LINE} above the bottom (bottom y {ymin.min():.3f}..{ymin.max():.3f}): {int(below.sum())} hem faces")

# ---------- 9. collar seam (as the tee): a rib collar is one even width, so each seam sits a constant distance along
# the cloth from the collar's top fold, smoothed with a Fourier curve of the angle round the neck
cvs = verts_of(F, lab == COL); C0 = V[cvs, :3].mean(0)
_, _, Vt = np.linalg.svd(V[cvs, :3] - C0, full_matrices=False); nax = Vt[2] * np.sign(Vt[2][1])
e1 = np.cross(nax, [0, 0, 1.0]); e1 /= np.linalg.norm(e1); e2 = np.cross(nax, e1)
def th_h(P): R = P - C0; return np.arctan2(R @ e2, R @ e1), R @ nax
KC = int(env("COLLAR_K", "6")); BAND = 0.04
SIDES = {True: [FRONT, BACK], False: [FRONT_IN, BACK_IN]}
borders = {o_: shared(F, lab, [COL], sl) for o_, sl in SIDES.items()}
for o_ in (True, False):
    th, hh = th_h(V[borders[o_], :3])
    print(f"   collar border ({'outside' if o_ else 'lining'}): {len(borders[o_])} points, height {hh.min():.3f}..{hh.max():.3f}")
W_SIDE = {True: float(env("COLLAR_W_OUT", "0.038")), False: float(env("COLLAR_W_IN", "0.048"))}
ctv = verts_of(F, lab == COL); tht, ht = th_h(V[ctv, :3]); nb_ = 72
bi_ = ((tht + np.pi) / (2 * np.pi) * nb_).astype(int) % nb_
ridge = np.concatenate([ctv[bi_ == b][ht[bi_ == b] >= np.percentile(ht[bi_ == b], 97)] for b in range(nb_) if (bi_ == b).sum() > 5])
msk = np.isin(lab, [COL, FRONT, BACK, FRONT_IN, BACK_IN])
gd = geodesic(V, F, msk, ridge); d_o0 = geodesic(V, F, msk, borders[True]); d_i0 = geodesic(V, F, msk, borders[False])
if env("COLLAR_DBG", ""):
    for o_ in (True, False):
        bw = gd[borders[o_]]; print(f"   tripo collar border along-cloth width ({'out' if o_ else 'in'}): p10 {np.percentile(bw, 10):.4f} median {np.median(bw):.4f} p90 {np.percentile(bw, 90):.4f}")
thv0, hv0 = th_h(V[:, :3]); curves = {}
for o_ in (True, False):
    sel = np.isfinite(gd) & (np.abs(gd - W_SIDE[o_]) < 0.0015) & ((d_o0 < d_i0) == o_)
    coef, *_ = np.linalg.lstsq(fourier(thv0[sel], KC), hv0[sel], rcond=None)
    for _ in range(2):
        res = hv0[sel] - fourier(thv0[sel], KC) @ coef; ok = np.abs(res) < 2.5 * res.std() + 1e-4
        coef, *_ = np.linalg.lstsq(fourier(thv0[sel][ok], KC), hv0[sel][ok], rcond=None)
    curves[o_] = coef
    print(f"   collar seam ({'outside' if o_ else 'lining'}) at width {W_SIDE[o_]}: {int(sel.sum())} points, rms {1000 * res[ok].std():.1f}")
cz = V[F, :3].mean(1); allb = np.r_[borders[True], borders[False]]
dB, _ = cKDTree(V[allb, :3]).query(cz); zone_all = (np.isin(lab, [COL, FRONT, BACK, FRONT_IN, BACK_IN]) & (dB < BAND)) | (lab == COL)
d_o = geodesic(V, F, zone_all, borders[True]); d_i = geodesic(V, F, zone_all, borders[False])
outer_face = d_o[F].min(1) < d_i[F].min(1)
outer_face = np.where(np.isin(lab, SIDES[True]), True, np.where(np.isin(lab, SIDES[False]), False, outer_face))
for o_, side_labs in SIDES.items():
    thv, hv = th_h(V[:, :3]); fld = hv - fourier(thv, KC) @ curves[o_]
    zone = zone_all & (outer_face == o_)
    V, F, src, _ = cut(V, F, fld, zone); lab = lab[src]; zone_all = zone_all[src]; outer_face = outer_face[src]; zone = zone[src]; carry(src)
    cz = V[F, :3].mean(1); thc, hc = th_h(cz); fc = hc - fourier(thc, KC) @ curves[o_]
    to_col = zone & (fc > 0) & (lab != COL); to_body = zone & (fc < 0) & (lab == COL)
    lab[to_col] = COL
    donors = np.where(np.isin(lab, side_labs))[0]
    if to_body.any():
        tb = np.where(to_body)[0]; _, nn_ = cKDTree(cz[donors]).query(cz[tb]); lab[tb] = lab[donors[nn_]]
    print(f"   collar re-cut ({'outside' if o_ else 'lining'}): {int(to_col.sum())} faces to collar, {int(to_body.sum())} to body")

# ---------- 10. armhole seams (as the tee): Tripo's own sleeve border, re-cut on a smooth Fourier curve of the angle
# round the armhole's best-fit plane only where that curve fits; the underarm keeps Tripo's line
for s_ in (LS, RS):
    bo = shared(F, lab, [s_], [FRONT, BACK]); bi = shared(F, lab, [s_], [FRONT_IN, BACK_IN])
    Ca = V[bo, :3].mean(0); _, _, Va = np.linalg.svd(V[bo, :3] - Ca, full_matrices=False)
    na = Va[2] * np.sign(Va[2][0] if s_ == LS else -Va[2][0]); a1 = Va[0]; a2 = np.cross(na, a1)
    def tha(P): R = P - Ca; return np.arctan2(R @ a2, R @ a1), R @ na
    mska = np.isin(lab, [s_, FRONT, BACK, FRONT_IN, BACK_IN])
    d_o = geodesic(V, F, mska, bo); d_i = geodesic(V, F, mska, bi) if len(bi) >= 30 else np.full(len(V), np.inf)
    for side_labs, bv, outer_side in (([FRONT, BACK], bo, True), ([FRONT_IN, BACK_IN], bi, False)):
        if len(bv) < 30: continue
        th, hh = tha(V[bv, :3]); k_ = np.ones(len(bv), bool)
        for _ in range(3):
            ca_, *_ = np.linalg.lstsq(fourier(th[k_], 8), hh[k_], rcond=None)
            rs_ = hh - fourier(th, 8) @ ca_; k_ = np.abs(rs_) < 2.5 * rs_[k_].std() + 1e-4
        thv, hv = tha(V[:, :3]); fld = hv - fourier(thv, 8) @ ca_
        czs = V[F, :3].mean(1); dB, iB = cKDTree(V[bv, :3]).query(czs)
        near_o = d_o[F].min(1) < d_i[F].min(1)
        fits = (np.abs(rs_)[iB] < float(env("ARM_FIT_TOL", "0.003"))) & (V[bv[iB], 1] > Ca[1] - float(env("ARM_LOW", "0.0")))
        zone = np.isin(lab, [s_] + side_labs) & (dB < 0.03) & (near_o == outer_side) & fits
        V, F, src, _ = cut(V, F, fld, zone); lab = lab[src]; zone = zone[src]; carry(src)
        d_o = np.r_[d_o, np.full(len(V) - len(d_o), np.inf)]; d_i = np.r_[d_i, np.full(len(V) - len(d_i), np.inf)]
        czs = V[F, :3].mean(1); tc, hc = tha(czs); fc = hc - fourier(tc, 8) @ ca_
        to_s = zone & (fc > 0) & (lab != s_); to_b = zone & (fc < 0) & (lab == s_)
        lab[to_s] = s_
        if to_b.any():
            don = np.where(np.isin(lab, side_labs) & ~zone)[0]; tb = np.where(to_b)[0]
            _, nn_ = cKDTree(czs[don]).query(czs[tb]); lab[tb] = lab[don[nn_]]
        print(f"   sleeve {s_} seam ({'outside' if outer_side else 'lining'}): {len(bv)} border points, rms {1000 * rs_[k_].std():.1f}, {int(to_s.sum())} faces to sleeve, {int(to_b.sum())} to body")
lab, nfix = islands(F, lab, [COL, FRONT, BACK, FRONT_IN, BACK_IN, LS, RS], limit=400); print(f"   islands relabelled: {nfix} faces")

# ---------- 11. sleeves: outside / lining from the side vote, then open the outside along the underarm. The seam runs
# from the armpit down the arm along a direction carried down the bent skeleton without twisting (parallel transport)
seam_info = {}
for s in (LS, RS):
    m = lab == s
    lab[m] = np.where(outside[m], SL_OUT[s], SL_IN[s])
    for A_, B_ in ((SL_OUT[s], SL_IN[s]), (SL_IN[s], SL_OUT[s])):          # keep the two big pieces
        idx = np.where(lab == A_)[0]; mm = np.full(len(F), -1); mm[idx] = np.arange(len(idx))
        pr_ = edge_faces(F); pp = pr_[(lab[pr_[:, 0]] == A_) & (lab[pr_[:, 1]] == A_)]
        nc, cl_ = csg.connected_components(sp.coo_matrix((np.ones(len(pp)), (mm[pp[:, 0]], mm[pp[:, 1]])), shape=(len(idx),) * 2), directed=False)
        if nc > 1: big = np.bincount(cl_).argmax(); lab[idx[cl_ != big]] = B_
    lab = fill_holes(lab, SL_OUT[s])
    sk = SKEL[s]; T = np.gradient(sk, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    arm = shared(F, lab, [SL_OUT[s]], [FRONT, BACK])
    pit = V[arm[np.argmin(V[arm, 1])], :3]
    _, jp = cKDTree(sk).query(pit)
    D = np.zeros_like(sk); d0 = pit - sk[jp]; d0 -= T[jp] * (d0 @ T[jp]); D[jp] = d0 / np.linalg.norm(d0)
    for k in range(jp + 1, len(sk)):                       # transport toward the cap end
        d_ = D[k - 1] - T[k] * (D[k - 1] @ T[k]); D[k] = d_ / np.linalg.norm(d_)
    for k in range(jp - 1, -1, -1):                        # and down to the cuff
        d_ = D[k + 1] - T[k] * (D[k + 1] @ T[k]); D[k] = d_ / np.linalg.norm(d_)
    Nn = np.cross(T, D)
    alen = np.r_[0, np.cumsum(np.linalg.norm(np.diff(sk, axis=0), axis=1))]
    def sleeve_coords(Pq, sk=sk, D=D, Nn=Nn, alen=alen):
        _, j = cKDTree(sk).query(Pq); R = Pq - sk[j]
        return alen[j], np.arctan2((R * Nn[j]).sum(1), (R * D[j]).sum(1))
    print(f"   sleeve {s}: armpit {np.round(pit, 3)}, seam start skeleton index {jp} of {len(sk)}")
    msl = np.isin(lab, [SL_OUT[s], SL_IN[s]])
    _, phv = sleeve_coords(V[:, :3])
    f = np.sin(phv); f[np.cos(phv) < 0] = 1.0                       # zero only on the underarm line (phi = 0)
    czs = V[F, :3].mean(1); _, phf = sleeve_coords(czs)
    V, F, src, f = cut(V, F, f, msl & (np.cos(phf) > 0.3)); lab = lab[src]; carry(src)
    msl = np.isin(lab, [SL_OUT[s], SL_IN[s]])
    zero = (f == 0) & np.isin(np.arange(len(V)), F[lab == SL_OUT[s]])
    sub = F[lab == SL_OUT[s]]; E = np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]]
    E = E[zero[E[:, 0]] & zero[E[:, 1]]]
    nc, cl_ = csg.connected_components(sp.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(len(V),) * 2), directed=False)
    zv_all = np.where(zero)[0]; sizes = np.bincount(cl_[zv_all])
    pieces = [(int(sizes[c]), round(float(V[zv_all[cl_[zv_all] == c], 1].min()), 3), round(float(V[zv_all[cl_[zv_all] == c], 1].max()), 3)) for c in np.unique(cl_[zv_all]) if sizes[c] > 2]
    print(f"   phi = 0 line pieces (n, y0, y1) {sorted(pieces, reverse=True)[:6]}")
    # the seam: ONE path along the cloth from the cuff to the armhole, through the armpit. It follows the phi = 0 line
    # (edges off it cost more) and bridges the gaps where the line breaks up in the armpit crease, so the outside
    # becomes a disk (cuff, seam side, armhole, seam side) with no closed slit end inside it
    for L_seam in (SL_OUT[s], SL_IN[s]):
        so = lab == L_seam; subo = F[so]
        Eall = np.sort(np.r_[subo[:, [0, 1]], subo[:, [1, 2]], subo[:, [2, 0]]], 1)
        Eu, Ec = np.unique(Eall, axis=0, return_counts=True)
        bnd = np.zeros(len(V), bool); bnd[Eu[Ec == 1].ravel()] = True
        armv = np.zeros(len(V), bool); armv[shared(F, lab, [L_seam], [FRONT, BACK, FRONT_IN, BACK_IN, COL])] = True
        armv &= bnd; cuffb = bnd & ~armv
        Eb_ = Eu[Ec == 1]; nb_, cb_ = csg.connected_components(sp.coo_matrix((np.ones(len(Eb_)), (Eb_[:, 0], Eb_[:, 1])), shape=(len(V),) * 2), directed=False)
        print(f"   outside border loops (sizes): {sorted(np.bincount(cb_[np.unique(Eb_)]).tolist(), reverse=True)[:6]}")
        ekb = border_types(so, None)
        for c_ in np.unique(cb_[np.unique(Eb_)]):
            ee = Eb_[cb_[Eb_[:, 0]] == c_]
            if len(ee) < 5: continue
            across = [ekb.get((min(a_, b_), max(a_, b_)), -1) for a_, b_ in ee]
            print(f"      loop {len(ee)} edges at {V[np.unique(ee), :3].mean(0).round(3)}: across {dict(zip(*np.unique(across, return_counts=True)))}")
        # source: the phi = 0 point on the cuff edge (lowest along the arm)
        tq, phq = sleeve_coords(V[:, :3])
        lids = np.unique(cb_[np.unique(Eb_)])
        cuff_l = lids[np.argmin([tq[cb_ == c_][bnd[cb_ == c_]].mean() for c_ in lids])]
        arm_l = lids[np.argmax([(armv & (cb_ == c_)).sum() for c_ in lids])]
        cuffb = bnd & (cb_ == cuff_l); armv = bnd & (cb_ == arm_l)
        cand = np.where(cuffb & (np.cos(phq) > 0))[0]; src_v = cand[np.argmin(np.abs(np.sin(phq[cand])))]
        tg = armv.copy()
        ok = ~bnd; ok[src_v] = True; ok |= tg
        Ein = Eu[ok[Eu[:, 0]] & ok[Eu[:, 1]] & ~(tg[Eu[:, 0]] & tg[Eu[:, 1]]) & ~(bnd[Eu[:, 0]] & bnd[Eu[:, 1]])]
        pen = np.where(np.cos(phq) > 0, np.abs(np.sin(phq)), 1.0)
        w_ = np.linalg.norm(V[Ein[:, 0], :3] - V[Ein[:, 1], :3], axis=1) * (1 + 40 * (pen[Ein[:, 0]] + pen[Ein[:, 1]]) / 2)
        G_ = sp.coo_matrix((np.r_[w_, w_], (np.r_[Ein[:, 0], Ein[:, 1]], np.r_[Ein[:, 1], Ein[:, 0]])), shape=(len(V),) * 2).tocsr()
        dist_, pred_ = csg.dijkstra(G_, indices=src_v, return_predecessors=True)
        tv = np.where(tg)[0]; tgt_v = tv[np.argmin(dist_[tv])]
        path = [tgt_v]
        while path[-1] != src_v: path.append(pred_[path[-1]])
        path = np.array(path[::-1])
        print(f"   underarm seam: one path of {len(path)} points, y {V[path, 1].min():.3f}..{V[path, 1].max():.3f}, "
              f"|phi| max {np.degrees(np.abs(np.arcsin(np.clip(pen[path], 0, 1)))).max():.0f} deg, ends on cuff {cuffb[src_v]} and armhole {armv[tgt_v]}")
        # faces left / right of the path (by winding along it), spread round each path point's fan
        pe = set(zip(path[:-1].tolist(), path[1:].tolist())); pes = {tuple(sorted(e)) for e in pe}
        onp = np.zeros(len(V), bool); onp[path] = True
        fi = np.where(so & onp[F].any(1))[0]; side = np.zeros(len(fi), int)
        for k_, f_ in enumerate(fi):
            for e0 in range(3):
                a_, b_ = int(F[f_, e0]), int(F[f_, (e0 + 1) % 3])
                if (a_, b_) in pe: side[k_] = 1
                elif (b_, a_) in pe: side[k_] = -1
        pos_ = {f_: k_ for k_, f_ in enumerate(fi)}; edge_f = {}
        for k_, f_ in enumerate(fi):
            for e0 in range(3):
                e_ = tuple(sorted((int(F[f_, e0]), int(F[f_, (e0 + 1) % 3]))))
                if e_ not in pes: edge_f.setdefault(e_, []).append(k_)
        I_, J_ = [], []
        for ks in edge_f.values():
            if len(ks) == 2: I_.append(ks[0]); J_.append(ks[1])
        ncc, cc = csg.connected_components(sp.coo_matrix((np.ones(len(I_)), (I_, J_)), shape=(len(fi),) * 2), directed=False)
        vote = np.zeros(ncc); np.add.at(vote, cc, side)
        conflict = sum(1 for c_ in range(ncc) if (side[cc == c_] == 1).any() and (side[cc == c_] == -1).any())
        left_ = vote[cc] > 0
        print(f"   seam sides: {ncc} fan groups, {conflict} conflicting, {int(left_.sum())} / {int((~left_).sum())} faces")
        copy = np.full(len(V), -1); copy[path] = len(V) + np.arange(len(path))
        V = np.r_[V, V[path]]
        lf = fi[left_]; Fl = F[lf]; F[lf] = np.where(onp[Fl], copy[Fl], Fl)
        if L_seam == SL_OUT[s]:
            seam_info[s] = dict(coords=sleeve_coords, copies=set(copy[path].tolist()), originals=set(path.tolist()),
                                cuff=set(np.where(cuffb)[0].tolist()) | {int(copy[src_v])})
        else:                                                  # the lining opens on the same line (its UVs copy per side)
            seam_info[s]["lining_seam"] = np.r_[path, copy[path]]

# ---------- 11b. make each body panel a clean disk: open pinch points (a vertex where the panel touches itself)
# and fill small enclosed holes, so its border is one loop
def boundary_info(m):
    sub = F[m]; E = np.sort(np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]], 1)
    u, c = np.unique(E, axis=0, return_counts=True); be = u[c == 1]
    deg = np.bincount(be.ravel(), minlength=len(V)); return be, deg
OUTSIDE_LABS = [FRONT, BACK, SL_OUT[LS], SL_OUT[RS], COL, HEM_F, HEM_B]
vf_ptr = None
for L in (FRONT, BACK):
    for it in range(30):
        m = lab == L; be, deg = boundary_info(m); pins = np.where(deg > 2)[0]
        # holes: boundary components other than the largest
        nc, cl_ = csg.connected_components(sp.coo_matrix((np.ones(len(be)), (be[:, 0], be[:, 1])), shape=(len(V),) * 2), directed=False)
        bv = np.unique(be.ravel()); comp = cl_[bv]; sizes = np.bincount(comp); main = np.argmax(sizes)
        changed = 0
        if len(pins):
            pm = np.zeros(len(V), bool); pm[pins] = True
            fz = np.where(pm[F].any(1))[0]
            for v in pins:
                fs = fz[(F[fz] == v).any(1)]; own = fs[lab[fs] == L]; oth = lab[fs][np.isin(lab[fs], OUTSIDE_LABS) & (lab[fs] != L)]
                if len(oth) and len(own): lab[own] = np.bincount(oth).argmax(); changed += len(own)
        hole_cs = [c for c in np.unique(comp) if c != main and sizes[c] < 200]
        if hole_cs and not changed:
            # small holes (bits of another label enclosed by the panel, often joined to the lining through Tripo's seam
            # allowance, so no flood fill): the faces whose centre falls inside the hole's outline (seen square-on to
            # the hole) and close to its plane join the panel
            czh = V[F, :3].mean(1)
            for c_ in hole_cs:
                hb = be[np.isin(be[:, 0], bv[comp == c_])]
                nxt_ = {}
                for a, b in hb: nxt_.setdefault(a, []).append(b); nxt_.setdefault(b, []).append(a)
                st = hb[0, 0]; order = [st]; prev = -1; cur = st
                for _ in range(len(hb) + 2):
                    nb_ = [w for w in nxt_[cur] if w != prev]
                    if not nb_ or nb_[0] == st: break
                    prev, cur = cur, nb_[0]; order.append(cur)
                Q = V[order, :3]; cc0 = Q.mean(0); _, _, Vh = np.linalg.svd(Q - cc0, full_matrices=False)
                q2 = (Q - cc0) @ Vh[:2].T; R = np.linalg.norm(Q - cc0, axis=1).max() + 0.001
                cand = np.where((lab != L) & (np.linalg.norm(czh - cc0, axis=1) < R) & (np.abs((czh - cc0) @ Vh[2]) < 0.006))[0]
                p2 = (czh[cand] - cc0) @ Vh[:2].T
                x0, y0 = q2[:, 0], q2[:, 1]; x1, y1 = np.roll(x0, -1), np.roll(y0, -1)
                px, py = p2[:, 0:1], p2[:, 1:2]
                crossing = ((y0 > py) != (y1 > py)) & (px < (x1 - x0) * (py - y0) / (y1 - y0 + 1e-20) + x0)
                inside_ = crossing.sum(1) % 2 == 1
                lab[cand[inside_]] = L; changed += int(inside_.sum())
        if not changed: break
    lab = fill_holes(lab, L)
    m = lab == L; be, deg = boundary_info(m)
    nc, cl_ = csg.connected_components(sp.coo_matrix((np.ones(len(be)), (be[:, 0], be[:, 1])), shape=(len(V),) * 2), directed=False)
    print(f"   panel {L}: {int((deg > 2).sum())} pinch points left, {len(np.unique(cl_[np.unique(be.ravel())]))} border loops")

if env("DEBUG_LABELS", ""):
    ms, mats = [], []
    for k, L in enumerate(np.unique(lab)):
        sub = F[lab == L]; vs, inv = np.unique(sub, return_inverse=True)
        ms.append(dict(name=f"L{L}", pos=V[vs, :3] * 0.765, nrm=V[vs, 3:6], uv=np.zeros((len(vs), 2)), idx=inv.reshape(-1, 3), material=k))
        mats.append({"name": f"L{L}"})
    glb.write(env("DEBUG_LABELS", ""), ms, mats)
    print("debug labels written", np.unique(lab, return_counts=True))
    if env("DEBUG_ONLY", ""): sys.exit(0)

# ---------- 12. pattern outlines (copied from the tee)
def outline(path):
    im = np.array(Image.open(path).convert("RGBA"))[:, :, 3] > 128; H, W = im.shape
    c = max(measure.find_contours(np.pad(im, 1).astype(float), 0.5), key=len) - 1
    return np.c_[c[:, 1], c[:, 0]].clip([0, 0], [W - 1, H - 1]), W, H
def cyc(xy, i, j): return xy[i:j + 1] if j >= i else np.r_[xy[i:], xy[:j + 1]]
def body_landmarks(xy, W, H):
    top = np.where(xy[:, 1] <= 1.5)[0]
    nl = top[np.argmin(np.abs(xy[top, 0] - W * 0.33))]; nr = top[np.argmin(np.abs(xy[top, 0] - W * 0.67))]
    left = np.where(xy[:, 0] <= 1.5)[0]; right = np.where(xy[:, 0] >= W - 2.5)[0]
    al = left[np.argmin(xy[left, 1])]; ar = right[np.argmin(xy[right, 1])]
    hl = np.argmin(np.hypot(xy[:, 0], xy[:, 1] - H)); hr = np.argmin(np.hypot(xy[:, 0] - W, xy[:, 1] - H))
    def tip(a, b):
        seg = cyc(xy, a, b); idx = (np.arange(a, a + len(seg)) % len(xy))
        p0, p1 = xy[a], xy[b]; dn = np.abs(np.cross(p1 - p0, seg - p0)) / np.linalg.norm(p1 - p0)
        return idx[np.argmax(dn)]
    return dict(NL=nl, NR=nr, AL=al, AR=ar, HL=hl, HR=hr), tip
def ordered(xy, names, L): return sorted(names, key=lambda k: (L[k] - L[names[0]]) % len(xy))
def body_target(path):
    xy, W, H = outline(path); L, tip = body_landmarks(xy, W, H)
    if ordered(xy, ["NL", "NR", "AR", "HR", "HL", "AL"], L) != ["NL", "NR", "AR", "HR", "HL", "AL"]:
        xy = xy[::-1].copy(); L, tip = body_landmarks(xy, W, H)
    assert ordered(xy, ["NL", "NR", "AR", "HR", "HL", "AL"], L) == ["NL", "NR", "AR", "HR", "HL", "AL"], "body contour order"
    L["SR"] = tip(L["NR"], L["AR"]); L["SL"] = tip(L["AL"], L["NL"])
    seq = ["NL", "NR", "SR", "AR", "HR", "HL", "AL", "SL"]
    return {f"{a}-{b}": cyc(xy, L[a], L[b]) for a, b in zip(seq, seq[1:] + seq[:1])}, W, H
def arclen(p, win=9):
    if len(p) > 2 * win:
        k = np.ones(win) / win
        p = np.c_[[np.convolve(np.pad(p[:, i], win // 2, mode="edge"), k, mode="valid") for i in range(3)]].T
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; return d / d[-1]
def resample(poly, t):
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(poly, axis=0), axis=1))]; d /= d[-1] if d[-1] > 0 else 1
    return np.c_[np.interp(t, d, poly[:, 0]), np.interp(t, d, poly[:, 1])]

# ---------- 13. body panels: cotan harmonic map with the outline pinned, then the local-linear 3D refit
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
    global LAST_HOLES; LAST_HOLES = [np.array(l) for l in loops[1:] if len(l) >= 3]
    if len(loops) > 1: print("   note: extra boundary loops", [(len(l), V[l, :3].mean(0).round(3).tolist()) for l in loops[1:6]])
    if len(loops) > 1 and env("LOOPDBG", ""):
        for Lp in loops[1:4]:
            ff = np.where(~m & np.isin(F, Lp).any(1))[0]
            print("      loop", len(Lp), "labels outside:", dict(zip(*np.unique(lab[ff], return_counts=True))))
    return np.array(loops[0])
def fit3d(X, U, pinned, h, jump=None):
    """UV as a Gaussian-weighted local linear function of 3D position (radius h); pinned edges stay. jump: ignore
    neighbours whose u differs by more than this (the two sides of an opened sleeve seam)."""
    tree = cKDTree(X); out = U.copy(); n = len(X)
    for s0 in range(0, n, 4000):
        q = np.arange(s0, min(n, s0 + 4000)); nb = tree.query_ball_point(X[q], 2.5 * h)
        for i, ids in zip(q, nb):
            ids = np.asarray(ids)
            if jump is not None: ids = ids[np.abs(U[ids, 0] - U[i, 0]) < jump]
            if len(ids) < 4: continue
            D = X[ids] - X[i]; w = np.exp(-(D ** 2).sum(1) / (2 * h * h))
            A = np.c_[np.ones(len(ids)), D] * np.sqrt(w)[:, None]
            coef, *_ = np.linalg.lstsq(A, U[ids] * np.sqrt(w)[:, None], rcond=None); out[i] = coef[0]
    bd, _ = cKDTree(X[pinned]).query(X) if pinned.any() else (np.full(n, 1e9), None)
    t = np.clip(bd / (2 * h), 0, 1)[:, None]; out = U + t * (out - U); out[pinned] = U[pinned]
    if FIT_T is not None:
        # fold rejection: a point whose move turns any of its faces over keeps its harmonic place (repeat until none)
        T_ = FIT_T; base = folded(U, T_)
        for _ in range(30):
            bad_ = folded(out, T_) & ~base
            if not bad_.any(): break
            vb = np.unique(T_[bad_]); out[vb] = U[vb]
    k = 1536 / max(np.ptp(U[:, 0]), np.ptp(U[:, 1]), 1e-9); dv = np.linalg.norm(out - U, axis=1) * k
    print(f"   3D fit (h {h}): moved px median {np.median(dv):.2f}, p95 {np.percentile(dv, 95):.2f}")
    return out
UV_FIT = float(env("UV_FIT", "0.008"))
INSET = float(env("INSET", "3"))
FIT_T = None                                               # faces (local indices) fit3d must not fold
def uv_area(U, T): a = U[T[:, 1]] - U[T[:, 0]]; c = U[T[:, 2]] - U[T[:, 0]]; return a[:, 0] * c[:, 1] - a[:, 1] * c[:, 0]
def folded(U, T): ar = uv_area(U, T); return ar * np.sign(np.median(ar)) <= 0
LAST_HOLES = []
def untangle(U, T, fixed, sweeps=40):
    """Folds that a harmonic map makes next to concave stretches of the outline: each point of a folded face moves
    (as little as needed) toward the point of its ring that makes every face round it as large as possible (a 3-variable
    linear program), until no face is folded. Pinned outline points stay."""
    from scipy.optimize import linprog
    sgn = np.sign(np.median(uv_area(U, T))); U = U.copy(); n = len(U)
    vf = [[] for _ in range(n)]
    for f_, (a, b, c) in enumerate(T): vf[a].append((f_, b, c)); vf[b].append((f_, c, a)); vf[c].append((f_, a, b))
    def areas(v, p):
        return np.array([sgn * ((U[a][0] - p[0]) * (U[b][1] - p[1]) - (U[a][1] - p[1]) * (U[b][0] - p[0])) for _, a, b in vf[v]])
    f0 = int(folded(U, T).sum())
    for sw in range(sweeps):
        bad = folded(U, T)
        if not bad.any(): break
        cand = np.unique(T[bad]); cand = cand[~fixed[cand]]
        if sw % 2: cand = np.unique(np.concatenate([[a for _, a, b in vf[v]] + [b for _, a, b in vf[v]] for v in cand] + [cand])); cand = cand[~fixed[cand]]
        for v in cand:
            ar = areas(v, U[v])
            if (ar > 1e-6).all(): continue
            A_, b_ = [], []
            for _, a, b in vf[v]:
                pa, pb = U[a], U[b]; c0 = pa[0] * pb[1] - pa[1] * pb[0]
                A_.append([-sgn * (pa[1] - pb[1]), -sgn * (pb[0] - pa[0]), 1.0]); b_.append(sgn * c0)
            ring = np.array([U[a] for _, a, b in vf[v]])
            lo, hi = ring.min(0), ring.max(0)
            r_ = linprog([0, 0, -1], A_ub=A_, b_ub=b_, bounds=[(lo[0], hi[0]), (lo[1], hi[1]), (None, None)], method="highs")
            if not r_.success or r_.x[2] <= 0: continue
            p_ = r_.x[:2]
            for lam in (0.25, 0.5, 0.75, 1.0):
                q_ = U[v] + lam * (p_ - U[v])
                if (areas(v, q_) > 0).all(): U[v] = q_; break
    fb_ = folded(U, T); nfx = fixed[T[fb_]].sum(1)
    print(f"   untangle: folded faces {f0} -> {int(fb_.sum())} (with 0/1/2/3 pinned corners: {np.bincount(nfx, minlength=4).tolist()})")
    return U
def grow_disk(T, n, holes, X):
    """Tripo's welded walls leave small tunnels (handles) in a panel, and a harmonic map cannot be fold-free on a
    surface with handles. Grow the panel face by face from its middle, adding a face only while the grown part stays a
    disk; the faces left out are the thin strips that cut each handle. Holes count as filled (virtual fans)."""
    from collections import deque
    fans = [np.c_[h, np.roll(h, -1), np.full(len(h), n + k)] for k, h in enumerate(holes)]
    TT = np.concatenate([T] + fans) if fans else T.copy(); nf = len(TT)
    E = np.sort(np.r_[TT[:, [0, 1]], TT[:, [1, 2]], TT[:, [2, 0]]], 1); eu, einv = np.unique(E, axis=0, return_inverse=True)
    einv = einv.ravel(); fe = np.c_[einv[:nf], einv[nf:2 * nf], einv[2 * nf:]]
    ef = [[] for _ in range(len(eu))]
    for k in range(3):
        for f_, e_ in enumerate(fe[:, k]): ef[e_].append(f_)
    ecnt = np.zeros(len(eu), int); vin = np.zeros(n + len(holes), bool); fin = np.zeros(nf, bool)
    # seed: the real face furthest (along edges) from the border
    bv = np.unique(eu[np.bincount(einv, minlength=len(eu)) == 1])
    G = sp.coo_matrix((np.ones(len(eu)), (eu[:, 0], eu[:, 1])), shape=(n + len(holes),) * 2)
    dd = csg.dijkstra(G, directed=False, unweighted=True, indices=bv, min_only=True) if len(bv) else np.zeros(n + len(holes))
    dd = np.where(np.isfinite(dd), dd, -1); seed = int(np.argmax(dd[T].min(1)))
    def add(f_):
        fin[f_] = True; ecnt[fe[f_]] += 1; vin[TT[f_]] = True
    add(seed); q = deque(f2 for e_ in fe[seed] for f2 in ef[e_] if f2 != seed)
    while q:
        f_ = q.popleft()
        if fin[f_]: continue
        c = ecnt[fe[f_]]
        if (c >= 2).any(): continue
        k = int((c == 1).sum())
        if k == 0: continue
        if k == 1:
            opp = [v for v in TT[f_] if v not in set(eu[fe[f_][c == 1][0]])][0]
            if vin[opp]: continue
        add(f_)
        for e_ in fe[f_]:
            for f2 in ef[e_]:
                if not fin[f2]: q.append(f2)
    keep = fin[:len(T)]
    if (~keep).any():
        cz = X[T[~keep]].mean(1); kk = np.round(cz / 0.03).astype(int); uq, cn = np.unique(kk, axis=0, return_counts=True)
        print(f"   disk growth left out {int((~keep).sum())} faces (handle cuts) at", [(tuple((uq[t] * 0.03).round(2)), int(cn[t])) for t in np.argsort(-cn)[:5]])
    return keep
def cotan_lap(X, T, n, holes=()):
    """cotan Laplacian with every weight clamped positive (a Tutte-type map: no folds inside a convex outline).
    holes: border loops (local indices) inside the panel; each gets a virtual centre point joined to its loop, so the
    solve sees a disk (the virtual points are dropped afterwards). Size n + len(holes)."""
    I, J, W_ = [], [], []
    for h_, hl in enumerate(holes):
        c_ = np.full(len(hl), n + h_); w = np.full(len(hl), 0.5); I += [hl, c_]; J += [c_, hl]; W_ += [w, w]
    n = n + len(holes)
    for k in range(3):
        i, j, o = T[:, k], T[:, (k + 1) % 3], T[:, (k + 2) % 3]
        e1_, e2_ = X[i] - X[o], X[j] - X[o]
        cot = (e1_ * e2_).sum(1) / (np.linalg.norm(np.cross(e1_, e2_), axis=1) + 1e-20)
        w = np.maximum(cot, 1e-2) / 2; I += [i, j]; J += [j, i]; W_ += [w, w]
    Wm = sp.coo_matrix((np.concatenate(W_), (np.concatenate(I), np.concatenate(J))), shape=(n, n)).tocsr()
    return (sp.diags(np.asarray(Wm.sum(1)).ravel()) - Wm).tocsr()
def slim(X, T, U, b, B, iters=int(env("SLIM_IT", "70"))):
    """Fold-free map with the pattern outline: starts from an injective map and lowers the symmetric Dirichlet energy
    (SLIM, Rabinovich et al. 2017: local rotations + weighted global solve) while a growing spring pulls the border
    points onto the outline. Every step is cut short before any face would turn over, so the map stays fold-free."""
    n = len(U); nf = len(T); i, j, k = T[:, 0], T[:, 1], T[:, 2]
    A3 = 0.5 * np.linalg.norm(np.cross(X[j] - X[i], X[k] - X[i]), axis=1).sum()
    AB = 0.5 * abs(np.sum(B[:, 0] * np.roll(B[:, 1], -1) - np.roll(B[:, 0], -1) * B[:, 1]))
    Xs = X * np.sqrt(AB / A3)
    e1 = Xs[j] - Xs[i]; e2 = Xs[k] - Xs[i]; l1 = np.linalg.norm(e1, axis=1) + 1e-20
    x2 = (e1 * e2).sum(1) / l1; y2 = np.linalg.norm(np.cross(e1, e2), axis=1) / l1 + 1e-20
    def edges(U_): return U_[j] - U_[i], U_[k] - U_[i]
    D1, D2 = edges(U); a0 = D1[:, 0] * D2[:, 1] - D1[:, 1] * D2[:, 0]
    sg = 1.0 if np.median(a0) > 0 else -1.0                          # the frames take the map's handedness
    y2 = sg * y2; A = 0.5 * l1 * np.abs(y2)
    P = np.zeros((nf, 2, 2)); P[:, 0, 0] = l1; P[:, 1, 0] = x2; P[:, 1, 1] = y2; M = np.linalg.inv(P)
    cj, ck = M[:, :, 0], M[:, :, 1]; ci = -(cj + ck)                   # d/dx, d/dy coefficients per corner
    def jac(U_):
        D1, D2 = edges(U_); E = np.stack([np.c_[D1[:, 0], D2[:, 0]], np.c_[D1[:, 1], D2[:, 1]]], 1)
        return E @ np.transpose(M, (0, 2, 1))
    def energy(U_, lam):
        S = np.linalg.svd(jac(U_), compute_uv=False); S = np.maximum(S, 1e-12)
        return (A * (S ** 2 + S ** -2).sum(1)).sum() + lam * ((U_[b] - B) ** 2).sum()
    def max_step(U_, d):
        D1, D2 = edges(U_); d1, d2 = edges(d)
        cr = lambda p, q: p[:, 0] * q[:, 1] - p[:, 1] * q[:, 0]
        c0 = sg * cr(D1, D2); c1 = sg * (cr(D1, d2) + cr(d1, D2)); c2 = sg * cr(d1, d2)
        t = np.full(nf, np.inf)
        lin = np.abs(c2) < 1e-14; t[lin & (c1 < 0)] = -c0[lin & (c1 < 0)] / c1[lin & (c1 < 0)]
        disc = c1 ** 2 - 4 * c2 * c0; q = ~lin & (disc >= 0); sq = np.sqrt(np.maximum(disc, 0))
        r1 = np.where(q, (-c1 - sq) / (2 * c2 + 1e-300), np.inf); r2 = np.where(q, (-c1 + sq) / (2 * c2 + 1e-300), np.inf)
        r1[r1 <= 0] = np.inf; r2[r2 <= 0] = np.inf; t = np.minimum(t, np.minimum(r1, r2))
        return t.min()
    rows = np.repeat(np.arange(4 * nf), 6)
    lam = 4 * AB / max(((U[b] - B) ** 2).sum(), 1e-9)
    for it in range(iters):
        Jm = jac(U); Uu, S, Vt = np.linalg.svd(Jm); S = np.maximum(S, 1e-8)
        w2 = np.where(np.abs(S - 1) < 1e-6, 4.0, (S - S ** -3) / np.where(np.abs(S - 1) < 1e-6, 1, S - 1))
        Wm = Uu @ (np.sqrt(np.maximum(w2, 1e-8))[:, :, None] * np.transpose(Uu, (0, 2, 1)))
        R = Uu @ Vt; WR = Wm @ R; sa = np.sqrt(A)
        cols, vals, rhs = [], [], []
        for a_ in range(2):
            for c in range(2):
                cc = [ci[:, c], cj[:, c], ck[:, c]]
                cols.append(np.c_[i, j, k, n + i, n + j, n + k])
                vals.append(np.c_[cc[0] * Wm[:, a_, 0], cc[1] * Wm[:, a_, 0], cc[2] * Wm[:, a_, 0],
                                  cc[0] * Wm[:, a_, 1], cc[1] * Wm[:, a_, 1], cc[2] * Wm[:, a_, 1]] * sa[:, None])
                rhs.append(WR[:, a_, c] * sa)
        # rows ordered (a, c, face)
        Cm = np.concatenate(cols); Vm = np.concatenate(vals); rr = np.repeat(np.arange(4 * nf), 6)
        Amat = sp.coo_matrix((Vm.ravel(), (rr, Cm.ravel())), shape=(4 * nf, 2 * n)).tocsr()
        rh = np.concatenate(rhs)
        Pm = sp.coo_matrix((np.full(2 * len(b), np.sqrt(lam)), (np.arange(2 * len(b)), np.r_[b, n + b])), shape=(2 * len(b), 2 * n)).tocsr()
        Q = (Amat.T @ Amat + Pm.T @ Pm + sp.identity(2 * n) * 1e-9).tocsc()
        rr_ = Amat.T @ rh + Pm.T @ (np.sqrt(lam) * np.r_[B[:, 0], B[:, 1]])
        x = spl.spsolve(Q, rr_); Un = np.c_[x[:n], x[n:]]
        d = Un - U; t = min(1.0, 0.9 * max_step(U, d)); e0 = energy(U, lam)
        for _ in range(12):
            if energy(U + t * d, lam) <= e0: break
            t *= 0.5
        U = U + t * d
        bd = np.linalg.norm(U[b] - B, axis=1)
        if it % 10 == 0 or it == iters - 1:
            print(f"      slim {it}: step {t:.3f}, border off by max {bd.max():.2f} px (mean {bd.mean():.2f}), folded {int(folded(U, T).sum())}")
        lam = min(lam * 1.6, 1e9 * 4 * AB / len(b))
        if bd.max() < 0.3 and it > 25: break
    return U
def harmonic(V, F, m, bidx, bxy, jump=None, quick=False):
    global FIT_T
    sub = F[m]; verts = np.unique(sub); idx = np.full(len(V), -1); idx[verts] = np.arange(len(verts))
    T = idx[sub]; X = V[verts, :3]; n = len(verts)
    holes = [idx[h] for h in LAST_HOLES if (idx[h] >= 0).all()]
    if holes: print(f"   {len(holes)} holes inside the panel get virtual centres: sizes {[len(h) for h in holes][:8]}")
    if env("DUMP", "") and not quick:
        DUMPN[0] += 1; np.savez(f"{env('DUMP', '')}/h{DUMPN[0]}.npz", X=X, T=T, b=idx[bidx], bxy=bxy,
                                hl=np.array([len(h) for h in holes], int), hv=np.concatenate(holes) if holes else np.zeros(0, int))
        if env("DUMP_ONLY", ""): HARM_KEEP[0] = np.ones(len(T), bool); return verts, np.zeros((n, 2)), 0
    if not quick and INSET > 0:
        # the outline goes INSET px inside the pattern's alpha edge, so texture filtering at a seam never reaches
        # the transparent canvas outside the piece
        P_ = np.asarray(bxy, float); sgn = np.sign(np.sum(P_[:, 0] * np.roll(P_[:, 1], -1) - np.roll(P_[:, 0], -1) * P_[:, 1]))
        tg = np.roll(P_, -1, 0) - np.roll(P_, 1, 0); tg /= np.linalg.norm(tg, axis=1, keepdims=True) + 1e-12
        nin = sgn * np.c_[-tg[:, 1], tg[:, 0]]; bxy = P_ + INSET * nin
    if not quick and env("SOLVER", "slim") == "slim":
        return slim_panel(V, X, T, n, idx[bidx], bxy, holes, verts, jump)
    keep = grow_disk(T, n, holes, X)
    Lap = cotan_lap(X, T[keep], n, holes); na = n + len(holes)
    b = idx[bidx]; isb = np.zeros(na, bool); isb[b] = True
    lone = np.zeros(na, bool); lone[:n] = True; lone[np.unique(T[keep])] = False; lone[isb] = False
    fr = np.where(~isb & ~lone)[0]
    U = np.zeros((na, 2)); U[b] = bxy
    solve = spl.factorized(Lap[fr][:, fr].tocsc()); rhs = -Lap[fr][:, b] @ bxy
    U[fr, 0] = solve(rhs[:, 0]); U[fr, 1] = solve(rhs[:, 1])
    if quick: return verts, U[:n], 0
    f_lin = int(folded(U[:n], T[keep]).sum())
    if env("SLIM", "1") == "1":
        # injective start: the same solve with the border on a circle (arc length along the outline), then SLIM
        Bc = np.r_[bxy, bxy[:1]]; cl = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Bc, axis=0), axis=1))]; th = 2 * np.pi * cl[:-1] / cl[-1]
        ar_ = 0.5 * np.sum(bxy[:, 0] * np.roll(bxy[:, 1], -1) - np.roll(bxy[:, 0], -1) * bxy[:, 1])
        th = th if ar_ > 0 else -th; rad = np.sqrt(abs(ar_) / np.pi)
        circ = bxy.mean(0) + rad * np.c_[np.cos(th), np.sin(th)]
        Uc = np.zeros((na, 2)); Uc[b] = circ; rhs = -Lap[fr][:, b] @ circ
        Uc[fr, 0] = solve(rhs[:, 0]); Uc[fr, 1] = solve(rhs[:, 1])
        print(f"   circle start: folded {int(folded(Uc[:n], T[keep]).sum())} (linear map with the outline had {f_lin})")
        U = Uc.copy(); U[:n] = slim(X, T[keep], Uc[:n], b, bxy)
    U = U[:n]; isb = isb[:n]; lone = lone[:n]
    if lone.any():                                         # points only on the left-out strips: their neighbours' mean
        A_ = sp.coo_matrix((np.ones(6 * len(T)), (np.r_[T[:, 0], T[:, 1], T[:, 2], T[:, 1], T[:, 2], T[:, 0]],
                            np.r_[T[:, 1], T[:, 2], T[:, 0], T[:, 0], T[:, 1], T[:, 2]])), shape=(n, n)).tocsr()
        known = ~lone
        for _ in range(50):
            sm_ = A_ @ (U * known[:, None]); cnt_ = A_ @ known.astype(float); ok_ = lone & (cnt_ > 0)
            U[ok_] = sm_[ok_] / cnt_[ok_, None]; known = known | ok_
            if known.all(): break
    f0 = int(folded(U, T).sum())
    U = untangle(U, T[keep], isb)
    Es_ = np.sort(np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]], 1); us_, cs_ = np.unique(Es_, axis=0, return_counts=True)
    bv_ = np.unique(us_[cs_ == 1]); bdeg = np.bincount(us_[cs_ == 1].ravel(), minlength=n)
    covered = np.zeros(n, bool); covered[b] = True
    for h in holes: covered[h] = True
    print(f"   topology: V {n} E {len(us_)} F {len(T)} chi {n - len(us_) + len(T)} (disk with {len(holes)} holes wants {1 - len(holes)}), "
          f"non-manifold edges {int((cs_ > 2).sum())}, pinch points {int((bdeg > 2).sum())}, border points not pinned/hole {int((~covered[bv_]).sum())}")
    Ed = np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]; ud, cd = np.unique(Ed, axis=0, return_counts=True)
    print(f"   winding: {int((cd > 1).sum())} directed edges used twice (faces wound against their neighbours)")
    if UV_FIT > 0: FIT_T = T[keep]; U = fit3d(V[verts, :3], U, isb, UV_FIT, jump=jump); FIT_T = None
    fb = folded(U, T[keep]); f1 = int(fb.sum())
    print(f"   folded faces: harmonic {f0}, after untangle + 3D fit {f1} (plus {int((~keep).sum())} handle-strip faces moved to the lining)")
    HARM_KEEP[0] = keep; T = T[keep]
    if f1:
        c_ = X[T[fb]].mean(1); kk = np.round(c_ / 0.03).astype(int); uq, cn = np.unique(kk, axis=0, return_counts=True)
        print("      where (3 cm cells):", [(tuple((uq[t] * 0.03).round(2)), int(cn[t])) for t in np.argsort(-cn)[:6]])
    return verts, U, f1
HARM_KEEP = [None]
def snap(U, T, b, B, rounds=6):
    """outline points the springs left short of their target move onto it where no face round them turns over"""
    sg = np.sign(np.median(uv_area(U, T))); vf = {}
    for f_, t in enumerate(T):
        for v in t: vf.setdefault(int(v), []).append(f_)
    U = U.copy()
    for _ in range(rounds):
        moved = 0
        for v, tgt in zip(b, B):
            d = tgt - U[v]
            if np.hypot(*d) < 0.05 or int(v) not in vf: continue
            fs = T[vf[int(v)]]
            for lam in (1.0, 0.5, 0.25):
                old = U[v].copy(); U[v] = old + lam * d
                if (sg * uv_area(U, fs) > 0).all(): moved += 1; break
                U[v] = old
        if not moved: break
    return U
def slim_panel(V, X, T, n, b, bxy, holes, verts, jump):
    global FIT_T
    U, keep, _ = uvsolve.solve_cs(X, T, b, bxy, holes, log=print, iters=int(env("SLIM_IT", "150")))
    used = np.zeros(n, bool); used[T[keep].ravel()] = True
    lone = ~used
    if lone.any():                                         # points only on the left-out strips: their neighbours' mean
        A_ = sp.coo_matrix((np.ones(6 * len(T)), (np.r_[T[:, 0], T[:, 1], T[:, 2], T[:, 1], T[:, 2], T[:, 0]],
                            np.r_[T[:, 1], T[:, 2], T[:, 0], T[:, 0], T[:, 1], T[:, 2]])), shape=(n, n)).tocsr()
        known = ~lone
        for _ in range(50):
            sm_ = A_ @ (U * known[:, None]); cnt_ = A_ @ known.astype(float); ok_ = lone & (cnt_ > 0)
            U[ok_] = sm_[ok_] / cnt_[ok_, None]; known = known | ok_
            if known.all(): break
        if not known.all():                                # islands with no solved neighbour: nearest solved point
            _, nn = cKDTree(X[known]).query(X[~known]); U[~known] = U[known][nn]
            print(f"   {int((~known).sum())} island points took the UV of their nearest solved point")
    U[b[~used[b]]] = bxy[~used[b]]
    Tk = T[keep]; off0 = np.linalg.norm(U[b] - bxy, axis=1)
    U = snap(U, Tk, b, bxy); off = np.linalg.norm(U[b] - bxy, axis=1)
    a3 = np.linalg.norm(np.cross(X[Tk[:, 1]] - X[Tk[:, 0]], X[Tk[:, 2]] - X[Tk[:, 0]]), axis=1); deg = a3 < 1e-3 * np.median(a3)
    f0 = folded(U, Tk)
    isb = np.zeros(n, bool); isb[b] = True
    if UV_FIT > 0: FIT_T = Tk; U = fit3d(X, U, isb, UV_FIT, jump=jump); FIT_T = None
    fb = folded(U, Tk)
    print(f"   SLIM: outline off by mean {off0.mean():.2f} px before the snap, after: mean {off.mean():.2f}, p99 {np.percentile(off, 99):.1f}, max {off.max():.1f} px")
    print(f"   folded faces: {int(f0.sum())} after SLIM, {int(fb.sum())} after the 3D fit, of which {int((fb & deg).sum())} are flat Tripo slivers "
          f"(plus {int((~keep).sum())} tunnel-strip faces moved to the lining)")
    if fb.any():
        c_ = X[Tk[fb & ~deg]].mean(1) if (fb & ~deg).any() else X[Tk[fb]].mean(1)
        kk = np.round(c_ / 0.03).astype(int); uq, cn = np.unique(kk, axis=0, return_counts=True)
        print("      where (3 cm cells):", [(tuple((uq[t] * 0.03).round(2)), int(cn[t])) for t in np.argsort(-cn)[:6]])
    HARM_KEEP[0] = keep; FOLDS[0] = (int(fb.sum()), int((fb & deg).sum()), float(np.percentile(off, 99)), float(off.max()))
    return verts, U, int(fb.sum())
FOLDS = [None]; FOLD_REPORT = {}
DUMPN = [0]
def strips_to_lining(m, lining):
    """the handle-cut strips leave the panel for its lining (they sit in the armpit crease / tunnels)"""
    fi = np.where(m)[0][~HARM_KEEP[0]]; lab[fi] = lining; return len(fi)
def runs_of(types, short=45):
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
            if k_ > 1 and (ln < 4 or (ln < short and pt == nt) or (t == 5 and ln < 20)):
                for e in range(a, a + ln): types[e % n] = pt
                done = False; break
        if done: return r
    return split()
def unfold(vs, U, fmask, fixed, rings=4, rounds=6):
    """Local repair of folded UV (faces whose UV winding is against the panel's): the folded faces plus a few rings
    round them are re-solved as a Tutte (uniform) map with everything outside the patch held. fixed: pattern edges."""
    idx_ = np.full(len(V), -1); idx_[vs] = np.arange(len(vs)); T_ = idx_[F[fmask]]
    E_ = np.unique(np.sort(np.r_[T_[:, [0, 1]], T_[:, [1, 2]], T_[:, [2, 0]]], 1), axis=0)
    A_ = sp.coo_matrix((np.ones(2 * len(E_)), (np.r_[E_[:, 0], E_[:, 1]], np.r_[E_[:, 1], E_[:, 0]])), shape=(len(vs),) * 2).tocsr()
    for r_ in range(rounds):
        a_ = U[T_[:, 1]] - U[T_[:, 0]]; b_ = U[T_[:, 2]] - U[T_[:, 0]]; ar_ = a_[:, 0] * b_[:, 1] - a_[:, 1] * b_[:, 0]
        bad_ = ar_ * np.sign(np.median(ar_)) <= 0
        if not bad_.any(): break
        reg = np.zeros(len(vs), bool); reg[T_[bad_].ravel()] = True
        for _ in range(rings + 2 * r_): reg = reg | (A_ @ reg.astype(float) > 0)
        reg &= ~fixed
        fr_ = np.where(reg)[0]; hd = np.where(~reg)[0]
        if not len(fr_): break
        dg_ = np.asarray(A_.sum(1)).ravel(); Lp_ = (sp.diags(dg_) - A_).tocsr()
        sol = spl.factorized(Lp_[fr_][:, fr_].tocsc()); rhs = -Lp_[fr_][:, hd] @ U[hd]
        U = U.copy(); U[fr_, 0] = sol(rhs[:, 0]); U[fr_, 1] = sol(rhs[:, 1])
        print(f"   unfold round {r_}: {int(bad_.sum())} folded faces, re-solved {len(fr_)} points")
    return U
UV = np.full((len(V), 2), np.nan); UVS = {}
def map_body(face_label, preset_png, mirror):
    m = lab == face_label; loop = disk_loop(F, m); ek = border_types(m, loop)
    name = {COL: "neck", HEM_F: "hem", HEM_B: "hem", FRONT_IN: "hem", BACK_IN: "hem", LS: "arm+", RS: "arm-",
            SL_OUT[LS]: "arm+", SL_OUT[RS]: "arm-", SL_IN[LS]: "arm+", SL_IN[RS]: "arm-", FRONT: "seam", BACK: "seam"}
    codes = {"neck": 0, "hem": 1, "arm+": 2, "arm-": 3, "seam": 4, "?": 5}; ic = {v: k for k, v in codes.items()}
    left_arm = "arm+" if mirror else "arm-"
    for attempt in range(2):
        n = len(loop)
        types = np.array([ek.get((min(loop[i], loop[(i + 1) % n]), max(loop[i], loop[(i + 1) % n])), -1) for i in range(n)])
        r = runs_of(np.array([codes[name.get(t, "?")] for t in types])); r = [(ic[t], a, b) for t, a, b in r]
        print("   runs", [(t, (b - a) % n + 1) for t, a, b in r])
        assert len(r) == 8, "expected 8 boundary runs on a body panel"
        k = [t for t, _, _ in r].index("neck"); r = r[k:] + r[:k]
        if r[2][0] == left_arm: loop = loop[::-1].copy(); continue
        break
    assert r[2][0] != left_arm and r[6][0] == left_arm, f"orientation {[t for t, _, _ in r]}"
    segs, W, H = body_target(preset_png)
    bidx, bxy = [], []
    for (t, a, b), sname in zip(r, ["NL-NR", "NR-SR", "SR-AR", "AR-HR", "HR-HL", "HL-AL", "AL-SL", "SL-NL"]):
        vs = [loop[(a + e) % n] for e in range(((b - a) % n) + 2)]
        xy = resample(segs[sname], arclen(V[vs, :3])); bidx += vs[:-1]; bxy.append(xy[:-1])
    verts, U, flips = harmonic(V, F, m, np.array(bidx), np.concatenate(bxy))
    if env("UNFOLD", "0") == "1":
        fx = np.isin(verts, np.array(bidx)); U = unfold(verts, U, m, fx)
    UV[verts] = U / [W, H]; UVS[face_label] = (verts, U / [W, H])
    strips_to_lining(m, {FRONT: FRONT_IN, BACK: BACK_IN}[face_label]); FOLD_REPORT[face_label] = FOLDS[0]
    print(f"   mapped {len(verts)} verts, flipped faces {flips}")
print("front:"); map_body(FRONT, f"{preset}/front.png", mirror=False)
print("back:"); map_body(BACK, f"{preset}/back.png", mirror=True)

# ---------- 14. sleeves: the outside is a disk (cuff, seam side, armhole, seam side). Its border is pinned to the
# pattern outline like the tee's sewn sleeve (cuff -> hem row, seam sides -> the side edges, armhole -> cap curve), by
# length along the cloth, and the inside is the clamped-cotan harmonic map, then the fold-safe 3D refit
def sleeve_target(path):
    xy, W, H = outline(path)
    im = np.array(Image.open(path).convert("RGBA"))[:, :, 3] > 128
    ys, xs = np.where(im); cnt = im.sum(1); yh = ys.max()
    while yh > 0 and cnt[yh] < 0.97 * cnt[max(yh - 30, 0)]: yh -= 1
    rw = np.where(im[yh])[0]
    P = dict(HL=(rw.min(), yh), HR=(rw.max(), yh), UL=(xs.min(), ys[xs == xs.min()].mean()), UR=(xs.max(), ys[xs == xs.max()].mean()))
    L = {k: int(np.argmin(np.hypot(xy[:, 0] - v[0], xy[:, 1] - v[1]))) for k, v in P.items()}
    if ordered(xy, ["UL", "UR", "HR", "HL"], L) != ["UL", "UR", "HR", "HL"]:
        xy = xy[::-1].copy(); L = {k: int(np.argmin(np.hypot(xy[:, 0] - v[0], xy[:, 1] - v[1]))) for k, v in P.items()}
    seg = {"cap": cyc(xy, L["UL"], L["UR"]), "right": cyc(xy, L["UR"], L["HR"]), "hem": cyc(xy, L["HR"], L["HL"]), "left": cyc(xy, L["HL"], L["UL"])}
    assert seg["cap"][:, 1].min() < 0.2 * H, "sleeve outline order"
    return seg, W, H
def to_hull(P):
    """each point moved to the nearest point of the convex hull's outline (concave stretches become straight)"""
    from scipy.spatial import ConvexHull
    hv = ConvexHull(P).vertices; A = P[hv]; B = np.roll(A, -1, 0); Q = P.copy(); best = np.full(len(P), np.inf)
    for a, b in zip(A, B):
        d = b - a; t = np.clip(((P - a) @ d) / (d @ d + 1e-20), 0, 1); C = a + t[:, None] * d
        dd = np.linalg.norm(P - C, axis=1); k = dd < best; best[k] = dd[k]; Q[k] = C[k]
    return Q
def cuff_rows(s, m, verts, U, yh, pinned, g0=float(env("CUFF_G0", "0.10")), g1=float(env("CUFF_G1", "0.24"))):
    """as the tee (SLEEVE_V=cuff): near the cuff the pattern's rows follow the cuff at one px/m scale all round, so
    stripes run parallel to the cuff at an even width; blended into the solved map between g0 and g1 up the sleeve"""
    cuffv = np.array(sorted(seam_info[s]["cuff"] & set(verts.tolist())))
    g = geodesic(V, F, m, cuffv)[verts]; ok = np.isfinite(g)
    sel = ok & (g > 0.01) & (g < g0); sc = np.median((yh - U[sel, 1]) / g[sel])
    w = np.clip((g - g0) / (g1 - g0), 0, 1); w = w * w * (3 - 2 * w); w[~ok] = 1
    out = U.copy(); out[:, 1] = w * U[:, 1] + (1 - w) * (yh - sc * g); out[pinned] = U[pinned]
    ps = pinned & sel & (g > 0.03)
    print(f"   cuff rows: seam-side outline scale {np.median((yh - U[ps, 1]) / g[ps]):.0f} px/m vs {sc:.0f} inside")
    idx = np.full(len(V), -1); idx[verts] = np.arange(len(verts)); T_ = idx[F[m]]; T_ = T_[HARM_KEEP[0]]
    base = folded(U, T_); moved = w < 1
    for _ in range(200):
        bad_ = folded(out, T_) & ~base
        if not bad_.any(): break
        vb = np.unique(T_[bad_]); out[vb] = U[vb]
    print(f"   cuff rows: new folds left {int((folded(out, T_) & ~base).sum())}, faces folded before and fixed {int((base & ~folded(out, T_)).sum())}")
    dv = np.abs(out[:, 1] - U[:, 1])
    print(f"   cuff rows: {sc:.0f} px/m, {int(moved.sum())} points blended, moved px median {np.median(dv[moved]):.1f}, "
          f"max {dv.max():.1f}, folded {int(folded(U, T_).sum())} -> {int(folded(out, T_).sum())}")
    return out
def map_sleeve(s, preset_png):
    m = lab == SL_OUT[s]; info = seam_info[s]; loop = disk_loop(F, m); ek = border_types(m, loop); n = len(loop)
    cps, ogs = info["copies"], info["originals"]
    def etype(i):
        a_, b_ = loop[i], loop[(i + 1) % n]
        if a_ in cps and b_ in cps: return 0
        if a_ in ogs and b_ in ogs: return 1
        return 3 if (a_ in info["cuff"] and b_ in info["cuff"]) else 2
    r = runs_of(np.array([etype(i) for i in range(n)]), short=8)
    print("   runs", [(t, (b - a) % n + 1) for t, a, b in r])
    assert len(r) == 4 and sorted(t for t, _, _ in r) == [0, 1, 2, 3], "expected cuff, seam, armhole, seam"
    k = [t for t, _, _ in r].index(3); r = r[k:] + r[:k]                     # cuff first
    seg, W, H = sleeve_target(preset_png)
    vs = verts_of(F, m)
    for flip in (False, True):
        # walking the loop: cuff, seam, armhole, seam; the pattern walked one way or the other (one is the mirror)
        pats = [seg["hem"], seg["left"], seg["cap"], seg["right"]] if not flip else \
            [seg["hem"][::-1], seg["right"][::-1], seg["cap"][::-1], seg["left"][::-1]]
        bidx, bxy = [], []
        for (t, a, b), poly in zip(r, pats):
            vv = [loop[(a + e) % n] for e in range(((b - a) % n) + 2)]
            xy = resample(poly, arclen(V[vv, :3])); bidx += vv[:-1]; bxy.append(xy[:-1])
        bxy = np.concatenate(bxy)
        if env("CONVEX", "") == "1": bxy = to_hull(bxy)
        verts, U, fl = harmonic(V, F, m, np.array(bidx), bxy, jump=W / 2, quick=True)
        zq = V[verts, 2]; xl = U[:, 0] < 0.4 * W; xr = U[:, 0] > 0.6 * W
        front_left = zq[xl].mean() > zq[xr].mean()
        print(f"   pattern walk {'reversed' if flip else 'forward'}: front on the image-left {front_left}")
        if front_left == (s == LS): break
    verts, U, fl = harmonic(V, F, m, np.array(bidx), bxy, jump=W / 2)
    if env("CUFF_ROWS", "1") == "1": U = cuff_rows(s, m, verts, U, float(seg['hem'][:, 1].mean()) - INSET, np.isin(verts, bidx))
    UV[verts] = U / [W, H]; UVS[SL_OUT[s]] = (verts, U / [W, H])
    strips_to_lining(m, SL_IN[s]); FOLD_REPORT[SL_OUT[s]] = FOLDS[0]
sl_png = {LS: f"{preset}/left_sleeve.png", RS: f"{preset}/right_sleeve.png"}
for s in (LS, RS): print("sleeve", s); map_sleeve(s, sl_png[s])

# ---------- 15. inside layers take the UV of the nearest outside point of their own part; the hem band mirrors
def copy_uv(dst_label, src_label):
    dv = verts_of(F, lab == dst_label); sv, suv = UVS[src_label]
    d, i = cKDTree(V[sv, :3]).query(V[dv, :3], k=6)
    w = 1 / (d + 1e-5); w /= w.sum(1, keepdims=True)
    blend = (suv[i] * w[:, :, None]).sum(1)
    spread = np.ptp(suv[i][:, :, 0], axis=1) > 0.2                         # across the opened sleeve seam: nearest only
    blend[spread] = suv[i[spread, 0]]
    UVS[dst_label] = (dv, blend)
copy_uv(FRONT_IN, FRONT); copy_uv(BACK_IN, BACK); copy_uv(SL_IN[LS], SL_OUT[LS]); copy_uv(SL_IN[RS], SL_OUT[RS])
LIN_PIN = {}
for s in (LS, RS):
    # the lining's own seam points sit where both sides of the outside seam do: each takes the outside point (of the
    # two at that place) whose u matches the rest of its own faces
    dv, uv_ = UVS[SL_IN[s]]; pos = {v: k for k, v in enumerate(dv)}; sv, suv = UVS[SL_OUT[s]]
    lsm = np.array([v for v in seam_info[s]["lining_seam"] if v in pos]); onl = np.zeros(len(V), bool); onl[lsm] = True
    tree = cKDTree(V[sv, :3]); fl_ = F[lab == SL_IN[s]]
    for _ in range(2):
        for v in lsm:
            nb = np.unique(fl_[(fl_ == v).any(1)]); nb = nb[~onl[nb]]
            if not len(nb): continue
            um = np.median(uv_[[pos[w] for w in nb], 0])
            d_, i_ = tree.query(V[v, :3], k=8); c_ = suv[i_]
            uv_[pos[v]] = c_[np.argmin(np.abs(c_[:, 0] - um) + 1e3 * (d_ - d_.min()))]
    # points next to the seam that took the far side's u: their faces' majority side
    for _ in range(3):
        bad = 0
        for f_ in np.where(np.ptp(uv_[np.vectorize(pos.get)(fl_), 0], axis=1) > 0.5)[0]:
            ids = [pos[w] for w in fl_[f_]]; uu = uv_[ids, 0]; med = np.median(uu)
            for k_, w in zip(ids, fl_[f_]):
                if abs(uu[list(ids).index(k_)] - med) > 0.5:
                    d_, i_ = tree.query(V[w, :3], k=12); c_ = suv[i_]; uv_[k_] = c_[np.argmin(np.abs(c_[:, 0] - med))]; bad += 1
        if not bad: break
    UVS[SL_IN[s]] = (dv, uv_); LIN_PIN[SL_IN[s]] = onl[dv]
for hl, src_l in ((HEM_F, FRONT), (HEM_B, BACK)):
    dv = verts_of(F, lab == hl); sv, suv = UVS[src_l]
    q = V[dv, :3].copy(); yc = ycut_of(q); q[:, 1] = yc + np.abs(yc - q[:, 1])
    d_, i_ = cKDTree(V[sv, :3]).query(q, k=6); w = 1 / (d_ + 1e-5); w /= w.sum(1, keepdims=True)
    UVS[hl] = (dv, (suv[i_] * w[:, :, None]).sum(1))
if UV_FIT > 0:
    for L_ in (FRONT_IN, BACK_IN, HEM_F, HEM_B, SL_IN[LS], SL_IN[RS]):
        dv, uv_ = UVS[L_]
        if len(dv) >= 4: UVS[L_] = (dv, fit3d(V[dv, :3], uv_, LIN_PIN.get(L_, np.zeros(len(dv), bool)), UV_FIT, jump=0.3))
# collar: u round the neck (seam at the back centre), v top to bottom
cv = verts_of(F, lab == COL); c0 = V[cv, :3].mean(0)
UV[cv, 0] = 0.5 + np.arctan2(V[cv, 0] - c0[0], V[cv, 2] - c0[2]) / (2 * np.pi)
yy = V[cv, 1]; UV[cv, 1] = 1 - (yy - yy.min()) / (yy.max() - yy.min()); UVS[COL] = (cv, UV[cv].copy())

# ---------- 16. write one mesh per layout part (orientation and scale as the tee: 0.75 m tall, centred, front +Z)
groups = {"front_body": [FRONT_IN, HEM_F, FRONT], "back_body": [BACK_IN, HEM_B, BACK],
          "left_sleeve": [SL_IN[LS], SL_OUT[LS]], "right_sleeve": [SL_IN[RS], SL_OUT[RS]], "collar": [COL]}
y0 = V[:, 1].min(); H3 = V[:, 1].max() - y0; SCALE = 0.75 / H3
cx = (V[:, 0].max() + V[:, 0].min()) / 2; czz = (V[:, 2].max() + V[:, 2].min()) / 2
ins = np.zeros(len(V), bool)
for L in (FRONT_IN, BACK_IN, SL_IN[LS], SL_IN[RS]): ins[verts_of(F, lab == L)] = True
for L in (FRONT, BACK, HEM_F, HEM_B, SL_OUT[LS], SL_OUT[RS], COL): ins[verts_of(F, lab == L)] = False
meshes, materials = [], []; total = 0
for k, (name, labs) in enumerate(groups.items()):
    sub = F[np.isin(lab, labs)]; vs, inv = np.unique(sub, return_inverse=True); idx = inv.reshape(-1, 3)
    pos = (V[vs, :3] - [cx, y0, czz]) * SCALE
    nrm = V[vs, 3:6] / (np.linalg.norm(V[vs, 3:6], axis=1, keepdims=True) + 1e-20)
    uv = np.full((len(vs), 2), np.nan); where = np.full(len(V), -1); where[vs] = np.arange(len(vs))
    for L in labs:
        lv, luv = UVS[L]; ok_ = where[lv] >= 0; uv[where[lv[ok_]]] = luv[ok_]
    bad = int(np.isnan(uv[:, 0]).sum()); uv = np.nan_to_num(uv, nan=0.5)
    inside = ins[vs].astype(np.float32)
    if name == "collar":                                   # faces across the back seam: lift their low u by 1
        fu = uv[idx, 0]; wrap = (fu.max(1) - fu.min(1)) > 0.5
        for f_ in np.where(wrap)[0]:
            for c in range(3):
                if uv[idx[f_, c], 0] < 0.5:
                    uv = np.r_[uv, (uv[idx[f_, c]] + [1, 0])[None]]; pos = np.r_[pos, pos[idx[f_, c]][None]]
                    nrm = np.r_[nrm, nrm[idx[f_, c]][None]]; inside = np.r_[inside, np.float32(0)]; idx[f_, c] = len(uv) - 1
    if name != "collar":
        # a face that spans a large part of the canvas has a corner that took the UV of the wrong place (a lining
        # corner next to the underarm seam copies the other side, a point on a tunnel strip, an island): each odd corner
        # gets a copy of the nearest outside point whose UV agrees with what the cloth around the face shows
        ov = np.where(inside < 0.5)[0]; tree_o = cKDTree(pos[ov]); n_fix = 0
        def mode_uv(Q):
            dd = np.abs(Q[:, None, :] - Q[None, :, :]).max(2); return Q[np.argmax((dd < 0.08).sum(1))]
        for _ in range(3):
            spn_ = np.maximum(np.ptp(uv[idx, 0], axis=1), np.ptp(uv[idx, 1], axis=1)); wrap = np.where(spn_ > 0.3)[0]
            if not len(wrap): break
            for f_ in wrap:
                _, nn = tree_o.query(pos[idx[f_]].mean(0), k=min(30, len(ov))); ref = mode_uv(uv[ov[nn]])
                for c in range(3):
                    vv = idx[f_, c]
                    if np.abs(uv[vv] - ref).max() > 0.12:
                        _, cand = tree_o.query(pos[vv], k=min(400, len(ov))); cand = ov[cand]
                        ok_ = cand[np.abs(uv[cand] - ref).max(1) < 0.08]
                        new_uv = uv[ok_[0]] if len(ok_) else ref
                        uv = np.r_[uv, new_uv[None]]; pos = np.r_[pos, pos[vv][None]]; nrm = np.r_[nrm, nrm[vv][None]]
                        inside = np.r_[inside, inside[vv]]; idx[f_, c] = len(uv) - 1; n_fix += 1
        fu = uv[idx, 0]; ins_f = inside[idx].max(1) > 0.5; spn = np.ptp(fu, axis=1) > 0.5
        print(f"   {name}: {n_fix} odd corners re-taken; u-span > 0.5 left: outside {int((spn & ~ins_f).sum())}, lining {int((spn & ins_f).sum())}")
    total += len(idx)
    print(f"{name:13s} verts {len(pos):6d} faces {len(idx):6d}  uv missing {bad}  inside {int(inside.sum())}")
    meshes.append(dict(name=name, pos=pos, nrm=nrm, uv=uv, idx=idx, material=k, inside=inside))
    materials.append({"name": name, "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 0.85}})
print("total faces", total)
print("fold report (folded, of which flat slivers, outline p99 px, outline max px):", {k: v for k, v in FOLD_REPORT.items()})
extras = {"shuzee": {"garment": "long-sleeve round-neck jersey", "layout": "Women V-Neck Long Sleeve",
          "parts": {"front_body": "Front body (side panels joined in)", "back_body": "Back body", "left_sleeve": "Left sleeve (wearer's left, +X)",
                    "right_sleeve": "Right sleeve (wearer's right, -X)", "collar": "trim (round neck rib)"},
          "uv": "UV (0,0) = top-left of the part's canvas (flipY false). Each panel's edges are pinned to the layout's pattern piece; the pattern's V neckline takes the round neck; the inside takes the same design.",
          "units": "metres, Y up, front faces +Z"}}
glb.write(out, meshes, materials, extras=extras)
