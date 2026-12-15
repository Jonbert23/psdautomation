"""compare_img.py <ref.png> <pv.png> <app-canvas.png> <out.png> <title> — one side-by-side comparison image."""
import sys
import numpy as np, cv2
ref, pv, app, out, title = sys.argv[1:6]
r = cv2.imread(ref); p = cv2.imread(pv)[10:510, 420:820]; a = cv2.imread(app)
H = 560
f = lambda im: cv2.resize(im, (int(im.shape[1] * H / im.shape[0]), H), interpolation=cv2.INTER_AREA)
pad = np.full((H, 20, 3), 40, np.uint8)
row = np.hstack([f(r), pad, f(p), pad, f(a)])
row = cv2.copyMakeBorder(row, 44, 10, 10, 10, cv2.BORDER_CONSTANT, value=(40, 40, 40))
F = cv2.FONT_HERSHEY_SIMPLEX
x = 10
for t, im in (("REFERENCE", r), ("REBUILT PIECES", p), (title, a)):
    cv2.putText(row, t, (x, 30), F, 0.65, (80, 216, 255), 2, cv2.LINE_AA)
    x += f(im).shape[1] + 20
cv2.imwrite(out, row)
