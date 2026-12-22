/**
 * Fitted regions (fit.py's JSON) as Pen paths. Each region is a closed outline of few Pen points: a point with
 * handles leaves it on a fitted cubic curve, a point without them on a straight line (bezfit.py). Older fits with
 * `runs` (knots with automatic handles) still load.
 */
import { hole, shape, solid } from "./penArt";
import type { PenPath, PenPoint, PenSub } from "./penPath";
import { applyAuto } from "./penPath";

export interface FitRegion {
  /** One entry per Pen point: [x, y] (a straight line leaves it) or [x, y, out-handle x, y, next point's in-handle x, y]. */
  bez?: number[][];
  runs?: [number, number][][];
  hole: boolean;
  smooth?: boolean;
  area: number;
}

export interface Fit {
  w: number;
  h: number;
  regions: Record<string, FitRegion[]>;
}

/** A closed outline from bez entries: handles as fitted, nothing added. */
export function bezSub(bez: number[][]): PenSub {
  const pts: PenPoint[] = bez.map(([x, y]) => ({ x, y }));
  bez.forEach((b, i) => {
    if (b.length < 6) return;
    pts[i].out = { x: b[2], y: b[3] };
    pts[(i + 1) % pts.length].in = { x: b[4], y: b[5] };
  });
  // A point where the curve was split keeps its two handles in one line: a smooth Pen point, edited as one.
  for (const q of pts) {
    if (!q.in || !q.out) continue;
    const ax = q.in.x - q.x, ay = q.in.y - q.y, bx = q.out.x - q.x, by = q.out.y - q.y;
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by);
    if (la > 0 && lb > 0 && (ax * bx + ay * by) / (la * lb) < -0.995) q.smooth = true;
  }
  return { closed: true, points: pts };
}

export function regionPath(fit: Fit, name: string, keep?: (r: { area: number }, i: number) => boolean): PenPath {
  return (fit.regions[name] ?? [])
    .filter((r, i) => !keep || keep(r, i))
    .map((r) => {
      let s: PenSub;
      if (r.bez) s = bezSub(r.bez);
      else if (r.smooth) {
        const pts = r.runs![0].slice(0, -1).map(([x, y]) => ({ x, y, auto: true }));
        s = applyAuto([{ closed: true, points: pts }])[0];
      } else s = shape(r.runs!.map((run) => run.map(([x, y]) => ({ x, y }))));
      return r.hole ? hole(s) : solid(s);
    });
}
