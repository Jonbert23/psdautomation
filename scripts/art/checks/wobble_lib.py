"""Find wobbly outlines in shared/esportsArt.ts.

Each path is sampled densely. Sharp corners (big single-step turns) split it into smooth runs. Inside a run, a well
drawn curve bends one way for a long stretch; a wobbly one flips its bend direction every few units with a small
turn each time. We count those small, short "ripple" lobes per 100 units of smooth outline.
"""
import json
import re
import sys

import numpy as np



def load(src):
    rows = []
    for line in open(src):
        line = line.strip().rstrip(",")
        if line.startswith('{"id"'):
            rows.append(json.loads(line))
        if line.startswith("export const ART_TILES"):
            break
    return rows
TOK = re.compile(r"[MLCZ]|-?\d+(?:\.\d+)?")


def subpaths(d):
    t = TOK.findall(d)
    i, cur, out, p = 0, [], [], None
    while i < len(t):
        c = t[i]
        if c == "M":
            if len(cur) > 2:
                out.append(np.array(cur))
            p = (float(t[i + 1]), float(t[i + 2]))
            cur = [p]
            i += 3
        elif c == "L":
            q = (float(t[i + 1]), float(t[i + 2]))
            n = max(2, int(np.hypot(q[0] - p[0], q[1] - p[1]) / 0.25))
            for s in np.linspace(0, 1, n)[1:]:
                cur.append((p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s))
            p = q
            i += 3
        elif c == "C":
            P = np.array([p, (float(t[i + 1]), float(t[i + 2])), (float(t[i + 3]), float(t[i + 4])), (float(t[i + 5]), float(t[i + 6]))])
            L = sum(np.hypot(*(P[k + 1] - P[k])) for k in range(3))
            n = max(4, int(L / 0.25))
            for s in np.linspace(0, 1, n)[1:]:
                b = (1 - s) ** 3 * P[0] + 3 * (1 - s) ** 2 * s * P[1] + 3 * (1 - s) * s ** 2 * P[2] + s ** 3 * P[3]
                cur.append(tuple(b))
            p = tuple(P[3])
            i += 7
        elif c == "Z":
            i += 1
        else:
            i += 1
    if len(cur) > 2:
        out.append(np.array(cur))
    return out



def resample(P, step=0.5):
    Q = np.vstack([P, P[:1]])
    seg = np.hypot(*np.diff(Q, axis=0).T)
    keep = seg > 1e-6
    Q = np.vstack([Q[:-1][keep], Q[-1:]])
    seg = np.hypot(*np.diff(Q, axis=0).T)
    s = np.concatenate([[0], np.cumsum(seg)])
    if s[-1] < 3:
        return None
    u = np.arange(0, s[-1], step)
    return np.stack([np.interp(u, s, Q[:, 0]), np.interp(u, s, Q[:, 1])], 1)


def score(d):
    lobes, length = 0, 0.0
    worst = 0.0
    for P in subpaths(d):
        R = resample(P)
        if R is None or len(R) < 12:
            continue
        v = np.diff(np.vstack([R, R[:1]]), axis=0)
        th = np.arctan2(v[:, 1], v[:, 0])
        dth = np.angle(np.exp(1j * (np.roll(th, -1) - th)))  # turn at each sample (step 0.5 units)
        corner = np.abs(dth) > np.radians(20)
        # smooth runs between corners
        idx = np.nonzero(corner)[0]
        runs = []
        if len(idx) == 0:
            runs = [np.arange(len(dth))]
        else:
            for a, b in zip(idx, np.roll(idx, -1)):
                r = (np.arange(a + 2, b - 1) if b > a else np.r_[np.arange(a + 2, len(dth)), np.arange(0, b - 1)])
                if len(r) > 6:
                    runs.append(r)
        for r in runs:
            k = np.convolve(dth[r], np.ones(3) / 3, mode="same")
            length += len(r) * 0.5
            # split into lobes by sign of curvature (ignore near-straight noise)
            sgn = np.sign(np.where(np.abs(k) < np.radians(0.15), 0, k))
            lobe_start, cur_s, turn = 0, 0, 0.0
            for j, sj in enumerate(sgn):
                if sj == 0:
                    continue
                if cur_s == 0:
                    cur_s, lobe_start, turn = sj, j, 0.0
                if sj != cur_s:
                    span = (j - lobe_start) * 0.5
                    if span < 10 and np.radians(1.5) < turn < np.radians(40):
                        lobes += 1
                        worst = max(worst, np.degrees(turn) / max(span, 0.5))
                    cur_s, lobe_start, turn = sj, j, 0.0
                turn += abs(k[j])
    return (lobes / max(length, 1) * 100 if length > 20 else 0.0), lobes, length




def nz_fill(shape, polys_px, ss=4):
    """Non-zero fill like the app's canvas: returns uint8 image, 0 = ink, 255 = paper. polys_px in pixels."""
    import cv2
    H, W = shape
    acc = np.zeros((H * ss, W * ss), np.int16)
    for p in polys_px:
        if len(p) < 3:
            continue
        m = np.zeros(acc.shape, np.uint8)
        cv2.fillPoly(m, [np.round(p * ss * 16).astype(np.int32)], 1, cv2.LINE_8, shift=4)
        x, y = p[:, 0], p[:, 1]
        acc += (1 if 0.5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y) >= 0 else -1) * m.astype(np.int16)
    ink = (acc != 0).astype(np.float32)
    ink = cv2.resize(ink, (W, H), interpolation=cv2.INTER_AREA)
    return (255 - ink * 255).astype(np.uint8)
