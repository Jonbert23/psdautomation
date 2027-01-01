import { rgbToLab } from "./flatten";

/**
 * "From a photo", step 2: each colour region of the snapped picture measured and fitted as clean Pen outlines.
 * A port of scripts/library/recreate/fit.py + bezfit.py (pure maths, runs in a worker, unit-tested):
 *
 *  - each pixel goes to its palette colour after a 3×3 median (removes stray texture pixels);
 *  - each colour's regions are measured at sub-pixel accuracy (marching squares on a softened mask), grown 1 px so
 *    neighbours overlap instead of leaving hairline gaps;
 *  - true corners are where the edge turns sharply (≥ `turn` degrees); between two corners a straight run becomes one
 *    line, a curved run as few least-squares cubic curves as follow the edge within `tol` px (Schneider's method);
 *  - the SVG has a base rectangle in the largest colour plus one even-odd path per other colour.
 */

type Pt = [number, number];
/** One Pen point: [x, y] (a line leaves it) or [x, y, c1x, c1y, c2x, c2y] (a curve with these handles leaves it). */
export type PenPoint = number[];

export interface FitOptions {
  /** Median filter size (odd, 1 = off). */
  median?: number;
  /** Largest distance (px) between a fitted curve and the measured edge. */
  tol?: number;
  /** Smallest turn (degrees) that counts as a corner. */
  turn?: number;
  /** Smallest region (px²) kept. */
  minArea?: number;
  /** How far (px) each region is grown. */
  grow?: number;
  /**
   * Geometric artwork (straight edges, sharp angles): edges that are nearly straight become straight lines with sharp
   * corners instead of curves, as ChatGPT traced the owner's geometric jersey. Curves stay curves.
   */
  straight?: boolean;
}

export interface FitRegion {
  bez: PenPoint[];
  hole: boolean;
  area: number;
}

export interface FitResult {
  w: number;
  h: number;
  /** Per palette colour, its fitted outlines. */
  regions: FitRegion[][];
}

/* ───────── pixels to colours ───────── */

/**
 * The labels after a size × size median of the colours' RGB (edge pixels repeated), each pixel then going to its
 * nearest palette colour in 8-bit Lab (as OpenCV's, where lightness is scaled to 0–255). Uniform windows keep their
 * colour; only pixels near an edge are worked out.
 */
export function medianLabels(labels: Uint8Array, w: number, h: number, rgb: [number, number, number][], size = 3): Uint8Array {
  if (size <= 1 || rgb.length < 2) return labels;
  const r = size >> 1;
  const K = rgb.length;
  const lab = rgb.map(([R, G, B]) => {
    const [L, a, b] = rgbToLab(R, G, B);
    return [L * 2.55, a, b];
  });
  const out = new Uint8Array(labels);
  const n = size * size;
  const cr = new Uint8Array(n);
  const cg = new Uint8Array(n);
  const cb = new Uint8Array(n);
  const sortN = (arr: Uint8Array) => {
    for (let i = 1; i < n; i++) {
      const v = arr[i];
      let j = i - 1;
      while (j >= 0 && arr[j] > v) {
        arr[j + 1] = arr[j];
        j--;
      }
      arr[j + 1] = v;
    }
    return arr[n >> 1];
  };
  const cache = new Map<number, number>();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const me = labels[y * w + x];
      let mixed = false;
      for (let dy = -r; dy <= r && !mixed; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        for (let dx = -r; dx <= r; dx++) {
          const xx = Math.min(w - 1, Math.max(0, x + dx));
          if (labels[yy * w + xx] !== me) {
            mixed = true;
            break;
          }
        }
      }
      if (!mixed) continue;
      let i = 0;
      for (let dy = -r; dy <= r; dy++) {
        const yy = Math.min(h - 1, Math.max(0, y + dy));
        for (let dx = -r; dx <= r; dx++) {
          const xx = Math.min(w - 1, Math.max(0, x + dx));
          const c = rgb[labels[yy * w + xx]];
          cr[i] = c[0];
          cg[i] = c[1];
          cb[i] = c[2];
          i++;
        }
      }
      const R = sortN(cr);
      const G = sortN(cg);
      const B = sortN(cb);
      const key = (R << 16) | (G << 8) | B;
      let best = cache.get(key);
      if (best === undefined) {
        const [L, a, b] = rgbToLab(R, G, B);
        const l8 = L * 2.55;
        let bd = Infinity;
        best = 0;
        for (let k = 0; k < K; k++) {
          const d = (l8 - lab[k][0]) ** 2 + (a - lab[k][1]) ** 2 + (b - lab[k][2]) ** 2;
          if (d < bd) [bd, best] = [d, k];
        }
        cache.set(key, best);
      }
      out[y * w + x] = best;
    }
  }
  return out;
}

/** 3×3 opening (erode then dilate) of a 0/1 mask; outside the picture never erodes or dilates anything. */
export function open3(m: Uint8Array, w: number, h: number): Uint8Array {
  // Separable: a 3×3 min is a 3-wide min along rows, then along columns (and the same for max).
  const pass = (src: Uint8Array, dst: Uint8Array, min: boolean, alongRows: boolean) => {
    const [outer, inner, stepO, stepI] = alongRows ? [h, w, w, 1] : [w, h, 1, w];
    for (let o = 0; o < outer; o++) {
      const base = o * stepO;
      for (let i = 0; i < inner; i++) {
        const p = base + i * stepI;
        let v = src[p];
        if (i > 0) v = min ? v & src[p - stepI] : v | src[p - stepI];
        if (i < inner - 1) v = min ? v & src[p + stepI] : v | src[p + stepI];
        dst[p] = v;
      }
    }
  };
  const a = new Uint8Array(w * h);
  const b = new Uint8Array(w * h);
  pass(m, a, true, true);
  pass(a, b, true, false);
  pass(b, a, false, true);
  pass(a, b, false, false);
  return b;
}

/* ───────── measuring edges ───────── */

const PAD_EDGE = 8;
const PAD_ZERO = 2;
const OFF = PAD_EDGE + PAD_ZERO;

/**
 * The mask softened for measuring: its edge pixels repeated 8 px outside (so a shape cut by the picture's edge stays
 * sharp there), a Gaussian of σ 1 (radius 4), then 2 px of zeros so every outline closes.
 */
function softMask(m: Uint8Array, w: number, h: number): { soft: Float32Array; W: number; H: number } {
  const W = w + 2 * OFF;
  const H = h + 2 * OFF;
  const soft = new Float32Array(W * H);
  const k = new Float32Array(9);
  let ks = 0;
  for (let i = -4; i <= 4; i++) ks += k[i + 4] = Math.exp(-(i * i) / 2);
  for (let i = 0; i < 9; i++) k[i] /= ks;
  const pw = w + 2 * PAD_EDGE;
  // Each source row, edge-padded to pw (+4 more each side for the kernel) and blurred along x.
  const hb = new Float32Array(h * pw);
  const kind = new Uint8Array(h); // 0 all clear, 1 all set, 2 mixed
  const row = new Float32Array(pw + 8);
  for (let y = 0; y < h; y++) {
    let ones = 0;
    const o = y * w;
    for (let x = 0; x < w; x++) ones += m[o + x];
    kind[y] = ones === 0 ? 0 : ones === w ? 1 : 2;
    const ho = y * pw;
    if (kind[y] !== 2) {
      hb.fill(kind[y], ho, ho + pw);
      continue;
    }
    const left = m[o];
    const right = m[o + w - 1];
    for (let i = 0; i < PAD_EDGE + 4; i++) {
      row[i] = left;
      row[PAD_EDGE + 4 + w + i] = right;
    }
    for (let x = 0; x < w; x++) row[PAD_EDGE + 4 + x] = m[o + x];
    for (let px = 0; px < pw; px++) {
      hb[ho + px] =
        row[px] * k[0] + row[px + 1] * k[1] + row[px + 2] * k[2] + row[px + 3] * k[3] + row[px + 4] * k[4] + row[px + 5] * k[5] + row[px + 6] * k[6] + row[px + 7] * k[7] + row[px + 8] * k[8];
    }
  }
  // Along y: padded row py is source row clamp(py − 8); the 2 px zero frame stays 0.
  const ph = h + 2 * PAD_EDGE;
  const src = (py: number) => Math.min(h - 1, Math.max(0, py - PAD_EDGE));
  for (let py = 0; py < ph; py++) {
    const o = (py + PAD_ZERO) * W + PAD_ZERO;
    let same = true;
    const k0 = kind[src(py - 4)];
    for (let j = -4; j <= 4 && same; j++) if (kind[src(py + j)] !== k0 || k0 === 2) same = false;
    if (same) {
      soft.fill(k0, o, o + pw);
      continue;
    }
    for (let j = 0; j < 9; j++) {
      const r = src(py + j - 4) * pw;
      const kj = k[j];
      for (let px = 0; px < pw; px++) soft[o + px] += hb[r + px] * kj;
    }
  }
  return { soft, W, H };
}

/**
 * Closed outlines where `f` crosses `level` (marching squares, as skimage's find_contours with its default
 * connectivity): each a list of [row, col] points with the first repeated at the end.
 */
export function findContours(f: Float32Array, W: number, H: number, level: number): Pt[][] {
  // Edge ids: horizontal edge (r, c)–(r, c+1) = 2·(r·W + c); vertical edge (r, c)–(r+1, c) = 2·(r·W + c) + 1.
  const next = new Map<number, number>();
  const order: number[] = [];
  const hE = (r: number, c: number) => 2 * (r * W + c);
  const vE = (r: number, c: number) => 2 * (r * W + c) + 1;
  for (let r = 0; r < H - 1; r++) {
    for (let c = 0; c < W - 1; c++) {
      const ul = f[r * W + c];
      const ur = f[r * W + c + 1];
      const ll = f[(r + 1) * W + c];
      const lr = f[(r + 1) * W + c + 1];
      const sq = (ul > level ? 1 : 0) | (ur > level ? 2 : 0) | (ll > level ? 4 : 0) | (lr > level ? 8 : 0);
      if (sq === 0 || sq === 15) continue;
      const top = hE(r, c);
      const bottom = hE(r + 1, c);
      const left = vE(r, c);
      const right = vE(r, c + 1);
      const seg = (a: number, b: number) => {
        next.set(a, b);
        order.push(a);
      };
      switch (sq) {
        case 1: seg(top, left); break;
        case 2: seg(right, top); break;
        case 3: seg(right, left); break;
        case 4: seg(left, bottom); break;
        case 5: seg(top, bottom); break;
        case 6: seg(right, top); seg(left, bottom); break;
        case 7: seg(right, bottom); break;
        case 8: seg(bottom, right); break;
        case 9: seg(top, left); seg(bottom, right); break;
        case 10: seg(bottom, top); break;
        case 11: seg(bottom, left); break;
        case 12: seg(left, right); break;
        case 13: seg(top, right); break;
        case 14: seg(left, top); break;
      }
    }
  }
  const point = (e: number): Pt => {
    const v = e >> 1;
    const r = Math.floor(v / W);
    const c = v - r * W;
    if ((e & 1) === 0) {
      const a = f[r * W + c];
      const b = f[r * W + c + 1];
      return [r, c + (level - a) / (b - a)];
    }
    const a = f[r * W + c];
    const b = f[(r + 1) * W + c];
    return [r + (level - a) / (b - a), c];
  };
  const used = new Set<number>();
  const out: Pt[][] = [];
  for (const start of order) {
    if (used.has(start)) continue;
    const pts: Pt[] = [];
    let e = start;
    while (!used.has(e)) {
      used.add(e);
      pts.push(point(e));
      const n = next.get(e);
      if (n === undefined) break;
      e = n;
    }
    if (e === start) pts.push(pts[0]);
    out.push(pts);
  }
  return out;
}

/* ───────── geometry helpers ───────── */

const hyp = Math.hypot;
function unit(x: number, y: number): Pt {
  const n = hyp(x, y);
  return n > 1e-9 ? [x / n, y / n] : [x, y];
}

/** Equal steps (about `step` px) along a closed outline (its first point repeated at the end). */
export function resample(c: Pt[], step = 1): Pt[] {
  const d = new Float64Array(c.length);
  for (let i = 1; i < c.length; i++) d[i] = d[i - 1] + hyp(c[i][0] - c[i - 1][0], c[i][1] - c[i - 1][1]);
  const total = d[c.length - 1];
  const n = Math.max(8, Math.floor(total / step));
  const out: Pt[] = [];
  let j = 0;
  for (let i = 0; i < n; i++) {
    const t = (total * i) / n;
    while (j < c.length - 2 && d[j + 1] < t) j++;
    // np.interp: the first sample at or past t.
    while (j < c.length - 2 && d[j + 1] <= t && d[j + 1] === d[j]) j++;
    const span = d[j + 1] - d[j];
    const k = span > 0 ? (t - d[j]) / span : 0;
    out.push([c[j][0] + (c[j + 1][0] - c[j][0]) * k, c[j][1] + (c[j + 1][1] - c[j][1]) * k]);
  }
  return out;
}

/** Indices where the outline turns by at least `thresh` degrees (k samples either side), one per corner. */
export function corners(p: Pt[], k = 9, thresh = 28): number[] {
  const n = p.length;
  const turn = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = p[(((i - k) % n) + n) % n];
    const b = p[(i + k) % n];
    const d1 = Math.atan2(p[i][1] - a[1], p[i][0] - a[0]);
    const d2 = Math.atan2(b[1] - p[i][1], b[0] - p[i][0]);
    let t = (d2 - d1 + Math.PI) % (2 * Math.PI);
    if (t < 0) t += 2 * Math.PI;
    turn[i] = (Math.abs(t - Math.PI) * 180) / Math.PI;
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    if (turn[i] < thresh) continue;
    let max = -Infinity;
    for (let j = -k; j <= k; j++) max = Math.max(max, turn[(((i + j) % n) + n) % n]);
    if (turn[i] >= max && !out.some((o) => Math.abs(i - o) < k || n - Math.abs(i - o) < k)) out.push(i);
  }
  return out.sort((a, b) => a - b);
}

/** Distance of each point from the line through a and b. */
function dev(seg: Pt[], a: Pt, b: Pt): number[] {
  const cx = b[0] - a[0];
  const cy = b[1] - a[1];
  const L = hyp(cx, cy);
  if (L < 1e-6) return seg.map((q) => hyp(q[0] - a[0], q[1] - a[1]));
  return seg.map((q) => Math.abs(cx * (q[1] - a[1]) - cy * (q[0] - a[0])) / L);
}

function rdp(seg: Pt[], tol: number): number[] {
  const d = dev(seg, seg[0], seg[seg.length - 1]);
  let i = 0;
  for (let j = 1; j < d.length; j++) if (d[j] > d[i]) i = j;
  if (d[i] <= tol || seg.length < 3) return [0, seg.length - 1];
  const l = rdp(seg.slice(0, i + 1), tol);
  const r = rdp(seg.slice(i), tol);
  return [...l.slice(0, -1), ...r.map((k) => i + k)];
}

/**
 * Where the two edges meeting at corner i really meet (each edge's line fitted a few px away, then intersected).
 * `before` and `after` are the samples to the corners either side: on small lettering an edge is shorter than the
 * usual 13 samples, and measuring past its end bent the line (spiky letters, a thin "I" gone).
 */
function sharpCorner(r: Pt[], i: number, before = Infinity, after = Infinity, near = 3, far = 13): Pt {
  const reach = Math.min(30, before, after);
  const n = r.length;
  const line = (q: Pt[]): [Pt, Pt] => {
    let mx = 0;
    let my = 0;
    for (const p of q) {
      mx += p[0];
      my += p[1];
    }
    mx /= q.length;
    my /= q.length;
    let sxx = 0;
    let sxy = 0;
    let syy = 0;
    for (const p of q) {
      const dx = p[0] - mx;
      const dy = p[1] - my;
      sxx += dx * dx;
      sxy += dx * dy;
      syy += dy * dy;
    }
    // Principal direction of the points (the first right-singular vector).
    const ang = 0.5 * Math.atan2(2 * sxy, sxx - syy);
    return [
      [mx, my],
      [Math.cos(ang), Math.sin(ang)],
    ];
  };
  const a: Pt[] = [];
  const b: Pt[] = [];
  for (let k = near; k < Math.min(far, before - 2); k++) a.push(r[(((i - k) % n) + n) % n]);
  for (let k = near; k < Math.min(far, after - 2); k++) b.push(r[(i + k) % n]);
  if (a.length < 3 || b.length < 3) return r[i];
  const [ca, ua] = line(a);
  const [cb, ub] = line(b);
  const den = ua[0] * ub[1] - ua[1] * ub[0];
  if (Math.abs(den) < 0.05) return r[i];
  const t = ((cb[0] - ca[0]) * ub[1] - (cb[1] - ca[1]) * ub[0]) / den;
  const x: Pt = [ca[0] + ua[0] * t, ca[1] + ua[1] * t];
  return hyp(x[0] - r[i][0], x[1] - r[i][1]) < reach ? x : r[i];
}

/* ───────── least-squares cubics (bezfit.py) ───────── */

type Ctrl = [Pt, Pt, Pt, Pt];

function bez(c: Ctrl, t: number): Pt {
  const mt = 1 - t;
  const a = mt * mt * mt;
  const b = 3 * mt * mt * t;
  const d = 3 * mt * t * t;
  const e = t * t * t;
  return [a * c[0][0] + b * c[1][0] + d * c[2][0] + e * c[3][0], a * c[0][1] + b * c[1][1] + d * c[2][1] + e * c[3][1]];
}
function bez1(c: Ctrl, t: number): Pt {
  const mt = 1 - t;
  return [
    3 * mt * mt * (c[1][0] - c[0][0]) + 6 * mt * t * (c[2][0] - c[1][0]) + 3 * t * t * (c[3][0] - c[2][0]),
    3 * mt * mt * (c[1][1] - c[0][1]) + 6 * mt * t * (c[2][1] - c[1][1]) + 3 * t * t * (c[3][1] - c[2][1]),
  ];
}
function bez2(c: Ctrl, t: number): Pt {
  return [
    6 * (1 - t) * (c[2][0] - 2 * c[1][0] + c[0][0]) + 6 * t * (c[3][0] - 2 * c[2][0] + c[1][0]),
    6 * (1 - t) * (c[2][1] - 2 * c[1][1] + c[0][1]) + 6 * t * (c[3][1] - 2 * c[2][1] + c[1][1]),
  ];
}

function chord(p: Pt[]): number[] {
  const d = [0];
  for (let i = 1; i < p.length; i++) d.push(d[i - 1] + hyp(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]));
  const T = d[d.length - 1];
  return T > 0 ? d.map((v) => v / T) : d;
}

function generate(p: Pt[], u: number[], t1: Pt, t2: Pt): Ctrl {
  let c00 = 0;
  let c01 = 0;
  let c11 = 0;
  let x0 = 0;
  let x1 = 0;
  const p0 = p[0];
  const pn = p[p.length - 1];
  for (let i = 0; i < u.length; i++) {
    const ui = u[i];
    const b0 = (1 - ui) ** 3;
    const b1 = 3 * ui * (1 - ui) ** 2;
    const b2 = 3 * ui * ui * (1 - ui);
    const b3 = ui ** 3;
    const A0: Pt = [t1[0] * b1, t1[1] * b1];
    const A1: Pt = [t2[0] * b2, t2[1] * b2];
    c00 += A0[0] * A0[0] + A0[1] * A0[1];
    c01 += A0[0] * A1[0] + A0[1] * A1[1];
    c11 += A1[0] * A1[0] + A1[1] * A1[1];
    const tx = p[i][0] - (p0[0] * (b0 + b1) + pn[0] * (b2 + b3));
    const ty = p[i][1] - (p0[1] * (b0 + b1) + pn[1] * (b2 + b3));
    x0 += A0[0] * tx + A0[1] * ty;
    x1 += A1[0] * tx + A1[1] * ty;
  }
  const det = c00 * c11 - c01 * c01;
  const seg = hyp(pn[0] - p0[0], pn[1] - p0[1]);
  let al: number;
  let ar: number;
  if (Math.abs(det) > 1e-12) {
    al = (x0 * c11 - x1 * c01) / det;
    ar = (c00 * x1 - c01 * x0) / det;
  } else al = ar = seg / 3;
  if (al < 1e-6 * seg || ar < 1e-6 * seg) al = ar = seg / 3;
  return [p0, [p0[0] + t1[0] * al, p0[1] + t1[1] * al], [pn[0] + t2[0] * ar, pn[1] + t2[1] * ar], pn];
}

function reparam(c: Ctrl, p: Pt[], u: number[]): number[] {
  return u.map((ui, i) => {
    const q = bez(c, ui);
    const q1 = bez1(c, ui);
    const q2 = bez2(c, ui);
    const num = (q[0] - p[i][0]) * q1[0] + (q[1] - p[i][1]) * q1[1];
    const den = q1[0] * q1[0] + q1[1] * q1[1] + (q[0] - p[i][0]) * q2[0] + (q[1] - p[i][1]) * q2[1];
    const nu = Math.abs(den) > 1e-12 ? ui - num / den : ui;
    return Math.min(1, Math.max(0, nu));
  });
}

function errs(c: Ctrl, p: Pt[], u: number[]): number[] {
  return u.map((ui, i) => {
    const q = bez(c, ui);
    return hyp(q[0] - p[i][0], q[1] - p[i][1]);
  });
}

function fitCubics(p: Pt[], t1: Pt, t2: Pt, tol: number, depth = 0): Ctrl[] {
  if (p.length <= 3) {
    const s = hyp(p[p.length - 1][0] - p[0][0], p[p.length - 1][1] - p[0][1]) / 3;
    return [[p[0], [p[0][0] + t1[0] * s, p[0][1] + t1[1] * s], [p[p.length - 1][0] + t2[0] * s, p[p.length - 1][1] + t2[1] * s], p[p.length - 1]]];
  }
  let u = chord(p);
  let c = generate(p, u, t1, t2);
  for (let it = 0; it < 6; it++) {
    if (Math.max(...errs(c, p, u)) <= tol) return [c];
    u = reparam(c, p, u);
    c = generate(p, u, t1, t2);
  }
  const e = errs(c, p, u);
  let worst = 0;
  for (let i = 1; i < e.length; i++) if (e[i] > e[worst]) worst = i;
  if (e[worst] <= tol || depth > 12) return [c];
  // Split at the worst point; the new Pen point is smooth (one tangent through it).
  const i = Math.min(p.length - 3, Math.max(2, worst));
  const k = Math.min(4, i, p.length - 1 - i);
  const tc = unit(p[i + k][0] - p[i - k][0], p[i + k][1] - p[i - k][1]);
  return [...fitCubics(p.slice(0, i + 1), t1, [-tc[0], -tc[1]], tol, depth + 1), ...fitCubics(p.slice(i), tc, t2, tol, depth + 1)];
}

function lineDev(p: Pt[]): number {
  return Math.max(...dev(p, p[0], p[p.length - 1]));
}

function endTangent(p: Pt[], skip = 3, span = 8): Pt {
  const n = p.length;
  const s = Math.min(skip, Math.max(0, Math.floor(n / 4)));
  const e = Math.min(n - 1, s + span);
  return e > s ? unit(p[e][0] - p[s][0], p[e][1] - p[s][1]) : unit(p[n - 1][0] - p[0][0], p[n - 1][1] - p[0][1]);
}

/** Gaussian smoothing along an edge (σ 2, radius 8); an open run blends back to its measured ends. */
function smoothEdge(p: Pt[], sigma: number, closed: boolean): Pt[] {
  if (sigma <= 0 || p.length < 8) return p;
  const r = Math.floor(4 * sigma + 0.5);
  const k: number[] = [];
  let ks = 0;
  for (let i = -r; i <= r; i++) {
    const v = Math.exp((-i * i) / (2 * sigma * sigma));
    k.push(v);
    ks += v;
  }
  const n = p.length;
  const q: Pt[] = p.map((_, i) => {
    let x = 0;
    let y = 0;
    for (let j = -r; j <= r; j++) {
      let t = i + j;
      if (closed) t = ((t % n) + n) % n;
      else t = Math.min(n - 1, Math.max(0, t));
      x += p[t][0] * k[j + r];
      y += p[t][1] * k[j + r];
    }
    return [x / ks, y / ks];
  });
  if (closed) return q;
  return q.map((v, i) => {
    const w = Math.min(1, Math.max(0, Math.min(i, n - 1 - i) / (3 * sigma)));
    return [p[i][0] * (1 - w) + v[0] * w, p[i][1] * (1 - w) + v[1] * w];
  });
}

/** bezfit.fit_run: segments [p0] (a line) or [p0, c1, c2] (a curve) for one run of edge samples. */
function bezRun(p0: Pt[], tol: number, closed = false, lineTol = 1.2, sigma = 2): Pt[][] {
  const p = smoothEdge(p0, sigma, closed);
  const core = p.length > 24 ? p.slice(4, -4) : p;
  if (!closed && lineDev([p[0], ...core, p[p.length - 1]]) < lineTol) return [[p[0]]];
  let t1: Pt;
  let t2: Pt;
  if (closed) {
    const t = endTangent([...p.slice(-5, -1), ...p.slice(0, 9)], 0, 8);
    t1 = t;
    t2 = [-t[0], -t[1]];
  } else {
    t1 = endTangent(p);
    t2 = endTangent([...p].reverse());
  }
  return fitCubics(p, t1, t2, tol).map((c) => [c[0], c[1], c[2]]);
}

/**
 * fit.py's fit_run: a straight run → one line; a few long straight pieces → lines with sharp corners; else cubics.
 * `straight` (geometric artwork) accepts a little more deviation as a line and more, shorter straight pieces.
 */
function fitRun(seg: Pt[], tol: number, straight = false): Pt[][] {
  const a = seg[0];
  const b = seg[seg.length - 1];
  const t = seg.length > 24 ? 5 : 0;
  const core = t ? seg.slice(t, seg.length - t) : seg;
  const lineTol = straight ? 1.9 : 1.3;
  if (Math.max(...dev(core, a, b)) < lineTol) return [[a]];
  const idx = rdp(core, lineTol);
  const ps = [a, ...idx.slice(1, -1).map((i) => core[i]), b];
  const lens = ps.slice(1).map((v, i) => hyp(v[0] - ps[i][0], v[1] - ps[i][1]));
  if (straight ? ps.length <= 10 && Math.min(...lens) > 7 : ps.length <= 5 && Math.min(...lens) > 14) return ps.slice(0, -1).map((q) => [q]);
  return bezRun(seg, tol);
}

function polyArea(c: Pt[]): number {
  let s = 0;
  for (let i = 0; i < c.length; i++) {
    const j = (i - 1 + c.length) % c.length;
    s += c[i][0] * c[j][1] - c[j][0] * c[i][1];
  }
  return Math.abs(0.5 * s);
}

function inside(pt: Pt, poly: Pt[]): boolean {
  const [x, y] = pt;
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i];
    const [xj, yj] = poly[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi + 1e-12) + xi) c = !c;
  }
  return c;
}

/* ───────── one region mask ───────── */

/** Fits every outline of one 0/1 mask (w × h px) as Pen points, in px. */
export function fitMask(m0: Uint8Array, w: number, h: number, opts: FitOptions = {}): FitRegion[] {
  const tol = opts.tol ?? 1.5;
  const turn = opts.turn ?? 30;
  const minArea = opts.minArea ?? 120;
  const grow = opts.grow ?? 1;
  const straight = opts.straight === true;
  const m = open3(m0, w, h);
  const { soft, W, H } = softMask(m, w, h);
  const level = 0.5 - 0.25 * grow;
  const cs = findContours(soft, W, H, level)
    .filter((c) => c.length > 12)
    .map((c) => c.map(([r, col]): Pt => [Math.min(w, Math.max(0, col - OFF)), Math.min(h, Math.max(0, r - OFF))]));
  const areas = cs.map(polyArea);
  const out: FitRegion[] = [];
  cs.forEach((c, i) => {
    if (areas[i] < minArea) return;
    let depth = 0;
    cs.forEach((o, j) => {
      if (j !== i && areas[j] > areas[i] && inside(c[0], o)) depth++;
    });
    const r = resample(c);
    // Small organic shapes (spots, eyes, claw tips) are round: only a really sharp turn is a corner there, or they
    // come out as little polygons. Geometric artwork keeps more of its corners.
    const small = areas[i] < 4000;
    // Small lettering is thinner than the usual 9 samples each way: two corners of an "I" would count as one.
    const thick = (2 * areas[i]) / r.length;
    let cn = corners(r, small ? Math.min(9, Math.max(4, Math.round(thick * 0.5))) : 9, small ? Math.max(turn, straight ? 50 : 65) : turn);
    let smoothLoop = false;
    if (!cn.length) {
      cn = [0];
      smoothLoop = true;
    }
    const sharp = new Map<number, Pt>(
      cn.map((k, j) => {
        const gap = (a: number, b: number) => (cn.length < 2 ? Infinity : (b - a + r.length) % r.length);
        return [k, sharpCorner(r, k, gap(cn[(j - 1 + cn.length) % cn.length], k), gap(k, cn[(j + 1) % cn.length]))];
      }),
    );
    const bez: PenPoint[] = [];
    cn.forEach((s, k) => {
      const e = cn[(k + 1) % cn.length];
      let seg = e > s ? r.slice(s, e + 1) : [...r.slice(s), ...r.slice(0, e + 1)];
      if (seg.length > 12) seg = [sharp.get(s)!, ...seg.slice(3, -3), sharp.get(e)!];
      const segs = smoothLoop ? bezRun([...r, r[0]], tol, true) : fitRun(seg, tol, straight);
      for (const sg of segs) bez.push(sg.flatMap((q) => [Math.round(q[0] * 100) / 100, Math.round(q[1] * 100) / 100]));
    });
    out.push({ bez, hole: depth % 2 === 1, area: Math.round(areas[i]) });
  });
  return out;
}

/** Every colour of a label picture fitted as Pen outlines. */
export function fitLabels(labels: Uint8Array, w: number, h: number, rgb: [number, number, number][], opts: FitOptions = {}, progress?: (done: number, total: number) => void): FitResult {
  const cls = medianLabels(labels, w, h, rgb, opts.median ?? 3);
  const regions: FitRegion[][] = [];
  const m = new Uint8Array(w * h);
  for (let k = 0; k < rgb.length; k++) {
    for (let p = 0; p < m.length; p++) m[p] = cls[p] === k ? 1 : 0;
    regions.push(fitMask(m, w, h, opts));
    progress?.(k + 1, rgb.length);
  }
  return { w, h, regions };
}

/* ───────── SVG ───────── */

const f1 = (v: number) => (Math.round(v * 10) / 10).toString();

/** One outline as SVG path data: lines and cubics between its Pen points, closed. */
export function pathData(bez: PenPoint[]): string {
  let s = `M${f1(bez[0][0])},${f1(bez[0][1])}`;
  for (let i = 0; i < bez.length; i++) {
    const a = bez[i];
    const b = bez[(i + 1) % bez.length];
    s += a.length === 6 ? `C${f1(a[2])},${f1(a[3])} ${f1(a[4])},${f1(a[5])} ${f1(b[0])},${f1(b[1])}` : `L${f1(b[0])},${f1(b[1])}`;
  }
  return s + "Z";
}

/** The fitted design as one SVG: the largest colour as the base rectangle, one even-odd path per other colour. */
export function fitToSvg(fit: FitResult, colours: string[]): { svg: string; shapes: number; points: number } {
  const { w, h, regions } = fit;
  const order = regions
    .map((r, k) => ({ k, area: r.filter((x) => !x.hole).reduce((s, x) => s + x.area, 0) }))
    .sort((a, b) => b.area - a.area)
    .map((x) => x.k);
  const parts = [`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">`, `<rect width="${w}" height="${h}" fill="${colours[order[0]]}"/>`];
  for (const k of order.slice(1)) {
    if (!regions[k].length) continue;
    parts.push(`<path fill-rule="evenodd" fill="${colours[k]}" d="${regions[k].map((r) => pathData(r.bez)).join("")}"/>`);
  }
  return {
    svg: parts.join("") + "</svg>",
    shapes: regions.reduce((s, r) => s + r.length, 0),
    points: regions.reduce((s, r) => s + r.reduce((t, x) => t + x.bez.length, 0), 0),
  };
}
