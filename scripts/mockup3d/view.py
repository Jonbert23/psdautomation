"""Orthographic splat render of a vertex cloud from front, back, left and right, coloured per vertex."""
import sys, numpy as np
from PIL import Image
VIEWS = {  # name: (right vector, toward-viewer vector); up is +Y
    "front": ((1, 0, 0), (0, 0, 1)), "back": ((-1, 0, 0), (0, 0, -1)),
    "left": ((0, 0, 1), (-1, 0, 0)), "right": ((0, 0, -1), (1, 0, 0)),
}
def render(P, C, right, toward, size=500):
    right, toward = np.array(right, float), np.array(toward, float)
    c = (P.max(0) + P.min(0)) / 2; span = (P.max(0) - P.min(0)).max() * 1.05
    Q = P - c
    x = Q @ right; y = Q[:, 1]; z = Q @ toward
    xi = ((x / span + 0.5) * size).astype(int).clip(0, size - 1)
    yi = ((0.5 - y / span) * size).astype(int).clip(0, size - 1)
    o = np.argsort(z)
    img = np.full((size, size, 3), 240, np.uint8); img[yi[o], xi[o]] = C[o]
    return img
def sheet(P, C, path, size=500, names=("front", "back", "left", "right")):
    Image.fromarray(np.hstack([render(P, C, *VIEWS[n], size) for n in names])).save(path)
def texcolor(U, tex):
    h, w = tex.shape[:2]
    return tex[(U[:, 1] * (h - 1)).astype(int).clip(0, h - 1), (U[:, 0] * (w - 1)).astype(int).clip(0, w - 1)]
if __name__ == "__main__":
    w = sys.argv[1]
    d = np.load(w + "/raw.npz")
    tex = np.asarray(Image.open(w + "/basecolor.jpg"))
    sheet(d["P"], texcolor(d["U"], tex), w + "/views.png")
    Image.open(w + "/basecolor.jpg").resize((700, 700)).save(w + "/atlas.png")
