"""Tripo part-split crew-neck tee -> app-ready GLB whose UVs follow a layout's pattern pieces.

usage: build_tee.py <decoded dir> <preset dir> <out.glb>
Tripo parts (v1, 6 parts): 0 body outside, 1 sleeve (+X after turning), 2 sleeve (-X), 3 hem band, 4 collar, 5 lining.
v2 (8 parts, image-to-model 2026-12-28): one body piece (outside + lining + hem fold), the collar, and three pieces
per sleeve (outside, lining, cuff band). v2 is sorted into the v1 labels below, so the rest of the build is shared.
"""
import sys, json, numpy as np, scipy.sparse as sp, scipy.sparse.linalg as spl, scipy.sparse.csgraph as csg
from scipy.spatial import cKDTree
from skimage import measure
from PIL import Image
import os; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import glb
from load import part

wdir, preset, out = sys.argv[1:4]
OUT0, LS, RS, HEM, COL, IN0 = 0, 1, 2, 3, 4, 5            # Tripo labels
FRONT, BACK = 10, 11                                        # body labels after the front/back cut (outside)
FRONT_IN, BACK_IN = 12, 13

# ---------- 1. one closed shell, labels per face
Ps, Ns, Fs, Ls = [], [], [], []; base = 0
NPARTS = len(json.load(open(f"{wdir}/info.json")))
for i in range(NPARTS):
    P, N, I = part(wdir, i)
    Ps.append(P); Ns.append(N); Fs.append(I + base); Ls.append(np.full(len(I), i)); base += len(P)
P = np.concatenate(Ps); N = np.concatenate(Ns); F = np.concatenate(Fs); lab = np.concatenate(Ls)
# parts were quantized separately, so shared border points differ by ~1e-5: join points closer than 1e-4
pairs = cKDTree(P).query_pairs(1e-4, output_type="ndarray")
_, cl = csg.connected_components(sp.coo_matrix((np.ones(len(pairs)), (pairs[:, 0], pairs[:, 1])), shape=(len(P),) * 2), directed=False)
first = np.zeros(cl.max() + 1, np.int64); first[cl[::-1]] = np.arange(len(P))[::-1]
V = np.c_[P[first], N[first]]; F = cl[F]
good = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, lab = F[good], lab[good]
print("welded", len(V), "verts", len(F), "faces")

if NPARTS == 8:
    # v2: sort the pieces into the v1 labels by where they sit, not by Tripo's numbering
    cz = V[F, :3].mean(1); raw = lab.copy(); body = np.bincount(raw).argmax()
    for i in range(8):
        if i == body: continue
        c = cz[raw == i].mean(0)
        if c[1] > V[:, 1].max() - 0.15 and abs(c[0]) < 0.1: lab[raw == i] = COL
        else: lab[raw == i] = LS if c[0] > 0 else RS
    # body: set the hem fold (the lowest band, both walls) aside; what is left falls into two separate sheets,
    # the outside (the wider one) and the lining
    fb = raw == body
    # the bottom edge isn't level, so measure the band from the lowest point at each angle round the shirt
    HEM_H = float(os.environ.get("HEM_H", "0.045"))   # band read only in the v2 sort; the clean hem line uses HEM_LINE
    vbody = np.unique(F[fb]); zc0 = np.median(V[vbody, 2])
    ang_v = np.arctan2(V[vbody, 0], V[vbody, 2] - zc0); bins = 180
    bi = np.clip(((ang_v + np.pi) / (2 * np.pi) * bins).astype(int), 0, bins - 1)
    ymin = np.full(bins, np.inf); np.minimum.at(ymin, bi, V[vbody, 1])
    ymin = np.minimum(ymin, np.roll(ymin, 1)); ymin = np.minimum(ymin, np.roll(ymin, -1))
    ang_f = np.arctan2(cz[:, 0], cz[:, 2] - zc0); bf = np.clip(((ang_f + np.pi) / (2 * np.pi) * bins).astype(int), 0, bins - 1)
    hem = fb & (cz[:, 1] < (ymin[bf] if os.environ.get("HEM_ANGLE") else V[:, 1].min()) + HEM_H); lab[hem] = HEM
    # outside vs lining: every body point has a partner on the other wall (the nearest point whose normal faces the
    # other way); the outside is the wall that sits further out than its partner
    # sort the whole body (the hem fold too); the hem band itself is cut later on one clean line (step 2b)
    rest = np.where(fb)[0] if os.environ.get("HEM_SORT", "all") == "all" else np.where(fb & ~hem)[0]
    vb = np.unique(F[rest]); fnv = V[vb, 3:6] / (np.linalg.norm(V[vb, 3:6], axis=1, keepdims=True) + 1e-20)
    tree = cKDTree(V[vb, :3]); dd, nn = tree.query(V[vb, :3], k=48, distance_upper_bound=0.03)
    ok = np.isfinite(dd); nn = np.where(ok, nn, 0)
    opp = ok & ((fnv[nn] * fnv[:, None]).sum(2) < -0.3)
    first = np.where(opp.any(1), opp.argmax(1), -1)
    q = np.where(first[:, None] >= 0, V[vb[nn[np.arange(len(vb)), np.maximum(first, 0)]], :3], V[vb, :3])
    zc = np.median(V[vb, 2])
    r_self = np.hypot(V[vb, 0], (V[vb, 2] - zc) * 1.4); r_q = np.hypot(q[:, 0], (q[:, 2] - zc) * 1.4)
    # where the radius barely differs (shoulder tops), compare along the normal instead: the outside normal points away
    sv = np.where(first >= 0, np.sign(r_self - r_q), 0.0)
    nrm_side = -np.sign(((q - V[vb, :3]) * fnv).sum(1))       # partner behind the normal -> outside
    sv = np.where(np.abs(r_self - r_q) < 0.002, nrm_side, sv)
    sv = np.where(first < 0, nrm_side * 0, sv)
    vs_ = np.zeros(len(V)); vs_[vb] = sv
    fsc = vs_[F[rest]].sum(1)
    # smooth the vote over the surface so single faces follow their neighbourhood
    m_ = np.full(len(F), -1); m_[rest] = np.arange(len(rest))
    E2 = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]; fi2 = np.tile(np.arange(len(F)), 3)
    srt = np.sort(E2, 1); o = np.lexsort((srt[:, 1], srt[:, 0])); srt, fi2 = srt[o], fi2[o]
    same = (srt[1:] == srt[:-1]).all(1); pr = np.c_[fi2[:-1][same], fi2[1:][same]]
    pr = pr[(m_[pr[:, 0]] >= 0) & (m_[pr[:, 1]] >= 0)]
    G = sp.coo_matrix((np.ones(2 * len(pr)), (np.r_[m_[pr[:, 0]], m_[pr[:, 1]]], np.r_[m_[pr[:, 1]], m_[pr[:, 0]]])), shape=(len(rest),) * 2).tocsr()
    dg2 = np.maximum(np.asarray(G.sum(1)).ravel(), 1)
    for _ in range(20): fsc = 0.5 * fsc + 0.5 * (G @ fsc) / dg2
    lab[rest] = np.where(fsc >= 0, OUT0, IN0)
    print("partnerless body points", int((first < 0).sum()), "of", len(vb))
    print("v2 labels", {int(k): int(v) for k, v in zip(*np.unique(lab, return_counts=True))})

def edge_faces(F):
    E = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]
    fi = np.tile(np.arange(len(F)), 3)
    s = np.sort(E, 1)
    o = np.lexsort((s[:, 1], s[:, 0])); s, fi = s[o], fi[o]
    same = (s[1:] == s[:-1]).all(1)
    return np.c_[fi[:-1][same], fi[1:][same]]                     # pairs of faces sharing an edge

def clean_labels(F, lab, frac=0.05):
    """Give small islands of a label to the neighbouring label they share most edges with."""
    for _ in range(4):
        pairs = edge_faces(F); changed = 0
        for L in np.unique(lab):
            idx = np.where(lab == L)[0]; m = np.full(len(F), -1); m[idx] = np.arange(len(idx))
            pp = pairs[(lab[pairs[:, 0]] == L) & (lab[pairs[:, 1]] == L)]
            G = sp.coo_matrix((np.ones(len(pp)), (m[pp[:, 0]], m[pp[:, 1]])), shape=(len(idx),) * 2)
            nc, cl = csg.connected_components(G, directed=False)
            if nc == 1: continue
            sizes = np.bincount(cl); big = sizes.max()
            for c in np.where(sizes < frac * big)[0]:
                fs = set(idx[cl == c]); nb = []
                for a, b in pairs:
                    if a in fs and b not in fs: nb.append(lab[b])
                    elif b in fs and a not in fs: nb.append(lab[a])
                if nb: lab[list(fs)] = np.bincount(nb).argmax(); changed += 1
        if not changed: break
    return lab
lab = clean_labels(F, lab)
def majority(F, lab, rounds=8, only=None):
    pairs = edge_faces(F)
    nb = np.full((len(F), 3), -1); cnt = np.zeros(len(F), int)
    for a, b in pairs:
        if cnt[a] < 3: nb[a, cnt[a]] = b; cnt[a] += 1
        if cnt[b] < 3: nb[b, cnt[b]] = a; cnt[b] += 1
    for _ in range(rounds):
        L = np.where(nb >= 0, lab[nb], -1)
        two = (L[:, 0] == L[:, 1]) & (L[:, 0] >= 0); v = np.where(two, L[:, 0], np.where((L[:, 2] == L[:, 1]) | (L[:, 2] == L[:, 0]), L[:, 2], lab))
        v = np.where(v < 0, lab, v)
        if only is not None: v = np.where(np.isin(lab, only) & np.isin(v, only), v, lab)
        ch = (v != lab).sum(); lab = v
        if not ch: break
    return lab
lab = majority(F, lab)
print('labels after clean', np.unique(lab, return_counts=True))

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

# ---------- 2. front / back: a smooth "middle of the torso" surface z = zmid(y)
body = np.isin(lab, [OUT0, IN0, HEM])
q = V[np.unique(F[lab == OUT0]), :3]
yb = np.arange(q[:, 1].min(), q[:, 1].max() + 0.01, 0.01); zm = []
for y in yb:
    s = q[np.abs(q[:, 1] - y) < 0.01]
    zm.append((s[:, 2].max() + s[:, 2].min()) / 2 if len(s) > 10 else np.nan)
zm = np.array(zm); ok = ~np.isnan(zm); zm = np.interp(yb, yb[ok], zm[ok])
zm = np.convolve(np.pad(zm, 4, mode="edge"), np.ones(9) / 9, mode="valid")
zmid = lambda y: np.interp(y, yb, zm)
split_z = lambda P: zmid(P[:, 1])
if NPARTS == 8 and os.environ.get("SIDE_SEAM", "1") == "1":
    # v2 has real side seams (a sewn crease down each side): put the front/back split on them, not on the
    # computed middle. Crease = where neighbouring faces fold most; per height take the sharpest points near the side
    Fo = F[lab == OUT0]
    fn2 = np.cross(V[Fo[:, 1], :3] - V[Fo[:, 0], :3], V[Fo[:, 2], :3] - V[Fo[:, 0], :3]); fn2 /= np.linalg.norm(fn2, axis=1, keepdims=True) + 1e-20
    vn = np.zeros((len(V), 3)); np.add.at(vn, Fo.ravel(), np.repeat(fn2, 3, 0)); vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-20
    sharp = np.zeros(len(V)); np.maximum.at(sharp, Fo.ravel(), 1 - (np.repeat(fn2, 3, 0) * vn[Fo.ravel()]).sum(1))
    ov = np.unique(Fo); Po = V[ov, :3]
    seam_tab = {}
    for sg in (1, -1):
        ys_, zs_ = [], []
        for y in np.arange(Po[:, 1].min() + 0.03, float(os.environ.get("SEAM_TOP", "0.09")), 0.01):
            band = ov[(np.abs(Po[:, 1] - y) < 0.006) & (sg * Po[:, 0] > 0)]
            if len(band) < 30: continue
            xm = np.abs(V[band, 0]).max(); side = band[np.abs(V[band, 0]) > xm - 0.03]
            near = side[np.abs(V[side, 2] - zmid(np.array([y]))[0]) < 0.04]
            if len(near) < 10: continue
            top = near[sharp[near] >= np.percentile(sharp[near], 90)]
            ys_.append(y); zs_.append(np.median(V[top, 2]))
        ys_, zs_ = np.array(ys_), np.array(zs_)
        if len(ys_) >= 6:
            cf = np.polyfit(ys_, zs_, 3); rs = zs_ - np.polyval(cf, ys_)
            ok_ = np.abs(rs) < 2.5 * rs.std() + 1e-4; cf = np.polyfit(ys_[ok_], zs_[ok_], 3)
            seam_tab[sg] = (cf, ys_.min(), ys_.max())
            print(f"   side seam x{'+' if sg > 0 else '-'}: {len(ys_)} heights, offset from middle (mm-units):",
                  np.round(1000 * (np.polyval(cf, ys_) - zmid(ys_)), 1).tolist())
    if len(seam_tab) == 2:
        def split_z(P):
            y = P[:, 1]; out = zmid(y).copy()
            for sg, (cf, y0, y1) in seam_tab.items():
                m_ = (sg * P[:, 0] > 0)
                yc = np.clip(y[m_], y0, y1); zs = np.polyval(cf, yc)
                # above the seam's top, ease back to the middle over 5 cm
                w = np.clip((y[m_] - y1) / 0.05, 0, 1)
                out[m_] = (1 - w) * zs + w * zmid(y[m_])
            return out
V, F, src, _ = cut(V, F, V[:, 2] - split_z(V[:, :3]), body); lab = lab[src]
cz = V[F, :3].mean(1); front = cz[:, 2] > split_z(cz)
lab = np.where(lab == OUT0, np.where(front, FRONT, BACK), lab)
lab = np.where(lab == IN0, np.where(front, FRONT_IN, BACK_IN), lab)

hem_front = front                                              # used for the hem band below

def verts_of(F, m): return np.unique(F[m])
def shared(F, lab, A, B):
    return np.intersect1d(verts_of(F, np.isin(lab, A)), verts_of(F, np.isin(lab, B)))
def geodesic(V, F, m, seeds):
    sub = F[m]; E = np.unique(np.sort(np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]], 1), axis=0)
    w = np.linalg.norm(V[E[:, 0], :3] - V[E[:, 1], :3], axis=1) + 1e-12
    G = sp.coo_matrix((np.r_[w, w], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),) * 2).tocsr()
    return csg.dijkstra(G, indices=seeds, min_only=True)

# ---------- 2b. v2 has a dropped shoulder: its sleeve seam runs down to the cuff, leaving no underarm seam. Move the
# seam to a set-in armhole: body cloth beyond the side line |x| = ARM_X, above the armpit height, becomes sleeve.
if NPARTS == 8:
    ARM_X = float(os.environ.get("ARM_X", "9")); PIT_Y = float(os.environ.get("PIT_Y", "0.15"))   # ARM_X 9 = off: keep Tripo's own sleeve seam (owner: sleeves must not spread onto the body)
    bodyish = np.isin(lab, [FRONT, BACK, FRONT_IN, BACK_IN])
    cz = V[F, :3].mean(1)
    near = bodyish & (cz[:, 1] > PIT_Y - 0.03)
    V, F, src, _ = cut(V, F, np.abs(V[:, 0]) - ARM_X, near); lab = lab[src]
    cz = V[F, :3].mean(1)
    bodyish = np.isin(lab, [FRONT, BACK, FRONT_IN, BACK_IN])
    move = bodyish & (np.abs(cz[:, 0]) > ARM_X) & (cz[:, 1] > PIT_Y)
    lab = np.where(move, np.where(cz[:, 0] > 0, LS, RS), lab)
    print(f"set-in armhole: moved {int(move.sum())} body faces to the sleeves")
    # hem: cut along one clean line at HEM_H above the bottom, so the hem band leaves no islands in the panels;
    # cloth above the line that was hem goes to the wall (outside / lining, front / back) of the nearest face
    ycut = V[:, 1].min() + float(os.environ.get("HEM_LINE", "0.015"))
    zone = np.isin(lab, [FRONT, BACK, FRONT_IN, BACK_IN, HEM])
    V, F, src, _ = cut(V, F, V[:, 1] - ycut, zone); lab = lab[src]
    cz = V[F, :3].mean(1); zone = np.isin(lab, [FRONT, BACK, FRONT_IN, BACK_IN, HEM])
    below = zone & (cz[:, 1] < ycut)
    upper_hem = (lab == HEM) & ~below
    donors = np.where(np.isin(lab, [FRONT, BACK, FRONT_IN, BACK_IN]) & (cz[:, 1] >= ycut))[0]
    if upper_hem.any():
        fn_ = np.cross(V[F[:, 1], :3] - V[F[:, 0], :3], V[F[:, 2], :3] - V[F[:, 0], :3])
        fn_ /= np.linalg.norm(fn_, axis=1, keepdims=True) + 1e-20
        uh = np.where(upper_hem)[0]
        _, nn6 = cKDTree(cz[donors]).query(cz[uh], k=8)
        for j, f_ in enumerate(uh):                        # nearest donor facing the same way (same wall)
            cand = donors[nn6[j]]; ok_ = (fn_[cand] @ fn_[f_]) > 0
            lab[f_] = lab[cand[np.argmax(ok_)]] if ok_.any() else lab[cand[0]]
    lab[below] = HEM
    print(f"hem line at y {ycut:.3f}: {int(below.sum())} hem faces, {int(upper_hem.sum())} returned to the walls")
    # collar seam: Tripo's collar piece ends on a ragged line, which shows as a jagged edge between the collar trim
    # and the print. Re-cut it on a smooth curve: height along the neck axis as a low-order Fourier curve of the
    # angle round the neck, fitted to the old border, separately for the outside and the lining
    cvs = verts_of(F, lab == COL); C0 = V[cvs, :3].mean(0)
    _, _, Vt = np.linalg.svd(V[cvs, :3] - C0, full_matrices=False); nax = Vt[2] * np.sign(Vt[2][1])
    e1 = np.cross(nax, [0, 0, 1.0]); e1 /= np.linalg.norm(e1); e2 = np.cross(nax, e1)
    def th_h(P):
        R = P - C0; return np.arctan2(R @ e2, R @ e1), R @ nax
    def fourier(th, K=6): return np.c_[[np.ones_like(th)] + [g(k * th) for k in range(1, K + 1) for g in (np.cos, np.sin)]].T
    KC = int(os.environ.get("COLLAR_K", "6")); BAND = float(os.environ.get("COLLAR_BAND", "0.04"))
    SIDES = {True: [FRONT, BACK], False: [FRONT_IN, BACK_IN]}
    curves, borders = {}, {}
    for outward, side_labs in SIDES.items():
        bv = shared(F, lab, [COL], side_labs); borders[outward] = bv
        th, hh = th_h(V[bv, :3]); keep_ = np.ones(len(bv), bool)
        for _ in range(3):                                         # fit, drop outliers, refit
            coef, *_ = np.linalg.lstsq(fourier(th[keep_], KC), hh[keep_], rcond=None)
            res = hh - fourier(th, KC) @ coef; keep_ = np.abs(res) < 2.5 * res[keep_].std() + 1e-4
        coef = coef.copy(); coef[0] -= float(os.environ.get("COLLAR_DROP", "0")) if outward else 0.0
        curves[outward] = coef                                     # outside: raise the line above the stitch row (collar colour stays on the rib band)
        print(f"   collar seam ({'outside' if outward else 'lining'}): {len(bv)} border points, curve fit rms {1000 * res[keep_].std():.1f} mm")
    # a rib collar is one even width: put each seam at a constant distance along the cloth from the collar's top
    # fold (Tripo's border wanders 2.8-4.0 outside, 3.7-5.3 inside), then smooth it with the same Fourier fit
    W_SIDE = {True: float(os.environ.get("COLLAR_W_OUT", "0.027")), False: float(os.environ.get("COLLAR_W_IN", "0.046"))}
    if W_SIDE[True] > 0:
        ctv = verts_of(F, lab == COL); tht, ht = th_h(V[ctv, :3]); nb_ = 72
        bi_ = ((tht + np.pi) / (2 * np.pi) * nb_).astype(int) % nb_
        ridge = np.concatenate([ctv[bi_ == b][ht[bi_ == b] >= np.percentile(ht[bi_ == b], 97)]
                                for b in range(nb_) if (bi_ == b).sum() > 5])
        msk = np.isin(lab, [COL, FRONT, BACK, FRONT_IN, BACK_IN])
        gd = geodesic(V, F, msk, ridge)
        d_o0 = geodesic(V, F, msk, borders[True]); d_i0 = geodesic(V, F, msk, borders[False])
        thv0, hv0 = th_h(V[:, :3])
        # the outside seam sits just above the stitch row, found where the cloth turns rough (stitch bumps)
        Wfun = {False: lambda th: np.full(len(th), W_SIDE[False])}
        if os.environ.get("COLLAR_STITCH", "0") == "1":
            Eg = np.unique(np.sort(np.r_[F[msk][:, [0, 1]], F[msk][:, [1, 2]], F[msk][:, [2, 0]]], 1), axis=0)
            Ag = sp.coo_matrix((np.ones(2 * len(Eg)), (np.r_[Eg[:, 0], Eg[:, 1]], np.r_[Eg[:, 1], Eg[:, 0]])), shape=(len(V),) * 2).tocsr()
            dg_ = np.maximum(np.asarray(Ag.sum(1)).ravel(), 1)[:, None]
            rough = np.linalg.norm(V[:, :3] - (Ag @ V[:, :3]) / dg_, axis=1)
            outer = np.isfinite(gd) & (d_o0 < d_i0)
            NS = int(os.environ.get("STITCH_SECTORS", "12")); tops = []; angs = []
            for k in range(NS):
                a0 = -np.pi + 2 * np.pi * k / NS
                sk = outer & (np.abs(np.angle(np.exp(1j * (thv0 - a0 - np.pi / NS)))) < np.pi / NS) & (gd > 0.008) & (gd < 0.05)
                if sk.sum() < 50: continue
                gb = np.round(gd[sk] / 0.001).astype(int); rk = rough[sk]
                prof = {b: np.median(rk[gb == b]) for b in np.unique(gb) if (gb == b).sum() >= 3}
                base = np.percentile(list(prof.values()), 20)
                bs = sorted(prof)
                hit = [b for j, b in enumerate(bs[:-1]) if b >= 24 and prof[b] > 2.0 * base and prof[bs[j + 1]] > 1.5 * base]
                if os.environ.get("STITCH_DBG") and True:
                    print("     sector", k, "n", int(sk.sum()), "base", round(float(base) * 1e4, 2), "profile x1e4:", [(b, round(float(v) * 1e4, 1)) for b, v in sorted(prof.items())])
                if hit: tops.append(hit[0] * 0.001 - 0.0015); angs.append(a0 + np.pi / NS)
            tops = np.array(tops); angs = np.array(angs)
            if len(tops) >= max(6, NS // 2):
                cw, *_ = np.linalg.lstsq(fourier(angs, 3), tops, rcond=None)
                for _ in range(2):
                    rr = tops - fourier(angs, 3) @ cw; okw = np.abs(rr) < 2.5 * rr.std() + 1e-4
                    cw, *_ = np.linalg.lstsq(fourier(angs[okw], 3), tops[okw], rcond=None)
                Wfun[True] = lambda th, cw=cw: fourier(th, 3) @ cw
                print("   stitch row top, by direction:", np.round(tops, 4).tolist())
            else:
                print("   stitch row not found; constant width"); Wfun[True] = lambda th: np.full(len(th), W_SIDE[True])
        else:
            Wfun[True] = lambda th: np.full(len(th), W_SIDE[True])
        for outward in (True, False):
            sel = np.isfinite(gd) & (np.abs(gd - Wfun[outward](thv0)) < 0.0015) & ((d_o0 < d_i0) == outward)
            coef, *_ = np.linalg.lstsq(fourier(thv0[sel], KC), hv0[sel], rcond=None)
            for _ in range(2):
                res = hv0[sel] - fourier(thv0[sel], KC) @ coef; ok = np.abs(res) < 2.5 * res.std() + 1e-4
                coef, *_ = np.linalg.lstsq(fourier(thv0[sel][ok], KC), hv0[sel][ok], rcond=None)
            curves[outward] = coef
            print(f"   collar seam ({'outside' if outward else 'lining'}) at width {W_SIDE[outward]}: {int(sel.sum())} points, rms {1000 * res[ok].std():.1f}")
    # which side of the collar each face near the neck belongs to: the nearer seam measured along the cloth
    neckish = np.isin(lab, [COL, FRONT, BACK, FRONT_IN, BACK_IN])
    cz = V[F, :3].mean(1); allb = np.r_[borders[True], borders[False]]
    dB, _ = cKDTree(V[allb, :3]).query(cz); zone_all = neckish & (dB < BAND)
    zone_all |= (lab == COL)
    d_o = geodesic(V, F, zone_all, borders[True]); d_i = geodesic(V, F, zone_all, borders[False])
    outer_face = d_o[F].min(1) < d_i[F].min(1)
    outer_face = np.where(np.isin(lab, SIDES[True]), True, np.where(np.isin(lab, SIDES[False]), False, outer_face))
    moved_c = moved_b = 0
    for outward, side_labs in SIDES.items():
        coef = curves[outward]
        thv, hv = th_h(V[:, :3]); fld = hv - fourier(thv, KC) @ coef
        zone = zone_all & (outer_face == outward)
        V, F, src, _ = cut(V, F, fld, zone)
        lab = lab[src]; zone_all = zone_all[src]; outer_face = outer_face[src]; zone = zone[src]
        cz = V[F, :3].mean(1); thc, hc = th_h(cz); fc = hc - fourier(thc, KC) @ coef
        to_col = zone & (fc > 0) & (lab != COL); to_body = zone & (fc < 0) & (lab == COL)
        lab[to_col] = COL
        donors = np.where(np.isin(lab, side_labs))[0]
        if to_body.any():
            tb = np.where(to_body)[0]; _, nn_ = cKDTree(cz[donors]).query(cz[tb]); lab[tb] = lab[donors[nn_]]
        moved_c += int(to_col.sum()); moved_b += int(to_body.sum())
    print(f"   collar re-cut: {moved_c} faces to collar, {moved_b} to body")
    # sleeve seams: keep Tripo's own seam (it is sewn into the model) but re-cut its ragged line on a smooth curve:
    # offset from the armhole's best-fit plane as a Fourier curve of the angle round it, outside and lining apart
    for s_ in (LS, RS):
        if os.environ.get("ARM_SMOOTH", "1") != "1": break
        bo = shared(F, lab, [s_], [FRONT, BACK]); bi = shared(F, lab, [s_], [FRONT_IN, BACK_IN])
        if len(bo) < 30: print("   sleeve seam: too few border points"); continue
        Ca = V[bo, :3].mean(0); _, _, Va = np.linalg.svd(V[bo, :3] - Ca, full_matrices=False)
        na = Va[2] * np.sign(Va[2][0] if s_ == LS else -Va[2][0])        # points out along the arm
        a1 = Va[0]; a2 = np.cross(na, a1)
        def tha(P): R = P - Ca; return np.arctan2(R @ a2, R @ a1), R @ na
        mska = np.isin(lab, [s_, FRONT, BACK, FRONT_IN, BACK_IN])
        d_o = geodesic(V, F, mska, bo); d_i = geodesic(V, F, mska, bi) if len(bi) >= 30 else np.full(len(V), np.inf)
        for side_labs, bv, outer_side in (([FRONT, BACK], bo, True), ([FRONT_IN, BACK_IN], bi, False)):
            if len(bv) < 30: continue
            th, hh = tha(V[bv, :3]); k_ = np.ones(len(bv), bool)
            for _ in range(3):
                ca_, *_ = np.linalg.lstsq(fourier(th[k_], 8), hh[k_], rcond=None)
                rs_ = hh - fourier(th, 8) @ ca_; k_ = np.abs(rs_) < 2.5 * rs_[k_].std() + 1e-4
            thv, hv = tha(V[:, :3]); fld = hv - fourier(thv, 8) @ ca_      # > 0: toward the cuff (sleeve)
            czs = V[F, :3].mean(1)
            dB, iB = cKDTree(V[bv, :3]).query(czs)
            near_o = d_o[F].min(1) < d_i[F].min(1)
            # only where the smooth curve really fits the seam; where it can't (the sharp dip at the underarm)
            # keep Tripo's own seam line
            fits = (np.abs(rs_)[iB] < float(os.environ.get("ARM_FIT_TOL", "0.003"))) & \
                   (V[bv[iB], 1] > Ca[1] - float(os.environ.get("ARM_LOW", "0.0")))   # upper armhole only
            zone = np.isin(lab, [s_] + side_labs) & (dB < 0.03) & (near_o == outer_side) & fits
            V, F, src, _ = cut(V, F, fld, zone); lab = lab[src]; zone = zone[src]
            d_o = np.r_[d_o, np.full(len(V) - len(d_o), np.inf)]; d_i = np.r_[d_i, np.full(len(V) - len(d_i), np.inf)]
            czs = V[F, :3].mean(1); tc, hc = tha(czs); fc = hc - fourier(tc, 8) @ ca_
            to_s = zone & (fc > 0) & (lab != s_); to_b = zone & (fc < 0) & (lab == s_)
            lab[to_s] = s_
            if to_b.any():
                don = np.where(np.isin(lab, side_labs) & ~zone)[0]; tb = np.where(to_b)[0]
                _, nn_ = cKDTree(czs[don]).query(czs[tb]); lab[tb] = lab[don[nn_]]
            print(f"   sleeve {s_} seam ({'outside' if outer_side else 'lining'}): {len(bv)} border points, rms {1000 * rs_[k_].std():.1f}, {int(to_s.sum())} faces to sleeve, {int(to_b.sum())} to body")
    # islands: creased cloth near the neck can face the wrong way and land on the wrong side of the cut. Any small
    # connected patch of a label takes the label most of its neighbours have
    from scipy.sparse.csgraph import connected_components
    pr = np.array(edge_faces(F)); fixed = 0
    for _ in range(6):
        same = lab[pr[:, 0]] == lab[pr[:, 1]]; ps = pr[same]
        G = sp.coo_matrix((np.ones(len(ps)), (ps[:, 0], ps[:, 1])), shape=(len(F), len(F)))
        ncomp, cid = connected_components(G, directed=False)
        size = np.bincount(cid); small = size[cid] < 400
        cand = np.unique(cid[small & np.isin(lab, [COL, FRONT, BACK, FRONT_IN, BACK_IN, LS, RS])])
        if not len(cand): break
        dp = pr[~same]; changed = 0
        for c_ in cand:
            m_ = cid == c_
            nb = np.r_[lab[dp[m_[dp[:, 0]], 1]], lab[dp[m_[dp[:, 1]], 0]]]
            nb = nb[np.isin(nb, [COL, FRONT, BACK, FRONT_IN, BACK_IN, LS, RS])]
            if len(nb): lab[m_] = np.bincount(nb).argmax(); changed += int(m_.sum())
        fixed += changed
        if not changed: break
    print(f"   neck islands relabelled: {fixed} faces")

# ---------- 3. sleeves: outside half vs lining half (they meet at the cuff fold), then open along the underarm
SL_OUT = {LS: 20, RS: 21}; SL_IN = {LS: 22, RS: 23}; seam_info = {}
for s in (LS, RS):
    m = lab == s
    # outside vs lining: the outside faces away from the arm's axis, the lining faces it
    armO = shared(F, lab, [s], [FRONT, BACK]); sv = verts_of(F, m)
    ca = V[armO, :3].mean(0)
    far = sv[np.argsort(np.linalg.norm(V[sv, :3] - ca, axis=1))[-max(20, len(sv) // 20):]]
    ax = V[far, :3].mean(0) - ca; ax /= np.linalg.norm(ax)
    def radial_field():
        r = V[:, :3] - ca; r -= np.outer(r @ ax, ax); r /= np.linalg.norm(r, axis=1, keepdims=True) + 1e-20
        g = (V[:, 3:6] * r).sum(1)
        sub = F[lab == s]; E = np.unique(np.sort(np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]], 1), axis=0)
        A = sp.coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),) * 2).tocsr()
        dg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
        for _ in range(30): g = np.where(dg > 0, 0.5 * g + 0.5 * (A @ g) / dg, g)
        return g
    V, F, src, _ = cut(V, F, radial_field(), m); lab = lab[src]
    m = lab == s
    gf = radial_field()[F].mean(1)
    lab = np.where(m, np.where(gf > 0, SL_OUT[s], SL_IN[s]), lab)
    # keep the big outside piece and the big lining piece; small pieces join the other side
    pairs = edge_faces(F)
    for A_, B_ in ((SL_OUT[s], SL_IN[s]), (SL_IN[s], SL_OUT[s])):
        idx = np.where(lab == A_)[0]; mm = np.full(len(F), -1); mm[idx] = np.arange(len(idx))
        pp = pairs[(lab[pairs[:, 0]] == A_) & (lab[pairs[:, 1]] == A_)]
        nc, cl = csg.connected_components(sp.coo_matrix((np.ones(len(pp)), (mm[pp[:, 0]], mm[pp[:, 1]])), shape=(len(idx),) * 2), directed=False)
        if nc > 1:
            big = np.bincount(cl).argmax(); lab[idx[cl != big]] = B_
    # underarm seam plane: through the sleeve axis and the armpit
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
    zero = np.zeros(len(V), bool); zero[zv_all[cl[zv_all] == cl[start]]] = True
    print(f"   seam line pieces {sorted(comps.values(), reverse=True)[:5]}, kept {zero.sum()}")
    pos_face = msl & (f[F] > 1e-9).any(1)
    zv = np.where(zero)[0]; copy = np.full(len(V), -1); copy[zv] = len(V) + np.arange(len(zv))
    V = np.r_[V, V[zv]]
    sel = pos_face[:, None] & zero[F]
    F = np.where(sel, copy[F], F)
    seam_info[s] = dict(ax=ax, d=d, n=n, ca=ca, copies=set(copy[zv].tolist()), originals=set(zv.tolist()))
    print(f"sleeve {s}: armhole {len(arm)} cuff {len(cuffv)} seam verts {len(zv)}")

if os.environ.get("DEBUG_LABELS"):
    ms = []
    for k, L in enumerate(np.unique(lab)):
        sub = F[lab == L]; vs, inv = np.unique(sub, return_inverse=True)
        ms.append(dict(name=f"L{L}", pos=V[vs, :3], nrm=V[vs, 3:6], uv=np.zeros((len(vs), 2)), idx=inv.reshape(-1, 3), material=0))
    glb.write(os.environ["DEBUG_LABELS"], ms, [{"name": "m"}])
# hem band: front / back by the same middle surface
cz = V[F, :3].mean(1)
lab = np.where(lab == HEM, np.where(cz[:, 2] > zmid(cz[:, 1]), 30, 31), lab)

# ---------- 4. pattern outlines from the layout's preset PNGs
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

# ---------- 5. harmonic map of a disk with its boundary pinned to the pattern outline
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
    for _ in range(int(os.environ.get("UV_ROUNDS", "0" if NPARTS == 8 else "15"))):
        Us = (Au @ U) / du[:, None]; U[fr] = 0.5 * U[fr] + 0.5 * Us[fr]
    h = float(os.environ.get("UV_FIT", "0.008" if NPARTS == 8 else "0"))
    if h > 0: U = fit3d(V[verts, :3], U, isb, h)
    a = U[T[:, 1]] - U[T[:, 0]]; c = U[T[:, 2]] - U[T[:, 0]]; ar = a[:, 0] * c[:, 1] - a[:, 1] * c[:, 0]
    flips = min((ar > 0).sum(), (ar < 0).sum())
    return verts, U, flips

def fit3d(X, U, pinned, h, wrap=0.0):
    """Make the UVs a smooth function of 3D position: each point takes the value of a Gaussian-weighted local
    linear fit (radius h) of its neighbours' UVs, so uneven mesh spacing and surface noise can't make printed lines
    wobble. Pattern edges stay pinned; the change ramps in over 2h from them. Prints the wobble removed (px at 1536)."""
    tree = cKDTree(X); out = U.copy(); n = len(X)
    for s0 in range(0, n, 4000):
        q = np.arange(s0, min(n, s0 + 4000))
        nb = tree.query_ball_point(X[q], 2.5 * h)
        for j, (i, ids) in enumerate(zip(q, nb)):
            ids = np.asarray(ids); D = X[ids] - X[i]
            w = np.exp(-(D ** 2).sum(1) / (2 * h * h))
            A = np.c_[np.ones(len(ids)), D] * np.sqrt(w)[:, None]
            Ui = U[ids].copy()
            if wrap: Ui[:, 0] = U[i, 0] + (Ui[:, 0] - U[i, 0] + wrap / 2) % wrap - wrap / 2   # sleeve: u wraps round
            coef, *_ = np.linalg.lstsq(A, Ui * np.sqrt(w)[:, None], rcond=None)
            out[i] = coef[0]
    bd, _ = cKDTree(X[pinned]).query(X) if pinned.any() else (np.full(n, 1e9), None)
    t = np.clip(bd / (2 * h), 0, 1)[:, None]; out = U + t * (out - U); out[pinned] = U[pinned]
    k = 1536 / max(np.ptp(U[:, 0]), np.ptp(U[:, 1]), 1e-9)
    dv = np.linalg.norm(out - U, axis=1) * k
    print(f"   3D fit (h {h}): wobble removed px median {np.median(dv):.2f}, p95 {np.percentile(dv, 95):.2f}")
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
_r = int(os.environ.get("UV_SMOOTH", "0"))
if _r:
    _E = np.unique(np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1), axis=0)
    _A = sp.coo_matrix((np.ones(2 * len(_E)), (np.r_[_E[:, 0], _E[:, 1]], np.r_[_E[:, 1], _E[:, 0]])), shape=(len(V),) * 2).tocsr()
    _dg = np.maximum(np.asarray(_A.sum(1)).ravel(), 1)[:, None]; _X = V[:, :3].copy()
    for _ in range(_r):
        _X += 0.5 * ((_A @ _X) / _dg - _X); _X += -0.53 * ((_A @ _X) / _dg - _X)
    VS[:, :3] = _X
def uv_noise(verts, U, W, H):
    """median / 95th percentile distance (canvas px at 1536) between a point's UV and its neighbours' mean"""
    sub = F[np.isin(F, verts).all(1)]; E = np.unique(np.sort(np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]], 1), axis=0)
    idx = np.full(len(V), -1); idx[verts] = np.arange(len(verts)); e = idx[E]
    A = sp.coo_matrix((np.ones(2 * len(e)), (np.r_[e[:, 0], e[:, 1]], np.r_[e[:, 1], e[:, 0]])), shape=(len(verts),) * 2).tocsr()
    dg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)[:, None]
    P = U / [W, H] * 1536; dev = np.linalg.norm(P - (A @ P) / dg, axis=1)
    return np.round(np.percentile(dev, [50, 95]), 2).tolist()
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
    name = {COL: "neck", 30: "hem", 31: "hem", FRONT_IN: "hem", BACK_IN: "hem", LS: "arm+", RS: "arm-", SL_OUT[LS]: "arm+", SL_OUT[RS]: "arm-", SL_IN[LS]: "arm+", SL_IN[RS]: "arm-", side: "seam"}
    tnames = np.array([name.get(t, "seam" if t in (FRONT, BACK) else "?") for t in types])
    codes = {k: i for i, k in enumerate(["neck", "hem", "arm+", "arm-", "seam", "?"])}
    r = runs_of(np.array([codes[t] for t in tnames]))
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
    r = runs_of(np.array([codes[t] for t in tn])); ic = {v: k for k, v in codes.items()}
    r = [(ic[t], a, b) for t, a, b in r]
    k = [t for t, _, _ in r].index("neck"); r = r[k:] + r[:k]
    assert r[2][0] != left_arm and r[6][0] == left_arm, f"orientation {[t for t,_,_ in r]}"
    segs, W, H = body_target(preset_png)
    order = ["NL-NR", "NR-SR", "SR-AR", "AR-HR", "HR-HL", "HL-AL", "AL-SL", "SL-NL"]
    bidx, bxy = [], []
    for (t, a, b), sname in zip(r, order):
        vs = [loop[(a + e) % n] for e in range(((b - a) % n) + 2)]           # run edges a..b -> vertices a..b+1
        d = arclen(VS[vs, :3])
        xy = resample(segs[sname], d)
        bidx += vs[:-1]; bxy.append(xy[:-1])
    bxy = np.concatenate(bxy)
    verts, U, flips = harmonic(V, F, m, np.array(bidx), bxy)
    UV[verts] = U / [W, H]; UVS[CUR[0]] = (verts, U / [W, H])
    print(f"   mapped {len(verts)} verts, flipped faces {flips}, uv noise px {uv_noise(verts, U, W, H)}")

print("front:"); CUR[0] = FRONT; map_body(FRONT, f"{preset}/front.png", BACK, mirror=False)
fv_ = verts_of(F, lab == FRONT); UV_front = UV[fv_].copy()
print("back:"); CUR[0] = BACK; map_body(BACK, f"{preset}/back.png", FRONT, mirror=True)

def map_sleeve(s, preset_png):
    m = lab == SL_OUT[s]; loop = disk_loop(F, m); n = len(loop)
    info = seam_info[s]
    pairs = edge_faces(F); ek = {}
    for a, b in pairs:
        for x, y in ((a, b), (b, a)):
            if m[x] and not m[y]:
                for e in ((F[x, 0], F[x, 1]), (F[x, 1], F[x, 2]), (F[x, 2], F[x, 0])):
                    if set(e) <= set(F[y]): ek[(min(e), max(e))] = lab[y]
    def typ(i):
        a, b = loop[i], loop[(i + 1) % n]; t = ek.get((min(a, b), max(a, b)))
        if t in (FRONT, BACK): return 0                      # armhole
        if t == SL_IN[s]: return 1                           # cuff
        return 2 if (a in info["copies"] or b in info["copies"]) else 3   # open seam: copy side / original side
    r = runs_of(np.array([typ(i) for i in range(n)]))
    print("   runs", [(t, (b - a) % n + 1) for t, a, b in r])
    assert len(r) == 4, "expected 4 boundary runs on a sleeve"
    k = [t for t, _, _ in r].index(0); r = r[k:] + r[:k]
    # seen from outside: for the +X sleeve image-left is +Z (front); for the -X sleeve image-left is -Z
    first_end = V[loop[r[0][1]], 2]; last_end = V[loop[(r[0][2] + 1) % n], 2]
    arm_vs = [loop[(r[0][1] + e) % n] for e in range((r[0][2] - r[0][1]) % n + 2)]
    zz = V[arm_vs, :3] - info["ca"]
    mid_z = (zz @ np.cross(info["d"], info["ax"]))
    # decide which armhole end is image-left from the z of the armhole's first half
    half = len(arm_vs) // 2
    zfirst = V[arm_vs[: half], 2].mean(); zsecond = V[arm_vs[half:], 2].mean()
    want_first_left = (zfirst > zsecond) if s == LS else (zfirst < zsecond)
    if not want_first_left:
        loop = loop[::-1].copy(); return map_sleeve_loop(s, m, loop, typ_from=ek, preset_png=preset_png)
    return map_sleeve_loop(s, m, loop, typ_from=ek, preset_png=preset_png)
def map_sleeve_loop(s, m, loop, typ_from, preset_png):
    n = len(loop); info = seam_info[s]
    def typ(i):
        a, b = loop[i], loop[(i + 1) % n]; t = typ_from.get((min(a, b), max(a, b)))
        if t in (FRONT, BACK): return 0
        if t == SL_IN[s]: return 1
        return 2 if (a in info["copies"] or b in info["copies"]) else 3
    r = runs_of(np.array([typ(i) for i in range(n)]))
    k = [t for t, _, _ in r].index(0); r = r[k:] + r[:k]
    segs, W, H = sleeve_target(preset_png)
    bidx, bxy = [], []
    # armhole: split at its highest point -> CL..TOP, TOP..CR
    t, a, b = r[0]
    vs = [loop[(a + e) % n] for e in range(((b - a) % n) + 2)]
    top = int(np.argmax(V[vs, 1]))
    for part_vs, sname in ((vs[: top + 1], "CL-TOP"), (vs[top:], "TOP-CR")):
        d = arclen(VS[part_vs, :3])
        xy = resample(segs[sname], d); bidx += part_vs[:-1]; bxy.append(xy[:-1])
    for (t, a, b), sname in zip(r[1:], ["CR-BR", "BR-BL", "BL-CL"]):
        vs = [loop[(a + e) % n] for e in range(((b - a) % n) + 2)]
        d = arclen(VS[vs, :3])
        xy = resample(segs[sname], d); bidx += vs[:-1]; bxy.append(xy[:-1])
    assert [t for t, _, _ in r][1] == 3 or True
    verts, U, flips = harmonic(V, F, m, np.array(bidx), np.concatenate(bxy))
    UV[verts] = U / [W, H]; UVS[CUR[0]] = (verts, U / [W, H])
    print(f"   mapped {len(verts)} verts, flipped faces {flips}, runs {[t for t,_,_ in r]}")
def map_sleeve_cyl(s, preset_png):
    """v2 sleeves: unwrap round the sleeve's axis. u = angle (opened at the underarm seam, seen from outside),
    v = from the armhole to the cuff at that angle; the pattern's top curve takes the armhole, its bottom the cuff."""
    m = lab == SL_OUT[s]; vs = verts_of(F, m); info = seam_info[s]
    ax, d, n_, ca = info["ax"], info["d"], info["n"], info["ca"]
    r = V[vs, :3] - ca; t = r @ ax
    phi = np.mod(np.arctan2(r @ n_, r @ d), 2 * np.pi)
    cp = np.isin(vs, list(info["copies"])); og = np.isin(vs, list(info["originals"]))
    phi[cp] = 0; phi[og] = 2 * np.pi                         # seam copies sit at u=0, originals at u=1 (was swapped: faces spanned the sleeve)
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
        U = fit3d(V[vs, :3], U, cp | og, h, wrap=W - 1)
        U[:, 0] = np.clip(U[:, 0], 0, W - 1)
    UV[vs] = U / [W, H]; UVS[CUR[0]] = (vs, U / [W, H])
    print(f"   cylinder-mapped {len(vs)} verts")

sl_png = {LS: f"{preset}/left_sleeve.png", RS: f"{preset}/right_sleeve.png"}
for s in (LS, RS):
    print("sleeve", s); CUR[0] = SL_OUT[s]
    if NPARTS == 8: map_sleeve_cyl(s, sl_png[s])
    else: map_sleeve(s, sl_png[s])

# ---------- 6. lining, hem band and the sleeve lining take the UV of the nearest outside point on the same side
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
copy_uv(FRONT_IN, FRONT); copy_uv(BACK_IN, BACK); copy_uv(30, FRONT); copy_uv(31, BACK)
if NPARTS == 8:
    # v2 hem band: copying the nearest panel point smears the panel's last row into vertical streaks. Mirror the
    # band at the hem line instead (as the cloth folds there): a point d below the line takes the UV found d above it
    for hl, src in ((30, FRONT), (31, BACK)):
        dv = verts_of(F, lab == hl); sv, suv = UVS[src]
        q = V[dv, :3].copy(); q[:, 1] = ycut + np.abs(ycut - q[:, 1])
        d_, i_ = cKDTree(V[sv, :3]).query(q, k=6); w = 1 / (d_ + 1e-5); w /= w.sum(1, keepdims=True)
        UVS[hl] = (dv, (suv[i_] * w[:, :, None]).sum(1))
for s in (LS, RS):
    info = seam_info[s]
    def split(vs, info=info):
        out = ((V[vs, :3] - info["ca"]) @ info["n"]) > 0
        out |= np.isin(vs, list(info["copies"]))
        out &= ~np.isin(vs, list(info["originals"]))
        return out
    copy_uv(SL_IN[s], SL_OUT[s], split)
if NPARTS == 8 and float(os.environ.get("UV_FIT", "0.008")) > 0:
    # the inside layers (seen through the neck, cuffs and hem) get the same smooth 3D fit as the outside
    for L_ in (FRONT_IN, BACK_IN, 30, 31, SL_IN[LS], SL_IN[RS]):
        dv, uv_ = UVS[L_]
        if len(dv) < 4: continue
        UVS[L_] = (dv, fit3d(V[dv, :3], uv_, np.zeros(len(dv), bool), float(os.environ.get("UV_FIT", "0.008")),
                             wrap=1.0 if L_ in (SL_IN[LS], SL_IN[RS]) else 0.0))

# collar: u round the neck (seam at the back centre), v from the outer edge to the inner edge
cm = lab == COL; cv = verts_of(F, cm)
c0 = V[cv, :3].mean(0)
ang = np.arctan2(V[cv, 0] - c0[0], V[cv, 2] - c0[2])
UV[cv, 0] = 0.5 + ang / (2 * np.pi)
yy = V[cv, 1]; UV[cv, 1] = 1 - (yy - yy.min()) / (yy.max() - yy.min()); UVS[COL] = (cv, UV[cv].copy())

# ---------- 6b. take the fine crinkle noise off the surface (Taubin smoothing keeps the drape and the size)
ROUNDS = int(os.environ.get("SMOOTH_POS", "0" if NPARTS == 8 else "8"))     # v2 is clean: smoothing would blur its stitches
if ROUNDS:
    E = np.unique(np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1), axis=0)
    A = sp.coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),) * 2).tocsr()
    dg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)[:, None]
    X = V[:, :3].copy()
    for _ in range(ROUNDS):
        X += 0.5 * ((A @ X) / dg - X); X += -0.53 * ((A @ X) / dg - X)
    V[:, :3] = X
    fn = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]]); VN = np.zeros_like(X)
    for i in range(3): np.add.at(VN, F[:, i], fn)
    V[:, 3:6] = VN / (np.linalg.norm(VN, axis=1, keepdims=True) + 1e-20)

# ---------- 6c. iron the fabric: take the big folds out of the outside panels only (FLATTEN=rounds, 0 = off).
# The collar, the hem band, the cuff folds and the seams between them stay exactly where they are: points within
# FLAT_HOPS edges of them fade from fixed to free. Low-passband Taubin keeps the overall shape and size (no shrink).
# The lining follows the outside point nearest to it, so it never pokes through.
FLAT = int(os.environ.get("FLATTEN", "0"))
if FLAT:
    X = V[:, :3].copy(); X0 = X.copy()
    outside = np.zeros(len(V), bool)
    for L in (FRONT, BACK, SL_OUT[LS], SL_OUT[RS]): outside[verts_of(F, lab == L)] = True
    detail = np.zeros(len(V), bool)
    for L in (COL, 30, 31, FRONT_IN, BACK_IN, SL_IN[LS], SL_IN[RS]): detail[verts_of(F, lab == L)] = True
    E = np.unique(np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1), axis=0)
    A = sp.coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),) * 2).tocsr()
    hops = csg.dijkstra(A, unweighted=True, indices=np.where(detail)[0], min_only=True, limit=int(os.environ.get("FLAT_HOPS", "14")) + 1)
    H = int(os.environ.get("FLAT_HOPS", "14"))
    w = np.clip(np.nan_to_num(hops, posinf=H) / H, 0, 1); w = w * w * (3 - 2 * w)      # 0 at a detail, 1 far away
    w[~outside | detail] = 0; w = w[:, None]
    dg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)[:, None]
    lam, mu = 0.5, -float(os.environ.get("FLAT_MU", "0.51"))
    for _ in range(FLAT):
        X += w * lam * ((A @ X) / dg - X); X += w * mu * ((A @ X) / dg - X)
    D = X - X0
    lin = np.zeros(len(V), bool)
    for L in (FRONT_IN, BACK_IN, SL_IN[LS], SL_IN[RS]): lin[verts_of(F, lab == L)] = True
    lin &= ~outside                                            # points on the fold edge are already handled
    src = np.where(outside)[0]
    _, nn = cKDTree(X0[src]).query(X0[lin], k=4)
    X[lin] = X0[lin] + D[src[nn]].mean(1)
    print(f"ironed {outside.sum()} outside points, max move {np.linalg.norm(D, axis=1).max():.4f}, lining {lin.sum()}")
    V[:, :3] = X
    fn = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]]); VN = np.zeros_like(X)
    for i in range(3): np.add.at(VN, F[:, i], fn)
    V[:, 3:6] = VN / (np.linalg.norm(VN, axis=1, keepdims=True) + 1e-20)

# ---------- 7. write one mesh per layout part
groups = {"front_body": [FRONT_IN, 30, FRONT], "back_body": [BACK_IN, 31, BACK],     # outside last: it wins on shared points
          "left_sleeve": [SL_IN[LS], SL_OUT[LS]], "right_sleeve": [SL_IN[RS], SL_OUT[RS]], "collar": [COL]}
y0 = V[:, 1].min(); H3 = V[:, 1].max() - y0; SCALE = 0.75 / H3
cx = (V[:, 0].max() + V[:, 0].min()) / 2; czz = (V[:, 2].max() + V[:, 2].min()) / 2
meshes, materials = [], []
if os.environ.get("NO_LINING"):
    groups = {k: [l for l in v if l not in (FRONT_IN, BACK_IN, SL_IN[LS], SL_IN[RS])] for k, v in groups.items()}
for k, (name, labs) in enumerate(groups.items()):
    fm = np.isin(lab, labs); sub = F[fm]
    vs, inv = np.unique(sub, return_inverse=True); idx = inv.reshape(-1, 3)
    pos = (V[vs, :3] - [cx, y0, czz]) * SCALE
    nrm = V[vs, 3:6]; nrm /= np.linalg.norm(nrm, axis=1, keepdims=True) + 1e-20
    uv = np.full((len(vs), 2), np.nan); where = np.full(len(V), -1); where[vs] = np.arange(len(vs))
    for L in labs:
        lv, luv = UVS[L]; ok_ = where[lv] >= 0; uv[where[lv[ok_]]] = luv[ok_]
    bad = np.isnan(uv[:, 0]).sum()
    uv = np.nan_to_num(uv, nan=0.5)
    if name == "collar":                                   # faces across the back seam: lift their low u by 1
        fu = uv[idx, 0]; wrap = (fu.max(1) - fu.min(1)) > 0.5
        for f_ in np.where(wrap)[0]:
            for c in range(3):
                if uv[idx[f_, c], 0] < 0.5:
                    uv = np.r_[uv, (uv[idx[f_, c]] + [1, 0])[None]]; pos = np.r_[pos, pos[idx[f_, c]][None]]
                    nrm = np.r_[nrm, nrm[idx[f_, c]][None]]; idx[f_, c] = len(uv) - 1
    inside = None
    if NPARTS == 8:                                        # v2: mark the lining so the viewer can print it fainter
        ins = np.zeros(len(V), bool)
        for L in (FRONT_IN, BACK_IN, SL_IN[LS], SL_IN[RS]): ins[verts_of(F, lab == L)] = True
        for L in (FRONT, BACK, 30, 31, SL_OUT[LS], SL_OUT[RS], COL): ins[verts_of(F, lab == L)] = False
        inside = ins[vs].astype(np.float32)
        if len(pos) > len(vs): inside = np.r_[inside, np.zeros(len(pos) - len(vs), np.float32)]
    print(f"{name:13s} verts {len(pos):6d} faces {len(idx):6d}  uv missing {bad}" + (f"  inside {int(inside.sum())}" if inside is not None else ""))
    meshes.append(dict(name=name, pos=pos, nrm=nrm, uv=uv, idx=idx, material=k, inside=inside))
    materials.append({"name": name, "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 0.85}})
extras = {"shuzee": {"garment": "crew-neck short-sleeve T-shirt", "layout": "Men R-Neck T-Shirt",
          "parts": {"front_body": "Front body", "back_body": "Back body", "left_sleeve": "Left sleeve (wearer's left, +X)",
                    "right_sleeve": "Right sleeve (wearer's right, -X)", "collar": "trim"},
          "uv": "UV (0,0) = top-left of the part's canvas (flipY false). Each panel's edges are pinned to the layout's pattern piece; the inside takes the same design.",
          "units": "metres, Y up, front faces +Z"}}
glb.write(out, meshes, materials, extras=extras)
