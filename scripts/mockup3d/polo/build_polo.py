"""Tripo part-split polo shirt -> app-ready GLB whose UVs follow the Men R-Neck T-Shirt layout's pattern pieces.

usage: build_polo.py <decoded dir> <preset dir> <out.glb>

Tripo parts of the polo (image-to-model, 12 parts; numbering as decoded):
  0 front body (outside + lining + hem fold)    1 back body (outside + lining + hem fold)
  10 back yoke outside    5 back yoke lining     11 outer placket flap (with the two lower buttons fused on)
  4 fold-down collar (top, under collar, stand, top button)
  2 / 3 sleeve outside (+X / -X)   8 / 9 sleeve lining   7 / 6 cuff band (+X / -X)
The parts are sorted by where they sit (not by number), so a regenerated split with other numbering still works.

The seam handling follows build_tee.py (crew-neck tee v2); see README.md here for what is polo-specific.
"""
import sys, os, json, numpy as np, scipy.ndimage as ndi, scipy.sparse as sp, scipy.sparse.linalg as spl, scipy.sparse.csgraph as csg
from scipy.spatial import cKDTree
from skimage import measure
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tee")); import glb
from load import part

wdir, preset, out = sys.argv[1:4]
OUT0, LS, RS, HEM, COL, IN0 = 0, 1, 2, 3, 4, 5            # labels (as in build_tee.py)
FRONT, BACK = 10, 11
FRONT_IN, BACK_IN = 12, 13
BTN = 6                                                    # buttons (written into the collar mesh)
FREE = 98                                                  # body-panel border left unpinned (placket slit edge)
env = lambda k, d: os.environ.get(k, d)

# ---------- 1. one closed shell, Tripo part per face
Ps, Ns, Fs, Ls = [], [], [], []; base = 0
NPARTS = len(json.load(open(f"{wdir}/info.json")))
for i in range(NPARTS):
    P, N, I = part(wdir, i)
    Ps.append(P); Ns.append(N); Fs.append(I + base); Ls.append(np.full(len(I), i)); base += len(P)
P = np.concatenate(Ps); N = np.concatenate(Ns); F = np.concatenate(Fs); raw = np.concatenate(Ls)
pairs = cKDTree(P).query_pairs(1e-4, output_type="ndarray")
_, cl = csg.connected_components(sp.coo_matrix((np.ones(len(pairs)), (pairs[:, 0], pairs[:, 1])), shape=(len(P),) * 2), directed=False)
first = np.zeros(cl.max() + 1, np.int64); first[cl[::-1]] = np.arange(len(P))[::-1]
V = np.c_[P[first], N[first]]; F = cl[F]
good = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); F, raw = F[good], raw[good]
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
    return np.r_[V, newv], np.r_[F[keep], nf], np.r_[keep, np.tile(np.where(mixed)[0], 3)], np.r_[f, np.zeros(len(newv))]


def verts_of(F, m): return np.unique(F[m])
def shared(F, lab, A, B):
    return np.intersect1d(verts_of(F, np.isin(lab, A)), verts_of(F, np.isin(lab, B)))
def geodesic(V, F, m, seeds):
    sub = F[m]; E = np.unique(np.sort(np.r_[sub[:, [0, 1]], sub[:, [1, 2]], sub[:, [2, 0]]], 1), axis=0)
    w = np.linalg.norm(V[E[:, 0], :3] - V[E[:, 1], :3], axis=1) + 1e-12
    G = sp.coo_matrix((np.r_[w, w], (np.r_[E[:, 0], E[:, 1]], np.r_[E[:, 1], E[:, 0]])), shape=(len(V),) * 2).tocsr()
    return csg.dijkstra(G, indices=seeds, min_only=True)
def components(F, mask):
    """connected pieces (sharing an edge) of the faces in mask -> (face ids, piece id per face)"""
    idx = np.where(mask)[0]; m = np.full(len(F), -1); m[idx] = np.arange(len(idx))
    pr = edge_faces(F); pr = pr[(m[pr[:, 0]] >= 0) & (m[pr[:, 1]] >= 0)]
    _, c = csg.connected_components(sp.coo_matrix((np.ones(len(pr)), (m[pr[:, 0]], m[pr[:, 1]])), shape=(len(idx),) * 2), directed=False)
    return idx, c
def islands(F, lab, labels, limit=400, rounds=6, extra=()):
    """any connected patch of one label under `limit` faces takes the label most of its neighbours have
    (patches labelled `extra` are always relabelled, whatever their size)"""
    pr = edge_faces(F); fixed = 0
    for _ in range(rounds):
        same = lab[pr[:, 0]] == lab[pr[:, 1]]; ps = pr[same]
        G = sp.coo_matrix((np.ones(len(ps)), (ps[:, 0], ps[:, 1])), shape=(len(F), len(F)))
        _, cid = csg.connected_components(G, directed=False)
        size = np.bincount(cid); small = size[cid] < limit
        cand = np.unique(cid[(small & np.isin(lab, labels)) | np.isin(lab, list(extra))])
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
def fnormals(V, F):
    fn = np.cross(V[F[:, 1], :3] - V[F[:, 0], :3], V[F[:, 2], :3] - V[F[:, 0], :3])
    return fn / (np.linalg.norm(fn, axis=1, keepdims=True) + 1e-20)
def fourier(th, K=6): return np.c_[[np.ones_like(th)] + [g(k * th) for k in range(1, K + 1) for g in (np.cos, np.sin)]].T


# ---------- 2. sort Tripo's parts by where they sit
cz = V[F, :3].mean(1); npart = np.bincount(raw)
cen = {i: cz[raw == i].mean(0) for i in range(NPARTS)}
ext = {i: np.ptp(cz[raw == i], 0) for i in range(NPARTS)}
top = V[:, 1].max()
body_parts = sorted(range(NPARTS), key=lambda i: -npart[i])[:2]                # the two biggest: front, back
front_part = max(body_parts, key=lambda i: cen[i][2]); back_part = min(body_parts, key=lambda i: cen[i][2])
collar_part = [i for i in range(NPARTS) if i not in body_parts and cen[i][1] > top - 0.12 and abs(cen[i][0]) < 0.05 and ext[i][0] > 0.15]
placket_part = [i for i in range(NPARTS) if i not in body_parts and abs(cen[i][0]) < 0.05 and cen[i][2] > 0.08 and ext[i][0] < 0.1]
yoke = [i for i in range(NPARTS) if i not in body_parts + collar_part + placket_part and abs(cen[i][0]) < 0.1 and cen[i][2] < -0.05]
sleeve_parts = [i for i in range(NPARTS) if i not in body_parts + collar_part + placket_part + yoke]
assert len(collar_part) == 1 and len(placket_part) == 1 and len(yoke) == 2 and len(sleeve_parts) == 6, (collar_part, placket_part, yoke, sleeve_parts)
# yoke: outside / lining = the one further from the torso axis
yoke_out = max(yoke, key=lambda i: np.hypot(cz[raw == i, 0], cz[raw == i, 2] * 1.4).mean()); yoke_in = [i for i in yoke if i != yoke_out][0]
print(f"parts: front {front_part}, back {back_part}, collar {collar_part[0]}, placket {placket_part[0]}, yoke out {yoke_out} in {yoke_in}, sleeves {sleeve_parts}")
lab = np.full(len(F), -1)
lab[raw == collar_part[0]] = COL
for i in sleeve_parts: lab[raw == i] = LS if cen[i][0] > 0 else RS
lab[raw == yoke_out] = OUT0; lab[raw == yoke_in] = IN0
FB = np.where(np.isin(raw, [front_part] + placket_part), 1, 0)                 # 1 front, 0 back (Tripo's split)
FB[lab == COL] = -1; FB[np.isin(lab, [LS, RS])] = -1

# ---------- 2a. buttons: two discs fused onto the placket flap. Find each by the raised rim on the front-most
# surface and cut it out on a circle; they join the collar mesh (trim colour)
PK = placket_part[0]
pkf = np.where(raw == PK)[0]
BTN_R = float(env("BTN_R", "0.0088"))
def front_visible(sel, res=0.0005, tol=0.0008):
    xs = ((cz[sel, 0] - cz[sel, 0].min()) / res).astype(int); ys = ((cz[sel, 1] - cz[sel, 1].min()) / res).astype(int)
    zb = np.full((xs.max() + 1, ys.max() + 1), -1.0); np.maximum.at(zb, (xs, ys), cz[sel, 2])
    return sel[cz[sel, 2] > zb[xs, ys] - tol]
x0p, x1p = cz[pkf, 0].min(), cz[pkf, 0].max(); y0p, y1p = cz[pkf, 1].min(), cz[pkf, 1].max()
inbox = (cz[:, 0] > x0p - 0.01) & (cz[:, 0] < x1p + 0.01) & (cz[:, 1] > y0p - 0.01) & (cz[:, 1] < y1p) & (cz[:, 2] > 0.05)
vis = front_visible(np.where(inbox & np.isin(raw, [PK, front_part]))[0]); q = cz[vis]
# seeds: local maxima of height over a ring plane, scanned along the placket centre line
xc = np.median(cz[pkf, 0]); seeds = []
for yy in np.arange(y0p + 0.035, y1p - 0.03, 0.002):          # skip the stitched box at the flap's foot
    d = np.hypot(q[:, 0] - xc, q[:, 1] - yy); ring = (d > 0.011) & (d < 0.016); inn = d < 0.007
    if ring.sum() < 10 or inn.sum() < 5: continue
    cf, *_ = np.linalg.lstsq(np.c_[np.ones(ring.sum()), q[ring, :2]], q[ring, 2], rcond=None)
    seeds.append((yy, float(np.median(q[inn, 2] - np.c_[np.ones(inn.sum()), q[inn, :2]] @ cf))))
seeds = np.array(seeds); buttons = []
seeds[:, 1] = np.convolve(np.pad(seeds[:, 1], 3, mode="edge"), np.ones(7) / 7, mode="valid")   # a button is a ~2 cm plateau
if env("BTN_DBG", ""): print("   seeds", np.round(seeds * [1, 1000], 3).tolist())
for _ in range(2):
    k = int(np.argmax(seeds[:, 1])); c = np.array([xc, seeds[k, 0]])
    for it in range(4):                                     # refine the centre: weighted centroid of the raised cap
        d = np.hypot(q[:, 0] - c[0], q[:, 1] - c[1]); ring = (d > 0.011) & (d < 0.016)
        cf, *_ = np.linalg.lstsq(np.c_[np.ones(ring.sum()), q[ring, :2]], q[ring, 2], rcond=None)
        r_ = q[:, 2] - np.c_[np.ones(len(q)), q[:, :2]] @ cf; inn = (d < 0.011) & (r_ > 0.0008)
        c = np.average(q[inn, :2], axis=0, weights=r_[inn])
    print(f"   button at x {c[0]:.4f} y {c[1]:.4f}, height {1000 * seeds[k, 1]:.1f} mm")
    buttons.append((c, cf)); seeds[np.abs(seeds[:, 0] - seeds[k, 0]) < 0.025, 1] = -1
for c, cf in buttons:
    plane = lambda X: X[:, 2] - (cf[0] + cf[1] * X[:, 0] + cf[2] * X[:, 1])
    fld = BTN_R - np.hypot(V[:, 0] - c[0], V[:, 1] - c[1])
    near = np.isin(raw, [PK, front_part]) & (np.hypot(cz[:, 0] - c[0], cz[:, 1] - c[1]) < BTN_R + 0.004) & (plane(cz) > -0.0015)
    V, F, src, _ = cut(V, F, fld, near); lab, raw, FB = lab[src], raw[src], FB[src]
    cz = V[F, :3].mean(1)
    btn = np.isin(raw, [PK, front_part]) & (np.hypot(cz[:, 0] - c[0], cz[:, 1] - c[1]) < BTN_R) & (plane(cz) > -0.0006)
    # keep the button's top-facing sheet only: what is reached from the cap without going behind the flap
    idx, pc = components(F, btn); szs = np.bincount(pc)
    keep = idx[np.isin(pc, np.where(szs >= 0.05 * szs.max())[0])]
    lab[keep] = BTN; FB[keep] = -1
    print(f"   button faces {len(keep)}")

# ---------- 2b. hem line: the shirt's bottom isn't level (front hangs ~5 cm lower than the back), so the turned-up
# band is cut at HEM_LINE above the bottom edge measured at each angle round the torso (smooth Fourier curve)
HEM_LINE = float(env("HEM_LINE", "0.003"))     # just above the fold: the outside print runs to the hem edge
bodyf = np.isin(raw, body_parts + yoke + placket_part) & (lab != COL) & (lab != BTN)
vb = verts_of(F, bodyf); zc0 = float(np.median(V[vb, 2]))
def ang_of(X): return np.arctan2(X[:, 0], X[:, 2] - zc0)
bins = 90; av = ang_of(V[vb, :3]); bi = ((av + np.pi) / (2 * np.pi) * bins).astype(int) % bins
ymin = np.full(bins, np.inf); np.minimum.at(ymin, bi, V[vb, 1]); ac = -np.pi + (np.arange(bins) + 0.5) * 2 * np.pi / bins
okb = np.isfinite(ymin); coef_h, *_ = np.linalg.lstsq(fourier(ac[okb], 4), ymin[okb], rcond=None)
yhem = lambda X: fourier(ang_of(X), 4) @ coef_h + HEM_LINE
print(f"hem: bottom edge y {ymin[okb].min():.3f}..{ymin[okb].max():.3f}, fit rms {1000 * np.std(ymin[okb] - fourier(ac[okb], 4) @ coef_h):.1f} mm")
V, F, src, _ = cut(V, F, V[:, 1] - yhem(V[:, :3]), bodyf); lab, raw, FB = lab[src], raw[src], FB[src]
cz = V[F, :3].mean(1); bodyf = np.isin(raw, body_parts + yoke + placket_part) & (lab != COL) & (lab != BTN)
below = bodyf & (cz[:, 1] < yhem(cz)); lab[below] = HEM

# ---------- 2c. outside vs lining of the front / back body pieces. Above the hem band each piece falls into two
# separate sheets (outside and lining), except the front, whose sheets meet round the placket slit. So: the
# placket box is decided by a ray test (a face is lining when it faces inward and nothing lies behind it toward
# the body's inside), everything else by sheets (the sheet further from the torso axis is the outside)
pbox = (cz[:, 0] > x0p - 0.012) & (cz[:, 0] < x1p + 0.012) & (cz[:, 1] > y0p - 0.012) & (cz[:, 2] > 0.04)
rad = lambda X: np.hypot(X[:, 0], (X[:, 2] - zc0) * 1.4)
# the sheets are told apart above a wider band (the fold's lowest point wanders a few mm round the hem); the cloth
# between that band and the hem line goes to the sheet that is nearer along the cloth
sepband = bodyf & (cz[:, 1] < yhem(cz) - HEM_LINE + float(env("HEM_SEP", "0.02")))
for bp in body_parts:
    m = (raw == bp) & ~sepband & ~np.isin(lab, [COL, BTN]) & ~(pbox & (bp == front_part))
    idx, pc = components(F, m); szs = np.bincount(pc); big = np.argsort(-szs)[:2]
    rr = [rad(cz[idx[pc == b]]).mean() for b in big]
    lab[idx[pc == big[int(np.argmax(rr))]]] = OUT0; lab[idx[pc == big[int(np.argmin(rr))]]] = IN0
    print(f"   body piece {bp}: sheets {szs[big].tolist()}, small pieces {int(szs.sum() - szs[big].sum())} faces")
fn = fnormals(V, F)
boxf = np.where(pbox & np.isin(raw, [front_part, PK]) & ~below & ~np.isin(lab, [COL, BTN]))[0]
# ray from each face centre along -z: lining when it faces -z and hits nothing of the body behind it
occ = np.where(pbox & np.isin(raw, [front_part, PK]) & ~np.isin(lab, [COL, BTN]) | ((raw == front_part) & (cz[:, 2] > 0.02) & (np.abs(cz[:, 0]) < 0.12) & (cz[:, 1] > y0p - 0.05)))[0]
T0, T1, T2 = V[F[occ, 0], :3], V[F[occ, 1], :3], V[F[occ, 2], :3]
hit = np.zeros(len(boxf), bool); cand = boxf[fn[boxf, 2] < 0]
tri_tree = cKDTree(cz[occ][:, :2])
for j, f_ in enumerate(cand):
    o = cz[f_] - fn[f_] * 1e-5                                             # just behind the face
    ids = tri_tree.query_ball_point(o[:2], 0.006)
    if not ids: continue
    ids = np.asarray(ids); ids = ids[occ[ids] != f_]
    a, b, c_ = T0[ids], T1[ids], T2[ids]
    # 2D point-in-triangle in xy, then the triangle's z there must be behind (smaller z than) the face
    v0, v1, v2 = c_[:, :2] - a[:, :2], b[:, :2] - a[:, :2], o[:2] - a[:, :2]
    d00, d01, d11 = (v0 * v0).sum(1), (v0 * v1).sum(1), (v1 * v1).sum(1); d20, d21 = (v2 * v0).sum(1), (v2 * v1).sum(1)
    den = d00 * d11 - d01 * d01 + 1e-30; u_ = (d11 * d20 - d01 * d21) / den; w_ = (d00 * d21 - d01 * d20) / den
    ins = (u_ >= 0) & (w_ >= 0) & (u_ + w_ <= 1)
    zt = a[:, 2] + u_ * (c_[:, 2] - a[:, 2]) + w_ * (b[:, 2] - a[:, 2])
    if (ins & (zt < o[2] - 2e-4) & (zt > o[2] - 0.05)).any(): hit[np.searchsorted(boxf, f_)] = True
lin = np.zeros(len(boxf), bool); lin[np.isin(boxf, cand)] = ~hit[np.isin(boxf, cand)]
lab[boxf] = np.where(lin, IN0, OUT0)
gap = sepband & ~below & ~np.isin(lab, [OUT0, IN0])
if gap.any():
    mk = bodyf & ~below
    g_o = geodesic(V, F, mk, verts_of(F, (lab == OUT0) & mk)); g_i = geodesic(V, F, mk, verts_of(F, (lab == IN0) & mk))
    lab[gap] = np.where(g_o[F[gap]].mean(1) <= g_i[F[gap]].mean(1), OUT0, IN0)
    print(f"   hem gap: {int(gap.sum())} faces sorted by distance along the cloth")
print(f"   placket box: {len(boxf)} faces, {int(lin.sum())} lining")
lab, fx = islands(F, lab, [OUT0, IN0], limit=int(env("ISLAND", "400")), extra=[-1]); print(f"   outside/lining islands relabelled: {fx} faces")
left = (lab == -1); print("   unlabelled faces", int(left.sum()))

# ---------- 3. front / back: Tripo's split is already on the sewn seams (side seams, shoulder seams). Keep it, but
# re-cut its slightly ragged line on a smooth curve where the curve fits: side seam z = cubic(y), shoulder z = cubic(x)
lab = np.where(lab == OUT0, np.where(FB == 1, FRONT, BACK), lab)
lab = np.where(lab == IN0, np.where(FB == 1, FRONT_IN, BACK_IN), lab)
SEAM_TOL = float(env("SEAM_TOL", "0.003"))
def fit_poly(t, z, deg=3):
    cf = np.polyfit(t, z, deg)
    for _ in range(3):
        rs = z - np.polyval(cf, t); ok = np.abs(rs) < 2.5 * rs.std() + 1e-4; cf = np.polyfit(t[ok], z[ok], deg)
    return cf, z - np.polyval(cf, t)
Fo = F[np.isin(lab, [FRONT, BACK])]                          # crease strength, for the report
fo_n = fnormals(V, Fo); vn = np.zeros((len(V), 3)); np.add.at(vn, Fo.ravel(), np.repeat(fo_n, 3, 0))
vn /= np.linalg.norm(vn, axis=1, keepdims=True) + 1e-20
sharp = np.zeros(len(V)); np.maximum.at(sharp, Fo.ravel(), 1 - (np.repeat(fo_n, 3, 0) * vn[Fo.ravel()]).sum(1))
side_curves = {}
for kind in ("side", "shoulder"):
    bo = shared(F, lab, [FRONT], [BACK]); Pb = V[bo, :3]
    for sg in (1, -1):
        m_ = (sg * Pb[:, 0] > 0.03) & ((Pb[:, 1] < 0.2) if kind == "side" else (Pb[:, 1] >= 0.2))
        if m_.sum() < 20: print(f"   {kind} seam {sg}: too few border points"); continue
        t = Pb[m_, 1] if kind == "side" else Pb[m_, 0]
        cf, rs = fit_poly(t, Pb[m_, 2]); bv = bo[m_]
        print(f"   {kind} seam x{'+' if sg > 0 else '-'}: {m_.sum()} border points, rms {1000 * rs.std():.1f} mm, max {1000 * np.abs(rs).max():.1f} mm")
        if kind == "side":
            side_curves[sg] = (cf, t.min(), t.max())
            # where is the sharpest fold near the border at each height (the sewn crease)? offset from the border, mm
            offs = []
            ov = verts_of(F, np.isin(lab, [FRONT, BACK]))
            for yy in np.arange(t.min() + 0.02, t.max() - 0.02, 0.04):
                band = ov[(np.abs(V[ov, 1] - yy) < 0.006) & (sg * V[ov, 0] > 0.1) & (np.abs(V[ov, 2] - np.polyval(cf, yy)) < 0.02)]
                if len(band) < 10: continue
                tp = band[sharp[band] >= np.percentile(sharp[band], 90)]
                offs.append(round(1000 * (np.median(V[tp, 2]) - np.polyval(cf, yy)), 1))
            print(f"      sharpest fold vs fitted border, mm by height: {offs}")
        fld = lambda X, cf=cf, kind=kind: X[:, 2] - np.polyval(cf, X[:, 1] if kind == "side" else X[:, 0])
        czs = V[F, :3].mean(1); dB, iB = cKDTree(V[bv, :3]).query(czs)
        zone = np.isin(lab, [FRONT, BACK, FRONT_IN, BACK_IN, HEM]) & (dB < 0.015) & (np.abs(rs)[iB] < SEAM_TOL)
        V, F, src, _ = cut(V, F, fld(V[:, :3]), zone); lab, raw, zone = lab[src], raw[src], zone[src]
        czs = V[F, :3].mean(1); fr = fld(czs) > 0
        to_f = zone & fr; to_b = zone & ~fr
        n0 = int((to_f & np.isin(lab, [BACK, BACK_IN])).sum() + (to_b & np.isin(lab, [FRONT, FRONT_IN])).sum())
        lab = np.where(to_f & (lab == BACK), FRONT, np.where(to_f & (lab == BACK_IN), FRONT_IN, lab))
        lab = np.where(to_b & (lab == FRONT), BACK, np.where(to_b & (lab == FRONT_IN), BACK_IN, lab))
        print(f"      re-cut: {int(zone.sum())} faces in reach, {n0} changed side")
# hem band: front / back by the side seam curves (clamped to their height range)
def front_of(X):
    out = X[:, 2] > zc0
    for sg, (cf, y0, y1) in side_curves.items():
        m_ = sg * X[:, 0] > 0.1; out[m_] = X[m_, 2] > np.polyval(cf, np.clip(X[m_, 1], y0, y1))
    return out
cz = V[F, :3].mean(1)
hz = lab == HEM
fld_h = np.zeros(len(V))
for sg, (cf, y0, y1) in side_curves.items():
    m_ = sg * V[:, 0] > 0; fld_h[m_] = V[m_, 2] - np.polyval(cf, np.clip(V[m_, 1], y0, y1))
V, F, src, _ = cut(V, F, fld_h, hz & (np.abs(cz[:, 0]) > 0.1)); lab, raw = lab[src], raw[src]
cz = V[F, :3].mean(1)
lab = np.where(lab == HEM, np.where(front_of(cz), 30, 31), lab)
lab, fx = islands(F, lab, [FRONT, BACK, FRONT_IN, BACK_IN, 30, 31]); print(f"   front/back islands relabelled: {fx} faces")
print("labels", {int(k): int(v) for k, v in zip(*np.unique(lab, return_counts=True))})

# ---------- 4. collar seam. The fold-down collar's leaf lies on the body; Tripo fused the leaf's edge to it, so the
# outside border is the leaf's lower edge (visible), the lining border the inside neck seam. Both are ragged:
# re-cut each on a smooth curve (height along the neck axis as a Fourier curve of the angle round the neck) where
# the curve fits; at the front, between the collar points, the stand's lower edge gets its own fit y = cubic(x)
cvs = verts_of(F, lab == COL); C0 = V[cvs, :3].mean(0)
_, _, Vt = np.linalg.svd(V[cvs, :3] - C0, full_matrices=False); nax = Vt[2] * np.sign(Vt[2][1])
e1 = np.cross(nax, [0, 0, 1.0]); e1 /= np.linalg.norm(e1); e2 = np.cross(nax, e1)
def th_h(P):
    R = P - C0; return np.arctan2(R @ e2, R @ e1), R @ nax
KC = int(env("COLLAR_K", "8")); CTOL = float(env("COLLAR_FIT_TOL", "0.002"))
SIDES = {True: [FRONT, BACK], False: [FRONT_IN, BACK_IN]}
borders = {o: shared(F, lab, [COL], sl) for o, sl in SIDES.items()}
for o in (True, False): borders[o] = np.setdiff1d(borders[o], borders[not o]) if o else borders[o]
msk = np.isin(lab, [COL, FRONT, BACK, FRONT_IN, BACK_IN])
TH_F = float(np.arctan2(np.array([0, 0, 1.0]) @ e2, np.array([0, 0, 1.0]) @ e1)); FW = np.radians(float(env("COLLAR_FRONT_DEG", "20")))
dth = lambda th: np.angle(np.exp(1j * (th - TH_F)))           # signed angle from the front centre
for outward, side_labs in SIDES.items():
    bv = borders[outward]
    th, hh = th_h(V[bv, :3]); fw = np.abs(dth(th)) < FW; k_ = ~fw
    for _ in range(4):
        cf, *_ = np.linalg.lstsq(fourier(th[k_], KC), hh[k_], rcond=None)
        rs = hh - fourier(th, KC) @ cf; k_ = (np.abs(rs) < 2.5 * rs[k_].std() + 1e-4) & ~fw
    fits_b = (np.abs(rs) < CTOL) & ~fw
    print(f"   collar seam ({'outside' if outward else 'lining'}): {len(bv)} border points, rms {1000 * rs[k_].std():.1f} mm, fits at {100 * fits_b[~fw].mean():.0f}% (front window apart)")
    fields = [(lambda X, cf=cf: th_h(X)[1] - fourier(th_h(X)[0], KC) @ cf, fits_b, 1.0)]
    # front window: the stand's ends rise to a point at the centre; each half is its own smooth curve h = quadratic(angle)
    for sgn in (-1, 1):
        mw = fw & (np.sign(dth(th)) == sgn)
        if mw.sum() < 10: continue
        cfw, rsw = fit_poly(dth(th[mw]), hh[mw], 2)
        okw = np.zeros(len(bv), bool); okw[mw] = np.abs(rsw) < CTOL
        print(f"      front half {sgn:+d}: {mw.sum()} points, rms {1000 * rsw.std():.1f} mm, fits at {100 * okw[mw].mean():.0f}%")
        fields.append((lambda X, cfw=cfw, sgn=sgn: np.where(np.sign(dth(th_h(X)[0])) == sgn, th_h(X)[1] - np.polyval(cfw, dth(th_h(X)[0])), 1e3), okw, 1.0))   # 1e3: other half, left alone
    d_o = geodesic(V, F, msk, borders[True]); d_i = geodesic(V, F, msk, borders[False])
    for fld, okb, _ in fields:
        czs = V[F, :3].mean(1); dB, iB = cKDTree(V[bv, :3]).query(czs)
        side_ok = (d_o[F].min(1) < d_i[F].min(1)) == outward
        zone = msk & (dB < 0.012) & okb[iB] & side_ok & np.isin(lab, [COL] + side_labs)
        zone &= (np.abs(fld(V[:, :3]))[F] < 1e2).all(1)
        V, F, src, _ = cut(V, F, fld(V[:, :3]), zone); lab, raw, zone = lab[src], raw[src], zone[src]
        d_o = np.r_[d_o, np.full(len(V) - len(d_o), np.inf)]; d_i = np.r_[d_i, np.full(len(V) - len(d_i), np.inf)]
        msk = np.isin(lab, [COL, FRONT, BACK, FRONT_IN, BACK_IN])
        czs = V[F, :3].mean(1); fc = fld(czs)
        to_c = zone & (fc > 0) & (lab != COL); to_b = zone & (fc < 0) & (lab == COL)
        lab[to_c] = COL
        if to_b.any():
            don = np.where(np.isin(lab, side_labs) & ~zone)[0]; tb = np.where(to_b)[0]
            _, nn_ = cKDTree(czs[don]).query(czs[tb]); lab[tb] = lab[don[nn_]]
        print(f"      re-cut: {int(zone.sum())} faces in reach, {int(to_c.sum())} to collar, {int(to_b.sum())} to body")
lab, fx = islands(F, lab, [COL, FRONT, BACK, FRONT_IN, BACK_IN]); print(f"   collar islands relabelled: {fx} faces")
if env("STOP", "") == "collar":
    np.savez(env("DUMP", "/tmp/x.npz"), V=V, F=F, lab=lab, raw=raw); sys.exit()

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
        fits = (np.abs(rs_)[iB] < float(os.environ.get("ARM_FIT_TOL", "0.006"))) & \
               (V[bv[iB], 1] > Ca[1] - float(os.environ.get("ARM_LOW", "0.05")))   # upper armhole only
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
lab, fx = islands(F, lab, [COL, FRONT, BACK, FRONT_IN, BACK_IN, LS, RS]); print(f"   neck / armhole islands relabelled: {fx} faces")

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
    xy_n = inset_xy(xy, path, int(env("NECK_EDGE_INSET", "10")))   # under the collar: deeper, so texture mipmaps
    xy = inset_xy(xy, path)                                          # seen at a grazing angle can't bleed the canvas in
    segs = {f"{a}-{b}": cyc(xy, L[a], L[b]) for a, b in zip(seq, seq[1:] + seq[:1])}
    segs["NL-NR"] = cyc(xy_n, L["NL"], L["NR"])
    return segs, W, H
def inset_xy(xy, path, k=None):
    """pin the panel edges EDGE_INSET px inside the piece, so no edge UV can sample the canvas outside it"""
    from scipy import ndimage as ndi_
    k = int(env("EDGE_INSET", "3")) if k is None else k
    if k <= 0: return xy
    im = np.array(Image.open(path).convert("RGBA"))[:, :, 3] > 128
    er = ndi_.binary_erosion(im, iterations=k)
    _, (iy, ix) = ndi_.distance_transform_edt(~er, return_indices=True)
    p = np.clip(np.round(xy).astype(int), 0, [im.shape[1] - 1, im.shape[0] - 1])
    q = np.c_[ix[p[:, 1], p[:, 0]], iy[p[:, 1], p[:, 0]]].astype(float)
    # nearest-pixel snapping is stair-stepped: smooth it a little along the contour (keeps the corners close)
    kk = 5; qs = np.c_[[np.convolve(np.pad(q[:, i], kk, mode="wrap"), np.ones(2 * kk + 1) / (2 * kk + 1), mode="valid") for i in range(2)]].T
    return qs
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
    for _ in range(int(os.environ.get("UV_ROUNDS", "0"))):
        Us = (Au @ U) / du[:, None]; U[fr] = 0.5 * U[fr] + 0.5 * Us[fr]
    h = float(os.environ.get("UV_FIT", "0.008"))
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
    # where the outside touches the lining directly, call it by what is near: the neck (placket top), else the hem
    colv = cKDTree(V[verts_of(F, lab == COL), :3])
    for k_, t_ in list(ek.items()):
        if t_ in (FRONT_IN, BACK_IN):
            pm = (V[k_[0], :3] + V[k_[1], :3]) / 2
            if colv.query(pm)[0] < 0.03: ek[k_] = FREE     # counts as neck, but these points are left free
            elif pm[1] > yhem(pm[None])[0] + 0.03: ek[k_] = BTN
    for i in range(len(loop)):                              # loop edges with no neighbour found (non-manifold spots)
        k_ = (min(loop[i], loop[(i + 1) % len(loop)]), max(loop[i], loop[(i + 1) % len(loop)]))
        if ek.get(k_, BTN) == BTN:
            pm = (V[k_[0], :3] + V[k_[1], :3]) / 2
            if colv.query(pm)[0] < 0.03: ek[k_] = FREE
    types = np.array([ek.get((min(loop[i], loop[(i + 1) % len(loop)]), max(loop[i], loop[(i + 1) % len(loop)])), -1) for i in range(len(loop))])
    name = {COL: "neck", FREE: "neck", BTN: "?", 30: "hem", 31: "hem", FRONT_IN: "hem", BACK_IN: "hem", LS: "arm+", RS: "arm-", SL_OUT[LS]: "arm+", SL_OUT[RS]: "arm-", SL_IN[LS]: "arm+", SL_IN[RS]: "arm-", side: "seam"}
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
        free = np.array([types[(a + e - 1) % n] == FREE and types[(a + e) % n] == FREE for e in range(len(vs))])
        free[0] = free[-1] = False
        vs = [v_ for v_, f_ in zip(vs, free) if not f_]
        d = arclen(VS[vs, :3])
        xy = resample(segs[sname], d)
        bidx += vs[:-1]; bxy.append(xy[:-1])
    bxy = np.concatenate(bxy)
    ms_ = m & ~HIDDEN                                       # cloth folded into the placket slit is left out of the solve
    verts, U, flips = harmonic(V, F, ms_, np.array(bidx), bxy)
    allv = verts_of(F, m)
    if len(allv) > len(verts):                              # hidden points: nearest solved point for now (placket fix redoes them)
        rest_ = np.setdiff1d(allv, verts); _, nn_ = cKDTree(V[verts, :3]).query(V[rest_, :3])
        verts = np.r_[verts, rest_]; U = np.r_[U, U[nn_]]
    UV[verts] = U / [W, H]; UVS[CUR[0]] = (verts, U / [W, H])
    print(f"   mapped {len(verts)} verts, flipped faces {flips}, uv noise px {uv_noise(verts, U, W, H)}")

# the placket: outside cloth that can't be seen from the front (inside the slit, under the flap)
cz = V[F, :3].mean(1)
_pb = np.where((lab == FRONT) & (cz[:, 0] > x0p - 0.012) & (cz[:, 0] < x1p + 0.012) & (cz[:, 1] > y0p - 0.012) & (cz[:, 2] > 0.03))[0]
_vis = front_visible(_pb, res=0.0008, tol=0.0012)
HIDDEN = np.zeros(len(F), bool); HIDDEN[np.setdiff1d(_pb, _vis)] = True
if env("PLACKET_HIDE", "1") != "1": HIDDEN[:] = False
print(f"placket: {int(HIDDEN.sum())} hidden outside faces left out of the front map")
print("front:"); CUR[0] = FRONT; map_body(FRONT, f"{preset}/front.png", BACK, mirror=False)
# placket: the outside cloth folds into the placket slit, so the harmonic map spends UV on cloth nobody sees and
# the print would jump at the flap's edge. Over the placket the UV is made a smooth function of (x, y) (what a viewer
# sees from the front), fitted to the front-visible cloth around it, and blended in over PK_BLEND
if env("PLACKET_FIX", "1") == "1":
    fvv, fuv = UVS[FRONT]; Xf = V[fvv, :3]
    lo_x, hi_x, lo_y = x0p - 0.012, x1p + 0.012, y0p - 0.012
    def boxdist(X):                                         # distance outside the placket box in the x-y plane (0 inside)
        dx = np.maximum(np.maximum(lo_x - X[:, 0], X[:, 0] - hi_x), 0); dy = np.maximum(lo_y - X[:, 1], 0)
        return np.hypot(dx, dy)
    PK_BLEND = float(env("PK_BLEND", "0.02")); PK_RING = float(env("PK_RING", "0.05"))
    czf = V[F, :3].mean(1); cz = czf
    fr_f = np.where((lab == FRONT) & (czf[:, 2] > 0.03) & (boxdist(czf) < PK_RING) & (czf[:, 1] > lo_y - PK_RING))[0]
    visf = front_visible(fr_f, res=0.0008, tol=0.001)
    visv = np.zeros(len(V), bool); visv[F[visf].ravel()] = True
    bd = boxdist(Xf); zone = (bd < 1e-9) & (Xf[:, 2] > 0.03); ring = (bd > PK_BLEND) & (bd < PK_RING) & visv[fvv] & (Xf[:, 2] > 0.03)
    ring &= Xf[:, 1] < y1p + 0.03
    def basis(X, deg=4):
        x = (X[:, 0] - 0.0) / 0.1; y = (X[:, 1] - y0p) / 0.1
        return np.c_[[x ** i * y ** j for i in range(deg + 1) for j in range(deg + 1 - i)]].T
    A = basis(Xf[ring]); cfu, *_ = np.linalg.lstsq(A, fuv[ring], rcond=None)
    res_ = np.linalg.norm(A @ cfu - fuv[ring], axis=1) * 1536
    reach = (bd < PK_BLEND) & (Xf[:, 2] > 0.03) & (Xf[:, 1] < y1p + 0.03)
    wgt = np.clip(1 - bd / PK_BLEND, 0, 1); wgt = wgt * wgt * (3 - 2 * wgt)
    # the pinned neck edge (and the panel's other edges) keep their pattern position: fade the fix out near them
    nbv = shared(F, lab, [FRONT], [BACK, LS, RS, 30, 31])
    dn, _ = cKDTree(V[nbv, :3]).query(Xf); wn = np.clip(dn / float(env("PK_EDGE", "0.015")), 0, 1); wgt = wgt * wn * wn * (3 - 2 * wn)
    hidv = np.isin(fvv, verts_of(F, HIDDEN)) & ~np.isin(fvv, verts_of(F, (lab == FRONT) & ~HIDDEN))
    reach |= hidv; wgt[hidv] = 1.0
    proj = basis(Xf) @ cfu                                   # front-view fit, normalised UV
    # near the collar the fit runs past the pattern's neck curve (the stand's ends rise into a V where the pattern's
    # neck is lowest). Squeeze each column vertically: the fitted collar border goes to the neck curve (inset), a
    # band NECK_BAND px below it stays put, linear in between -> the print continues onto the neck area, no clamping
    al0 = np.array(Image.open(f"{preset}/front.png").convert("RGBA"))[:, :, 3] > 128; Hp, Wp = al0.shape
    toprow = np.where(al0.any(0), al0.argmax(0), Hp).astype(float)
    cb = shared(F, lab, [FRONT], [COL, FRONT_IN]); cbm = np.isin(fvv, cb) & reach
    cbm &= cKDTree(V[verts_of(F, lab == COL), :3]).query(Xf)[0] < 0.004
    pu, pv = proj[:, 0] * Wp, proj[:, 1] * Hp
    if cbm.sum() > 10:
        cft, _ = fit_poly(pu[cbm], pv[cbm], 4)
        NB_ = float(env("NECK_BAND", "120")); INS = float(env("NECK_INSET", "6"))
        ncol = np.interp(pu, np.arange(Wp), toprow) + INS                 # neck curve (+inset) under each point
        vt = np.polyval(cft, pu); vref = np.maximum(ncol, vt) + NB_
        sq = reach & (pv < vref)
        t_ = np.clip((pv - vt) / np.maximum(vref - vt, 1e-6), 0, None)
        pv = np.where(sq, ncol + t_ * (vref - ncol), pv)
        proj = np.c_[pu / Wp, pv / Hp]
        print(f"   neck squeeze: collar border fit over {int(cbm.sum())} points, {int(sq.sum())} points moved")
    newuv = fuv.copy(); newuv[reach] = fuv[reach] + wgt[reach, None] * (proj[reach] - fuv[reach])
    dv_ = np.linalg.norm(newuv - fuv, axis=1)[zone] * 1536
    print(f"   placket fix: ring fit rms {np.sqrt((res_ ** 2).mean()):.2f} px, {int(reach.sum())} points moved, median {np.median(dv_):.1f} px, max {dv_.max():.1f} px")
    UVS[FRONT] = (fvv, newuv); UV[fvv] = newuv
fv_ = verts_of(F, lab == FRONT); UV_front = UV[fv_].copy()
HIDDEN[:] = False
print("back:"); CUR[0] = BACK; map_body(BACK, f"{preset}/back.png", FRONT, mirror=True)
def map_sleeve_cyl(s, preset_png):
    """v2 sleeves: unwrap round the sleeve's axis. u = angle (opened at the underarm seam, seen from outside),
    v = from the armhole to the cuff at that angle; the pattern's top curve takes the armhole, its bottom the cuff."""
    m = lab == SL_OUT[s]; vs = verts_of(F, m); info = seam_info[s]
    ax, d, n_, ca = info["ax"], info["d"], info["n"], info["ca"]
    r = V[vs, :3] - ca; t = r @ ax
    phi = np.mod(np.arctan2(r @ n_, r @ d), 2 * np.pi)
    cp = np.isin(vs, list(info["copies"])); og = np.isin(vs, list(info["originals"]))
    # the copies sit on the faces of the +n side (phi just above 0), the originals on the -n side (phi just below 2 pi)
    phi[cp] = 0; phi[og] = 2 * np.pi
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
    if int(env("EDGE_INSET", "3")) > 0: im = ndi.binary_erosion(im, iterations=int(env("EDGE_INSET", "3")))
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
    if env("SLEEVE_HARM", "1") == "1":
        # v3: keep the Coons values only on the sleeve's edges (armhole, cuff, underarm seam) and solve the inside as
        # a harmonic map (positive cotan weights): no folds, and the Tripo wrinkles under the arm don't pull rings
        # apart the way the angle/height parameterisation does
        bset = set(shared(F, lab, [SL_OUT[s]], [l_ for l_ in np.unique(lab) if l_ != SL_OUT[s]]).tolist())
        bset |= set(vs[cp | og].tolist())
        isb_ = np.isin(vs, list(bset))
        # the lower sleeve keeps the Coons values (true px/m at the cuff, stripes parallel to it); only the part near
        # the armhole (s above SLEEVE_HARM_FROM, 0 = cuff, 1 = armhole) is re-solved
        sv_ = sv if os.environ.get("SLEEVE_V", "cuff") == "cuff" else v
        fix_ = isb_ | (sv_ < float(env("SLEEVE_HARM_FROM", "0.45")))
        keep_fit = os.environ.get("UV_FIT"); os.environ["UV_FIT"] = "0"
        hv, hU, hfl = harmonic(V, F, m, vs[fix_], U[fix_])
        if keep_fit is None: os.environ.pop("UV_FIT")
        else: os.environ["UV_FIT"] = keep_fit
        pos_ = np.full(len(V), -1); pos_[hv] = np.arange(len(hv)); U = hU[pos_[vs]]
        print(f"   sleeve harmonic near the armhole: {int(isb_.sum())} edge + {int((fix_ & ~isb_).sum())} lower-sleeve points kept from the Coons patch, flips {hfl}")
    else:
        isb_ = cp | og
    h = float(os.environ.get("UV_FIT", "0.008"))
    if h > 0:
        U0 = U.copy()
        U = fit3d(V[vs, :3], U, isb_, h, wrap=W - 1)
        U[:, 0] = np.clip(U[:, 0], 0, W - 1)
        # flip rejection: where the smoothing turned a face over that wasn't turned before, keep the unsmoothed UVs
        pos_ = np.full(len(V), -1); pos_[vs] = np.arange(len(vs)); T_ = pos_[F[m]]
        def sarea(UU):
            a = UU[T_[:, 1]] - UU[T_[:, 0]]; c = UU[T_[:, 2]] - UU[T_[:, 0]]; return a[:, 0] * c[:, 1] - a[:, 1] * c[:, 0]
        sg = np.sign(np.median(sarea(U0))); nrej = 0
        for _ in range(6):
            bad = (np.sign(sarea(U)) != sg) & (np.sign(sarea(U0)) == sg)
            if not bad.any(): break
            bv_ = np.unique(T_[bad]); U[bv_] = U0[bv_]; nrej += len(bv_)
        print(f"   flip rejection: {nrej} points kept unsmoothed, flips now {int((np.sign(sarea(U)) != sg).sum())} (before fit {int((np.sign(sarea(U0)) != sg).sum())})")
    UV[vs] = U / [W, H]; UVS[CUR[0]] = (vs, U / [W, H])
    print(f"   cylinder-mapped {len(vs)} verts")

sl_png = {LS: f"{preset}/left_sleeve.png", RS: f"{preset}/right_sleeve.png"}
for s in (LS, RS):
    print("sleeve", s); CUR[0] = SL_OUT[s]
    map_sleeve_cyl(s, sl_png[s])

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
if True:
    # v2 hem band: copying the nearest panel point smears the panel's last row into vertical streaks. Mirror the
    # band at the hem line instead (as the cloth folds there): a point d below the line takes the UV found d above it
    for hl, src in ((30, FRONT), (31, BACK)):
        dv = verts_of(F, lab == hl); sv, suv = UVS[src]
        q = V[dv, :3].copy(); yc_ = yhem(q); q[:, 1] = yc_ + np.abs(yc_ - q[:, 1])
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
if float(os.environ.get("UV_FIT", "0.008")) > 0:
    # the inside layers (seen through the neck, cuffs and hem) get the same smooth 3D fit as the outside
    for L_ in (FRONT_IN, BACK_IN, 30, 31, SL_IN[LS], SL_IN[RS]):
        dv, uv_ = UVS[L_]
        if len(dv) < 4: continue
        pin_ = np.zeros(len(dv), bool)
        for s_ in (LS, RS):
            if L_ == SL_IN[s_]: pin_ = np.isin(dv, list(seam_info[s_]["copies"] | seam_info[s_]["originals"]))
        UVS[L_] = (dv, fit3d(V[dv, :3], uv_, pin_, float(os.environ.get("UV_FIT", "0.008")),
                             wrap=1.0 if L_ in (SL_IN[LS], SL_IN[RS]) else 0.0))

# the inside layers copy and refit the outside's UV; near the pattern edges that can land a little outside the piece
# (shows as the canvas background). Snap any such UV onto the nearest pixel of the piece
from scipy import ndimage as ndi
# (the outside panels too: free points at the placket top can drift past the neck curve, which is concave)
PNG_OF = {FRONT_IN: "front", 30: "front", BACK_IN: "back", 31: "back", SL_IN[LS]: "left_sleeve", SL_IN[RS]: "right_sleeve",
          FRONT: "front", BACK: "back", SL_OUT[LS]: "left_sleeve", SL_OUT[RS]: "right_sleeve"}
for L_, nm in PNG_OF.items():
    if L_ not in UVS: continue
    al = np.array(Image.open(f"{preset}/{nm}.png").convert("RGBA"))[:, :, 3] > 128
    outer_ = L_ in (FRONT, BACK, SL_OUT[LS], SL_OUT[RS]); Hh, Ww = al.shape
    dt_out = ndi.distance_transform_edt(~al)
    # outside panels: only points clearly past the edge (pinned edge points sit on it), and they go well inside, so a
    # face between two of them doesn't bridge the concave neck curve outside the piece
    al0_ = al
    # lining: deeper (it is seen at grazing angles inside cuffs and hem, where texture mipmaps reach further)
    al = ndi.binary_erosion(al0_, iterations=3 if outer_ else int(env("LINING_INSET", "8")))
    _, (iy, ix) = ndi.distance_transform_edt(~al, return_indices=True)
    dv, uv_ = UVS[L_]; px_ = np.clip(np.round(uv_ * [Ww, Hh]).astype(int), 0, [Ww - 1, Hh - 1])
    outp = ~al[px_[:, 1], px_[:, 0]]
    if outer_: outp &= dt_out[px_[:, 1], px_[:, 0]] > 0          # outer edge points pinned 3 px inside stay put
    uv_ = uv_.copy(); uv_[outp] = np.c_[ix[px_[outp, 1], px_[outp, 0]], iy[px_[outp, 1], px_[outp, 0]]] / [Ww, Hh]
    # a face whose corners are all in the piece can still bridge a concave bit of the outline (the cuff corner, the
    # neck curve): test points along its edges, pull such faces' corners further in, a few px more each round
    fl_ = F[lab == L_]; mm_ = np.full(len(V), -1); mm_[dv] = np.arange(len(dv)); fl_ = mm_[fl_]; fl_ = fl_[(fl_ >= 0).all(1)]
    bridged = 0
    for rnd in range(4):
        P_ = uv_[fl_] * [Ww, Hh]
        smp = np.concatenate([P_ * w_[None, :, None] for w_ in ()] or [
            (P_[:, [0, 1, 2]] * (1 - a_) + P_[:, [1, 2, 0]] * a_) for a_ in (0.25, 0.5, 0.75)], 1)
        smp = np.concatenate([smp, P_.mean(1, keepdims=True)], 1)
        q_ = np.clip(np.round(smp).astype(int), 0, [Ww - 1, Hh - 1])
        badf = (~al0_[q_[..., 1], q_[..., 0]]).any(1)
        if not badf.any(): break
        bridged += int(badf.sum())
        alr = ndi.binary_erosion(al0_, iterations=3 + 4 * (rnd + 1))
        _, (iy2, ix2) = ndi.distance_transform_edt(~alr, return_indices=True)
        bv_ = np.unique(fl_[badf]); pb = np.clip(np.round(uv_[bv_] * [Ww, Hh]).astype(int), 0, [Ww - 1, Hh - 1])
        mv = ~alr[pb[:, 1], pb[:, 0]]
        uv_[bv_[mv]] = np.c_[ix2[pb[mv, 1], pb[mv, 0]], iy2[pb[mv, 1], pb[mv, 0]]] / [Ww, Hh]
    UVS[L_] = (dv, uv_); UV[dv] = uv_
    print(f"   {nm} layer {L_}: {int(outp.sum())} of {len(dv)} UVs snapped into the piece, {bridged} bridging faces pulled in")

# collar: u round the neck (seam at the back centre), v from the outer edge to the inner edge
lab[lab == BTN] = COL                                       # buttons are trim: they join the collar mesh
cm = lab == COL; cv = verts_of(F, cm)
c0 = V[cv, :3].mean(0)
ang = np.arctan2(V[cv, 0] - c0[0], V[cv, 2] - c0[2])
UV[cv, 0] = 0.5 + ang / (2 * np.pi)
yy = V[cv, 1]; UV[cv, 1] = 1 - (yy - yy.min()) / (yy.max() - yy.min()); UVS[COL] = (cv, UV[cv].copy())
if env("DUMPF", ""):
    np.savez(env("DUMPF", ""), V=V, F=F, lab=lab, UV=UV, HID=HIDDEN, **{f"uvs{k}_v": v[0] for k, v in UVS.items()}, **{f"uvs{k}_u": v[1] for k, v in UVS.items()})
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
    if True:                                               # v2: mark the lining so the viewer can print it fainter
        ins = np.zeros(len(V), bool)
        for L in (FRONT_IN, BACK_IN, SL_IN[LS], SL_IN[RS]): ins[verts_of(F, lab == L)] = True
        for L in (FRONT, BACK, 30, 31, SL_OUT[LS], SL_OUT[RS], COL): ins[verts_of(F, lab == L)] = False
        inside = ins[vs].astype(np.float32)
        if len(pos) > len(vs): inside = np.r_[inside, np.zeros(len(pos) - len(vs), np.float32)]
    print(f"{name:13s} verts {len(pos):6d} faces {len(idx):6d}  uv missing {bad}" + (f"  inside {int(inside.sum())}" if inside is not None else ""))
    meshes.append(dict(name=name, pos=pos, nrm=nrm, uv=uv, idx=idx, material=k, inside=inside))
    materials.append({"name": name, "pbrMetallicRoughness": {"baseColorFactor": [1, 1, 1, 1], "metallicFactor": 0, "roughnessFactor": 0.85}})
extras = {"shuzee": {"garment": "polo shirt (fold-down collar, button placket)", "layout": "Men R-Neck T-Shirt",
          "parts": {"front_body": "Front body", "back_body": "Back body", "left_sleeve": "Left sleeve (wearer's left, +X)",
                    "right_sleeve": "Right sleeve (wearer's right, -X)", "collar": "trim (collar, stand, buttons)"},
          "uv": "UV (0,0) = top-left of the part's canvas (flipY false). Each panel's edges are pinned to the layout's pattern piece; the inside takes the same design.",
          "units": "metres, Y up, front faces +Z"}}
glb.write(out, meshes, materials, extras=extras)
