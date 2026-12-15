import type { DesignTemplate } from "./designTemplates";
import type { BackgroundDef, PatternDef, ShapeDef } from "./elements";

/**
 * What the template admin imported from their own EPS/SVG designs on this computer: elements, patterns and whole
 * designs as templates. Stored by the main process beside the app database (not in it: imported artwork can be
 * megabytes), read by everyone, changed only by the template admin.
 */
export interface ImportedLibrary {
  shapes: ShapeDef[];
  patterns: PatternDef[];
  templates: DesignTemplate[];
  backgrounds: BackgroundDef[];
}

export const emptyImportedLibrary = (): ImportedLibrary => ({ shapes: [], patterns: [], templates: [], backgrounds: [] });

/** A stored library, whatever version wrote it (older files have no backgrounds). */
export const normalizeImported = (raw: Partial<ImportedLibrary> | null | undefined): ImportedLibrary => ({
  shapes: raw?.shapes ?? [],
  patterns: raw?.patterns ?? [],
  templates: raw?.templates ?? [],
  backgrounds: raw?.backgrounds ?? [],
});

/** Default places for imported things in the library panels. */
export const IMPORTED_SHAPE_GROUP = "My elements";
export const IMPORTED_PATTERN_GROUP = "My patterns";
export const IMPORTED_TEMPLATE_GROUP = "My designs";
export const IMPORTED_BACKGROUND_GROUP = "My backgrounds";

export interface ImportedAdditions {
  shapes?: ShapeDef[];
  patterns?: PatternDef[];
  templates?: DesignTemplate[];
  backgrounds?: BackgroundDef[];
}

export interface ImportedRemovals {
  shapes?: string[];
  patterns?: string[];
  templates?: string[];
  backgrounds?: string[];
}

const isText = (v: unknown, max = 200): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max;

/** Throws when an addition is malformed, so a bad call can't corrupt the stored library. */
export function checkAdditions(add: ImportedAdditions): void {
  for (const s of add.shapes ?? []) {
    if (!isText(s.id) || !isText(s.label) || !isText(s.group) || typeof s.path !== "string") throw new Error("An element is missing its id, name, group or outline.");
    if (s.art && !(s.art.vw > 0 && s.art.vh > 0 && Array.isArray(s.art.groups))) throw new Error(`Element "${s.label}" has broken artwork.`);
  }
  for (const p of add.patterns ?? []) {
    if (!isText(p.id) || !isText(p.label) || !isText(p.category) || p.kind !== "tile") throw new Error("A pattern is missing its id, name or group.");
    if (!p.tile || typeof p.tile.d !== "string" || !(p.tile.w > 0) || !(p.tile.h > 0)) throw new Error(`Pattern "${p.label}" has a broken tile.`);
  }
  for (const b of add.backgrounds ?? []) {
    if (!isText(b.id) || !isText(b.label) || !isText(b.group)) throw new Error("A background is missing its id, name or group.");
    if (!b.art || !(b.art.vw > 0 && b.art.vh > 0) || !Array.isArray(b.art.groups) || !b.art.groups.length) throw new Error(`Background "${b.label}" has broken artwork.`);
  }
  for (const t of add.templates ?? []) {
    if (!isText(t.id) || !isText(t.name) || !isText(t.group) || !t.snapshot) throw new Error("A template is missing its id, name, group or design.");
  }
}

/** The library with additions (replacing any with the same id) and removals applied. */
export function applyImported(lib: ImportedLibrary, add: ImportedAdditions = {}, remove: ImportedRemovals = {}): ImportedLibrary {
  const merge = <T extends { id: string }>(list: T[], extra: T[] = [], gone: string[] = []): T[] => {
    const ids = new Set([...extra.map((x) => x.id), ...gone]);
    return [...extra, ...list.filter((x) => !ids.has(x.id))];
  };
  return {
    shapes: merge(lib.shapes, add.shapes, remove.shapes),
    patterns: merge(lib.patterns, add.patterns, remove.patterns),
    templates: merge(lib.templates, add.templates, remove.templates),
    backgrounds: merge(lib.backgrounds ?? [], add.backgrounds, remove.backgrounds),
  };
}
