import { BACKGROUNDS, PATTERNS, SHAPES, type BackgroundDef, type PatternDef, type ShapeDef } from "@shared/elements";
import type { DesignTemplate } from "@shared/designTemplates";
import { ESPORTS_TEMPLATES } from "@shared/esportsTemplates";
import { ORIGINAL_DESIGNS } from "@shared/esportsOriginals";
import type { ImportedLibrary } from "@shared/importedLibrary";
import { CREATURE_ASSETS } from "@shared/creatureAssets";
import {
  backgroundPayload,
  elementPayload,
  itemKey,
  patternPayload,
  promotedId,
  templateRefs,
  type CloudAssetKind,
  type CloudCatalog,
  type CloudItemType,
} from "@shared/libraryCloud";

/**
 * What the template admin can publish to the online library, and where each item stands: everything saved from
 * Import designs, the uploaded assets and original designs built into this version of the app, and what the terminal
 * queued (scripts/library/publish.py).
 */

export type PublishSource = "imported" | "built-in" | "original";
export type PublishState = "new" | "online" | "hidden";

export interface PublishRow {
  key: string;
  type: CloudItemType;
  /** Its id in the online library. */
  id: string;
  kind: CloudAssetKind | "template";
  label: string;
  group: string;
  source: PublishSource;
  state: PublishState;
  version: number;
  /** Queued from the terminal. */
  queued: boolean;
  /** Mascot or creature art (from a study): never used in originals. */
  creature: boolean;
  asset?: { def: ShapeDef | BackgroundDef | PatternDef; payload: unknown; tags: string; sourceDesign: string };
  template?: { body: DesignTemplate; assetIds: string[]; ref: string };
}

/** Library assets a template needs from the online library: uploaded (es-up-…) ones; the rest ship with the app. */
export function onlineRefs(t: DesignTemplate): string[] {
  return templateRefs(t).filter((id) => id.startsWith("es-up-"));
}

const kindOfUploaded = (id: string): CloudAssetKind | null => (id.startsWith("es-up-e-") ? "element" : id.startsWith("es-up-b-") ? "background" : id.startsWith("es-up-p-") ? "pattern" : null);

export function publishRows(
  catalog: CloudCatalog,
  imported: ImportedLibrary,
  outbox: readonly { type: CloudItemType; id: string }[],
  creatureIds: ReadonlySet<string> = CREATURE_ASSETS,
): PublishRow[] {
  const online = new Map(catalog.items.map((i) => [itemKey(i), i]));
  const queued = new Set(outbox.map(itemKey));
  const rows = new Map<string, PublishRow>();
  const put = (r: Omit<PublishRow, "key" | "state" | "version" | "queued">) => {
    const key = itemKey(r);
    if (rows.has(key)) return;
    const o = online.get(key);
    rows.set(key, { ...r, key, state: !o || o.storage === "none" ? "new" : o.status === "hidden" ? "hidden" : "online", version: o?.version ?? 0, queued: queued.has(key) });
  };

  // Saved from Import designs on this computer.
  for (const s of imported.shapes) put({ type: "asset", id: promotedId("element", s.id), kind: "element", label: s.label, group: s.group, source: "imported", creature: false, asset: { def: s, payload: elementPayload(s), tags: "", sourceDesign: "" } });
  for (const b of imported.backgrounds) put({ type: "asset", id: promotedId("background", b.id), kind: "background", label: b.label, group: b.group, source: "imported", creature: false, asset: { def: b, payload: backgroundPayload(b), tags: "", sourceDesign: "" } });
  // Pattern swatches that merely came along in a file (the drawing program's stock "10 dpi 20%", "USGS …", "Zebra"…)
  // are not ours to share: only repeats cut from the designs themselves are offered (as promote_uploads.py does).
  for (const p of imported.patterns.filter((p) => !/\bswatch\b/.test(p.tags ?? "") || / repeat \d+$/.test(p.label))) put({ type: "asset", id: promotedId("pattern", p.id), kind: "pattern", label: p.label, group: p.category, source: "imported", creature: false, asset: { def: p, payload: patternPayload(p), tags: p.tags, sourceDesign: "" } });
  for (const t of imported.templates) put({ type: "template", id: t.id, kind: "template", label: t.name, group: t.group, source: "imported", creature: false, template: { body: t, assetIds: [], ref: "" } });

  // Uploaded assets built into this version of the app (shared/uploadedAssets.ts).
  for (const list of [SHAPES, BACKGROUNDS, PATTERNS] as (ShapeDef | BackgroundDef | PatternDef)[][]) {
    for (const def of list) {
      const kind = kindOfUploaded(def.id);
      if (!kind || def.cloud || (def as { imported?: boolean }).imported) continue;
      const payload = kind === "element" ? elementPayload(def as ShapeDef) : kind === "background" ? backgroundPayload(def as BackgroundDef) : patternPayload(def as PatternDef);
      const u = def as { design?: string | null; upload?: string | null };
      put({
        type: "asset",
        id: def.id,
        kind,
        label: def.label,
        group: (def as PatternDef).category ?? (def as ShapeDef).group,
        source: "built-in",
        creature: creatureIds.has(def.id),
        asset: { def, payload, tags: (def as PatternDef).tags ?? "", sourceDesign: u.design ?? "" },
      });
    }
  }

  // Original designs built into this version of the app.
  for (const o of ORIGINAL_DESIGNS) {
    const t = ESPORTS_TEMPLATES.find((x) => x.name === o.name);
    if (t) put({ type: "template", id: t.id, kind: "template", label: t.name, group: t.group, source: "original", creature: false, template: { body: t, assetIds: onlineRefs(t), ref: o.id } });
  }

  return [...rows.values()];
}

/**
 * The order to publish a selection in: assets first, then templates; a template's assets that are not online and
 * not selected are added (it can't go online without them). Returns the rows, and the ids it had to add.
 */
export function publishPlan(rows: readonly PublishRow[], selected: ReadonlySet<string>): { order: PublishRow[]; added: string[]; missing: string[] } {
  const byId = new Map(rows.filter((r) => r.type === "asset").map((r) => [r.id, r]));
  const pick = new Set(selected);
  const added: string[] = [];
  const missing: string[] = [];
  for (const r of rows) {
    if (!pick.has(r.key) || !r.template) continue;
    for (const id of r.template.assetIds) {
      const a = byId.get(id);
      if (!a) {
        missing.push(id);
        continue;
      }
      if (a.state === "new" && !pick.has(a.key)) {
        pick.add(a.key);
        added.push(id);
      }
    }
  }
  const chosen = rows.filter((r) => pick.has(r.key));
  return { order: [...chosen.filter((r) => r.type === "asset"), ...chosen.filter((r) => r.type === "template")], added, missing: [...new Set(missing)] };
}
