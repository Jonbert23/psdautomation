"""Make the uploaded elements, backgrounds and patterns part of the built-in asset catalogue.

The template admin's uploads (Import designs) are kept per computer in `imported-library.json`. This copies the
elements, backgrounds and patterns saved from them into `shared/uploadedAssets.ts`, so they ship with the app, show
in the Studio for everyone, and can be used by original designs like any `es-ref-…` shape or `es-tx-…` pattern.

    python -I scripts/library/promote_uploads.py            # write shared/uploadedAssets.ts from this computer's uploads
    python -I scripts/library/promote_uploads.py --dry      # only report what would be written
    python -I scripts/library/promote_uploads.py --file P   # read another computer's imported-library.json

Ids are stable: `es-up-e-<id>` (element), `es-up-b-<id>` (background), `es-up-p-<id>` (pattern), where <id> is the
uploaded item's own id without its prefix. Assets already promoted keep their place; new uploads are added. The app
hides an uploaded item once it is built in, so nothing shows twice.

Each asset records the upload (template) it was saved with, matched by save time: an upload's pieces are saved in
the same moment as its template. Pieces saved without a template keep `upload: null`.
"""

from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "shared" / "uploadedAssets.ts"
sys.path.insert(0, str(Path(__file__).resolve().parent))
from uploads import library_file  # noqa: E402

NUM = re.compile(r"-?(?:\d+\.\d*|\.\d+|\d+)(?:e[-+]?\d+)?", re.I)


def rounded(d: str, places: int) -> str:
    """Coordinates rounded to `places` decimals (invisible at these sizes; about halves the file)."""
    def fix(m: re.Match) -> str:
        v = round(float(m.group(0)), places)
        s = f"{v:.{places}f}" if places else str(int(round(v)))
        if "." in s:
            s = s.rstrip("0").rstrip(".")
        return "0" if s in ("-0", "") else s
    return NUM.sub(fix, d)


def slim_art(art: dict) -> dict:
    # Whole drawing units are about 1/2000 of the panel on artboard-sized art; keep one decimal on small art.
    places = 0 if max(art["vw"], art["vh"]) >= 1000 else 1
    groups = []
    for g in art["groups"]:
        g = dict(g)
        g["d"] = rounded(g["d"], places)
        if g.get("clips"):
            g["clips"] = [rounded(c, places) for c in g["clips"]]
        groups.append(g)
    return {"vw": art["vw"], "vh": art["vh"], "groups": groups}


def stamp(item_id: str) -> int:
    return int(item_id.split("_")[1], 36)


def short(item_id: str) -> str:
    return "-".join(item_id.split("_")[1:])


def main() -> None:
    args = sys.argv[1:]
    dry = "--dry" in args
    path = library_file(args[args.index("--file") + 1] if "--file" in args else None)
    lib = json.loads(path.read_text())
    templates = sorted(((stamp(t["id"]), t["id"], t["name"]) for t in lib.get("templates", [])))
    named_saves = sorted({(stamp(p["id"]), re.sub(r" repeat \d+$", "", p["label"])) for p in lib.get("patterns", []) if re.search(r" repeat \d+$", p["label"])})

    def upload_of(item_id: str, label: str) -> tuple[str | None, str | None]:
        # Patterns are named after their design ("<design> repeat 2"); pieces were saved a moment before it.
        for _, tid, name in templates:
            if label.startswith(name + " repeat"):
                return tid, name
        t = stamp(item_id)
        for ts, tid, name in templates:
            if 0 <= ts - t <= 1500:
                return tid, name
        # Saved without a template: its patterns, saved in the same moment, still carry the design's name.
        m = re.match(r"(.+?) repeat \d+$", label)
        if m:
            return None, m.group(1)
        for ts, name in named_saves:
            if abs(ts - t) <= 1500:
                return None, name
        return None, None

    elements, backgrounds, patterns = [], [], []
    for s in lib.get("shapes", []):
        up, design = upload_of(s["id"], s["label"])
        o = {"id": f"es-up-e-{short(s['id'])}", "label": s["label"], "group": s["group"], "path": s.get("path", ""),
             "square": bool(s.get("square")), "from": s["id"], "upload": up, "design": design}
        if s.get("box"):
            o["box"] = {k: round(v, 5) for k, v in s["box"].items()}
        if s.get("color"):
            o["color"] = s["color"]
        if s.get("art"):
            o["art"] = slim_art(s["art"])
        elements.append(o)
    for b in lib.get("backgrounds", []):
        up, design = upload_of(b["id"], b["label"])
        backgrounds.append({"id": f"es-up-b-{short(b['id'])}", "label": b["label"], "group": b["group"], "from": b["id"],
                            "upload": up, "design": design, "art": slim_art(b["art"])})
    for p in lib.get("patterns", []):
        # Only repeats cut from the designs themselves. Swatches merely stored in a file (Illustrator's stock
        # "10 dpi 20%", "USGS …", "Willow Branch"…) are the drawing program's, not the design's: not built in.
        if not re.search(r" repeat \d+$", p["label"]):
            continue
        up, design = upload_of(p["id"], p["label"])
        # id first: build.py and this script find generated rows by their leading '{"id": "es-up-'.
        o = {"id": f"es-up-p-{short(p['id'])}"}
        o.update({k: v for k, v in p.items() if k not in ("id", "imported")})
        o.update({"from": p["id"], "upload": up, "design": design})
        patterns.append(o)

    # Keep earlier promotions (an upload deleted later stays built in).
    if OUT.exists():
        old = {"e": {}, "b": {}, "p": {}}
        for line in OUT.read_text().splitlines():
            s = line.strip().rstrip(",")
            if s.startswith('{"id": "es-up-'):
                o = json.loads(s)
                old[o["id"][6]][o["id"]] = o
        for kind, now in (("e", elements), ("b", backgrounds), ("p", patterns)):
            have = {o["id"] for o in now}
            now.extend(o for i, o in old[kind].items() if i not in have)

    def block(name: str, typ: str, items: list) -> str:
        rows = ",\n".join("  " + json.dumps(o, separators=(", ", ": ")) for o in items)
        return f"export const {name}: {typ}[] = [\n{rows}\n];\n"

    text = (
        "// Generated by scripts/library/promote_uploads.py from the template admin's uploads; do not edit by hand.\n"
        "// The elements, backgrounds and patterns saved from uploaded EPS/SVG designs, built in so they ship with the app\n"
        "// and can be used by original designs (ids es-up-e-…, es-up-b-…, es-up-p-…).\n"
        'import type { BackgroundDef, PatternDef, ShapeDef } from "./elements";\n\n'
        "/** Where an uploaded asset came from: the item's id on the uploading computer and the upload (template) it was saved with. */\n"
        "export interface UploadSource { from: string; upload: string | null; design: string | null }\n\n"
        + block("UPLOADED_SHAPES", "(ShapeDef & UploadSource)", elements) + "\n"
        + block("UPLOADED_BACKGROUNDS", "(BackgroundDef & UploadSource)", backgrounds) + "\n"
        + block("UPLOADED_PATTERNS", "(PatternDef & UploadSource)", patterns)
    )
    loose = sum(1 for o in elements + backgrounds + patterns if not o["upload"] and o["design"])
    unknown = sum(1 for o in elements + backgrounds + patterns if not o["design"])
    print(f"{len(elements)} elements, {len(backgrounds)} backgrounds, {len(patterns)} patterns "
          f"({loose} from designs saved without a template, {unknown} from an unknown design); {len(text) / 1e6:.1f} MB")
    if not dry:
        OUT.write_text(text)
        print(f"wrote {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
