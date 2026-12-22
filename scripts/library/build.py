"""Build the Design Knowledge Library (docs/design-library).

  python -I scripts/library/build.py            check every record, then write the catalogue and the documents
  python -I scripts/library/build.py --check    check only, write nothing

What it does:
  1. Reads shared/esportsArt.ts and writes assets/catalog.json + ASSETS.md: every shape (es-ref-…) and pattern
     (es-tx-…) we own. These are the only materials an original design may use.
  2. Checks references/R###.json, techniques/*.jsonl and originals/O###.json against SCHEMA.md: vocabulary words,
     asset IDs, required fields.
  3. Guards the knowledge: every technique ID ever seen is listed in .known-ids; if one has disappeared the build
     stops. Knowledge is only ever added or refined, never lost.
  4. Writes the readable views: INDEX.md, the seven category documents, ORIGINALS.md and library.json.
"""
from __future__ import annotations

import json
import re
import sys
from collections import Counter, defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
LIB = ROOT / "docs" / "design-library"
ART = ROOT / "shared" / "esportsArt.ts"
UPLOADED = ROOT / "shared" / "uploadedAssets.ts"
# Reference tags that mark a mascot or creature design, and single uploaded assets found by eye to be creature art.
CREATURE_TAGS = {"mascot", "creature", "animal", "dragon", "eagle", "panther", "big-cat", "beast", "lion", "tiger", "wolf", "bear", "snake"}
CREATURE_ASSETS: set[str] = set()

V = {
    "family": "aggressive-blade tech-hud geometric-panel sweep-flow grunge-distressed halftone-pop camo-organic ornamental shard-burst stripe-classic fire-energy pattern-allover",
    "moods": "aggressive fast technical premium playful heritage clean raw calm bold elegant dark bright organic futuristic retro",
    "layout": "v-yoke side-frames center-spine diagonal-sash split-field hem-rise collar-drop chest-band radial-burst allover-field corner-anchor framed-shield stacked-bands asymmetric-sweep",
    "symmetry": "mirror near-mirror asymmetric rotational none",
    "scheme": "monochrome analogous complementary split-complementary triadic neutral-plus-accent two-tone multi",
    "value": "dark-base light-base mid-base split-value",
    "prole": "base accent secondary highlight shadow line texture lettering",
    "kind": "hex halftone pinstripe stripe chevron grid cube triangle dot topo camo marble grunge scratch graffiti shard circuit maze wave ornament weave noise other",
    "erole": "hero support accent line frame field texture",
    "category": "styles composition patterns elements colors combinations unique",
    "quality": "excellent good weak",
}
V = {k: set(v.split()) for k, v in V.items()}
CATS = [
    ("styles", "STY", "Design styles", "Overall visual identity and aesthetics."),
    ("composition", "COMP", "Composition techniques", "Layouts, positioning, symmetry and visual balance."),
    ("patterns", "PAT", "Pattern techniques", "How patterns are arranged, layered, scaled and distributed."),
    ("elements", "ELEM", "Element usage", "How individual graphics, shapes, textures and decorative elements are used."),
    ("colors", "COL", "Color systems", "Colour combinations, contrast, gradients and colour distribution."),
    ("combinations", "COMBO", "Design combinations", "Effective combinations of existing elements and patterns."),
    ("unique", "UNQ", "Unique techniques", "Distinctive design approaches worth reusing."),
]
PREFIX = {c: p for c, p, _, _ in CATS}

errors: list[str] = []


def err(where: str, msg: str) -> None:
    errors.append(f"{where}: {msg}")


def slug(s: str) -> str:
    return re.sub(r"^-|-$", "", re.sub(r"[^a-z0-9]+", "-", s.lower()))


# ───────── 1. Asset catalogue ─────────

def family_stem(label: str) -> str:
    s = re.sub(r"\s*\d+%$", "", label)
    s = re.sub(r"\s+(fade|step|level)?\s*\d+$", "", s, flags=re.I)
    s = re.sub(r"\s+(fade|step|level)$", "", s, flags=re.I)
    return s.strip()


def catalogue() -> dict:
    elements, tiles = [], []
    for line in ART.read_text().splitlines():
        s = line.strip().rstrip(",")
        if not s.startswith('{"id"'):
            continue
        o = json.loads(s)
        o.pop("d", None)
        (tiles if "category" in o else elements).append(o)
    designs: dict[int, dict] = {}
    for e in elements:
        d = designs.setdefault(e["n"], {"design": e["n"], "pieces": []})
        if e["part"] == "":
            d["name"] = e["label"]
            d["colors"] = e.get("colors")
            d["texture"] = e.get("texture")
        d["pieces"].append({
            "id": f"es-ref-{e['id']}", "label": e["label"], "group": e["group"], "role": e["role"], "z": e["z"],
            "mirror": e.get("mirror"), "opacity": e.get("opacity"), "box": e["box"], "square": e["square"],
        })
    used, names = set(), {}
    for n in sorted(designs):
        name = designs[n].get("name", f"Design {n}")
        name = re.sub(r"\b\w", lambda m: m.group(0).upper(), name)
        while name in used:
            name += " II"
        used.add(name)
        designs[n]["template"] = f"es-{slug(name)}"
        names[n] = name
    # Combined elements (shared/esportsElements.ts REF_SETS): the pieces of one design that make one motif, named
    # alike but for a step or fade number, offered as one element `es-set-<first piece>`. Same rule as familyStem().
    fams: dict[tuple, list] = {}
    for e in elements:
        fams.setdefault((e["n"], family_stem(e["label"])), []).append(e)
    sets = []
    for (n, stem), members in fams.items():
        if len(members) < 2:
            continue
        sets.append({"id": f"es-set-{members[0]['id']}", "design": n, "label": stem, "group": members[0]["group"],
                     "pieces": [f"es-ref-{m['id']}" for m in members]})
    # The elements, backgrounds and patterns saved from the owner's uploads (scripts/library/promote_uploads.py).
    uploads = []
    if UPLOADED.exists():
        refs_by_upload, creature_uploads = {}, set()
        for f in sorted((LIB / "references").glob("R*.json")):
            try:
                r = json.loads(f.read_text())
            except json.JSONDecodeError:
                continue
            if isinstance(r.get("source"), dict) and r["source"].get("upload"):
                refs_by_upload[r["source"]["upload"]] = r["id"]
                # A mascot or creature design: its pieces may be animal parts, never used in originals (owner rule 9).
                if CREATURE_TAGS & set(r.get("tags", [])):
                    creature_uploads.add(r["source"]["upload"])
        for line in UPLOADED.read_text().splitlines():
            s = line.strip().rstrip(",")
            if not s.startswith('{"id": "es-up-'):
                continue
            o = json.loads(s)
            kind = {"e": "element", "b": "background", "p": "pattern"}[o["id"][6]]
            art = o.get("art")
            u = {"id": o["id"], "kind": kind, "label": o["label"], "group": o.get("group") or o.get("category"),
                 "design": o.get("design"), "upload": o.get("upload"), "ref": refs_by_upload.get(o.get("upload")),
                 "creature": o.get("upload") in creature_uploads or o["id"] in CREATURE_ASSETS}
            if kind == "element":
                u["box"] = o.get("box")
                u["colors"] = sorted({g["color"] for g in art["groups"]}) if art else ([o["color"]] if o.get("color") else [])
            elif kind == "background":
                u["colors"] = sorted({g["color"] for g in art["groups"]})
            else:
                u["scale"], u["angle"] = o.get("scale"), o.get("angle")
            uploads.append(u)
    return {
        "generated": str(date.today()),
        "uploads": uploads,
        "designs": [designs[n] for n in sorted(designs)],
        "sets": sets,
        "patterns": [{"id": f"es-tx-{t['id']}", "label": t["label"], "category": t["category"], "tags": t["tags"], "scale": t["scale"], "angle": t["angle"]} for t in tiles],
        "builtin_shapes": ["rect", "ellipse"],
    }


def write_assets(cat: dict) -> None:
    (LIB / "assets").mkdir(exist_ok=True)
    (LIB / "assets" / "catalog.json").write_text(json.dumps(cat, indent=1) + "\n")
    # The app's Online library page flags these (and the terminal's publish.py refuses them): creature art.
    creature = sorted(u["id"] for u in cat.get("uploads", []) if u.get("creature"))
    (ROOT / "shared" / "creatureAssets.ts").write_text(
        "// Generated by scripts/library/build.py: uploaded assets that are mascot or creature art (never used in originals).\n"
        f"export const CREATURE_ASSETS: ReadonlySet<string> = new Set({json.dumps(creature)});\n")
    out = [
        "# Asset catalogue (generated)",
        "",
        "Generated by `scripts/library/build.py` from `shared/esportsArt.ts`; do not edit by hand. These shapes and "
        "patterns, plus the built-in `rect` and `ellipse`, are the **only** materials an original design may use. "
        "A shape may be moved, scaled, rotated, mirrored, recoloured, cropped by its box, layered and repeated.",
        "",
        f"{sum(len(d['pieces']) for d in cat['designs'])} shapes from {len(cat['designs'])} designs, {len(cat['patterns'])} patterns, plus {len(cat.get('uploads', []))} assets from the owner's uploads.",
        "",
        "## Patterns",
        "",
        "| ID | Name | Category | Default scale |",
        "|---|---|---|---|",
    ]
    out += [f"| `{p['id']}` | {p['label']} | {p['category']} | {p['scale']} |" for p in cat["patterns"]]
    ups = cat.get("uploads", [])
    if ups:
        out += ["", "## From the owner's uploads", "",
                "Elements, backgrounds and patterns saved from the owner's uploaded EPS/SVG designs (`shared/uploadedAssets.ts`). "
                "Elements and backgrounds are multi-colour artwork: they keep their own colours unless the recipe gives a fill. "
                "A background (`es-up-b-…`) covers the whole panel in place (box 0, 0, 1, 1). Ref is the study of the design it came from.", ""]
        for kind, title in (("element", "Elements"), ("background", "Backgrounds"), ("pattern", "Patterns")):
            rows = [u for u in ups if u["kind"] == kind]
            if not rows:
                continue
            out += [f"### {title}", ""]
            for u in rows:
                src = f"{u['design']}" + (f", {u['ref']}" if u.get("ref") else "") if u.get("design") else "design not recorded"
                extra = ""
                if u.get("box"):
                    b = u["box"]
                    extra = "; box " + ", ".join(f"{b.get(k, 0):.2f}" for k in "xywh")
                if u.get("colors"):
                    extra += "; " + " ".join(u["colors"][:6])
                if kind == "pattern":
                    extra += f"; scale {u['scale']}"
                flag = " **creature art: not for originals**" if u.get("creature") else ""
                out.append(f"- `{u['id']}` {u['label']} ({u['group']}; from {src}{extra}){flag}")
            out.append("")
    out += ["", "## Combined elements", "", "Each is a whole motif as one element (one vector layer, every piece in its place with its own colour or "
            "see-through step). One-colour sets take the template's fill; sets with their own colour steps keep them unless given a fill.", ""]
    out += [f"- `{x['id']}` {x['label']} (design {x['design']}; {x['group']}; {len(x['pieces'])} pieces)" for x in cat["sets"]]
    out += ["", "## Shapes, by design", "", "Box is x, y, w, h as fractions of the panel; ↔ means the piece is drawn for the left side and placed with a mirrored copy.", ""]
    for d in cat["designs"]:
        out += [f"### {d['design']}. {d.get('name', '')}", ""]
        for p in d["pieces"]:
            b = p["box"]
            box = ", ".join(f"{b.get(k, 0):.2f}" for k in "xywh")
            out.append(f"- `{p['id']}` {p['label']} ({p['group']}; role {p['role']}; box {box}{'; ↔' if p['mirror'] else ''}{'; opacity ' + str(p['opacity']) if p['opacity'] is not None else ''})")
        out.append("")
    (LIB / "ASSETS.md").write_text("\n".join(out))


# ───────── 2. Checks ─────────

def need(o: dict, keys: str, where: str) -> None:
    for k in keys.split():
        if k not in o or o[k] in (None, "", [], {}):
            err(where, f"missing {k}")


def check_reference(path: Path, assets: set[str]) -> dict | None:
    w = path.name
    try:
        r = json.loads(path.read_text())
    except json.JSONDecodeError as e:
        err(w, f"not valid JSON ({e})")
        return None
    need(r, "id name analyzed source style composition color elements construction techniques principles distinctive", w)
    if r.get("id") != path.stem:
        err(w, f"id {r.get('id')} does not match the file name")
    st, co, cl = r.get("style", {}), r.get("composition", {}), r.get("color", {})
    if st.get("family") not in V["family"]:
        err(w, f"style.family {st.get('family')!r}")
    for m in st.get("moods", []):
        if m not in V["moods"]:
            err(w, f"mood {m!r}")
    for l in co.get("layout", []):
        if l not in V["layout"]:
            err(w, f"layout {l!r}")
    if co.get("symmetry") not in V["symmetry"]:
        err(w, f"symmetry {co.get('symmetry')!r}")
    if cl.get("scheme") not in V["scheme"]:
        err(w, f"color.scheme {cl.get('scheme')!r}")
    if cl.get("value_structure") not in V["value"]:
        err(w, f"value_structure {cl.get('value_structure')!r}")
    for p in cl.get("palette", []):
        if not re.fullmatch(r"#[0-9a-fA-F]{6}", str(p.get("hex", ""))):
            err(w, f"palette hex {p.get('hex')!r}")
        if p.get("role") not in V["prole"]:
            err(w, f"palette role {p.get('role')!r}")
    for p in r.get("patterns", []):
        if p.get("kind") not in V["kind"]:
            err(w, f"pattern kind {p.get('kind')!r}")
        if p.get("asset") is not None and p["asset"] not in assets:
            err(w, f"pattern asset {p['asset']!r} is not in the catalogue")
    for e in r.get("elements", []):
        if e.get("role") not in V["erole"]:
            err(w, f"element role {e.get('role')!r}")
        if e.get("asset") is not None and e["asset"] not in assets:
            err(w, f"element asset {e['asset']!r} is not in the catalogue")
    t = r.get("techniques", [])
    for x in t:
        if x.get("category") not in V["category"]:
            err(w, f"technique category {x.get('category')!r}")
    if len(t) < 4 or len({x.get("category") for x in t}) < 4:
        err(w, "needs at least 4 techniques over at least 4 categories")
    if len(r.get("principles", [])) < 3:
        err(w, "needs at least 3 principles")
    q = r.get("rebuild", {}).get("quality")
    if q is not None and q not in V["quality"]:
        err(w, f"rebuild.quality {q!r}")
    return r


def check_techniques(refs: set[str], assets: set[str]) -> dict[str, list[dict]]:
    out = {}
    for cat, prefix, _, _ in CATS:
        f = LIB / "techniques" / f"{cat}.jsonl"
        rows = []
        if f.exists():
            for i, line in enumerate(f.read_text().splitlines(), 1):
                if not line.strip():
                    continue
                w = f"techniques/{cat}.jsonl:{i}"
                try:
                    t = json.loads(line)
                except json.JSONDecodeError as e:
                    err(w, f"not valid JSON ({e})")
                    continue
                need(t, "id category name principle how refs added", w)
                if not str(t.get("id", "")).startswith(prefix + "-"):
                    err(w, f"id {t.get('id')!r} should start with {prefix}-")
                if t.get("category") != cat:
                    err(w, f"category {t.get('category')!r} in {cat}.jsonl")
                for r in t.get("refs", []):
                    if r not in refs:
                        err(w, f"ref {r} has no record")
                for a in t.get("assets", []):
                    if a not in assets:
                        err(w, f"asset {a!r} is not in the catalogue")
                rows.append(t)
        ids = [t["id"] for t in rows if "id" in t]
        for d in {i for i in ids if ids.count(i) > 1}:
            err(f"techniques/{cat}.jsonl", f"duplicate id {d}")
        out[cat] = rows
    return out


def guard(ids: set[str]) -> None:
    f = LIB / ".known-ids"
    known = set(f.read_text().split()) if f.exists() else set()
    lost = known - ids
    if lost:
        err(".known-ids", f"knowledge would be lost; these IDs disappeared: {', '.join(sorted(lost))}")


# ───────── 3. Views ─────────

def write_views(cat: dict, refs: list[dict], techs: dict[str, list[dict]], origs: list[dict]) -> None:
    by_n = {d["design"]: d for d in cat["designs"]}
    count = lambda f: Counter(x for r in refs for x in f(r))  # noqa: E731
    fam = count(lambda r: [r["style"]["family"]])
    lay = count(lambda r: r["composition"].get("layout", []))
    sym = count(lambda r: [r["composition"]["symmetry"]])
    sch = count(lambda r: [r["color"]["scheme"]])
    val = count(lambda r: [r["color"]["value_structure"]])
    kin = count(lambda r: [p["kind"] for p in r.get("patterns", [])])
    table = lambda c: ["| Word | References |", "|---|---|"] + [f"| `{k}` | {v} |" for k, v in c.most_common()]  # noqa: E731

    idx = [
        "# Design Knowledge Library: index (generated)",
        "",
        "Generated by `scripts/library/build.py`; edit the records, not this file. Start with `README.md`.",
        "",
        f"{len(refs)} references, {sum(len(v) for v in techs.values())} techniques, {len(origs)} original designs.",
        "",
        "| ID | Name | Family | Layout | Symmetry | Value | Template |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in sorted(refs, key=lambda r: r["id"]):
        tpl = by_n.get(r.get("design"), {}).get("template", "")
        idx.append(f"| {r['id']} | {r['name']} | {r['style']['family']} | {', '.join(r['composition'].get('layout', []))} | {r['composition']['symmetry']} | {r['color']['value_structure']} | `{tpl}` |")
    idx += ["", "## How often each word appears", "", "### Style family", ""] + table(fam)
    idx += ["", "### Layout", ""] + table(lay) + ["", "### Symmetry", ""] + table(sym)
    idx += ["", "### Colour scheme", ""] + table(sch) + ["", "### Value structure", ""] + table(val)
    idx += ["", "### Pattern kind", ""] + table(kin) + [""]
    (LIB / "INDEX.md").write_text("\n".join(idx))

    # Raw observations per category, from the references (the evidence the techniques are distilled from).
    seen: dict[str, list[tuple[str, str, str]]] = defaultdict(list)
    for r in refs:
        for t in r.get("techniques", []):
            seen[t["category"]].append((r["id"], t["name"], t["description"]))

    for i, (c, prefix, title, blurb) in enumerate(CATS, 1):
        rows = techs.get(c, [])
        out = [f"# {i}. {title} (generated)", "", blurb, "",
               f"Generated from `techniques/{c}.jsonl` and the reference records; edit those, not this file.", ""]
        live = [t for t in rows if t.get("status") != "retired"]
        out += [f"{len(live)} techniques" + (f", {len(rows) - len(live)} retired" if len(rows) > len(live) else "") + f"; {len(seen[c])} observations from references.", ""]
        for t in rows:
            out += [f"## {t['id']} · {t['name']}" + ("  (retired)" if t.get("status") == "retired" else ""), ""]
            out += [f"**Principle.** {t['principle']}", "", f"**How, with our assets.** {t['how']}", ""]
            if t.get("when"):
                out += [f"**When.** {t['when']}", ""]
            if t.get("avoid"):
                out += [f"**Avoid.** {t['avoid']}", ""]
            out += [f"**Seen in.** {', '.join(t.get('refs', []))}", ""]
            if t.get("assets"):
                out += [f"**Assets.** {', '.join('`' + a + '`' for a in t['assets'])}", ""]
            for n in t.get("notes", []):
                out.append(f"- {n.get('date', '')}: {n.get('text', '')}")
            if t.get("notes"):
                out.append("")
        out += ["## Observations from references", "", "Every technique an analyst recorded for this category, by reference.", ""]
        out += [f"- **{rid}** {name}: {desc}" for rid, name, desc in sorted(seen[c])]
        out.append("")
        (LIB / f"{i:02d}-{slug(title)}.md").write_text("\n".join(out))

    o = ["# Original designs (generated)", "", "Designs made from the library, with what they learned and what worked.", ""]
    for x in sorted(origs, key=lambda x: x["id"]):
        rv = x.get("review", {})
        o += [f"## {x['id']} · {x['name']}", "", f"Template `{x.get('template', '')}`, created {x.get('created', '')}. {x.get('brief', '')}", "",
              f"**Techniques.** {', '.join(x.get('techniques', []))}  ", f"**Learned from.** {', '.join(x.get('learned_from', []))}  ",
              f"**Novelty.** {x.get('novelty', '')}  ", f"**Verdict.** {rv.get('verdict', 'pending')}", ""]
        o += [f"- Worked: {w}" for w in rv.get("worked", [])] + [f"- Did not work: {w}" for w in rv.get("did_not_work", [])]
        o += [f"- Learning: {w}" for w in x.get("learnings", [])] + [""]
    (LIB / "ORIGINALS.md").write_text("\n".join(o))

    (LIB / "library.json").write_text(json.dumps({"generated": str(date.today()), "references": refs, "techniques": techs, "originals": origs}, indent=1) + "\n")


def main() -> int:
    check_only = "--check" in sys.argv
    cat = catalogue()
    assets = {p["id"] for d in cat["designs"] for p in d["pieces"]} | {p["id"] for p in cat["patterns"]} | {x["id"] for x in cat["sets"]} | {u["id"] for u in cat.get("uploads", [])} | {"rect", "ellipse"}
    refs = [r for f in sorted((LIB / "references").glob("R*.json")) if (r := check_reference(f, assets))]
    ref_ids = {r["id"] for r in refs}
    techs = check_techniques(ref_ids, assets)
    tech_ids = {t["id"] for rows in techs.values() for t in rows if "id" in t}
    origs = []
    for f in sorted((LIB / "originals").glob("O*.json")):
        try:
            x = json.loads(f.read_text())
        except json.JSONDecodeError as e:
            err(f.name, f"not valid JSON ({e})")
            continue
        # A Pen recreation of a reference the owner gave in chat (owner rule 31) names that source instead of
        # library references, and may use no library asset at all.
        rec = x.get("recreates")
        if rec is not None:
            need(rec, "reference given measured_with", f.name + " recreates")
        need(x, "id name template created brief techniques novelty" + ("" if rec else " learned_from assets"), f.name)
        for t in x.get("techniques", []) + x.get("styles", []):
            if t not in tech_ids:
                err(f.name, f"technique {t} does not exist")
        for a in x.get("assets", []):
            if a not in assets:
                err(f.name, f"asset {a!r} is not in the catalogue")
        origs.append(x)
    guard(tech_ids | ref_ids | {x["id"] for x in origs})
    if errors:
        print(f"{len(errors)} problem(s):", file=sys.stderr)
        for e in errors:
            print("  " + e, file=sys.stderr)
        return 1
    print(f"ok: {len(refs)} references, {len(tech_ids)} techniques, {len(origs)} originals, {len(assets)} assets")
    if check_only:
        return 0
    write_assets(cat)
    write_views(cat, refs, techs, origs)
    known = LIB / ".known-ids"
    old = set(known.read_text().split()) if known.exists() else set()
    known.write_text("\n".join(sorted(old | tech_ids | ref_ids | {x["id"] for x in origs})) + "\n")
    print(f"wrote {LIB}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
