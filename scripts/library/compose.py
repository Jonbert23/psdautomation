"""Build original-design recipes from library pieces: native placement, moved/scaled/flipped, with mirrored pairs.

  compose.py <recipes.py> <out dir>    run a recipe module (defines RECIPES = {id: recipe}) and render each,
                                      writing <id>.json and <id>.png (with --zones outlines in <id>-z.png)
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import render as R  # noqa: E402


def native(sid):
    e = R.ELS[sid]
    P = R.subpaths(e["d"])
    x0, x1, y0, y1 = R.bounds(P)
    return [round(x0 / 100, 4), round(y0 / 125, 4), round((x1 - x0) / 100, 4), round((y1 - y0) / 125, 4)], bool(e.get("mirror"))


def piece(sid, fill, box=None, dx=0.0, dy=0.0, sx=1.0, sy=1.0, flip=False, rotation=0, opacity=None, mirror=None, **extra):
    """A library piece at its own place (or `box`), moved by dx/dy and scaled about its top-left by sx/sy.
    Pieces drawn for the left side get their mirrored copy unless mirror=False."""
    sid = sid if sid.startswith("es-") else "es-ref-" + sid
    nb, nm = native(sid)
    b = list(box or nb)
    b = [round(b[0] + dx, 4), round(b[1] + dy, 4), round(b[2] * sx, 4), round(b[3] * sy, 4)]
    l = {"shape": sid, "box": b, "fill": fill, **({"flip": True} if flip else {}), **({"rotation": rotation} if rotation else {}), **({"opacity": opacity} if opacity is not None else {}), **extra}
    if mirror if mirror is not None else nm:
        x, y, w, h = b
        return [l, {**l, "box": [round(1 - x - w, 4), y, w, h], "flip": not flip, **({"rotation": -rotation} if rotation else {})}]
    return [l]


def tex(pattern, ink, opacity, size=None, box=(0, 0, 1, 1), fade=None, angle=None, shape=None):
    pattern = pattern if pattern.startswith("es-") else "es-tx-" + pattern
    l = {"pattern": pattern, "ink": ink, "opacity": opacity, "box": list(box)}
    if size is not None:
        l["size"] = size
    if fade is not None:
        l["fade"] = ["opacity", fade]
    if angle is not None:
        l["angle"] = angle
    if shape:
        l["shape"] = shape
    return [l]


if __name__ == "__main__":
    ns = {"piece": piece, "tex": tex}
    exec(open(sys.argv[1]).read(), ns)
    out = Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    only = sys.argv[3].split(",") if len(sys.argv) > 3 else None
    for rid, rec in ns["RECIPES"].items():
        if only and rid not in only:
            continue
        (out / f"{rid}.json").write_text(json.dumps(rec, indent=1))
        R.render_recipe(rec, out / f"{rid}.png", 6)
        print("rendered", rid, len(rec["layers"]), "layers")
