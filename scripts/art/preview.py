"""Quick look at studied designs before a full build: each design's pieces painted flat on a front panel in the
design's own colours, next to its reference photo.

    python -I scripts/art/preview.py OUT.png REFS_DIR 21 22 23 ...     (or a range: 21-30)
    CHECK=1 ... also runs each piece through the vectorizer and reports any that come out empty.

Pieces are rasterised straight from the ink (no vectorizing), mirrored the way templates place them.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
os.environ.setdefault("ART_LENIENT", "1")

import numpy as np  # noqa: E402
from PIL import Image, ImageDraw, ImageFont  # noqa: E402

from vectorkit import Ink  # noqa: E402
import elements  # noqa: E402

PW, PH = 400, 500


def rgb(h):
    return tuple(int(h[i:i + 2], 16) for i in (1, 3, 5))


def tone(h):
    v = rgb(h)
    dark = v[0] * 0.299 + v[1] * 0.587 + v[2] * 0.114 < 128
    return tuple(round(c + (255 - c) * 0.1) if dark else round(c * 0.9) for c in v)


def piece_mask(e):
    """The piece as a PW x PH mask on the front panel, and whether it gets a mirrored copy."""
    if e["box"] == "panel":
        k = Ink(100, 125, px=PH, pad=0)
        e["draw"](k)
        m = np.array(Image.fromarray(k.a).resize((PW, PH)))
        ys, xs = np.nonzero(m > 127)
        if not len(xs):
            return m, False
        x0, x1 = xs.min() / PW, xs.max() / PW
        side = x0 < 0.05 and x1 <= 0.55
    else:
        k = Ink(100, 100, px=400, pad=0)
        e["draw"](k)
        a = Image.fromarray(k.a)
        bb = a.getbbox()
        if not bb:
            return np.zeros((PH, PW), np.uint8), False
        a = a.crop(bb)
        b = e["box"]
        asp = a.width / a.height
        w = b.get("w") or (b.get("h", 0.3) * asp) / 0.8
        h = b.get("h") or (w * 0.8) / asp
        w, h = min(1, w), min(1, h)
        m = np.zeros((PH, PW), np.uint8)
        W, H = max(1, int(w * PW)), max(1, int(h * PH))
        X, Y = int(b["x"] * PW), int(b["y"] * PH)
        sub = np.array(a.resize((W, H)))[: PH - Y, : PW - X]
        m[Y:Y + sub.shape[0], X:X + sub.shape[1]] = sub
        side = b["x"] < 0.05 and b["x"] + w <= 0.55
    mirror = e["mirror"] if e["mirror"] is not None else side
    return m, mirror


def render(n):
    keys = sorted((k for k in elements.E if elements.E[k]["ref"] == n), key=lambda k: elements.E[k]["z"])
    if not keys:
        return None
    hero = elements.E[f"{n:03d}"] if f"{n:03d}" in elements.E else elements.E[keys[0]]
    c = hero["colors"] or ["#202020", "#e0e0e0", "#808080", "#ffffff"]
    fills = {"m": rgb(c[0]), "a": rgb(c[1]), "b": rgb(c[2]), "l": rgb(c[3]), "t": tone(c[0])}
    img = np.zeros((PH, PW, 3), np.float32) + rgb(c[0])
    for k in keys:
        e = elements.E[k]
        m, mirror = piece_mask(e)
        masks = [m, m[:, ::-1]] if mirror else [m]
        for mm in masks:
            al = (mm.astype(np.float32) / 255)[..., None]
            img = img * (1 - al) + np.array(rgb(e["role"]) if e["role"].startswith("#") else fills.get(e["role"], fills["a"]), np.float32) * al
    return Image.fromarray(img.astype(np.uint8)), hero["label"], len(keys)


def main():
    out, refs = sys.argv[1], sys.argv[2]
    ns = []
    for a in sys.argv[3:]:
        if "-" in a:
            lo, hi = map(int, a.split("-"))
            ns += list(range(lo, hi + 1))
        else:
            ns.append(int(a))
    try:
        F = ImageFont.truetype("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 20)
    except OSError:
        F = ImageFont.load_default()
    RH, cell = PH, PW + 10 + PW + 30
    cols = 2
    rows = (len(ns) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cell + 10, rows * (RH + 40) + 10), "#1b1d22")
    d = ImageDraw.Draw(sheet)
    for i, n in enumerate(ns):
        x, y = 10 + (i % cols) * cell, 10 + (i // cols) * (RH + 40)
        p = os.path.join(refs, f"{n}.jpg")
        if os.path.exists(p):
            r = Image.open(p).convert("RGB")
            r.thumbnail((PW, RH))
            sheet.paste(r, (x, y))
        res = render(n)
        if res:
            im, label, cnt = res
            sheet.paste(im, (x + PW + 10, y))
            d.text((x, y + RH + 8), f"#{n}  {label}  ({cnt} pieces)", fill="#ffd84a", font=F)
        else:
            d.text((x, y + RH + 8), f"#{n}  (not drawn yet)", fill="#ff6b6b", font=F)
    sheet.save(out)
    print(out, sheet.size)
    if os.environ.get("CHECK"):
        # Run every piece through the real vectorizer (as the build does) and report pieces that come out empty.
        from vectorkit import vectorize
        bad = []
        for n in ns:
            for key, e in elements.E.items():
                if e["ref"] != n:
                    continue
                k = Ink(100, 125, px=1400) if e["box"] == "panel" else Ink(100, 100, px=1400)
                e["draw"](k)
                d = vectorize(k, f"chk{key}", sigma=2.2, tol=0.9)
                if not d:
                    bad.append(key)
                print(f"  {key}: {len(d) // 1024} KB" if d else f"  {key}: EMPTY")
        print("vectorize check:", "all pieces OK" if not bad else f"EMPTY pieces {bad}")


if __name__ == "__main__":
    main()
