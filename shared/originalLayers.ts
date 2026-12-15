import type { RecipeLayer } from "./designTemplates";

/**
 * Helpers for original designs, in their own module so the batch files (which esportsOriginals.ts imports) can use
 * them without a circular import.
 */

/** A layer and its mirror on the other side of the panel (a piece drawn against the left seam). */
export function mirrored(l: RecipeLayer): RecipeLayer[] {
  const [x, y, w, h] = l.box!;
  return [l, { ...l, box: [1 - x - w, y, w, h], flip: !l.flip, ...(l.rotation ? { rotation: -l.rotation } : {}) }];
}
