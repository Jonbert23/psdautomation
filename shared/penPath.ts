/**
 * Editable Bézier paths for the Pen tool: anchors with in/out handles, as in Illustrator and Photoshop.
 *
 * A path is a list of sub-paths; each is a list of anchors and whether it is closed. A segment from anchor a to b is a
 * cubic curve with control points a.out and b.in (a missing handle sits on its anchor, so a segment with no handles
 * is a straight line). `smooth` anchors keep their two handles in one line when either is dragged.
 *
 * Coordinates are plain numbers: the editor works in panel pixels and the layer stores them in its 0–100 box
 * (the same space as a shape layer's `path`, see shared/render.ts).
 */

export interface Pt {
  x: number;
  y: number;
}

export interface PenPoint extends Pt {
  in?: Pt;
  out?: Pt;
  /** Handles stay in one line (a smooth point). Without it the point is a corner, or a cusp when it has handles. */
  smooth?: boolean;
  /**
   * A Curvature Pen point: its handles are worked out from its neighbours, so the curve flows smoothly through it
   * (see applyAuto). Dragging one of its handles by hand ends that.
   */
  auto?: boolean;
}

/**
 * How a sub-path combines with the ones before it, as Photoshop's path operations: Combine Shapes (the default),
 * Subtract Front Shape, Intersect Shape Areas, Exclude Overlapping Shapes. The first sub-path's own is ignored.
 */
export type PathOp = "add" | "subtract" | "intersect" | "exclude";

export interface PenSub {
  points: PenPoint[];
  closed: boolean;
  op?: PathOp;
}

/** Does the path use path operations other than plain combining? (It then needs the compositing renderer.) */
export function hasPathOps(p: PenPath | undefined): boolean {
  return !!p && p.some((s, i) => i > 0 && s.op && s.op !== "add");
}

/** Sub-path fields other than its points (closed, op), to keep when a sub-path is rebuilt. */
const subOf = (s: PenSub) => ({ closed: s.closed, ...(s.op && s.op !== "add" ? { op: s.op } : {}) });

export type PenPath = PenSub[];

const R = (n: number) => Math.round(n * 1000) / 1000;
const fmt = (n: number) => String(R(n));
export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
const same = (a: Pt, b: Pt) => Math.abs(a.x - b.x) < 1e-9 && Math.abs(a.y - b.y) < 1e-9;

export function clonePath(p: PenPath): PenPath {
  return p.map((s) => ({ ...subOf(s), points: s.points.map((q) => ({ ...q, ...(q.in ? { in: { ...q.in } } : {}), ...(q.out ? { out: { ...q.out } } : {}) })) }));
}

/** Every point of a path through `f` (anchors and handles alike). */
export function mapPath(p: PenPath, f: (q: Pt) => Pt): PenPath {
  return p.map((s) => ({
    ...subOf(s),
    points: s.points.map((q) => {
      const a = f(q);
      return { x: a.x, y: a.y, ...(q.in ? { in: f(q.in) } : {}), ...(q.out ? { out: f(q.out) } : {}), ...(q.smooth ? { smooth: true } : {}), ...(q.auto ? { auto: true } : {}) };
    }),
  }));
}

/** The segments of a sub-path as [from, to] anchor indexes (closing segment last). */
export function segments(s: PenSub): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < s.points.length; i++) out.push([i, i + 1]);
  if (s.closed && s.points.length > 1) out.push([s.points.length - 1, 0]);
  return out;
}

/** The four control points of the segment from a to b. */
export function cubic(a: PenPoint, b: PenPoint): [Pt, Pt, Pt, Pt] {
  return [a, a.out ?? a, b.in ?? b, b];
}

export function isLine(a: PenPoint, b: PenPoint): boolean {
  return (!a.out || same(a.out, a)) && (!b.in || same(b.in, b));
}

export function bezierAt([p0, p1, p2, p3]: [Pt, Pt, Pt, Pt], t: number): Pt {
  const u = 1 - t;
  const a = u * u * u;
  const b = 3 * u * u * t;
  const c = 3 * u * t * t;
  const d = t * t * t;
  return { x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y };
}

/** SVG path data for a path (absolute M, L, C, Z). */
export function penToD(p: PenPath): string {
  const parts: string[] = [];
  for (const s of p) {
    if (!s.points.length) continue;
    const first = s.points[0];
    parts.push(`M${fmt(first.x)} ${fmt(first.y)}`);
    for (const [i, j] of segments(s)) {
      const a = s.points[i];
      const b = s.points[j];
      if (isLine(a, b)) {
        // A straight closing segment is drawn by Z.
        if (!(j === 0 && s.closed)) parts.push(`L${fmt(b.x)} ${fmt(b.y)}`);
      } else {
        const [, c1, c2] = cubic(a, b);
        parts.push(`C${fmt(c1.x)} ${fmt(c1.y)} ${fmt(c2.x)} ${fmt(c2.y)} ${fmt(b.x)} ${fmt(b.y)}`);
      }
    }
    if (s.closed) parts.push("Z");
  }
  return parts.join("");
}

/** Where a cubic's x or y turns (t in 0..1), for exact bounds. */
function extrema(a: number, b: number, c: number, d: number): number[] {
  // Derivative: 3[(−a+3b−3c+d)t² + 2(a−2b+c)t + (b−a)]
  const A = -a + 3 * b - 3 * c + d;
  const B = 2 * (a - 2 * b + c);
  const C = b - a;
  const out: number[] = [];
  if (Math.abs(A) < 1e-12) {
    if (Math.abs(B) > 1e-12) out.push(-C / B);
  } else {
    const disc = B * B - 4 * A * C;
    if (disc >= 0) {
      const r = Math.sqrt(disc);
      out.push((-B + r) / (2 * A), (-B - r) / (2 * A));
    }
  }
  return out.filter((t) => t > 0 && t < 1);
}

/** The box the drawn path covers (curves included exactly, handles not). */
export function pathBounds(p: PenPath): { x: number; y: number; w: number; h: number } | null {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  const add = (q: Pt) => {
    x0 = Math.min(x0, q.x);
    y0 = Math.min(y0, q.y);
    x1 = Math.max(x1, q.x);
    y1 = Math.max(y1, q.y);
  };
  for (const s of p) {
    for (const q of s.points) add(q);
    for (const [i, j] of segments(s)) {
      const c = cubic(s.points[i], s.points[j]);
      if (isLine(s.points[i], s.points[j])) continue;
      for (const t of [...extrema(c[0].x, c[1].x, c[2].x, c[3].x), ...extrema(c[0].y, c[1].y, c[2].y, c[3].y)]) add(bezierAt(c, t));
    }
  }
  if (!Number.isFinite(x0)) return null;
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

/** The nearest place on a segment to `p`: its parameter and distance. */
export function nearestOnSegment(a: PenPoint, b: PenPoint, p: Pt): { t: number; d: number; at: Pt } {
  const c = cubic(a, b);
  let best = { t: 0, d: Infinity, at: a as Pt };
  const N = 48;
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const q = bezierAt(c, t);
    const d = dist(q, p);
    if (d < best.d) best = { t, d, at: q };
  }
  // Refine around the best sample.
  let lo = Math.max(0, best.t - 1 / N);
  let hi = Math.min(1, best.t + 1 / N);
  for (let k = 0; k < 20; k++) {
    const m1 = lo + (hi - lo) / 3;
    const m2 = hi - (hi - lo) / 3;
    if (dist(bezierAt(c, m1), p) < dist(bezierAt(c, m2), p)) hi = m2;
    else lo = m1;
  }
  const t = (lo + hi) / 2;
  const at = bezierAt(c, t);
  const d = dist(at, p);
  return d < best.d ? { t, d, at } : best;
}

/** Adds an anchor at t on segment [i, j] of sub-path `si` without changing the drawn shape. Returns the new index. */
export function insertPoint(p: PenPath, si: number, seg: number, t: number): { path: PenPath; index: number } {
  const out = clonePath(p);
  const s = out[si];
  const [i, j] = segments(s)[seg];
  const a = s.points[i];
  const b = s.points[j];
  let np: PenPoint;
  if (isLine(a, b)) {
    np = { ...lerp(a, b, t) };
  } else {
    const [p0, p1, p2, p3] = cubic(a, b);
    const q0 = lerp(p0, p1, t);
    const q1 = lerp(p1, p2, t);
    const q2 = lerp(p2, p3, t);
    const r0 = lerp(q0, q1, t);
    const r1 = lerp(q1, q2, t);
    const m = lerp(r0, r1, t);
    a.out = q0;
    b.in = q2;
    np = { x: m.x, y: m.y, in: r0, out: r1, smooth: true };
  }
  const index = j === 0 ? s.points.length : j;
  s.points.splice(index, 0, np);
  return { path: out, index };
}

/** Removes an anchor; a sub-path left with fewer than two anchors is dropped. */
export function deletePoint(p: PenPath, si: number, i: number): PenPath {
  const out = clonePath(p);
  out[si].points.splice(i, 1);
  if (out[si].points.length < 2) out.splice(si, 1);
  return out;
}

/** Removes several anchors at once (keys "sub:index"); sub-paths left with under two anchors go too. */
export function deletePoints(p: PenPath, keys: Set<string>): PenPath {
  const out: PenPath = [];
  p.forEach((s, si) => {
    const points = s.points.filter((_, i) => !keys.has(`${si}:${i}`));
    if (points.length >= 2) out.push({ ...subOf(s), closed: s.closed && points.length > 2, points: points.map((q) => ({ ...q })) });
  });
  return out;
}

/** Turns a point into a plain corner (no handles). */
export function makeCorner(q: PenPoint): PenPoint {
  return { x: q.x, y: q.y };
}

/** A Curvature Pen point (its handles follow its neighbours). */
export function makeAuto(q: Pt): PenPoint {
  return { x: q.x, y: q.y, auto: true, smooth: true };
}

/**
 * Works out the handles of every Curvature Pen point, as Photoshop's Curvature Pen does: the curve passes through
 * the point along the line from the point before to the point after, each handle a third of the way to its
 * neighbour. The ends of an open path have no neighbour on one side, so they get no handle there.
 */
export function applyAuto(p: PenPath): PenPath {
  if (!p.some((s) => s.points.some((q) => q.auto))) return p;
  return p.map((s) => {
    const n = s.points.length;
    return {
      ...subOf(s),
      points: s.points.map((q, i) => {
        if (!q.auto) return q;
        const prev = i > 0 ? s.points[i - 1] : s.closed && n > 2 ? s.points[n - 1] : null;
        const next = i < n - 1 ? s.points[i + 1] : s.closed && n > 2 ? s.points[0] : null;
        const out: PenPoint = { x: q.x, y: q.y, auto: true, smooth: true };
        if (!prev || !next) {
          // An end of an open path: aim its one handle at the neighbour's own handle, so the end segment curves
          // gently into the next point rather than leaving straight.
          const other = prev ?? next;
          if (!other) return out;
          const towards = s.points.length > 2 ? autoAim(s, i, other === prev ? i - 1 : i + 1) : other;
          const d = dist(q, other) / 3;
          const len = dist(q, towards);
          if (len > 1e-9) {
            const h = { x: q.x + ((towards.x - q.x) / len) * d, y: q.y + ((towards.y - q.y) / len) * d };
            if (other === prev) out.in = h;
            else out.out = h;
          }
          return out;
        }
        const dx = next.x - prev.x;
        const dy = next.y - prev.y;
        const len = Math.hypot(dx, dy);
        if (len < 1e-9) return out;
        const ux = dx / len;
        const uy = dy / len;
        const a = dist(q, prev) / 3;
        const b = dist(q, next) / 3;
        out.in = { x: q.x - ux * a, y: q.y - uy * a };
        out.out = { x: q.x + ux * b, y: q.y + uy * b };
        return out;
      }),
    };
  });
}

/** Where the neighbour j's handle facing point i would sit (for an open end's handle). */
function autoAim(s: PenSub, i: number, j: number): Pt {
  const q = s.points[j];
  const n = s.points.length;
  const prev = j > 0 ? s.points[j - 1] : null;
  const next = j < n - 1 ? s.points[j + 1] : null;
  if (!q.auto || !prev || !next) return q;
  const dx = next.x - prev.x;
  const dy = next.y - prev.y;
  const len = Math.hypot(dx, dy);
  if (len < 1e-9) return q;
  const d = dist(q, s.points[i]) / 3;
  const sign = j > i ? -1 : 1; // facing back towards i
  return { x: q.x + (sign * dx * d) / len, y: q.y + (sign * dy * d) / len };
}

/**
 * Deletes points as Photoshop's Delete key does with the Direct Selection tool: each point goes with the segments
 * on both sides of it, so a path can fall into separate pieces. Pieces of a single point are dropped.
 */
export function deleteSplit(p: PenPath, keys: Set<string>): PenPath {
  const out: PenPath = [];
  p.forEach((s, si) => {
    const n = s.points.length;
    const gone = (i: number) => keys.has(`${si}:${i}`);
    if (![...Array(n).keys()].some(gone)) {
      out.push({ ...subOf(s), points: s.points.map((q) => ({ ...q })) });
      return;
    }
    // Walk the points from just after a deleted one, so a closed path's run wraps round correctly.
    const start = s.closed ? [...Array(n).keys()].find(gone)! + 1 : 0;
    let run: PenPoint[] = [];
    const flush = () => {
      if (run.length >= 2) {
        // The ends lose the handles that pointed into deleted segments.
        const a = { ...run[0] };
        const b = { ...run[run.length - 1] };
        delete a.in;
        delete b.out;
        run[0] = a;
        run[run.length - 1] = b;
        out.push({ ...subOf(s), closed: false, points: run });
      }
      run = [];
    };
    for (let k = 0; k < n; k++) {
      const i = (start + k) % n;
      if (gone(i)) flush();
      else run.push({ ...s.points[i] });
    }
    flush();
  });
  return out;
}

/** Ramer–Douglas–Peucker: the fewest of `pts` that stay within `tol` of the line they trace. */
function simplify(pts: Pt[], tol: number): Pt[] {
  if (pts.length < 3) return pts;
  const keep = new Array(pts.length).fill(false);
  keep[0] = keep[pts.length - 1] = true;
  const stack: [number, number][] = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let worst = -1;
    let at = -1;
    const ax = pts[a].x;
    const ay = pts[a].y;
    const dx = pts[b].x - ax;
    const dy = pts[b].y - ay;
    const len = Math.hypot(dx, dy) || 1e-9;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((pts[i].x - ax) * dy - (pts[i].y - ay) * dx) / len;
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (worst > tol && at > 0) {
      keep[at] = true;
      stack.push([a, at], [at, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/**
 * A freehand stroke (the Freeform Pen) as a smooth path: the stroke is thinned to the points that matter (within
 * `fit`, Photoshop's Curve Fit) and the curve flows through them. A stroke ending on its start closes.
 */
export function fitFreehand(stroke: Pt[], fit: number): PenPath {
  const pts = stroke.filter((q, i) => i === 0 || dist(q, stroke[i - 1]) > fit / 4);
  if (pts.length < 2) return [];
  const closed = pts.length > 4 && dist(pts[0], pts[pts.length - 1]) <= fit * 3;
  let key = simplify(pts, fit);
  if (closed && key.length > 3) key = key.slice(0, -1);
  return applyAuto([{ closed: closed && key.length > 2, points: key.map((q) => makeAuto(q)) }]);
}

/** Gives a point two handles, mirrored about it (a smooth point), with `out` at `to`. */
export function makeSmooth(q: PenPoint, to: Pt): PenPoint {
  return { x: q.x, y: q.y, out: { ...to }, in: { x: 2 * q.x - to.x, y: 2 * q.y - to.y }, smooth: true };
}

/** Moves one handle; a smooth point turns its other handle to stay in line (keeping that handle's length). */
export function moveHandle(q: PenPoint, which: "in" | "out", to: Pt, breakLine: boolean): PenPoint {
  const next: PenPoint = { ...q, [which]: { ...to } };
  delete next.auto;
  if (breakLine) {
    delete next.smooth;
    return next;
  }
  if (q.smooth) {
    const other = which === "in" ? "out" : "in";
    const o = q[other];
    const len = o ? dist(o, q) : dist(to, q);
    const d = dist(to, q);
    if (d > 1e-9) next[other] = { x: q.x - ((to.x - q.x) / d) * len, y: q.y - ((to.y - q.y) / d) * len };
  }
  return next;
}

/** Moves an anchor with its handles. */
export function moveAnchor(q: PenPoint, dx: number, dy: number): PenPoint {
  return {
    ...q,
    x: q.x + dx,
    y: q.y + dy,
    ...(q.in ? { in: { x: q.in.x + dx, y: q.in.y + dy } } : {}),
    ...(q.out ? { out: { x: q.out.x + dx, y: q.out.y + dy } } : {}),
  };
}

/**
 * Bends segment [i, j] so the place at parameter t moves by (dx, dy), as when dragging a curve in Illustrator.
 * A straight segment becomes a curve first.
 */
export function bendSegment(p: PenPath, si: number, seg: number, t: number, dx: number, dy: number): PenPath {
  const out = clonePath(p);
  const s = out[si];
  const [i, j] = segments(s)[seg];
  const a = s.points[i];
  const b = s.points[j];
  if (!a.out) a.out = lerp(a, b, 1 / 3);
  if (!b.in) b.in = lerp(a, b, 2 / 3);
  const tt = Math.min(0.95, Math.max(0.05, t));
  const k1 = 3 * (1 - tt) * (1 - tt) * tt;
  const k2 = 3 * (1 - tt) * tt * tt;
  const n = k1 * k1 + k2 * k2;
  a.out = { x: a.out.x + (dx * k1) / n, y: a.out.y + (dy * k1) / n };
  b.in = { x: b.in.x + (dx * k2) / n, y: b.in.y + (dy * k2) / n };
  // Bending through a smooth point keeps it smooth.
  if (a.smooth) Object.assign(a, moveHandle(a, "out", a.out, false));
  if (b.smooth) Object.assign(b, moveHandle(b, "in", b.in, false));
  return out;
}

/** `to` pulled onto the nearest 45° line from `from` (Shift while drawing). */
export function constrain45(from: Pt, to: Pt): Pt {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const len = Math.hypot(dx, dy);
  if (!len) return { ...to };
  const step = Math.PI / 4;
  const a = Math.round(Math.atan2(dy, dx) / step) * step;
  return { x: from.x + Math.cos(a) * len, y: from.y + Math.sin(a) * len };
}

/** Reverses a sub-path's direction (to continue drawing from its first point). */
export function reverseSub(s: PenSub): PenSub {
  return { ...subOf(s), points: [...s.points].reverse().map((q) => ({ x: q.x, y: q.y, ...(q.out ? { in: { ...q.out } } : {}), ...(q.in ? { out: { ...q.in } } : {}), ...(q.smooth ? { smooth: true } : {}), ...(q.auto ? { auto: true } : {}) })) };
}

/* ---------------- Reading SVG path data (to edit library shapes) ---------------- */

const KAPPA = 0.5522847498;

/** A rectangle's outline as a closed path of four corners. */
export function rectPath(x: number, y: number, w: number, h: number): PenPath {
  return [{ closed: true, points: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }] }];
}

/** An ellipse as four smooth points, as Illustrator draws one. */
export function ellipsePath(cx: number, cy: number, rx: number, ry: number): PenPath {
  const kx = rx * KAPPA;
  const ky = ry * KAPPA;
  return [
    {
      closed: true,
      points: [
        { x: cx, y: cy - ry, in: { x: cx - kx, y: cy - ry }, out: { x: cx + kx, y: cy - ry }, smooth: true },
        { x: cx + rx, y: cy, in: { x: cx + rx, y: cy - ky }, out: { x: cx + rx, y: cy + ky }, smooth: true },
        { x: cx, y: cy + ry, in: { x: cx + kx, y: cy + ry }, out: { x: cx - kx, y: cy + ry }, smooth: true },
        { x: cx - rx, y: cy, in: { x: cx - rx, y: cy + ky }, out: { x: cx - rx, y: cy - ky }, smooth: true },
      ],
    },
  ];
}

/** An SVG arc (endpoint form) as cubic pieces, appended to `sub` from its last point. */
function arcTo(sub: PenSub, rx: number, ry: number, rot: number, large: number, sweep: number, x: number, y: number) {
  const start = sub.points[sub.points.length - 1];
  const x1 = start.x;
  const y1 = start.y;
  if (!rx || !ry || (x1 === x && y1 === y)) {
    sub.points.push({ x, y });
    return;
  }
  rx = Math.abs(rx);
  ry = Math.abs(ry);
  const phi = (rot * Math.PI) / 180;
  const cos = Math.cos(phi);
  const sin = Math.sin(phi);
  const dx = (x1 - x) / 2;
  const dy = (y1 - y) / 2;
  const xp = cos * dx + sin * dy;
  const yp = -sin * dx + cos * dy;
  const lam = (xp * xp) / (rx * rx) + (yp * yp) / (ry * ry);
  if (lam > 1) {
    rx *= Math.sqrt(lam);
    ry *= Math.sqrt(lam);
  }
  const sign = large === sweep ? -1 : 1;
  const num = rx * rx * ry * ry - rx * rx * yp * yp - ry * ry * xp * xp;
  const co = sign * Math.sqrt(Math.max(0, num / (rx * rx * yp * yp + ry * ry * xp * xp)));
  const cxp = (co * rx * yp) / ry;
  const cyp = (-co * ry * xp) / rx;
  const cx = cos * cxp - sin * cyp + (x1 + x) / 2;
  const cy = sin * cxp + cos * cyp + (y1 + y) / 2;
  const ang = (ux: number, uy: number, vx: number, vy: number) => {
    const a = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
    return a;
  };
  const t1 = ang(1, 0, (xp - cxp) / rx, (yp - cyp) / ry);
  let dt = ang((xp - cxp) / rx, (yp - cyp) / ry, (-xp - cxp) / rx, (-yp - cyp) / ry);
  if (!sweep && dt > 0) dt -= 2 * Math.PI;
  if (sweep && dt < 0) dt += 2 * Math.PI;
  const n = Math.ceil(Math.abs(dt) / (Math.PI / 2));
  const step = dt / n;
  const k = (4 / 3) * Math.tan(step / 4);
  const at = (t: number) => ({ x: cx + rx * Math.cos(t) * cos - ry * Math.sin(t) * sin, y: cy + rx * Math.cos(t) * sin + ry * Math.sin(t) * cos });
  const d = (t: number) => ({ x: -rx * Math.sin(t) * cos - ry * Math.cos(t) * sin, y: -rx * Math.sin(t) * sin + ry * Math.cos(t) * cos });
  let t = t1;
  for (let i = 0; i < n; i++) {
    const a = at(t);
    const da = d(t);
    const b = at(t + step);
    const db = d(t + step);
    const prev = sub.points[sub.points.length - 1];
    prev.out = { x: a.x + k * da.x, y: a.y + k * da.y };
    sub.points.push({ x: i === n - 1 ? x : b.x, y: i === n - 1 ? y : b.y, in: { x: b.x - k * db.x, y: b.y - k * db.y } });
    t += step;
  }
}

/** Reads SVG path data (every command, absolute or relative) into an editable path. */
export function parseD(d: string): PenPath {
  const tokens = d.match(/[MmLlHhVvCcSsQqTtAaZz]|-?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? [];
  const out: PenPath = [];
  let sub: PenSub | null = null;
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let cmd = "";
  let lastC: Pt | null = null; // last cubic control point (for S)
  let lastQ: Pt | null = null; // last quadratic control point (for T)
  let i = 0;
  const num = () => Number(tokens[i++]);
  const isNum = () => i < tokens.length && !/^[A-Za-z]$/.test(tokens[i]);
  const begin = (x: number, y: number) => {
    sub = { closed: false, points: [{ x, y }] };
    out.push(sub);
  };
  const last = () => sub!.points[sub!.points.length - 1];
  const curve = (c1: Pt, c2: Pt, x: number, y: number) => {
    if (!sub) begin(cx, cy);
    last().out = c1;
    sub!.points.push({ x, y, in: c2 });
  };
  while (i < tokens.length) {
    if (/^[A-Za-z]$/.test(tokens[i])) cmd = tokens[i++];
    else if (!cmd) {
      i++;
      continue;
    }
    const rel = cmd === cmd.toLowerCase();
    const C = cmd.toUpperCase();
    const ox = rel ? cx : 0;
    const oy = rel ? cy : 0;
    if (C === "Z") {
      if (sub) {
        const s = sub as PenSub;
        s.closed = true;
        // A last point on top of the first is the same point: merge them.
        if (s.points.length > 1) {
          const f = s.points[0];
          const l = s.points[s.points.length - 1];
          if (Math.abs(f.x - l.x) < 1e-6 && Math.abs(f.y - l.y) < 1e-6) {
            if (l.in) f.in = l.in;
            s.points.pop();
          }
        }
      }
      cx = sx;
      cy = sy;
      sub = null;
      lastC = lastQ = null;
      continue;
    }
    if (!isNum()) continue;
    if (C === "M") {
      cx = ox + num();
      cy = oy + num();
      sx = cx;
      sy = cy;
      begin(cx, cy);
      cmd = rel ? "l" : "L"; // further pairs are line-tos
      lastC = lastQ = null;
      continue;
    }
    if (!sub) begin(cx, cy);
    if (C === "L") {
      cx = ox + num();
      cy = oy + num();
      sub!.points.push({ x: cx, y: cy });
      lastC = lastQ = null;
    } else if (C === "H") {
      cx = ox + num();
      sub!.points.push({ x: cx, y: cy });
      lastC = lastQ = null;
    } else if (C === "V") {
      cy = oy + num();
      sub!.points.push({ x: cx, y: cy });
      lastC = lastQ = null;
    } else if (C === "C") {
      const c1 = { x: ox + num(), y: oy + num() };
      const c2 = { x: ox + num(), y: oy + num() };
      cx = ox + num();
      cy = oy + num();
      curve(c1, c2, cx, cy);
      lastC = c2;
      lastQ = null;
    } else if (C === "S") {
      const p = last();
      const c1 = lastC ? { x: 2 * p.x - lastC.x, y: 2 * p.y - lastC.y } : { x: p.x, y: p.y };
      const c2 = { x: ox + num(), y: oy + num() };
      cx = ox + num();
      cy = oy + num();
      curve(c1, c2, cx, cy);
      lastC = c2;
      lastQ = null;
    } else if (C === "Q" || C === "T") {
      const p = last();
      const q: Pt = C === "Q" ? { x: ox + num(), y: oy + num() } : lastQ ? { x: 2 * p.x - lastQ.x, y: 2 * p.y - lastQ.y } : { x: p.x, y: p.y };
      cx = ox + num();
      cy = oy + num();
      curve({ x: p.x + (2 / 3) * (q.x - p.x), y: p.y + (2 / 3) * (q.y - p.y) }, { x: cx + (2 / 3) * (q.x - cx), y: cy + (2 / 3) * (q.y - cy) }, cx, cy);
      lastQ = q;
      lastC = null;
    } else if (C === "A") {
      const rx = num();
      const ry = num();
      const rot = num();
      const large = num();
      const sweep = num();
      cx = ox + num();
      cy = oy + num();
      arcTo(sub!, rx, ry, rot, large, sweep, cx, cy);
      lastC = lastQ = null;
    } else i++;
  }
  // Points whose handles line up through them read as smooth.
  for (const s of out)
    for (const q of s.points) {
      if (!q.in || !q.out) continue;
      const a = Math.atan2(q.in.y - q.y, q.in.x - q.x);
      const b = Math.atan2(q.out.y - q.y, q.out.x - q.x);
      let diff = Math.abs(a - b) - Math.PI;
      diff = Math.abs(diff);
      if (diff < 0.02 && dist(q.in, q) > 1e-6 && dist(q.out, q) > 1e-6) q.smooth = true;
    }
  return out.filter((s) => s.points.length > 0);
}
