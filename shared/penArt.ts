/**
 * Pen art: drawing tools for jersey artwork built only from Pen geometry. A spine is any smooth curve walked by arc
 * length; a width profile turns it into a brush-tapered ribbon; cells and polygons can be mapped inside the ribbon so
 * detail bends with it. Outlines are Pen points with automatic handles placed on analytic curves, so every edge is
 * smooth (no tracing, no wobble). Shared by the element generator (scripts/library/penart) and pen-built originals.
 */
import { applyAuto, bezierAt, cubic, penToD, pathBounds, reverseSub, segments, type PenPath, type PenPoint, type PenSub, type Pt } from "./penPath";

export const TAU = Math.PI * 2;
export const pt = (x: number, y: number): PenPoint => ({ x, y });

/* ---------- spine: any smooth curve, walked by arc length ---------- */

export type Curve = (t: number) => Pt;
export interface Spine {
  at: (u: number) => Pt; // u in 0..1 by arc length
  normal: (u: number) => Pt;
  length: number;
}
export function spine(f: Curve): Spine {
  const N = 2000;
  const ts: number[] = [0];
  const ls: number[] = [0];
  let prev = f(0);
  for (let i = 1; i <= N; i++) {
    const q = f(i / N);
    ls.push(ls[i - 1] + Math.hypot(q.x - prev.x, q.y - prev.y));
    ts.push(i / N);
    prev = q;
  }
  const L = ls[N];
  const tOf = (u: number) => {
    const s = Math.max(0, Math.min(1, u)) * L;
    let lo = 0, hi = N;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (ls[m] < s) lo = m;
      else hi = m;
    }
    const k = ls[hi] - ls[lo] ? (s - ls[lo]) / (ls[hi] - ls[lo]) : 0;
    return ts[lo] + k * (ts[hi] - ts[lo]);
  };
  const at = (u: number) => f(tOf(u));
  const normal = (u: number) => {
    const t = tOf(u);
    const a = f(Math.max(0, t - 1e-4)), b = f(Math.min(1, t + 1e-4));
    const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    return { x: -(b.y - a.y) / l, y: (b.x - a.x) / l };
  };
  return { at, normal, length: L };
}
/** A smooth curve through knots (Pen points with automatic handles, as the Curvature Pen makes them). */
export function through(knots: [number, number][]): Curve {
  const sub = applyAuto([{ closed: false, points: knots.map(([x, y], i) => ({ x, y, ...(i > 0 && i < knots.length - 1 ? { auto: true } : {}) })) }])[0];
  const segs = segments(sub).map(([i, j]) => cubic(sub.points[i], sub.points[j]));
  return (t) => {
    const s = Math.min(segs.length - 1e-9, t * segs.length);
    const k = Math.floor(s);
    return bezierAt(segs[k], s - k);
  };
}
export const arc = (cx: number, cy: number, r0: number, r1: number, a0: number, a1: number): Curve => (t) => {
  const a = a0 + (a1 - a0) * t, r = r0 + (r1 - r0) * t;
  return { x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) };
};

/** A point in the ribbon: u along it, v across (-1..1) at half-width w(u). */
export const map = (s: Spine, w: (u: number) => number) => (u: number, v: number): Pt => {
  const p = s.at(u), n = s.normal(u), h = (w(u) / 2) * v;
  return { x: p.x + n.x * h, y: p.y + n.y * h };
};

/* ---------- outlines from analytic points ---------- */

/**
 * A closed shape from runs of points on smooth analytic curves: each run becomes Pen points with automatic handles,
 * and the joins between runs are corners. Dense enough runs reproduce the curves exactly to the eye.
 */
export function shape(runs: Pt[][]): PenSub {
  const points: PenPoint[] = [];
  for (const run of runs) run.forEach((q, i) => {
    const prev = points[points.length - 1];
    if (prev && i === 0 && Math.hypot(prev.x - q.x, prev.y - q.y) < 1e-6) return;
    points.push({ x: q.x, y: q.y, ...(i > 0 && i < run.length - 1 ? { auto: true } : {}) });
  });
  const f = points[0], l = points[points.length - 1];
  if (Math.hypot(f.x - l.x, f.y - l.y) < 1e-6) points.pop();
  return applyAuto([{ closed: true, points }])[0];
}
export const run = (n: number, g: (k: number) => Pt) => Array.from({ length: n + 1 }, (_, i) => g(i / n));

export function area(s: PenSub): number {
  const q: Pt[] = [];
  for (const [i, j] of segments({ ...s, closed: true })) {
    const c = cubic(s.points[i], s.points[j]);
    for (let n = 0; n < 8; n++) q.push(bezierAt(c, n / 8));
  }
  let a = 0;
  for (let i = 0; i < q.length; i++) a += q[i].x * q[(i + 1) % q.length].y - q[(i + 1) % q.length].x * q[i].y;
  return a / 2;
}
export const solid = (s: PenSub) => (area(s) < 0 ? reverseSub(s) : s);
export const hole = (s: PenSub) => (area(s) > 0 ? reverseSub(s) : s);

/** A brush stroke: the whole ribbon from u0 to u1 (tips where the width is 0). `cut` slants a blunt start. */
export function stroke(s: Spine, w: (u: number) => number, n = 48, cut = 0): PenSub {
  const m = map(s, w);
  return solid(shape([run(n, (k) => m(cut + (1 - cut) * k, 1)), run(n, (k) => m(1 - k, -1))]));
}
/** A cell of the ribbon between u0..u1 and v0..v1, its long sides following the curve. */
export function cell(m: (u: number, v: number) => Pt, u0: number, u1: number, v0: number, v1: number): PenSub {
  const n = Math.max(2, Math.ceil((u1 - u0) * 60));
  return shape([run(n, (k) => m(u0 + (u1 - u0) * k, v0)), [m(u1, v0), m(u1, v1)], run(n, (k) => m(u1 - (u1 - u0) * k, v1)), [m(u0, v1), m(u0, v0)]]);
}
/** A polygon in ribbon space (u, v), its edges bent with the ribbon. */
export function quad(m: (u: number, v: number) => Pt, corners: [number, number][]): PenSub {
  const runs = corners.map(([u0, v0], i) => {
    const [u1, v1] = corners[(i + 1) % corners.length];
    return run(8, (k) => m(u0 + (u1 - u0) * k, v0 + (v1 - v0) * k));
  });
  return shape(runs);
}

/** Width that swells fast from a blunt start and tapers long to a hairline. */
export const brush = (W: number, p = 1.15) => (u: number) => W * Math.pow(1 - u, p) * Math.min(1, 0.55 + u * 6);
/** Width that swells from a point to a belly and tapers again (both ends sharp). */
export const leaf = (W: number, peak = 0.4, p = 0.9) => (u: number) => W * Math.pow(Math.sin(Math.PI * Math.pow(u, Math.log(0.5) / Math.log(peak))), p);


/** An even-width band along a polyline, with mitred corners and square ends (a Pen line of one width). */
export function band(pts: Pt[], w: number): PenSub {
  const h = w / 2;
  const n = pts.length;
  const unit = (x: number, y: number) => {
    const l = Math.hypot(x, y) || 1;
    return { x: x / l, y: y / l };
  };
  const side = (sgn: number) =>
    pts.map((p, i) => {
      const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      const d1 = i > 0 ? unit(p.x - a.x, p.y - a.y) : unit(b.x - p.x, b.y - p.y);
      const d2 = i < n - 1 ? unit(b.x - p.x, b.y - p.y) : d1;
      const n1 = { x: -d1.y, y: d1.x }, n2 = { x: -d2.y, y: d2.x };
      const m = unit(n1.x + n2.x, n1.y + n2.y);
      const k = h / Math.max(0.2, m.x * n1.x + m.y * n1.y);
      return pt(p.x + sgn * m.x * k, p.y + sgn * m.y * k);
    });
  return solid({ closed: true, points: [...side(1), ...side(-1).reverse()] });
}

/** An even-width band along a smooth curve (u from u0 to u1), its edges following the curve. */
export function curveBand(s: Spine, w: number, u0 = 0, u1 = 1, n = 48): PenSub {
  const m = map(s, () => w);
  return solid(shape([run(n, (k) => m(u0 + (u1 - u0) * k, 1)), [m(u1, 1), m(u1, -1)], run(n, (k) => m(u1 - (u1 - u0) * k, -1)), [m(u0, -1), m(u0, 1)]]));
}

/**
 * A piece of artwork drawn in a W × H panel space, as a box (fractions of the panel) and a Pen path in that box's
 * 0–100 square, ready for a template layer. Returns null for empty art.
 */
export function placeArt(path: PenPath, W: number, H: number): { box: [number, number, number, number]; d: string } | null {
  const b = pathBounds(path);
  if (!b || b.w <= 0 || b.h <= 0) return null;
  const f = (q: Pt) => ({ x: ((q.x - b.x) / b.w) * 100, y: ((q.y - b.y) / b.h) * 100 });
  const fit = path.map((sub) => ({ ...sub, points: sub.points.map((q) => ({ ...f(q), ...(q.in ? { in: f(q.in) } : {}), ...(q.out ? { out: f(q.out) } : {}) })) }));
  const r = (v: number) => Math.round(v * 10000) / 10000;
  return { box: [r(b.x / W), r(b.y / H), r(b.w / W), r(b.h / H)], d: penToD(fit).replace(/-?\d+\.\d{3,}/g, (v) => String(Math.round(Number(v) * 100) / 100)) };
}
