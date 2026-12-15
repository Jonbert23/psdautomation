import type { BackgroundDef, PatternDef, ShapeDef } from "../elements";
import type { ElementCandidate, PatternCandidate } from "./extract";
import { boxOfPaths, maskOf, sameDrawing, type Mask } from "./fingerprint";

/**
 * What an upload already has in the library: the same element, pattern or background saved before (built in, or
 * imported from another file), however it was coloured or named. Checked on the Import page so nothing is saved twice.
 */

export interface LibraryMatch {
  kind: "element" | "background" | "pattern";
  id: string;
  label: string;
  group: string;
}

const cache = new WeakMap<object, Mask | null>();
function cached(key: object, make: () => Mask | null): Mask | null {
  if (!cache.has(key)) cache.set(key, make());
  return cache.get(key) ?? null;
}

/** A drawing measured on its own box (where it sat doesn't matter for an element). */
function ownMask(ds: string[], aspect?: number | null): Mask | null {
  const box = boxOfPaths(ds);
  return box ? maskOf(ds, box, aspect === undefined ? box.w / box.h : aspect) : null;
}

/** A library shape: its artwork, or its outline in the 0–100 square (whose proportions are lost). */
const shapeMask = (s: ShapeDef) =>
  cached(s, () => (s.art?.groups.length ? ownMask(s.art.groups.map((g) => g.d)) : s.path ? maskOf([s.path], { x: 0, y: 0, w: 100, h: 100 }, null) : null));

/** An upload's element on its own. */
const elementMask = (el: ElementCandidate) =>
  cached(el, () => (el.path ? maskOf([el.path], { x: 0, y: 0, w: 100, h: 100 }, el.art.vw > 0 && el.art.vh > 0 ? el.art.vw / el.art.vh : null) : ownMask(el.art.groups.map((g) => g.d))));

/** A background over its whole artboard: where it lies on the part matters. */
const backgroundMask = (b: BackgroundDef) => cached(b, () => maskOf(b.art.groups.map((g) => g.d), { x: 0, y: 0, w: b.art.vw, h: b.art.vh }));

/** An upload's element placed in its design's artboard, as it would be saved as a background. */
const placed = new WeakMap<ElementCandidate, Mask>();
function placedCache(el: ElementCandidate): Mask {
  let m = placed.get(el);
  if (!m) {
    const { x, y, w, h } = el.box;
    // The element's own drawing, mapped into the artboard as fractions (the artboard is 0–1 on both sides here).
    const own = el.path ? { d: [el.path], vw: 100, vh: 100 } : { d: el.art.groups.map((g) => g.d), vw: el.art.vw, vh: el.art.vh };
    const frame = { x: -x * (own.vw / w), y: -y * (own.vh / h), w: own.vw / w, h: own.vh / h };
    m = maskOf(own.d, frame);
    placed.set(el, m);
  }
  return m;
}

const tileMask = (t: { d: string; w: number; h: number }) => maskOf([t.d], { x: 0, y: 0, w: t.w, h: t.h });

/** The library element or background this upload's piece already is, if any. */
export function findElementInLibrary(el: ElementCandidate, shapes: readonly ShapeDef[], backgrounds: readonly BackgroundDef[]): LibraryMatch | null {
  const mine = elementMask(el);
  if (mine)
    for (const s of shapes) {
      const theirs = shapeMask(s);
      if (theirs && sameDrawing(mine, theirs)) return { kind: "element", id: s.id, label: s.label, group: s.group };
    }
  if (backgrounds.length) {
    const here = placedCache(el);
    for (const b of backgrounds) {
      const theirs = backgroundMask(b);
      if (theirs && sameDrawing(here, theirs, 0.85)) return { kind: "background", id: b.id, label: b.label, group: b.group };
    }
  }
  return null;
}

/** The library pattern this upload's pattern already is: the same tile, whatever its colour or name. */
export function findPatternInLibrary(p: PatternCandidate, patterns: readonly PatternDef[]): LibraryMatch | null {
  const mine = tileMask(p.tile);
  for (const q of patterns) {
    if (!q.tile) continue;
    const theirs = cached(q, () => tileMask(q.tile!));
    if (theirs && sameDrawing(mine, theirs)) return { kind: "pattern", id: q.id, label: q.label, group: q.category };
  }
  return null;
}

