"""fit_network.py <cell.npy> <out.json> [debug.png] — a geometric line pattern as exact even-width segments.

<cell.npy>: one period of the pattern averaged over all its repeats and over its symmetry (star centre in the
middle). Lines are allowed only at multiples of 22.5 degrees. For each angle the darkness is projected onto that
angle's normal; peaks are the lines (sub-pixel, parabola fit). Along each line the dark runs are its segments, and
each segment end is snapped to the nearest crossing with another line. The line width is measured once (median
dark-run width across lines). Output in tile units 0-100 with the star centre moved to the tile corner."""
import json, sys
import numpy as np, cv2
from scipy.ndimage import map_coordinates

S = np.load(sys.argv[1]).astype(np.float32)
N = S.shape[0]
S = np.roll(np.roll(S, N // 2, 0), N // 2, 1)          # star centre -> corner (0, 0)
lo, hi = np.percentile(S, 3), np.percentile(S, 97)
Dk = np.clip((hi - S) / (hi - lo), 0, 1)                 # darkness 0..1
T = np.tile(Dk, (3, 3))                                  # periodic support


def dark_at(x, y):
    return map_coordinates(T, [np.asarray(y) + N, np.asarray(x) + N], order=1, mode="wrap")


# line width: median width of dark runs on scans across the cell
widths = []
for k in range(0, N, 7):
    for row in (Dk[k], Dk[:, k]):
        r = np.r_[0, row > 0.5, 0].astype(int)
        e = np.flatnonzero(np.diff(r))
        widths += [b - a for a, b in zip(e[::2], e[1::2]) if 2 < b - a < N * 0.08]
W = float(np.median(widths))

# ridge centrelines along every allowed angle: dark, and darker than a quarter-width either side across the line
lines, segs = [], []
for ang in np.arange(0, 180, 22.5):
    th = np.radians(ang)
    d = np.array([np.cos(th), np.sin(th)]); n = np.array([-np.sin(th), np.cos(th)])
    span = N * (abs(n[0]) + abs(n[1]))
    ts = np.arange(-N * 1.6, N * 1.6, 0.5)
    found = []
    for o in np.arange(-span, span, 0.5):
        P = o * n[None] + ts[:, None] * d[None]
        inside = (P[:, 0] > -N * 0.15) & (P[:, 0] < N * 1.15) & (P[:, 1] > -N * 0.15) & (P[:, 1] < N * 1.15)
        if not inside.any():
            continue
        c = dark_at(P[:, 0], P[:, 1])
        l = dark_at(P[:, 0] - n[0] * W / 4, P[:, 1] - n[1] * W / 4)
        r = dark_at(P[:, 0] + n[0] * W / 4, P[:, 1] + n[1] * W / 4)
        # along the line it must stay dark ahead and behind too (a crossing line is dark only briefly)
        on = inside & (c > 0.6) & (c >= l - 0.02) & (c >= r - 0.02) & (np.minimum(l, r) > 0.25)
        rr = np.r_[0, on, 0].astype(int); e = np.flatnonzero(np.diff(rr))
        for a_, b_ in zip(e[::2], e[1::2]):
            if (b_ - a_) * 0.5 >= 1.2 * W:
                found.append((o, ts[a_], ts[b_ - 1], (b_ - a_) * 0.5 * float(np.mean(c[a_:b_]))))
    # one centreline per ridge: among runs that overlap along t at offsets within W/2, keep the strongest
    found.sort(key=lambda f: -f[3])
    kept = []
    for f in found:
        if any(abs(f[0] - k[0]) < W * 0.5 and min(f[2], k[2]) - max(f[1], k[1]) > 0 for k in kept):
            continue
        kept.append(f)
    for o, t0, t1, _ in kept:
        lines.append((ang, o, 1.0))
        segs.append((ang, o, t0, t1))
print("width %.2f px of %d; %d segments" % (W, N, len(segs)))

# snap segment ends to crossings with other lines (within 0.8 W)
def point(ang, o, t):
    th = np.radians(ang)
    return o * np.array([-np.sin(th), np.cos(th)]) + t * np.array([np.cos(th), np.sin(th)])

out = []
for ang, o, t0, t1 in segs:
    th = np.radians(ang)
    d = np.array([np.cos(th), np.sin(th)]); n = np.array([-np.sin(th), np.cos(th)])
    ends = []
    for t in (t0, t1):
        best = None
        for ang2, o2, _ in lines:
            if abs(((ang2 - ang + 90) % 180) - 90) < 1:
                continue
            th2 = np.radians(ang2)
            n2 = np.array([-np.sin(th2), np.cos(th2)])
            # point on line 1 with n2 . p = o2 (+ lattice shifts)
            for sh in [np.array([i, j]) * N for i in (-1, 0, 1, 2) for j in (-1, 0, 1, 2)]:
                o2s = o2 + n2 @ sh
                den = n2 @ d
                if abs(den) < 1e-6:
                    continue
                tc = (o2s - n2 @ (o * n)) / den
                if abs(tc - t) < 0.8 * W and (best is None or abs(tc - t) < abs(best - t)):
                    best = tc
        ends.append(best if best is not None else t)
    p0, p1 = point(ang, o, ends[0]), point(ang, o, ends[1])
    out.append([round(float(ang), 2)] + (np.r_[p0, p1] / N * 100).round(3).tolist())
json.dump({"width": W / N * 100, "segments": out}, open(sys.argv[2], "w"))
print(len(out), "segments; line width %.3f tile units" % (W / N * 100))
if len(sys.argv) > 3:
    im = cv2.cvtColor((255 - Dk * 200).astype(np.uint8), cv2.COLOR_GRAY2BGR)
    im = cv2.resize(np.tile(im, (2, 2, 1)), None, fx=1, fy=1)
    for s in out:
        for ox in (0, N):
            for oy in (0, N):
                a = np.round((np.array(s[1:3]) / 100 * N + [ox, oy]) * 4).astype(int)
                b = np.round((np.array(s[3:5]) / 100 * N + [ox, oy]) * 4).astype(int)
                cv2.line(im, tuple(a), tuple(b), (0, 0, 255), 1, cv2.LINE_AA, shift=2)
    cv2.imwrite(sys.argv[3], im)
