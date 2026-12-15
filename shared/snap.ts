import type { Rect } from "./imageMeta";

export interface SnapGuide {
  axis: "x" | "y";
  /** Artwork pixels on the panel. */
  at: number;
}

/**
 * Canva-style smart snapping: moves `box` so its left/centre/right (and top/middle/bottom) land on the
 * nearest target line within `threshold` pixels. Returns the snapped box and the guides to draw.
 */
export function snapBox(box: Rect, xs: number[], ys: number[], threshold: number): { box: Rect; guides: SnapGuide[] } {
  const guides: SnapGuide[] = [];
  const pick = (edges: number[], targets: number[]) => {
    let best: { delta: number; at: number } | null = null;
    for (const e of edges)
      for (const t of targets) {
        const d = t - e;
        if (Math.abs(d) <= threshold && (!best || Math.abs(d) < Math.abs(best.delta))) best = { delta: d, at: t };
      }
    return best;
  };
  const sx = pick([box.x, box.x + box.w / 2, box.x + box.w], xs);
  const sy = pick([box.y, box.y + box.h / 2, box.y + box.h], ys);
  const next = { ...box };
  if (sx) {
    next.x += sx.delta;
    guides.push({ axis: "x", at: sx.at });
  }
  if (sy) {
    next.y += sy.delta;
    guides.push({ axis: "y", at: sy.at });
  }
  return { box: next, guides };
}

/** Lines a layer can snap to: the panel's edges and centre, plus every other layer's edges and centre. */
export function snapTargets(panel: { w: number; h: number }, others: Rect[]): { xs: number[]; ys: number[] } {
  const xs = [0, panel.w / 2, panel.w];
  const ys = [0, panel.h / 2, panel.h];
  for (const o of others) {
    xs.push(o.x, o.x + o.w / 2, o.x + o.w);
    ys.push(o.y, o.y + o.h / 2, o.y + o.h);
  }
  return { xs, ys };
}

/** Rotation from the box centre to the pointer, snapped to 15° steps with Shift, else to the nearest right angle within 3°. */
export function rotationFromPointer(center: { x: number; y: number }, pointer: { x: number; y: number }, stepped: boolean): number {
  let deg = (Math.atan2(pointer.y - center.y, pointer.x - center.x) * 180) / Math.PI + 90;
  deg = ((deg % 360) + 360) % 360;
  if (stepped) return (Math.round(deg / 15) * 15) % 360;
  const right = Math.round(deg / 90) * 90;
  return Math.abs(deg - right) <= 3 ? right % 360 : Math.round(deg * 10) / 10;
}
