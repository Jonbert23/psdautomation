import type { MadeForId } from "./madeFor";
import { type DesignLayer, type PatternFade, type PatternKind, type PatternTile, type ShapeLayer, shapeLayer, type VectorGroup, type VectorLayer, vectorLayer } from "./design";
import { ESPORTS_PATTERN_GROUPS, ESPORTS_PATTERNS, ESPORTS_SHAPE_GROUPS, ESPORTS_SHAPES } from "./esportsLibrary";
import { UPLOADED_BACKGROUNDS, UPLOADED_PATTERNS, UPLOADED_SHAPES } from "./uploadedAssets";
import { BASIC_SHAPE_GROUPS, BASIC_SHAPES } from "./basicShapes";
import { cloudBackgroundDef, cloudPatternDef, cloudShapeDef, promotedId, type BackgroundPayload, type CloudAsset, type CloudState, type ElementPayload, type PatternPayload } from "./libraryCloud";

/**
 * SHUZEE's own element library: outlines drawn in a 0–100 square and patterns, each recolourable and
 * sharp at any size. The Esports & gaming set lives in shared/esportsLibrary.ts; other categories follow.
 * Saved designs don't depend on it: every layer keeps its own outline and pattern.
 */

/** How Elements → Shapes is organised; a group shows once it has shapes. */
// The basic shapes come first, as plain shapes do in other design apps; the artwork pieces follow.
export const SHAPE_GROUPS: string[] = [...new Set([...BASIC_SHAPE_GROUPS, ...ESPORTS_SHAPE_GROUPS, ...UPLOADED_SHAPES.map((s) => s.group)])];
export type ShapeGroup = string;

/** Pattern families, in panel order; a family shows once it has patterns. */
export const PATTERN_GROUPS: string[] = [...new Set([...ESPORTS_PATTERN_GROUPS, ...UPLOADED_PATTERNS.map((p) => p.category)])];
export type PatternCategory = string;

export interface ShapeDef {
  /** What it is made for (Esports, Office…); none yet means it shows only under "Everything". */
  madeFor?: MadeForId[];
  id: string;
  label: string;
  path: string;
  /** Keep a square box when added (stars, badges) rather than a wide band. */
  square: boolean;
  /** Height ÷ width of the shape as drawn (kept when it is added, so a banner stays a banner). */
  ratio?: number;
  /** Box as fractions of the panel when added. */
  box?: { x: number; y: number; w: number; h: number };
  /** Where it is listed in Elements → Shapes. */
  group: ShapeGroup;
  /** The colour it was drawn in (imported shapes): added in this colour rather than the default. */
  color?: string;
  /** Multi-colour artwork (imported from an EPS/SVG): added as a vector layer; `path` is then its silhouette. */
  art?: { vw: number; vh: number; groups: VectorGroup[] };
  /** Added by the template admin from an imported file (stored on this computer, not built in). */
  imported?: boolean;
  /** From the online library: downloaded when first used (see libraryCloud.ts). */
  cloud?: CloudState;
}

export const SHAPES: ShapeDef[] = [...ESPORTS_SHAPES, ...UPLOADED_SHAPES, ...BASIC_SHAPES];

/**
 * A background: one big piece of artwork drawn for a whole panel (a grunge, marble or brush texture). Like a pattern
 * it covers the part behind everything else, but it is drawn once rather than repeated. Only imported ones so far.
 */
export interface BackgroundDef {
  id: string;
  label: string;
  group: string;
  /** In the design's artboard frame, so it lands where it sat in the design. */
  art: { vw: number; vh: number; groups: VectorGroup[] };
  imported?: boolean;
  /** From the online library: `art` is a placeholder until it is downloaded. */
  cloud?: CloudState;
}

export const BACKGROUNDS: BackgroundDef[] = [...UPLOADED_BACKGROUNDS];
export const BACKGROUND_GROUPS: string[] = [...new Set(UPLOADED_BACKGROUNDS.map((b) => b.group))];

export interface PatternDef {
  /** What it is made for (Esports, Office…); none yet means it shows only under "Everything". */
  madeFor?: MadeForId[];
  /** Unique, stable name (kept on the layer as `patternId`). */
  id: string;
  label: string;
  category: PatternCategory;
  /** Extra words people might search for. */
  tags: string;
  kind: PatternKind;
  tile?: PatternTile;
  scale: number;
  angle: number;
  /** A built-in fade (hem fades, dissolves). */
  fade?: PatternFade;
  /** Added by the template admin from an imported file (stored on this computer, not built in). */
  imported?: boolean;
  /** From the online library: its tile is downloaded when first used. */
  cloud?: CloudState;
}

/** Every pattern in the library. */
export const PATTERNS: PatternDef[] = [...ESPORTS_PATTERNS, ...UPLOADED_PATTERNS];

/**
 * Assets the template admin deleted. They stay in SHAPES, PATTERNS and BACKGROUNDS, so templates and saved designs
 * that use them still find them by id; they are only left out of the panels people pick from.
 *   here:   deleted on this computer (any asset, built in or not)
 *   online: hidden in the online library, so every subscriber's panels leave them out
 */
const deletedHere = new Set<string>();
const hiddenOnline = new Set<string>();

export const isDeletedAsset = (id: string): boolean => deletedHere.has(id) || hiddenOnline.has(id);

/** The items people can pick: everything not deleted. */
export const listed = <T extends { id: string }>(list: readonly T[]): T[] => list.filter((x) => !isDeletedAsset(x.id));

/** Called when this computer's list of deleted assets loads or changes. */
export function setDeletedAssets(ids: Iterable<string>): void {
  deletedHere.clear();
  for (const id of ids) deletedHere.add(id);
  libraryVersion++;
  for (const l of libraryListeners) l();
}

/** Patterns whose name, category or tags contain every word of `query`, optionally in one category. */
export function findPatterns(query: string, group?: PatternCategory | null): PatternDef[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return PATTERNS.filter((p) => {
    if (isDeletedAsset(p.id)) return false;
    if (group && p.category !== group) return false;
    const text = `${p.label} ${p.category} ${p.tags}`.toLowerCase();
    return words.every((w) => text.includes(w));
  });
}

/** A shape from the library, ready to add. `aspect` = panel width ÷ height, so square shapes stay square. */
export function libraryShape(def: ShapeDef, aspect: number, fill = "#c2410c"): ShapeLayer {
  const box = def.box ?? naturalBox(def.ratio, aspect);
  return shapeLayer({ name: def.label, shape: "path", path: def.path, fill, ...box, sizing: def.square ? "keep" : "stretch" });
}

/**
 * Where a shape goes when added: centred, its longer side 30% of the panel's width, at its own proportions
 * (`ratio` = height ÷ width; none = square). `aspect` = panel width ÷ height.
 */
function naturalBox(ratio: number | undefined, aspect: number): { x: number; y: number; w: number; h: number } {
  if (!ratio) return { x: 0.35, y: 0.3, w: 0.3, h: 0.3 * aspect };
  const w = ratio > 1 ? 0.3 / ratio : 0.3;
  const h = w * ratio * aspect;
  return { x: 0.5 - w / 2, y: Math.max(0, 0.45 - h / 2), w, h };
}

/** An element ready to add: a recolourable shape, or a vector layer for multi-colour imported artwork. */
export function libraryElement(def: ShapeDef, aspect: number, fill?: string): DesignLayer {
  if (!def.art) return libraryShape(def, aspect, fill ?? def.color ?? "#c2410c");
  const box = def.box ?? { x: 0.3, y: 0.3, w: 0.4, h: (0.4 * aspect * def.art.vh) / def.art.vw };
  return vectorLayer(
    { vw: def.art.vw, vh: def.art.vh, groups: def.art.groups.map((g) => ({ ...g })) },
    { name: def.label, ...box, sizing: "keep" },
  );
}

/** A background ready to add: the artwork across the whole part, recolourable like other vector art. */
export function libraryBackground(def: BackgroundDef): VectorLayer {
  return vectorLayer(
    { vw: def.art.vw, vh: def.art.vh, groups: def.art.groups.map((g) => ({ ...g })) },
    { name: def.label, x: 0, y: 0, w: 1, h: 1, sizing: "stretch", fit: "stretch" },
  );
}

/** Artwork across a whole part (an added background, or a template's design): it belongs behind the content. */
export function isPartBackground(layer: { kind: string; x: number; y: number; w: number; h: number }): boolean {
  return layer.kind === "vector" && layer.x <= 0 && layer.y <= 0 && layer.w >= 1 && layer.h >= 1;
}

/**
 * Where a new background or texture goes in a part's layers (bottom to top): above the backgrounds and textures
 * already at the bottom, below everything else.
 */
export function backdropIndex(layers: readonly { kind: string; x: number; y: number; w: number; h: number; pattern?: string }[]): number {
  let i = 0;
  while (i < layers.length && (isPartBackground(layers[i]) || isPartTexture(layers[i]))) i++;
  return i;
}

/* ---------- the template admin's imported elements and patterns ---------- */

let libraryVersion = 0;
const libraryListeners = new Set<() => void>();

/** Changes each time imported elements or patterns are installed (for re-rendering the panels). */
export const getLibraryVersion = (): number => libraryVersion;
export function subscribeLibrary(listener: () => void): () => void {
  libraryListeners.add(listener);
  return () => libraryListeners.delete(listener);
}

/** Uploaded items already built in (shared/uploadedAssets.ts): this computer's copy is not listed again. */
const BUILT_IN_UPLOADS = new Set<string>([...UPLOADED_SHAPES, ...UPLOADED_BACKGROUNDS, ...UPLOADED_PATTERNS].map((x) => x.from));

/** An imported item already in the library (built in, or published online) is not listed twice. */
function promoted(kind: "element" | "background" | "pattern", list: readonly { id: string }[], x: { id: string }): boolean {
  if (BUILT_IN_UPLOADS.has(x.id)) return true;
  const id = promotedId(kind, x.id);
  return list.some((y) => y.id === id);
}

function replaceImported<T extends { id: string; imported?: boolean }>(list: T[], next: T[], kind: "element" | "background" | "pattern"): T[] {
  for (let i = list.length - 1; i >= 0; i--) if (list[i].imported) list.splice(i, 1);
  const own = next.filter((x) => !promoted(kind, list, x));
  list.unshift(...own.map((x) => ({ ...x, imported: true })));
  return own;
}

function addGroups(groups: string[], names: string[]): void {
  for (const g of [...new Set(names)].reverse()) if (!groups.includes(g)) groups.unshift(g);
}

/** Puts this computer's imported elements, patterns and backgrounds into the library (first, in their own groups). */
export function installImported(shapes: ShapeDef[], patterns: PatternDef[], backgrounds: BackgroundDef[] = []): void {
  lastImported = { shapes, patterns, backgrounds };
  const ownShapes = replaceImported(SHAPES, shapes, "element");
  const ownPatterns = replaceImported(PATTERNS, patterns, "pattern");
  replaceImported(BACKGROUNDS, backgrounds, "background");
  addGroups(SHAPE_GROUPS, ownShapes.map((s) => s.group));
  addGroups(PATTERN_GROUPS, ownPatterns.map((p) => p.category));
  // Only groups that still hold something: the built-in backgrounds' groups, then this computer's.
  BACKGROUND_GROUPS.splice(0, BACKGROUND_GROUPS.length, ...new Set(BACKGROUNDS.map((b) => b.group)));
  libraryVersion++;
  for (const l of libraryListeners) l();
}

let lastImported: { shapes: ShapeDef[]; patterns: PatternDef[]; backgrounds: BackgroundDef[] } = { shapes: [], patterns: [], backgrounds: [] };

/**
 * Puts the online library's assets into the panels, after the built-in ones (an id already built in keeps the built-in
 * copy). `payloads` holds the artwork already on this computer; the rest show their preview image until used. Hidden
 * items are kept but left out of the panels (isDeletedAsset), so designs and templates that use them keep working.
 */
export function installCloud(assets: readonly CloudAsset[], payloads: ReadonlyMap<string, unknown>): void {
  for (const list of [SHAPES, BACKGROUNDS, PATTERNS] as { cloud?: CloudState }[][]) {
    for (let i = list.length - 1; i >= 0; i--) if (list[i].cloud) list.splice(i, 1);
  }
  const taken = new Set([...SHAPES, ...BACKGROUNDS, ...PATTERNS].map((x) => x.id));
  // Hidden online (built-in ids too: the admin deleted them everywhere).
  hiddenOnline.clear();
  for (const a of assets) if (a.status === "hidden") hiddenOnline.add(a.id);
  for (const a of assets) {
    if (taken.has(a.id)) continue;
    // Hidden ones stay listed (isDeletedAsset leaves them out of the panels), so a template that uses one can still
    // download it on a computer that never had it.
    const p = payloads.get(a.id) ?? null;
    if (a.kind === "element") SHAPES.push(cloudShapeDef(a, p as ElementPayload | null));
    else if (a.kind === "background") BACKGROUNDS.push(cloudBackgroundDef(a, p as BackgroundPayload | null));
    else PATTERNS.push(cloudPatternDef(a, p as PatternPayload | null));
  }
  for (const g of SHAPES.map((s) => s.group)) if (!SHAPE_GROUPS.includes(g)) SHAPE_GROUPS.push(g);
  for (const g of PATTERNS.map((p) => p.category)) if (!PATTERN_GROUPS.includes(g)) PATTERN_GROUPS.push(g);
  // Imported items that are now published online are listed once, as the online copy.
  installImported(lastImported.shapes, lastImported.patterns, lastImported.backgrounds);
}

/** Fill in a library item's artwork once it is downloaded, keeping its place in the panels. */
export function fillCloud(asset: CloudAsset, payload: unknown): void {
  const swap = <T extends { id: string }>(list: T[], next: T) => {
    const i = list.findIndex((x) => x.id === next.id);
    if (i >= 0) list[i] = next;
    else list.push(next);
  };
  if (asset.kind === "element") swap(SHAPES, cloudShapeDef(asset, payload as ElementPayload));
  else if (asset.kind === "background") swap(BACKGROUNDS, cloudBackgroundDef(asset, payload as BackgroundPayload));
  else swap(PATTERNS, cloudPatternDef(asset, payload as PatternPayload));
  libraryVersion++;
  for (const l of libraryListeners) l();
}

/** A see-through panel-sized texture: only the pattern shows, in `color`, over the part's colour. */
export function libraryPattern(def: PatternDef, color = "#ffffff"): ShapeLayer {
  const isFade = def.kind === "gradient";
  const isLight = def.kind === "radial" || def.kind === "metallic";
  return shapeLayer({
    name: `${def.label} pattern`,
    x: 0,
    y: 0,
    w: 1,
    h: 1,
    fill: "#00000000",
    pattern: def.kind,
    patternTile: def.tile,
    patternId: def.id,
    fill2: isFade ? "#000000" : color,
    patternScale: def.scale,
    patternAngle: def.angle,
    ...(def.fade ? { patternFade: { ...def.fade } } : {}),
    opacity: isFade ? 0.45 : isLight ? 0.6 : 0.22,
  });
}

/** True for a colour dark enough that white shows well on it. Unknown or no colour counts as light (the preset shows). */
export function isDark(color: string | null | undefined): boolean {
  if (!color || !/^#[0-9a-f]{6}/i.test(color)) return false;
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255);
  return 0.299 * r + 0.587 * g + 0.114 * b < 0.55;
}

/** True for a layer that is a texture over a whole part (added behind the other layers). */
export function isPartTexture(layer: { kind: string; x: number; y: number; w: number; h: number; pattern?: string }): boolean {
  return layer.kind === "shape" && Boolean(layer.pattern) && layer.x <= 0 && layer.y <= 0 && layer.w >= 1 && layer.h >= 1;
}

/** A pattern that shows on the part it goes on: white over dark colours, near-black over light ones. */
export function libraryPatternFor(def: PatternDef, partBackground: string | null | undefined): ShapeLayer {
  const dark = isDark(partBackground);
  const layer = libraryPattern(def, dark ? "#ffffff" : "#1c1917");
  if (def.kind === "gradient") return { ...layer, fill2: dark ? "#000000" : "#1c1917", opacity: dark ? 0.45 : 0.3 };
  if (def.kind === "radial" || def.kind === "metallic") return { ...layer, opacity: dark ? 0.6 : 0.45 };
  return { ...layer, opacity: dark ? 0.22 : 0.16 };
}

export { seededRandom } from "./seededRandom";
