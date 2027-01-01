"""Rewrites the UV map of the four set-in-sleeve shirts (crew neck, Chinese collar, V-neck, polo) so straight stays straight.

    python straight_uv.py <in.glb> <preset dir> <out.glb> [lip]

Same idea as ../long-sleeve/straight_uv.py and ../raglan/straight_uv.py, whose parts it uses. Run it on the model as first
built (git), not on its own output; no Tripo inputs are needed. The shape stays, but for a few millimetres along the seams.
- Body rows are level heights, the same scale front and back, so a stripe meets itself at the side seams. Near the hem
  they turn to follow it. Columns are the distance round the smoothed body, from the real side seam to the other.
- lip: also clean the thin lip under the back of the collar (used for the V-neck and the polo).
- Sleeve rows are flat cuts, all parallel to the cuff; columns are the distance round the smoothed arm.
"""
import importlib.util, os, sys
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import glb
import numpy as np
from scipy.interpolate import RegularGridInterpolator
from scipy.ndimage import gaussian_filter1d
def _load(n):
    s = importlib.util.spec_from_file_location("straight_" + n.replace("-", "_"), os.path.join(HERE, "..", n, "straight_uv.py")); m = importlib.util.module_from_spec(s); s.loader.exec_module(m); return m
R = _load("raglan"); L = R.L
smooth = L.smooth
SHOULDER = float(os.environ.get('SHOULDER', 0.25))  # on the flat of the shoulder the rows also count the way back, or they would follow every pucker
YOKE, REACH = 0.54, 0.14         # above YOKE the rows open up to reach the top; below REACH they turn to follow the hem


def seam_points(f, k):
    """Which outside points of the front and of the back lie on the side seams, below the arm."""
    key = lambda P: list(map(tuple, np.round(P / 1e-6).astype(np.int64))); r = []
    for p, q in ((f, k), (k, f)): s = set(key(q[1][q[2]])); y = p[1][:, 1]; r.append(np.array([t in s for t in key(p[1])]) & p[2] & (y > 0.012) & (y < 0.43) & (np.abs(p[1][:, 0]) > 0.11))
    return r


def shoulder_depth(f, k):
    """Depth of the shoulder seam, so front and back rows meet on it."""
    key = lambda P: list(map(tuple, np.round(P / 1e-6).astype(np.int64))); s = set(key(k[1][k[2]])); q = f[1][np.array([t in s for t in key(f[1])]) & f[2]]; q = q[(q[:, 1] > 0.62) & (np.abs(q[:, 0]) > 0.09)]
    print(f"   shoulder seam: {len(q)} points, z {np.median(q[:, 2]):.3f}, spread {q[:, 2].std() * 1e3:.1f} mm"); return np.median(q[:, 2])


def body(P, out, sgn, seam, scale, ridge):
    """u of a body panel, and the height its row is taken at. scale: metres of shirt for the whole canvas width at the logos' own size."""
    hs = np.arange(0, 0.76, 0.004); ang = np.arctan2(P[:, 0], sgn * P[:, 2]); r = np.hypot(P[:, 0], P[:, 2]); lim = np.radians(135)
    a, G = L.polar_grid(ang[out], r[out], P[out, 1], hs, lim=lim, sig=(6.0, 7.0)); ang, lift = L.settle(ang, r, P[:, 1], hs, a, G, L.body_aim); A = L.arc_table(a, G)
    s = RegularGridInterpolator((hs, a), A, bounds_error=False, fill_value=None)(np.c_[np.clip(P[:, 1], 0, hs[-1]), np.clip(ang, -lim, lim)]); edge = {}
    for d in (-1, 1):                # the panel ends at the real seam, on either side
        q = seam & (P[:, 0] * d > 0); y, e = P[q, 1] / 0.215 - 1, np.abs(s[q]); w = np.ones(len(y))
        for _ in range(8): c = np.polyfit(y, e, 4, w=w); w = 1 / (1 + (np.abs(np.polyval(c, y) - e) / 0.002) ** 2) ** 0.5
        h = np.polyval(c, np.clip(hs, 0.012, 0.41) / 0.215 - 1); edge[d] = gaussian_filter1d(h, 5, mode="nearest"); print(f"   {'front' if sgn > 0 else 'back'} {'left' if d > 0 else 'right'}: {len(y)} seam points, {np.quantile(np.abs(np.polyval(c, y) - e), .95) * 1e3:.1f} mm off the curve, half width {h[5]:.3f} m low, {h[-1]:.3f} m chest")
    s = s + smooth((P[:, 1] - 0.41) / 0.15) * (P[:, 0] - s)   # chest and shoulders are cut flat: plain width across
    half = np.where(s > 0, np.interp(P[:, 1], hs, edge[1]), np.interp(P[:, 1], hs, edge[-1])); t = np.abs(s) / half; k = np.clip(half / (scale / 2), 0.62, 1.25)
    t = np.where(t < 1, k * t + (1 - k) * t ** 3, 1 + (3 - 2 * k) * (t - 1))      # true size in the middle, evened out towards the seams
    y = P[:, 1] + (P[:, 1] - R.EYE_Y) * np.clip(lift, -0.04, 0.04) / R.EYE_D
    return 0.5 + sgn * np.sign(s) * t / 2, y + SHOULDER * smooth((P[:, 1] - 0.60) / 0.08) * np.clip(0.06 - sgn * (P[:, 2] - ridge), 0, 0.06)


def rows(y, torso, top):
    v0 = 1 - YOKE / torso; l = top - YOKE; t = np.clip(y - YOKE, 0, l)
    return np.where(y < YOKE, 1 - y / torso, v0 - t / torso + (l / torso - v0) * (t / l) ** 2)


def sleeve(p, path):
    P, out, old, F = p[1], p[2], p[3], p[4]; side = np.sign(P[:, 0].mean())
    # The cuff's own plane gives the direction of every row.
    e = np.sort(np.r_[F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]], 1); C = P[out & (old[:, 1] > 0.97)]; m = C.mean(0); far = P[out & (old[:, 1] < 0.5)].mean(0)
    q = np.array([side * 0.42, -0.90, 0.0]); q /= np.linalg.norm(q)
    for _ in range(12):              # lowest rim points round the arm, then the plane through them
        a = np.arctan2(P[out][:, 2] - m[2], ((P[out] - m) @ np.array([-side * q[1], side * q[0], 0]) * side)); d = (P[out] - m) @ q; b = ((a + np.pi) / (2 * np.pi) * 48).astype(int) % 48
        rim = np.array([P[out][b == i][d[b == i].argmax()] for i in range(48) if (b == i).any()]); c = rim.mean(0); n = np.linalg.svd(rim - c)[2][2]; n *= np.sign(n @ q); n = 0.5 * q + 0.5 * n; n[2] *= 0.5; q = n / np.linalg.norm(n)
    up = -q; l = (P - c) @ up; f = np.array([0, 0, 1.0]); f -= up * up[2]; f /= np.linalg.norm(f); o = np.cross(f, up); o *= np.sign(o[0]) * side      # o: outwards from the body
    pit = np.quantile(l[out & (P[:, 0] * side < np.quantile(P[:, 0] * side, 0.10))], 0.02); hs = np.linspace(0.02, max(pit, 0.06), 12); mid = []
    for h in hs: k = out & (np.abs(l - h) < 0.006); x, z = (P[k] - c) @ o, (P[k] - c) @ f; mid.append([(x.min() + x.max()) / 2, (z.min() + z.max()) / 2])
    cx, cz = (np.polyfit(hs, np.array(mid)[:, i], 1) for i in (0, 1)); lc = np.clip(l, 0, None); x, z = (P - c) @ o - np.polyval(cx, lc), (P - c) @ f - np.polyval(cz, lc); ang, r = np.arctan2(z, x), np.hypot(x, z)
    w = out & (np.abs(ang) < 2); turn = np.sign(np.corrcoef(ang[w], old[w, 0])[0, 1]); want = turn * (old[:, 0] - 0.5); un = np.where((np.abs(ang) > 1.9) & (ang * want < 0) & (np.abs(want) > 0.03), ang + 2 * np.pi * np.sign(want), ang)
    ls = np.arange(l.min() - 0.004, l.max() + 0.008, 0.004); a, G = L.polar_grid(ang[out], r[out], l[out], ls, sig=(6.0, 6.0)); A = L.arc_table(a, G); un, lift = L.settle(un, r, l, ls, a, G, L.arm_aim); l = l + np.clip(lift, -0.02, 0.02) * np.clip(np.cos(un), 0, 1) * abs(up[0])      # a fold must not bend a row, seen from the side
    w = (un + np.pi) % (2 * np.pi) - np.pi
    full = A[:, -1] - A[:, 0]; s = RegularGridInterpolator((ls, a), A, bounds_error=False, fill_value=None)(np.c_[np.clip(l, ls[0], ls[-1]), np.clip(w, -np.pi, np.pi)]) + np.interp(l, ls, full) * np.round((un - w) / (2 * np.pi))
    cuff = L.hem_line(ang[out], l[out]); base = l[out].min(); top = np.quantile(l[out], 0.9995); v = 1 - L.follow(l - base, cuff(w) - base, 0.06) / (top - base)
    half, _, _ = L.pattern_rows(path); rw = np.linspace(0, 1, len(half)); pr = int(np.argmax(half)); half = half.copy(); half[:pr] = half[pr]; last = int(len(half) * 0.95); half[last:] = half[last]; half = gaussian_filter1d(half, len(half) * 0.03, mode="nearest")
    lim = np.quantile(l[out & (np.abs(ang) > 2.9)], 0.95); circ = gaussian_filter1d(np.where(ls > lim, np.interp(lim, ls, full), full), 5, mode="nearest")
    print(f"   sleeve {'left' if side > 0 else 'right'}: rows lean {np.degrees(np.arctan2(abs(up[0]), up[1])):.0f} deg, length {top - base:.3f} m, round {circ[0]:.3f} to {circ[-1]:.3f} m, armpit row {1 - (lim - base) / (top - base):.3f} (pattern {rw[pr]:.3f}), cuff uneven by {np.ptp(cuff(np.linspace(-3.1, 3.1, 60))) * 1e3:.1f} mm")
    w = np.interp(v, rw, half); h = np.interp(l, ls, circ) / 2; t = np.abs(s) / h; k = np.clip(h / ((top - base) * 1533 / 866) / w, 0.7, 1.25)      # logos keep their shape, as on the body
    return np.c_[0.5 + turn * np.sign(s) * w * np.where(t < 1, k * t + (1 - k) * t ** 3, 1 + (3 - 2 * k) * (t - 1)), v]


def neck_lip(parts, reach=0.0025):
    """The thin lip of cloth under the back of the collar shows as a strip of shirt colour above the join (polo) or inside
    the neck (V-neck): its underside and flat top belong to the collar."""
    p, q = parts["back_body"], parts["collar"]; T = p[1][p[4]]; c = T.mean(1); n = np.cross(T[:, 1] - T[:, 0], T[:, 2] - T[:, 0]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-15
    near = p[2][p[4]].all(1) & (np.abs(c[:, 0]) < 0.08) & (c[:, 1] > 0.69); b = np.round(c[:, 0] / 0.004).astype(int); go = np.zeros(len(c), bool)
    for i in np.unique(b[near]):
        k = near & (np.abs(b - i) <= 1); under = k & (n[:, 1] < -0.3); low = c[under, 1].min() if under.any() else np.inf; go |= near & (b == i) & (c[:, 1] > c[k, 1].max() - reach * 1.4) & ((n[:, 1] < 0.1) | (n[:, 1] > 0.85) | (c[:, 1] > low + 0.0004))
    v = p[4][go].ravel(); L.add_faces(q, p[1][v], p[6][v], False); p[4] = p[4][~go]; print(f"   neck lip: {int(go.sum())} faces given to the collar")


def main(src, preset, dst, lip=""):
    j, b = glb.read(src); parts = {}
    for m in j["meshes"]:
        a = m["primitives"][0]["attributes"]; g = lambda k: glb.accessor(j, b, a[k]).astype(np.float64)
        parts[m["name"]] = [None, g("POSITION"), g("_INSIDE") < 0.5 if "_INSIDE" in a else None, g("TEXCOORD_0"), glb.accessor(j, b, m["primitives"][0]["indices"]).reshape(-1, 3).astype(int), None, g("NORMAL"), g("_INSIDE") if "_INSIDE" in a else None]
    held = {}
    if "buttons" in parts:           # a collar laid on by ../polo/open_collar.py is finished: only the shirt's own seams are treated
        held = {n: parts[n] for n in ("collar", "buttons")}; del parts["buttons"]; far = np.array([[9., 9, 9], [9.1, 9, 9], [9, 9.1, 9]]); parts["collar"] = [None, far, np.ones(3, bool), np.zeros((3, 2)), np.array([[0, 1, 2]]), None, np.tile([0., 0, 1], (3, 1)), np.zeros(3)]
    while L.close_cracks(parts) > 0: pass
    L.return_strays(parts); L.fill_pinholes(parts); L.return_strays(parts); L.smooth_seams(parts); new = {}
    if lip: L.fill_pinholes(parts, 40)
    for n, p in held.items(): p[2], p[7] = np.ones(len(p[1]), bool), np.zeros(len(p[1])); parts[n] = p
    if lip: neck_lip(parts)
    f, k = parts["front_body"], parts["back_body"]; sf, sk = seam_points(f, k); W = 1797 / 2440; ridge = shoulder_depth(f, k)
    round_ = lambda P: np.arctan2(P[:, 0], P[:, 2]); O = np.r_[f[1][f[2]], k[1][k[2]]]; hem = L.hem_line(round_(O), O[:, 1]); low = min(f[1][f[2], 1].min(), k[1][k[2], 1].min())
    y = np.r_[f[1][f[2], 1], k[1][k[2], 1]] - low; v = np.r_[f[3][f[2], 1], k[3][k[2], 1]]; q = (y > 0.15) & (y < 0.5); torso = ((y[q] ** 2).sum()) / ((1 - v[q]) * y[q]).sum(); top = np.quantile(O[:, 1], 0.9995) - low
    print(f"   body: hem {low:.3f}, {torso:.3f} m for the whole pattern, top {top:.3f} m")
    uf, yf = body(f[1], f[2], 1, sf, torso * W, ridge); uk, yk = body(k[1], k[2], -1, sk, torso * W, ridge); top = np.quantile(np.r_[yf[f[2]], yk[k[2]]], 0.9995) - low
    for n, p, u, y in (("front_body", f, uf, yf), ("back_body", k, uk, yk)): new[n] = np.c_[u, rows(L.follow(y - low, hem(round_(p[1])) - low, REACH), torso, top)]
    for n in ("left_sleeve", "right_sleeve"): new[n] = sleeve(parts[n], f"{preset}/{n}.png")
    for n, uv in new.items():
        o = parts[n][2]; print(f"   {n}: u {uv[o, 0].min():.3f} {uv[o, 0].max():.3f}  v {uv[o, 1].min():.3f} {uv[o, 1].max():.3f}  moved from the old map: median {np.median(np.abs(uv - parts[n][3])[o], axis=0).round(3)}"); assert np.isfinite(uv).all()
        parts[n][3] = np.clip(uv, 0.002, 0.998)     # the outermost canvas pixels are half empty
    out = []
    for m in j["meshes"]:
        p = parts[m["name"]]; used, idx = np.unique(p[4], return_inverse=True); pick = lambda x: None if x is None else x[used]
        out.append(dict(name=m["name"], pos=pick(p[1]), nrm=pick(p[6]), uv=pick(p[3]), idx=idx.reshape(-1, 3), inside=pick(p[7]), material=m["primitives"][0]["material"]))
    glb.write(dst, out, j["materials"], extras=j.get("extras"))


if __name__ == "__main__":
    main(*sys.argv[1:5])
