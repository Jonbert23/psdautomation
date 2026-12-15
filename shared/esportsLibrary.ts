import type { PatternDef, ShapeDef } from "./elements";
import { REF_PATTERN_GROUPS, REF_PATTERNS, REF_SET_BEFORE, REF_SHAPE_GROUPS, REF_SHAPES } from "./esportsElements";

/**
 * The Esports & gaming library: the elements and seamless patterns drawn in scripts/art and built into
 * shared/esportsArt.ts. It was cleared on 2026-12-13 to start over with new, measured, high-quality designs, so
 * it is empty until the first new design is built (scripts/art/build.py).
 */

export const ESPORTS_SHAPE_GROUPS: string[] = [...REF_SHAPE_GROUPS];

/** Every piece (templates draw with them), with each family's combined element just before its first piece. */
export const ESPORTS_SHAPES: ShapeDef[] = REF_SHAPES.flatMap((s) => {
  const set = REF_SET_BEFORE.get(s.id);
  return set ? [set, s] : [s];
});

export const ESPORTS_PATTERN_GROUPS: string[] = [...REF_PATTERN_GROUPS];

export const ESPORTS_PATTERNS: PatternDef[] = [...REF_PATTERNS];
