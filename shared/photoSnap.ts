import { rgbToLab } from "./flatten";

/**
 * "From a photo", step 1 after the server: the AI redraw snapped to the photo's own flat print colours.
 * A port of the lab's snap2.py (2026-12-21), in pure maths on typed arrays so it runs in a worker and is tested:
 *
 *  1. palette from the ERASED photo: k-means (k = 10) in Lab, clusters closer than ΔE 13 (lightness counted at 0.6)
 *     merged, clusters under 1.2 % dropped, each colour the median of its lit pixels (lightness 60–92nd percentile);
 *  2. shading removed: lightness the print doesn't explain (folds, shadows, hot spots) is a smooth field, estimated
 *     from pixels well inside their shapes and taken out; the colours are refined on the corrected photo as the
 *     median of their lit pixels (40–92nd percentile). The redraw gets the same correction with the same colours;
 *  3. the redraw's pixels go to the nearest colour. Inside the (padded) text-and-logo mask the erased photo's colours
 *     are used, and a shape lying wholly inside the mask (what's left of a logo) is filled from around it;
 *  4. a colour that only lives in thin lines (an anti-aliased halo, a crease) goes to its nearest real colour;
 *  5. specks under 0.03 % of the picture go to the colour around them;
 *  5b. small shapes the redraw invented (not in the photo) go back to the photo's colours;
 *  6. edges are smoothed at 2× (each colour's mask softened, the strongest colour wins).
 */

/** Lightness counts for this much against a and b when colours are compared. */
export const SNAP_L_WEIGHT = 0.6;
const MERGE = 13;
const MIN_SHARE = 0.012;
/** splitTones: only families over this share of the picture (grounds and big shapes, not lettering). */
const TONE_FAMILY = 0.15;
/** splitTones: the smaller tone's least share of its family, the least lightness between the two, how full the gap may be. */
const TONE_SHARE = 0.04;
const TONE_GAP = 3.5;
/** splitTones: pixels further than this (Lab) from the family's colour are something else, not a tone of it. */
const TONE_REACH = 20;
const TONE_VALLEY = 0.5;

export interface LabPlanes {
  L: Float32Array;
  a: Float32Array;
  b: Float32Array;
}

/** RGBA pixels as three Lab planes (sRGB, D65). A lookup per 5-6-5 bit cell would blur colours, so each is exact. */
export function toLabPlanes(rgba: Uint8ClampedArray | Uint8Array, n = rgba.length >> 2): LabPlanes {
  const L = new Float32Array(n);
  const a = new Float32Array(n);
  const b = new Float32Array(n);
  const cache = new Map<number, number>();
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    const key = (rgba[i] << 16) | (rgba[i + 1] << 8) | rgba[i + 2];
    let slot = cache.get(key);
    if (slot === undefined) {
      if (cache.size < 200_000) {
        slot = p;
        cache.set(key, p);
      }
      const lab = rgbToLab(rgba[i], rgba[i + 1], rgba[i + 2]);
      L[p] = lab[0];
      a[p] = lab[1];
      b[p] = lab[2];
      continue;
    }
    L[p] = L[slot];
    a[p] = a[slot];
    b[p] = b[slot];
  }
  return { L, a, b };
}

/** CIE Lab (D65) to sRGB 0–255 (clamped, unrounded). */
export function labToRgb(L: number, A: number, B: number): [number, number, number] {
  const fy = (L + 16) / 116;
  const fx = fy + A / 500;
  const fz = fy - B / 200;
  const inv = (t: number) => (t > 0.206893 ? t * t * t : (t - 16 / 116) / 7.787);
  const x = inv(fx) * 0.95047;
  const y = inv(fy);
  const z = inv(fz) * 1.08883;
  const rl = 3.2404542 * x - 1.5371385 * y - 0.4985314 * z;
  const gl = -0.969266 * x + 1.8760108 * y + 0.041556 * z;
  const bl = 0.0556434 * x - 0.2040259 * y + 1.0572252 * z;
  const g = (v: number) => {
    const c = Math.min(1, Math.max(0, v));
    return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
  };
  return [g(rl), g(gl), g(bl)];
}

const hex2 = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
export const rgbHex = (c: [number, number, number]) => `#${hex2(c[0])}${hex2(c[1])}${hex2(c[2])}`;

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/* ───────── histogram statistics (exact to 0.1 in Lab, linear in the number of pixels) ───────── */

const BIN = 10; // bins per Lab unit
const L_BINS = 100 * BIN + 1;
const AB_OFF = 128;
const AB_BINS = 256 * BIN + 1;
const binL = (v: number) => Math.min(L_BINS - 1, Math.max(0, Math.round(v * BIN)));
const binAB = (v: number) => Math.min(AB_BINS - 1, Math.max(0, Math.round((v + AB_OFF) * BIN)));

/** The value at fraction q (0–1) of a histogram of n samples (rank (n − 1)·q, as numpy's percentile). */
function histAt(h: Uint32Array, n: number, q: number): number {
  const target = (n - 1) * q;
  let cum = 0;
  for (let i = 0; i < h.length; i++) {
    cum += h[i];
    if (cum > target) return i;
  }
  return h.length - 1;
}

/**
 * Per group, the median Lab colour of its "lit" pixels: those whose lightness is between the lo and hi percentile
 * of the group's lightness (the shaded folds and hot spots left out). group[p] < 0 leaves pixel p out.
 */
export function litMedians(group: Int16Array | Int8Array, K: number, lab: { L: ArrayLike<number>; a: ArrayLike<number>; b: ArrayLike<number> }, lo: number, hi: number): { colour: ([number, number, number] | null)[]; count: number[] } {
  const n = group.length;
  const hL = Array.from({ length: K }, () => new Uint32Array(L_BINS));
  const count = new Array<number>(K).fill(0);
  for (let p = 0; p < n; p++) {
    const g = group[p];
    if (g < 0) continue;
    hL[g][binL(lab.L[p])]++;
    count[g]++;
  }
  const lo_ = hL.map((h, g) => (count[g] ? histAt(h, count[g], lo / 100) : 0));
  const hi_ = hL.map((h, g) => (count[g] ? histAt(h, count[g], hi / 100) : 0));
  const sL = Array.from({ length: K }, () => new Uint32Array(L_BINS));
  const sA = Array.from({ length: K }, () => new Uint32Array(AB_BINS));
  const sB = Array.from({ length: K }, () => new Uint32Array(AB_BINS));
  const sel = new Array<number>(K).fill(0);
  for (let p = 0; p < n; p++) {
    const g = group[p];
    if (g < 0) continue;
    const bl = binL(lab.L[p]);
    if (bl < lo_[g] || bl > hi_[g]) continue;
    sL[g][bl]++;
    sA[g][binAB(lab.a[p])]++;
    sB[g][binAB(lab.b[p])]++;
    sel[g]++;
  }
  const colour = count.map((c, g) => {
    if (!c) return null;
    if (!sel[g]) {
      // No lit pixels: the plain median of the group.
      const a = new Uint32Array(AB_BINS);
      const b = new Uint32Array(AB_BINS);
      for (let p = 0; p < n; p++)
        if (group[p] === g) {
          a[binAB(lab.a[p])]++;
          b[binAB(lab.b[p])]++;
        }
      return [histAt(hL[g], c, 0.5) / BIN, histAt(a, c, 0.5) / BIN - AB_OFF, histAt(b, c, 0.5) / BIN - AB_OFF] as [number, number, number];
    }
    return [histAt(sL[g], sel[g], 0.5) / BIN, histAt(sA[g], sel[g], 0.5) / BIN - AB_OFF, histAt(sB[g], sel[g], 0.5) / BIN - AB_OFF] as [number, number, number];
  });
  return { colour, count };
}

/* ───────── palette ───────── */

/** Plain (unweighted) k-means in Lab like OpenCV's: k-means++ starts, `attempts` tries, the tightest kept. */
export function kmeansLab(lab: LabPlanes, k: number, opts: { sample?: number; attempts?: number; iterations?: number; seed?: number } = {}): Float64Array {
  const total = lab.L.length;
  const step = Math.max(1, Math.floor(total / (opts.sample ?? 60_000)));
  const n = Math.ceil(total / step);
  const X = new Float32Array(n * 3);
  for (let i = 0, p = 0; i < n; i++, p += step) {
    X[i * 3] = lab.L[p];
    X[i * 3 + 1] = lab.a[p];
    X[i * 3 + 2] = lab.b[p];
  }
  k = Math.max(1, Math.min(k, n));
  const rand = rng(opts.seed ?? 12345);
  let best: Float64Array | null = null;
  let bestScore = Infinity;
  const assign = new Int32Array(n);
  for (let attempt = 0; attempt < (opts.attempts ?? 6); attempt++) {
    const C = new Float64Array(k * 3);
    const d2 = new Float64Array(n).fill(Infinity);
    let first = Math.floor(rand() * n);
    for (let c = 0; c < k; c++) {
      C[c * 3] = X[first * 3];
      C[c * 3 + 1] = X[first * 3 + 1];
      C[c * 3 + 2] = X[first * 3 + 2];
      let sum = 0;
      for (let i = 0; i < n; i++) {
        const dl = X[i * 3] - C[c * 3];
        const da = X[i * 3 + 1] - C[c * 3 + 1];
        const db = X[i * 3 + 2] - C[c * 3 + 2];
        const d = dl * dl + da * da + db * db;
        if (d < d2[i]) d2[i] = d;
        sum += d2[i];
      }
      if (c === k - 1) break;
      let r = rand() * sum;
      first = n - 1;
      for (let i = 0; i < n; i++) {
        r -= d2[i];
        if (r <= 0) {
          first = i;
          break;
        }
      }
    }
    const acc = new Float64Array(k * 4);
    let score = 0;
    for (let it = 0; it < (opts.iterations ?? 30); it++) {
      acc.fill(0);
      score = 0;
      for (let i = 0; i < n; i++) {
        let bi = 0;
        let bd = Infinity;
        for (let c = 0; c < k; c++) {
          const dl = X[i * 3] - C[c * 3];
          const da = X[i * 3 + 1] - C[c * 3 + 1];
          const db = X[i * 3 + 2] - C[c * 3 + 2];
          const d = dl * dl + da * da + db * db;
          if (d < bd) {
            bd = d;
            bi = c;
          }
        }
        assign[i] = bi;
        score += bd;
        acc[bi * 4] += X[i * 3];
        acc[bi * 4 + 1] += X[i * 3 + 1];
        acc[bi * 4 + 2] += X[i * 3 + 2];
        acc[bi * 4 + 3]++;
      }
      let shift = 0;
      for (let c = 0; c < k; c++) {
        const m = acc[c * 4 + 3];
        if (!m) continue;
        for (let j = 0; j < 3; j++) {
          const v = acc[c * 4 + j] / m;
          shift = Math.max(shift, Math.abs(v - C[c * 3 + j]));
          C[c * 3 + j] = v;
        }
      }
      if (shift < 0.5) break;
    }
    if (score < bestScore) {
      bestScore = score;
      best = C;
    }
  }
  return best!;
}

/** Weighted squared distance (lightness counts for SNAP_L_WEIGHT). */
const wd2 = (l: number, a: number, b: number, P: ArrayLike<number>, k: number) => {
  const dl = (l - P[k * 3]) * SNAP_L_WEIGHT;
  const da = a - P[k * 3 + 1];
  const db = b - P[k * 3 + 2];
  return dl * dl + da * da + db * db;
};

/** Each pixel's nearest palette colour (weighted Lab). `L` overrides the lightness plane. */
export function nearestLabels(lab: LabPlanes, pal: ArrayLike<number>, K: number, L: ArrayLike<number> = lab.L, out = new Uint8Array(lab.L.length)): Uint8Array {
  for (let p = 0; p < out.length; p++) {
    const l = L[p];
    const a = lab.a[p];
    const b = lab.b[p];
    let bi = 0;
    let bd = Infinity;
    for (let k = 0; k < K; k++) {
      const d = wd2(l, a, b, pal, k);
      if (d < bd) {
        bd = d;
        bi = k;
      }
    }
    out[p] = bi;
  }
  return out;
}

/** The photo's print colours (flat Lab triples), most of them lit, before shading is taken out. */
export function photoPalette(lab: LabPlanes, opts: { k?: number; merge?: number; minShare?: number; seed?: number } = {}): Float64Array {
  const k = opts.k ?? 10;
  const C = kmeansLab(lab, k, { seed: opts.seed });
  const K0 = C.length / 3;
  // Every pixel to its nearest centre (plain distance, as k-means labels them).
  const n = lab.L.length;
  const lbl = new Int16Array(n);
  const cnt = new Float64Array(K0);
  for (let p = 0; p < n; p++) {
    let bi = 0;
    let bd = Infinity;
    for (let c = 0; c < K0; c++) {
      const dl = lab.L[p] - C[c * 3];
      const da = lab.a[p] - C[c * 3 + 1];
      const db = lab.b[p] - C[c * 3 + 2];
      const d = dl * dl + da * da + db * db;
      if (d < bd) {
        bd = d;
        bi = c;
      }
    }
    lbl[p] = bi;
    cnt[bi]++;
  }
  // Merge the two closest groups (centres weighted by size) while any pair is closer than `merge`.
  let groups: number[][] = Array.from({ length: K0 }, (_, i) => [i]);
  const centre = (g: number[]) => {
    let t = 0;
    const s = [0, 0, 0];
    for (const i of g) {
      t += cnt[i];
      for (let j = 0; j < 3; j++) s[j] += C[i * 3 + j] * cnt[i];
    }
    return t ? s.map((v) => v / t) : [C[g[0] * 3], C[g[0] * 3 + 1], C[g[0] * 3 + 2]];
  };
  const merge = opts.merge ?? MERGE;
  while (groups.length > 1) {
    const cs = groups.map(centre);
    let bd = Infinity;
    let bi = -1;
    let bj = -1;
    for (let i = 0; i < groups.length; i++)
      for (let j = i + 1; j < groups.length; j++) {
        const d = Math.hypot((cs[i][0] - cs[j][0]) * SNAP_L_WEIGHT, cs[i][1] - cs[j][1], cs[i][2] - cs[j][2]);
        if (d < bd) [bd, bi, bj] = [d, i, j];
      }
    if (bd >= merge) break;
    groups[bi] = [...groups[bi], ...groups[bj]];
    groups.splice(bj, 1);
  }
  const total = cnt.reduce((s, v) => s + v, 0);
  groups = groups.filter((g) => g.reduce((s, i) => s + cnt[i], 0) / total > (opts.minShare ?? MIN_SHARE));
  if (!groups.length) groups = [Array.from({ length: K0 }, (_, i) => i)];
  const of = new Int16Array(K0).fill(-1);
  groups.forEach((g, gi) => g.forEach((i) => (of[i] = gi)));
  const grp = new Int16Array(n);
  for (let p = 0; p < n; p++) grp[p] = of[lbl[p]];
  const { colour } = litMedians(grp, groups.length, lab, 60, 92);
  const pal = new Float64Array(groups.length * 3);
  colour.forEach((c, i) => c && pal.set(c, i * 3));
  return pal;
}

/**
 * While two colours are closer than `merge` (weighted ΔE), the darker goes: shading only ever darkens a print colour
 * (the colours are lit medians for the same reason). Returns the indices of the colours kept, in order.
 */
export function keepDistinct(pal: Float64Array, merge = MERGE): number[] {
  let keep = Array.from({ length: pal.length / 3 }, (_, i) => i);
  const c = (i: number) => [pal[i * 3], pal[i * 3 + 1], pal[i * 3 + 2]];
  while (keep.length > 1) {
    let bd = Infinity;
    let bi = -1;
    let bj = -1;
    for (let i = 0; i < keep.length; i++)
      for (let j = i + 1; j < keep.length; j++) {
        const [a, b] = [c(keep[i]), c(keep[j])];
        const d = Math.hypot((a[0] - b[0]) * SNAP_L_WEIGHT, a[1] - b[1], a[2] - b[2]);
        if (d < bd) [bd, bi, bj] = [d, i, j];
      }
    if (bd >= merge) break;
    const gone = pal[keep[bi] * 3] < pal[keep[bj] * 3] ? keep[bi] : keep[bj];
    keep = keep.filter((k) => k !== gone);
  }
  return keep;
}

/* ───────── blur and morphology helpers ───────── */

/** Box sizes for three box blurs that together approximate a Gaussian of `sigma` (Wells). */
function boxesFor(sigma: number): number[] {
  const n = 3;
  const wIdeal = Math.sqrt((12 * sigma * sigma) / n + 1);
  let wl = Math.floor(wIdeal);
  if (wl % 2 === 0) wl--;
  const wu = wl + 2;
  const m = Math.round((12 * sigma * sigma - n * wl * wl - 4 * n * wl - 3 * n) / (-4 * wl - 4));
  return Array.from({ length: n }, (_, i) => (i < m ? wl : wu));
}

/** One box blur along rows (zero outside the picture). */
function boxH(src: Float32Array, dst: Float32Array, w: number, h: number, r: number) {
  const inv = 1 / (2 * r + 1);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let acc = 0;
    for (let x = 0; x < Math.min(r, w); x++) acc += src[o + x];
    for (let x = 0; x < w; x++) {
      const add = x + r;
      if (add < w) acc += src[o + add];
      dst[o + x] = acc * inv;
      const sub = x - r;
      if (sub >= 0) acc -= src[o + sub];
    }
  }
}
function boxV(src: Float32Array, dst: Float32Array, w: number, h: number, r: number) {
  const inv = 1 / (2 * r + 1);
  for (let x = 0; x < w; x++) {
    let acc = 0;
    for (let y = 0; y < Math.min(r, h); y++) acc += src[y * w + x];
    for (let y = 0; y < h; y++) {
      const add = y + r;
      if (add < h) acc += src[add * w + x];
      dst[y * w + x] = acc * inv;
      const sub = y - r;
      if (sub >= 0) acc -= src[sub * w + x];
    }
  }
}

/** A wide Gaussian blur (three box blurs, zero outside the picture): used as a ratio, so the edges cancel out. */
export function wideBlur(src: Float32Array, w: number, h: number, sigma: number): Float32Array {
  const a = new Float32Array(src);
  const b = new Float32Array(src.length);
  for (const size of boxesFor(sigma)) {
    const r = (size - 1) >> 1;
    boxH(a, b, w, h, r);
    boxV(b, a, w, h, r);
  }
  return a;
}

/**
 * blur(num) / max(blur(den), 1e-3) with a wide Gaussian, worked out on a grid `f` times coarser (the field is far
 * smoother than a pixel) and read back at every pixel by bilinear interpolation.
 */
export function smoothField(num: Float32Array, den: Float32Array, w: number, h: number, sigma: number, f = Math.max(1, Math.min(4, Math.floor(sigma / 6)))): Float32Array {
  const bw = Math.ceil(w / f);
  const bh = Math.ceil(h / f);
  const bn = new Float32Array(bw * bh);
  const bd = new Float32Array(bw * bh);
  const inv = 1 / (f * f);
  for (let y = 0; y < h; y++) {
    const by = ((y / f) | 0) * bw;
    for (let x = 0; x < w; x++) {
      const q = by + ((x / f) | 0);
      bn[q] += num[y * w + x] * inv;
      bd[q] += den[y * w + x] * inv;
    }
  }
  const sn = wideBlur(bn, bw, bh, sigma / f);
  const sd = wideBlur(bd, bw, bh, sigma / f);
  const g = new Float32Array(bw * bh);
  for (let q = 0; q < g.length; q++) g[q] = sn[q] / Math.max(sd[q], 1e-3);
  if (f === 1) return g;
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(bh - 1, Math.max(0, (y + 0.5) / f - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(bh - 1, y0 + 1);
    const fy = sy - y0;
    for (let x = 0; x < w; x++) {
      const sx = Math.min(bw - 1, Math.max(0, (x + 0.5) / f - 0.5));
      const x0 = Math.floor(sx);
      const x1 = Math.min(bw - 1, x0 + 1);
      const fx = sx - x0;
      const a = g[y0 * bw + x0] + (g[y0 * bw + x1] - g[y0 * bw + x0]) * fx;
      const b = g[y1 * bw + x0] + (g[y1 * bw + x1] - g[y1 * bw + x0]) * fx;
      out[y * w + x] = a + (b - a) * fy;
    }
  }
  return out;
}

/** An exact Gaussian kernel (radius ⌊truncate·σ + 0.5⌋, as scipy). */
export function gaussKernel(sigma: number, truncate = 4): Float32Array {
  const r = Math.max(1, Math.floor(truncate * sigma + 0.5));
  const k = new Float32Array(2 * r + 1);
  let s = 0;
  for (let i = -r; i <= r; i++) s += k[i + r] = Math.exp((-i * i) / (2 * sigma * sigma));
  for (let i = 0; i < k.length; i++) k[i] /= s;
  return k;
}

/** A small exact Gaussian blur, the picture's edge pixels repeated outside it. */
export function smallBlur(src: Float32Array, w: number, h: number, sigma: number, out = new Float32Array(src.length), tmp = new Float32Array(src.length)): Float32Array {
  const k = gaussKernel(sigma);
  const r = (k.length - 1) >> 1;
  const row = new Float32Array(w + 2 * r);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let i = 0; i < r; i++) {
      row[i] = src[o];
      row[r + w + i] = src[o + w - 1];
    }
    row.set(src.subarray(o, o + w), r);
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let j = 0; j < k.length; j++) s += row[x + j] * k[j];
      tmp[o + x] = s;
    }
  }
  out.fill(0);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let j = 0; j < k.length; j++) {
      const yy = Math.min(h - 1, Math.max(0, y + j - r)) * w;
      const kj = k[j];
      for (let x = 0; x < w; x++) out[o + x] += tmp[yy + x] * kj;
    }
  }
  return out;
}

/** 1 where the 5×5 window around a pixel (inside the picture) is all one colour: "well inside its shape". */
export function innerMask(lab: Uint8Array, w: number, h: number, r = 2): Uint8Array {
  // Horizontal: the run of equal labels holding x covers x − r … x + r (or reaches the picture's edge).
  const hok = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let x = 0;
    while (x < w) {
      const s = x;
      const k = lab[o + x];
      while (x < w && lab[o + x] === k) x++;
      for (let i = s; i < x; i++) hok[o + i] = (s === 0 || i - r >= s) && (x === w || i + r < x) ? 1 : 0;
    }
  }
  // Vertical: the same over runs of rows that are uniform horizontally and of the same colour.
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let y = 0;
    while (y < h) {
      if (!hok[y * w + x]) {
        y++;
        continue;
      }
      const s = y;
      const k = lab[y * w + x];
      while (y < h && hok[y * w + x] && lab[y * w + x] === k) y++;
      for (let i = s; i < y; i++) out[i * w + x] = (s === 0 || i - r >= s) && (y === h || i + r < y) ? 1 : 0;
    }
  }
  return out;
}

/**
 * Takes the shading out of the lightness: the part of each pixel's lightness its colour doesn't explain, averaged
 * over a wide area from pixels well inside their shapes, is a smooth field; the field is subtracted. Returns the
 * corrected lightness and the colours refined on it.
 */
export function unshade(lab: LabPlanes, w: number, h: number, pal0: Float64Array, sigma: number, rounds = 4): { L: Float32Array; pal: Float64Array } {
  const pal = new Float64Array(pal0);
  const K = pal.length / 3;
  const n = w * h;
  let Y = new Float32Array(lab.L);
  const labels = new Uint8Array(n);
  const resid = new Float32Array(n);
  const innerF = new Float32Array(n);
  for (let round = 0; round < rounds; round++) {
    nearestLabels(lab, pal, K, Y, labels);
    const inner = innerMask(labels, w, h);
    for (let p = 0; p < n; p++) {
      innerF[p] = inner[p];
      resid[p] = inner[p] ? lab.L[p] - pal[labels[p] * 3] : 0;
    }
    const field = smoothField(resid, innerF, w, h, sigma);
    Y = new Float32Array(n);
    for (let p = 0; p < n; p++) Y[p] = lab.L[p] - field[p];
    // Same colours, refined on the corrected photo (re-picking them each round let shadow tones back in).
    const grp = new Int16Array(n);
    for (let p = 0; p < n; p++) grp[p] = inner[p] ? labels[p] : -1;
    const { colour, count } = litMedians(grp, K, { L: Y, a: lab.a, b: lab.b }, 40, 92);
    for (let k = 0; k < K; k++) if (count[k] > 50 && colour[k]) pal.set(colour[k]!, k * 3);
  }
  return { L: Y, pal };
}

/* ───────── regions ───────── */

/**
 * Calls `visit` with each 4-connected region of colour k (its pixel indices). All regions are read before any change
 * `visit` makes, like a labelling pass.
 */
function eachRegion(L: Uint8Array, w: number, h: number, k: number, visit: (px: Int32Array, size: number) => void) {
  const n = w * h;
  const seen = new Uint8Array(n);
  const queue = new Int32Array(n);
  const regions: Int32Array[] = [];
  for (let s = 0; s < n; s++) {
    if (seen[s] || L[s] !== k) continue;
    let head = 0;
    let tail = 0;
    queue[tail++] = s;
    seen[s] = 1;
    while (head < tail) {
      const p = queue[head++];
      const x = p % w;
      if (x > 0 && !seen[p - 1] && L[p - 1] === k) (seen[p - 1] = 1), (queue[tail++] = p - 1);
      if (x < w - 1 && !seen[p + 1] && L[p + 1] === k) (seen[p + 1] = 1), (queue[tail++] = p + 1);
      if (p >= w && !seen[p - w] && L[p - w] === k) (seen[p - w] = 1), (queue[tail++] = p - w);
      if (p < n - w && !seen[p + w] && L[p + w] === k) (seen[p + w] = 1), (queue[tail++] = p + w);
    }
    regions.push(queue.slice(0, tail));
  }
  for (const r of regions) visit(r, r.length);
}

/** The most common colour in the 8-neighbour ring around a region (lowest index on a tie), or -1 when it has none. */
function ringColour(L: Uint8Array, w: number, h: number, px: Int32Array, K: number, mark: Int32Array, id: number): number {
  const inside = id * 2;
  const ring = id * 2 + 1;
  for (let i = 0; i < px.length; i++) mark[px[i]] = inside;
  const votes = new Float64Array(K);
  let any = false;
  for (let i = 0; i < px.length; i++) {
    const p = px[i];
    const x = p % w;
    const y = (p - x) / w;
    for (let dy = -1; dy <= 1; dy++) {
      const yy = y + dy;
      if (yy < 0 || yy >= h) continue;
      for (let dx = -1; dx <= 1; dx++) {
        const xx = x + dx;
        if (xx < 0 || xx >= w) continue;
        const q = yy * w + xx;
        if (mark[q] === inside || mark[q] === ring) continue;
        mark[q] = ring;
        votes[L[q]]++;
        any = true;
      }
    }
  }
  if (!any) return -1;
  let best = 0;
  for (let k = 1; k < K; k++) if (votes[k] > votes[best]) best = k;
  return best;
}

/** Square dilation of a 0/1 mask by radius r (a (2r+1)² window). */
export function dilateSquare(m: Uint8Array, w: number, h: number, r: number): Uint8Array {
  if (r <= 0) return new Uint8Array(m);
  const tmp = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    let last = -Infinity;
    // distance to the nearest set pixel to the left / right, in one pass each way
    for (let x = 0; x < w; x++) {
      if (m[o + x]) last = x;
      if (x - last <= r) tmp[o + x] = 1;
    }
    last = Infinity;
    for (let x = w - 1; x >= 0; x--) {
      if (m[o + x]) last = x;
      if (last - x <= r) tmp[o + x] = 1;
    }
  }
  const out = new Uint8Array(w * h);
  for (let x = 0; x < w; x++) {
    let last = -Infinity;
    for (let y = 0; y < h; y++) {
      if (tmp[y * w + x]) last = y;
      if (y - last <= r) out[y * w + x] = 1;
    }
    last = Infinity;
    for (let y = h - 1; y >= 0; y--) {
      if (tmp[y * w + x]) last = y;
      if (last - y <= r) out[y * w + x] = 1;
    }
  }
  return out;
}

/** Squared Euclidean distance from every pixel to the nearest pixel where `isSource` (Felzenszwalb). */
export function distance2(isSource: (p: number) => boolean, w: number, h: number): Float32Array {
  const INF = 1e20;
  const f = new Float64Array(Math.max(w, h));
  const d = new Float64Array(Math.max(w, h));
  const v = new Int32Array(Math.max(w, h));
  const z = new Float64Array(Math.max(w, h) + 1);
  const out = new Float32Array(w * h);
  const dt1 = (n: number) => {
    let k = 0;
    v[0] = 0;
    z[0] = -INF;
    z[1] = INF;
    for (let q = 1; q < n; q++) {
      let s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      while (s <= z[k]) {
        k--;
        s = (f[q] + q * q - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
      }
      k++;
      v[k] = q;
      z[k] = s;
      z[k + 1] = INF;
    }
    k = 0;
    for (let q = 0; q < n; q++) {
      while (z[k + 1] < q) k++;
      d[q] = (q - v[k]) * (q - v[k]) + f[v[k]];
    }
  };
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) f[y] = isSource(y * w + x) ? 0 : INF;
    dt1(h);
    for (let y = 0; y < h; y++) out[y * w + x] = d[y];
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) f[x] = out[y * w + x];
    dt1(w);
    for (let x = 0; x < w; x++) out[y * w + x] = d[x];
  }
  return out;
}

/**
 * Inside the padded mask: the erased photo's colours. Then a region lying wholly inside the mask (what's left of a
 * logo) takes the colour around it.
 */
export function fillMasked(L: Uint8Array, photoLabels: Uint8Array, M: Uint8Array, w: number, h: number, K: number): number {
  let inMask = 0;
  for (let p = 0; p < L.length; p++)
    if (M[p]) {
      L[p] = photoLabels[p];
      inMask++;
    }
  if (!inMask) return 0;
  let filled = 0;
  const mark = new Int32Array(w * h).fill(-1);
  let id = 0;
  for (let k = 0; k < K; k++) {
    eachRegion(L, w, h, k, (px, size) => {
      if (size >= inMask) return;
      for (let i = 0; i < size; i++) if (!M[px[i]]) return;
      const c = ringColour(L, w, h, px, K, mark, id++);
      if (c < 0) return;
      for (let i = 0; i < size; i++) L[px[i]] = c;
      filled++;
    });
  }
  return filled;
}

/**
 * A colour that only lives in thin lines isn't a print colour: when it covers little and almost none of it survives
 * an erosion of radius r (0.6 % of the longer side), its pixels go to the nearest kept colour.
 */
export function dropThin(L: Uint8Array, w: number, h: number, pal: Float64Array): { L: Uint8Array; pal: Float64Array; stats: { share: number; core: number }[] } {
  const K = pal.length / 3;
  const r = Math.max(2, Math.round(Math.max(w, h) * 0.006));
  const n = w * h;
  const stats: { share: number; core: number }[] = [];
  const keep: boolean[] = [];
  for (let k = 0; k < K; k++) {
    let cnt = 0;
    for (let p = 0; p < n; p++) if (L[p] === k) cnt++;
    let core = 0;
    if (cnt) {
      const d = distance2((p) => L[p] !== k, w, h);
      for (let p = 0; p < n; p++) if (L[p] === k && d[p] > r * r) core++;
    }
    const share = cnt / n;
    const c = core / Math.max(1, cnt);
    stats.push({ share, core: c });
    keep.push(!((share < 0.12 && c < 0.3) || (share < 0.3 && c < 0.05)));
  }
  if (keep.every(Boolean) || !keep.some(Boolean)) return { L, pal, stats };
  const idx = keep.map((v, i) => (v ? i : -1)).filter((i) => i >= 0);
  const sub = new Float64Array(idx.length * 3);
  idx.forEach((i, j) => sub.set(pal.subarray(i * 3, i * 3 + 3), j * 3));
  const map = new Uint8Array(K);
  for (let k = 0; k < K; k++) {
    let bd = Infinity;
    for (let j = 0; j < idx.length; j++) {
      const d = wd2(pal[k * 3], pal[k * 3 + 1], pal[k * 3 + 2], sub, j);
      if (d < bd) {
        bd = d;
        map[k] = j;
      }
    }
  }
  const out = new Uint8Array(n);
  for (let p = 0; p < n; p++) out[p] = map[L[p]];
  return { L: out, pal: sub, stats };
}

/**
 * Regions under `minPx` pixels take the colour around them (up to three passes). With `crisp`, a region that stands
 * out strongly from what's around it (a small letter, not noise) is kept down to `crisp.minPx`.
 */
export function despeck(L: Uint8Array, w: number, h: number, K: number, minPx: number, crisp?: { minPx: number; pal: ArrayLike<number>; contrast: number }): number {
  let changed = 0;
  const mark = new Int32Array(w * h).fill(-1);
  let id = 0;
  for (let pass = 0; pass < 3; pass++) {
    let ch = false;
    for (let k = 0; k < K; k++) {
      eachRegion(L, w, h, k, (px, size) => {
        if (size >= minPx) return;
        const c = ringColour(L, w, h, px, K, mark, id++);
        if (c < 0) return;
        if (crisp && size >= crisp.minPx && Math.hypot(crisp.pal[k * 3] - crisp.pal[c * 3], crisp.pal[k * 3 + 1] - crisp.pal[c * 3 + 1], crisp.pal[k * 3 + 2] - crisp.pal[c * 3 + 2]) >= crisp.contrast) return;
        for (let i = 0; i < size; i++) L[px[i]] = c;
        ch = true;
        changed++;
      });
    }
    if (!ch) break;
  }
  return changed;
}

/**
 * The labels at 2× with smooth edges: each colour's mask softened (Gaussian σ 1.1 here, which is σ 2.2 at 2×) and
 * read at the 2× pixel centres; the strongest colour wins.
 */
export function smooth2x(L: Uint8Array, w: number, h: number, K: number, sigma = 1.1): Uint8Array {
  const W = w * 2;
  const H = h * 2;
  const out = new Uint8Array(W * H);
  if (K <= 1) return out;
  // Far from any edge every colour's softened mask is exactly 0 or 1: those pixels keep their colour.
  const reach = Math.floor(4 * sigma + 0.5) + 1;
  const calm = innerMask(L, w, h, reach);
  const s: Float32Array[] = [];
  const f = new Float32Array(w * h);
  const tmp = new Float32Array(w * h);
  for (let k = 0; k < K; k++) {
    for (let p = 0; p < f.length; p++) f[p] = L[p] === k ? 1 : 0;
    s.push(smallBlur(f, w, h, sigma, new Float32Array(w * h), tmp));
  }
  // Bilinear sample positions, as OpenCV's resize: src = (dst + 0.5) / 2 − 0.5.
  const x0 = new Int32Array(W);
  const x1 = new Int32Array(W);
  const fx = new Float32Array(W);
  for (let X = 0; X < W; X++) {
    const sx = Math.min(w - 1, Math.max(0, (X + 0.5) / 2 - 0.5));
    x0[X] = Math.floor(sx);
    x1[X] = Math.min(w - 1, x0[X] + 1);
    fx[X] = sx - x0[X];
  }
  for (let Y = 0; Y < H; Y++) {
    const sy = Math.min(h - 1, Math.max(0, (Y + 0.5) / 2 - 0.5));
    const y0 = Math.floor(sy);
    const y1 = Math.min(h - 1, y0 + 1);
    const fy = sy - y0;
    const r0 = y0 * w;
    const r1 = y1 * w;
    const o = Y * W;
    for (let X = 0; X < W; X++) {
      const q = r0 + x0[X];
      if (calm[q]) {
        out[o + X] = L[q];
        continue;
      }
      let best = -1;
      let bk = 0;
      for (let k = 0; k < K; k++) {
        const sk = s[k];
        const a = sk[r0 + x0[X]] + (sk[r0 + x1[X]] - sk[r0 + x0[X]]) * fx[X];
        const b = sk[r1 + x0[X]] + (sk[r1 + x1[X]] - sk[r1 + x0[X]]) * fx[X];
        const v = a + (b - a) * fy;
        if (v > best) {
          best = v;
          bk = k;
        }
      }
      out[o + X] = bk;
    }
  }
  return out;
}

/* ───────── the whole step ───────── */

/**
 * Faithfulness guard: the redraw sometimes invents a small mark the photo doesn't have (a fake "EST. 1970" tag, a
 * logo-like ring). A small region (under `maxShare` of the picture) whose pixels mostly have another colour in the
 * photo is replaced by what the photo shows there. Returns how many regions were replaced.
 */
export function dropInvented(L: Uint8Array, photoLabels: Uint8Array, w: number, h: number, K: number, maxShare = 0.015, disagree = 0.7): number {
  const limit = w * h * maxShare;
  let replaced = 0;
  for (let k = 0; k < K; k++) {
    eachRegion(L, w, h, k, (px, size) => {
      if (size > limit) return;
      let other = 0;
      for (let i = 0; i < size; i++) if (photoLabels[px[i]] !== k) other++;
      if (other / size < disagree) return;
      for (let i = 0; i < size; i++) L[px[i]] = photoLabels[px[i]];
      replaced++;
    });
  }
  return replaced;
}

export interface SnapInput {
  w: number;
  h: number;
  /** The erased photo (source of the colours), RGBA w × h. */
  photo: Uint8ClampedArray | Uint8Array;
  /** The AI redraw (source of the shapes), RGBA w × h. Leave out to snap the photo itself. */
  shapes?: Uint8ClampedArray | Uint8Array;
  /** Where text and logos were erased (non-zero = erased), w × h. */
  mask?: Uint8Array | null;
  /** Extra padding (px) around the mask; default 1.25 % of the longer side, at least 15 px. */
  maskPad?: number;
  seed?: number;
  /**
   * The colour families a reader of the photo saw (Sol's analysis, #rrggbb). When given they set how many colours
   * there are and roughly which: each is refined to the picture's own colour, and one the picture hardly has is dropped.
   */
  palette?: string[];
  /**
   * The picture is already flat artwork (an AI redraw with no photo behind it): no folds or shadows to take out, no
   * text mask, nothing "invented" to check against a photo. Only the colour families are merged (a tone-on-tone
   * pattern keeps its own tone: splitTones), and small details
   * (spots, eyes, thin accents) are kept: only specks under 0.004 % of the picture are cleaned up.
   */
  flat?: boolean;
}

export interface SnapResult {
  /** Labels at 2× (2w × 2h), indices into `palette`. */
  labels: Uint8Array;
  w: number;
  h: number;
  palette: string[];
  rgb: [number, number, number][];
  /** Each colour's share of the picture. */
  shares: number[];
}

/** #rrggbb colours as a Lab palette (bad entries skipped). */
export function paletteFromHex(hexes: string[]): Float64Array {
  const ok = hexes.filter((x) => /^#?[0-9a-f]{6}$/i.test(x)).map((x) => x.replace("#", ""));
  const pal = new Float64Array(ok.length * 3);
  ok.forEach((x, i) => pal.set(rgbToLab(parseInt(x.slice(0, 2), 16), parseInt(x.slice(2, 4), 16), parseInt(x.slice(4, 6), 16)), i * 3));
  return pal;
}

/** The colours of `pal` that cover at least `minShare` of the labelled picture (always the two biggest at least). */
export function commonColours(L: Uint8Array, K: number, minShare: number): number[] {
  const cnt = new Float64Array(K);
  for (let p = 0; p < L.length; p++) cnt[L[p]]++;
  const order = Array.from({ length: K }, (_, k) => k).sort((a, b) => cnt[b] - cnt[a]);
  return order.filter((k, i) => i < 2 || cnt[k] / L.length >= minShare).sort((a, b) => a - b);
}

/**
 * A tone-on-tone pattern (charcoal scrolls on black, dark red camo on red) is one colour family to a reader, and its
 * two tones are too close to survive the family merge, so it used to vanish. Here each big family is looked at again:
 * when the lightness well inside its shapes falls into two clear groups with a gap between them, the family becomes
 * two colours. One smooth hump (noise, a soft gradient) is left as one colour.
 */
export function splitTones(P: LabPlanes, L: Uint8Array, w: number, h: number, pal: Float64Array): { L: Uint8Array; pal: Float64Array } {
  const n = w * h;
  const K = pal.length / 3;
  const inner = innerMask(L, w, h, 3);
  const soft = smallBlur(P.L, w, h, 0.8);
  // Well inside a shape and near its family's colour.
  for (let p = 0; p < n; p++) if (inner[p] && Math.hypot(soft[p] - pal[L[p] * 3], P.a[p] - pal[L[p] * 3 + 1], P.b[p] - pal[L[p] * 3 + 2]) > TONE_REACH) inner[p] = 0;
  const out = new Uint8Array(L);
  const colours = Array.from({ length: K }, (_, k) => Array.from(pal.subarray(k * 3, k * 3 + 3)));
  const STEP = 4; // histogram bins per unit of lightness
  for (let k = 0; k < K; k++) {
    let family = 0;
    let total = 0;
    const hist = new Float64Array(100 * STEP + 1);
    for (let p = 0; p < n; p++) {
      if (L[p] !== k) continue;
      family++;
      if (!inner[p]) continue;
      hist[Math.min(hist.length - 1, Math.max(0, Math.round(soft[p] * STEP)))]++;
      total++;
    }
    if (family < n * TONE_FAMILY || total < n * TONE_FAMILY * 0.5) continue;
    // Otsu's split: the lightness that separates the two groups best.
    let sum = 0;
    for (let i = 0; i < hist.length; i++) sum += i * hist[i];
    let c0 = 0;
    let s0 = 0;
    let cut = -1;
    let best = 0;
    for (let i = 0; i < hist.length - 1; i++) {
      c0 += hist[i];
      s0 += i * hist[i];
      if (!c0 || c0 === total) continue;
      const between = c0 * (total - c0) * (s0 / c0 - (sum - s0) / (total - c0)) ** 2;
      if (between > best) [best, cut] = [between, i];
    }
    if (cut < 0) continue;
    // The two peaks, and how empty the gap between them is (on a lightly smoothed histogram).
    const sm = hist.map((_, i) => (hist[Math.max(0, i - 1)] + hist[i] + hist[Math.min(hist.length - 1, i + 1)]) / 3);
    let lo = 0;
    let hi = cut + 1;
    let dark = 0;
    for (let i = 0; i <= cut; i++) {
      dark += hist[i];
      if (sm[i] > sm[lo]) lo = i;
    }
    for (let i = cut + 1; i < sm.length; i++) if (sm[i] > sm[hi]) hi = i;
    let gap = lo;
    for (let i = lo; i <= hi; i++) if (sm[i] < sm[gap]) gap = i;
    if (Math.min(dark, total - dark) < total * TONE_SHARE || hi - lo < TONE_GAP * STEP) continue;
    if (sm[gap] > Math.min(sm[lo], sm[hi]) * TONE_VALLEY) continue;
    // Pixels well inside go by their own lightness. Those beside another colour are blended with it, so they follow
    // the nearest sure pixel instead (else every white letter on black would get a grey rim).
    const at = (lo + hi) / 2 / STEP;
    const tone = new Int8Array(n).fill(-1);
    const queue = new Int32Array(family);
    let tail = 0;
    for (let p = 0; p < n; p++)
      if (L[p] === k && inner[p]) {
        tone[p] = soft[p] > at ? 1 : 0;
        queue[tail++] = p;
      }
    for (let head = 0; head < tail; head++) {
      const p = queue[head];
      const x = p % w;
      const visit = (q: number) => {
        if (L[q] !== k || tone[q] >= 0) return;
        tone[q] = tone[p];
        queue[tail++] = q;
      };
      if (x > 0) visit(p - 1);
      if (x < w - 1) visit(p + 1);
      if (p >= w) visit(p - w);
      if (p < n - w) visit(p + w);
    }
    // The bigger tone keeps the family's place; the other joins as a new colour. Slivers too thin to be sure of stay.
    const main = dark * 2 >= total ? 0 : 1;
    const extra = colours.length;
    const grp = new Int8Array(n).fill(-1);
    for (let p = 0; p < n; p++) {
      if (L[p] !== k) continue;
      if (tone[p] === 1 - main) out[p] = extra;
      if (inner[p]) grp[p] = tone[p];
    }
    const { colour } = litMedians(grp, 2, P, 10, 90);
    colours[k] = colour[main] ?? colours[k];
    colours.push(colour[1 - main] ?? colours[k]);
  }
  return colours.length === K ? { L, pal } : { L: out, pal: Float64Array.from(colours.flat()) };
}

/**
 * Flat artwork to its colour families: each pixel to the nearest family colour, each colour then set to the median of
 * its own pixels (so a family a reader named roughly lands on the picture's real colour), pixels assigned again.
 */
function snapFlat(input: SnapInput, P: LabPlanes, pal0: Float64Array): SnapResult {
  const { w, h } = input;
  let pal = pal0;
  let K = pal.length / 3;
  let L = nearestLabels(P, pal, K);
  for (let round = 0; round < 2; round++) {
    const { colour } = litMedians(Int16Array.from(L), K, P, 10, 90);
    const next = new Float64Array(K * 3);
    colour.forEach((c, k) => next.set(c ?? Array.from(pal.subarray(k * 3, k * 3 + 3)), k * 3));
    pal = next;
    L = nearestLabels(P, pal, K);
  }
  // Two families that turned out to be one picture colour become one; a family the picture hardly has goes.
  const keep = keepDistinct(pal, 6).filter((k) => commonColours(L, K, 0.002).includes(k));
  if (keep.length < K && keep.length >= 1) {
    const sub = new Float64Array(keep.length * 3);
    keep.forEach((k, j) => sub.set(pal.subarray(k * 3, k * 3 + 3), j * 3));
    pal = sub;
    K = keep.length;
    L = nearestLabels(P, pal, K);
  }
  // A colour only in thin lines is an anti-aliasing halo when we guessed the colours; a colour the reader named is real
  // (pinstripes, outlines), so it stays.
  if (!input.palette?.length) {
    const thin = dropThin(L, w, h, pal);
    L = thin.L;
    pal = thin.pal;
    K = pal.length / 3;
  }
  const tones = splitTones(P, L, w, h, pal);
  L = tones.L;
  pal = tones.pal;
  K = pal.length / 3;
  const speck = Math.max(4, Math.floor(w * h * 0.00004));
  despeck(L, w, h, K, speck, { minPx: Math.max(4, speck >> 1), pal, contrast: 30 });
  const labels = smooth2x(L, w, h, K);
  const counts = new Float64Array(K);
  for (let p = 0; p < labels.length; p++) counts[labels[p]]++;
  const rgb = Array.from({ length: K }, (_, k) => labToRgb(pal[k * 3], pal[k * 3 + 1], pal[k * 3 + 2]).map((v) => Math.round(v)) as [number, number, number]);
  return { labels, w: w * 2, h: h * 2, palette: rgb.map(rgbHex), rgb, shares: Array.from(counts, (c) => c / labels.length) };
}

export function snapColours(input: SnapInput, progress?: (step: string) => void): SnapResult {
  const { w, h } = input;
  if (input.flat) {
    const P = toLabPlanes(input.shapes ?? input.photo, w * h);
    const given = input.palette?.length ? paletteFromHex(input.palette) : null;
    return snapFlat(input, P, given && given.length >= 6 ? given : photoPalette(P, { seed: input.seed }));
  }
  const P = toLabPlanes(input.photo, w * h);
  const sigma = Math.max(w, h) / 40;
  const given = input.palette?.length ? paletteFromHex(input.palette) : null;
  let pal = given && given.length >= 3 ? given : photoPalette(P, { seed: input.seed });
  if (given && given.length >= 6) {
    // A colour the reader named that the picture hardly has (under 0.4 %) would only collect edge pixels: drop it.
    const K0 = pal.length / 3;
    const keep = commonColours(nearestLabels(P, pal, K0), K0, 0.004);
    if (keep.length < K0) {
      const sub = new Float64Array(keep.length * 3);
      keep.forEach((k, j) => sub.set(pal.subarray(k * 3, k * 3 + 3), j * 3));
      pal = sub;
    }
  }
  const pc = unshade(P, w, h, pal, sigma, 4);
  pal = pc.pal;
  let K = pal.length / 3;
  let L: Uint8Array;
  // Where each pixel's colour is read from: the redraw (shading taken out the same way), or inside the mask the photo.
  let src: { lab: LabPlanes; L: Float32Array } = { lab: P, L: pc.L };
  if (input.shapes && input.shapes !== input.photo) {
    const A = toLabPlanes(input.shapes, w * h);
    const ac = unshade(A, w, h, pal, sigma, 2);
    src = { lab: A, L: ac.L };
  }
  L = nearestLabels(src.lab, pal, K, src.L);
  progress?.("mask");
  let M: Uint8Array | null = null;
  if (input.mask && src.lab !== P) {
    let any = false;
    const m = new Uint8Array(w * h);
    for (let p = 0; p < m.length; p++) if (input.mask[p]) (m[p] = 1), (any = true);
    if (any) {
      const pad = input.maskPad ?? Math.max(15, Math.round(Math.max(w, h) * 0.0125));
      M = dilateSquare(m, w, h, pad);
      fillMasked(L, nearestLabels(P, pal, K, pc.L), M, w, h, K);
    }
  }
  const thin = dropThin(L, w, h, pal);
  L = thin.L;
  pal = thin.pal;
  K = pal.length / 3;
  // Not in snap2.py: with the shading gone, a shadow tone k-means kept apart can sit right next to its colour
  // (snap2.py itself gave the shards photo 2 or 3 colours run to run, and kept the jd photo's fold shadow as a colour).
  // Of two colours closer than the merge distance the darker goes, and its pixels go to their nearest kept colour.
  {
    // Colours a reader named as distinct are kept apart unless nearly the same.
    const keep = keepDistinct(pal, given ? 6 : MERGE);
    if (keep.length < K) {
      const sub = new Float64Array(keep.length * 3);
      keep.forEach((k, j) => sub.set(pal.subarray(k * 3, k * 3 + 3), j * 3));
      const map = new Int16Array(K).fill(-1);
      keep.forEach((k, j) => (map[k] = j));
      const kk = keep.length;
      for (let p = 0; p < L.length; p++) {
        const m = map[L[p]];
        if (m >= 0) {
          L[p] = m;
          continue;
        }
        const fromPhoto = M ? M[p] === 1 : false;
        const lab = fromPhoto ? P : src.lab;
        const l = fromPhoto ? pc.L[p] : src.L[p];
        let bi = 0;
        let bd = Infinity;
        for (let j = 0; j < kk; j++) {
          const d = wd2(l, lab.a[p], lab.b[p], sub, j);
          if (d < bd) [bd, bi] = [d, j];
        }
        L[p] = bi;
      }
      pal = sub;
      K = kk;
    }
  }
  // Shapes the redraw invented: small regions the photo doesn't have go back to what the photo shows.
  if (src.lab !== P) dropInvented(L, nearestLabels(P, pal, K, pc.L), w, h, K);
  despeck(L, w, h, K, Math.floor(w * h * 0.0003));
  const labels = smooth2x(L, w, h, K);
  const counts = new Float64Array(K);
  for (let p = 0; p < labels.length; p++) counts[labels[p]]++;
  const rgb = Array.from({ length: K }, (_, k) => labToRgb(pal[k * 3], pal[k * 3 + 1], pal[k * 3 + 2]).map((v) => Math.round(v)) as [number, number, number]);
  return { labels, w: w * 2, h: h * 2, palette: rgb.map(rgbHex), rgb, shares: Array.from(counts, (c) => c / labels.length) };
}
