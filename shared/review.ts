import type { PatternTile, VectorGroup } from "./design";
import type { BackgroundDef, PatternDef, ShapeDef } from "./elements";
import type { DesignTemplate } from "./designTemplates";
import type { ImportedAdditions } from "./importedLibrary";
import { MADE_FOR, type MadeForId } from "./madeFor";

/**
 * Asset review: batches of new library assets that Claude made (scripts/library/review.py writes them into the app's
 * folder), and the template admin's verdict on each. Approved items go into the imported library on this computer,
 * from where the Online library page publishes them. Claude reads the verdicts and notes back with review.py.
 *
 *   <userData>/library/review/<batch id>/batch.json        written by review.py or a batch import, never changed after
 *   <userData>/library/review/<batch id>/decisions.json    written by the app
 */

export type ReviewKind = "element" | "background" | "pattern" | "template";
export type ReviewStatus = "approved" | "changes" | "rejected";

export interface ReviewCheck {
  label: string;
  ok: boolean;
  detail?: string;
}

export interface ReviewItem {
  id: string;
  kind: ReviewKind;
  label: string;
  /** The library category it is meant for. */
  group: string;
  /** Elements and backgrounds: the artwork, one colour group or more. */
  art?: { vw: number; vh: number; groups: VectorGroup[] };
  /** Patterns: one repeat. */
  tile?: PatternTile;
  /** Templates (from a batch import): the whole design as a ready template; its name and group come from the item. */
  template?: DesignTemplate;
  /** What Claude wants the reviewer to know (what it is, what changed since last time). */
  note?: string;
  /** The idea it came from (an AI sketch), as a small data URL. */
  sketch?: string;
  /** Claude's own quality checks (even lines, tight box, one side only…). */
  checks?: ReviewCheck[];
  /** Earlier batch and item this one is a new version of. */
  revises?: string;
  /** The kinds of jersey it suits (basketball, fishing…). Missing: esports, as the first batches were (not for imports). */
  madeFor?: MadeForId[];
  /** Set when it was extracted by a batch import: the design file it came from. */
  source?: string;
  /** Patterns from an import: the repeat's size (share of the shorter side) and direction, as it was in the design. */
  scale?: number;
  angle?: number;
  /**
   * Filled by the app, never in batch.json: a small picture of the item for the cards (made once, kept beside the
   * batch), and in batch lists the artwork's colours (the artwork itself is left out of lists; see `lightItem`).
   */
  preview?: string;
  colors?: string[];
}

export interface ReviewBatch {
  id: string;
  title: string;
  createdAt: string;
  /** What the batch is for and how it was made. */
  summary?: string;
  items: ReviewItem[];
}

export interface ReviewDecision {
  status: ReviewStatus;
  /** For Claude: what to change, or why not. */
  note?: string;
  /** Name and category chosen by the reviewer (override the batch's). */
  label?: string;
  group?: string;
  at: string;
  /** Set once it is in the library on this computer: the library id. */
  added?: string;
}

export type ReviewDecisions = Record<string, ReviewDecision>;

export interface ReviewBatchState {
  batch: ReviewBatch;
  decisions: ReviewDecisions;
}

/**
 * An item without its artwork, for lists: imported templates can be tens of megabytes each, and the batch list only
 * needs names, verdicts, colours and the small preview. The whole item comes from the batch when it is opened.
 */
export function lightItem(it: ReviewItem, preview?: string): ReviewItem {
  const { art, tile, template, sketch, ...rest } = it;
  void tile;
  void sketch;
  const colors = template ? [...template.colors] : art ? [...new Set(art.groups.map((g) => g.color.toLowerCase()))].slice(0, 12) : undefined;
  return { ...rest, ...(colors ? { colors } : {}), ...(preview ? { preview } : {}) };
}

/** Batches made from the design generator's results (by the Review page, from the generated queue). */
export const GENERATED_BATCH_PREFIX = "gen-";

/** A design the generator made on this computer, waiting to become a review item. */
export interface GeneratedQueued {
  id: string;
  at: number;
  path: string;
  mode: string;
  prompt?: string;
  /** Who generated it, when another account sent it (their email). */
  by?: string;
}

/** A small preview picture as it may be stored (WebP, PNG or JPEG data URL, at most 200 kB). */
export const PREVIEW_URL = /^data:image\/(webp|png|jpeg);base64,[A-Za-z0-9+/]+=*$/;
export const MAX_PREVIEW_CHARS = 200_000;

export const SAFE_REVIEW_ID = /^[a-z0-9][a-z0-9-]{0,63}$/;
const COLOR = /^#[0-9a-f]{6}$/i;

const text = (v: unknown, max: number): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= max;

function checkArt(art: unknown, where: string): asserts art is NonNullable<ReviewItem["art"]> {
  const a = art as ReviewItem["art"];
  if (!a || !(a.vw > 0 && a.vh > 0) || !Array.isArray(a.groups) || !a.groups.length) throw new Error(`${where} has no artwork.`);
  for (const g of a.groups) if (typeof g?.d !== "string" || !g.d.trim() || !COLOR.test(g.color ?? "")) throw new Error(`${where} has a broken colour group.`);
}

/** A batch as review.py wrote it, checked; throws with a plain reason when it can't be shown. */
export function checkBatch(raw: unknown): ReviewBatch {
  const b = raw as Partial<ReviewBatch>;
  if (!b || typeof b.id !== "string" || !SAFE_REVIEW_ID.test(b.id)) throw new Error("The batch has no valid id.");
  if (!text(b.title, 120)) throw new Error(`Batch ${b.id} has no title.`);
  if (!Array.isArray(b.items) || !b.items.length) throw new Error(`Batch ${b.id} has no items.`);
  const seen = new Set<string>();
  for (const it of b.items) {
    const where = `Item ${it?.id ?? "?"} of batch ${b.id}`;
    if (typeof it?.id !== "string" || !SAFE_REVIEW_ID.test(it.id) || seen.has(it.id)) throw new Error(`${where} has a missing or repeated id.`);
    seen.add(it.id);
    if (!["element", "background", "pattern", "template"].includes(it.kind)) throw new Error(`${where} has an unknown type.`);
    if (!text(it.label, 80) || !text(it.group, 60)) throw new Error(`${where} needs a name and a category.`);
    if (it.kind === "template") {
      const t = it.template as Partial<DesignTemplate> | undefined;
      if (!t || !Array.isArray(t.snapshot?.front?.layers) || !Array.isArray(t.colors) || t.colors.length !== 4) throw new Error(`${where} has no template.`);
    } else if (it.kind === "pattern") {
      if (!it.tile || typeof it.tile.d !== "string" || !(it.tile.w > 0 && it.tile.h > 0)) throw new Error(`${where} has no pattern tile.`);
    } else checkArt(it.art, where);
    if (it.madeFor !== undefined && !(Array.isArray(it.madeFor) && it.madeFor.length <= MADE_FOR.length && it.madeFor.every((m: unknown) => MADE_FOR.some((c) => c.id === m)))) throw new Error(`${where} has an unknown jersey kind.`);
    if (it.source !== undefined && !text(it.source, 200)) throw new Error(`${where} has a broken source file name.`);
    if (it.scale !== undefined && !(typeof it.scale === "number" && it.scale > 0 && it.scale <= 1)) throw new Error(`${where} has a broken pattern scale.`);
    if (it.angle !== undefined && !(typeof it.angle === "number" && Number.isFinite(it.angle))) throw new Error(`${where} has a broken pattern angle.`);
    if (it.sketch !== undefined && !(typeof it.sketch === "string" && /^data:image\/(png|jpeg|webp);base64,/.test(it.sketch))) throw new Error(`${where} has a broken sketch.`);
  }
  return {
    id: b.id,
    title: b.title.trim(),
    createdAt: typeof b.createdAt === "string" ? b.createdAt : new Date(0).toISOString(),
    ...(typeof b.summary === "string" && b.summary.trim() ? { summary: b.summary.trim() } : {}),
    items: b.items as ReviewItem[],
  };
}

/** Decisions as stored, keeping only well-formed ones for items of this batch. */
export function cleanDecisions(batch: ReviewBatch, raw: unknown): ReviewDecisions {
  const ids = new Set(batch.items.map((i) => i.id));
  const out: ReviewDecisions = {};
  for (const [id, d] of Object.entries((raw && typeof raw === "object" ? raw : {}) as Record<string, Partial<ReviewDecision>>)) {
    if (!ids.has(id) || !d || !["approved", "changes", "rejected"].includes(d.status as string)) continue;
    out[id] = {
      status: d.status as ReviewStatus,
      at: typeof d.at === "string" ? d.at : new Date(0).toISOString(),
      ...(text(d.note, 2000) ? { note: d.note.trim() } : {}),
      ...(text(d.label, 80) ? { label: d.label.trim() } : {}),
      ...(text(d.group, 60) ? { group: d.group.trim() } : {}),
      ...(text(d.added, 200) ? { added: d.added } : {}),
    };
  }
  return out;
}

export interface ReviewTally {
  total: number;
  approved: number;
  changes: number;
  rejected: number;
  open: number;
  /** Approved but not in the library yet. */
  toAdd: number;
  added: number;
}

export function tally(s: ReviewBatchState): ReviewTally {
  const t: ReviewTally = { total: s.batch.items.length, approved: 0, changes: 0, rejected: 0, open: 0, toAdd: 0, added: 0 };
  for (const it of s.batch.items) {
    const d = s.decisions[it.id];
    if (!d) t.open++;
    else t[d.status]++;
    if (d?.status === "approved") {
      if (d.added) t.added++;
      else t.toAdd++;
    }
  }
  return t;
}

/** Where a batch stands, in the reviewer's words. */
export function batchStage(t: ReviewTally): "waiting" | "to-add" | "done" {
  if (t.open) return "waiting";
  if (t.toAdd) return "to-add";
  return "done";
}

/** The library id an approved item gets (imported-library style, so publishing gives it an es-up-… id). */
export const libraryId = (kind: ReviewKind, batchId: string, itemId: string) => `${kind === "element" ? "ielm" : kind === "pattern" ? "ipat" : kind === "template" ? "itpl" : "ibg"}_${batchId}_${itemId}`;

/** Approved items not in the library yet, as library additions (with the reviewer's name and category). */
export function toAdditions(s: ReviewBatchState, onlyIds?: readonly string[]): { additions: ImportedAdditions; ids: Record<string, string> } {
  const shapes: ShapeDef[] = [];
  const patterns: PatternDef[] = [];
  const backgrounds: BackgroundDef[] = [];
  const templates: DesignTemplate[] = [];
  const ids: Record<string, string> = {};
  for (const it of s.batch.items) {
    const d = s.decisions[it.id];
    if (d?.status !== "approved" || d.added || (onlyIds && !onlyIds.includes(it.id))) continue;
    const id = libraryId(it.kind, s.batch.id, it.id);
    const label = d.label ?? it.label;
    const group = d.group ?? it.group;
    ids[it.id] = id;
    // Imported designs say nothing about the sport: untagged (shown for every kind), as a single import saves them.
    const madeFor: MadeForId[] | undefined = it.madeFor?.length ? [...it.madeFor] : it.source ? undefined : ["esports"];
    const tagged = madeFor ? { madeFor } : {};
    if (it.kind === "template" && it.template) templates.push({ ...structuredClone(it.template), id, name: label, group });
    else if (it.kind === "pattern" && it.tile)
      patterns.push({ id, label, category: group, kind: "tile", tile: { ...it.tile }, tags: it.source ? "imported" : "", scale: it.scale ?? 1, angle: it.angle ?? 0, imported: true, ...tagged });
    else if (it.kind === "background" && it.art) backgrounds.push({ id, label, group, art: cloneArt(it.art), imported: true });
    else if (it.art) {
      const ratio = it.art.vw / it.art.vh;
      shapes.push({ id, label, group, path: "", square: ratio > 0.6 && ratio < 1.6, art: cloneArt(it.art), imported: true, ...tagged });
    }
  }
  return { additions: { shapes, patterns, backgrounds, ...(templates.length ? { templates } : {}) }, ids };
}

const cloneArt = (a: NonNullable<ReviewItem["art"]>) => ({ vw: a.vw, vh: a.vh, groups: a.groups.map((g) => ({ ...g, original: g.original ?? g.color, share: g.share ?? 0 })) });

/** Newest batch first; batches still waiting for a verdict before finished ones. */
export function sortBatches(list: ReviewBatchState[]): ReviewBatchState[] {
  const rank = (s: ReviewBatchState) => ({ waiting: 0, "to-add": 1, done: 2 })[batchStage(tally(s))];
  return [...list].sort((a, b) => rank(a) - rank(b) || b.batch.createdAt.localeCompare(a.batch.createdAt));
}

/** A new batch id for a batch import: "imp-20261220-143005-a3f9-2" (date, time, a random part, the file's place). */
export function importBatchId(at: Date, n: number, rand = Math.random().toString(36).slice(2, 6)): string {
  const p = (v: number) => String(v).padStart(2, "0");
  const stamp = `${at.getFullYear()}${p(at.getMonth() + 1)}${p(at.getDate())}-${p(at.getHours())}${p(at.getMinutes())}${p(at.getSeconds())}`;
  return `imp-${stamp}-${rand.toLowerCase().replace(/[^a-z0-9]/g, "0")}-${n}`;
}
