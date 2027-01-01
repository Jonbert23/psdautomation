"""Rewrites the UV map of an already built long-sleeve.glb so straight lines of the design stay straight on the shirt.

    python straight_uv.py <in.glb> <preset dir> <out.glb>

Only the UV numbers change, plus a few millimetres along the seams to take small teeth out of them. Normals, faces and
parts stay as they are, so no Tripo inputs are needed. Run it on the model as first built (git), not on its own output.

Every UV is a smooth formula of the point's place on the garment, never of the mesh or its folds, so nothing can wobble:
- Body rows (v) are level heights, the same for front and back, so a stripe is straight and meets at the side seams.
  Near the hem they turn to follow the hem. The pattern's V neckline is not forced onto the round neck: the Studio
  paints the artwork edge to edge, so there is always print under the collar.
- Body columns (u) are the distance round the smoothed body from the centre line; from the armpits up, where the
  pieces are cut flat, the plain width across. That puts the armholes on the pattern's own armhole line.
- Sleeve rows are rings square to the arm's own axis (near the cuff they follow the cuff); columns are the distance
  round the smoothed arm, fitted to the pattern's width at that row.
The inside takes the same formula, so it carries the same print.
"""
import os, sys
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "tee"))
import glb
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, gaussian_filter1d
from scipy.interpolate import RegularGridInterpolator
from scipy.spatial import cKDTree

TOP, HEM = 0.735, 0.0            # heights of pattern row 0 and row 1 on the body (metres)
TORSO, YOKE = 0.71, 0.56         # metres of shirt for the whole pattern's height below YOKE; above it the rows open up to reach TOP
EYE_Y, EYE_D = 0.505, 1.30       # where the app's camera looks from: height, distance from the middle of the shirt
HEM_REACH = 0.16                 # below this the rows turn to follow the hem
smooth = lambda t: (lambda c: c * c * (3 - 2 * c))(np.clip(t, 0, 1))


def polar_grid(ang, r, h, hs, na=181, lim=np.pi, sig=(3.0, 5.0)):
    """Mean radius on a (height, angle) grid, holes filled and smoothed; angles wrap when lim is a full half turn."""
    a = np.linspace(-lim, lim, na); da, dh = a[1] - a[0], hs[1] - hs[0]
    i = np.round((h - hs[0]) / dh).astype(int); k = np.round((ang + lim) / da).astype(int); ok = (i >= 0) & (i < len(hs)) & (k >= 0) & (k < na)
    s = np.zeros((len(hs), na)); n = s.copy(); np.add.at(s, (i[ok], k[ok]), r[ok]); np.add.at(n, (i[ok], k[ok]), 1)
    mode = ["nearest", "wrap" if lim > 3.1 else "nearest"]
    n = np.minimum(n, 1) * 1.0 + 0; s = np.where(n > 0, s / np.maximum(1, np.bincount((i[ok] * na + k[ok]), minlength=s.size).reshape(s.shape)), 0)
    out = None
    for f in (1, 2, 4, 8, 16):       # nearest scale that has data wins
        N = gaussian_filter(n, (sig[0] * f, sig[1] * f), mode=mode); S = gaussian_filter(s, (sig[0] * f, sig[1] * f), mode=mode)
        g = S / np.maximum(N, 1e-9); w = smooth(N / 0.35)
        out = [w * g, w] if out is None else [out[0] + (1 - out[1]) * w * g, out[1] + (1 - out[1]) * w]
    return a, gaussian_filter(out[0] / np.maximum(out[1], 1e-9), sig, mode=mode)


def arc_table(a, R):
    """Distance along each smoothed section from angle 0."""
    dr = np.gradient(R, a, axis=1); f = np.hypot(R, dr); mid = len(a) // 2
    c = np.concatenate([np.zeros((len(R), 1)), np.cumsum((f[:, 1:] + f[:, :-1]) / 2 * np.diff(a), axis=1)], axis=1)
    return c - c[:, mid:mid + 1]


def settle(ang, r, h, hs, a, R, aim, reach=0.6):
    """The angle on the smoothed section a point belongs to: straight behind it along aim(angle), the direction people
    look from (front, side), so a fold lifts the cloth without bending the print."""
    fR = RegularGridInterpolator((hs, a), R, bounds_error=False, fill_value=None); x, z = r * np.sin(ang), r * np.cos(ang); h = np.clip(h, hs[0], hs[-1]); wrap = a[-1] > 3.1
    def off(t):
        c = fR(np.c_[h, (t + np.pi) % (2 * np.pi) - np.pi if wrap else np.clip(t, a[0], a[-1])]); d = aim(t)
        return (x - c * np.sin(t)) * np.cos(d) - (z - c * np.cos(t)) * np.sin(d)
    lo, hi = ang - reach, ang + reach
    for _ in range(22):
        m = (lo + hi) / 2; right = off(m) > 0; lo, hi = np.where(right, m, lo), np.where(right, hi, m)
    t = (lo + hi) / 2; c = fR(np.c_[h, (t + np.pi) % (2 * np.pi) - np.pi if wrap else np.clip(t, a[0], a[-1])]); d = aim(t)
    return t, (x - c * np.sin(t)) * np.sin(d) + (z - c * np.cos(t)) * np.cos(d)      # and how far it stands out from it


def body_rows(y):
    """Pattern row of a height: even over the torso, so logos keep their shape."""
    k = YOKE - HEM; low = 1 - (y - HEM) / TORSO; v0 = 1 - k / TORSO; L = TOP - YOKE; t = np.clip(y - YOKE, 0, L)
    return np.where(y < YOKE, low, v0 - t / TORSO + (L / TORSO - v0) * (t / L) ** 2)


def weld(P): return (lambda q: (q[1], q[2].ravel()))(np.unique(np.round(P / 1e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True))


def return_strays(parts, rounds=6):
    """Single faces given to the wrong part (or to its lining) stick out of a seam as spikes: a face with two or more of
    its three neighbours in one other group joins that group."""
    names = list(parts); moved = 0
    for _ in range(rounds):
        P = np.concatenate([parts[n][1] for n in names]); off = np.cumsum([0] + [len(parts[n][1]) for n in names]); first, inv = weld(P)
        F = np.concatenate([inv[parts[n][4] + off[i]] for i, n in enumerate(names)]); part = np.concatenate([np.full(len(parts[n][4]), i) for i, n in enumerate(names)]); row = np.concatenate([np.arange(len(parts[n][4])) for n in names])
        lin = np.concatenate([(parts[n][7][parts[n][4]].max(1) > 0.5) if parts[n][7] is not None else np.zeros(len(parts[n][4]), bool) for n in names]); g = part * 2 + lin
        E = np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1); f = np.tile(np.arange(len(F)), 3); o = np.lexsort((E[:, 1], E[:, 0])); E, f = E[o], f[o]
        _, start, cnt = np.unique(E, axis=0, return_index=True, return_counts=True); k = start[cnt == 2]; votes = np.zeros((len(F), len(names) * 2), int)
        np.add.at(votes, (f[k], g[f[k + 1]]), 1); np.add.at(votes, (f[k + 1], g[f[k]]), 1)
        to = votes.argmax(1); go = np.where((votes.max(1) >= 2) & (to != g) & (part != names.index("collar")) & (to // 2 != names.index("collar")))[0]
        # Two neighbours never move in the same round: they would only swap places.
        hot = np.zeros(len(F), bool); hot[go] = True; both = hot[f[k]] & hot[f[k + 1]]; hot[np.maximum(f[k], f[k + 1])[both]] = False; go = np.where(hot)[0]
        if not len(go): break
        moved += len(go)
        for a in range(len(names)):                       # take them out of their part ...
            q = go[part[go] == a]
            if len(q): keep = np.ones(len(parts[names[a]][4]), bool); keep[row[q]] = False; parts[names[a]][4] = parts[names[a]][4][keep]
        for t in np.unique(to[go]):                       # ... and add them to the one around them, with points of their own
            q = go[to[go] == t]; p = parts[names[t // 2]]; src = first[F[q].ravel()]; N = np.concatenate([parts[n][6] if n != names[t // 2] else p[6] for n in names])[src]
            add_faces(p, P[src], N, bool(t % 2))
    print(f"   strays: {moved} faces given back to the part around them")


def add_faces(p, X, N, lining):
    """Adds loose triangles (points X, normals N) to a part, with points of their own; their old UV is the nearest point's."""
    same = np.where((p[7] > 0.5) == lining)[0]; near = same[cKDTree(p[1][same]).query(X)[1]]; n0 = len(p[1])
    p[3] = np.r_[p[3], p[3][near]]; p[1] = np.r_[p[1], X]; p[6] = np.r_[p[6], N if N is not None else p[6][near]]
    p[2] = np.r_[p[2], np.full(len(X), not lining)]; p[7] = np.r_[p[7], np.full(len(X), float(lining))]; p[4] = np.r_[p[4], (n0 + np.arange(len(X))).reshape(-1, 3)]


def close_cracks(parts, gap=0.0015):
    """Hairline cracks: open edges whose points almost touch. They are put in one place, or the seam smoothing stops there."""
    names = list(parts); P = np.concatenate([parts[n][1] for n in names]).astype(float); off = np.cumsum([0] + [len(parts[n][1]) for n in names]); first, inv = weld(P); X = P[first]
    F = np.concatenate([inv[parts[n][4] + off[i]] for i, n in enumerate(names)]); inner = np.zeros(len(X), bool)
    for i, n in enumerate(names):
        if parts[n][7] is not None: inner[inv[off[i]:off[i + 1]][parts[n][7] > 0.5]] = True
    E, c = np.unique(np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1), axis=0, return_counts=True); rim = np.unique(E[c == 1]); rim = rim[~inner[rim]]
    pairs = cKDTree(X[rim]).query_pairs(gap, output_type="ndarray"); d = np.linalg.norm(X[rim[pairs[:, 0]]] - X[rim[pairs[:, 1]]], axis=1); to = np.arange(len(X)); used = np.zeros(len(X), bool)
    joined = set(map(tuple, E))
    for a, b in rim[pairs[np.argsort(d)]]:                # the closest pairs first, each point once; two ends of one edge stay apart
        if used[a] or used[b] or (min(a, b), max(a, b)) in joined: continue
        used[a] = used[b] = True; to[b] = a; X[a] = (X[a] + X[b]) / 2
    X = X[to]; n = int((to != np.arange(len(X))).sum()); print(f"   cracks: {len(rim)} open points, {n} pairs joined")
    for i, m in enumerate(names):
        parts[m][1] = X[inv[off[i]:off[i + 1]]]; t = parts[m][4]; q = to[inv[t + off[i]]]; parts[m][4] = t[(q[:, 0] != q[:, 1]) & (q[:, 1] != q[:, 2]) & (q[:, 2] != q[:, 0])]
    return n


def fill_pinholes(parts, most=12):
    """Single faces are missing along the seams, and the lining shows through as a spike of the wrong colour."""
    names = list(parts); P = np.concatenate([parts[n][1] for n in names]); off = np.cumsum([0] + [len(parts[n][1]) for n in names]); first, inv = weld(P)
    F = np.concatenate([inv[parts[n][4] + off[i]] for i, n in enumerate(names)]); part = np.concatenate([np.full(len(parts[n][4]), i) for i, n in enumerate(names)])
    lin = np.concatenate([(parts[n][7][parts[n][4]].max(1) > 0.5) if parts[n][7] is not None else np.zeros(len(parts[n][4]), bool) for n in names])
    D = np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]; f = np.tile(np.arange(len(F)), 3); _, i, c = np.unique(np.sort(D, 1), axis=0, return_inverse=True, return_counts=True)
    open_ = np.where(c[i.ravel()] == 1)[0]; nxt = {}
    for e in open_: nxt.setdefault(D[e, 1], []).append((D[e, 0], f[e]))          # walked backwards: the way the missing face runs
    seen, filled, sizes = set(), 0, []
    for a in list(nxt):
        if a in seen: continue
        loop, side, v = [a], [], a
        while len(loop) <= most and v in nxt:
            w, g = nxt[v][0]; side.append(g); v = w
            if v == a: break
            if v in loop: v = None; break
            loop.append(v)
        if v != a or len(loop) < 3: continue
        seen.update(loop); key, n = np.unique([part[g] * 2 + lin[g] for g in side], return_counts=True); k = key[n.argmax()]; sizes.append(len(loop))
        if names[k // 2] == "collar": continue
        X = P[first]; tri = [(loop[0], loop[q], loop[q + 1]) for q in range(1, len(loop) - 1)]; add_faces(parts[names[k // 2]], X[np.array(tri).ravel()], None, bool(k % 2)); filled += len(tri)
    print(f"   pinholes: {len(open_)} open edges, {len(sizes)} small holes, {filled} faces added")


def smooth_seams(parts, rounds=40, reach=0.005):
    """Takes the small teeth out of the lines where two parts meet. The cloth next to a seam moves along with it."""
    names = list(parts); P = np.concatenate([parts[n][1] for n in names]); off = np.cumsum([0] + [len(parts[n][1]) for n in names])
    _, first, inv = np.unique(np.round(P / 1e-6).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.ravel(); X = P[first]
    F = np.concatenate([inv[parts[n][4] + off[i]] for i, n in enumerate(names)]); L = np.concatenate([np.full(len(parts[n][4]), i) for i, n in enumerate(names)])
    E = np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1); f = np.tile(np.arange(len(F)), 3); o = np.lexsort((E[:, 1], E[:, 0])); E, f = E[o], f[o]
    same = (E[1:] == E[:-1]).all(1) & (L[f[1:]] != L[f[:-1]]); e = np.unique(E[1:][same], axis=0); deg = np.bincount(e.ravel(), minlength=len(X)); Y = X.copy(); free = deg >= 2; ends = np.where(deg == 1)[0]
    if len(ends) > 1:                                      # a seam line broken by a missing face carries on at the closest other end
        far, near = cKDTree(X[ends]).query(X[ends], k=2); k = far[:, 1] < 0.01; e = np.unique(np.r_[e, np.sort(np.c_[ends[k], ends[near[k, 1]]], 1)], axis=0); deg = np.bincount(e.ravel(), minlength=len(X)); free = deg >= 2
    for _ in range(rounds):
        s = np.zeros_like(X); np.add.at(s, e[:, 0], Y[e[:, 1]]); np.add.at(s, e[:, 1], Y[e[:, 0]]); Y[free] = (Y[free] + s[free] / deg[free, None]) / 2
    on = np.where(deg > 0)[0]; d, i = cKDTree(X[on]).query(X, k=16, distance_upper_bound=reach * 3); w = np.where(np.isfinite(d), np.exp(-((d / reach) ** 2)), 0)
    M = np.r_[(Y - X)[on], np.zeros((1, 3))]; move = (w[:, :, None] * M[i]).sum(1) / np.maximum(w.sum(1), 1)[:, None]; move[on] = (Y - X)[on]
    n0 = np.cross(X[F[:, 1]] - X[F[:, 0]], X[F[:, 2]] - X[F[:, 0]]); Z = X + move; n1 = np.cross(Z[F[:, 1]] - Z[F[:, 0]], Z[F[:, 2]] - Z[F[:, 0]])
    print(f"   seams: {len(on)} points, moved mm median {np.median(np.linalg.norm(move[on], axis=1)) * 1e3:.2f} most {np.linalg.norm(move, axis=1).max() * 1e3:.1f}, faces turned over {int(((n0 * n1).sum(1) < 0).sum())} of {len(F)}")
    for i, n in enumerate(names): parts[n][1] = Z[inv[off[i]:off[i + 1]]]


def body_aim(t):
    """Straight ahead over the whole front (or back), turning to sideways at the side seams."""
    k = np.abs(t); return np.sign(t) * np.interp(k, np.radians([0, 40, 90, 120]), np.radians([0, 12, 90, 120]))


def arm_aim(t):
    return t - 0.22 * np.sin(4 * t)


def body(P, out, sgn):
    """u, v of a body panel. sgn: 1 front, -1 back (its canvas is seen from behind)."""
    hs = np.arange(0, 0.76, 0.004); ang = np.arctan2(P[:, 0], sgn * P[:, 2]); r = np.hypot(P[:, 0], P[:, 2]); lim = np.radians(110)
    a, R = polar_grid(ang[out], r[out], P[out, 1], hs, lim=lim, sig=(6.0, 7.0)); ang, lift = settle(ang, r, P[:, 1], hs, a, R, body_aim)
    A = arc_table(a, R)
    s = RegularGridInterpolator((hs, a), A, bounds_error=False, fill_value=None)(np.c_[np.clip(P[:, 1], 0, hs[-1]), np.clip(ang, -lim, lim)])
    # Half the panel's width at each height: the side seam (90 degrees) below the arm, held above it.
    half = (A[:, np.searchsorted(a, np.pi / 2)] - A[:, np.searchsorted(a, -np.pi / 2)]) / 2
    keep = hs < 0.42; half = np.where(keep, half, half[keep][-20:].mean()); half = gaussian_filter1d(half, 8, mode="nearest")
    s = s + smooth((P[:, 1] - 0.36) / 0.20) * (P[:, 0] - s)   # chest and shoulders are cut flat: plain width across
    u = 0.5 + sgn * s / (2 * np.interp(P[:, 1], hs, half))
    # Seen from the camera, a fold standing out would shift the row on it; the row is taken where the line of sight meets the smooth body.
    return u, P[:, 1] + (P[:, 1] - EYE_Y) * np.clip(lift, -0.04, 0.04) / EYE_D


def hem_line(ang, y):
    """The bottom edge as a smooth curve of the angle round the body."""
    b = np.linspace(-np.pi, np.pi, 73); k = np.digitize(ang, b) - 1
    lo = np.array([y[k == i].min() if (k == i).any() else np.nan for i in range(72)]); c = (b[1:] + b[:-1]) / 2; ok = np.isfinite(lo)
    F = lambda t: np.stack([np.ones_like(t)] + [g(m * t) for m in (1, 2, 3, 4) for g in (np.cos, np.sin)], -1)
    w = np.linalg.lstsq(F(c[ok]), lo[ok], rcond=None)[0]
    return lambda t: F(t) @ w


def follow(d, edge, reach):
    """Distance from an edge that is not level: 0 on the edge itself, unchanged beyond `reach`."""
    return d - edge * (1 - smooth(d / reach))


def pattern_rows(path):
    m = np.array(Image.open(path).convert("RGBA"))[:, :, 3] > 128; H, W = m.shape
    lo = np.array([np.argmax(r) if r.any() else W / 2 for r in m]) / W; hi = np.array([W - 1 - np.argmax(r[::-1]) if r.any() else W / 2 for r in m]) / W
    return (hi - lo) / 2, W, H


def sleeve(P, out, old, path):
    side = np.sign(P[:, 0].mean()); hs = np.arange(0.03, 0.46, 0.01)
    mid = np.array([[(P[q, 0].min() + P[q, 0].max()) / 2, (P[q, 2].min() + P[q, 2].max()) / 2] for q in (out & (np.abs(P[:, 1] - h) < 0.008) for h in hs)])
    cx, cz = (np.polyfit(hs, mid[:, k], 3) for k in (0, 1)); y = np.linspace(-0.03, 0.70, 366)
    # The axis: a gentle curve through the arm; above the armpit it goes on straight.
    def line(c):
        t = 0.44; d = np.polyder(c); return np.where(y < t, np.polyval(c, y), np.polyval(c, t) + np.polyval(d, t) * (y - t))
    C = np.c_[line(cx), y, line(cz)]; T = np.gradient(C, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    h = P[:, 1].copy()               # the ring through each point: where the axis' own cross-section passes it
    for _ in range(12):
        c = np.c_[[np.interp(h, y, C[:, k]) for k in range(3)]].T; t = np.c_[[np.interp(h, y, T[:, k]) for k in range(3)]].T; h = np.clip(h + ((P - c) * t).sum(1) * 0.9, y[0], y[-1])
    c = np.c_[[np.interp(h, y, C[:, k]) for k in range(3)]].T; l = np.interp(h, y, L); d = P - c
    ang = np.arctan2(d[:, 2], side * d[:, 0]); r = np.linalg.norm(d, axis=1)      # 0 = outer arm, half a turn = underarm
    # The sleeve is open along the underarm: the old map says on which side of it a point is.
    turn = np.sign(np.corrcoef(ang[out & (np.abs(ang) < 2)], old[out & (np.abs(ang) < 2), 0])[0, 1]); want = turn * (old[:, 0] - 0.5)
    un = np.where((np.abs(ang) > 1.9) & (ang * want < 0) & (np.abs(want) > 0.03), ang + 2 * np.pi * np.sign(want), ang)
    ls = np.arange(l.min() - 0.004, l.max() + 0.008, 0.004); a, R = polar_grid(ang[out], r[out], l[out], ls, sig=(6.0, 6.0)); A = arc_table(a, R)
    un, _ = settle(un, r, l, ls, a, R, arm_aim); ang = (un + np.pi) % (2 * np.pi) - np.pi
    base = RegularGridInterpolator((ls, a), A, bounds_error=False, fill_value=None)(np.c_[np.clip(l, ls[0], ls[-1]), np.clip(ang, -np.pi, np.pi)])
    full = A[:, -1] - A[:, 0]; s = base + np.interp(l, ls, full) * np.round((un - ang) / (2 * np.pi))
    cuff = hem_line(ang[out], l[out]); base0 = l[out].min(); top = np.quantile(l[out], 0.9995)
    e = cuff(ang) - base0; v = 1 - follow(l - base0, e, 0.10) / (top - base0)
    half, W_, H_ = pattern_rows(path); rows = np.linspace(0, 1, len(half)); pit = int(np.argmax(half))
    half = half.copy(); half[:pit] = half[pit]; last = int(len(half) * 0.95); half[last:] = half[last]; half = gaussian_filter1d(half, len(half) * 0.03, mode="nearest")   # the cap's rows keep the full width
    circ = gaussian_filter1d(full, 6, mode="nearest"); open_ = l > np.quantile(l[out & (np.abs(ang) > 3.0)], 0.98); lim = l[~open_].max()
    circ = np.where(ls > lim, np.interp(lim, ls, circ), circ); circ = gaussian_filter1d(circ, 6, mode="nearest")
    u = 0.5 + turn * s / np.interp(l, ls, circ) * 2 * np.interp(v, rows, half)
    print(f"   sleeve {'left' if side > 0 else 'right'}: length {top - base0:.3f} m, round {circ[0]:.3f} to {circ[-1]:.3f} m, armpit row {1 - (lim - base0) / (top - base0):.3f}")
    return np.c_[u, v]


def main(src, preset, dst):
    j, b = glb.read(src); parts = {}
    for m in j["meshes"]:
        a = m["primitives"][0]["attributes"]; g = lambda k: glb.accessor(j, b, a[k]).astype(np.float64)
        parts[m["name"]] = [a["TEXCOORD_0"], g("POSITION"), g("_INSIDE") < 0.5 if "_INSIDE" in a else None, g("TEXCOORD_0"), glb.accessor(j, b, m["primitives"][0]["indices"]).reshape(-1, 3).astype(int), None, g("NORMAL"), g("_INSIDE") if "_INSIDE" in a else None]
    while close_cracks(parts) > 0: pass
    return_strays(parts); fill_pinholes(parts); return_strays(parts); smooth_seams(parts); new = {}
    f, k = parts["front_body"], parts["back_body"]; uf, yf = body(f[1], f[2], 1); uk, yk = body(k[1], k[2], -1)
    round_ = lambda P: np.arctan2(P[:, 0], P[:, 2]); hem = hem_line(np.r_[round_(f[1]), round_(k[1])], np.r_[f[1][:, 1], k[1][:, 1]])
    for name, p, u, y in (("front_body", f, uf, yf), ("back_body", k, uk, yk)):
        new[name] = np.c_[u, body_rows(HEM + follow(y - HEM, hem(round_(p[1])) - HEM, HEM_REACH))]
    for name in ("left_sleeve", "right_sleeve"):
        p = parts[name]; new[name] = sleeve(p[1], p[2], p[3], f"{preset}/{name}.png")
    for name, uv in new.items():
        assert np.isfinite(uv).all(); parts[name][3] = uv; print("  ", name, "u", uv[:, 0].min().round(3), uv[:, 0].max().round(3), "v", uv[:, 1].min().round(3), uv[:, 1].max().round(3))
    out = []
    for m in j["meshes"]:
        p = parts[m["name"]]; used, idx = np.unique(p[4], return_inverse=True); pick = lambda x: None if x is None else x[used]
        out.append(dict(name=m["name"], pos=pick(p[1]), nrm=pick(p[6]), uv=pick(p[3]), idx=idx.reshape(-1, 3), inside=pick(p[7]), material=m["primitives"][0]["material"]))
    glb.write(dst, out, j["materials"], extras=j.get("extras"))


if __name__ == "__main__":
    main(*sys.argv[1:4])
