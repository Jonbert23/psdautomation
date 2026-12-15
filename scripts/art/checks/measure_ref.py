"""Measured reconstruction helper (see memory: measured-reconstruction).

  measure_ref.py analyse <image> <out_dir> [k]      colours, symmetry, texture repeat
  measure_ref.py shapes  <image> <out_dir> <spec.json>   outlines per colour, in panel units (x 0-100, y 0-125)

spec.json: {"crop": [x0,y0,x1,y1] or null, "mirror": true, "layers": [{"name": "white", "rgb": [r,g,b], "tol": 40,
           "min_area": 2.0, "close": 1}], "ignore": [[x0,y0,x1,y1] in panel units]}
Outlines are the measured region edges, smoothed between sharp corners (corners stay sharp), with holes kept.
"""
import json, sys
import numpy as np, cv2
from skimage.measure import find_contours

S = 4  # samples per panel unit


def load(path, crop):
    a = cv2.imread(path)
    if crop:
        x0, y0, x1, y1 = crop
        a = a[y0:y1, x0:x1]
    return cv2.resize(a, (100 * S, 125 * S), interpolation=cv2.INTER_AREA)


def analyse(path, out, k=6, crop=None):
    P = load(path, crop)
    cv2.imwrite(f"{out}/panel.png", P)
    Z = P.reshape(-1, 3).astype(np.float32)
    _, lab, cen = cv2.kmeans(Z, k, None, (cv2.TERM_CRITERIA_EPS + cv2.TERM_CRITERIA_MAX_ITER, 60, 0.2), 4, cv2.KMEANS_PP_CENTERS)
    cnt = np.bincount(lab.ravel(), minlength=k)
    res = {"colours": []}
    for i in np.argsort(-cnt):
        r, g, b = cen[i][::-1].astype(int)
        res["colours"].append({"hex": f"#{r:02x}{g:02x}{b:02x}", "rgb": [int(r), int(g), int(b)], "share": round(float(cnt[i] / len(Z)), 3)})
    L = lab.reshape(P.shape[:2])
    res["mirror_match"] = round(float((L[:, :200] == L[:, 200:][:, ::-1]).mean()), 3)
    json.dump(res, open(f"{out}/analysis.json", "w"), indent=1)
    print(json.dumps(res, indent=1))


from scipy.interpolate import splprep, splev
from skimage.morphology import skeletonize


def _resample(C, step):
    d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(C, axis=0), axis=1))]
    if d[-1] < 1e-6:
        return C[:1]
    t = np.linspace(0, d[-1], max(2, int(d[-1] / step) + 1))
    return np.stack([np.interp(t, d, C[:, 0]), np.interp(t, d, C[:, 1])], 1)


def _corners(R, span=1.5, thr=48):
    """Real corners only: the turn between chords `span` units long on each side, local maxima above thr degrees."""
    n = len(R)
    k = max(2, int(span / 0.25))
    v1 = R - np.roll(R, k, 0)
    v2 = np.roll(R, -k, 0) - R
    cos = np.sum(v1 * v2, 1) / (np.linalg.norm(v1, axis=1) * np.linalg.norm(v2, axis=1) + 1e-9)
    ang = np.degrees(np.arccos(np.clip(cos, -1, 1)))
    return [i for i in range(n) if ang[i] > thr and ang[i] >= ang[[(i + j) % n for j in range(-k, k + 1)]].max()]


def _fit_run(seg, tol=0.12):
    """A run between corners: a straight line if it is one (within 0.3), else a smoothing spline."""
    a, b = seg[0], seg[-1]
    ab = b - a
    L = np.linalg.norm(ab)
    if L > 1e-6:
        dev = np.abs(ab[0] * (seg[:, 1] - a[1]) - ab[1] * (seg[:, 0] - a[0])) / L
        if dev.max() < 0.3:
            return np.array([a, b])
    if len(seg) < 6:
        return seg
    try:
        tck, _ = splprep([seg[:, 0], seg[:, 1]], s=len(seg) * tol * tol, k=3)
        u = np.linspace(0, 1, max(4, int(np.sum(np.linalg.norm(np.diff(seg, axis=0), axis=1)) / 0.4)))
        x, y = splev(u, tck)
        out = np.stack([x, y], 1)
        out[0], out[-1] = a, b  # ends pinned to the corners
        return out
    except Exception:
        return seg


def smooth_ring(C, step=0.4):
    """A closed contour as clean geometry: true corners kept sharp, straight runs straight, curves smooth."""
    C = np.asarray(C, float)
    R = _resample(np.vstack([C, C[:1]]), 0.25)[:-1]
    if len(R) < 8:
        return None
    cs = _corners(R)
    if not cs:
        R2 = np.vstack([R, R[:3]])
        try:
            tck, _ = splprep([R2[:, 0], R2[:, 1]], s=len(R2) * 0.12 ** 2, per=1)
            x, y = splev(np.linspace(0, 1, max(12, int(len(R) * 0.25 / step)), endpoint=False), tck)
            return np.round(np.stack([x, y], 1), 2)
        except Exception:
            return np.round(R[::2], 2)
    out = []
    for j, c0 in enumerate(cs):
        c1 = cs[(j + 1) % len(cs)]
        seg = R[c0:c1 + 1] if c1 > c0 else np.vstack([R[c0:], R[:c1 + 1]])
        run = _fit_run(seg)
        out += list(run[:-1])
    return np.round(np.array(out), 2)


def rings(mask):
    """Outer and hole contours (panel units) of a binary mask, traced at its anti-aliased mid-edge."""
    m = cv2.GaussianBlur(mask.astype(np.float32), (0, 0), 1.0)
    m = np.pad(m, 2)
    res = []
    for c in find_contours(m, 0.5):
        c = c[:, ::-1] - 2
        area = 0.5 * np.sum(c[:-1, 0] * c[1:, 1] - c[1:, 0] * c[:-1, 1])
        res.append((c / S, area))
    return res


def stroke_of(comp):
    """If a region is a line of even width, its smooth centre line(s) and that width; else None."""
    dist = cv2.distanceTransform(comp.astype(np.uint8), cv2.DIST_L2, 5)
    sk = skeletonize(comp)
    if sk.sum() < 6 * S:
        return None
    w = 2 * dist[sk] / S
    mw = float(np.median(w))
    if mw > 2.2 or (sk.sum() / S) < 5 * mw or np.std(w) / mw > 0.4:
        return None
    # split the skeleton into branches at junctions, each walked end to end
    nb = cv2.filter2D(sk.astype(np.uint8), -1, np.ones((3, 3))) * sk
    br = sk & (nb <= 3)
    nj, jl, _, jc = cv2.connectedComponentsWithStats((sk & (nb > 3)).astype(np.uint8))
    joints = [np.array(c, float) / S for c in jc[1:]]  # junction centres (x, y)
    n, lab = cv2.connectedComponents(br.astype(np.uint8), connectivity=8)
    lines = []
    for i in range(1, n):
        ys, xs = np.where(lab == i)
        if len(ys) < 2 * S:
            continue
        pts = set(zip(ys, xs))
        deg = {p: sum((p[0] + dy, p[1] + dx) in pts for dy in (-1, 0, 1) for dx in (-1, 0, 1)) - 1 for p in pts}
        start = next((p for p in pts if deg[p] <= 1), next(iter(pts)))
        path, seen = [start], {start}
        while True:
            c = path[-1]
            nx = [(c[0] + dy, c[1] + dx) for dy in (-1, 0, 1) for dx in (-1, 0, 1) if (c[0] + dy, c[1] + dx) in pts and (c[0] + dy, c[1] + dx) not in seen]
            if not nx:
                break
            path.append(nx[0]); seen.add(nx[0])
        P = np.array(path, float)[:, ::-1] / S
        # extend each end to the region's tip (the skeleton stops half a width short)
        # a branch that stops at a junction runs on to the junction's exact centre
        for end in (0, -1):
            if joints:
                j = min(joints, key=lambda q: np.hypot(*(q - P[end])))
                if np.hypot(*(j - P[end])) < 1.5 * mw + 0.5:
                    P = np.vstack([j, P]) if end == 0 else np.vstack([P, j])
        P = _resample(P, 0.25)
        run = _fit_run(P, tol=0.15)
        lines.append(np.round(run, 2).tolist())
    return {"w": round(mw, 2), "lines": lines, "joints": [np.round(j, 2).tolist() for j in joints]} if lines else None


def shapes(path, out, spec_path):
    spec = json.load(open(spec_path))
    P = load(path, spec.get("crop")).astype(int)
    ign = np.zeros(P.shape[:2], bool)
    for x0, y0, x1, y1 in spec.get("ignore", []):
        ign[int(y0 * S):int(y1 * S), int(x0 * S):int(x1 * S)] = True
    result = {}
    for lay in spec["layers"]:
        d = np.abs(P[..., ::-1] - np.array(lay["rgb"])).max(2)
        m = (d < lay.get("tol", 40)) & ~ign
        for x0, y0, x1, y1 in lay.get("fill", []):  # areas known to be this colour (under a UI overlay)
            m[int(y0 * S):int(y1 * S), int(x0 * S):int(x1 * S)] = True
        k = lay.get("close", 1)
        if k:
            m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((3, 3), np.uint8))
            m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((2 * k + 1, 2 * k + 1), np.uint8)).astype(bool)
        if spec.get("mirror"):
            m[:, int(50.6 * S):] = False
        n, labels, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8))
        polys = []
        for i in range(1, n):
            if st[i, 4] / S / S < lay.get("min_area", 2.0):
                continue
            comp = labels == i
            st_ = stroke_of(comp) if lay.get("strokes", True) else None
            if st_:
                for ln in st_["lines"]:
                    polys.append({"stroke": True, "w": st_["w"], "pts": ln})
                for j in st_["joints"]:
                    polys.append({"joint": True, "w": st_["w"], "pts": [j]})
                continue
            for c, area in rings(comp):
                if abs(area) / S / S < lay.get("min_area", 2.0) * 0.5:
                    continue
                sm = smooth_ring(c)
                if sm is not None and len(sm) >= 3:
                    polys.append({"hole": bool(area < 0), "pts": sm.tolist()})
        result[lay["name"]] = polys
        print(lay["name"], "regions:", sum(1 for p in polys if not p.get("hole") and not p.get("stroke")), "holes:", sum(1 for p in polys if p.get("hole")), "even-width lines:", sum(1 for p in polys if p.get("stroke")), "points:", sum(len(p["pts"]) for p in polys))
    json.dump(result, open(f"{out}/shapes.json", "w"))


def texture(path, out, box, crop=None):
    P = load(path, crop).astype(float).mean(2)
    x0, y0, x1, y1 = [int(v * S) for v in box]
    blk = P[y0:y1, x0:x1]
    blk = blk - blk.mean()
    F = np.fft.fft2(blk)
    ac = np.real(np.fft.ifft2(F * np.conj(F)))
    ac /= ac[0, 0]
    ac[:2 * S, :2 * S] = 0
    ac[-2 * S:, :2 * S] = 0
    ac[:2 * S, -2 * S:] = 0
    h, w = ac.shape
    a2 = ac[:h // 2, :w // 2]
    iy, ix = np.unravel_index(np.argmax(a2), a2.shape)
    hx = ac[0, :w // 2]
    hy = ac[:h // 2, 0]
    px = int(np.argmax(hx))
    py = int(np.argmax(hy))
    print(json.dumps({"x_repeat": px / S, "x_corr": round(float(hx[px]), 2), "y_repeat": py / S, "y_corr": round(float(hy[py]), 2), "diag": [ix / S, iy / S, round(float(a2[iy, ix]), 2)]}))


if __name__ == "__main__":
    cmd = sys.argv[1]
    if cmd == "analyse":
        analyse(sys.argv[2], sys.argv[3], int(sys.argv[4]) if len(sys.argv) > 4 else 6, json.loads(sys.argv[5]) if len(sys.argv) > 5 else None)
    elif cmd == "shapes":
        shapes(sys.argv[2], sys.argv[3], sys.argv[4])
    elif cmd == "texture":
        texture(sys.argv[2], sys.argv[3], json.loads(sys.argv[4]), json.loads(sys.argv[5]) if len(sys.argv) > 5 else None)
