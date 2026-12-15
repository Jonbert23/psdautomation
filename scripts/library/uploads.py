"""Uploaded EPS/SVG designs, for study by the Design Knowledge Library.

Every design the template admin imports (Import designs page) is kept by the app in `imported-library.json`, as
vector paths. Each one is studied and written up as a reference (`references/R###.json` with
`source.upload` = the template's id), so the library learns from every upload.

    python -I scripts/library/uploads.py                 # list the uploads not studied yet
    python -I scripts/library/uploads.py --all           # list every upload, studied or not
    python -I scripts/library/uploads.py study ID OUT    # render an upload to OUT/ and print its measurements
    python -I scripts/library/uploads.py rename ID NAME  # rename an upload and everything saved from it (app closed)
    python -I scripts/library/uploads.py ... --file PATH # read another computer's imported-library.json

Rendering uses headless Chrome to turn the written SVG into PNG at its true proportions; without Chrome only the SVG
files are written (open them in a browser).
"""

from __future__ import annotations

import json
import os
import shutil
import subprocess
import sys
from collections import Counter
from pathlib import Path
from xml.sax.saxutils import escape

LIB = Path(__file__).resolve().parents[2] / "docs" / "design-library"
APP = "garment-customizer"


def library_file(arg: str | None) -> Path:
    if arg:
        return Path(arg).expanduser()
    home = Path.home()
    if sys.platform == "darwin":
        return home / "Library" / "Application Support" / APP / "imported-library.json"
    if sys.platform.startswith("win"):
        return Path(os.environ.get("APPDATA", home / "AppData" / "Roaming")) / APP / "imported-library.json"
    return home / ".config" / APP / "imported-library.json"


def studied() -> dict[str, str]:
    """Upload id -> the reference that studied it."""
    out = {}
    for f in sorted((LIB / "references").glob("R*.json")):
        r = json.loads(f.read_text())
        src = r.get("source")
        if isinstance(src, dict) and src.get("upload"):
            out[src["upload"]] = r["id"]
    return out


def uploads(lib: dict) -> list[dict]:
    """One entry per uploaded design (a template), with the elements, patterns and backgrounds saved from it."""
    out = []
    for t in lib.get("templates", []):
        name = t.get("name", "")
        kin = lambda items: [x for x in items if (x.get("label") or x.get("name") or "").startswith(name + " ")]  # noqa: E731
        out.append({
            "id": t["id"],
            "name": name,
            "group": t.get("group"),
            "colors": t.get("colors", []),
            "parts": list((t.get("snapshot") or {}).keys()),
            "elements": kin(lib.get("shapes", [])),
            "patterns": kin(lib.get("patterns", [])),
            "backgrounds": kin(lib.get("backgrounds", [])),
            "template": t,
        })
    return out


def svg_of(part: dict) -> tuple[str, float, float]:
    """The part's vector layers as one SVG in the first layer's drawing units (whole-panel art)."""
    layers = [l for l in part.get("layers", []) if l.get("kind") == "vector" and not l.get("hidden")]
    if not layers:
        return "", 0, 0
    vw, vh = layers[0]["vw"], layers[0]["vh"]
    defs, body, n = [], [], 0
    bg = part.get("background")
    if bg:
        body.append(f'<rect width="{vw}" height="{vh}" fill="{bg}"/>')
    for l in layers:
        flip = ' transform="translate({0} 0) scale(-1 1)"'.format(vw) if l.get("flipX") else ""
        body.append(f"<g{flip} opacity=\"{l.get('opacity', 1)}\">")
        for g in l["groups"]:
            clip = ""
            for c in g.get("clips") or []:
                n += 1
                defs.append(f'<clipPath id="c{n}"><path d="{escape(c)}"/></clipPath>')
                clip += f'<g clip-path="url(#c{n})">'
            paint = (f'fill="none" stroke="{g["color"]}" stroke-width="{g["stroke"]}" stroke-linecap="round" stroke-linejoin="round"'
                     if g.get("stroke") else f'fill="{g["color"]}" fill-rule="{"evenodd" if g.get("evenOdd") else "nonzero"}"')
            op = f' opacity="{g["opacity"]}"' if g.get("opacity") is not None else ""
            shapes = [f'<path d="{escape(g["d"])}" {paint}{op}/>']
            for dx, dy in g.get("at") or []:
                shapes.append(f'<path transform="translate({dx} {dy})" d="{escape(g["d"])}" {paint}{op}/>')
            body.append(clip + "".join(shapes) + "</g>" * len(g.get("clips") or []))
        body.append("</g>")
    svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {vw} {vh}" width="{vw}" height="{vh}">'
           f'<defs>{"".join(defs)}</defs>{"".join(body)}</svg>')
    return svg, vw, vh


CHROME = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    "google-chrome",
    "chromium",
]


def rasterise(svg_path: Path, vw: float, vh: float, width: int = 900) -> Path | None:
    """PNG of the SVG at its own proportions, drawn by headless Chrome (the same engine family as the app)."""
    exe = next((c for c in CHROME if Path(c).exists() or shutil.which(c)), None)
    if not exe:
        return None
    h = round(width * vh / vw)
    html = svg_path.with_suffix(".html")
    html.write_text(f'<!doctype html><style>html,body{{margin:0}}img{{display:block;width:{width}px;height:{h}px}}</style><img src="{svg_path.name}">')
    png = svg_path.with_suffix(".png")
    subprocess.run([exe, "--headless=new", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files", f"--screenshot={png}",
                    f"--window-size={width},{h}", html.resolve().as_uri()], capture_output=True, timeout=180)
    html.unlink(missing_ok=True)
    return png if png.exists() else None


def palette(png: Path, top: int = 8) -> list[tuple[str, float]]:
    """Main colours by share of the picture."""
    from PIL import Image

    im = Image.open(png).convert("RGB")
    im.thumbnail((300, 300))
    px = list(im.getdata())
    counts = Counter((r // 8 * 8, g // 8 * 8, b // 8 * 8) for r, g, b in px)
    total = sum(counts.values())
    return [("#%02x%02x%02x" % c, round(k / total, 3)) for c, k in counts.most_common(top)]


def layer_summary(part: dict) -> list[str]:
    out = []
    for l in part.get("layers", []):
        if l.get("kind") != "vector":
            out.append(f"{l.get('name')} ({l.get('kind')})")
            continue
        cols = Counter(g["color"].lower() for g in l["groups"])
        extra = []
        if any(g.get("stroke") for g in l["groups"]):
            extra.append("outlines")
        if any(g.get("opacity") is not None and g["opacity"] < 1 for g in l["groups"]):
            extra.append("see-through")
        if any(g.get("clips") for g in l["groups"]):
            extra.append("clipped")
        if any(g.get("at") for g in l["groups"]):
            extra.append("repeats")
        out.append(f"{l.get('name')}: {len(l['groups'])} shapes, colours {', '.join(c for c, _ in cols.most_common(6))}" + (f" [{', '.join(extra)}]" if extra else ""))
    return out


def study(u: dict, out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    print(f"{u['name']}  ({u['id']}, {u['group']})")
    print(f"  colours on record: {', '.join(u['colors'])}")
    for part, pd in (u["template"].get("snapshot") or {}).items():
        svg, vw, vh = svg_of(pd)
        if not svg:
            continue
        f = out / f"{u['id']}-{part}.svg"
        f.write_text(svg)
        png = rasterise(f, vw, vh)
        print(f"  {part}: {vw:.0f} x {vh:.0f} units -> {png or f}")
        for line in layer_summary(pd):
            print(f"    {line}")
        if png:
            print("    palette: " + ", ".join(f"{h} {s:.0%}" for h, s in palette(png)))
    for kind in ("elements", "patterns", "backgrounds"):
        if u[kind]:
            print(f"  saved {kind}: " + ", ".join((x.get("label") or x.get("name")) for x in u[kind]))


def rename(path: Path, lib: dict, u: dict, new: str) -> None:
    """Renames the upload's template, its layers and the elements, patterns and backgrounds saved from it.

    Run it with the app closed: the app keeps the library in memory and would write the old names back.
    """
    old = u["name"]
    swap = lambda text: new + text[len(old):] if isinstance(text, str) and (text == old or text.startswith(old + " ")) else text  # noqa: E731
    stamp = __import__("time").strftime("%Y%m%d-%H%M%S")
    backup = path.with_name(path.name + f".before-rename-{stamp}-{u['id']}.bak")
    k = 2
    while backup.exists():
        backup = path.with_name(path.name + f".before-rename-{stamp}-{u['id']}-{k}.bak")
        k += 1
    shutil.copy2(path, backup)
    t = next(x for x in lib["templates"] if x["id"] == u["id"])
    t["name"] = new
    for part in (t.get("snapshot") or {}).values():
        for layer in part.get("layers", []):
            layer["name"] = swap(layer.get("name"))
    for layer in t.get("layers", []):
        layer["name"] = swap(layer.get("name"))
    n = 0
    for kind, key in (("shapes", "label"), ("patterns", "label"), ("backgrounds", "label")):
        for item in lib.get(kind, []):
            for k in (key, "name"):
                if k in item and swap(item[k]) != item[k]:
                    item[k] = swap(item[k])
                    n += 1
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(lib))
    tmp.replace(path)
    print(f"Renamed {old!r} to {new!r} and {n} saved pieces. Backup: {backup}")


def main(argv: list[str]) -> int:
    file_arg = None
    if "--file" in argv:
        i = argv.index("--file")
        file_arg = argv[i + 1]
        del argv[i : i + 2]
    path = library_file(file_arg)
    if not path.exists():
        print(f"No uploads yet: {path} does not exist.")
        return 0
    ups = uploads(json.loads(path.read_text()))
    done = studied()
    if argv[:1] == ["study"]:
        if len(argv) < 3:
            print("usage: uploads.py study ID OUTDIR")
            return 2
        hit = [u for u in ups if u["id"] == argv[1] or u["name"] == argv[1]]
        if not hit:
            print(f"No upload {argv[1]!r}.")
            return 1
        study(hit[0], Path(argv[2]))
        return 0
    if argv[:1] == ["rename"]:
        if len(argv) < 3:
            print("usage: uploads.py rename ID NAME")
            return 2
        lib = json.loads(path.read_text())
        hit = [u for u in uploads(lib) if u["id"] == argv[1] or u["name"] == argv[1]]
        if not hit:
            print(f"No upload {argv[1]!r}.")
            return 1
        rename(path, lib, hit[0], " ".join(argv[2:]).strip())
        return 0
    show_all = "--all" in argv
    todo = [u for u in ups if u["id"] not in done]
    print(f"{len(ups)} uploads in {path}; {len(ups) - len(todo)} studied, {len(todo)} to study.")
    for u in ups if show_all else todo:
        mark = f"studied in {done[u['id']]}" if u["id"] in done else "TO STUDY"
        print(f"  {u['id']}  {u['name']:<24} parts {', '.join(u['parts'])}; {len(u['elements'])} elements, "
              f"{len(u['patterns'])} patterns, {len(u['backgrounds'])} backgrounds  [{mark}]")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
