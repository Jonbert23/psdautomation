#!/usr/bin/env python3
"""Queue designs and assets for the online library, from the terminal.

The terminal never holds the publishing credentials: this writes a "publish these" list into the app's outbox, and
the template admin publishes it from the app (Online library page: "Queued from the terminal"). Subscribers then get
the items at their next sync.

    python3 -I scripts/library/publish.py O031 O032 O033      # originals (their uploaded assets come along)
    python3 -I scripts/library/publish.py --asset es-up-e-mxoipft9-71nv2t
    python3 -I scripts/library/publish.py --uploads           # every uploaded asset in this version of the app
    python3 -I scripts/library/publish.py O034 --dry          # show what would be queued, write nothing

Options: --outbox DIR (default: the app's own folder on this computer), --label NAME (part of the file name).
"""
from __future__ import annotations

import argparse
import json
import os
import re
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LIBRARY = ROOT / "docs" / "design-library" / "library.json"
UPLOADS = ROOT / "shared" / "uploadedAssets.ts"
CATALOG = ROOT / "docs" / "design-library" / "assets" / "catalog.json"
SAFE_ID = re.compile(r"^[a-z0-9][a-z0-9_.-]{1,159}$", re.I)
# Electron's data folder for this app: "SHUZEE" when installed (electron-builder's productName), "garment-customizer"
# when run from source (npm run dev).
APP_DIRS = ("SHUZEE", "garment-customizer")


def default_outboxes() -> list[Path]:
    """The outbox of every copy of the app on this computer (installed and/or dev); the installed one if neither ran."""
    if sys.platform == "darwin":
        base = Path.home() / "Library" / "Application Support"
    elif os.name == "nt":
        base = Path(os.environ.get("APPDATA", Path.home() / "AppData" / "Roaming"))
    else:
        base = Path(os.environ.get("XDG_CONFIG_HOME", Path.home() / ".config"))
    found = [base / d / "library" / "outbox" for d in APP_DIRS if (base / d).is_dir()]
    return found or [base / APP_DIRS[0] / "library" / "outbox"]


def kind_of(asset_id: str) -> str | None:
    return {"e": "element", "b": "background", "p": "pattern"}.get(asset_id[6:7]) if asset_id.startswith("es-up-") else None


def uploaded_ids() -> list[str]:
    return re.findall(r'\{"id": "(es-up-[a-z]-[^"]+)"', UPLOADS.read_text(encoding="utf-8"))


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("originals", nargs="*", help="original design ids, e.g. O031")
    ap.add_argument("--asset", action="append", default=[], help="an uploaded asset id (es-up-…); repeatable")
    ap.add_argument("--uploads", action="store_true", help="queue every uploaded asset in this version of the app")
    ap.add_argument("--creature", action="store_true", help="allow creature art named with --asset (it stays flagged)")
    ap.add_argument("--outbox", type=Path, default=None)
    ap.add_argument("--label", default="")
    ap.add_argument("--dry", action="store_true", help="show what would be queued; write nothing")
    a = ap.parse_args()

    originals = {o["id"]: o for o in json.loads(LIBRARY.read_text(encoding="utf-8")).get("originals", [])}
    known_assets = set(uploaded_ids())
    # Mascot or creature art (build.py flags it): the --uploads sweep leaves it out; naming one asks for --creature.
    creature = {u["id"] for u in json.loads(CATALOG.read_text(encoding="utf-8")).get("uploads", []) if u.get("creature")} if CATALOG.exists() else set()
    rows: list[dict] = []
    seen: set[tuple[str, str]] = set()
    problems: list[str] = []

    def add(kind: str, item_id: str, why: str) -> None:
        key = ("template" if kind == "template" else "asset", item_id)
        if key in seen:
            return
        if not SAFE_ID.match(item_id):
            problems.append(f"{item_id}: not a valid library id")
            return
        seen.add(key)
        row = {"type": key[0], "id": item_id}
        if key[0] == "asset":
            row["kind"] = kind
        rows.append(row)
        print(f"  {key[0]:<8} {item_id:<44} {why}")

    for ref in a.originals:
        ref = ref.upper()
        o = originals.get(ref)
        if not o:
            problems.append(f"{ref}: no such original (run build.py after adding it)")
            continue
        # Its uploaded assets first (the app would add them anyway: a template can't go online without them).
        for asset in o.get("assets", []):
            k = kind_of(asset)
            if k:
                if asset in known_assets:
                    add(k, asset, f"used by {ref}")
                else:
                    problems.append(f"{asset} (used by {ref}): not in shared/uploadedAssets.ts")
        add("template", o["template"], f"{ref} {o.get('name', '')}")

    for asset in a.asset + (sorted(known_assets - creature) if a.uploads else []):
        k = kind_of(asset)
        if not k or asset not in known_assets:
            problems.append(f"{asset}: not an uploaded asset in this version of the app")
            continue
        if asset in creature and not a.creature:
            problems.append(f"{asset}: creature art; add --creature to queue it anyway")
            continue
        add(k, asset, "asset (creature art)" if asset in creature else "asset")

    for p in problems:
        print(f"  ! {p}", file=sys.stderr)
    if not rows:
        print("Nothing to queue.", file=sys.stderr)
        return 1
    if a.dry:
        print(f"Dry run: {len(rows)} item(s) would be queued.")
        return 0 if not problems else 2

    label = re.sub(r"[^a-z0-9-]+", "-", (a.label or "-".join(a.originals) or "assets").lower()).strip("-")[:40] or "items"
    name = f"{time.strftime('%Y%m%d-%H%M%S')}-{label}.json"
    for outbox in [a.outbox] if a.outbox else default_outboxes():
        outbox.mkdir(parents=True, exist_ok=True)
        tmp = outbox / f".{name}.tmp"
        tmp.write_text(json.dumps(rows, indent=1) + "\n", encoding="utf-8")
        tmp.replace(outbox / name)  # the app never reads a half-written list
        print(f"Queued {len(rows)} item(s): {outbox / name}")
    print("Publish them from the app: Online library > Queued from the terminal.")
    return 0 if not problems else 2


if __name__ == "__main__":
    sys.exit(main())
