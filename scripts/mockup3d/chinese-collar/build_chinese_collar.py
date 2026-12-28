"""Tripo part-split Chinese (mandarin) collar tee with a short front zip -> app-ready GLB on the Men R-Neck layout.

usage: build_chinese_collar.py <decoded dir> <preset dir> <out.glb>

Built like ../tee/build_tee.py (v2 path), adapted to this model's 21 Tripo parts (see README.md for the table).
Every part edge sits on a sewn line of the model: neckline = the collar stand's seam (constant width along the cloth
from the collar's top fold, smoothed round the neck), zip = the two inner stitch grooves of the zip box (straight
cuts) and the tape's bottom end, armholes = Tripo's armhole seam (smoothed where a curve fits), side seams = the
side creases, shoulders = the shoulder crease, hem = Tripo's upper hem stitch row (smoothed round the body).
"""
import sys, json, os, numpy as np, scipy.sparse as sp, scipy.sparse.linalg as spl, scipy.sparse.csgraph as csg
from scipy.spatial import cKDTree
from scipy import ndimage
from skimage import measure
from PIL import Image
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tee"))
import glb
from load import part

wdir, preset, out = sys.argv[1:4]
env = lambda k, d: float(os.environ.get(k, d))

# ---------- labels
OUT0, IN0, HEM, COL, ZIP = 0, 5, 3, 4, 6                     # body outside, body lining, hem band, collar, zip
LS, RS = 1, 2                                                 # wearer's left (+X), right (-X)
FRONT, BACK, FRONT_IN, BACK_IN = 10, 11, 12, 13
SL_OUT = {LS: 20, RS: 21}; SL_IN = {LS: 22, RS: 23}; CUFF = {LS: 24, RS: 25}
HEM_F, HEM_B = 30, 31
# Tripo part -> label. 19 = left placket strip (fabric), 17 = right placket facing (inside), 8 = collar outside +
# the stitched zip box (split at the neckline below), 15/18/20 = zip tape, teeth and pull, 5 = collar inside,
# 7 = collar top binding, 13/3/14 = hem band, 9/6/16 and 4 = cuff bands
TRIPO = {0: OUT0, 19: OUT0, 10: IN0, 17: IN0, 13: HEM, 3: HEM, 14: HEM, 5: COL, 7: COL, 8: COL,
         15: ZIP, 18: ZIP, 20: ZIP, 12: SL_OUT[LS], 2: SL_IN[LS], 9: CUFF[LS], 6: CUFF[LS], 16: CUFF[LS],
         11: SL_OUT[RS], 1: SL_IN[RS], 4: CUFF[RS]}
NOT_SEWN = set()                       # (every shared border is sewn: at the underarm the cuff bands meet the body)

# ---------- 1. one closed shell, labels per face
Ps, Ns, Fs, Ls, PL = [], [], [], [], []; base = 0
NPARTS = len(json.load(open(f"{wdir}/info.json")))
assert NPARTS == 21, "this script is for the 21-part Chinese-collar Tripo model"
for i in range(NPARTS):
    P, N, I = part(wdir, i)
    Ps.append(P); Ns.append(N); Fs.append(I + base); Ls.append(np.full(len(I), i)); PL.append(np.full(len(P), i)); base += len(P)
P = np.concatenate(Ps); N = np.concatenate(Ns); F = np.concatenate(Fs); raw = np.concatenate(Ls); pl = np.concatenate(PL)
for i, (sg, lo) in {12: (1, 0.2), 11: (-1, 0.2), 2: (1, 0.2), 1: (-1, 0.2)}.items():     # sanity: sleeves on their sides
    assert sg * Ps[i][:, 0].mean() > lo, f"part {i} is not where expected"
pairs = cKDTree(P).query_pairs(1e-4, output_type="ndarray")
pa, pb = pl[pairs[:, 0]], pl[pairs[:, 1]]
pairs = pairs[~np.array([(min(a, b), max(a, b)) in NOT_SEWN for a, b in zip(pa, pb)])]
_, cl = csg.connected_components(sp.coo_matrix((np.ones(len(pairs)), (pairs[:, 0], pairs[:, 1])), shape=(len(P),) * 2), directed=False)
first = np.zeros(cl.max() + 1, np.int64); first[cl[::-1]] = np.arange(len(P))[::-1]
V = np.c_[P[first], N[first]]; F = cl[F]
good = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, raw = F[good], raw[good]
lab = np.array([TRIPO[r] for r in range(NPARTS)])[raw]
print("welded", len(V), "verts", len(F), "faces")


def edge_faces(F):
    E = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]
    fi = np.tile(np.arange(len(F)), 3)
    s = np.sort(E, 1)
    o = np.lexsort((s[:, 1], s[:, 0])); s, fi = s[o], fi[o]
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
    # faces outside the cut that share a split edge get the new point too (else the mesh cracks where a cut line
    # leaves the masked zone)
    K = len(V) + 1; ekey = uniq[:, 0] * K + uniq[:, 1]; o_ = np.argsort(ekey); ekey, eidx = ekey[o_], o_
    KF, ksrc = F[keep], keep.copy()
    for _ in range(3):
        hit = np.full(len(KF), -1); hv = np.full(len(KF), -1)
        for e in range(3):
            p0, p1 = KF[:, e], KF[:, (e + 1) % 3]; kk = np.minimum(p0, p1) * K + np.maximum(p0, p1)
            j = np.clip(np.searchsorted(ekey, kk), 0, len(ekey) - 1); m_ = (ekey[j] == kk) & (hit < 0)
            hit[m_] = e; hv[m_] = len(V) + eidx[j[m_]]
        sp_ = np.where(hit >= 0)[0]
        if not len(sp_): break
        T_ = KF[sp_]; r_ = (hit[sp_][:, None] + np.arange(3)) % 3; T_ = T_[np.arange(len(sp_))[:, None], r_]
        add = np.r_[np.c_[T_[:, 0], hv[sp_], T_[:, 2]], np.c_[hv[sp_], T_[:, 1], T_[:, 2]]]
        rest = np.setdiff1d(np.arange(len(KF)), sp_)
        KF = np.r_[KF[rest], add]; ksrc = np.r_[ksrc[rest], ksrc[sp_], ksrc[sp_]]
    return np.r_[V, newv], np.r_[KF, nf], np.r_[ksrc, np.tile(np.where(mixed)[0], 3)], np.r_[f, np.zeros(len(newv))]


def CUT(f, mask):
    """cut() on the global mesh, carrying the per-face arrays along."""
    global V, F, lab, raw
    V, F, src, _ = cut(V, F, f, mask); lab = lab[src]; raw = raw[src]
    return src


def verts_of(F, m): return np.unique(F[m])
def shared(F, lab, A, B): return np.intersect1d(verts_of(F, np.isin(lab, A)), verts_of(F, np.isin(lab, B)))
def geodesic(V, F, m, seeds):
    sub = F[m]; E = np.unique(np.sort(np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]], 1), axis=0)
    w = np.linalg.norm(V[E[:, 0], :3] - V[E[:, 1], :3], axis=1) + 1e-12
    G = sp.coo_matrix((np.r_[w, w], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),) * 2).tocsr()
    return csg.dijkstra(G, indices=seeds, min_only=True)
def fourier(th, K=6): return np.c_[[np.ones_like(th)] + [g(k * th) for k in range(1, K + 1) for g in (np.cos, np.sin)]].T
def robust_fourier(th, y, K, rounds=3):
    keep = np.ones(len(th), bool)
    for _ in range(rounds):
        coef, *_ = np.linalg.lstsq(fourier(th[keep], K), y[keep], rcond=None)
        res = y - fourier(th, K) @ coef; keep = np.abs(res) < 2.5 * res[keep].std() + 1e-4
    return coef, res[keep].std()
def face_graph(F, m):
    pr = edge_faces(F); pr = pr[m[pr[:, 0]] & m[pr[:, 1]]]
    return sp.coo_matrix((np.ones(len(pr)), (pr[:, 0], pr[:, 1])), shape=(len(F),) * 2)


# ---------- 1b. sleeves: each cuff band folds from the outside to the lining; split it at the fold (the outside faces
# away from the arm's axis, the lining faces it), as the tee does for its whole sleeve
for s in (LS, RS):
    arm = shared(F, lab, [SL_OUT[s]], [OUT0]); ca = V[arm, :3].mean(0)
    cv = verts_of(F, lab == CUFF[s]); ax = V[cv, :3].mean(0) - ca; ax /= np.linalg.norm(ax)
    def radial_field():
        r = V[:, :3] - ca; r -= np.outer(r @ ax, ax); r /= np.linalg.norm(r, axis=1, keepdims=True) + 1e-20
        g = (V[:, 3:6] * r).sum(1)
        sub = F[lab == CUFF[s]]; E = np.unique(np.sort(np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]], 1), axis=0)
        A = sp.coo_matrix((np.ones(2 * len(E)), (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),) * 2).tocsr()
        dg = np.maximum(np.asarray(A.sum(1)).ravel(), 1)
        for _ in range(30): g = np.where(dg > 0, 0.5 * g + 0.5 * (A @ g) / dg, g)
        return g
    CUT(radial_field(), lab == CUFF[s])
    m = lab == CUFF[s]; gf = radial_field()[F].mean(1)
    lab = np.where(m, np.where(gf > 0, SL_OUT[s], SL_IN[s]), lab)
    pr = edge_faces(F)
    for A_, B_ in ((SL_OUT[s], SL_IN[s]), (SL_IN[s], SL_OUT[s])):            # one piece each; crumbs join the other
        idx = np.where(lab == A_)[0]; mm = np.full(len(F), -1); mm[idx] = np.arange(len(idx))
        pp = pr[(lab[pr[:, 0]] == A_) & (lab[pr[:, 1]] == A_)]
        nc, cl_ = csg.connected_components(sp.coo_matrix((np.ones(len(pp)), (mm[pp[:, 0]], mm[pp[:, 1]])), shape=(len(idx),) * 2), directed=False)
        if nc > 1: big = np.bincount(cl_).argmax(); lab[idx[cl_ != big]] = B_
    print(f"cuff {s}: fold split, outside {int((lab == SL_OUT[s]).sum())} lining {int((lab == SL_IN[s]).sum())} faces")

# ---------- 2. front / back: side seams (crease down each side), shoulder seams (crease over each shoulder)
q = V[np.unique(F[lab == OUT0]), :3]
yb = np.arange(q[:, 1].min(), q[:, 1].max() + 0.01, 0.01); zm = []
for y in yb:
    s_ = q[np.abs(q[:, 1] - y) < 0.01]
    zm.append((s_[:, 2].max() + s_[:, 2].min()) / 2 if len(s_) > 10 else np.nan)
zm = np.array(zm); ok = ~np.isnan(zm); zm = np.interp(yb, yb[ok], zm[ok])
zm = np.convolve(np.pad(zm, 4, mode="edge"), np.ones(9) / 9, mode="valid")
zmid = lambda y: np.interp(y, yb, zm)
Fo = F[lab == OUT0]
fn2 = np.cross(V[Fo[:, 1], :3] - V[Fo[:, 0], :3], V[Fo[:, 2], :3] - V[Fo[:, 0], :3]); fn2 /= np.linalg.norm(fn2, axis=1, keepdims=True) + 1e-20
vn = np.zeros((len(V), 3)); np.add.at(vn, Fo.ravel(), np.repeat(fn2, 3, 0)); vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-20
sharp = np.zeros(len(V)); np.maximum.at(sharp, Fo.ravel(), 1 - (np.repeat(fn2, 3, 0) * vn[Fo.ravel()]).sum(1))
ov = np.unique(Fo); Po = V[ov, :3]
PIT = {}
for s in (LS, RS):
    a_ = shared(F, lab, [SL_OUT[s]], [OUT0]); PIT[s] = V[a_[np.argmin(V[a_, 1])], :3]
Y_PIT = min(PIT[LS][1], PIT[RS][1])
seam_tab = {}
rng = np.random.default_rng(0)
YTOP = Y_PIT - env("SEAM_BELOW_PIT", "0.005")
for sg in (1, -1):
    # the side seam is a straight sewn groove, but drape folds are sharper: first find the one line most crease points
    # agree on (RANSAC over the sharpest side points), then track the groove along it and fit a cubic
    C = []
    for y in np.arange(Po[:, 1].min() + 0.05, YTOP, 0.005):
        band = ov[(np.abs(Po[:, 1] - y) < 0.003) & (sg * Po[:, 0] > 0)]
        xm = np.abs(V[band, 0]).max(); side = band[(np.abs(V[band, 0]) > xm - 0.03) & (np.abs(vn[band, 0]) > 0.5)]
        if len(side) < 10: continue
        top = side[sharp[side] >= np.percentile(sharp[side], 85)]
        C += [(V[i, 1], V[i, 2]) for i in top]
    C = np.array(C); best = None
    for _ in range(3000):
        i, j = rng.choice(len(C), 2, replace=False)
        if abs(C[i, 0] - C[j, 0]) < 0.1: continue
        a_ = (C[j, 1] - C[i, 1]) / (C[j, 0] - C[i, 0]); b_ = C[i, 1] - a_ * C[i, 0]
        inl = np.abs(C[:, 1] - (a_ * C[:, 0] + b_)) < 0.003
        if best is None or inl.sum() > best[0]: best = (inl.sum(), inl)
    cf = np.polyfit(C[best[1], 0], C[best[1], 1], 2)
    for it in range(3):
        ys_, zs_ = [], []
        for y in np.arange(Po[:, 1].min() + 0.03, YTOP, 0.005):
            band = ov[(np.abs(Po[:, 1] - y) < 0.003) & (sg * Po[:, 0] > 0)]
            if len(band) < 10: continue
            win = band[np.abs(V[band, 2] - np.polyval(cf, y)) < 0.008]
            xm = np.abs(V[band, 0]).max(); win = win[np.abs(V[win, 0]) > xm - 0.04]
            if len(win) < 8: continue
            if sharp[win].max() < env("SEAM_SHARP", "0.08"): continue      # the groove fades out near the hem
            top = win[sharp[win] >= np.percentile(sharp[win], 85)]
            ys_.append(y); zs_.append(np.median(V[top, 2]))
        ys_, zs_ = np.array(ys_), np.array(zs_)
        cf = np.polyfit(ys_, zs_, 3); rs = zs_ - np.polyval(cf, ys_); ok_ = np.abs(rs) < 2.5 * rs.std() + 1e-4
        cf = np.polyfit(ys_[ok_], zs_[ok_], 3)
    # the groove fades out above the hem; the seam ends in the notch of the hem band (a sharp vertical groove in
    # Tripo's band piece 3). Between the last clear groove point and the notch: a quadratic leaving at the cubic's slope
    hv_ = np.unique(F[raw == 3]); fh = F[raw == 3]
    fnh = np.cross(V[fh[:, 1], :3] - V[fh[:, 0], :3], V[fh[:, 2], :3] - V[fh[:, 0], :3]); fnh /= np.linalg.norm(fnh, axis=1, keepdims=True) + 1e-20
    vnh = np.zeros((len(V), 3)); np.add.at(vnh, fh.ravel(), np.repeat(fnh, 3, 0)); vnh /= np.linalg.norm(vnh, axis=1, keepdims=True) + 1e-20
    shh = np.zeros(len(V)); np.maximum.at(shh, fh.ravel(), 1 - (np.repeat(fnh, 3, 0) * vnh[fh.ravel()]).sum(1))
    y_lo = ys_.min(); z_lo = np.polyval(cf, y_lo)
    c_ = hv_[(sg * V[hv_, 0] > 0.15) & (np.abs(V[hv_, 2] - (z_lo + np.polyval(np.polyder(cf), y_lo) * (V[hv_, 1] - y_lo))) < 0.03) & (sg * vnh[hv_, 0] > 0.6)]
    zb_ = np.round(V[c_, 2] / 0.002).astype(int)
    prof = {b: float(np.mean(np.sort(shh[c_[zb_ == b]])[-5:])) for b in np.unique(zb_) if (zb_ == b).sum() >= 5}
    z_n = 0.002 * max(prof, key=prof.get)
    y_n = float(np.median(V[c_[np.abs(V[c_, 2] - z_n) < 0.002], 1])) + 0.01      # the band's top, about the stitch line
    s0 = np.polyval(np.polyder(cf), y_lo); qc = (z_n - z_lo - s0 * (y_n - y_lo)) / (y_n - y_lo) ** 2
    seam_tab[sg] = (cf, y_lo, ys_.max(), s0, qc)
    print(f"   side seam x{'+' if sg > 0 else '-'}: hem-band notch at z {z_n:.3f} (sharpness {prof[max(prof, key=prof.get)]:.2f})")
    slope = s0
    print(f"   side seam x{'+' if sg > 0 else '-'}: {int(best[0])} RANSAC inliers, tracked {len(ys_)} heights up to {ys_.max():.3f}, "
          f"rms {1000 * rs[ok_].std():.1f} mm-units, groove seen from y {ys_.min():.3f}, z from {np.polyval(cf, ys_.min()):.4f} to {np.polyval(cf, ys_.max()):.4f}, straight below (slope {slope:.3f})")
# shoulder: per distance from the centre, the sharpest crease on the top of the shoulder
sh_tab = {}
for sg in (1, -1):
    xs_, zs_ = [], []
    for x in np.arange(0.11, 0.24, 0.01):
        band = ov[(np.abs(sg * Po[:, 0] - x) < 0.004) & (vn[ov, 1] > 0.3) & (np.abs(Po[:, 2]) < 0.08) & (Po[:, 1] > Y_PIT + 0.15)]
        if len(band) < 20: continue
        top = band[sharp[band] >= np.percentile(sharp[band], 93)]
        if V[top, 2].std() > 0.006: continue                    # no clear crease in this slice
        xs_.append(x); zs_.append(np.median(V[top, 2]))
    xs_, zs_ = np.array(xs_), np.array(zs_)
    cf = np.polyfit(xs_, zs_, 1)
    sh_tab[sg] = cf
    print(f"   shoulder seam x{'+' if sg > 0 else '-'}: {len(xs_)} slices {xs_.min():.2f}..{xs_.max():.2f}, z:", np.round(zs_, 4).tolist(), "fit", np.round(cf, 4).tolist())
SH_BLEND = env("SH_BLEND", "0.06")
def split_z(P):
    y = P[:, 1]; out = zmid(y).copy()
    for sg, (cf, y0, y1, s0, qc) in seam_tab.items():
        m_ = sg * P[:, 0] > 0
        dy = np.minimum(y[m_] - y0, 0)
        zs = np.polyval(cf, np.clip(y[m_], y0, y1)) + s0 * dy + qc * dy * dy
        zsh = np.polyval(sh_tab[sg], np.clip(sg * P[m_, 0], 0.08, 0.30))
        w = np.clip((y[m_] - y1) / SH_BLEND, 0, 1); w = w * w * (3 - 2 * w)     # side seam -> shoulder seam above the pit
        out[m_] = (1 - w) * zs + w * zsh
    return out
body = np.isin(lab, [OUT0, IN0, HEM])
CUT(V[:, 2] - split_z(V[:, :3]), body)
cz = V[F, :3].mean(1); front = cz[:, 2] > split_z(cz)
lab = np.where(lab == OUT0, np.where(front, FRONT, BACK), lab)
lab = np.where(lab == IN0, np.where(front, FRONT_IN, BACK_IN), lab)

# ---------- 2b. hem: Tripo's border between the body and the hem band is the upper stitch row, but ragged and not
# level (the hem dips at the front). Re-cut it on a smooth curve of height against the angle round the body,
# outside and lining apart; the side of the cloth is decided by distance along the cloth to each border
zc0 = np.median(V[verts_of(F, np.isin(lab, [FRONT, BACK])), 2])
ang_of = lambda P: np.arctan2(P[:, 0], P[:, 2] - zc0)
KH = int(env("HEM_K", "4"))
hem_curve = {}
hb = {True: shared(F, lab, [HEM], [FRONT, BACK]), False: shared(F, lab, [HEM], [FRONT_IN, BACK_IN])}
for outward, bv in hb.items():
    coef, rms = robust_fourier(ang_of(V[bv, :3]), V[bv, 1], KH)
    hem_curve[outward] = coef
    print(f"   hem stitch line ({'outside' if outward else 'lining'}): {len(bv)} border points, curve rms {1000 * rms:.1f} mm-units")
hz = np.isin(lab, [HEM, FRONT, BACK, FRONT_IN, BACK_IN]) & (V[F, 1].mean(1) < V[:, 1].min() + 0.09)
d_o = geodesic(V, F, hz, hb[True]); d_i = geodesic(V, F, hz, hb[False])
outer = d_o[F].min(1) < d_i[F].min(1)
outer = np.where(np.isin(lab, [FRONT, BACK]), True, np.where(np.isin(lab, [FRONT_IN, BACK_IN]), False, outer))
for outward, side_labs in ((True, [FRONT, BACK]), (False, [FRONT_IN, BACK_IN])):
    fld = V[:, 1] - fourier(ang_of(V[:, :3]), KH) @ hem_curve[outward]
    zone = hz & (outer == outward)
    src = CUT(fld, zone); hz = hz[src]; outer = outer[src]; zone = zone[src]
    cz = V[F, :3].mean(1); fc = cz[:, 1] - fourier(ang_of(cz), KH) @ hem_curve[outward]
    to_hem = zone & (fc < 0) & np.isin(lab, side_labs); to_body = zone & (fc > 0) & (lab == HEM)
    lab[to_hem] = HEM
    if to_body.any():
        don = np.where(np.isin(lab, side_labs) & ~zone)[0]; tb = np.where(to_body)[0]
        _, nn_ = cKDTree(cz[don]).query(cz[tb]); lab[tb] = lab[don[nn_]]
    print(f"   hem re-cut ({'outside' if outward else 'lining'}): {int(to_hem.sum())} faces to the band, {int(to_body.sum())} to the body")

# ---------- 2c. collar seam: Tripo's collar piece (8) also covers the stitched zip box down the front. Each seam is a
# smooth Fourier curve of height round the neck axis (outside and inside apart), fitted to Tripo's border away from
# the zip box (COLLAR_SEAM=border, default) or placed at a constant distance along the cloth from the collar's top
# fold (COLLAR_SEAM=width, the tee's way; wrong here, this stand is taller at the back). Below the outside line,
# part 8 is the zip box: front body fabric
cvs = verts_of(F, np.isin(raw, [5, 7, 8])); cvs = cvs[V[cvs, 1] > V[cvs, 1].max() - 0.12]
C0 = V[cvs, :3].mean(0)
_, _, Vt = np.linalg.svd(V[cvs, :3] - C0, full_matrices=False); nax = Vt[2] * np.sign(Vt[2][1])
e1 = np.cross(nax, [0, 0, 1.0]); e1 /= np.linalg.norm(e1); e2 = np.cross(nax, e1)
def th_h(P): R = P - C0; return np.arctan2(R @ e2, R @ e1), R @ nax
TH_FRONT = th_h(np.array([[0, C0[1], C0[2] + 1.0]]))[0][0]              # angle of the centre front
frontness = lambda th: np.abs(np.angle(np.exp(1j * (th - TH_FRONT))))
KC = int(env("COLLAR_K", "6")); FRONT_GAP = np.radians(env("COLLAR_FRONT_GAP", "35"))
SIDES = {True: [FRONT, BACK], False: [FRONT_IN, BACK_IN]}
borders = {o: shared(F, lab, [COL], SIDES[o]) for o in SIDES}
ctv = verts_of(F, raw == 7); tht, ht = th_h(V[ctv, :3]); nb_ = 72
bi_ = ((tht + np.pi) / (2 * np.pi) * nb_).astype(int) % nb_
ridge = np.concatenate([ctv[bi_ == b][ht[bi_ == b] >= np.percentile(ht[bi_ == b], 97)]
                        for b in range(nb_) if (bi_ == b).sum() > 5])
ridge = ridge[frontness(th_h(V[ridge, :3])[0]) > FRONT_GAP]                 # the binding runs down the front edges
msk = np.isin(lab, [COL, FRONT, BACK, FRONT_IN, BACK_IN])
gd = geodesic(V, F, msk, ridge)
d_o0 = geodesic(V, F, msk, borders[True]); d_i0 = geodesic(V, F, msk, borders[False])
thv0, hv0 = th_h(V[:, :3])
curves = {}
for outward in (True, False):
    bv = borders[outward]; bth = th_h(V[bv, :3])[0]
    wb = gd[bv][(frontness(bth) > FRONT_GAP) & np.isfinite(gd[bv])]
    W = float(np.median(wb)) + env("COLLAR_W_OUT_ADJ" if outward else "COLLAR_W_IN_ADJ", "0")
    if os.environ.get("COLLAR_SEAM", "border") == "width":
        sel = np.isfinite(gd) & (np.abs(gd - W) < 0.0015) & ((d_o0 < d_i0) == outward) & (frontness(thv0) > FRONT_GAP)
        coef, rms = robust_fourier(thv0[sel], hv0[sel], KC)
    else:
        # this collar's stand is not one width (Tripo's border runs 50-58 mm-units from the fold) but the border itself
        # lies in the seam groove and is smooth (a 6-harmonic curve fits it to ~0.7 mm-units): fit it directly
        bok_ = frontness(bth) > FRONT_GAP
        coef, rms = robust_fourier(bth[bok_], (V[bv, :3] - C0)[bok_] @ nax, KC)
    curves[outward] = coef
    # how far Tripo's own border is from the smooth line (outside the zip box)
    bok = frontness(bth) > FRONT_GAP
    dev = V[bv, :3][bok] @ nax - C0 @ nax - fourier(bth[bok], KC) @ coef
    print(f"   collar seam ({'outside' if outward else 'inside'}): width {1000 * W:.1f} mm-units along the cloth "
          f"(Tripo border {1000 * np.percentile(wb, 10):.1f}..{1000 * np.percentile(wb, 90):.1f}), fit rms {1000 * rms:.2f}, "
          f"Tripo border off the line p50 {1000 * np.median(np.abs(dev)):.1f} p95 {1000 * np.percentile(np.abs(dev), 95):.1f}")
neckish = np.isin(lab, [COL, FRONT, BACK, FRONT_IN, BACK_IN])
cz = V[F, :3].mean(1); allb = np.r_[borders[True], borders[False]]
dB, _ = cKDTree(V[allb, :3]).query(cz); zone_all = (neckish & (dB < 0.04)) | (lab == COL)
d_o = geodesic(V, F, zone_all, borders[True]); d_i = geodesic(V, F, zone_all, borders[False])
outer_face = d_o[F].min(1) < d_i[F].min(1)
outer_face = np.where(np.isin(lab, SIDES[True]), True, np.where(np.isin(lab, SIDES[False]), False, outer_face))
outer_face = np.where(raw == 8, True, np.where(raw == 5, False, outer_face))   # Tripo's collar pieces know their side
moved_c = moved_b = 0
for outward, side_labs in SIDES.items():
    thv, hv = th_h(V[:, :3]); fld = hv - fourier(thv, KC) @ curves[outward]
    zone = zone_all & (outer_face == outward)
    src = CUT(fld, zone); zone_all = zone_all[src]; outer_face = outer_face[src]; zone = zone[src]
    cz = V[F, :3].mean(1); thc, hc = th_h(cz); fc = hc - fourier(thc, KC) @ curves[outward]
    to_col = zone & (fc > 0) & np.isin(lab, side_labs); to_body = zone & (fc < 0) & (lab == COL)
    lab[to_col] = COL
    if to_body.any():
        don = np.where(np.isin(lab, side_labs))[0]; tb = np.where(to_body)[0]
        _, nn_ = cKDTree(cz[don]).query(cz[tb]); lab[tb] = lab[don[nn_]]
    moved_c += int(to_col.sum()); moved_b += int(to_body.sum())
print(f"   collar re-cut: {moved_c} faces to collar, {moved_b} to body (the zip box below the neckline)")
neck_out = lambda P: (lambda t, h: h - fourier(t, KC) @ curves[True])(*th_h(P))   # > 0: above the outside neckline

# ---------- 2d. zip: the trim is the tape between the two inner grooves of the stitched box, from the tape's bottom
# end up into the collar. Cut it out on two straight lines and one level line measured from Tripo's borders; what is
# outside the lines (the box's folded fabric) is front body. Which layer is the outer one is decided by what the eye
# sees from the front (a depth buffer), not by normals
def med_border(A, B, y0, y1, col):
    bv = shared(F, raw, A, B); qq = V[bv, :3]; qq = qq[(qq[:, 1] > y0) & (qq[:, 1] < y1)]
    return float(np.median(qq[:, col])), len(qq)
ztop = float(np.median(V[shared(F, raw, [8], [0]), 1][np.abs(V[shared(F, raw, [8], [0]), 0]) < 0.03].max()))
zb_ = V[shared(F, raw, [15, 20], [8]), :3]; YB = float(np.median(zb_[zb_[:, 1] < zb_[:, 1].min() + 0.012, 1]))
XL, nL = med_border([19], [20], YB + 0.01, YB + 0.12, 0)
XR, nR = med_border([15], [8], YB + 0.01, YB + 0.12, 0)
print(f"   zip tape: x {XL:.4f}..{XR:.4f} ({nL}/{nR} border points), bottom y {YB:.4f}")
def depth_visible(Fc, occ, tol=0.0008, px=0.00025):
    """Faces in Fc that the eye sees from +Z, with all faces in occ as occluders (orthographic depth buffer)."""
    def samples(ff):
        k = np.clip(np.ceil(np.max([np.linalg.norm(V[ff[:, i], :2] - V[ff[:, j], :2], axis=1) for i, j in ((0, 1), (1, 2), (2, 0))], 0) / px), 1, 30).astype(int)
        out_p, out_f = [], []
        for kv in np.unique(k):
            sel_ = np.where(k == kv)[0]
            bb = np.array([(i / kv, j / kv) for i in range(kv + 1) for j in range(kv + 1 - i)]); bb = np.c_[bb, 1 - bb.sum(1)]
            pts = np.einsum("sk,fkd->fsd", bb, V[ff[sel_], :3])
            out_p.append(pts.reshape(-1, 3)); out_f.append(np.repeat(sel_, len(bb)))
        return np.concatenate(out_p), np.concatenate(out_f)
    po, _ = samples(F[occ]); x0, y0_ = po[:, 0].min(), po[:, 1].min()
    key = lambda p: (np.round((p[:, 0] - x0) / px).astype(np.int64) * 100000 + np.round((p[:, 1] - y0_) / px).astype(np.int64))
    ko = key(po); uk, inv = np.unique(ko, return_inverse=True); zbuf = np.full(len(uk), -np.inf); np.maximum.at(zbuf, inv, po[:, 2])
    pc, fc_ = samples(F[Fc]); kc = key(pc); j = np.clip(np.searchsorted(uk, kc), 0, len(uk) - 1)
    vis = (uk[j] == kc) & (pc[:, 2] >= zbuf[j] - tol)
    frac = np.bincount(fc_, vis, minlength=len(Fc)) / np.maximum(np.bincount(fc_, minlength=len(Fc)), 1)
    return frac > 0.5
cz = V[F, :3].mean(1)
zzone = np.isin(raw, [5, 8, 15, 18, 19, 20]) & (np.abs(cz[:, 0] - (XL + XR) / 2) < 0.035) & (cz[:, 1] > YB - 0.02) & \
        (cz[:, 2] > 0) & (neck_out(cz) < 0)
for fld in (lambda: V[:, 0] - XL, lambda: V[:, 0] - XR, lambda: V[:, 1] - YB):
    src = CUT(fld(), zzone); zzone = zzone[src]
cz = V[F, :3].mean(1)
occ = (np.abs(cz[:, 0] - (XL + XR) / 2) < 0.06) & (cz[:, 1] > YB - 0.05) & (cz[:, 1] < ztop + 0.05) & (cz[:, 2] > 0)
zf = np.where(zzone)[0]; vis = depth_visible(zf, occ)
inside_lines = (cz[zf, 0] > XL) & (cz[zf, 0] < XR) & (cz[zf, 1] > YB)
new = np.where(vis, np.where(inside_lines, ZIP, FRONT),
               np.where(np.isin(raw[zf], [15, 18, 20]), ZIP, np.where(np.isin(raw[zf], [8, 19]), FRONT, lab[zf])))
print(f"   zip zone: {len(zf)} faces, {int(vis.sum())} seen from the front; {int((new == ZIP).sum())} zip, {int((new == FRONT).sum())} front body")
lab[zf] = new

# ---------- 2e. sleeve seams: keep Tripo's armhole seam but re-cut its ragged line on a smooth curve where the curve
# fits (offset from the armhole's best-fit plane, Fourier in the angle round it); the underarm keeps Tripo's line
for s_ in (LS, RS):
    if os.environ.get("ARM_SMOOTH", "1") != "1": break
    for slab, side_labs in ((SL_OUT[s_], [FRONT, BACK]), (SL_IN[s_], [FRONT_IN, BACK_IN])):
        bv = shared(F, lab, [slab], side_labs)
        if len(bv) < 30: print("   sleeve seam: too few border points"); continue
        Ca = V[bv, :3].mean(0); _, _, Va = np.linalg.svd(V[bv, :3] - Ca, full_matrices=False)
        na = Va[2] * np.sign(Va[2][0] if s_ == LS else -Va[2][0])
        a1 = Va[0]; a2 = np.cross(na, a1)
        def tha(P): R = P - Ca; return np.arctan2(R @ a2, R @ a1), R @ na
        th, hh = tha(V[bv, :3]); k_ = np.ones(len(bv), bool)
        for _ in range(3):
            ca_, *_ = np.linalg.lstsq(fourier(th[k_], 8), hh[k_], rcond=None)
            rs_ = hh - fourier(th, 8) @ ca_; k_ = np.abs(rs_) < 2.5 * rs_[k_].std() + 1e-4
        thv, hv = tha(V[:, :3]); fld = hv - fourier(thv, 8) @ ca_      # > 0: toward the cuff (sleeve)
        czs = V[F, :3].mean(1)
        dB, iB = cKDTree(V[bv, :3]).query(czs)
        fits = (np.abs(rs_)[iB] < env("ARM_FIT_TOL", "0.003")) & (V[bv[iB], 1] > Ca[1] - env("ARM_LOW", "0.0"))
        zone = np.isin(lab, [slab] + side_labs) & (dB < 0.03) & fits
        src = CUT(fld, zone); zone = zone[src]
        czs = V[F, :3].mean(1); tc, hc = tha(czs); fc = hc - fourier(tc, 8) @ ca_
        to_s = zone & (fc > 0) & (lab != slab); to_b = zone & (fc < 0) & (lab == slab)
        lab[to_s] = slab
        if to_b.any():
            don = np.where(np.isin(lab, side_labs) & ~zone)[0]; tb = np.where(to_b)[0]
            _, nn_ = cKDTree(czs[don]).query(czs[tb]); lab[tb] = lab[don[nn_]]
        print(f"   sleeve {s_} seam ({'outside' if slab == SL_OUT[s_] else 'lining'}): {len(bv)} border points, rms {1000 * rs_[k_].std():.1f}, {int(to_s.sum())} faces to sleeve, {int(to_b.sum())} to body")

# ---------- 2f. islands: any small connected patch of a label takes the label most of its neighbours have
ALL = [COL, ZIP, FRONT, BACK, FRONT_IN, BACK_IN, HEM, SL_OUT[LS], SL_OUT[RS], SL_IN[LS], SL_IN[RS]]
pr = np.array(edge_faces(F)); fixed = 0
for _ in range(8):
    same = lab[pr[:, 0]] == lab[pr[:, 1]]; ps = pr[same]
    ncomp, cid = csg.connected_components(sp.coo_matrix((np.ones(len(ps)), (ps[:, 0], ps[:, 1])), shape=(len(F), len(F))), directed=False)
    size = np.bincount(cid)
    # the zip pieces are small by nature: only crumbs (< 40 faces) of zip / collar move
    small = (size[cid] < 400) & ~np.isin(lab, [ZIP, COL]) | (size[cid] < 40)
    cand = np.unique(cid[small & np.isin(lab, ALL)])
    if not len(cand): break
    dp = pr[~same]; changed = 0
    for c_ in cand:
        m_ = cid == c_
        nb = np.r_[lab[dp[m_[dp[:, 0]], 1]], lab[dp[m_[dp[:, 1]], 0]]]
        nb = nb[np.isin(nb, ALL)]
        if len(nb): lab[m_] = np.bincount(nb).argmax(); changed += int(m_.sum())
    fixed += changed
    if not changed: break
print(f"   islands relabelled: {fixed} faces")
if os.environ.get("DEBUG_NPZ"):
    np.savez(os.environ["DEBUG_NPZ"], V=V, F=F, lab=lab, raw=raw)

# ---------- 3. sleeves: open along the underarm (plane through the sleeve axis and the armpit)
seam_info = {}; COPY_PAIRS = []
for s in (LS, RS):
    arm = shared(F, lab, [SL_OUT[s]], [FRONT, BACK]); cuffv = shared(F, lab, [SL_OUT[s]], [SL_IN[s]])
    ca, cc = V[arm, :3].mean(0), V[cuffv, :3].mean(0)
    ax = (cc - ca) / np.linalg.norm(cc - ca)
    pit = V[arm[np.argmin(V[arm, 1])], :3]
    print(f"   sleeve {s}: armhole centre {np.round(ca, 3)}, cuff centre {np.round(cc, 3)}, armpit {np.round(pit, 3)}")
    d = pit - ca; d -= ax * (d @ ax); d /= np.linalg.norm(d)
    n = np.cross(ax, d)
    msl = np.isin(lab, [SL_OUT[s], SL_IN[s]])
    CUT((V[:, :3] - ca) @ n, msl)
    f = (V[:, :3] - ca) @ n
    msl = np.isin(lab, [SL_OUT[s], SL_IN[s]])
    zero = (np.abs(f) < 1e-9) & (((V[:, :3] - ca) @ d) > 0)
    zero &= np.isin(np.arange(len(V)), F[msl])
    sub = F[msl]; E = np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]]
    E = E[zero[E[:, 0]] & zero[E[:, 1]]]
    G = sp.coo_matrix((np.ones(len(E)), (E[:, 0], E[:, 1])), shape=(len(V),) * 2)
    nc, cl_ = csg.connected_components(G, directed=False)
    zv_all = np.where(zero)[0]
    comps = {c: (cl_[zv_all] == c).sum() for c in np.unique(cl_[zv_all])}
    # keep the seam line that starts at the armpit and runs to the cuff (the longest piece reaching near the armpit)
    near_pit = {c: np.linalg.norm(V[zv_all[cl_[zv_all] == c], :3] - pit, axis=1).min() for c in comps}
    okc = [c for c in comps if near_pit[c] < 0.01] or list(comps)
    keepc = max(okc, key=lambda c: comps[c])
    # open every piece of the plane's line on the underarm side: any piece left closed leaves faces that run from
    # u = 0 to u = 1 across the whole pattern (folds cross the plane more than once near the armpit)
    armv = set(arm.tolist()); cufv_ = set(cuffv.tolist())
    for c in sorted(comps, key=lambda c: -comps[c]):
        pv = zv_all[cl_[zv_all] == c]
        da = cKDTree(V[arm, :3]).query(V[pv, :3])[0].min(); dc = cKDTree(V[cuffv, :3]).query(V[pv, :3])[0].min()
        print(f"     piece {c}: {len(pv)} pts, nearest armhole {1000 * da:.1f} mm, nearest cuff fold {1000 * dc:.1f} mm, "
              f"touches armhole {len(armv & set(pv.tolist()))}, cuff {len(cufv_ & set(pv.tolist()))}, "
              f"faces outside {np.isin(F[lab == SL_OUT[s]], pv).any(1).sum()} lining {np.isin(F[lab == SL_IN[s]], pv).any(1).sum()}")
    zero = np.zeros(len(V), bool); zero[zv_all[cl_[zv_all] == keepc]] = True
    print(f"   seam line pieces {sorted(comps.values(), reverse=True)[:5]}, opened the one from the armhole ({zero.sum()} points)")
    pos_face = msl & (f[F] > 1e-9).any(1)
    zv = np.where(zero)[0]; copy = np.full(len(V), -1); copy[zv] = len(V) + np.arange(len(zv))
    V = np.r_[V, V[zv]]; COPY_PAIRS.append((copy[zv], zv))
    sel = pos_face[:, None] & zero[F]
    F = np.where(sel, copy[F], F)
    seam_info[s] = dict(ax=ax, d=d, n=n, ca=ca, copies=set(copy[zv].tolist()), originals=set(zv.tolist()))
    print(f"sleeve {s}: armhole {len(arm)} cuff {len(cuffv)} seam verts {len(zv)}")

ORIG = np.arange(len(V))
for c_, o_ in COPY_PAIRS: ORIG[c_] = o_
# the opened underarm must be one cut from the sleeve's edge: a stretch of it that ends up as a closed slit (its own
# little boundary loop inside the sleeve) is sewn shut again
for s in (LS, RS):
    for L in (SL_OUT[s], SL_IN[s]):
        sub = F[lab == L]; E = np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]]
        ss = np.sort(E, 1); u_, c_ = np.unique(ss, axis=0, return_counts=True); be = u_[c_ == 1]
        G_ = sp.coo_matrix((np.ones(len(be)), (be[:, 0], be[:, 1])), shape=(len(V),) * 2)
        nc_, cl_ = csg.connected_components(G_, directed=False)
        bv = np.unique(be); comp = cl_[bv]; sizes = {c: (comp == c).sum() for c in np.unique(comp)}
        main = max(sizes, key=sizes.get)
        for c in sizes:
            if c == main: continue
            vv = bv[comp == c]; cp_ = vv[ORIG[vv] != vv]
            if len(cp_):
                fm_ = lab == L
                F[fm_] = np.where(np.isin(F[fm_], cp_), ORIG[F[fm_]], F[fm_])
                print(f"   sleeve {s} {'outside' if L == SL_OUT[s] else 'lining'}: closed a {len(vv)}-point slit of the underarm cut")
# hem band: front / back by the same split
cz = V[F, :3].mean(1)
lab = np.where(lab == HEM, np.where(cz[:, 2] > split_z(cz), HEM_F, HEM_B), lab)

# ---------- 4. pattern outlines from the layout's preset PNGs
def outline(path):
    im = np.array(Image.open(path).convert("RGBA"))[:, :, 3] > 128
    H, W = im.shape
    c = max(measure.find_contours(np.pad(im, 1).astype(float), 0.5), key=len) - 1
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
        seg = cyc(xy, a, b)
        idx = (np.arange(a, a + len(seg)) % len(xy))
        p0, p1 = xy[a], xy[b]; dn = np.abs(np.cross(p1 - p0, seg - p0)) / np.linalg.norm(p1 - p0)
        return idx[np.argmax(dn)]
    return dict(NL=nl, NR=nr, AL=al, AR=ar, HL=hl, HR=hr), tip
def ordered(xy, names, L):
    return sorted(names, key=lambda k: (L[k] - L[names[0]]) % len(xy))
def body_target(path):
    xy, W, H = outline(path)
    L, tip = body_landmarks(xy, W, H)
    if not (ordered(xy, ["NL", "NR", "AR", "HR", "HL", "AL"], L) == ["NL", "NR", "AR", "HR", "HL", "AL"]):
        xy = xy[::-1].copy(); L, tip = body_landmarks(xy, W, H)
    assert ordered(xy, ["NL", "NR", "AR", "HR", "HL", "AL"], L) == ["NL", "NR", "AR", "HR", "HL", "AL"], "body contour order"
    L["SR"] = tip(L["NR"], L["AR"]); L["SL"] = tip(L["AL"], L["NL"])
    seq = ["NL", "NR", "SR", "AR", "HR", "HL", "AL", "SL"]
    segs = {f"{a}-{b}": cyc(xy, L[a], L[b]) for a, b in zip(seq, seq[1:] + seq[:1])}
    return segs, W, H
def arclen(p, win=9):
    """Arc-length share along a 3D polyline, measured on a smoothed copy so wrinkle zig-zags don't count."""
    if len(p) > 2 * win:
        k = np.ones(win) / win
        p = np.c_[[np.convolve(np.pad(p[:, i], win // 2, mode="edge"), k, mode="valid") for i in range(3)]].T
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    return d / d[-1]
def length3(p, win=9):
    if len(p) > 2 * win:
        k = np.ones(win) / win
        p = np.c_[[np.convolve(np.pad(p[:, i], win // 2, mode="edge"), k, mode="valid") for i in range(3)]].T
    return float(np.linalg.norm(np.diff(p, axis=0), axis=1).sum())
def resample(poly, t):
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(poly, axis=0), axis=1))]
    d /= d[-1] if d[-1] > 0 else 1
    return np.c_[np.interp(t, d, poly[:, 0]), np.interp(t, d, poly[:, 1])]
def polylen(poly): return float(np.linalg.norm(np.diff(poly, axis=0), axis=1).sum())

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
    if len(loops) > 1:
        print("   note: extra boundary loops", [(len(l), V[l, :3].mean(0).round(3).tolist()) for l in loops[1:6]])
        for l in loops[1:3]:
            nf = np.isin(F, l).any(1) & ~m
            print("     faces of other labels on it:", dict(zip(*np.unique(lab[nf], return_counts=True))), "copies among its points", int((ORIG[l] != l).sum()))
    return np.array(loops[0])

def fit3d(X, U, pinned, h, wrap=0.0):
    """UV as a Gaussian-weighted local linear function of 3D position (radius h); pinned edges stay, ramp over 2h."""
    tree = cKDTree(X); out = U.copy(); n = len(X)
    for s0 in range(0, n, 4000):
        q_ = np.arange(s0, min(n, s0 + 4000))
        nb = tree.query_ball_point(X[q_], 2.5 * h)
        for j, (i, ids) in enumerate(zip(q_, nb)):
            ids = np.asarray(ids); D = X[ids] - X[i]
            w = np.exp(-(D ** 2).sum(1) / (2 * h * h))
            A = np.c_[np.ones(len(ids)), D] * np.sqrt(w)[:, None]
            Ui = U[ids].copy()
            if wrap: Ui[:, 0] = U[i, 0] + (Ui[:, 0] - U[i, 0] + wrap / 2) % wrap - wrap / 2
            coef, *_ = np.linalg.lstsq(A, Ui * np.sqrt(w)[:, None], rcond=None)
            out[i] = coef[0]
    bd, _ = cKDTree(X[pinned]).query(X) if pinned.any() else (np.full(n, 1e9), None)
    t = np.clip(bd / (2 * h), 0, 1)[:, None]; out = U + t * (out - U); out[pinned] = U[pinned]
    k = 1536 / max(np.ptp(U[:, 0]), np.ptp(U[:, 1]), 1e-9)
    dv = np.linalg.norm(out - U, axis=1) * k
    print(f"   3D fit (h {h}): wobble removed px median {np.median(dv):.2f}, p95 {np.percentile(dv, 95):.2f}")
    return out

def signed_area(T, U):
    a = U[T[:, 1]] - U[T[:, 0]]; c = U[T[:, 2]] - U[T[:, 0]]; return a[:, 0] * c[:, 1] - a[:, 1] * c[:, 0]
def flipped(T, U):
    ar = signed_area(T, U); sg = np.sign(np.sum(np.sign(ar))) or 1.0
    return sg * ar <= 0                                     # turned over (or degenerate) against the panel
def nflip(T, U): return int(flipped(T, U).sum())
def untangle(T, U, Uh, fixed, X=None, edge_lp=True):
    """Flip rejection: faces the 3D fit turns over (that the harmonic map had the right way round) take back the
    harmonic solution at their corners, fading back to the fit over the next two rings. Faces that are already turned
    over in the harmonic map are slivers on cut lines and the mesh's own fold-overs; they are left alone (moving
    single points to unfold them leaves visible drips in the print)."""
    n = len(U); f0 = nflip(T, U)
    A = sp.coo_matrix((np.ones(6 * len(T)), (np.r_[T[:, 0], T[:, 1], T[:, 2], T[:, 1], T[:, 2], T[:, 0]],
                                             np.r_[T[:, 1], T[:, 2], T[:, 0], T[:, 0], T[:, 1], T[:, 2]])), shape=(n, n)).tocsr()
    A.data[:] = 1.0
    grow = lambda mask: mask | (A @ mask.astype(float) > 0)
    hf = flipped(T, Uh)
    for _ in range(4):
        fl = flipped(T, U) & ~hf
        if not fl.any(): break
        bad = np.zeros(n, bool); bad[T[fl].ravel()] = True
        r1 = grow(bad); r2 = grow(r1); r3 = grow(r2)
        w = np.where(r1, 1.0, np.where(r2, 2 / 3, np.where(r3, 1 / 3, 0.0)))[:, None] * (~fixed)[:, None]
        U = (1 - w) * U + w * Uh
    # slivers along the pinned edge (the cloth's ragged cut edge laid on the smooth outline): move each free corner
    # within two rings of the edge to the centre of its 1-ring's kernel (a small LP), a few sweeps; nothing farther in
    # moves (moving interior points leaves drips in the print)
    from scipy.optimize import linprog
    near_edge = grow(grow(fixed)) & ~fixed
    vf = {}
    for k, t in enumerate(T):
        for v in t:
            if near_edge[v]: vf.setdefault(v, []).append(k)
    for _ in range(8 if edge_lp else 0):
        fl = flipped(T, U)
        cand = [v for v in np.unique(T[fl].ravel()) if near_edge[v]]
        if not cand: break
        sg = np.sign(np.sum(np.sign(signed_area(T, U)))) or 1.0
        for v in cand:
            rows, rhs = [], []
            for k in vf[v]:
                t = list(T[k]); i = t.index(v); a_, b_ = U[t[(i + 1) % 3]], U[t[(i + 2) % 3]]
                d = a_ - b_; L = np.linalg.norm(d) + 1e-12
                rows.append([-sg * d[1], sg * d[0], L]); rhs.append(sg * (a_[0] * b_[1] - a_[1] * b_[0]))
            nb = U[[w_ for k in vf[v] for w_ in T[k] if w_ != v]]; lo, hi = nb.min(0), nb.max(0)
            res = linprog([0, 0, -1], A_ub=np.array(rows), b_ub=np.array(rhs), bounds=[(lo[0], hi[0]), (lo[1], hi[1]), (None, None)], method="highs")
            if res.status == 0 and res.x[2] > 0: U[v] = res.x[:2]
    left = flipped(T, U)
    msg = ""
    if X is not None and left.any():
        a3 = np.linalg.norm(np.cross(X[T[:, 1]] - X[T[:, 0]], X[T[:, 2]] - X[T[:, 0]]), axis=1) / 2
        msg = f"; left: {int((left & hf).sum())} already turned in the harmonic map, {int((left & ~hf).sum())} from the fit, " \
              f"median size {np.median(a3[left]) / np.median(a3):.2f} of a typical face, all together {a3[left].sum() / np.median(a3):.1f} typical faces of area, " \
              f"{int(grow(grow(fixed))[T[left]].any(1).sum())} within two rings of the panel edge"
    print(f"   flip rejection: {f0} -> {int(left.sum())} turned-over faces{msg}")
    return U

def harmonic(V, F, m, bidx, bxy, base=None, smooth_w=0, piece=None, edge_lp=True):
    """base (per vertex of V, or None): solve only the harmonic correction from base to the pinned edge."""
    sub = F[m]; verts = np.unique(sub); idx = np.full(len(V), -1); idx[verts] = np.arange(len(verts))
    T = idx[sub]; X = V[verts, :3]; n = len(verts)
    Xw = X
    if smooth_w:
        # weights from a smoothed copy (stitch tucks and wrinkles ironed out, edge held): the map follows the
        # garment's shape, not its sewing detail. The mesh itself is not changed
        Au = sp.coo_matrix((np.ones(6 * len(T)), (np.r_[T[:, 0], T[:, 1], T[:, 2], T[:, 1], T[:, 2], T[:, 0]],
                                                   np.r_[T[:, 1], T[:, 2], T[:, 0], T[:, 0], T[:, 1], T[:, 2]])), shape=(n, n)).tocsr()
        Au.data[:] = 1.0; dg = np.asarray(Au.sum(1)).ravel()
        hold = np.zeros(n, bool); hold[idx[bidx]] = True
        Xw = X.copy()
        for _ in range(smooth_w):
            Xn = 0.5 * Xw + 0.5 * (Au @ Xw) / dg[:, None]; Xw = np.where(hold[:, None], Xw, Xn)
    # holes (boundary loops with nothing pinned, e.g. a pocket of lining showing through the cuff fold, the zip's
    # corner notches) are capped with a fan round a virtual centre point for the solve only: with free hole edges the
    # map can bulge past the piece's outline there; capped, every point stays a positive blend of its neighbours
    Tw = T; nv = n
    E_ = np.r_[T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]
    key = np.sort(E_, 1); u_, inv_, c_ = np.unique(key, axis=0, return_inverse=True, return_counts=True)
    bE = E_[c_[inv_.ravel()] == 1]
    if len(bE):
        G_ = sp.coo_matrix((np.ones(len(bE)), (bE[:, 0], bE[:, 1])), shape=(n, n))
        nc_, cl_ = csg.connected_components(G_, directed=False)
        pinned_ = np.zeros(n, bool); pinned_[idx[bidx]] = True
        caps = []
        for c in np.unique(cl_[bE[:, 0]]):
            ee = bE[cl_[bE[:, 0]] == c]
            if pinned_[ee.ravel()].any(): continue
            caps.append(np.c_[ee[:, 1], ee[:, 0], np.full(len(ee), nv)]); nv += 1
            Xw = np.r_[Xw, Xw[np.unique(ee)].mean(0)[None]]
        if caps:
            Tw = np.r_[T, np.concatenate(caps)]; print(f"   capped {len(caps)} hole(s) for the solve")
    I, J, W_ = [], [], []
    for k in range(3):
        i, j, o = Tw[:, k], Tw[:, (k + 1) % 3], Tw[:, (k + 2) % 3]
        e1_, e2_ = Xw[i] - Xw[o], Xw[j] - Xw[o]
        cot = (e1_ * e2_).sum(1) / (np.linalg.norm(np.cross(e1_, e2_), axis=1) + 1e-20)
        w = np.maximum(cot, 1e-3) / 2
        I += [i, j]; J += [j, i]; W_ += [w, w]
    Wm = sp.coo_matrix((np.concatenate(W_), (np.concatenate(I), np.concatenate(J))), shape=(nv, nv)).tocsr()
    Lap = sp.diags(np.asarray(Wm.sum(1)).ravel()) - Wm
    b = idx[bidx]; isb_ = np.zeros(nv, bool); isb_[b] = True
    # pieces of the panel not joined to its pinned edge (crumbs) are left out of the solve and take the UV of the
    # nearest solved point
    ncc, ccl = csg.connected_components(Wm, directed=False)
    live = np.isin(ccl, np.unique(ccl[b])); fr = np.where(~isb_ & live)[0]
    B0 = np.zeros((n, 2)) if base is None else base[verts]
    U = np.zeros((nv, 2)); U[b] = bxy - B0[b]
    A = Lap[fr][:, fr].tocsc()
    solve = spl.factorized(A)
    rhs = -Lap[fr][:, b] @ U[b]
    U[fr, 0] = solve(rhs[:, 0]); U[fr, 1] = solve(rhs[:, 1])
    U = U[:n] + B0; isb = isb_[:n]; live = live[:n]
    if (~live).any():
        _, nn_ = cKDTree(X[live]).query(X[~live]); U[~live] = U[live][nn_]
        print(f"   {int((~live).sum())} points in crumbs off the panel's edge took their nearest neighbour's UV")
    Uh = U.copy(); print(f"   harmonic: turned-over faces {nflip(T, Uh)}")
    h = env("UV_FIT", "0.008")
    if h > 0: U = fit3d(V[verts, :3], U, isb, h); print(f"   after 3D fit: turned-over faces {nflip(T, U)}")
    if os.environ.get("UNTANGLE", "restore") != "none": U = untangle(T, U, Uh, isb, X=X, edge_lp=edge_lp)
    if piece is not None:
        # points the fit pushed off the piece (> 1 px past its outline) go back to the harmonic map, fading out over
        # two rings; report how many are left and where they came from
        al = np.array(Image.open(piece).convert("RGBA"))[:, :, 3] > 128; Hh, Ww = al.shape
        dist = ndimage.distance_transform_edt(~al)
        offp = lambda UU: dist[np.clip(UU[:, 1].astype(int), 0, Hh - 1), np.clip(UU[:, 0].astype(int), 0, Ww - 1)]
        A_ = sp.coo_matrix((np.ones(6 * len(T)), (np.r_[T[:, 0], T[:, 1], T[:, 2], T[:, 1], T[:, 2], T[:, 0]],
                                                  np.r_[T[:, 1], T[:, 2], T[:, 0], T[:, 0], T[:, 1], T[:, 2]])), shape=(n, n)).tocsr()
        grow = lambda mk: mk | (A_ @ mk.astype(float) > 0)
        o0 = int((offp(U) > 1).sum()); oh = int((offp(Uh) > 1).sum())
        for _ in range(3):
            bad = (offp(U) > 1) & ~isb
            if not bad.any(): break
            r1 = grow(bad); r2 = grow(r1)
            w = np.where(bad, 1.0, np.where(r1, 2 / 3, np.where(r2, 1 / 3, 0.0)))[:, None] * (~isb)[:, None]
            U = (1 - w) * U + w * Uh
        print(f"   off the piece (> 1 px): harmonic map {oh}, after the fit {o0}, after putting them back {int((offp(U) > 1).sum())} (max {offp(U).max():.1f} px)")
    flips = nflip(T, U)
    return verts, U, flips

def runs_of(types, short=45):
    """Cyclic runs of equal types -> list of (type, start, end) over edge indices; short runs between two runs of one
    type (or any run under 4 edges) take their type."""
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

UV = np.full((len(V), 2), np.nan); UVS = {}
NAME = {COL: "neck", ZIP: "neck", HEM_F: "hem", HEM_B: "hem", FRONT_IN: "hem", BACK_IN: "hem",
        SL_OUT[LS]: "arm+", SL_OUT[RS]: "arm-", SL_IN[LS]: "arm+", SL_IN[RS]: "arm-"}
CODES = {"neck": 0, "hem": 1, "arm+": 2, "arm-": 3, "seam": 4, "?": 5}
def boundary_types(m):
    pairs = edge_faces(F); ek = {}
    for a, b in pairs:
        for x, y in ((a, b), (b, a)):
            if m[x] and not m[y]:
                Fx, Fy = ORIG[F[x]], ORIG[F[y]]            # the opened underarm seam: copies count as their originals
                for e in ((Fx[0], Fx[1]), (Fx[1], Fx[2]), (Fx[2], Fx[0])):
                    if set(e) <= set(Fy): ek[(min(e), max(e))] = lab[y]
    return ek
def loop_runs(loop, ek):
    n = len(loop); loop = ORIG[loop]
    types = [ek.get((min(loop[i], loop[(i + 1) % n]), max(loop[i], loop[(i + 1) % n])), -1) for i in range(n)]
    tn = [NAME.get(t, "seam" if t in (FRONT, BACK) else "?") for t in types]
    r = runs_of(np.array([CODES[t] for t in tn])); ic = {v: k for k, v in CODES.items()}
    r = [(ic[t], a, b) for t, a, b in r]
    k = [t for t, _, _ in r].index("neck"); return r[k:] + r[:k]
def map_body(face_label, preset_png, mirror):
    """mirror False = seen from the front (image left = -X)."""
    m = lab == face_label; loop = disk_loop(F, m); ek = boundary_types(m)
    r = loop_runs(loop, ek)
    print("   runs", [(t, (b - a) % len(loop) + 1) for t, a, b in r])
    for t, a, b in r:
        if t == "?":
            vv = [loop[(a + e) % len(loop)] for e in range((b - a) % len(loop) + 2)]
            vv = ORIG[vv]; print("     ? run labels", [ek.get((min(vv[i], vv[i + 1]), max(vv[i], vv[i + 1])), -1) for i in range(len(vv) - 1)], "at", V[vv, :3].mean(0).round(3))
    assert len(r) == 8, "expected 8 boundary runs on a body panel"
    left_arm = "arm+" if mirror else "arm-"
    if r[2][0] == left_arm: loop = loop[::-1].copy(); r = loop_runs(loop, ek)
    assert r[2][0] != left_arm and r[6][0] == left_arm, f"orientation {[t for t, _, _ in r]}"
    n = len(loop)
    segs, W, H = body_target(preset_png)
    order = ["NL-NR", "NR-SR", "SR-AR", "AR-HR", "HR-HL", "HL-AL", "AL-SL", "SL-NL"]
    runv = {sname: [loop[(a + e) % n] for e in range(((b - a) % n) + 2)] for (t, a, b), sname in zip(r, order)}
    # pattern px per 3D unit, from the side seams and the hem
    sc = sum(polylen(segs[k]) for k in ("AR-HR", "HR-HL", "HL-AL")) / sum(length3(V[runv[k], :3]) for k in ("AR-HR", "HR-HL", "HL-AL"))
    bidx, bxy = [], []
    for sname in order:
        vs = runv[sname]
        ov_ = ORIG[vs]; et = [ek.get((min(ov_[i], ov_[i + 1]), max(ov_[i], ov_[i + 1]))) for i in range(len(vs) - 1)]
        zi = [i for i, t_ in enumerate(et) if t_ == ZIP]
        if sname == "NL-NR" and zi:
            # the zip opening splits the front at the centre line: neck curve to its centre point C, down the centre
            # line by the zip's length, across the tape's end, back up, then on along the neck curve
            seg = segs[sname]; low = seg[:, 1] > seg[:, 1].max() - 40
            ic_ = np.where(low)[0][np.argmin(np.abs(seg[low, 0] - W / 2))]; Cx, Cy = seg[ic_]
            i0, i1 = zi[0], zi[-1] + 1
            nL, zv_, nR = vs[:i0 + 1], vs[i0:i1 + 1], vs[i1:]
            assert V[zv_[0], 0] < V[zv_[-1], 0], "zip run should go from -X to +X"
            yz = V[zv_, 1]; bot = np.where(yz < YB + 0.003)[0]; jb0, jb1 = bot.min(), bot.max()
            lft, btm, rgt = zv_[:jb0 + 1], zv_[jb0:jb1 + 1], zv_[jb1:]
            Lz = sc * 0.5 * (length3(V[lft, :3]) + length3(V[rgt, :3])); Zy = Cy + Lz
            pts = [resample(seg[:ic_ + 1], arclen(V[nL, :3]))[:-1]]
            t_ = arclen(V[lft, :3]); pts.append(np.c_[np.full(len(lft), Cx - 0.5), Cy + t_ * Lz][:-1])
            t_ = arclen(V[btm, :3]) if len(btm) > 1 else np.zeros(1); pts.append(np.c_[Cx - 0.5 + t_, np.full(len(btm), Zy)][:-1])
            t_ = arclen(V[rgt, :3]); pts.append(np.c_[np.full(len(rgt), Cx + 0.5), Zy - t_ * Lz][:-1])
            pts.append(resample(seg[ic_:], arclen(V[nR, :3])))
            xy = np.concatenate(pts)
            print(f"   zip opening: neck {len(nL)}+{len(nR)} verts, zip edges {len(lft)}/{len(btm)}/{len(rgt)}, "
                  f"{Lz:.0f} px down the centre line from ({Cx:.0f}, {Cy:.0f}); {sc:.0f} px per unit")
            assert len(xy) == len(vs), (len(xy), len(vs))
        else:
            xy = resample(segs[sname], arclen(V[vs, :3]))
        bidx += vs[:-1]; bxy.append(xy[:-1])
    bxy = np.concatenate(bxy)
    verts, U, flips = harmonic(V, F, m, np.array(bidx), bxy, piece=preset_png)
    UV[verts] = U / [W, H]; UVS[face_label] = (verts, U / [W, H])
    print(f"   mapped {len(verts)} verts, turned-over faces {flips} of {int(m.sum())}")

print("front:"); map_body(FRONT, f"{preset}/front.png", mirror=False)
print("back:"); map_body(BACK, f"{preset}/back.png", mirror=True)

def map_sleeve_cyl(s, preset_png, raw=False):
    """Unwrap round the sleeve's axis, sewn like the pattern: a Coons patch from the four pattern edges (underarm
    seam = the slanted side edges, cuff fold = the hem row, armhole = the cap curve); height above the cuff in real
    distance near the cuff (one px-per-unit scale all round), easing into the cap at the armhole. (tee: SLEEVE_V=cuff)"""
    m = lab == SL_OUT[s]; vs = verts_of(F, m); info = seam_info[s]
    ax, d, n_, ca = info["ax"], info["d"], info["n"], info["ca"]
    r = V[vs, :3] - ca; t = r @ ax
    phi = np.mod(np.arctan2(r @ n_, r @ d), 2 * np.pi)
    cp = np.isin(vs, list(info["copies"])); og = np.isin(vs, list(info["originals"]))
    phi[cp] = 0; phi[og] = 2 * np.pi                        # copies sit on the positive side (phi just above 0)
    u = phi / (2 * np.pi)
    front_at_quarter = n_[2] > 0
    if (s == LS) != front_at_quarter: u = 1 - u                 # +X sleeve: image-left = front; -X: image-left = back
    bins = 72; bi = np.clip((u * bins).astype(int), 0, bins - 1)
    tmin = np.full(bins, np.inf); tmax = np.full(bins, -np.inf)
    np.minimum.at(tmin, bi, t); np.maximum.at(tmax, bi, t)
    k = np.ones(5) / 5
    sm = lambda a: np.convolve(np.pad(a, 2, mode="wrap"), k, mode="valid")
    tmin, tmax = sm(tmin), sm(tmax)
    uc = (np.arange(bins) + 0.5) / bins
    tt, tb = np.interp(u, uc, tmin), np.interp(u, uc, tmax)
    im = np.array(Image.open(preset_png).convert("RGBA"))[:, :, 3] > 128; H, W = im.shape
    first = np.where(im.any(0), im.argmax(0), 0)
    ys, xs = np.where(im)
    row = lambda yy: np.where(im[int(np.clip(round(yy), 0, H - 1))])[0]
    cnt = im.sum(1); yh = ys.max()
    while yh > 0 and cnt[yh] < 0.97 * cnt[max(yh - 30, 0)]: yh -= 1
    xlh, xrh = row(yh).min(), row(yh).max()
    xl_ua, xr_ua = xs.min(), xs.max()
    yl_ua = ys[xs == xl_ua].mean(); yr_ua = ys[xs == xr_ua].mean()
    def T(uu):
        x = xl_ua + uu * (xr_ua - xl_ua); return x, first[np.clip(np.round(x).astype(int), 0, W - 1)].astype(float)
    def side(ss, y_ua, left):
        yy = yh + ss * (y_ua - yh)
        xx = np.array([row(v_).min() if left else row(v_).max() for v_ in np.atleast_1d(yy)], float)
        return xx, yy
    Lb = np.maximum(tmax - tmin, 1e-6)
    rb = np.maximum(yh - T(uc)[1], 1) / Lb; sc = float(np.median(rb))
    M = 3.0; amax = 0.95 * M / (M - 1)
    L_ = np.maximum(tb - tt, 1e-6); P_ = np.maximum(yh - T(u)[1], 1)
    q_ = np.clip((tb - t) / L_, 0, 1); a_ = np.minimum(sc * L_ / P_, amax)
    sv = np.clip(a_ * q_ + (1 - a_) * q_ ** M, 0, 1)
    sq = np.linspace(0, 1, 257)
    Lx, Ly = side(sq, yl_ua, True); Rx, Ry = side(sq, yr_ua, False)
    lx, ly = np.interp(sv, sq, Lx), np.interp(sv, sq, Ly); rx, ry = np.interp(sv, sq, Rx), np.interp(sv, sq, Ry)
    bx, by = xlh + u * (xrh - xlh), np.full(len(u), float(yh))
    tx, ty = T(u)
    t0x, t0y = T(np.zeros(1)); t1x, t1y = T(np.ones(1))
    X = (1 - sv) * bx + sv * tx + (1 - u) * lx + u * rx - ((1 - u) * (1 - sv) * xlh + u * (1 - sv) * xrh + (1 - u) * sv * t0x + u * sv * t1x)
    Y = (1 - sv) * by + sv * ty + (1 - u) * ly + u * ry - ((1 - u) * (1 - sv) * yh + u * (1 - sv) * yh + (1 - u) * sv * t0y + u * sv * t1y)
    U = np.c_[X, Y]
    print(f"   sleeve sewn map: hem {xlh}..{xrh}, underarm corners x {xl_ua}/{xr_ua} y {yl_ua:.0f}/{yr_ua:.0f}, "
          f"{sc:.0f} px/unit at the cuff, capped {100 * np.mean(sc / rb > amax):.0f}% of angles")
    if raw: return vs, U
    h = env("UV_FIT", "0.008")
    if h > 0:
        U = fit3d(V[vs, :3], U, cp | og, h, wrap=W - 1)
        U[:, 0] = np.clip(U[:, 0], 0, W - 1)
    UV[vs] = U / [W, H]; UVS[SL_OUT[s]] = (vs, U / [W, H])
    print(f"   cylinder-mapped {len(vs)} verts")

def sleeve_target(path):
    """The sleeve piece's outline cut at its four corners: underarm left/right (the outline's left- and rightmost
    points) and the hem corners. Returns cap (UL->UR), right side (UR->HR), hem (HR->HL), left side (HL->UL)."""
    xy, W, H = outline(path)
    ul = int(np.argmin(xy[:, 0] + 1e-3 * xy[:, 1])); ur = int(np.argmax(xy[:, 0] - 1e-3 * xy[:, 1]))
    im = np.array(Image.open(path).convert("RGBA"))[:, :, 3] > 128
    cnt = im.sum(1); yh = np.where(im.any(1))[0].max()
    while yh > 0 and cnt[yh] < 0.97 * cnt[max(yh - 30, 0)]: yh -= 1
    xs_ = np.where(im[yh])[0]
    hl = int(np.argmin(np.hypot(xy[:, 0] - xs_.min(), xy[:, 1] - yh))); hr = int(np.argmin(np.hypot(xy[:, 0] - xs_.max(), xy[:, 1] - yh)))
    L = dict(UL=ul, UR=ur, HR=hr, HL=hl)
    if ordered(xy, ["UL", "UR", "HR", "HL"], L) != ["UL", "UR", "HR", "HL"]:
        xy = xy[::-1].copy(); n = len(xy); L = {k: n - 1 - v for k, v in L.items()}
    assert ordered(xy, ["UL", "UR", "HR", "HL"], L) == ["UL", "UR", "HR", "HL"], "sleeve contour order"
    seq = ["UL", "UR", "HR", "HL"]
    return {f"{a}-{b}": cyc(xy, L[a], L[b]) for a, b in zip(seq, seq[1:] + seq[:1])}, W, H

def map_sleeve_disk(s, preset_png, lining=False):
    """Sewn like the pattern: the opened sleeve is a disk whose edge is pinned to the piece's outline (armhole -> cap,
    underarm seam -> the two slanted side edges, cuff fold -> the hem row, each by arc length); the inside is a
    fold-free harmonic map (positive weights), then the 3D fit with flip rejection. Nothing can land off the piece."""
    L_me, L_other = (SL_IN[s], SL_OUT[s]) if lining else (SL_OUT[s], SL_IN[s])
    m = lab == L_me; info = seam_info[s]
    loop = disk_loop(F, m); ek = boundary_types(m); n = len(loop)
    oL = ORIG[loop]
    ty = []
    for i in range(n):
        t_ = ek.get((min(oL[i], oL[(i + 1) % n]), max(oL[i], oL[(i + 1) % n])), -1)
        ty.append(1 if t_ == L_other else 2 if t_ == -1 else 0)
    r = runs_of(np.array(ty), short=25)
    names = {0: "arm", 1: "cuff", 2: "seam"}
    print(f"   sleeve {'lining' if lining else 'outside'} edge runs", [(names[t], (b - a) % n + 1) for t, a, b in r],
          "arm neighbours", dict(zip(*np.unique([v_ for v_ in ek.values() if v_ != L_other], return_counts=True))))
    assert [names[t] for t, _, _ in r].count("seam") == 2 and len(r) == 4, "expected arm, seam, cuff, seam"
    k = [t for t, _, _ in r].index(0); r = r[k:] + r[:k]
    runv = [[loop[(a + e) % n] for e in range(((b - a) % n) + 2)] for t, a, b in r]
    flip_lr = (s == LS) != (info["n"][2] > 0)               # as the cylinder map: which seam side is image-left
    right_is_copy = flip_lr
    first_seam_copy = np.isin(runv[1], list(info["copies"])).mean() > 0.5
    if first_seam_copy != right_is_copy:
        loop = loop[::-1].copy(); oL = ORIG[loop]
        ty = ty[::-1]; ty = ty[1:] + ty[:1]             # edge i of the reversed loop joins loop[i], loop[i+1]
        r = runs_of(np.array(ty), short=25); k = [t for t, _, _ in r].index(0); r = r[k:] + r[:k]
        runv = [[loop[(a + e) % n] for e in range(((b - a) % n) + 2)] for t, a, b in r]
    assert [names[t] for t, _, _ in r] == ["arm", "seam", "cuff", "seam"]
    segs, W, H = sleeve_target(preset_png)
    # Tripo's cuff band runs up into the armpit: the underarm seam is only a few mm long in 3D, against the piece's
    # 540 px side edges. Sewing those edges onto the seam alone squeezes the whole lower corner of the piece into a
    # point (the armpit smear). SLEEVE_CORNER=balanced (default) lets each side edge carry on up the armhole from the
    # armpit until the side edge has the cap's px per unit; =seam keeps the strict seam-only corners.
    if os.environ.get("SLEEVE_CORNER", "balanced") == "balanced":
        arm_, sR, cf_, sL = runv
        la = np.r_[0, np.cumsum(np.linalg.norm(np.diff(V[arm_, :3], axis=0), axis=1))]; LA = la[-1]
        pcap, pside = polylen(segs["UL-UR"]), 0.5 * (polylen(segs["UR-HR"]) + polylen(segs["HL-UL"]))
        lseam = 0.5 * (length3(V[sR, :3], 1) + length3(V[sL, :3], 1))
        e = float(np.clip((pside * LA - pcap * lseam) / (pcap + 2 * pside), 0, 0.3 * LA))
        i0 = int(np.searchsorted(la, e)); i1 = int(np.searchsorted(la, LA - e))
        runv = [arm_[i0:i1 + 1], arm_[i1:] + sR[1:], cf_, sL + arm_[1:i0 + 1]]
        print(f"   balanced corners: side edges carry on {1000 * e:.0f} mm-units up the armhole from each seam end "
              f"(seam {1000 * lseam:.1f}, armhole {1000 * LA:.0f})")
    bidx, bxy = [], []
    for vs, key in zip(runv, ["UL-UR", "UR-HR", "HR-HL", "HL-UL"]):
        xy = resample(segs[key], arclen(V[vs, :3], win=9 if len(vs) > 40 else 1))
        if lining and key == "HR-HL":                       # the cuff fold is shared: take the outside's UV there
            ov_, ouv_ = UVS[SL_OUT[s]]; pos_ = np.full(len(V), -1); pos_[ov_] = np.arange(len(ov_))
            have = pos_[vs] >= 0; xy[have] = ouv_[pos_[np.array(vs)[have]]] * [W, H]
        bidx += vs[:-1]; bxy.append(xy[:-1])
    print("   3D lengths arm/seam/cuff/seam", [round(1000 * length3(V[v, :3]), 1) for v in runv],
          "pattern px", [round(polylen(segs[k_])) for k_ in ["UL-UR", "UR-HR", "HR-HL", "HL-UL"]])
    base = None
    if os.environ.get("SLEEVE_BASE", "none") == "cyl":
        # start from the cylinder map (height along the arm: smooth across the cuff's stitch rows) and solve only a
        # harmonic correction that brings its edge onto the sewn outline; the correction is large only at the armpit
        vs0, U0 = map_sleeve_cyl(s, preset_png, raw=True)
        base = np.zeros((len(V), 2)); base[vs0] = U0
    verts, U, flips = harmonic(V, F, m, np.array(bidx), np.concatenate(bxy), base=base, smooth_w=int(env("SLEEVE_SMOOTH_W", "60")), piece=preset_png,
                                 edge_lp=False)   # on a sleeve the edge sweep roughens the cuff fold line in the print
    if not lining: UV[verts] = U / [W, H]
    UVS[L_me] = (verts, U / [W, H])
    print(f"   disk-mapped {len(verts)} verts, turned-over faces {flips} of {int(m.sum())}")

sl_png = {LS: f"{preset}/left_sleeve.png", RS: f"{preset}/right_sleeve.png"}
for s in (LS, RS):
    print("sleeve", s)
    if os.environ.get("SLEEVE_MAP", "disk") == "disk": map_sleeve_disk(s, sl_png[s])
    else: map_sleeve_cyl(s, sl_png[s])

# ---------- 6. the inside layers take the UV of the nearest outside point on the same side
def copy_uv(dst_label, src_label, split=None):
    dv = verts_of(F, lab == dst_label); sv, suv = UVS[src_label]
    out_ = np.zeros((len(dv), 2))
    def near(src_v, src_uv, q_):
        d_, i_ = cKDTree(V[src_v, :3]).query(V[q_, :3], k=6)
        w = 1 / (d_ + 1e-5); w /= w.sum(1, keepdims=True)
        return (src_uv[i_] * w[:, :, None]).sum(1)
    if split is None:
        out_[:] = near(sv, suv, dv)
    else:
        for sgn in (True, False):
            dm = split(dv) == sgn; sm_ = split(sv) == sgn
            if dm.any() and sm_.sum() >= 6: out_[dm] = near(sv[sm_], suv[sm_], dv[dm])
    UVS[dst_label] = (dv, out_)
copy_uv(FRONT_IN, FRONT); copy_uv(BACK_IN, BACK)
# hem band: mirror the design at the hem stitch line, as the cloth folds there (a point d below the line takes the
# UV found d above it); copying the nearest panel point would smear the panel's last row into streaks
for hl, src in ((HEM_F, FRONT), (HEM_B, BACK)):
    dv = verts_of(F, lab == hl); sv, suv = UVS[src]
    qq = V[dv, :3].copy(); yc = fourier(ang_of(qq), KH) @ hem_curve[True]; qq[:, 1] = yc + np.abs(yc - qq[:, 1])
    d_, i_ = cKDTree(V[sv, :3]).query(qq, k=6); w = 1 / (d_ + 1e-5); w /= w.sum(1, keepdims=True)
    UVS[hl] = (dv, (suv[i_] * w[:, :, None]).sum(1))
for s in ((LS, RS) if os.environ.get("SLEEVE_MAP", "disk") == "disk" else ()):
    print("sleeve lining", s); map_sleeve_disk(s, sl_png[s], lining=True)
for s in (() if os.environ.get("SLEEVE_MAP", "disk") == "disk" else (LS, RS)):
    info = seam_info[s]
    def split(vs, info=info):
        o_ = ((V[vs, :3] - info["ca"]) @ info["n"]) > 0
        o_ |= np.isin(vs, list(info["copies"]))
        o_ &= ~np.isin(vs, list(info["originals"]))
        return o_
    copy_uv(SL_IN[s], SL_OUT[s], split)
if env("UV_FIT", "0.008") > 0:
    for L_ in (FRONT_IN, BACK_IN, HEM_F, HEM_B) + ((SL_IN[LS], SL_IN[RS]) if os.environ.get("SLEEVE_MAP", "disk") != "disk" else ()):
        dv, uv_ = UVS[L_]
        if len(dv) < 4: continue
        if L_ in (SL_IN[LS], SL_IN[RS]):
            s_ = LS if L_ == SL_IN[LS] else RS; inf_ = seam_info[s_]
            o_ = ((V[dv, :3] - inf_["ca"]) @ inf_["n"]) > 0
            o_ |= np.isin(dv, list(inf_["copies"])); o_ &= ~np.isin(dv, list(inf_["originals"]))
            out_ = uv_.copy()
            for sg_ in (True, False):
                mm = o_ == sg_
                if mm.sum() >= 4: out_[mm] = fit3d(V[dv[mm], :3], uv_[mm], np.zeros(mm.sum(), bool), env("UV_FIT", "0.008"))
            UVS[L_] = (dv, out_)
        else:
            UVS[L_] = (dv, fit3d(V[dv, :3], uv_, np.zeros(len(dv), bool), env("UV_FIT", "0.008")))
# collar and zip (trim colour, no print): u round the neck (seam at the centre back), v down from the collar's top
cm = np.isin(lab, [COL, ZIP]); cv = verts_of(F, cm)
c0 = V[cv, :3].mean(0)
ang = np.arctan2(V[cv, 0] - c0[0], V[cv, 2] - c0[2])
UV[cv, 0] = 0.5 + ang / (2 * np.pi)
thc, hc = th_h(V[cv, :3]); UV[cv, 1] = np.clip((hc.max() - hc) / 0.06, 0, 1)
UVS[COL] = (cv, UV[cv].copy())

# ---------- 7. write one mesh per layout part
groups = {"front_body": [FRONT_IN, HEM_F, FRONT], "back_body": [BACK_IN, HEM_B, BACK],     # outside last: it wins on shared points
          "left_sleeve": [SL_IN[LS], SL_OUT[LS]], "right_sleeve": [SL_IN[RS], SL_OUT[RS]], "collar": [COL]}
used = np.isin(lab, [FRONT_IN, HEM_F, FRONT, BACK_IN, HEM_B, BACK, SL_IN[LS], SL_OUT[LS], SL_IN[RS], SL_OUT[RS], COL, ZIP])
assert used.all(), f"unassigned faces: {dict(zip(*np.unique(lab[~used], return_counts=True)))}"
lab = np.where(lab == ZIP, COL, lab)
y0 = V[:, 1].min(); H3 = V[:, 1].max() - y0; SCALE = 0.75 / H3
cx = (V[:, 0].max() + V[:, 0].min()) / 2; czz = (V[:, 2].max() + V[:, 2].min()) / 2
meshes, materials = [], []
ins = np.zeros(len(V), bool)
for L in (FRONT_IN, BACK_IN, SL_IN[LS], SL_IN[RS]): ins[verts_of(F, lab == L)] = True
for L in (FRONT, BACK, HEM_F, HEM_B, SL_OUT[LS], SL_OUT[RS], COL): ins[verts_of(F, lab == L)] = False
PIECE = {"front_body": f"{preset}/front.png", "back_body": f"{preset}/back.png",
         "left_sleeve": sl_png[LS], "right_sleeve": sl_png[RS]}
def onto_piece(uv, png):
    al = np.array(Image.open(png).convert("RGBA"))[:, :, 3] > 128; H, W = al.shape
    inner = ndimage.binary_erosion(al, iterations=1)
    _, (iy, ix) = ndimage.distance_transform_edt(~inner, return_indices=True)
    px = np.clip((uv * [W, H]).astype(int), 0, [W - 1, H - 1])
    dist_ = ndimage.distance_transform_edt(~al)
    off = dist_[px[:, 1], px[:, 0]] > 1.5                  # the outline itself (pinned edge points) stays
    new_ = (np.c_[ix[px[off, 1], px[off, 0]], iy[px[off, 1], px[off, 0]]] + 0.5) / [W, H]
    d_ = np.linalg.norm((new_ - uv[off]) * [W, H], axis=1)
    uv = uv.copy(); uv[off] = new_
    return uv, f"{int(off.sum())} (px moved: p50 {np.median(d_) if len(d_) else 0:.1f}, p99 {np.percentile(d_, 99) if len(d_) else 0:.1f}, max {d_.max() if len(d_) else 0:.1f})"
# quality report per piece, before anything is clamped: turned-over faces (against the piece's orientation), points
# off the pattern piece (> 1 px outside its outline), faces spanning over half the canvas in u (a wrapped seam)
print("quality (before the final move onto the piece):")
LNAME = {FRONT: "front", BACK: "back", FRONT_IN: "front lining", BACK_IN: "back lining", SL_OUT[LS]: "left sleeve",
         SL_OUT[RS]: "right sleeve", SL_IN[LS]: "left sleeve lining", SL_IN[RS]: "right sleeve lining"}
LPNG = {FRONT: "front_body", BACK: "back_body", FRONT_IN: "front_body", BACK_IN: "back_body", SL_OUT[LS]: "left_sleeve",
        SL_IN[LS]: "left_sleeve", SL_OUT[RS]: "right_sleeve", SL_IN[RS]: "right_sleeve"}
QUAL = {}
for L, nm in LNAME.items():
    lv, luv = UVS[L]; where = np.full(len(V), -1); where[lv] = np.arange(len(lv))
    T_ = where[F[lab == L]]; T_ = T_[(T_ >= 0).all(1)]
    ar = signed_area(T_, luv); sg = np.sign(np.sign(ar).sum()) or 1.0; turned = int((sg * ar <= 0).sum())
    al = np.array(Image.open(PIECE[LPNG[L]]).convert("RGBA"))[:, :, 3] > 128; Hh, Ww = al.shape
    dist = ndimage.distance_transform_edt(~al)
    px = np.clip((luv * [Ww, Hh]).astype(int), 0, [Ww - 1, Hh - 1]); dd = dist[px[:, 1], px[:, 0]]
    span = int((np.ptp(luv[T_, 0], axis=1) > 0.5).sum())
    QUAL[nm] = (len(T_), turned, int((dd > 1).sum()), float(dd.max()), span)
    if os.environ.get("QDBG") and (dd > 5).any():
        print(f"     [{nm}]")
        o_ = np.argsort(-dd)[:8]; print("     worst off-piece at", np.round(V[lv[o_], :3], 3).tolist(), "px", np.round(luv[o_] * [Ww, Hh]).tolist())
        if L in (SL_OUT[LS], SL_OUT[RS]):
            sv_ = seam_info[LS if L == SL_OUT[LS] else RS]
            print("     their seam copy/original membership", [int(v in sv_['copies']) - int(v in sv_['originals']) for v in lv[o_]])
    print(f"   {nm:20s} faces {len(T_):6d}  turned over {turned:4d} ({100 * turned / len(T_):.2f}%)  points > 1.5 px off the piece {int((dd > 1.5).sum()):4d} (max {dd.max():.1f} px)  u-span > 0.5: {span}")
total = 0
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
    # a point shared by two layers whose maps disagree there (the outside wins it) gets its own copy in the other
    # layer, so no face stretches across the canvas from one layer's UV to the other's
    lab_f = lab[fm]; ndup = 0
    for L in labs[:-1]:
        lv, luv = UVS[L]; at = np.full(len(V), -1); at[lv] = np.arange(len(lv))
        fl_ = np.where(lab_f == L)[0]; gv = sub[fl_]                     # global vertex ids of this layer's faces
        own = at[gv]; ok = own >= 0
        dif = np.zeros(gv.shape); dif[ok] = np.linalg.norm(uv[idx[fl_][ok]] - luv[own[ok]], axis=1)
        conf = dif > 0.01
        if not conf.any(): continue
        cv = np.unique(gv[conf]); newi = {}
        for v in cv:
            newi[v] = len(uv); uv = np.r_[uv, luv[at[v]][None]]
            pos = np.r_[pos, pos[where[v]][None]]; nrm = np.r_[nrm, nrm[where[v]][None]]
        for (fi, c) in zip(*np.where(conf)):
            idx[fl_[fi], c] = newi[gv[fi, c]]
        ndup += len(cv)
    if ndup: print(f"   {name}: {ndup} points split between layers whose UVs disagree")
    if name in PIECE and not os.environ.get("NO_CLAMP"):  # the few points a concave stretch of the outline leaves
        uv, moved = onto_piece(uv, PIECE[name])            # a few px outside take the nearest piece pixel
        print(f"   {name}: {moved} points more than 1.5 px off the piece moved onto it")
    if name == "collar":                                   # faces across the back seam: lift their low u by 1
        fu = uv[idx, 0]; wrap = (fu.max(1) - fu.min(1)) > 0.5
        for f_ in np.where(wrap)[0]:
            for c in range(3):
                if uv[idx[f_, c], 0] < 0.5:
                    uv = np.r_[uv, (uv[idx[f_, c]] + [1, 0])[None]]; pos = np.r_[pos, pos[idx[f_, c]][None]]
                    nrm = np.r_[nrm, nrm[idx[f_, c]][None]]; idx[f_, c] = len(uv) - 1
    inside = ins[vs].astype(np.float32)
    if len(pos) > len(vs):                                  # added copies: inside if any face using them is inside
        extra = np.zeros(len(pos) - len(vs), np.float32)
        lining_f = np.isin(lab[fm], [FRONT_IN, BACK_IN, SL_IN[LS], SL_IN[RS]])
        for c in range(3):
            e_ = idx[lining_f, c]; e_ = e_[e_ >= len(vs)]; extra[e_ - len(vs)] = 1.0
        inside = np.r_[inside, extra]
    print(f"{name:13s} verts {len(pos):6d} faces {len(idx):6d}  uv missing {bad}  inside {int(inside.sum())}")
    total += len(idx)
    meshes.append(dict(name=name, pos=pos, nrm=nrm, uv=uv, idx=idx, material=k, inside=inside))
    materials.append({"name": name, "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 0.85}})
extras = {"shuzee": {"garment": "Chinese (mandarin) collar short-sleeve T-shirt with a short front zip", "layout": "Men R-Neck T-Shirt",
          "parts": {"front_body": "Front body (both halves of the zip opening, split at the centre line)", "back_body": "Back body",
                    "left_sleeve": "Left sleeve (wearer's left, +X)", "right_sleeve": "Right sleeve (wearer's right, -X)",
                    "collar": "trim: stand collar (outside and inside) and the zip tape, teeth and pull"},
          "uv": "UV (0,0) = top-left of the part's canvas (flipY false). Each panel's edges are pinned to the layout's pattern piece; the inside takes the same design.",
          "units": "metres, Y up, front faces +Z"}}
glb.write(out, meshes, materials, extras=extras)
print(f"wrote {out}: {total} faces, {os.path.getsize(out) / 1e6:.1f} MB")
