import sys, re, json, numpy as np, cv2
sys.path.insert(0, sys.argv[3]); import wobble_lib as W
src = open(sys.argv[1]).read(); src = src[src.index("ART_TILES"):]
tiles = [json.loads(l.strip().rstrip(",")) for l in src.splitlines()[1:] if l.strip().startswith("{")]
C = 330; cells = []
for t in tiles:
    polys = W.subpaths(t["d"]); s = C / 2 / 100
    allp = [(p + [ox, oy]) * s for p in polys for ox in (0, 100) for oy in (0, 100)]
    img = cv2.cvtColor(W.nz_fill((C + 18, C), allp), cv2.COLOR_GRAY2BGR)
    cv2.putText(img, t["id"], (4, C + 13), cv2.FONT_HERSHEY_SIMPLEX, 0.45, (0, 0, 200), 1, cv2.LINE_AA)
    cv2.rectangle(img, (0, 0), (C - 1, C + 17), (190, 190, 190), 1); cells.append(img)
while len(cells) % 7: cells.append(np.full((C + 18, C, 3), 230, np.uint8))
cv2.imwrite(sys.argv[2], np.vstack([np.hstack(cells[k:k + 7]) for k in range(0, len(cells), 7)]))
