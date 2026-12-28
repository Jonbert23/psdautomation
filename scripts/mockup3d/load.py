import sys, io, numpy as np
sys.path.insert(0, sys.argv[1]); import glb
from PIL import Image
j, b = glb.read(sys.argv[2])
P = glb.accessor(j, b, 0).copy(); N = glb.accessor(j, b, 1).copy(); U = glb.accessor(j, b, 2).copy(); I = glb.accessor(j, b, 3).astype(np.int64).reshape(-1, 3)
img = Image.open(io.BytesIO(glb.image_bytes(j, b, 0))).convert("RGB")
print("tex", img.size)
img.save(sys.argv[3] + "/basecolor.jpg", quality=90)
np.savez(sys.argv[3] + "/raw.npz", P=P, N=N, U=U, I=I)
print(P.shape, I.shape)
