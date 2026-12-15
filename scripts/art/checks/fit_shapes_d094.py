"""Measure a reference's flat-colour shapes as clean geometry (the method of designs 203/204).

  fit_shapes.py <image> <spec.json> <out.json> [debug.png]

For every region of a colour (left half when the design is mirrored), on the reference's own pixels:
  1. sub-pixel boundary from a soft colour-membership field, resampled every 0.5 px (no smoothing);
  2. corners where the edge turns by more than CORNER degrees over +-3 px (one per peak, no leftovers);
  3. each side between corners is a straight line when it is straight within LINE_TOL px; otherwise the better
     of "one cubic Bezier" and "two straight lines meeting at a corner" (judged by max distance to the edge),
     repeated until every piece fits within LINE_TOL / CURVE_TOL;
  4. line-line corners are moved to where the two fitted lines meet, so every point is exactly sharp; a needle tip
     (or a side hidden under a logo mask, which is dropped) may run on to its true point, never past 14 px.
Output per region, in panel units (x 0-100, y 0-125): segments ["L", p0, p1, err] or ["C", p0, c1, c2, p1, err].
The art is drawn from these numbers; nothing of the reference's pixels goes into it.
"""
import json, sys
import numpy as np, cv2
from skimage.measure import find_contours

UP = 4
CORNER, LINE_TOL, CURVE_TOL, REACH = 28.0, 0.6, 0.6, 14.0
ORGANIC = False


def _load(path, spec_path):
    global img, spec, H, W, sx, sy, HSV, CORNER, CURVE_TOL, ORGANIC
    img = cv2.imread(path).astype(np.float32)
    spec = json.load(open(spec_path))
    H, W = img.shape[:2]
    sx, sy = 100.0 / W, 125.0 / H
    HSV = cv2.cvtColor(img.astype(np.uint8), cv2.COLOR_BGR2HSV).astype(np.float32)
    ORGANIC = bool(spec.get("organic", False))
    CORNER = float(spec.get("corner", CORNER))
    CURVE_TOL = float(spec.get("curve_tol", CURVE_TOL))


def membership(lay):
    h, s, v = HSV[..., 0], HSV[..., 1], HSV[..., 2]
    if lay.get("kind") == "white":
        m = np.clip((v - 140) / 50, 0, 1) * np.clip((75 - s) / 40, 0, 1)
    elif lay.get("kind") == "orange":
        m = np.clip((s - 70) / 70, 0, 1) * np.clip((v - 90) / 60, 0, 1) * (h < 30)
    elif lay.get("kind") == "nearest":
        # nearest of the design's flat colours (Lab): 1 where this colour wins clearly, ramping across the edge
        lab = cv2.cvtColor(img.astype(np.uint8), cv2.COLOR_BGR2LAB).astype(np.float32)
        pal = [cv2.cvtColor(np.uint8([[[int(h[5:7], 16), int(h[3:5], 16), int(h[1:3], 16)]]]), cv2.COLOR_BGR2LAB)[0, 0].astype(np.float32) for h in spec["palette"]]
        D = np.stack([np.sqrt(((lab - p) ** 2).sum(2)) for p in pal])
        idx = lay["indices"] if "indices" in lay else [lay["index"]]  # several palette colours as one layer
        me = np.min(D[idx], 0)
        other = np.min(np.delete(D, idx, 0), 0)
        m = np.clip((other - me) / lay.get("ramp", 20) + 0.5, 0, 1)
    elif lay.get("kind") == "npy":  # design 94: a membership field computed beforehand (prep.py)
        m = np.load(lay["path"]).astype(np.float32)
    else:
        c = np.array(lay["rgb"][::-1], np.float32)
        m = np.clip((lay["tol"] - np.sqrt(((img - c) ** 2).sum(2))) / (lay["tol"] * 0.5), 0, 1)
    if "away_from" in lay:  # hairlines only: drop this colour within `away_px` of another layer's colour
        me_o = np.min(D[lay["away_from"]], 0) if lay.get("kind") == "nearest" else None
        near = (me_o < np.min(np.delete(D, lay["away_from"], 0), 0)).astype(np.uint8)
        r = int(lay.get("away_px", 2))
        near = cv2.dilate(near, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * r + 1, 2 * r + 1)))
        m = m * (1 - near)
    for x0, y0, x1, y1 in spec.get("inpaint", []):  # lettering over shapes: continue each column through it
        x0, y0, x1, y1 = int(x0), int(y0), int(x1), int(y1)
        m[y0:y1, x0:x1] = np.minimum(m[y0 - 1, x0:x1], m[min(y1, H - 1), x0:x1])[None, :]
    for x0, y0, x1, y1 in lay.get("zero", []):  # areas this colour never covers (pattern lines of the same colour)
        m[int(y0):int(y1), int(x0):int(x1)] = 0
    if lay.get("close"):  # swallow thin watermark text inside a flat area (kernel well under any real shape)
        k = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (lay["close"], lay["close"]))
        m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, k)
    if lay.get("thin_only"):  # only the hairlines and thin tails: what a few-px opening removes
        b = (m > 0.5).astype(np.uint8)
        k_ = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (lay["thin_only"], lay["thin_only"]))
        thick = cv2.dilate(cv2.morphologyEx(b, cv2.MORPH_OPEN, k_), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (3, 3)))
        m = m * (1 - thick)
    blur = lay.get("blur", spec.get("blur"))
    if blur:  # pixel-step noise on flowing edges: average it out before the edge is found
        m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), float(blur))
    masks = lay.get("ignore", []) + spec.get("ignore", [])
    for x0, y0, x1, y1 in masks:
        m[int(y0):int(y1), int(x0):int(x1)] = 0
    if spec.get("mirror"):
        m[:, int(W / 2) + 2:] = 0
    return m, masks


def resample(C, step=0.5):
    C = np.vstack([C, C[:1]])
    d = np.r_[0, np.cumsum(np.hypot(*np.diff(C, axis=0).T))]
    t = np.arange(0, d[-1], step)
    return np.stack([np.interp(t, d, C[:, 0]), np.interp(t, d, C[:, 1])], 1)


def line_fit(P):
    c = P.mean(0)
    _, _, vt = np.linalg.svd(P - c)
    d = vt[0]
    n = np.array([-d[1], d[0]])
    return c, d, float(np.abs((P - c) @ n).max())


def bez_eval(b, t):
    t = np.asarray(t)[:, None]
    return (1 - t) ** 3 * b[0] + 3 * (1 - t) ** 2 * t * b[1] + 3 * (1 - t) * t ** 2 * b[2] + t ** 3 * b[3]


def bez_fit(P):
    p0, p3 = P[0], P[-1]
    t = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]
    t /= t[-1]
    tt = np.linspace(0, 1, 300)
    for _ in range(5):
        b1, b2 = 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2
        R = P - np.outer((1 - t) ** 3, p0) - np.outer(t ** 3, p3)
        A = np.array([[b1 @ b1, b1 @ b2], [b1 @ b2, b2 @ b2]])
        c1, c2 = np.linalg.solve(A + 1e-9 * np.eye(2), np.array([b1 @ R, b2 @ R]))
        Q = bez_eval([p0, c1, c2, p3], tt)
        t = tt[np.argmin(((P[:, None] - Q[None]) ** 2).sum(2), 1)]
        t[0], t[-1] = 0, 1
    b = [p0, c1, c2, p3]
    return b, float(np.sqrt(((P[:, None] - bez_eval(b, tt)[None]) ** 2).sum(2)).min(1).max())


def two_lines(P):
    """Best split of P into two straight lines: (index, max error)."""
    best = (None, 1e9)
    for m in range(4, len(P) - 4, max(1, len(P) // 60)):
        e = max(line_fit(P[:m + 1])[2], line_fit(P[m:])[2])
        if e < best[1]:
            best = (m, e)
    return best


def pieces(P):
    """Fit one side: a list of ("L", P) and ("C", bezier, P) pieces within tolerance."""
    c, d, e = line_fit(P)
    if ORGANIC and len(P) >= 10:  # flowing art: one smooth curve per stretch, halved until it fits; no facets
        b, eb = bez_fit(P)
        if eb <= CURVE_TOL or len(P) < 24:
            return [("C", b, P, eb)]
        k = len(P) // 2
        return pieces(P[:k + 1]) + pieces(P[k:])
    if e <= LINE_TOL or len(P) < 10:
        return [("L", P, e)]
    b, eb = bez_fit(P)
    m, el = two_lines(P)
    if el < eb and m is not None:
        return pieces(P[:m + 1]) + pieces(P[m:])
    if eb <= CURVE_TOL:
        return [("C", b, P, eb)]
    k = m if m is not None else len(P) // 2
    return pieces(P[:k + 1]) + pieces(P[k:])


def corners(C, span=6):
    """Indices where the edge turns by more than CORNER degrees over +-span samples (peaks only)."""
    n = len(C)
    a = C[(np.arange(n) - span) % n]
    b = C[(np.arange(n) + span) % n]
    u, v = C - a, b - C
    ang = np.degrees(np.abs(np.arctan2(u[:, 0] * v[:, 1] - u[:, 1] * v[:, 0], (u * v).sum(1))))
    idx = []
    for i in range(n):
        w = ang[[(i + j) % n for j in range(-span, span + 1)]]
        if ang[i] > CORNER and ang[i] == w.max() and not any((i - j) % n < span for j in idx[-1:]):
            idx.append(i)
    return idx, ang


def intersect(c1, d1, c2, d2):
    A = np.array([d1, -d2]).T
    if abs(np.linalg.det(A)) < 1e-6:
        return None
    s = np.linalg.solve(A, c2 - c1)
    return c1 + s[0] * d1


def on_mask(P, masks):
    for x0, y0, x1, y1 in masks:
        near = (np.minimum(np.abs(P[:, 0] - x0), np.abs(P[:, 0] - x1)) < 1.6) | (np.minimum(np.abs(P[:, 1] - y0), np.abs(P[:, 1] - y1)) < 1.6)
        inside = (P[:, 0] > x0 - 1.6) & (P[:, 0] < x1 + 1.6) & (P[:, 1] > y0 - 1.6) & (P[:, 1] < y1 + 1.6)
        if np.mean(near & inside) > 0.9:
            return True
    return False


def fit_region(C, masks):
    C = resample(C)
    idx, ang = corners(C)
    if len(idx) < 2:
        idx = [0, len(C) // 3, 2 * len(C) // 3]
    n = len(C)
    sides = []
    for j, a in enumerate(idx):
        b = idx[(j + 1) % len(idx)]
        sides.append(np.vstack([C[a:], C[:b + 1]]) if b <= a else C[a:b + 1])
    # sides hidden under a mask are dropped: their neighbours run on to their own point
    hidden = [on_mask(s, masks) for s in sides]
    segs = []
    for s, hid in zip(sides, hidden):
        if hid:
            segs.append(("M", s, 0.0))
        else:
            segs.extend(pieces(s))
    # a side under 2 px between two straight sides is a blunted corner (JPEG blur): drop it, the two sides meet
    changed = True
    while changed and len(segs) > 3:
        changed = False
        for j in range(len(segs)):
            A, S, B = segs[j - 1], segs[j], segs[(j + 1) % len(segs)]
            P = S[1] if S[0] != "C" else S[2]
            if S[0] == "L" and A[0] == "L" and B[0] == "L" and np.linalg.norm(P[-1] - P[0]) < 4.5:
                ca, da, _ = line_fit(A[1]); cb, db, _ = line_fit(B[1])
                q = intersect(ca, da, cb, db)
                cosang = abs(float(da @ db))
                limit = REACH if cosang > 0.9 else 4.0  # a needle (sides within ~25 deg) runs on to its point
                if q is not None and np.linalg.norm(q - P.mean(0)) < limit:
                    segs[j - 1] = ("L", np.vstack([A[1], q]), A[2])
                    segs[(j + 1) % len(segs)] = ("L", np.vstack([q, B[1]]), B[2])
                    del segs[j]
                    changed = True
                    break
    # corners: where neighbouring straight sides meet
    out = []
    m = len(segs)
    pts = []
    for j in range(m):
        A, B = segs[j - 1], segs[j]
        p = B[1][0] if B[0] != "C" else B[2][0]
        if A[0] == "L" and B[0] == "L":
            ca, da, _ = line_fit(A[1]); cb, db, _ = line_fit(B[1])
            if abs(float(da @ db)) > 0.9 and len(A[1]) > 20 and len(B[1]) > 20:
                # a needle: its last few px fade into the background and bend in, so the sides are fitted without
                # the 4 px next to the tip and run on to where they meet
                ca, da, _ = line_fit(A[1][:-8]); cb, db, _ = line_fit(B[1][8:])
            q = intersect(ca, da, cb, db)
            if q is not None and np.linalg.norm(q - p) < REACH:
                p = q
        elif A[0] == "M" or B[0] == "M":
            pass
        pts.append(p)
    # a masked side: replace it with the meeting point of the sides around it
    final = []
    for j in range(m):
        s = segs[j]
        p0, p1 = pts[j], pts[(j + 1) % m]
        if s[0] == "M":
            A, B = segs[j - 1], segs[(j + 1) % m]
            if A[0] == "L" and B[0] == "L":
                ca, da, _ = line_fit(A[1]); cb, db, _ = line_fit(B[1])
                q = intersect(ca, da, cb, db)
                if q is not None and np.linalg.norm(q - (p0 + p1) / 2) < 60:
                    pts[j] = q; pts[(j + 1) % m] = q
                    continue
            final.append(["L", p0, p1, 0.0])
            continue
        final.append([s[0], j])
    res = []
    for f in final:
        if f[0] == "L" and len(f) == 4:
            res.append(f)
            continue
        j = f[1]
        s = segs[j]
        p0, p1 = pts[j], pts[(j + 1) % m]
        if np.linalg.norm(p1 - p0) < 1e-6:
            continue
        if s[0] == "L":
            res.append(["L", p0, p1, s[2]])
        else:
            b, e = bez_fit(np.vstack([p0, s[2][1:-1], p1]))
            res.append(["C", b[0], b[1], b[2], b[3], e])
    # smooth joints between pieces of one curved side (no corner there): one shared tangent
    for j in range(len(res)):
        A, B = res[j - 1], res[j]
        if A[0] != "C" and B[0] != "C":
            continue
        ti = np.array(A[2]) - np.array(A[1]) if A[0] == "L" else np.array(A[4]) - np.array(A[3])
        to = np.array(B[2]) - np.array(B[1])
        ti, to = ti / (np.linalg.norm(ti) + 1e-9), to / (np.linalg.norm(to) + 1e-9)
        if np.degrees(np.arccos(np.clip(ti @ to, -1, 1))) > 12:
            continue
        p = np.array(B[1])
        t = ti if A[0] == "L" else (to if B[0] == "L" else (ti + to) / np.linalg.norm(ti + to))
        if A[0] == "C":
            A[3] = p - t * np.linalg.norm(p - np.array(A[3]))
        if B[0] == "C":
            B[2] = p + t * np.linalg.norm(np.array(B[2]) - p)
    return res


def to_panel(p):
    return [round((float(p[0]) + 0.5) * sx, 3), round((float(p[1]) + 0.5) * sy, 3)]  # d094: pixel centres


def main():
    _load(sys.argv[1], sys.argv[2])
    result, debug = {}, img.copy()
    for lay in spec["layers"]:
        m, masks = membership(lay)
        big = np.pad(np.pad(cv2.resize(m, (W * UP, H * UP), interpolation=cv2.INTER_CUBIC), 12, mode="edge"), 2)  # d094: shapes run 3 px past the frame
        regs = []
        for c in find_contours(big, 0.5):
            C = (c[:, ::-1] - 14 + 0.5) / UP - 0.5
            if np.allclose(C[0], C[-1]):
                C = C[:-1]
            a = 0.5 * np.sum(C[:, 0] * np.roll(C[:, 1], -1) - np.roll(C[:, 0], -1) * C[:, 1])
            if abs(a) < lay.get("min_area_px", 12):
                continue
            sm = lay.get("smooth_px", spec.get("smooth_px"))
            if sm and ORGANIC:
                # flowing art: average the edge along its own length (sigma in reference px), so pixel-step noise
                # cannot become bumps; the edge stays where it is on average
                from scipy.ndimage import gaussian_filter1d
                C = resample(C, 0.5)
                Cs = np.c_[gaussian_filter1d(C[:, 0], sm / 0.5, mode="wrap"), gaussian_filter1d(C[:, 1], sm / 0.5, mode="wrap")]
                if spec.get("edge_smooth"):  # a border strip rebuilt from its neighbours: smooth it harder
                    xl, s2 = spec["edge_smooth"]
                    Ch = np.c_[gaussian_filter1d(C[:, 0], s2 / 0.5, mode="wrap"), gaussian_filter1d(C[:, 1], s2 / 0.5, mode="wrap")]
                    wgt = gaussian_filter1d(np.clip((xl + 4 - C[:, 0]) / 8, 0, 1), s2 / 0.5, mode="wrap")[:, None]
                    Cs = Cs * (1 - wgt) + Ch * wgt
                C = Cs
                hv = lay.get("heavy_px", spec.get("heavy_px"))
                if hv:
                    # d094: a low-resolution reference (376 px): its JPEG edges ripple, so long edges are averaged
                    # much harder (sigma hv px along the edge), but the needle tips and sharp corners (turning more
                    # than 70 degrees over +-3 px) keep the light smoothing, fading in over ~2 hv px around them
                    fr = np.minimum.reduce([C[:, 0] + 0.5, W - 0.5 - C[:, 0], C[:, 1] + 0.5, H - 0.5 - C[:, 1]])
                    ins = fr > 8.0  # clear of the light smoothing round the frame turn
                    if ins.all():
                        Ch = np.c_[gaussian_filter1d(C[:, 0], hv / 0.5, mode="wrap"), gaussian_filter1d(C[:, 1], hv / 0.5, mode="wrap")]
                    else:
                        # an edge that runs off the panel: each stretch inside the frame is averaged on its own, its
                        # ends continued by point reflection (same line and tangent), so the frame never bends it
                        Ch = C.copy()
                        n_ = len(C)
                        k0 = int(np.argmin(ins))  # start the scan at an outside point
                        order = (np.arange(n_) + k0) % n_
                        runs, cur = [], []
                        for i_ in order:
                            if ins[i_]:
                                cur.append(i_)
                            elif cur:
                                runs.append(cur)
                                cur = []
                        if cur:
                            runs.append(cur)
                        ext = int(3 * hv / 0.5)  # samples of continuation at each end
                        for r_ in runs:
                            R = C[r_]
                            if len(R) < 4:
                                continue
                            e = min(ext, len(R) - 1)
                            A = 2 * R[0] - R[1:e + 1][::-1]
                            B = 2 * R[-1] - R[-e - 1:-1][::-1]
                            X = np.vstack([A, R, B])
                            Xs = np.c_[gaussian_filter1d(X[:, 0], hv / 0.5, mode="nearest"), gaussian_filter1d(X[:, 1], hv / 0.5, mode="nearest")]
                            Ch[r_] = Xs[e:e + len(R)]
                            # the last px up to and past the frame follow the run's own continuation (each outside
                            # stretch is shared by the runs at its two ends, half each), so the edge crosses the frame
                            # straight and any turn happens well outside, where it is clipped away
                            gb, ga = 0, 0
                            while gb < n_ and not ins[(r_[0] - gb - 1) % n_]:
                                gb += 1
                            while ga < n_ and not ins[(r_[-1] + ga + 1) % n_]:
                                ga += 1
                            for j in range(1, e + 1):
                                if j <= gb // 2:
                                    Ch[(r_[0] - j) % n_] = Xs[e - j]
                                if j <= ga // 2:
                                    Ch[(r_[-1] + j) % n_] = Xs[e + len(R) - 1 + j]
                    d1 = np.roll(C, -6, 0) - C
                    d0 = C - np.roll(C, 6, 0)
                    ang = np.degrees(np.abs(np.arctan2(d0[:, 0] * d1[:, 1] - d0[:, 1] * d1[:, 0], (d0 * d1).sum(1))))
                    tips = np.nonzero((ang > 70) & ins)[0]  # the turns outside the frame are not tips
                    n_ = len(C)
                    if len(tips):
                        idx_ = np.arange(n_)
                        dd = np.min(np.minimum(np.abs(idx_[:, None] - tips[None]), n_ - np.abs(idx_[:, None] - tips[None])), 1) * 0.5
                        wgt = (1 - np.exp(-(dd / (2 * hv)) ** 2))[:, None]
                    else:
                        wgt = np.ones((n_, 1))
                    C = C * (1 - wgt) + Ch * wgt
            segs = fit_region(C, masks)
            inside = np.zeros((H, W), np.uint8)
            cv2.fillPoly(inside, [np.round(C * 4).astype(np.int32)], 1, shift=2)
            inside &= (m > 0.9).astype(np.uint8)
            mean = img[inside > 0].mean(0)[::-1] if inside.any() else np.zeros(3)
            if lay.get("kind") == "nearest" and a > 0:
                got = img[inside > 0].mean(0)[::-1] if inside.any() else np.zeros(3)
                wants = [spec["palette"][i] for i in lay.get("indices", [lay.get("index")])]
                if min(np.abs(got - np.array([int(w[i:i + 2], 16) for i in (1, 3, 5)])).max() for w in wants) > 30 and "indices" not in lay:
                    continue  # not this colour after all (grey lines, logo bits)
            regs.append({"hole": bool(a < 0), "colour": "#%02x%02x%02x" % tuple(int(x) for x in mean), "area": round(abs(a) * sx * sy, 2),
                         "segs": [[s[0]] + [to_panel(p) for p in s[1:-1]] + [round(float(s[-1]), 2)] for s in segs]})
            for s in segs:
                P = np.array(s[1:-1], float)
                if s[0] == "L":
                    cv2.line(debug, tuple(np.round(P[0] * 4).astype(int)), tuple(np.round(P[1] * 4).astype(int)), (0, 0, 255), 1, cv2.LINE_AA, shift=2)
                else:
                    cv2.polylines(debug, [np.round(bez_eval(P, np.linspace(0, 1, 30)) * 4).astype(np.int32)], False, (255, 0, 255), 1, cv2.LINE_AA, shift=2)
                cv2.circle(debug, tuple(np.round(P[0] * 4).astype(int)), 3, (0, 255, 255), -1, cv2.LINE_AA, shift=2)
        result[lay["name"]] = regs
        segs = [s for r in regs for s in r["segs"]]
        print(f'{lay["name"]}: {len(regs)} regions, {sum(s[0] == "L" for s in segs)} straight sides, {sum(s[0] == "C" for s in segs)} curves, worst fit {max([s[-1] for s in segs] or [0]):.2f} px')
    json.dump(result, open(sys.argv[3], "w"))
    if len(sys.argv) > 4:
        cv2.imwrite(sys.argv[4], cv2.resize(debug, None, fx=3, fy=3, interpolation=cv2.INTER_NEAREST).astype(np.uint8))


if __name__ == "__main__":
    main()
