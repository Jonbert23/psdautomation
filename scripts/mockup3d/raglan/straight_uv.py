"""Cuts an already built raglan-tee.glb into its parts again along clean lines, and maps it so straight stays straight.

    python straight_uv.py <in.glb> <preset dir> <out.glb>

Needs no Tripo inputs. Run it on the model as first built (git), not on its own output. The shape of the shirt is not
changed: triangles are only split where a seam crosses them, so every seam is exactly as smooth as its curve.
- Raglan seams: one curve (distance from the middle by height) for the front and one for the back, same on both sides.
  Up to the armpit's top it runs in the valley between arm and body; SEAM_* were measured there.
- Collar: cut in the crease where the rib meets the cloth, found all round the neck and smoothed.
- Side seams: a straight line at the place of the old one.
- UVs: the same idea as ../long-sleeve/straight_uv.py. Body rows are level heights, sleeve rows are flat cuts through the
  sleeve that turn evenly from the cuff to the neck. Nothing follows the mesh or its folds, so nothing can wobble.
"""
import importlib.util, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "..", "tee"))
import glb
import numpy as np
from scipy.interpolate import PchipInterpolator, RegularGridInterpolator, UnivariateSpline
from scipy.ndimage import gaussian_filter1d, maximum_filter
from scipy.sparse import coo_matrix, diags
from scipy.sparse.csgraph import connected_components
from scipy.sparse.linalg import spsolve
from scipy.spatial import cKDTree
_s = importlib.util.spec_from_file_location("straight_long", os.path.join(HERE, "..", "long-sleeve", "straight_uv.py"))
L = importlib.util.module_from_spec(_s); _s.loader.exec_module(L)
smooth = L.smooth

SEAM_FRONT = [(.40, .168), (.44, .1695), (.455, .1700), (.475, .1715), (.495, .1743), (.515, .1783), (.535, .1830), (.550, .1855), (.565, .1862), (.58, .1835), (.60, .1770), (.62, .1675), (.64, .1540), (.66, .1340), (.68, .1100), (.70, .0870), (.72, .0660), (.76, .0300)]
SEAM_BACK = [(.40, .168), (.44, .1695), (.455, .1700), (.475, .1710), (.495, .1735), (.515, .1775), (.535, .1825), (.550, .1845), (.565, .1838), (.58, .1800), (.60, .1720), (.62, .1615), (.64, .1480), (.66, .1310), (.68, .1105), (.70, .0890), (.72, .0660), (.76, .0200)]
# Depth of the valley between arm and body by height, front and back.
LOW_FRONT = [(.42, -.030), (.44, -.024), (.455, -.018), (.475, -.007), (.495, -.002), (.515, .005), (.535, .016), (.55, .026), (.60, .050)]
LOW_BACK = [(.42, -.046), (.44, -.046), (.455, -.063), (.475, -.074), (.495, -.081), (.515, -.085), (.535, -.093), (.55, -.100), (.60, -.127)]
NECK = (0.0, -0.012)             # middle of the neck, x and z
TORSO = {"front_body": 0.675, "back_body": 0.704}     # metres of shirt for the pattern's whole height (same scale, the front piece is shorter)
TOP = {"front_body": 0.700, "back_body": 0.735}       # height of the pattern's top row
YOKE, HEM_REACH, EYE_Y, EYE_D = 0.54, 0.14, 0.52, 1.30
ARM_Z = -0.043                   # the sleeve's middle, front to back


def curve(pts):
    y, x = np.array(pts).T; return UnivariateSpline(y, x, k=4, s=len(y) * 0.0008 ** 2, ext=3)


class Shell:
    """The whole shirt as one skin: points X, normals N, faces F with a part and a lining flag each."""
    def __init__(s, parts):
        P = np.concatenate([p["pos"] for p in parts.values()]).astype(float); N = np.concatenate([p["nrm"] for p in parts.values()]).astype(float)
        off = np.cumsum([0] + [len(p["pos"]) for p in parts.values()]); _, first, inv = np.unique(np.round(P / 1e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel()
        s.X = P[first]; s.N = np.zeros_like(s.X); np.add.at(s.N, inv, N); s.N /= np.linalg.norm(s.N, axis=1, keepdims=True) + 1e-12
        s.F = np.concatenate([inv[p["idx"] + off[i]] for i, p in enumerate(parts.values())]); s.names = list(parts)
        s.part = np.concatenate([np.full(len(p["idx"]), i) for i, p in enumerate(parts.values())])
        s.lin = np.concatenate([p["inside"][p["idx"]].max(1) > 0.5 if p["inside"] is not None else np.zeros(len(p["idx"]), bool) for p in parts.values()])

    def split(s, f, faces=None):
        """Splits triangles along f = 0. Returns f on all points, old and new."""
        f = f.copy(); on = np.zeros(len(s.F), bool); on[:] = True if faces is None else faces
        E = lambda F: np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]
        a, b = E(s.F[on]).T; t = f[a] / np.where(f[a] == f[b], 1, f[a] - f[b]); near = (f[a] * f[b] < 0)     # a cut right beside a point goes through the point
        for v, w in ((a, near & (t < 0.02)), (b, near & (t > 0.98))): f[v[w]] = 0
        sg = np.sign(f); e = np.sort(E(s.F[on]), 1); e = np.unique(e[sg[e[:, 0]] * sg[e[:, 1]] < 0], axis=0)
        if not len(e): return f
        t = (f[e[:, 0]] / (f[e[:, 0]] - f[e[:, 1]]))[:, None]; n0 = len(s.X); mix = lambda Z: Z[e[:, 0]] * (1 - t) + Z[e[:, 1]] * t
        s.X = np.r_[s.X, mix(s.X)]; M = mix(s.N); s.N = np.r_[s.N, M / (np.linalg.norm(M, axis=1, keepdims=True) + 1e-12)]; f = np.r_[f, np.zeros(len(e))]
        key = e[:, 0].astype(np.int64) * n0 + e[:, 1]; new = {k: n0 + i for i, k in enumerate(key)}
        # Every triangle next to a split edge is split, also those not asked for, so no cracks open up.
        c = np.sort(np.stack([s.F[:, [0, 1]], s.F[:, [1, 2]], s.F[:, [2, 0]]], 1), 2).astype(np.int64); k = c[:, :, 0] * n0 + c[:, :, 1]; hit = np.isin(k, key); hot = np.where(hit.any(1))[0]
        F, src = [], []
        for i in hot:
            v = s.F[i]; m = [new[k[i, j]] if hit[i, j] else -1 for j in range(3)]; c_ = [j for j in range(3) if m[j] >= 0]
            if len(c_) == 1:
                j = c_[0]; T = [(v[j], m[j], v[(j + 2) % 3]), (m[j], v[(j + 1) % 3], v[(j + 2) % 3])]
            elif len(c_) == 2:
                j = next(j for j in range(3) if m[j] < 0); p, q, r = v[(j + 2) % 3], v[j], v[(j + 1) % 3]; x, y = m[(j + 2) % 3], m[(j + 1) % 3]      # p is cut off
                T = [(p, x, y), (x, q, r), (x, r, y)]
            else: x, y, z = m; T = [(v[0], x, z), (x, v[1], y), (y, v[2], z), (x, y, z)]
            F += T; src += [i] * len(T)
        keep = np.ones(len(s.F), bool); keep[hot] = False; src = np.r_[np.where(keep)[0], src].astype(int); s.F = np.r_[s.F[keep], np.array(F)]; s.part = s.part[src]; s.lin = s.lin[src]
        return f

    def side(s, f):
        """+1 or -1 for each face: the side of f = 0 it lies on."""
        v = f[s.F]; return np.where(v[np.arange(len(v)), np.abs(v).argmax(1)] > 0, 1, -1)

    def neighbours(s):
        E = np.sort(np.r_[s.F[:, [0, 1]], s.F[:, [1, 2]], s.F[:, [2, 0]]], 1); t = np.tile(np.arange(len(s.F)), 3); o = np.lexsort((E[:, 1], E[:, 0])); E, t = E[o], t[o]; k = (E[1:] == E[:-1]).all(1); return t[:-1][k], t[1:][k]

    def islands(s, what):
        """A patch cut off from the main piece of its part belongs to the part around it."""
        a, b = s.neighbours(); moved = 0
        for _ in range(8):
            g = getattr(s, what).astype(int); m = g[a] == g[b]; _, c = connected_components(coo_matrix((np.ones(m.sum()), (a[m], b[m])), (len(g), len(g))), directed=False)
            size = np.bincount(c); main = np.zeros(len(size), bool)
            for q in np.unique(g): ids = np.unique(c[g == q]); main[ids[size[ids].argmax()]] = True
            lone = ~main[c]
            if not lone.any(): break
            votes = np.zeros((len(size), g.max() + 1)); x = ~m & lone[a] & main[c[b]]; np.add.at(votes, (c[a[x]], g[b[x]]), 1); x = ~m & lone[b] & main[c[a]]; np.add.at(votes, (c[b[x]], g[a[x]]), 1)
            ok = votes.max(1) > 0; go = lone & ok[c]
            if not go.any(): break
            g = g.copy(); g[go] = votes[c[go]].argmax(1); moved += int(go.sum()); setattr(s, what, g if what == "part" else g > 0)
        print(f"   {what}: {moved} loose faces given to the part around them")


def seam_line(s, xs, sgn, low):
    """The seam as a line in space (one arm, x > 0): height, x, z, and the way the cloth faces there. low: z in the valley."""
    y = np.arange(0.42, 0.745, 0.005); x = xs(y); o = ~s.lin & (s.part != s.names.index("collar")); v = np.unique(s.F[o]); X, N = s.X[v] * [1, 1, 1], s.N[v]; X = np.c_[np.abs(X[:, 0]), X[:, 1:]]; N = np.c_[np.sign(s.X[v, 0]) * N[:, 0], N[:, 1:]]
    f = N[:, 2] * sgn > 0.05; X, N = X[f], N[f]; t = cKDTree(X[:, :2]); z, n = np.zeros(len(y)), np.zeros((len(y), 3))
    for i in range(len(y)):
        q = t.query_ball_point([x[i], y[i]], 0.012); z[i] = np.median(X[q, 2]) if len(q) > 3 else np.nan; q = t.query_ball_point([x[i], y[i]], 0.022); n[i] = N[q].mean(0) if len(q) else [0, 0, sgn]
    ok = np.isfinite(z); z = np.interp(y, y[ok], z[ok]); k = smooth((y - 0.53) / 0.07); lz = np.interp(y, *np.array(low).T); z = gaussian_filter1d(k * z + (1 - k) * lz, 4, mode="nearest")
    k = smooth((y - 0.53) / 0.08)[:, None]; n = gaussian_filter1d(k * n / np.linalg.norm(n, axis=1, keepdims=True) + (1 - k) * [0, 0, sgn], 6, axis=0, mode="nearest"); return y, np.c_[x, y, z], n


def across(X, line):
    """How far each point lies on the sleeve's side of a seam line, measured along the cloth."""
    y, c, n = line; fine = np.linspace(y[0], y[-1], 1500); C = np.c_[[np.interp(fine, y, c[:, k]) for k in range(3)]].T; Nn = np.c_[[np.interp(fine, y, n[:, k]) for k in range(3)]].T
    T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); B = np.cross(T, Nn); B /= np.linalg.norm(B, axis=1, keepdims=True); B *= np.sign(B[:, :1]); Nn = np.cross(B, T)
    P = np.c_[np.abs(X[:, 0]), X[:, 1:]]; _, i = cKDTree(C).query(P)
    for _ in range(6):               # the point of the line straight across the cloth, whatever a fold does to the height above it
        i = np.clip(i + np.round(((P - C[i]) * T[i]).sum(1) / np.linalg.norm(C[1] - C[0]) * 0.7).astype(int), 0, len(C) - 1)
    return ((P - C[i]) * B[i]).sum(1), np.linalg.norm(P - C[i], axis=1), C[i]


def show_outside(s):
    """Faces at the bottom of the armpit's folds were taken for lining, which prints pale. What can be seen from around the shirt is outside."""
    X, F = s.X, s.F; near = np.where(X[F][:, :, 1].min(1) > 0.36)[0]; n = 7; W = np.array([(a, b, n - a - b) for a in range(n + 1) for b in range(n + 1 - a)], float) / n
    P = np.einsum("kb,fbd->fkd", W, X[F[near]]).reshape(-1, 3); own = np.repeat(near, len(W)); arm = (X[F][:, :, 1].min(1) > 0.45) & (X[F][:, :, 1].max(1) < 0.60) & (np.abs(X[F][:, :, 0]).min(1) > 0.13); Nf = s.N[F].mean(1); found = np.zeros(len(F), bool)
    for yaw in np.radians(np.arange(0, 360, 10)):
        for el in np.radians([0, 12]):
            d = np.array([np.sin(yaw) * np.cos(el), np.sin(el), np.cos(yaw) * np.cos(el)]); r = np.array([np.cos(yaw), 0, -np.sin(yaw)]); u = np.cross(d, r); a = ((P @ r + 0.4) / 0.0012).astype(int); b = ((P @ u + 0.4) / 0.0012).astype(int); k = a * 800 + b; z = P @ d
            top = np.full(800 * 800, -9.0); np.maximum.at(top, k, z); top = maximum_filter(top.reshape(800, 800), 5).ravel(); see = z > top[k] - 0.0025; c = np.bincount(own[see], minlength=len(F)); found |= (c >= 8) & (Nf @ d > 0.05) & arm
    k = found & s.lin; s.lin[k] = False
    A, B = s.neighbours()                                        # and the slivers left between them
    for _ in range(3): g = np.bincount(A, ~s.lin[B], len(F)) + np.bincount(B, ~s.lin[A], len(F)); m = s.lin & (g >= 2) & arm; s.lin[m] = False
    print(f"   {int(k.sum())} faces in the armpit folds were marked as lining")


def soften(s, k, rounds, what):
    """Evens the outside out where k is not 0; the lining behind moves along."""
    c = s.names.index("collar"); E = np.unique(np.sort(np.r_[s.F[:, [0, 1]], s.F[:, [1, 2]], s.F[:, [2, 0]]], 1), axis=0); k = k.copy(); k[np.unique(s.F[(s.part == c) | s.lin])] = 0; w = k[:, None]
    n = np.bincount(E.ravel(), minlength=len(s.X))[:, None]; X0 = s.X.copy(); q = np.unique(E[(k[E] > 0).any(1)]); Eq = E[(k[E] > 0).any(1)]
    def mean(Z): o = np.zeros_like(Z); np.add.at(o, Eq[:, 0], Z[Eq[:, 1]]); np.add.at(o, Eq[:, 1], Z[Eq[:, 0]]); return o / np.maximum(n, 1)
    for _ in range(rounds): s.X += w * 0.5 * (mean(s.X) - s.X)
    for _ in range(rounds): s.N += w * 0.5 * (mean(s.N) - s.N)
    s.N /= np.linalg.norm(s.N, axis=1, keepdims=True) + 1e-12; M = s.X - X0; on = np.where(k > 0)[0]; li = np.unique(s.F[s.lin]); d, i = cKDTree(X0[on]).query(X0[li], k=8); g = np.exp(-(d / 0.006) ** 2) + 1e-12
    s.X[li] += (g[:, :, None] * M[on][i]).sum(1) / g.sum(1)[:, None] * (1 - smooth((d[:, :1] - 0.008) / 0.01)); print(f"   {what}: {len(on)} points, moved at most {np.linalg.norm(M, axis=1).max() * 1e3:.1f} mm")


def soften_old_seam(s):
    """The first build left a fine ridge along its own seams, and a dent beside it on the back."""
    A, B = s.neighbours(); c = s.names.index("collar"); w = (s.part[A] != s.part[B]) & (s.part[A] != c) & (s.part[B] != c) & ~s.lin[A] & ~s.lin[B]; m = s.X[s.F[A[w]]].mean(1); m = m[m[:, 1] > 0.56]
    d = cKDTree(m).query(s.X)[0]; y = s.X[:, 1]; k = (1 - smooth((d - 0.006) / 0.010)) * smooth((y - 0.555) / 0.03); b = (s.X[:, 2] < -0.05) & (np.abs(s.X[:, 0]) < 0.19)
    soften(s, np.maximum(k, b * 0.8 * smooth((y - 0.565) / 0.025) * (1 - smooth((y - 0.655) / 0.03))), 40, "old seam ridge")


def armpit(s, f):
    """In the armpit the seam runs in the crease itself: from points surely arm and surely body, the label spreads over the cloth and hardly crosses a crease."""
    c = s.X[s.F].mean(1); on = np.where(~s.lin & (s.part != s.names.index("collar")) & (c[:, 1] > 0.42) & (c[:, 1] < 0.575) & (np.abs(c[:, 0]) > 0.12))[0]; idx = np.full(len(s.F), -1); idx[on] = np.arange(len(on)); A, B = s.neighbours(); k = (idx[A] >= 0) & (idx[B] >= 0); A, B = A[k], B[k]
    P = s.X[s.F]; n = np.cross(P[:, 1] - P[:, 0], P[:, 2] - P[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-15; bend = ((c[B] - c[A]) * n[A]).sum(1) - ((c[B] - c[A]) * n[B]).sum(1); ang = np.arccos(np.clip((n[A] * n[B]).sum(1), -1, 1)) * (bend > 0)
    w = np.exp(-np.degrees(ang) / 9) + 0.002; a, b = idx[A], idx[B]; m = len(on); g = f[s.F[on]].mean(1); sure = np.where(g > 0.016, 1.0, np.where(g < -0.009, -1.0, 0.0)); fix = sure != 0
    W = coo_matrix((np.r_[w, w], (np.r_[a, b], np.r_[b, a])), (m, m)).tocsr(); D = np.asarray(W.sum(1)).ravel() + 1e-9; free = ~fix; M = (diags(D) - W).tocsr()[free]; x = sure.copy(); x[free] = spsolve(M[:, free].tocsc(), -(M[:, fix] @ sure[fix]))
    v = np.zeros(len(s.X)); q = np.zeros(len(s.X)); np.add.at(v, s.F[on].ravel(), np.repeat(x, 3)); np.add.at(q, s.F[on].ravel(), 1); got = q > 0; v[got] /= q[got]
    t = np.where(got, 1 - smooth((s.X[:, 1] - 0.525) / 0.035), 0); return f * (1 - t) + 0.010 * v * t


def section(X, F, th, wall):
    """Where the wall crosses the half plane at angle th round the neck: (distance out, height) points."""
    u = np.array([np.sin(th), np.cos(th)]); q = X[:, [0, 2]] - NECK; r = q @ u; t = q @ np.array([u[1], -u[0]]); T = t[F]; k = wall & (T.min(1) < 0) & (T.max(1) > 0) & (r[F].min(1) > 0.02) & (r[F].max(1) < 0.13); o = []
    for a, b in ((0, 1), (1, 2), (2, 0)):
        i, j = F[k, a], F[k, b]; w = t[i] * t[j] < 0; i, j = i[w], j[w]; s = t[i] / (t[i] - t[j]); o.append(np.c_[r[i] + s * (r[j] - r[i]), X[i, 1] + s * (X[j, 1] - X[i, 1])])
    return np.concatenate(o)


def cut_collar(s):
    q = s.X[:, [0, 2]] - NECK; r = np.linalg.norm(q, axis=1); th = np.arctan2(q[:, 0], q[:, 1]); outn = (s.N[:, [0, 2]] * q).sum(1) / np.maximum(r, 1e-9)
    outer = outn + s.N[:, 1] > 0; region = (s.X[:, 1] > 0.63) & (r < 0.135); fo = outer[s.F].sum(1) >= 2; near = region[s.F].all(1); T = np.radians(np.arange(0, 360, 3)); fields = []
    fourier = lambda t: np.stack([np.ones_like(t)] + [g(m * t) for m in range(1, 7) for g in (np.cos, np.sin)], -1)
    for wall, slope in ((fo, 0.6), (~fo, 0.8)):
        pts = []
        for t in T:
            top = section(s.X, s.F, t, near); top = top[top[:, 0] < top[:, 0].min() + 0.03]; top = top[top[:, 1].argmax()]
            w = section(s.X, s.F, t, near & wall); d = np.linalg.norm(w - top, axis=1); w = w[(d > 0.016) & (d < 0.031)]; pts.append(w[(w[:, 0] + slope * w[:, 1]).argmin()])
        pts = np.array(pts); w = np.ones(len(T))
        for _ in range(12):               # the crease, without the few places where a fold hides it
            c = np.linalg.lstsq(fourier(T) * w[:, None], pts * w[:, None], rcond=None)[0]; e = np.linalg.norm(fourier(T) @ c - pts, axis=1); w = 1 / (1 + (e / 0.0012) ** 2)
        print(f"   collar crease: median {np.median(e) * 1e3:.2f} mm from the curve, most {e.max() * 1e3:.1f}"); g = fourier(th) @ c; fields.append(((r - g[:, 0]) - (s.X[:, 1] - g[:, 1])) / np.sqrt(2))
    f = np.where(outer, fields[0], fields[1]); f = np.where(region, f, 1.0)
    old = s.lin.copy(); f = s.split(f); rib = s.side(f) < 0; collar = s.names.index("collar"); was = s.part == collar
    s.part[was] = 0; s.part[rib] = collar
    q = s.X[:, [0, 2]] - NECK; o = ((s.N[:, [0, 2]] * q).sum(1) / np.maximum(np.linalg.norm(q, axis=1), 1e-9) + s.N[:, 1] > 0)[s.F].sum(1) >= 2
    s.lin = np.where(was & ~rib, ~o, s.lin)


def body(P, out, sgn, seam):
    """As the long sleeve's body(), with the panel's edge at the real side seam (its z by height)."""
    hs = np.arange(0, 0.76, 0.004); ang = np.arctan2(P[:, 0], sgn * P[:, 2]); r = np.hypot(P[:, 0], P[:, 2]); lim = np.radians(125)
    a, R = L.polar_grid(ang[out], r[out], P[out, 1], hs, lim=lim, sig=(6.0, 7.0)); ang, lift = L.settle(ang, r, P[:, 1], hs, a, R, L.body_aim); A = L.arc_table(a, R)
    at = RegularGridInterpolator((hs, a), A, bounds_error=False, fill_value=None); s = at(np.c_[np.clip(P[:, 1], 0, hs[-1]), np.clip(ang, -lim, lim)])
    edge = np.arctan2(0.17, sgn * seam(hs)); half = (at(np.c_[hs, edge]) - at(np.c_[hs, -edge])) / 2
    keep = hs < 0.42; half = np.where(keep, half, half[keep][-12:].mean()); half = gaussian_filter1d(half, 8, mode="nearest")
    s = s + smooth((P[:, 1] - 0.36) / 0.18) * (P[:, 0] - s)   # chest and shoulders are cut flat: plain width across
    print(f"   {'front' if sgn > 0 else 'back'}: half width {half[25]:.3f} m low, {half[-1]:.3f} m chest")
    return 0.5 + sgn * s / (2 * np.interp(P[:, 1], hs, half)), P[:, 1] + (P[:, 1] - EYE_Y) * np.clip(lift, -0.04, 0.04) / EYE_D


def body_rows(y, name):
    T, top = TORSO[name], TOP[name]; v0 = 1 - YOKE / T; l = top - YOKE; t = np.clip(y - YOKE, 0, l)
    return np.where(y < YOKE, 1 - y / T, v0 - t / T + (l / T - v0) * (t / l) ** 2)


class Sleeve:
    """Place on a sleeve: how far from the cuff towards the neck, and the angle round the arm."""
    def __init__(m, X, out, side):
        m.side = side; x, y, z = side * X[:, 0], X[:, 1], X[:, 2]; q = out & (np.abs(z - ARM_Z) < 0.012); b = np.arctan2(y[q] - 0.50, x[q] - 0.16); rr = np.hypot(y[q] - 0.50, x[q] - 0.16); g = np.radians(np.arange(-35, 112, 3))
        k = [(np.abs(b - w) < 0.05) & (rr > 0.05) for w in g]; ok = np.array([w.any() for w in k]); g = g[ok]; R = np.array([rr[w].max() for w, o in zip(k, ok) if o]); R = gaussian_filter1d(R, 1.5, mode="nearest")
        c = np.c_[0.16 + R * np.cos(g), 0.50 + R * np.sin(g)]; c = c[c[:, 1] > 0.44]; l = np.r_[0, np.cumsum(np.linalg.norm(np.diff(c, axis=0), axis=1))]; m.len = l[-1]; m.l = np.linspace(-0.05, l[-1] + 0.06, 400)
        # The ridge of the sleeve, cuff to neck, carried on straight at both ends.
        i = lambda k: np.interp(m.l, l, c[:, k]) + np.where(m.l < 0, m.l * (c[3, k] - c[0, k]) / l[3], 0) + np.where(m.l > l[-1], (m.l - l[-1]) * (c[-1, k] - c[-4, k]) / (l[-1] - l[-4]), 0)
        m.c = np.c_[i(0), i(1)]; d0, d1 = c[6] - c[0], c[-1] - c[-6]; m.a0, m.a1 = np.arctan2(d0[1], d0[0]), np.arctan2(d1[1], d1[0]); m.a = m.a0 + (m.a1 - m.a0) * gaussian_filter1d(np.clip((m.l - 0.13) / (l[-1] - 0.13), 0, 1), 25, mode="nearest")
        print(f"   sleeve ridge {l[-1]:.3f} m, cuts turn from {np.degrees(m.a0):.0f} to {np.degrees(m.a1):.0f} degrees")
    def place(m, X):
        p = np.c_[m.side * X[:, 0], X[:, 1]]; lo, hi = np.full(len(p), m.l[0]), np.full(len(p), m.l[-1])
        at = lambda l: (np.c_[np.interp(l, m.l, m.c[:, 0]), np.interp(l, m.l, m.c[:, 1])], np.interp(l, m.l, m.a))
        for _ in range(30):
            k = (lo + hi) / 2; c, a = at(k); up = ((p - c) * np.c_[np.cos(a), np.sin(a)]).sum(1) > 0; lo, hi = np.where(up, k, lo), np.where(up, hi, k)
        l = (lo + hi) / 2; c, a = at(l); o = ((p - c) * np.c_[np.sin(a), -np.cos(a)]).sum(1) + 0.056     # out from the arm's middle
        return l, o, X[:, 2] - ARM_Z


def sleeve(m, X, out, half_turn, turn, path):
    l, o, z = m.place(X); ang = np.arctan2(z, o); r = np.hypot(z, o); un = np.where((np.abs(ang) > np.pi / 2) & (ang * half_turn < 0), ang + 2 * np.pi * half_turn, ang)
    ls = np.arange(l.min() - 0.004, l.max() + 0.008, 0.004); a, R = L.polar_grid(ang[out], r[out], l[out], ls, sig=(6.0, 6.0)); A = L.arc_table(a, R); un, _ = L.settle(un, r, l, ls, a, R, L.arm_aim); w = (un + np.pi) % (2 * np.pi) - np.pi
    full = A[:, -1] - A[:, 0]; s = RegularGridInterpolator((ls, a), A, bounds_error=False, fill_value=None)(np.c_[np.clip(l, ls[0], ls[-1]), np.clip(w, -np.pi, np.pi)]) + np.interp(l, ls, full) * np.round((un - w) / (2 * np.pi))
    cuff = L.hem_line(ang[out], l[out]); e = cuff(w); base = e.min(); top = m.len; v = 1 - L.follow(l - base, e - base, 0.08) / (top - base) * 0.90      # the neck edge is a tenth down the pattern
    half, _, _ = L.pattern_rows(path); rows = np.linspace(0, 1, len(half)); pit = int(np.argmax(half)); half = half.copy(); half[:pit] = half[pit]; half = gaussian_filter1d(half, len(half) * 0.03, mode="nearest")
    lim = np.quantile(l[out & (np.abs(ang) > 2.9)], 0.95); circ = np.where(ls > lim, np.interp(lim, ls, full), full); circ = gaussian_filter1d(circ, 5, mode="nearest")
    print(f"   sleeve {turn:+.0f}: length {top - base:.3f} m, round {circ[0]:.3f} to {circ[-1]:.3f} m, armpit row {1 - (lim - base) / (top - base) * .9:.3f} (pattern {rows[pit]:.3f})")
    return np.c_[0.5 + turn * s / np.interp(l, ls, circ) * 2 * np.interp(v, rows, half), v]


def main(src, preset, dst):
    j, b = glb.read(src); parts = {}
    for m in j["meshes"]:
        q = m["primitives"][0]; a = q["attributes"]; g = lambda k: glb.accessor(j, b, a[k]).copy() if k in a else None
        parts[m["name"]] = dict(pos=g("POSITION"), nrm=g("NORMAL"), uv=g("TEXCOORD_0"), inside=g("_INSIDE"), idx=glb.accessor(j, b, q["indices"]).reshape(-1, 3).astype(int), material=q["material"])
    s = Shell(parts); id_ = s.names.index; print(f"   {len(s.X)} points, {len(s.F)} faces")
    turn = {n: np.sign(np.corrcoef(parts[n]["pos"][:, 2], parts[n]["uv"][:, 0])[0, 1]) for n in ("left_sleeve", "right_sleeve")}; arm = {n: np.sign(parts[n]["pos"][:, 0].mean()) for n in turn}
    fb = {i: s.part == i for i in range(5)}; A, B = s.neighbours(); w = ((s.part[A] == id_("front_body")) & (s.part[B] == id_("back_body")) | (s.part[B] == id_("front_body")) & (s.part[A] == id_("back_body"))) & ~s.lin[A] & ~s.lin[B]
    M = s.X[s.F[A[w]]].mean(1); M = M[(M[:, 1] > 0.03) & (M[:, 1] < 0.43)]; zs = np.polyfit(M[:, 1], M[:, 2], 1); print(f"   side seam at z {np.polyval(zs, 0):.3f} (hem) to {np.polyval(zs, .43):.3f} (arm)"); seam = lambda y: np.polyval(zs, y)
    show_outside(s); soften_old_seam(s); cut_collar(s); collar = id_("collar")
    front, back = curve(SEAM_FRONT), curve(SEAM_BACK)
    lf, lb = seam_line(s, front, 1, LOW_FRONT), seam_line(s, back, -1, LOW_BACK)
    def raglan(X):
        w = smooth((X[:, 2] + 0.085) / 0.09); far = np.abs(X[:, 0]) - (w * front(X[:, 1]) + (1 - w) * back(X[:, 1])); (f, df, cf), (b, db, cb) = across(X, lf), across(X, lb)
        near = np.where(df < db, f, b); k = smooth((np.minimum(df, db) - 0.025) / 0.015); return near * (1 - k) + far * k
    # Folds that cross the front seam at the shoulder would put a step in it, from whatever side it is seen.
    f, d, _ = across(s.X, lf); soften(s, (1 - smooth((d - 0.012) / 0.022)) * smooth((s.X[:, 1] - 0.60) / 0.04), 160, "shoulder folds at the front seam"); lf = seam_line(s, front, 1, LOW_FRONT)
    rest = s.part != collar; f = np.where(s.X[:, 1] > 0.41, raglan(s.X), -1.0); f = s.split(armpit(s, f), rest); arm_ = s.side(f) > 0; rest = s.part != collar
    c = s.X[s.F].mean(1); s.part[rest & arm_] = np.where(c[rest & arm_, 0] * arm["left_sleeve"] > 0, id_("left_sleeve"), id_("right_sleeve"))
    s.part[rest & ~arm_] = id_("front_body"); s.islands("part"); trunk = (s.part == id_("front_body"))
    z = s.split(s.X[:, 2] - seam(s.X[:, 1]), trunk); trunk = s.part == id_("front_body"); s.part[trunk & (s.side(z) < 0)] = id_("back_body"); s.islands("part"); s.islands("lin")
    out = []; hemP = None; res = {}
    for n in ("front_body", "back_body"):
        F = s.F[s.part == id_(n)]; lin = s.lin[s.part == id_(n)]; res[n] = (F, lin, np.zeros(len(F)))
    for n in ("left_sleeve", "right_sleeve"):                    # opened along the underarm
        k = s.part == id_(n); v = np.unique(s.F[k & ~s.lin]); m = Sleeve(s.X[v], np.ones(len(v), bool), arm[n]); _, o, dz = m.place(s.X); under = k & (o[s.F].min(1) < 0); s.split(dz, under); k = s.part == id_(n)
        dz = s.X[:, 2] - ARM_Z; h = s.side(np.where(np.abs(dz) < 1e-9, 0, dz)); res[n] = (s.F[k], s.lin[k], h[k], m)
    pts = {}
    for n, r in res.items():
        F, lin, h = r[:3]; key = np.repeat((lin * 2 + (h > 0))[:, None], 3, 1).ravel(); K = np.c_[F.ravel(), key]; U, idx = np.unique(K, axis=0, return_inverse=True); pts[n] = (U[:, 0], U[:, 1] >= 2, np.where(U[:, 1] % 2 > 0, 1, -1), idx.reshape(-1, 3))
    round_ = lambda P: np.arctan2(P[:, 0], P[:, 2]); O = np.concatenate([s.X[pts[n][0]][~pts[n][1]] for n in ("front_body", "back_body")]); hem = L.hem_line(round_(O), O[:, 1]); low = hem(np.linspace(-3.1, 3.1, 60)).min()
    for n in s.names:
        if n == "collar":
            F = s.F[s.part == collar]; U, idx = np.unique(F, return_inverse=True); q = s.X[U][:, [0, 2]] - NECK; uv = np.c_[np.arctan2(q[:, 0], q[:, 1]) / (2 * np.pi) + 0.5, (s.X[U, 1] - 0.64) / 0.12]; ins = None; idx = idx.reshape(-1, 3)
        else:
            U, ins, h, idx = pts[n]; P = s.X[U]
            if n.endswith("body"):
                u, y = body(P, ~ins, 1 if n == "front_body" else -1, seam); uv = np.c_[u, body_rows(L.follow(y - low, hem(round_(P)) - low, HEM_REACH), n)]
            else: uv = sleeve(res[n][3], P, ~ins, h, turn[n], f"{preset}/{n}.png")
            uv = np.clip(uv, 0.002, 0.998)                     # the canvas's outermost pixels are half empty and would draw a hairline along the seam
            ins = ins.astype(float); print("  ", n, "u", uv[~pts[n][1], 0].min().round(3), uv[~pts[n][1], 0].max().round(3), "v", uv[~pts[n][1], 1].min().round(3), uv[~pts[n][1], 1].max().round(3))
        assert np.isfinite(uv).all(); out.append(dict(name=n, pos=s.X[U], nrm=s.N[U], uv=uv, idx=idx, inside=ins, material=parts[n]["material"]))
    glb.write(dst, out, j["materials"], extras=j.get("extras"))


if __name__ == "__main__":
    main(*sys.argv[1:4])
