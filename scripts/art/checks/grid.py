import json, sys
import numpy as np, cv2
sys.path.insert(0, sys.argv[5])
import wobble_lib as W
rows = {r["id"]: r for r in W.load(sys.argv[1])}
ids = sys.argv[3].split(","); C = int(sys.argv[4]); cols = 8
cells = []
for i in ids:
    r = rows[i]; polys = W.subpaths(r["d"]); allp = np.vstack(polys)
    x0, y0 = allp.min(0); x1, y1 = allp.max(0)
    s = (C - 20) / max(x1 - x0, y1 - y0, 1)
    img = np.full((C + 18, C), 255, np.uint8)
    img[:] = W.nz_fill(img.shape[:2], [(p - [x0, y0]) * s + 10 for p in polys])
    img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGR)
    cv2.rectangle(img, (0, 0), (C - 1, C + 17), (200, 200, 200), 1)
    cv2.putText(img, f"{i} {r['label'][:24]}", (4, C + 13), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (0, 0, 200), 1, cv2.LINE_AA)
    cells.append(img)
while len(cells) % cols: cells.append(np.full((C + 18, C, 3), 230, np.uint8))
cv2.imwrite(sys.argv[2], np.vstack([np.hstack(cells[k:k + cols]) for k in range(0, len(cells), cols)]))
