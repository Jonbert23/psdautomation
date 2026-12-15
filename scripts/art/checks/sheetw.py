import json, sys
import numpy as np, cv2
sys.path.insert(0, sys.argv[4])
import wobble_lib as W
rows = {r["id"]: r for r in W.load(sys.argv[1])}
ids = sys.argv[3].split(",")
cells = []
for i in ids:
    r = rows[i]
    polys = W.subpaths(r["d"])
    allp = np.vstack(polys)
    x0, y0 = allp.min(0); x1, y1 = allp.max(0)
    # zoom to a region: the densest third if large
    s = 560 / max(x1 - x0, y1 - y0, 1)
    img = W.nz_fill((600, 600), [(p - [x0, y0]) * s + 20 for p in polys])
    img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGR)
    cv2.putText(img, f"{i} {r['label'][:30]}", (6, 594), cv2.FONT_HERSHEY_SIMPLEX, 0.55, (0, 0, 220), 1, cv2.LINE_AA)
    cells.append(img)
while len(cells) % 4: cells.append(np.full((600, 600, 3), 200, np.uint8))
rowsimg = [np.hstack(cells[k:k + 4]) for k in range(0, len(cells), 4)]
cv2.imwrite(sys.argv[2], np.vstack(rowsimg))
