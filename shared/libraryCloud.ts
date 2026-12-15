import type { DesignTemplate } from "./designTemplates";
import type { BackgroundDef, PatternDef, ShapeDef } from "./elements";

/**
 * The online design library (Base44 LibraryAsset / LibraryTemplate). The catalogue — names, categories, preview
 * images — is synced to every computer; each item's artwork or template body is downloaded only when it is used, then
 * kept in a local cache. The template admin publishes from the app (Import designs, the Studio) or from the terminal.
 * The server side is web/base44/shared/library.ts.
 */

export type CloudAssetKind = "element" | "background" | "pattern";
export type CloudItemType = "asset" | "template";

interface CloudBase {
  id: string;
  version: number;
  status: "live" | "hidden";
  /** Public preview image, shown until the artwork is downloaded. */
  thumbUrl: string;
  sizeBytes: number;
  planTier: string;
  updatedAt: string;
  /** Admin view only: where the file is kept ("drive", "database", "upload"), or "none" when the record lost it. */
  storage?: string;
}

export interface CloudAsset extends CloudBase {
  type: "asset";
  kind: CloudAssetKind;
  label: string;
  group: string;
  tags: string;
  colors: string[];
  /** Small display fields known before download (see assetMeta). */
  meta: Record<string, unknown>;
  creature: boolean;
  sourceDesign: string;
  ref: string;
}

export interface CloudTemplate extends CloudBase {
  type: "template";
  name: string;
  group: string;
  colors: string[];
  /** Library assets its layers use: downloaded before it is applied. */
  assetIds: string[];
  ref: string;
}

export type CloudItem = CloudAsset | CloudTemplate;

export interface CloudCatalog {
  /** Server time of the newest change seen: the next sync asks for changes after it. */
  since: string;
  syncedAt: string | null;
  items: CloudItem[];
  /** Whether the signed-in account may publish (the server decides; the app only hides controls). */
  admin: boolean;
}

export const emptyCatalog = (): CloudCatalog => ({ since: "", syncedAt: null, items: [], admin: false });

export const itemKey = (i: { type: CloudItemType; id: string }) => `${i.type}:${i.id}`;

/** Fold changed items into the catalogue (a changed item replaces its old record). */
export function mergeCatalog(cat: CloudCatalog, items: readonly CloudItem[], since: string, admin: boolean): CloudCatalog {
  const byKey = new Map(cat.items.map((i) => [itemKey(i), i]));
  for (const i of items) if (isCloudItem(i)) byKey.set(itemKey(i), i);
  return { since: since || cat.since, syncedAt: new Date().toISOString(), items: [...byKey.values()], admin };
}

export function isCloudItem(x: unknown): x is CloudItem {
  const i = x as CloudItem;
  if (!i || typeof i !== "object" || typeof i.id !== "string" || !i.id) return false;
  if (i.type === "asset") return (i.kind === "element" || i.kind === "background" || i.kind === "pattern") && typeof i.label === "string";
  return i.type === "template" && typeof i.name === "string";
}

/* ---------- what is uploaded: one private file per item ---------- */

export interface ElementPayload {
  path: string;
  square: boolean;
  box?: ShapeDef["box"];
  color?: string;
  art?: ShapeDef["art"];
  madeFor?: ShapeDef["madeFor"];
}
export interface BackgroundPayload {
  art: BackgroundDef["art"];
}
export interface PatternPayload {
  kind: PatternDef["kind"];
  tile?: PatternDef["tile"];
  scale: number;
  angle: number;
  fade?: PatternDef["fade"];
  madeFor?: PatternDef["madeFor"];
}
export type AssetPayload = ElementPayload | BackgroundPayload | PatternPayload;

export function elementPayload(d: ShapeDef): ElementPayload {
  return { path: d.path, square: d.square, ...(d.box ? { box: d.box } : {}), ...(d.color ? { color: d.color } : {}), ...(d.art ? { art: d.art } : {}), ...(d.madeFor ? { madeFor: d.madeFor } : {}) };
}
export const backgroundPayload = (d: BackgroundDef): BackgroundPayload => ({ art: d.art });
export function patternPayload(d: PatternDef): PatternPayload {
  return { kind: d.kind, ...(d.tile ? { tile: d.tile } : {}), scale: d.scale, angle: d.angle, ...(d.fade ? { fade: d.fade } : {}), ...(d.madeFor ? { madeFor: d.madeFor } : {}) };
}

/** A downloaded file is used only when it has the shape its kind needs. */
export function isPayload(kind: CloudAssetKind | "template", x: unknown): boolean {
  const p = x as Record<string, unknown>;
  if (!p || typeof p !== "object") return false;
  const art = (a: unknown) => {
    const v = a as { vw?: unknown; vh?: unknown; groups?: unknown };
    return !!v && typeof v.vw === "number" && typeof v.vh === "number" && Array.isArray(v.groups);
  };
  if (kind === "element") return typeof p.path === "string" && (p.art === undefined || art(p.art)) && (!!p.path || art(p.art));
  if (kind === "background") return art(p.art);
  if (kind === "pattern") return typeof p.kind === "string" && typeof p.scale === "number" && typeof p.angle === "number";
  return typeof p.id === "string" && typeof p.name === "string" && Array.isArray(p.layers);
}

/** Display fields kept on the catalogue record, so cards size and sort right before the artwork is downloaded. */
export function assetMeta(kind: CloudAssetKind, def: ShapeDef | BackgroundDef | PatternDef): Record<string, unknown> {
  if (kind === "element") {
    const d = def as ShapeDef;
    return { square: d.square, ...(d.box ? { box: d.box } : {}), ...(d.color ? { color: d.color } : {}), ...(d.art ? { aspect: d.art.vw / d.art.vh } : {}) };
  }
  if (kind === "background") {
    const d = def as BackgroundDef;
    return { aspect: d.art.vw / d.art.vh };
  }
  const d = def as PatternDef;
  return { kind: d.kind, scale: d.scale, angle: d.angle, tags: d.tags };
}

/** The main colours of an asset, most-used first (for search and filters). */
export function assetColors(def: ShapeDef | BackgroundDef | PatternDef): string[] {
  const art = (def as ShapeDef).art;
  if (art) {
    const area = new Map<string, number>();
    for (const g of art.groups) area.set(g.color.toLowerCase(), (area.get(g.color.toLowerCase()) ?? 0) + g.d.length);
    return [...area.entries()].sort((a, b) => b[1] - a[1]).map(([c]) => c).filter((c) => /^#[0-9a-f]{3,8}$/.test(c)).slice(0, 8);
  }
  const c = (def as ShapeDef).color;
  return c ? [c.toLowerCase()] : [];
}

/* ---------- installing catalogue items into the panels ---------- */

/** Where a library item stands on this computer. */
export interface CloudState {
  version: number;
  thumbUrl: string;
  /** Its artwork is on this computer (downloaded, or published from here). */
  ready: boolean;
  hidden: boolean;
  creature: boolean;
}

const EMPTY_ART = { vw: 1, vh: 1, groups: [] };

/** A catalogue asset as a panel item: the artwork filled in when it is on this computer, else a placeholder. */
export function cloudShapeDef(a: CloudAsset, p: ElementPayload | null): ShapeDef {
  const m = a.meta as { square?: boolean; box?: ShapeDef["box"]; color?: string };
  return {
    id: a.id,
    label: a.label,
    group: a.group,
    path: p?.path ?? "",
    square: p?.square ?? !!m.square,
    ...(p?.box ?? m.box ? { box: p?.box ?? m.box } : {}),
    ...(p?.color ?? m.color ? { color: p?.color ?? m.color } : {}),
    ...(p?.art ? { art: p.art } : {}),
    ...(p?.madeFor ? { madeFor: p.madeFor } : {}),
    cloud: cloudState(a, !!p),
  };
}

export function cloudBackgroundDef(a: CloudAsset, p: BackgroundPayload | null): BackgroundDef {
  return { id: a.id, label: a.label, group: a.group, art: p?.art ?? EMPTY_ART, cloud: cloudState(a, !!p) };
}

export function cloudPatternDef(a: CloudAsset, p: PatternPayload | null): PatternDef {
  const m = a.meta as { kind?: PatternDef["kind"]; scale?: number; angle?: number; tags?: string };
  return {
    id: a.id,
    label: a.label,
    category: a.group,
    tags: a.tags || m.tags || "",
    kind: p?.kind ?? m.kind ?? "tile",
    ...(p?.tile ? { tile: p.tile } : {}),
    scale: p?.scale ?? m.scale ?? 0.1,
    angle: p?.angle ?? m.angle ?? 0,
    ...(p?.fade ? { fade: p.fade } : {}),
    ...(p?.madeFor ? { madeFor: p.madeFor } : {}),
    cloud: cloudState(a, !!p),
  };
}

function cloudState(i: CloudItem, ready: boolean): CloudState {
  return { version: i.version, thumbUrl: i.thumbUrl, ready, hidden: i.status === "hidden", creature: i.type === "asset" && i.creature };
}

/** Whether a panel item can be used right now (built in, imported, or a library item already on this computer). */
export const isReady = (def: { cloud?: CloudState }): boolean => !def.cloud || def.cloud.ready;

/* ---------- templates ---------- */

/** Every library id a template's recipe refers to (shapes, patterns, crest, sponsor and plate). */
export function templateRefs(t: DesignTemplate): string[] {
  const ids = new Set<string>();
  for (const r of [...t.layers, ...(t.back ?? [])]) {
    if (r.shape && r.shape !== "rect" && r.shape !== "ellipse") ids.add(r.shape);
    if (r.pattern) ids.add(r.pattern);
  }
  for (const id of [t.crest, t.sponsor, t.plate]) if (id) ids.add(id);
  return [...ids];
}

/**
 * The library id an imported item gets when it is published: es-up-e-… (element), es-up-b-… (background),
 * es-up-p-… (pattern), from the item's own id without its prefix. Matches scripts/library/promote_uploads.py, so the
 * assets already built in keep their ids online.
 */
export function promotedId(kind: CloudAssetKind, importedId: string): string {
  const short = importedId.split("_").slice(1).join("-") || importedId;
  return `es-up-${kind[0]}-${short}`;
}

/* ---------- publishing ---------- */

export interface PublishAssetInput {
  kind: CloudAssetKind;
  id: string;
  label: string;
  group: string;
  tags?: string;
  /** The artwork, as elementPayload / backgroundPayload / patternPayload makes it. */
  payload: unknown;
  /** Preview image as a data URL (png or webp). */
  thumb: string;
  creature?: boolean;
  sourceDesign?: string;
  ref?: string;
  planTier?: string;
}

export interface PublishTemplateInput {
  template: DesignTemplate;
  thumb: string;
  assetIds: string[];
  ref?: string;
  planTier?: string;
}

/** What the app gets from the main process: the catalogue, what is downloaded, and the artwork of downloaded elements and patterns. */
export interface LibrarySnapshot {
  catalog: CloudCatalog;
  cached: { type: CloudItemType; id: string }[];
  payloads: Record<string, unknown>;
}
