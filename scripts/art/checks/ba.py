import sys, numpy as np, cv2
sys.path.insert(0, sys.argv[5]); import wobble_lib as W
A = {r["id"]: r for r in W.load(sys.argv[1])}; B = {r["id"]: r for r in W.load(sys.argv[2])}
ids = sys.argv[4].split(","); C = 280; cells = []
def cell(r, tag):
    polys = W.subpaths(r["d"]); allp = np.vstack(polys); x0, y0 = allp.min(0); x1, y1 = allp.max(0)
    s = (C - 20) / max(x1 - x0, y1 - y0, 1); img = W.nz_fill((C + 18, C), [(p - [x0, y0]) * s + 10 for p in polys])
    img = cv2.cvtColor(img, cv2.COLOR_GRAY2BGR); cv2.rectangle(img, (0, 0), (C - 1, C + 17), (190, 190, 190), 1)
    cv2.putText(img, f"{tag} {r['id']} {r['label'][:20]}", (4, C + 13), cv2.FONT_HERSHEY_SIMPLEX, 0.38, (0, 0, 200) if tag == "OLD" else (0, 140, 0), 1, cv2.LINE_AA)
    return img
for i in ids: cells += [cell(A[i], "OLD"), cell(B[i], "NEW")]
cols = 8
while len(cells) % cols: cells.append(np.full((C + 18, C, 3), 230, np.uint8))
cv2.imwrite(sys.argv[3], np.vstack([np.hstack(cells[k:k + cols]) for k in range(0, len(cells), cols)]))
