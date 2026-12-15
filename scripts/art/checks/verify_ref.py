"""Compare a preview render of a design with its measured reference, colour by colour.
  verify_ref.py <panel.png> <pv.png> <spec.json>   prints IoU and edge distance per colour layer."""
import json, sys
import numpy as np, cv2
S = 4
ref = cv2.imread(sys.argv[1]).astype(int)
pv = cv2.imread(sys.argv[2])[10:510, 420:820].astype(int)
spec = json.load(open(sys.argv[3]))
ign = np.zeros(ref.shape[:2], bool)
for x0, y0, x1, y1 in spec.get("ignore", []):
    ign[int(y0 * S):int(y1 * S), int(x0 * S):int(x1 * S)] = True
if spec.get("mirror"):
    ign |= np.fliplr(ign)
edge = lambda m: cv2.Canny(m.astype(np.uint8) * 255, 50, 150) > 0
for lay in spec["layers"]:
    rgb = np.array(lay["rgb"])
    a = (np.abs(ref[..., ::-1] - rgb).max(2) < lay.get("tol", 40)) & ~ign
    b = (np.abs(pv[..., ::-1] - np.array(lay.get("drawn", lay["rgb"]))).max(2) < 30) & ~ign
    iou = (a & b).sum() / max(1, (a | b).sum())
    dt = cv2.distanceTransform((~edge(a)).astype(np.uint8), cv2.DIST_L2, 3)
    e = edge(b)
    print(f'{lay["name"]:8s} IoU {iou:.3f}   edges: mean {dt[e].mean() / S:.2f}, 95% {np.percentile(dt[e], 95) / S:.2f} units')
