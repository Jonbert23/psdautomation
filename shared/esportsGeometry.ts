/** Geometry helpers for library outlines: everything lives in a 0–100 square (or a tile's own box). */

export type Pt = [number, number];

export const r1 = (n: number) => Math.round(n * 10) / 10;

export function signedArea(p: Pt[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x1, y1] = p[i];
    const [x2, y2] = p[(i + 1) % p.length];
    a += x1 * y2 - x2 * y1;
  }
  return a / 2;
}

/** One closed outline. Solid pieces all wind the same way; holes wind the other way. */
export function ring(p: Pt[], hole = false): string {
  const solid = signedArea(p) >= 0;
  const q = solid === !hole ? p : [...p].reverse();
  return "M" + q.map(([x, y]) => `${r1(x)} ${r1(y)}`).join("L") + "Z";
}

export function cubic(a: Pt, b: Pt, c: Pt, d: Pt, n = 16): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    out.push([
      u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0],
      u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1],
    ]);
  }
  return out;
}

export function circle(cx: number, cy: number, r: number, n = 20, start = 0): Pt[] {
  return Array.from({ length: n }, (_, i) => {
    const a = start + (i / n) * Math.PI * 2;
    return [cx + Math.cos(a) * r, cy + Math.sin(a) * r] as Pt;
  });
}

/** A ribbon along a centre line whose width follows `width(t)` (t runs 0 → 1 along the line). */
export function taper(line: Pt[], width: (t: number) => number): Pt[] {
  const left: Pt[] = [];
  const right: Pt[] = [];
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)];
    const b = line[Math.min(line.length - 1, i + 1)];
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const len = Math.hypot(dx, dy) || 1;
    const w = width(i / (line.length - 1)) / 2;
    left.push([p[0] - (dy / len) * w, p[1] + (dx / len) * w]);
    right.push([p[0] + (dy / len) * w, p[1] - (dx / len) * w]);
  });
  return [...left, ...right.reverse()];
}

/** A straight bar of width `w` from a to b, with square ends that overlap neighbours at the joints. */
export function bar(a: Pt, b: Pt, w: number): Pt[] {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  const h = w / 2;
  const s: Pt = [a[0] - ux * h, a[1] - uy * h];
  const e: Pt = [b[0] + ux * h, b[1] + uy * h];
  return [
    [s[0] - uy * h, s[1] + ux * h],
    [e[0] - uy * h, e[1] + ux * h],
    [e[0] + uy * h, e[1] - ux * h],
    [s[0] + uy * h, s[1] - ux * h],
  ];
}

/** A thick polyline as overlapping bars (they merge under the non-zero fill). */
export function polyline(pts: Pt[], w: number): string {
  let d = "";
  for (let i = 0; i < pts.length - 1; i++) d += ring(bar(pts[i], pts[i + 1], w));
  return d;
}

/** Small, repeatable random numbers, so the generated outlines never change between builds. */
export function rng(seed: number): () => number {
  let h = seed >>> 0;
  return () => {
    h = (h + 0x6d2b79f5) >>> 0;
    let t = h;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const lens = (t: number) => Math.sin(Math.PI * t);
export const point = (w: number, k = 1) => (t: number) => w * Math.pow(1 - t, k);


/**
 * Scale an outline so it fills the 0–100 square exactly: a tight box, nothing spilling past the layer's edges.
 * Square outlines (logos) keep their proportions and are centred.
 */
export function fitPath(d: string, keepAspect = false): string {
  const nums = [...d.matchAll(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g)].map((m) => [Number(m[1]), Number(m[2])]);
  const xs = nums.map((p) => p[0]);
  const ys = nums.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  let kx = 100 / (x1 - x0 || 1);
  let ky = 100 / (y1 - y0 || 1);
  let ox = 0;
  let oy = 0;
  if (keepAspect) {
    const k = Math.min(kx, ky);
    ox = (100 - (x1 - x0) * k) / 2;
    oy = (100 - (y1 - y0) * k) / 2;
    kx = ky = k;
  }
  return d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_m, x: string, y: string) => `${r1((Number(x) - x0) * kx + ox)} ${r1((Number(y) - y0) * ky + oy)}`);
}
