"""render_d.py <element id> <out.png> [px per unit] [x0 y0 x1 y1] — rasterize a built element path (esportsArt.ts)
at high resolution to inspect edges for wobble and uneven thickness."""
import json, re, sys
import numpy as np, cv2
src = open(__file__.rsplit("/scripts/", 1)[0] + "/shared/esportsArt.ts").read()
eid, out = sys.argv[1], sys.argv[2]
k = float(sys.argv[3]) if len(sys.argv) > 3 else 12
box = [float(v) for v in sys.argv[4:8]] if len(sys.argv) > 7 else [0, 0, 100, 125]
d = None
for line in src.splitlines():
    if line.strip().startswith('{"id": "' + eid + '"'):
        d = json.loads(line.strip().rstrip(","))["d"]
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
        for s in np.linspace(0, 1, 24)[1:]:
            b = [(1 - s) ** 3, 3 * (1 - s) ** 2 * s, 3 * (1 - s) * s * s, s ** 3]
            cur.append((sum(b[j] * p[j][0] for j in range(4)), sum(b[j] * p[j][1] for j in range(4))))
        pt = p[3]; i += 7
    elif t == "Z":
        if cur: polys.append(cur); cur = []
        i += 1
    else:
        i += 1
if cur: polys.append(cur)
W, H = int((box[2] - box[0]) * k), int((box[3] - box[1]) * k)
# nonzero fill, as the app's canvas does: each subpath adds its winding (+1 or -1) where it covers
SS = 3
acc = np.zeros((H * SS, W * SS), np.int16)
for p in polys:
    q = (np.array(p) - box[:2]) * k * SS
    a = 0.5 * np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1])
    m = np.zeros_like(acc, np.uint8)
    cv2.fillPoly(m, [np.round(q * 8).astype(np.int32)], 1, shift=3)
    acc += m.astype(np.int16) * (1 if a >= 0 else -1)
img = cv2.resize((acc != 0).astype(np.float32), (W, H), interpolation=cv2.INTER_AREA)
cv2.imwrite(out, (255 - img * 255).astype(np.uint8))
