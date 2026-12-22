/**
 * Pen kit: the building blocks for jersey designs drawn with the Pen (skill: .claude/skills/pen-jersey-designs).
 * Everything here makes shapes with as few Pen points as they need (owner rule 32): a ribbon is four points with
 * handles, a slash four corners, an arch two curved points. Lines carried to a panel edge cross it (rule 33); accents
 * start beyond the edge they grow from (rule 34). Panel space is 800 x 1000 (the body panel's 0.8 aspect).
 */
import type { RecipeLayer } from "./designTemplates";
import { placeArt, solid } from "./penArt";
import { ellipse } from "./basicShapes";
import { pathBounds, type PenPath, type PenPoint, type PenSub } from "./penPath";

export const W = 800;
export const H = 1000;
export type XY = [number, number];
/** One cubic curve: start, start handle, end handle, end. */
export type Cubic = [XY, XY, XY, XY];

/** A Pen layer from art drawn in panel space. */
export function pen(name: string, path: PenPath, extra: Partial<RecipeLayer>): RecipeLayer {
  const a = placeArt(path, W, H);
  if (!a) throw new Error(`empty pen art: ${name}`);
  return { name, path: a.d, box: a.box, ...extra };
}

/** Where two panel points fall along a gradient's line across the shape's box, for `gradientSpan`. */
export function spanFor(path: PenPath, angleDeg: number, p0: XY, p1: XY): [number, number] {
  const b = pathBounds(path)!;
  const a = (angleDeg * Math.PI) / 180;
  const u = [Math.cos(a), Math.sin(a)];
  const len = Math.abs(b.w * u[0]) + Math.abs(b.h * u[1]);
  const t = ([x, y]: XY) => ((x - (b.x + b.w / 2)) * u[0] + (y - (b.y + b.h / 2)) * u[1]) / len + 0.5;
  return [Math.round(t(p0) * 1e4) / 1e4, Math.round(t(p1) * 1e4) / 1e4];
}
/** A Pen layer filled with a gradient that is exactly `from` at panel point p0 and `to` at p1. */
export const gradientPen = (name: string, path: PenPath, from: string, to: string, angle: number, p0: XY, p1: XY): RecipeLayer =>
  pen(name, path, { gradient: [from, to, angle, spanFor(path, angle, p0, p1)] });

/** A Pen point; `inn` / `out` are absolute handle positions (no handles = a corner on straight lines). */
export const P = (x: number, y: number, inn?: XY, out?: XY): PenPoint => ({
  x,
  y,
  ...(inn ? { in: { x: inn[0], y: inn[1] } } : {}),
  ...(out ? { out: { x: out[0], y: out[1] } } : {}),
});
/** A closed shape of straight edges: one Pen point per corner. */
export const poly = (ps: XY[]): PenSub => solid({ closed: true, points: ps.map(([x, y]) => P(x, y)) });

const normal = (a: XY, b: XY): XY => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
  return [-dy / l, dx / l];
};
const dir = (a: XY, b: XY): XY => {
  const dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy);
  return [dx / l, dy / l];
};

/** The curve moved sideways by `o0` at its start and `o1` at its end (positive = left of the direction of travel). */
export function offset([p0, c1, c2, p1]: Cubic, o0: number, o1: number): Cubic {
  const n0 = normal(p0, c1), n1 = normal(c2, p1);
  const mv = (p: XY, n: XY, o: number): XY => [p[0] + n[0] * o, p[1] + n[1] * o];
  return [mv(p0, n0, o0), mv(c1, n0, o0), mv(c2, n1, o1), mv(p1, n1, o1)];
}

/** The curve carried straight on past both ends by `ext` along its end tangents (rule 33: lines cross the edge). */
export function extend([p0, c1, c2, p1]: Cubic, ext: number): Cubic {
  const t0 = dir(c1, p0), t1 = dir(c2, p1);
  return [[p0[0] + t0[0] * ext, p0[1] + t0[1] * ext], c1, c2, [p1[0] + t1[0] * ext, p1[1] + t1[1] * ext]];
}

/**
 * A ribbon between two offsets of one spine (a0→b0 wide at the start, a1→b1 at the end): four Pen points, square
 * ends. Ribbons of one spine stay parallel, so a gold band, pinstripes and a hairline keep even gaps. The spine
 * should start and end beyond the panel edges; `ext` carries the ends further so outer offsets still cross them.
 */
export function ribbon(s: Cubic, a0: number, b0: number, a1: number, b1: number, ext = 220): PenSub {
  const [p0, c1, c2, p1] = extend(offset(s, a0, a1), ext);
  const [q0, d1, d2, q1] = extend(offset(s, b0, b1), ext);
  return solid({ closed: true, points: [P(p0[0], p0[1], undefined, c1), P(p1[0], p1[1], c2), P(q1[0], q1[1], undefined, d2), P(q0[0], q0[1], d1)] });
}

/** Everything on one side of a spine, closed by two corners beyond the panel: 4 points (e.g. a colour field under a sweep). */
export function sideOf(s: Cubic, corners: [XY, XY], ext = 220): PenSub {
  const [s0, s1, s2, s3] = extend(s, ext);
  return solid({ closed: true, points: [P(s0[0], s0[1], undefined, s1), P(s3[0], s3[1], s2), P(...corners[0]), P(...corners[1])] });
}

/**
 * A slash: a parallelogram from (x, y) along `angle` degrees (0 = right, 90 = up) for `len`, `w` wide, both ends cut
 * level. Start it beyond the panel edge it grows from (x < 0 on the left), so it comes out of the seam (rule 34).
 */
export function slash(x: number, y: number, len: number, w: number, angle = 50): PenSub {
  const a = (angle * Math.PI) / 180;
  const u: XY = [Math.cos(a), -Math.sin(a)];
  return poly([[x, y], [x + u[0] * len, y + u[1] * len], [x + u[0] * len + w, y + u[1] * len], [x + w, y]]);
}

/** A dome edge across the panel: everything above an arch from (−20, y) to (820, y) peaking `rise` higher. 4 points. */
export function yoke(y: number, rise: number): PenSub {
  const c = y - rise * 1.0;
  return solid({ closed: true, points: [P(-20, -20), P(820, -20), P(820, y, undefined, [560, c]), P(-20, y, [240, c])] });
}
/** The line along a yoke's arch, `w` thick. 4 points. */
export function yokeLine(y: number, rise: number, w: number): PenSub {
  const c = y - rise * 1.0;
  return solid({ closed: true, points: [P(-20, y, undefined, [240, c]), P(820, y, [560, c]), P(820, y + w, undefined, [560, c + w]), P(-20, y + w, [240, c + w])] });
}

/**
 * A spike (flame or shard): a base from b0 to b1 and a sharp tip, its two sides bowed by `bend` (positive bows them
 * outward, negative inward for a slimmer flame). 3 Pen points. Bury the base inside the shape it grows from (rule 34).
 */
export function spike(b0: XY, b1: XY, tip: XY, bend = 0): PenSub {
  const side = (a: XY, b: XY, k: number): [XY, XY] => {
    const n = normal(a, b);
    const h1: XY = [a[0] + (b[0] - a[0]) * 0.4 + n[0] * k, a[1] + (b[1] - a[1]) * 0.4 + n[1] * k];
    const h2: XY = [a[0] + (b[0] - a[0]) * 0.8 + n[0] * k * 0.5, a[1] + (b[1] - a[1]) * 0.8 + n[1] * k * 0.5];
    return [h1, h2];
  };
  const [u1, u2] = side(b0, tip, -bend);
  const [v1, v2] = side(tip, b1, -bend);
  return solid({ closed: true, points: [P(b0[0], b0[1], undefined, u1), P(tip[0], tip[1], u2, v1), P(b1[0], b1[1], v2)] });
}

/* ---------- From the study of professional sublimation designs (design-patterns.md) ---------- */

/**
 * A closed shape of sharp corners joined by bowed edges: edge i (from ps[i] to ps[i+1]) bows sideways by bends[i]
 * px (0 = straight; positive = to the left of travel). One Pen point per corner, handles on the bowed edges: the way
 * flames, claws and wings are drawn (sharp tips, curved sides).
 */
export function bentPoly(ps: XY[], bends: number[]): PenSub {
  const pts = ps.map(([x, y]) => P(x, y));
  ps.forEach((a, i) => {
    const b = ps[(i + 1) % ps.length];
    const k = bends[i] ?? 0;
    if (!k) return;
    const n = normal(a, b);
    pts[i].out = { x: a[0] + (b[0] - a[0]) / 3 + n[0] * k, y: a[1] + (b[1] - a[1]) / 3 + n[1] * k };
    pts[(i + 1) % ps.length].in = { x: a[0] + ((b[0] - a[0]) * 2) / 3 + n[0] * k, y: a[1] + ((b[1] - a[1]) * 2) / 3 + n[1] * k };
  });
  return solid({ closed: true, points: pts });
}

/** A shape moved by (dx, dy): for offset shadows (behind, darker) and rims (a lighter copy peeking past an edge). */
export function moved(s: PenSub, dx: number, dy: number): PenSub {
  const m = (q?: { x: number; y: number }) => (q ? { x: q.x + dx, y: q.y + dy } : undefined);
  return { ...s, points: s.points.map((q) => ({ ...q, x: q.x + dx, y: q.y + dy, ...(q.in ? { in: m(q.in) } : {}), ...(q.out ? { out: m(q.out) } : {}) })) };
}

/** The mirror image across the panel's centre line (x → 800 − x), for the other side of a symmetric design. */
export function mirrorX(s: PenSub): PenSub {
  const m = (q?: { x: number; y: number }) => (q ? { x: W - q.x, y: q.y } : undefined);
  return solid({ ...s, points: s.points.map((q) => ({ ...q, x: W - q.x, ...(q.in ? { in: m(q.in) } : {}), ...(q.out ? { out: m(q.out) } : {}) })) });
}

/** A small seeded random generator, so shard clusters come out the same on every build. */
export function seeded(seed: number) {
  let t = seed >>> 0;
  return () => {
    t = (t + 0x6d2b79f5) >>> 0;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Shards breaking off a tip (the shattered transition): `n` triangles flying from `tip` along `dir` degrees
 * (0 = right, 90 = up), each further out smaller (size0 → size0 × end), scattered ±spread px sideways. 3 points
 * each. The first starts right at the tip so the cluster reads as breaking off it, not floating (rule 34).
 */
export function shards(tip: XY, dir: number, n: number, size0: number, gap: number, spread: number, seed: number, end = 0.25): PenSub[] {
  const rnd = seeded(seed);
  const a = (dir * Math.PI) / 180;
  const u: XY = [Math.cos(a), -Math.sin(a)];
  const v: XY = [-u[1], u[0]];
  const out: PenSub[] = [];
  let d = size0 * 0.6;
  for (let i = 0; i < n; i++) {
    const k = n > 1 ? i / (n - 1) : 0;
    const s = size0 * (1 - (1 - end) * k);
    const side = (rnd() * 2 - 1) * spread * k;
    const c: XY = [tip[0] + u[0] * d + v[0] * side, tip[1] + u[1] * d + v[1] * side];
    const turn = (rnd() * 2 - 1) * 0.9;
    const t = (x: number, y: number): XY => [c[0] + (u[0] * Math.cos(turn) - v[0] * Math.sin(turn)) * x + v[0] * y, c[1] + (u[1] * Math.cos(turn) - v[1] * Math.sin(turn)) * x + v[1] * y];
    out.push(poly([t(s * 0.9, 0), t(-s * 0.5, s * 0.45), t(-s * 0.3, -s * 0.4)]));
    d += gap + s * 0.5;
  }
  return out;
}

/**
 * A halftone dissolve: a grid of dots (4 Pen points each) inside the box, largest at the `from` edge and shrinking
 * to nothing at the other (from = "bottom" | "top" | "left" | "right"). Rows are offset by half a step.
 */
export function halftone(x0: number, y0: number, x1: number, y1: number, step: number, rMax: number, from: "bottom" | "top" | "left" | "right" = "bottom"): PenSub[] {
  const out: PenSub[] = [];
  let row = 0;
  for (let y = y0; y <= y1; y += step * 0.866, row++) {
    for (let x = x0 + (row % 2 ? step / 2 : 0); x <= x1; x += step) {
      const t = from === "bottom" ? (y - y0) / (y1 - y0) : from === "top" ? (y1 - y) / (y1 - y0) : from === "right" ? (x - x0) / (x1 - x0) : (x1 - x) / (x1 - x0);
      const r = rMax * t;
      if (r >= 0.8) out.push(solid(ellipse(x, y, r, r)));
    }
  }
  return out;
}
