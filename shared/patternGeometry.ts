/**
 * Geometry for the pattern library. A pattern tile is a list of polygons in a cell of
 * w × h units (100 × 100 unless said otherwise). Filled outlines go one way round and holes the
 * other, so the canvas "nonzero" fill gives exactly the intended shape, and overlapping pieces
 * simply merge. Shapes may stick out of the cell: every cell draws the same thing, so whatever
 * spills into a neighbour matches what that neighbour has there, and the pattern stays seamless.
 */

export type Pt = [number, number];
export type Poly = Pt[];
export type Polys = Poly[];

const TAU = Math.PI * 2;
const rad = (deg: number) => (deg * Math.PI) / 180;

function area(p: Poly): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i];
    const [x2, y2] = p[(i + 1) % p.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

/** A filled outline (always wound the same way). */
export const solid = (p: Poly): Poly => (area(p) >= 0 ? p : [...p].reverse());
/** A hole (wound the other way, so it cuts through what it sits on). */
export const hole = (p: Poly): Poly => (area(p) < 0 ? p : [...p].reverse());

const steps = (r: number) => Math.max(12, Math.min(44, Math.round(r * 1.2)));

export function arcPts(cx: number, cy: number, r: number, a0 = 0, a1 = 360, n = steps(r)): Poly {
  const full = Math.abs(a1 - a0) >= 360;
  const count = Math.max(3, Math.ceil((n * Math.abs(a1 - a0)) / 360));
  const out: Poly = [];
  for (let i = 0; i < (full ? count : count + 1); i++) {
    const a = rad(a0 + ((a1 - a0) * i) / count);
    out.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}

export const rect = (x: number, y: number, w: number, h: number): Polys => [solid([[x, y], [x + w, y], [x + w, y + h], [x, y + h]])];
export const poly = (...pts: Pt[]): Polys => [solid(pts)];
export const circle = (cx: number, cy: number, r: number): Polys => [solid(arcPts(cx, cy, r))];
export const ring = (cx: number, cy: number, r: number, t: number): Polys => [solid(arcPts(cx, cy, r)), hole(arcPts(cx, cy, r - t))];
export const hollow = (outer: Poly, inner: Poly): Polys => [solid(outer), hole(inner)];

export function ellipsePts(cx: number, cy: number, rx: number, ry: number, rotDeg = 0): Poly {
  const n = steps(Math.max(rx, ry));
  const c = Math.cos(rad(rotDeg));
  const s = Math.sin(rad(rotDeg));
  const out: Poly = [];
  for (let i = 0; i < n; i++) {
    const a = (TAU * i) / n;
    const x = Math.cos(a) * rx;
    const y = Math.sin(a) * ry;
    out.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return out;
}
export const ellipse = (cx: number, cy: number, rx: number, ry: number, rotDeg = 0): Polys => [solid(ellipsePts(cx, cy, rx, ry, rotDeg))];

export function ngonPts(cx: number, cy: number, r: number, n: number, rotDeg = -90): Poly {
  return Array.from({ length: n }, (_, i) => {
    const a = rad(rotDeg) + (TAU * i) / n;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as Pt;
  });
}
export const ngon = (cx: number, cy: number, r: number, n: number, rotDeg = -90): Polys => [solid(ngonPts(cx, cy, r, n, rotDeg))];

export function starPts(cx: number, cy: number, ro: number, ri: number, n: number, rotDeg = -90): Poly {
  return Array.from({ length: n * 2 }, (_, i) => {
    const a = rad(rotDeg) + (Math.PI * i) / n;
    const r = i % 2 ? ri : ro;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as Pt;
  });
}
export const star = (cx: number, cy: number, ro: number, ri: number, n: number, rotDeg = -90): Polys => [solid(starPts(cx, cy, ro, ri, n, rotDeg))];

/** A straight bar of width `w` from one point to another. */
export function line(x1: number, y1: number, x2: number, y2: number, w: number): Polys {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = (-(y2 - y1) / len) * (w / 2);
  const ny = ((x2 - x1) / len) * (w / 2);
  return [solid([[x1 + nx, y1 + ny], [x2 + nx, y2 + ny], [x2 - nx, y2 - ny], [x1 - nx, y1 - ny]])];
}

/** A stroke through several points, with round joins (and round ends when `round`). */
export function path(pts: Pt[], w: number, round = true): Polys {
  const out: Polys = [];
  for (let i = 0; i < pts.length - 1; i++) out.push(...line(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], w));
  const joints = round ? pts : pts.slice(1, -1);
  if (w >= 2) for (const [x, y] of joints) out.push(solid(arcPts(x, y, w / 2, 0, 360, 12)));
  return out;
}

/**
 * A curve given as a function of t in 0–1, stroked. Drawn as one smooth ribbon outline (small);
 * pass `crosses` for a curve that crosses itself (loops), which is built from pieces instead so the
 * crossing stays filled.
 */
export function curve(fn: (t: number) => Pt, w: number, n = 48, crosses = false): Polys {
  const pts = Array.from({ length: n + 1 }, (_, i) => fn(i / n));
  if (crosses) return path(pts, w);
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [ax, ay] = pts[Math.max(0, i - 1)];
    const [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const nx = (-(by - ay) / len) * (w / 2);
    const ny = ((bx - ax) / len) * (w / 2);
    left.push([pts[i][0] + nx, pts[i][1] + ny]);
    right.push([pts[i][0] - nx, pts[i][1] - ny]);
  }
  return [solid([...left, ...right.reverse()])];
}

/** A band along an arc (angles in degrees, 0 = right, 90 = down). */
export function arc(cx: number, cy: number, r: number, a0: number, a1: number, w: number): Polys {
  const outer = arcPts(cx, cy, r + w / 2, a0, a1);
  const inner = arcPts(cx, cy, r - w / 2, a0, a1).reverse();
  return [solid([...outer, ...inner])];
}

/** A crescent: the circle (cx, cy, r) minus a circle of radius r2 moved dx to the right. */
export function crescentPts(cx: number, cy: number, r: number, dx: number, r2: number): Poly {
  const a = (r * r - r2 * r2 + dx * dx) / (2 * dx);
  const h = Math.sqrt(Math.max(0, r * r - a * a));
  const outer = (Math.atan2(h, a) * 180) / Math.PI;
  const inner = (Math.atan2(h, a - dx) * 180) / Math.PI;
  return [...arcPts(cx, cy, r, outer, 360 - outer), ...arcPts(cx + dx, cy, r2, 360 - inner, inner).slice(1, -1)];
}
export const crescent = (cx: number, cy: number, r: number, dx: number, r2: number): Polys => [solid(crescentPts(cx, cy, r, dx, r2))];

/** A closed outline stroked (for cell borders). */
export const outline = (pts: Pt[], w: number): Polys => path([...pts, pts[0]], w);

/** A pie slice. */
export const sector = (cx: number, cy: number, r: number, a0: number, a1: number): Polys => [solid([[cx, cy], ...arcPts(cx, cy, r, a0, a1)])];

/** A wavy band: a sine line of thickness `w` (measured up and down) from x0 to x1. */
export function wave(x0: number, x1: number, y: number, amp: number, period: number, w: number, phase = 0): Polys {
  const n = Math.max(8, Math.ceil(((x1 - x0) / period) * 28));
  const top: Pt[] = [];
  const bottom: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const x = x0 + ((x1 - x0) * i) / n;
    const yy = y + amp * Math.sin(((x - x0) / period) * TAU + phase);
    top.push([x, yy - w / 2]);
    bottom.push([x, yy + w / 2]);
  }
  return [solid([...top, ...bottom.reverse()])];
}

/** A leaf or lens between two points; `bulge` is half its width. */
export function lensPts(x1: number, y1: number, x2: number, y2: number, bulge: number, n = 16): Poly {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const a: Pt[] = [];
  const b: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const s = Math.sin(Math.PI * t) * bulge;
    a.push([x1 + dx * t + nx * s, y1 + dy * t + ny * s]);
    if (i > 0 && i < n) b.push([x1 + dx * t - nx * s, y1 + dy * t - ny * s]);
  }
  return [...a, ...b.reverse()];
}
export const lens = (x1: number, y1: number, x2: number, y2: number, bulge: number): Polys => [solid(lensPts(x1, y1, x2, y2, bulge))];

/** A tapering stroke (a brush mark): thick at the start, a point at the end. */
export function taper(pts: Pt[], w: number): Polys {
  const left: Pt[] = [];
  const right: Pt[] = [];
  for (let i = 0; i < pts.length; i++) {
    const [x, y] = pts[i];
    const [ax, ay] = pts[Math.max(0, i - 1)];
    const [bx, by] = pts[Math.min(pts.length - 1, i + 1)];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    const half = (w / 2) * Math.sin((Math.PI / 2) * (1 - i / (pts.length - 1))) + 0.15;
    left.push([x - ((by - ay) / len) * half, y + ((bx - ax) / len) * half]);
    right.push([x + ((by - ay) / len) * half, y - ((bx - ax) / len) * half]);
  }
  return [solid([...left, ...right.reverse()])];
}

/* ---------------- transforms ---------------- */

export function map(polys: Polys, fn: (p: Pt) => Pt, mirrors = false): Polys {
  return polys.map((p) => {
    const q = p.map(fn);
    return mirrors ? q.reverse() : q;
  });
}
export const move = (polys: Polys, dx: number, dy: number): Polys => map(polys, ([x, y]) => [x + dx, y + dy]);
export function turn(polys: Polys, deg: number, cx = 50, cy = 50): Polys {
  const c = Math.cos(rad(deg));
  const s = Math.sin(rad(deg));
  return map(polys, ([x, y]) => [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]);
}
export const grow = (polys: Polys, k: number, cx = 50, cy = 50): Polys => map(polys, ([x, y]) => [cx + (x - cx) * k, cy + (y - cy) * k]);
export const flipX = (polys: Polys, cx = 50): Polys => map(polys, ([x, y]) => [2 * cx - x, y], true);
export const flipY = (polys: Polys, cy = 50): Polys => map(polys, ([x, y]) => [x, 2 * cy - y], true);
/** The same piece turned `n` times evenly around a centre. */
export function around(piece: Polys, n: number, cx = 50, cy = 50, start = 0): Polys {
  const out: Polys = [];
  for (let i = 0; i < n; i++) out.push(...turn(piece, start + (360 * i) / n, cx, cy));
  return out;
}
export const all = (...groups: Polys[]): Polys => groups.flat();

/* ---------------- randomness (fixed per pattern, so it never changes) ---------------- */

export function rng(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h += 0x6d2b79f5;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** An organic blob: a circle whose radius wobbles smoothly. */
export function blobPts(cx: number, cy: number, r: number, wobble: number, rnd: () => number, stretch = 1, rotDeg = 0): Poly {
  const k = 7;
  const radii = Array.from({ length: k }, () => 1 + (rnd() * 2 - 1) * wobble);
  const n = 30;
  const c = Math.cos(rad(rotDeg));
  const s = Math.sin(rad(rotDeg));
  const out: Poly = [];
  for (let i = 0; i < n; i++) {
    const t = (i / n) * k;
    const i0 = Math.floor(t);
    const f = (1 - Math.cos((t - i0) * Math.PI)) / 2;
    const rr = r * (radii[i0 % k] * (1 - f) + radii[(i0 + 1) % k] * f);
    const a = (TAU * i) / n;
    const x = Math.cos(a) * rr * stretch;
    const y = Math.sin(a) * rr;
    out.push([cx + x * c - y * s, cy + x * s + y * c]);
  }
  return out;
}
export const blob = (cx: number, cy: number, r: number, wobble: number, rnd: () => number, stretch = 1, rotDeg = 0): Polys => [solid(blobPts(cx, cy, r, wobble, rnd, stretch, rotDeg))];

/** Random points spread fairly evenly over the cell (no two closer than `gap`). */
export function scatter(count: number, rnd: () => number, gap: number, w = 100, h = 100): Pt[] {
  const pts: Pt[] = [];
  for (let tries = 0; pts.length < count && tries < count * 60; tries++) {
    const p: Pt = [rnd() * w, rnd() * h];
    const far = pts.every(([x, y]) => {
      const dx = Math.min(Math.abs(x - p[0]), w - Math.abs(x - p[0]));
      const dy = Math.min(Math.abs(y - p[1]), h - Math.abs(y - p[1]));
      return dx * dx + dy * dy >= gap * gap;
    });
    if (far) pts.push(p);
  }
  return pts;
}

/**
 * Voronoi cells of points that repeat with the cell (so the pattern is seamless), each shrunk so
 * neighbouring cells are `gap` apart. Used for giraffe patches and cracked glaze.
 */
export function voronoi(pts: Pt[], gap: number, w = 100, h = 100): Poly[] {
  const copies: Pt[] = [];
  for (const [x, y] of pts) for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) copies.push([x + i * w, y + j * h]);
  return pts.map(([px, py]) => {
    let cell: Poly = [
      [px - w, py - h],
      [px + w, py - h],
      [px + w, py + h],
      [px - w, py + h],
    ];
    for (const [qx, qy] of copies) {
      if (qx === px && qy === py) continue;
      const dx = qx - px;
      const dy = qy - py;
      const len = Math.hypot(dx, dy);
      if (len > Math.max(w, h) * 1.5) continue;
      const ux = dx / len;
      const uy = dy / len;
      const limit = len / 2 - gap / 2;
      // Keep the side of the bisector nearer to p (moved back by half the gap).
      const inside = ([x, y]: Pt) => (x - px) * ux + (y - py) * uy <= limit;
      const next: Poly = [];
      for (let i = 0; i < cell.length; i++) {
        const a = cell[i];
        const b = cell[(i + 1) % cell.length];
        const ia = inside(a);
        const ib = inside(b);
        if (ia) next.push(a);
        if (ia !== ib) {
          const da = (a[0] - px) * ux + (a[1] - py) * uy - limit;
          const db = (b[0] - px) * ux + (b[1] - py) * uy - limit;
          const t = da / (da - db);
          next.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]);
        }
      }
      cell = next;
      if (cell.length < 3) break;
    }
    return solid(cell);
  });
}

/** Contour lines of a repeating height map (marching squares), stroked. For "topographic". */
export function contours(f: (x: number, y: number) => number, levels: number[], w: number, size = 100, res = 36): Polys {
  const out: Polys = [];
  const s = size / res;
  const v = (i: number, j: number) => f(i * s, j * s);
  for (const lv of levels) {
    for (let j = 0; j < res; j++) {
      for (let i = 0; i < res; i++) {
        const c: [number, Pt][] = [
          [v(i, j), [i * s, j * s]],
          [v(i + 1, j), [(i + 1) * s, j * s]],
          [v(i + 1, j + 1), [(i + 1) * s, (j + 1) * s]],
          [v(i, j + 1), [i * s, (j + 1) * s]],
        ];
        const cross: Pt[] = [];
        for (let k = 0; k < 4; k++) {
          const [va, pa] = c[k];
          const [vb, pb] = c[(k + 1) % 4];
          if (va < lv !== vb < lv) {
            const t = (lv - va) / (vb - va);
            cross.push([pa[0] + (pb[0] - pa[0]) * t, pa[1] + (pb[1] - pa[1]) * t]);
          }
        }
        if (cross.length >= 2) out.push(...line(cross[0][0], cross[0][1], cross[1][0], cross[1][1], w));
        if (cross.length === 4) out.push(...line(cross[2][0], cross[2][1], cross[3][0], cross[3][1], w));
      }
    }
  }
  return out;
}

/* ---------------- to SVG path data ---------------- */

const num = (v: number) => {
  const r = Math.round(v * 10) / 10;
  return Object.is(r, -0) ? "0" : String(r);
};

export function toPathData(polys: Polys): string {
  return polys
    .filter((p) => p.length >= 3)
    .map((p) => `M${p.map(([x, y]) => `${num(x)} ${num(y)}`).join("L")}Z`)
    .join("");
}

/** Reads back path data made by toPathData (M, L and Z only). */
export function fromPathData(d: string): Polys {
  const out: Polys = [];
  for (const part of d.split("Z")) {
    const body = part.trim().replace(/^M/, "");
    if (!body) continue;
    out.push(
      body.split("L").map((pair) => {
        const [x, y] = pair.trim().split(/\s+/).map(Number);
        return [x, y] as Pt;
      }),
    );
  }
  return out;
}
