import { parseD, type Pt } from "./geom";

/**
 * Outlines drawn into a small black-and-white grid, so two drawings can be compared by how much of them overlaps:
 * the same element saved again (recoloured, renamed, nudged, from another file) still matches, a different one
 * does not. Colour never counts: library shapes are recolourable.
 */

export const GRID = 32;

export interface Mask {
  bits: Uint8Array;
  /** Cells filled. */
  count: number;
  /** Width over height of what was drawn, when known (shapes stored in a 0–100 square have lost it). */
  aspect: number | null;
}

/** A path's outlines as polygons (curves walked in short steps), mapped through `f`. */
function polygons(d: string, f: (p: Pt) => Pt): Pt[][] {
  const out: Pt[][] = [];
  for (const s of parseD(d)) {
    const poly: Pt[] = [f(s.start)];
    let p0 = s.start;
    for (const q of s.segs) {
      if (q.t === "L") poly.push(f(q.p));
      else
        for (let i = 1; i <= 8; i++) {
          const t = i / 8;
          const u = 1 - t;
          poly.push(
            f([
              u * u * u * p0[0] + 3 * u * u * t * q.c1[0] + 3 * u * t * t * q.c2[0] + t * t * t * q.p[0],
              u * u * u * p0[1] + 3 * u * u * t * q.c1[1] + 3 * u * t * t * q.c2[1] + t * t * t * q.p[1],
            ]),
          );
        }
      p0 = q.p;
    }
    if (poly.length >= 3) out.push(poly);
  }
  return out;
}

/** The outlines of `ds` inside `frame`, filled even-odd, on a GRID×GRID mask (a row's cells are scanned at their middle). */
export function maskOf(ds: string[], frame: { x: number; y: number; w: number; h: number }, aspect: number | null = frame.w / Math.max(1e-9, frame.h)): Mask {
  const bits = new Uint8Array(GRID * GRID);
  const fx = GRID / Math.max(1e-9, frame.w);
  const fy = GRID / Math.max(1e-9, frame.h);
  // Each drawing is filled on its own and the masks are merged, so shapes stacked in one colour don't cancel out.
  for (const d of ds.map((d) => polygons(d, (p) => [(p[0] - frame.x) * fx, (p[1] - frame.y) * fy]))) {
    for (let row = 0; row < GRID; row++) {
      const y = row + 0.5;
      const xs: number[] = [];
      for (const poly of d)
        for (let i = 0; i < poly.length; i++) {
          const a = poly[i];
          const b = poly[(i + 1) % poly.length];
          if (a[1] <= y !== b[1] <= y) xs.push(a[0] + ((y - a[1]) / (b[1] - a[1])) * (b[0] - a[0]));
        }
      xs.sort((p, q) => p - q);
      for (let i = 0; i + 1 < xs.length; i += 2) {
        const c0 = Math.max(0, Math.ceil(xs[i] - 0.5));
        const c1 = Math.min(GRID - 1, Math.floor(xs[i + 1] - 0.5));
        for (let c = c0; c <= c1; c++) bits[row * GRID + c] = 1;
      }
    }
  }
  let count = 0;
  for (const b of bits) count += b;
  return { bits, count, aspect };
}

/** The outlines' own box, for masks of a piece measured on its own. */
export function boxOfPaths(ds: string[]): { x: number; y: number; w: number; h: number } | null {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (const d of ds)
    for (const poly of polygons(d, (p) => p))
      for (const [x, y] of poly) {
        x0 = Math.min(x0, x);
        y0 = Math.min(y0, y);
        x1 = Math.max(x1, x);
        y1 = Math.max(y1, y);
      }
  return Number.isFinite(x0) && x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
}

/** How alike two masks are: shared cells over cells in either (1 = the same drawing). */
export function overlap(a: Mask, b: Mask): number {
  if (!a.count || !b.count) return 0;
  let both = 0;
  let either = 0;
  for (let i = 0; i < a.bits.length; i++) {
    both += a.bits[i] & b.bits[i];
    either += a.bits[i] | b.bits[i];
  }
  return both / either;
}

/** The same drawing: proportions (when both are known) within a fifth of each other and nearly every cell shared. */
export function sameDrawing(a: Mask, b: Mask, min = 0.88): boolean {
  if (a.aspect && b.aspect) {
    const r = a.aspect / b.aspect;
    if (r < 0.8 || r > 1.25) return false;
  }
  // Cheap check first: very different amounts of ink can't overlap enough.
  if (Math.min(a.count, b.count) / Math.max(a.count, b.count) < min) return false;
  return overlap(a, b) >= min;
}
