"""render_design.py <design n> <out.png> [px per unit] — the design's template front as the app builds it (base
colour, its texture tile, then its pieces in z order with their colours, opacity and mirrored copies), rendered
from the built paths in shared/esportsArt.ts with the non-zero fill rule, 3x supersampled."""
import json, re, sys
import numpy as np, cv2

ROOT = __file__.rsplit("/scripts/", 1)[0]
import os
src = open(os.environ.get("ART_SRC") or ROOT + "/shared/esportsArt.ts").read()
n, out = int(sys.argv[1]), sys.argv[2]
k = float(sys.argv[3]) if len(sys.argv) > 3 else 8
SS = 3
W, H = int(100 * k), int(125 * k)

els, tiles = [], {}
for line in src.splitlines():
    s = line.strip().rstrip(",")
    if s.startswith('{"id"'):
        o = json.loads(s)
        if "n" in o:
            els.append(o)
        else:
            tiles[o["id"]] = o


def subpaths(d):
    tok = re.findall(r"[MLCZ]|-?\d+(?:\.\d+)?", d)
    polys, cur, i, pt = [], [], 0, None
    while i < len(tok):
        t = tok[i]
        if t == "M":
            if cur: polys.append(cur)
            pt = (float(tok[i + 1]), float(tok[i + 2])); cur = [pt]; i += 3
        elif t == "L":
            pt = (float(tok[i + 1]), float(tok[i + 2])); cur.append(pt); i += 3
        elif t == "C":
            p = [pt] + [(float(tok[i + 1 + 2 * j]), float(tok[i + 2 + 2 * j])) for j in range(3)]
            for s_ in np.linspace(0, 1, 24)[1:]:
                b = [(1 - s_) ** 3, 3 * (1 - s_) ** 2 * s_, 3 * (1 - s_) * s_ * s_, s_ ** 3]
                cur.append((sum(b[j] * p[j][0] for j in range(4)), sum(b[j] * p[j][1] for j in range(4))))
            pt = p[3]; i += 7
        elif t == "Z":
            if cur: polys.append(cur); cur = []
            i += 1
        else:
            i += 1
    if cur: polys.append(cur)
    return [np.array(p) for p in polys]


def coverage(polys):
    """Non-zero coverage (0..1) of polygons given in output pixels."""
    acc = np.zeros((H * SS, W * SS), np.int16)
    # fast path (copy for design 12): every ring wound the same way, so the non-zero union is one fill
    ar = [0.5 * np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1]) for q in polys]
    if all(a > 0 for a in ar) or all(a < 0 for a in ar):
        m = np.zeros_like(acc, np.uint8)
        for q in polys:
            cv2.fillPoly(m, [np.round(q * SS * 16).astype(np.int32)], 1, shift=4)
        return cv2.resize(m.astype(np.float32), (W, H), interpolation=cv2.INTER_AREA)
    for q in polys:
        q = q * SS
        a = 0.5 * np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1])
        m = np.zeros_like(acc, np.uint8)
        cv2.fillPoly(m, [np.round(q * 16).astype(np.int32)], 1, shift=4)
        acc += m.astype(np.int16) * (1 if a > 0 else -1)
    c = (acc != 0).astype(np.float32)
    return cv2.resize(c, (W, H), interpolation=cv2.INTER_AREA)


def hexrgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (5, 3, 1)], np.float32)  # BGR


mine = sorted([e for e in els if e["n"] == n], key=lambda e: e["z"])
main = [e for e in mine if e.get("colors")][0]
C = main["colors"]
roles = {"m": C[0], "a": C[1], "b": C[2], "l": C[3]}
img = np.zeros((H, W, 3), np.float32) + hexrgb(C[0])

txs = main.get("texture") or []
if txs and not isinstance(txs[0], list):
    txs = [txs]
for tx in [t for t in txs if t[0] != "none"]:
    t = tiles[tx[0].replace("es-tx-", "")]
    cell = tx[1] * 100  # tile size in panel units (scale x panel width)
    band = tx[4] if len(tx) > 4 else None
    n = tx[5] if len(tx) > 5 else 1
    oy = band - n * cell / 2 if band is not None else 62.5  # tiles start at their box's centre
    base = subpaths(t["d"])
    polys = []
    for j in range(-int(130 / cell) - 2, int(130 / cell) + 3):
        for i in range(-int(60 / cell) - 2, int(60 / cell) + 3):
            for q in base:
                polys.append(((q / 100) * cell + [50 + i * cell, oy + j * cell]) * k)
    cov = coverage(polys)[..., None] * tx[2]
    if band is not None:  # two boxes n tiles tall, fading out away from the centre
        y = (np.arange(H) + 0.5) / k
        cov = cov * np.clip(1 - np.abs(y - band) / (n * cell), 0, 1)[:, None, None]
    img = img * (1 - cov) + hexrgb(tx[3] if len(tx) > 3 else "#ffffff") * cov

for e in mine:
    P = subpaths(e["d"])
    polys = [p * k for p in P]
    if e.get("mirror"):
        polys += [np.stack([100 - p[:, 0], p[:, 1]], 1)[::-1] * k for p in P]
    cov = coverage(polys)[..., None] * e.get("opacity", 1)
    col = e["role"] if e["role"].startswith("#") else roles.get(e["role"], C[1])
    img = img * (1 - cov) + hexrgb(col) * cov
cv2.imwrite(out, np.clip(img, 0, 255).astype(np.uint8))
print("rendered", [e["id"] for e in mine], "textures", txs)
