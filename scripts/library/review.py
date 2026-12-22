#!/usr/bin/env python3
"""Send a batch of new library assets to the app's Asset review page, and read the owner's verdicts back.

    # items.json: [{"id": "01", "kind": "element", "label": "Blade strips", "group": "Side panels & frames",
    #               "svg": "rebuilt/01.svg", "sketch": "raw/01.png", "note": "...", "checks": [{"label": "...", "ok": true}]}]
    python3 -I scripts/library/review.py submit --id b20261216a --title "Side panels and spikes" items.json
    python3 -I scripts/library/review.py submit ... --out batch.json      # write the batch file only (tests, mock)
    python3 -I scripts/library/review.py decisions                        # every batch: verdicts and notes
    python3 -I scripts/library/review.py decisions b20261216a --json

Paths in items.json are relative to that file. SVGs are read as filled paths (absolute commands, any colours), moved
so their viewBox starts at 0,0. Sketches need Pillow (run with the image-to-svg venv python) and are shrunk to 360 px.
"""
from __future__ import annotations

import argparse
import base64
import io
import json
import os
import re
import shutil
import sys
import time
import xml.etree.ElementTree as ET
from pathlib import Path

APP_DIRS = ("SHUZEE", "garment-customizer")
SAFE_ID = re.compile(r"^[a-z0-9][a-z0-9-]{0,63}$")
KINDS = ("element", "background", "pattern")


def app_roots() -> list[Path]:
    if sys.platform == "darwin":
        base = Path.home() / "Library" / "Application Support"
    elif os.name == "nt":
        base = Path(os.environ.get("APPDATA", Path.home() / "AppData" / "Roaming"))
    else:
        base = Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config"))
    found = [base / d for d in APP_DIRS if (base / d).is_dir()]
    return found or [base / APP_DIRS[0]]


def review_dirs(override: str | None) -> list[Path]:
    return [Path(override)] if override else [r / "library" / "review" for r in app_roots()]


TOKEN = re.compile(r"[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?")
# Which arguments of each absolute command are x and y coordinates (arcs: only the end point).
COORDS = {"M": "xy", "L": "xy", "T": "xy", "H": "x", "V": "y", "C": "xyxyxy", "S": "xyxy", "Q": "xyxy", "A": "-----xy", "Z": ""}


def fmt(v: float) -> str:
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def shift_path(d: str, dx: float, dy: float) -> str:
    """Move an absolute-command path by (dx, dy). Relative commands are refused (they'd need resolving first)."""
    out: list[str] = []
    cmd = ""
    args: list[str] = []
    toks = TOKEN.findall(d)

    def flush() -> None:
        if not cmd:
            return
        pattern = COORDS[cmd]
        if not pattern:
            out.append(cmd)
            return
        n = len(pattern)
        if len(args) % n:
            raise ValueError(f"path command {cmd} has {len(args)} numbers")
        for i in range(0, len(args), n):
            vals = []
            for role, v in zip(pattern, args[i : i + n]):
                f = float(v)
                vals.append(fmt(f + dx) if role == "x" else fmt(f + dy) if role == "y" else fmt(f))
            out.append(cmd + " ".join(vals))

    for t in toks:
        if t.isalpha():
            flush()
            if t.upper() not in COORDS:
                raise ValueError(f"unsupported path command {t}")
            if t != t.upper() and t != "z":
                raise ValueError(f"relative path command {t}: export with absolute coordinates")
            cmd, args = t.upper(), []
        else:
            args.append(t)
    flush()
    return " ".join(out)


def read_svg(file: Path) -> dict:
    root = ET.parse(file).getroot()
    vb = [float(v) for v in re.split(r"[\s,]+", root.get("viewBox", "").strip()) if v]
    if len(vb) != 4 or vb[2] <= 0 or vb[3] <= 0:
        raise ValueError(f"{file}: needs a viewBox")
    by_color: dict[str, list[str]] = {}
    even: dict[str, bool] = {}
    for el in root.iter():
        if not el.tag.endswith("path") or not el.get("d"):
            continue
        color = (el.get("fill") or "#1c1917").lower()
        if color == "none":
            continue
        if not re.fullmatch(r"#[0-9a-f]{6}", color):
            raise ValueError(f"{file}: fill {color} is not a #rrggbb colour")
        by_color.setdefault(color, []).append(shift_path(el.get("d", ""), -vb[0], -vb[1]))
        even[color] = even.get(color, False) or el.get("fill-rule") == "evenodd"
    if not by_color:
        raise ValueError(f"{file}: no filled paths")
    groups = [{"color": c, "d": " ".join(ds), "original": c, "share": 0, **({"evenOdd": True} if even[c] else {})} for c, ds in by_color.items()]
    return {"vw": round(vb[2], 2), "vh": round(vb[3], 2), "groups": groups}


def sketch_url(file: Path) -> str:
    try:
        from PIL import Image  # type: ignore
    except ImportError:
        sys.exit("Sketches need Pillow: run with ~/.agents/skills/image-to-svg/.venv/bin/python -I")
    im = Image.open(file).convert("RGB")
    im.thumbnail((360, 360))
    buf = io.BytesIO()
    im.save(buf, "WEBP", quality=80)
    return "data:image/webp;base64," + base64.b64encode(buf.getvalue()).decode()


def build_batch(args: argparse.Namespace) -> dict:
    if not SAFE_ID.match(args.id):
        sys.exit("--id: lower-case letters, digits and dashes (e.g. b20261216a)")
    src = Path(args.items)
    base = src.parent
    items = []
    for raw in json.loads(src.read_text(encoding="utf-8")):
        it = {k: raw[k] for k in ("id", "kind", "label", "group") if k in raw}
        if not SAFE_ID.match(str(it.get("id", ""))) or it.get("kind") not in KINDS:
            sys.exit(f"bad item {raw.get('id')}: id and kind (element|background|pattern) needed")
        if it["kind"] == "pattern":
            art = read_svg(base / raw["svg"])
            it["tile"] = {"w": art["vw"], "h": art["vh"], "d": " ".join(g["d"] for g in art["groups"])}
        else:
            it["art"] = read_svg(base / raw["svg"])
        for k in ("note", "checks", "revises", "madeFor"):
            if raw.get(k):
                it[k] = raw[k]
        if raw.get("sketch"):
            it["sketch"] = sketch_url(base / raw["sketch"])
        items.append(it)
    return {
        "id": args.id,
        "title": args.title,
        "createdAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        **({"summary": args.summary} if args.summary else {}),
        "items": items,
    }


def submit(args: argparse.Namespace) -> int:
    batch = build_batch(args)
    text = json.dumps(batch, indent=1)
    if args.out:
        Path(args.out).write_text(text, encoding="utf-8")
        print(f"wrote {args.out} ({len(batch['items'])} items)")
        return 0
    for d in review_dirs(args.dir):
        folder = d / batch["id"]
        if (folder / "decisions.json").exists() and not args.replace:
            sys.exit(f"{folder} already has verdicts; use a new --id (or --replace to start it over)")
        if args.replace and folder.exists():
            shutil.rmtree(folder)
        folder.mkdir(parents=True, exist_ok=True)
        tmp = folder / "batch.json.tmp"
        tmp.write_text(text, encoding="utf-8")
        tmp.replace(folder / "batch.json")
        print(f"sent {len(batch['items'])} items to {folder}")
    print("Open the app: Admin > Review.")
    return 0


def decisions(args: argparse.Namespace) -> int:
    report = []
    for d in review_dirs(args.dir):
        if not d.is_dir():
            continue
        for folder in sorted(d.iterdir()):
            if args.batch and folder.name != args.batch:
                continue
            bf = folder / "batch.json"
            if not bf.exists():
                continue
            batch = json.loads(bf.read_text(encoding="utf-8"))
            df = folder / "decisions.json"
            dec = json.loads(df.read_text(encoding="utf-8")) if df.exists() else {}
            report.append({"dir": str(d), "batch": batch["id"], "title": batch["title"], "items": [
                {"id": it["id"], "name": it["label"], "label": it["label"], "group": it["group"], **dec.get(it["id"], {"status": "open"})} for it in batch["items"]
            ]})
    if args.json:
        print(json.dumps(report, indent=1))
        return 0
    if not report:
        print("No review batches found.")
    for b in report:
        print(f"\n{b['batch']}  {b['title']}  ({b['dir']})")
        for it in b["items"]:
            name = it["name"]
            extra = []
            if it["label"] != name:
                extra.append(f"renamed to {it['label']}")
            if it.get("added"):
                extra.append(f"in library as {it['added']}")
            print(f"  {it['id']:>4}  {it['status']:<9} {name} [{it.get('group')}]" + (f"  ({'; '.join(extra)})" if extra else ""))
            if it.get("note"):
                print(f"        note: {it['note']}")
    return 0


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    s = sub.add_parser("submit", help="send a batch to the app")
    s.add_argument("items", help="items.json")
    s.add_argument("--id", required=True)
    s.add_argument("--title", required=True)
    s.add_argument("--summary", default="")
    s.add_argument("--out", help="write the batch file here instead of sending it")
    s.add_argument("--dir", help="review folder (default: the app's on this computer)")
    s.add_argument("--replace", action="store_true", help="overwrite a batch that already has verdicts")
    d = sub.add_parser("decisions", help="show the owner's verdicts")
    d.add_argument("batch", nargs="?")
    d.add_argument("--json", action="store_true")
    d.add_argument("--dir")
    args = ap.parse_args()
    return submit(args) if args.cmd == "submit" else decisions(args)


if __name__ == "__main__":
    sys.exit(main())
