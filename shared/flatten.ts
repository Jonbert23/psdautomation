/**
 * "Flatten shading" for Generate › From a photo: a garment photo's crop reduced to its main flat colours before it
 * is traced, so folds, shadows and highlights don't become hundreds of extra vector shapes. Pure maths on RGBA
 * arrays (no DOM), so it runs in a worker and is unit-tested.
 *
 *  1. choosePalette: k-means in Lab on a downsampled sample (k = 10), then clusters closer than a ΔE-ish threshold
 *     are merged, so k ends up between 1 and 10 by itself. Lightness counts for less than colour, because shading
 *     changes lightness far more than hue.
 *  2. mapToPalette: every pixel to its nearest palette colour, through a 32 768-entry lookup table (5 bits a channel).
 *  3. despeckle: a 3×3 majority filter that only replaces pixels with fewer than 3 same-colour pixels in their
 *     window, so specks go but 1–2 px lines (text strokes, pinstripes) stay.
 */

export type Rgb = [number, number, number];
export type Lab = [number, number, number];

export interface PaletteColor {
  rgb: Rgb;
  lab: Lab;
  /** How many sampled pixels it stands for (after merging). */
  count: number;
}

/** The longest side a crop is prepared at before tracing. */
export const EXTRACT_SIDE = 1600;
/** Shortest side it may have (256 is the floor; 512 keeps detail). */
export const EXTRACT_MIN_SIDE = 512;
/** Hard cap on the longest side, for very thin crops. */
export const EXTRACT_MAX_SIDE = 2048;
/** Most colours a flattened crop keeps. */
export const MAX_FLAT_COLORS = 16;
/** Clusters closer than this (weighted Lab distance) become one colour. */
export const MERGE_DISTANCE = 14;
/** Shading moves lightness a lot: count it at this weight against a and b. */
export const L_WEIGHT = 0.5;

/* ───────── colour maths ───────── */

const srgbToLinear = (c: number) => {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
};
const labF = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);

/** sRGB (0–255) to CIE Lab (D65). */
export function rgbToLab(r: number, g: number, b: number): Lab {
  const R = srgbToLinear(r);
  const G = srgbToLinear(g);
  const B = srgbToLinear(b);
  const x = (R * 0.4124 + G * 0.3576 + B * 0.1805) / 0.95047;
  const y = R * 0.2126 + G * 0.7152 + B * 0.0722;
  const z = (R * 0.0193 + G * 0.1192 + B * 0.9505) / 1.08883;
  const fx = labF(x);
  const fy = labF(y);
  const fz = labF(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

/** Near-greys (white, grey, black) are told apart by lightness alone: it counts for more between two of them. */
export const NEUTRAL_L_WEIGHT = 0.75;
const NEUTRAL_CHROMA = 12;

/**
 * Squared distance in Lab with lightness down-weighted (shading-tolerant), except between two near-neutral
 * colours, where lightness is all that separates white lettering from a light grey background.
 */
export function labDist2(a: Lab | Float32Array | number[], b: Lab | Float32Array | number[]): number {
  const neutral = Math.hypot(a[1], a[2]) < NEUTRAL_CHROMA && Math.hypot(b[1], b[2]) < NEUTRAL_CHROMA;
  const dl = (a[0] - b[0]) * (neutral ? NEUTRAL_L_WEIGHT : L_WEIGHT);
  const da = a[1] - b[1];
  const db = a[2] - b[2];
  return dl * dl + da * da + db * db;
}

export function toHex([r, g, b]: Rgb): string {
  const h = (v: number) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`;
}

/* ───────── sizes ───────── */

/**
 * Canvas size for preparing a crop of sw × sh: enlarged or shrunk so the longest side is `side` (1600), never
 * below 512 on the short side and never above 2048 on the long side. A very thin crop that can't meet both is
 * centred on padding.
 */
export function extractCanvasSize(sw: number, sh: number, side = EXTRACT_SIDE) {
  const long = Math.max(sw, sh, 1);
  const short = Math.max(1, Math.min(sw, sh));
  let k = side / long;
  if (short * k < EXTRACT_MIN_SIDE) k = Math.min(EXTRACT_MIN_SIDE / short, EXTRACT_MAX_SIDE / long);
  const dw = Math.max(1, Math.round(sw * k));
  const dh = Math.max(1, Math.round(sh * k));
  const width = Math.max(dw, EXTRACT_MIN_SIDE);
  const height = Math.max(dh, EXTRACT_MIN_SIDE);
  return { width, height, dx: Math.round((width - dw) / 2), dy: Math.round((height - dh) / 2), dw, dh };
}

/* ───────── palette ───────── */

/** A small deterministic random source (so results and tests don't change run to run). */
function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** Up to `max` opaque pixels of an RGBA picture, evenly spread, as Lab (and their RGB). */
export function samplePixels(rgba: Uint8ClampedArray | Uint8Array, max = 40_000): { lab: Float32Array; rgb: Uint8Array; n: number } {
  const total = rgba.length >> 2;
  const step = Math.max(1, Math.floor(total / max));
  const n0 = Math.ceil(total / step);
  const lab = new Float32Array(n0 * 3);
  const rgb = new Uint8Array(n0 * 3);
  let n = 0;
  for (let p = 0; p < total; p += step) {
    const i = p << 2;
    if (rgba[i + 3] < 128) continue;
    const L = rgbToLab(rgba[i], rgba[i + 1], rgba[i + 2]);
    lab[n * 3] = L[0];
    lab[n * 3 + 1] = L[1];
    lab[n * 3 + 2] = L[2];
    rgb[n * 3] = rgba[i];
    rgb[n * 3 + 1] = rgba[i + 1];
    rgb[n * 3 + 2] = rgba[i + 2];
    n++;
  }
  return { lab: lab.subarray(0, n * 3), rgb: rgb.subarray(0, n * 3), n };
}

/** k-means on Lab samples (k-means++ start, fixed seed). Returns centres with their RGB means and sizes. */
export function kmeans(lab: Float32Array, rgb: Uint8Array, n: number, k: number, iterations = 12): PaletteColor[] {
  if (!n) return [];
  k = Math.max(1, Math.min(k, n));
  const rand = rng(n * 31 + k);
  const centres = new Float32Array(k * 3);
  const pick = (c: number, p: number) => {
    centres[c * 3] = lab[p * 3];
    centres[c * 3 + 1] = lab[p * 3 + 1];
    centres[c * 3 + 2] = lab[p * 3 + 2];
  };
  pick(0, Math.floor(rand() * n));
  const d2 = new Float64Array(n).fill(Infinity);
  for (let c = 1; c < k; c++) {
    let sum = 0;
    for (let p = 0; p < n; p++) {
      const d = labDist2([lab[p * 3], lab[p * 3 + 1], lab[p * 3 + 2]], [centres[(c - 1) * 3], centres[(c - 1) * 3 + 1], centres[(c - 1) * 3 + 2]]);
      if (d < d2[p]) d2[p] = d;
      sum += d2[p];
    }
    if (sum === 0) {
      k = c;
      break;
    }
    // Alternate k-means++ picks with the farthest sample, so a small but distinct colour (a crest's blue, a logo's
    // red) gets a centre of its own instead of being swallowed by the shades of the main colour.
    let chosen = n - 1;
    if (c % 2 === 1) {
      let far = -1;
      for (let p = 0; p < n; p++) if (d2[p] > far) [far, chosen] = [d2[p], p];
    } else {
      let r = rand() * sum;
      for (let p = 0; p < n; p++) {
        r -= d2[p];
        if (r <= 0) {
          chosen = p;
          break;
        }
      }
    }
    pick(c, chosen);
  }
  const assign = new Int32Array(n);
  const acc = new Float64Array(k * 7);
  for (let it = 0; it < iterations; it++) {
    acc.fill(0);
    let moved = 0;
    for (let p = 0; p < n; p++) {
      const l0 = lab[p * 3];
      const a0 = lab[p * 3 + 1];
      const b0 = lab[p * 3 + 2];
      let best = 0;
      let bestD = Infinity;
      for (let c = 0; c < k; c++) {
        const dl = (l0 - centres[c * 3]) * L_WEIGHT;
        const da = a0 - centres[c * 3 + 1];
        const db = b0 - centres[c * 3 + 2];
        const d = dl * dl + da * da + db * db;
        if (d < bestD) {
          bestD = d;
          best = c;
        }
      }
      if (assign[p] !== best) moved++;
      assign[p] = best;
      const o = best * 7;
      acc[o] += l0;
      acc[o + 1] += a0;
      acc[o + 2] += b0;
      acc[o + 3] += rgb[p * 3];
      acc[o + 4] += rgb[p * 3 + 1];
      acc[o + 5] += rgb[p * 3 + 2];
      acc[o + 6] += 1;
    }
    for (let c = 0; c < k; c++) {
      const cnt = acc[c * 7 + 6];
      if (!cnt) continue;
      centres[c * 3] = acc[c * 7] / cnt;
      centres[c * 3 + 1] = acc[c * 7 + 1] / cnt;
      centres[c * 3 + 2] = acc[c * 7 + 2] / cnt;
    }
    if (it > 0 && moved === 0) break;
  }
  const out: PaletteColor[] = [];
  for (let c = 0; c < k; c++) {
    const cnt = acc[c * 7 + 6];
    if (!cnt) continue;
    out.push({
      lab: [centres[c * 3], centres[c * 3 + 1], centres[c * 3 + 2]],
      rgb: [Math.round(acc[c * 7 + 3] / cnt), Math.round(acc[c * 7 + 4] / cnt), Math.round(acc[c * 7 + 5] / cnt)],
      count: cnt,
    });
  }
  return out;
}

/**
 * Merges the two closest colours (weighted by size) while any pair is closer than `distance`, so a shaded panel
 * becomes one colour. The result is sorted most used first.
 */
export function mergePalette(colors: PaletteColor[], distance = MERGE_DISTANCE): PaletteColor[] {
  const list = colors.map((c) => ({ ...c, lab: [...c.lab] as Lab, rgb: [...c.rgb] as Rgb }));
  const limit = distance * distance;
  for (;;) {
    let bi = -1;
    let bj = -1;
    let bd = Infinity;
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const d = labDist2(list[i].lab, list[j].lab);
        if (d < bd) {
          bd = d;
          bi = i;
          bj = j;
        }
      }
    if (bi < 0 || bd >= limit) break;
    const a = list[bi];
    const b = list[bj];
    const t = a.count + b.count;
    const mix = (x: number, y: number) => (x * a.count + y * b.count) / t;
    list[bi] = {
      lab: [mix(a.lab[0], b.lab[0]), mix(a.lab[1], b.lab[1]), mix(a.lab[2], b.lab[2])],
      rgb: [Math.round(mix(a.rgb[0], b.rgb[0])), Math.round(mix(a.rgb[1], b.rgb[1])), Math.round(mix(a.rgb[2], b.rgb[2]))],
      count: t,
    };
    list.splice(bj, 1);
  }
  return list.sort((x, y) => y.count - x.count);
}

/** The picture's main flat colours: k-means with k = 10 on a sample, then near colours merged (1–10 colours). */
export function choosePalette(rgba: Uint8ClampedArray | Uint8Array, opts: { maxColors?: number; distance?: number; sample?: number } = {}): PaletteColor[] {
  const { lab, rgb, n } = samplePixels(rgba, opts.sample ?? 40_000);
  return mergePalette(kmeans(lab, rgb, n, opts.maxColors ?? MAX_FLAT_COLORS), opts.distance ?? MERGE_DISTANCE);
}

/* ───────── mapping and clean-up ───────── */

/** For every 5-bit-per-channel RGB cell, the index of the nearest palette colour. */
export function paletteLookup(palette: PaletteColor[]): Uint8Array {
  const lut = new Uint8Array(32768);
  for (let r = 0; r < 32; r++)
    for (let g = 0; g < 32; g++)
      for (let b = 0; b < 32; b++) {
        const lab = rgbToLab(r * 8 + 4, g * 8 + 4, b * 8 + 4);
        let best = 0;
        let bestD = Infinity;
        for (let c = 0; c < palette.length; c++) {
          const d = labDist2(lab, palette[c].lab);
          if (d < bestD) {
            bestD = d;
            best = c;
          }
        }
        lut[(r << 10) | (g << 5) | b] = best;
      }
  return lut;
}

/** Every pixel's nearest palette index (transparent pixels count as the most used colour). */
export function mapToPalette(rgba: Uint8ClampedArray | Uint8Array, palette: PaletteColor[], lut = paletteLookup(palette)): Uint8Array {
  const n = rgba.length >> 2;
  const out = new Uint8Array(n);
  for (let p = 0, i = 0; p < n; p++, i += 4) {
    out[p] = rgba[i + 3] < 128 ? 0 : lut[((rgba[i] >> 3) << 10) | ((rgba[i + 1] >> 3) << 5) | (rgba[i + 2] >> 3)];
  }
  return out;
}

/**
 * One 3×3 majority pass: a pixel with fewer than `keep` same-colour pixels in its window (itself included) takes
 * the window's most common colour. With keep = 3 a lone pixel or a pair goes, but a 1 px line (itself plus two
 * neighbours along it) stays.
 */
export function despeckle(idx: Uint8Array, w: number, h: number, k: number, keep = 3): Uint8Array {
  const out = new Uint8Array(idx);
  const counts = new Uint16Array(Math.max(1, k));
  for (let y = 0; y < h; y++) {
    const y0 = y > 0 ? y - 1 : 0;
    const y1 = y < h - 1 ? y + 1 : h - 1;
    for (let x = 0; x < w; x++) {
      const me = idx[y * w + x];
      const x0 = x > 0 ? x - 1 : 0;
      const x1 = x < w - 1 ? x + 1 : w - 1;
      let same = 0;
      for (let yy = y0; yy <= y1; yy++) for (let xx = x0; xx <= x1; xx++) if (idx[yy * w + xx] === me) same++;
      if (same >= keep) continue;
      counts.fill(0);
      let best = me;
      let bestN = 0;
      for (let yy = y0; yy <= y1; yy++)
        for (let xx = x0; xx <= x1; xx++) {
          const v = idx[yy * w + xx];
          const c = ++counts[v];
          if (c > bestN) {
            bestN = c;
            best = v;
          }
        }
      out[y * w + x] = best;
    }
  }
  return out;
}

/** Palette indices back to opaque RGBA. */
export function paint(idx: Uint8Array, palette: PaletteColor[], out = new Uint8ClampedArray(idx.length * 4)): Uint8ClampedArray {
  for (let p = 0, i = 0; p < idx.length; p++, i += 4) {
    const c = palette[idx[p]]?.rgb ?? [255, 255, 255];
    out[i] = c[0];
    out[i + 1] = c[1];
    out[i + 2] = c[2];
    out[i + 3] = 255;
  }
  return out;
}

export interface Flattened {
  rgba: Uint8ClampedArray;
  palette: PaletteColor[];
  /** The most used colour after mapping, as #rrggbb. */
  dominant: string;
}

/** The whole "Flatten shading" step on one picture. */
export function flattenImage(rgba: Uint8ClampedArray | Uint8Array, w: number, h: number, opts: { maxColors?: number; distance?: number; passes?: number } = {}): Flattened {
  const palette = choosePalette(rgba, opts);
  if (!palette.length) return { rgba: new Uint8ClampedArray(rgba), palette, dominant: "#ffffff" };
  let idx = mapToPalette(rgba, palette);
  for (let i = 0; i < (opts.passes ?? 2); i++) idx = despeckle(idx, w, h, palette.length);
  const counts = new Float64Array(palette.length);
  for (let p = 0; p < idx.length; p++) counts[idx[p]]++;
  let top = 0;
  for (let c = 1; c < counts.length; c++) if (counts[c] > counts[top]) top = c;
  return { rgba: paint(idx, palette), palette, dominant: toHex(palette[top].rgb) };
}

/** A picture's main colours, most used first, each with its share of the sampled pixels. */
export function mainColours(rgba: Uint8ClampedArray | Uint8Array, sample = 20_000): { hex: string; share: number }[] {
  const p = choosePalette(rgba, { sample });
  const total = p.reduce((s, c) => s + c.count, 0) || 1;
  return p.map((c) => ({ hex: toHex(c.rgb), share: c.count / total }));
}

/** The most used colour of a picture without changing it (for "Flatten shading" off). */
export function dominantColor(rgba: Uint8ClampedArray | Uint8Array): string {
  const p = choosePalette(rgba, { sample: 20_000 });
  return p.length ? toHex(p[0].rgb) : "#ffffff";
}
