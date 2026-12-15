"""prune_network.py <cell.npy> <net.json> <out.json> [debug.png] — keep only the segments the pattern needs.

Every segment is drawn as a band of the measured line width on the periodic cell. Longest first, a segment is
kept when at least 85% of its band lies on dark line and it adds at least 20% new dark coverage. Reports how much
of the pattern's dark area the kept bands cover and how much they spill outside it."""
import json, sys
import numpy as np, cv2

S = np.load(sys.argv[1]).astype(np.float32)
N = S.shape[0]
S = np.roll(np.roll(S, N // 2, 0), N // 2, 1)
lo, hi = np.percentile(S, 3), np.percentile(S, 97)
dark = np.tile((hi - S) / (hi - lo) > 0.5, (3, 3))
net = json.load(open(sys.argv[2]))
W = net["width"] / 100 * N
SS = 2


def band(s):
    m = np.zeros((3 * N * SS, 3 * N * SS), np.uint8)
    a = (np.array(s[1:3]) / 100 * N + N) * SS
    b = (np.array(s[3:5]) / 100 * N + N) * SS
    d = (b - a) / (np.linalg.norm(b - a) + 1e-9); n = np.array([-d[1], d[0]]) * W / 2 * SS
    a2, b2 = a - d * 0.29 * W * SS, b + d * 0.29 * W * SS  # run on past the end: closes a joint cleanly
    cv2.fillPoly(m, [np.round(np.array([a2 + n, b2 + n, b2 - n, a2 - n]) * 4).astype(np.int32)], 1, shift=2)
    return cv2.resize(m, (3 * N, 3 * N), interpolation=cv2.INTER_AREA) > 0.5


segs = sorted(net["segments"], key=lambda s: -np.hypot(s[3] - s[1], s[4] - s[2]))
have = np.zeros_like(dark)
kept = []
for s in segs:
    B = band(s)
    if B.sum() == 0:
        continue
    on = (B & dark).sum() / B.sum()
    new = (B & ~have).sum() / B.sum()
    if on >= 0.85 and new >= 0.2:
        kept.append(s); have |= B
core = np.zeros_like(dark); core[N:2 * N, N:2 * N] = True
# lattice copies: the kept segments of a cell plus their copies one period away cover the centre cell
full = np.zeros_like(dark)
for s in kept:
    for ox in (-100, 0, 100):
        for oy in (-100, 0, 100):
            full |= band([s[0], s[1] + ox, s[2] + oy, s[3] + ox, s[4] + oy])
cov = (full & dark & core).sum() / (dark & core).sum()
spill = (full & ~dark & core).sum() / (full & core).sum()
print("kept %d of %d segments; dark covered %.3f, bands outside dark %.3f" % (len(kept), len(segs), cov, spill))
json.dump({"width": net["width"], "segments": kept}, open(sys.argv[3], "w"))
if len(sys.argv) > 4:
    im = np.full((N, N, 3), 255, np.uint8)
    im[dark[N:2 * N, N:2 * N]] = (200, 200, 200)
    im[full[N:2 * N, N:2 * N] & ~dark[N:2 * N, N:2 * N]] = (0, 0, 255)
    im[full[N:2 * N, N:2 * N] & dark[N:2 * N, N:2 * N]] = (60, 30, 0)
    cv2.imwrite(sys.argv[4], cv2.resize(np.tile(im, (2, 2, 1)), None, fx=1, fy=1))
