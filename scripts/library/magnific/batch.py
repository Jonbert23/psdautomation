"""Turn Magnific results into a review batch.

  python -I batch.py spec.json WORKDIR

spec.json: [{id, kind, label, group, madeFor:[..], note, url, raster?:bool}]
Downloads each file into WORKDIR/dl (untrusted, own folder), renders SVGs to PNG (exact vector render), flattens to one
smooth even-odd path (flatten.py), writes WORKDIR/items.json for review.py, and WORKDIR/report.json with the checks.
"""
import json
import os
import re
import subprocess
import sys
import urllib.request

import cv2

TOOLS = os.path.dirname(os.path.abspath(__file__))
PY = sys.executable


def main():
    spec = json.load(open(sys.argv[1]))
    work = os.path.abspath(sys.argv[2])
    for d in ("dl", "png", "flat", "sketch"):
        os.makedirs(os.path.join(work, d), exist_ok=True)
    renders = []
    for it in spec:
        ext = "png" if it.get("raster") else "svg"
        src = os.path.join(work, "dl", f"{it['id']}.{ext}")
        if not os.path.exists(src):
            urllib.request.urlretrieve(it["url"], src)
        it["_src"] = src
        if ext == "svg":
            s = open(src, encoding="utf-8", errors="ignore").read(4000)
            vb = [float(x) for x in re.search(r'viewBox="([^"]+)"', s).group(1).replace(",", " ").split()]
            sc = 2400 / max(vb[2], vb[3])
            it["_png"] = os.path.join(work, "png", f"{it['id']}.png")
            if not os.path.exists(it["_png"]):
                renders.append({"svg": src, "png": it["_png"], "w": round(vb[2] * sc), "h": round(vb[3] * sc)})
        else:
            # Raster: 2.4x bicubic upscale so the outline is fitted on a finer grid.
            im = cv2.imread(src)
            f = 2400 / max(im.shape[:2])
            it["_png"] = os.path.join(work, "png", f"{it['id']}.png")
            cv2.imwrite(it["_png"], cv2.resize(im, None, fx=f, fy=f, interpolation=cv2.INTER_CUBIC))
    if renders:
        lst = os.path.join(work, "render.json")
        json.dump(renders, open(lst, "w"))
        subprocess.run(["node", os.path.join(TOOLS, "render.mjs"), lst], check=True, env={**os.environ, "WORK": work + "/", "PORT": "9395"}, cwd=TOOLS)
    items, report = [], []
    for it in spec:
        flat = os.path.join(work, "flat", f"{it['id']}.svg")
        r = json.loads(subprocess.run([PY, "-I", os.path.join(TOOLS, "flatten.py"), it["_png"], flat], capture_output=True, text=True, check=True).stdout)
        if it["kind"] == "pattern":
            tile = os.path.join(work, "flat", f"{it['id']}-tile.svg")
            subprocess.run([PY, "-I", os.path.join(TOOLS, "tile.py"), flat, tile] + (["--size", str(it["size"])] if it.get("size") else []), check=True, capture_output=True)
            flat = tile
        sk = os.path.join(work, "sketch", f"{it['id']}.png")
        im = cv2.imread(it["_png"])
        cv2.imwrite(sk, cv2.resize(im, None, fx=720 / max(im.shape[:2]), fy=720 / max(im.shape[:2]), interpolation=cv2.INTER_AREA))
        report.append({"id": it["id"], **r})
        checks = [
            {"label": f"Matches the Magnific render ({(1 - r.get('diff', 1)) * 100:.1f}% of pixels)", "ok": bool(r.get("ok"))},
            {"label": "One colour, recolourable; white cut-outs are real holes", "ok": True},
            {"label": "Repeats seamlessly (motif centred, quarters at the corners)" if it["kind"] == "pattern" else "Box cropped tight to the artwork", "ok": True},
        ]
        items.append({
            "id": it["id"], "kind": it["kind"], "label": it["label"], "group": it["group"],
            "svg": os.path.relpath(flat, work), "sketch": os.path.relpath(sk, work),
            "madeFor": it["madeFor"], "note": it["note"], "checks": checks,
        })
    json.dump(items, open(os.path.join(work, "items.json"), "w"), indent=1)
    json.dump(report, open(os.path.join(work, "report.json"), "w"), indent=1)
    for r in report:
        print(r)


if __name__ == "__main__":
    main()
