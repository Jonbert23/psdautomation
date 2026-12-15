"""Preview tools for the Design Knowledge Library (originals are checked in the app as well).

  render.py recipe <recipe.json> <out.png> [px per unit] [--zones]
      Draw an original design's front from a recipe: {"colors": [base, a, b, lettering], "layers": [RecipeLayer…]}.
      Layers follow shared/designTemplates.ts RecipeLayer: shape (es-ref-… / rect / ellipse), box [x, y, w, h] as
      panel fractions, fill, pattern (es-tx-…), ink, size, angle, fade [mode, angle], opacity, flip, rotation.
      --zones outlines the app's lettering areas (front team name and number).
  render.py pieces <design n>[,<n>…] <out.png>
      A contact sheet: every piece of the given designs, each drawn alone at its own place on a grey panel.

Shapes are fitted into their box the way the app does it (fitPath: stretched to the box, or centred when square).
"""
import json
import math
import re
import sys
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parents[2]
SS = 3

ELS, TILES = {}, {}
for line in (ROOT / "shared" / "esportsArt.ts").read_text().splitlines():
    s = line.strip().rstrip(",")
    if s.startswith('{"id"'):
        o = json.loads(s)
        if "n" in o:
            ELS["es-ref-" + o["id"]] = o
        else:
            TILES["es-tx-" + o["id"]] = o


def subpaths(d):
    tok = re.findall(r"[MLCZ]|-?\d+(?:\.\d+)?", d)
    polys, cur, i, pt = [], [], 0, None
    while i < len(tok):
        t = tok[i]
        if t == "M":
            if cur:
                polys.append(cur)
            pt = (float(tok[i + 1]), float(tok[i + 2]))
            cur = [pt]
            i += 3
        elif t == "L":
            pt = (float(tok[i + 1]), float(tok[i + 2]))
            cur.append(pt)
            i += 3
        elif t == "C":
            p = [pt] + [(float(tok[i + 1 + 2 * j]), float(tok[i + 2 + 2 * j])) for j in range(3)]
            for s_ in np.linspace(0, 1, 16)[1:]:
                b = [(1 - s_) ** 3, 3 * (1 - s_) ** 2 * s_, 3 * (1 - s_) * s_ * s_, s_ ** 3]
                cur.append((sum(b[j] * p[j][0] for j in range(4)), sum(b[j] * p[j][1] for j in range(4))))
            pt = p[3]
            i += 7
        elif t == "Z":
            if cur:
                polys.append(cur)
                cur = []
            i += 1
        else:
            i += 1
    if cur:
        polys.append(cur)
    return [np.array(p, float) for p in polys if len(p) > 2]


class Canvas:
    def __init__(self, k, base):
        self.k, self.W, self.H = k, int(100 * k), int(125 * k)
        self.img = np.zeros((self.H, self.W, 3), np.float32) + hexrgb(base)

    def coverage(self, polys):
        """Non-zero coverage (0..1) of polygons in panel units."""
        acc = np.zeros((self.H * SS, self.W * SS), np.int16)
        for q in polys:
            q = q * self.k * SS
            a = 0.5 * np.sum(q[:, 0] * np.roll(q[:, 1], -1) - np.roll(q[:, 0], -1) * q[:, 1])
            m = np.zeros_like(acc, np.uint8)
            cv2.fillPoly(m, [np.round(q * 16).astype(np.int32)], 1, shift=4)
            acc += m.astype(np.int16) * (1 if a > 0 else -1)
        return cv2.resize((acc != 0).astype(np.float32), (self.W, self.H), interpolation=cv2.INTER_AREA)

    def paint(self, cov, colour, opacity=1.0):
        c = cov[..., None] * opacity
        self.img = self.img * (1 - c) + hexrgb(colour) * c


def hexrgb(h):
    return np.array([int(h[i:i + 2], 16) for i in (5, 3, 1)], np.float32)


def bounds(polys):
    P = np.vstack(polys)
    return P[:, 0].min(), P[:, 0].max(), P[:, 1].min(), P[:, 1].max()


def place(polys, box, square=False, flip=False, rotation=0.0, src=None):
    """Fit polygons (any coordinates) into box (panel fractions) like the app's fitPath, then flip and rotate."""
    x0, x1, y0, y1 = src or bounds(polys)
    bx, by, bw, bh = box[0] * 100, box[1] * 125, box[2] * 100, box[3] * 125
    kx, ky = bw / ((x1 - x0) or 1), bh / ((y1 - y0) or 1)
    ox = oy = 0.0
    if square:
        kk = min(kx, ky)
        ox, oy = (bw - (x1 - x0) * kk) / 2, (bh - (y1 - y0) * kk) / 2
        kx = ky = kk
    cx, cy = bx + bw / 2, by + bh / 2
    a = math.radians(rotation)
    out = []
    for p in polys:
        q = np.stack([(p[:, 0] - x0) * kx + ox + bx, (p[:, 1] - y0) * ky + oy + by], 1)
        if flip:
            q[:, 0] = 2 * cx - q[:, 0]
            q = q[::-1]
        if rotation:
            d = q - [cx, cy]
            q = np.stack([d[:, 0] * math.cos(a) - d[:, 1] * math.sin(a), d[:, 0] * math.sin(a) + d[:, 1] * math.cos(a)], 1) + [cx, cy]
        out.append(q)
    return out


def shape_polys(layer):
    box = layer.get("box")
    sid = layer.get("shape")
    if sid in (None, "rect"):
        b = box or [0, 0, 1, 1]
        r = np.array([[0, 0], [1, 0], [1, 1], [0, 1]], float)
        return place([r], b, False, False, layer.get("rotation", 0), src=(0, 1, 0, 1))
    if sid == "ellipse":
        t = np.linspace(0, 2 * math.pi, 120, endpoint=False)
        return place([np.stack([np.cos(t), np.sin(t)], 1)], box or [0, 0, 1, 1], False, False, layer.get("rotation", 0), src=(-1, 1, -1, 1))
    e = ELS[sid]
    P = subpaths(e["d"])
    if not box:
        b = e["box"]
        x0, x1, y0, y1 = bounds(P)
        box = [b["x"], b["y"], b.get("w", (x1 - x0) / 100), b.get("h", (y1 - y0) / 125)]
    return place(P, box, e["square"], layer.get("flip", False), layer.get("rotation", 0))


def pattern_cov(cv, layer, clip):
    t = TILES[layer["pattern"]]
    box = layer.get("box") or [0, 0, 1, 1]
    bw, bh = box[2] * 100, box[3] * 125
    short = min(bw, bh)
    size = layer.get("size")
    if size is None:
        size = min(1, t["scale"] / max(0.15, min(1, box[2], box[3])))
    cell = size * short
    ang = math.radians((layer.get("angle", t["angle"]) or 0) + (layer.get("rotation") or 0))
    base = subpaths(t["d"])
    cx, cy = box[0] * 100 + bw / 2, box[1] * 125 + bh / 2
    reach = math.hypot(bw, bh) / 2 + cell
    nx = int(reach / cell) + 2
    polys = []
    for j in range(-nx, nx + 1):
        for i in range(-nx, nx + 1):
            for q in base:
                p = (q / 100) * cell + [i * cell, j * cell]
                if ang:
                    p = np.stack([p[:, 0] * math.cos(ang) - p[:, 1] * math.sin(ang), p[:, 0] * math.sin(ang) + p[:, 1] * math.cos(ang)], 1)
                p = p + [cx, cy]
                if not layer.get("rotation") and (p[:, 0].max() < box[0] * 100 - 1 or p[:, 0].min() > box[0] * 100 + bw + 1 or p[:, 1].max() < box[1] * 125 - 1 or p[:, 1].min() > box[1] * 125 + bh + 1):
                    continue
                if p[:, 0].max() < -1 or p[:, 0].min() > 101 or p[:, 1].max() < -1 or p[:, 1].min() > 126:
                    continue
                polys.append(p)
    cov = cv.coverage(polys) * clip
    if layer.get("fade"):
        fa = math.radians(layer["fade"][1])
        ux, uy = math.cos(fa), math.sin(fa)
        X, Y = np.meshgrid((np.arange(cv.W) + 0.5) / cv.k, (np.arange(cv.H) + 0.5) / cv.k)
        corners = [(box[0] * 100 + a * bw, box[1] * 125 + b * bh) for a in (0, 1) for b in (0, 1)]
        proj = [x * ux + y * uy for x, y in corners]
        lo, hi = min(proj), max(proj)
        cov = cov * np.clip(1 - (X * ux + Y * uy - lo) / ((hi - lo) or 1), 0, 1)
    return cov


def render_recipe(recipe, out, k=8, zones=False):
    colors = recipe["colors"]
    cv = Canvas(k, colors[0])
    for layer in recipe["layers"]:
        clip = cv.coverage(shape_polys(layer))
        op = layer.get("opacity", 1)
        if layer.get("pattern"):
            if layer.get("fill"):
                cv.paint(clip, layer["fill"], op)
            cv.paint(pattern_cov(cv, layer, clip), layer.get("ink", "#ffffff"), op)
        else:
            cv.paint(clip, layer.get("fill", colors[1]), op)
    img = np.clip(cv.img, 0, 255).astype(np.uint8)
    if zones:
        for (x, y, w, h) in [(0.2, 0.13, 0.6, 0.10), (0.32, 0.30, 0.36, 0.22)]:
            cv2.rectangle(img, (int(x * 100 * k), int(y * 125 * k)), (int((x + w) * 100 * k), int((y + h) * 125 * k)), (255, 0, 255), 1)
    cv2.imwrite(str(out), img)


def contact(designs, out):
    tiles = []
    for n in designs:
        for sid, e in ELS.items():
            if e["n"] != n:
                continue
            cv = Canvas(2.4, "#9a9a9a")
            P = subpaths(e["d"])
            polys = P + ([np.stack([100 - p[:, 0], p[:, 1]], 1)[::-1] for p in P] if e.get("mirror") else [])
            cv.paint(cv.coverage(polys), "#101010")
            t = np.full((cv.H + 18, cv.W, 3), 255, np.uint8)
            t[:cv.H] = np.clip(cv.img, 0, 255)
            cv2.putText(t, sid.replace("es-ref-", ""), (3, cv.H + 13), cv2.FONT_HERSHEY_SIMPLEX, 0.4, (0, 0, 0), 1)
            tiles.append(t)
    cols = 8
    h, w = tiles[0].shape[:2]
    rows = (len(tiles) + cols - 1) // cols
    sheet = np.full((rows * (h + 4), cols * (w + 4), 3), 60, np.uint8)
    for i, t in enumerate(tiles):
        r, c = divmod(i, cols)
        sheet[r * (h + 4):r * (h + 4) + h, c * (w + 4):c * (w + 4) + w] = t
    cv2.imwrite(str(out), sheet)


if __name__ == "__main__":
    if sys.argv[1] == "recipe":
        render_recipe(json.load(open(sys.argv[2])), sys.argv[3], float(sys.argv[4]) if len(sys.argv) > 4 and not sys.argv[4].startswith("-") else 8, "--zones" in sys.argv)
    elif sys.argv[1] == "pieces":
        contact([int(x) for x in sys.argv[2].split(",")], sys.argv[3])
