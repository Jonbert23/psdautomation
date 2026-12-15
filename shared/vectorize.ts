import ImageTracer from "imagetracerjs";

/**
 * Turns a logo or artwork image into flat colour shapes ("vector"), one group per colour,
 * so each colour can be changed and the art stays sharp at any print size.
 * Runs anywhere (editor worker, tests); the caller supplies RGBA pixels.
 */

export interface PixelData {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

export type VectorDetail = "low" | "medium" | "high";

export interface VectorizeOptions {
  /** How many colours to keep (2–16), or "auto" to count the picture's real colours. */
  colors: number | "auto";
  detail: VectorDetail;
  /**
   * The colour that frames the picture (e.g. the white around a JPG logo):
   * keep it, remove it where it touches the edges, or remove it everywhere
   * (also inside letters like O and A, and in gaps between shapes).
   */
  background: VectorBackground;
  /** How hard to clean up specks and noise from low-quality pictures. */
  cleanup: VectorCleanup;
  /** Spots the user clicked to erase (0–1 across and down): each removes the whole patch of colour there. */
  erase?: { x: number; y: number }[];
}

export type VectorBackground = "keep" | "edges" | "all";
export type VectorCleanup = "light" | "normal" | "strong";

const CLEAR = 255;

/**
 * Majority filter on the colour map: a pixel takes the colour of most of its 3×3 neighbours when it
 * disagrees with them. Removes JPG noise and stray dots while keeping edges and corners in place.
 */
function majorityFilter(idx: Uint8Array, w: number, h: number) {
  const out = idx.slice();
  const votes = new Uint8Array(256);
  const seen: number[] = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const p = y * w + x;
      seen.length = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const k = idx[p + dy * w + dx];
          if (!votes[k]) seen.push(k);
          votes[k]++;
        }
      let best = idx[p];
      for (const k of seen) {
        if (votes[k] >= 5 && votes[k] > votes[best]) best = k;
        votes[k] = 0;
      }
      out[p] = best;
    }
  }
  idx.set(out);
}

/**
 * Speck clean-up: every patch of one colour smaller than `minArea` pixels (a white dot, a sliver of
 * JPG noise, a tiny hole) is filled with the colour that surrounds it most.
 */
function removeSpecks(idx: Uint8Array, w: number, h: number, minArea: number) {
  const seen = new Uint8Array(idx.length);
  const patch: number[] = [];
  const around = new Map<number, number>();
  for (let start = 0; start < idx.length; start++) {
    if (seen[start]) continue;
    const k = idx[start];
    patch.length = 0;
    around.clear();
    patch.push(start);
    seen[start] = 1;
    for (let i = 0; i < patch.length; i++) {
      const p = patch[i];
      const x = p % w;
      const visit = (q: number) => {
        const kq = idx[q];
        if (kq === k) {
          if (!seen[q]) {
            seen[q] = 1;
            patch.push(q);
          }
        } else around.set(kq, (around.get(kq) ?? 0) + 1);
      };
      if (x > 0) visit(p - 1);
      if (x < w - 1) visit(p + 1);
      if (p >= w) visit(p - w);
      if (p < w * (h - 1)) visit(p + w);
    }
    if (patch.length >= minArea || !around.size) continue;
    let fill = k;
    let most = 0;
    for (const [kq, n] of around) if (n > most) {
      most = n;
      fill = kq;
    }
    for (const p of patch) idx[p] = fill;
  }
}

export interface VectorGroup {
  color: string;
  d: string;
  /** The colour as traced, kept so "Reset colours" can bring it back. */
  original: string;
  /** Share of the picture this colour covers, 0–1 (biggest first). */
  share: number;
}

export interface VectorArt {
  vw: number;
  vh: number;
  groups: VectorGroup[];
  /** The colour found around the edges, if any (shown as the "background" choice). */
  background: string | null;
  /** How many colours the picture was traced with (what "Auto" found). */
  found: number;
}

/** Longest side the image is reduced to before tracing: more pixels = more detail, bigger files. */
export function traceSize(detail: VectorDetail): number {
  return detail === "low" ? 800 : detail === "medium" ? 1400 : 2200;
}

const hex = (r: number, g: number, b: number) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;

type RGB = [number, number, number];
const dist2 = (a: RGB, b: RGB) => (a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2;

/**
 * A colour that lies between two bigger colours (navy + white → pale blue) is the blurred edge where
 * they meet, not a real ink of its own.
 */
function isBlend(c: RGB, bigger: RGB[]): boolean {
  for (let i = 0; i < bigger.length; i++)
    for (let j = i + 1; j < bigger.length; j++) {
      const a = bigger[i];
      const b = bigger[j];
      const ab: RGB = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
      const len = ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2;
      if (!len) continue;
      const t = ((c[0] - a[0]) * ab[0] + (c[1] - a[1]) * ab[1] + (c[2] - a[2]) * ab[2]) / len;
      if (t < 0.12 || t > 0.88) continue;
      const p: RGB = [a[0] + ab[0] * t, a[1] + ab[1] * t, a[2] + ab[2] * t];
      if (dist2(p, c) < 28 * 28) return true;
    }
  return false;
}

/**
 * Picks the picture's main colours. Starts from the most common colour, then keeps adding the colour
 * that is most different from those already chosen (weighted a little by how much of it there is),
 * so a small yellow star is kept instead of being averaged away. Then refines with k-means.
 */
export function pickPalette(img: PixelData, count: number): RGB[] {
  const { data } = img;
  const buckets = new Map<number, { n: number; r: number; g: number; b: number }>();
  let opaque = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    opaque++;
    const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
    const b = buckets.get(key);
    if (b) {
      b.n++;
      b.r += data[i];
      b.g += data[i + 1];
      b.b += data[i + 2];
    } else buckets.set(key, { n: 1, r: data[i], g: data[i + 1], b: data[i + 2] });
  }
  if (!opaque) return [];
  // Ignore stray colours (blended edge pixels, JPG noise) when choosing; they still get mapped later.
  const minN = Math.max(2, opaque * 0.0005);
  const cand = [...buckets.values()].filter((b) => b.n >= minN).map((b) => ({ c: [b.r / b.n, b.g / b.n, b.b / b.n] as RGB, n: b.n }));
  if (!cand.length) cand.push(...[...buckets.values()].map((b) => ({ c: [b.r / b.n, b.g / b.n, b.b / b.n] as RGB, n: b.n })));
  cand.sort((a, b) => b.n - a.n);
  const centers: RGB[] = [cand[0].c];
  while (centers.length < count) {
    let best = -1;
    let bestScore = 0;
    for (let i = 0; i < cand.length; i++) {
      let m = Infinity;
      for (const c of centers) m = Math.min(m, dist2(cand[i].c, c));
      const score = Math.sqrt(m) * Math.pow(cand[i].n, 0.35);
      if (Math.sqrt(m) > 24 && score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    if (best < 0) break; // no colour left that is really different
    centers.push(cand[best].c);
  }
  for (let iter = 0; iter < 6; iter++) {
    const acc = centers.map(() => ({ n: 0, r: 0, g: 0, b: 0 }));
    for (const { c, n } of cand) {
      let k = 0;
      let d = Infinity;
      for (let j = 0; j < centers.length; j++) {
        const dj = dist2(c, centers[j]);
        if (dj < d) {
          d = dj;
          k = j;
        }
      }
      acc[k].n += n;
      acc[k].r += c[0] * n;
      acc[k].g += c[1] * n;
      acc[k].b += c[2] * n;
    }
    for (let j = 0; j < centers.length; j++) if (acc[j].n) centers[j] = [acc[j].r / acc[j].n, acc[j].g / acc[j].n, acc[j].b / acc[j].n];
  }
  return centers.map((c) => c.map((v) => Math.round(v)) as RGB);
}

/**
 * Counts the picture's real colours: groups similar shades together (JPG noise, light and dark
 * versions of one ink) and ignores blended edge pixels, so a 4-colour logo answers 4.
 */
export function countColors(img: PixelData): number {
  const { data } = img;
  const buckets = new Map<number, { n: number; c: RGB }>();
  let opaque = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    opaque++;
    const key = ((data[i] >> 3) << 10) | ((data[i + 1] >> 3) << 5) | (data[i + 2] >> 3);
    const b = buckets.get(key);
    if (b) {
      b.n++;
      b.c[0] += data[i];
      b.c[1] += data[i + 1];
      b.c[2] += data[i + 2];
    } else buckets.set(key, { n: 1, c: [data[i], data[i + 1], data[i + 2]] });
  }
  if (!opaque) return 2;
  const cand = [...buckets.values()].map((b) => ({ n: b.n, c: b.c.map((v) => v / b.n) as RGB })).sort((a, b) => b.n - a.n);
  const clusters: { n: number; c: RGB }[] = [];
  for (const { n, c } of cand) {
    let near: { n: number; c: RGB } | undefined;
    let nd = 48 * 48;
    for (const k of clusters) {
      const d = dist2(k.c, c);
      if (d < nd) {
        nd = d;
        near = k;
      }
    }
    if (near) {
      const t = near.n + n;
      near.c = near.c.map((v, i) => (v * near!.n + c[i] * n) / t) as RGB;
      near.n = t;
    } else clusters.push({ n, c: [...c] as RGB });
  }
  const kept: RGB[] = [];
  for (const k of clusters.filter((k) => k.n / opaque >= 0.005).sort((a, b) => b.n - a.n)) {
    // A blend is only a blend if it is small next to the colours it sits between.
    if (k.n / opaque < 0.06 && isBlend(k.c, kept)) continue;
    kept.push(k.c);
  }
  const real = kept.length;
  return Math.max(2, Math.min(16, real));
}

export function vectorize(img: PixelData, opts: VectorizeOptions): VectorArt {
  const want = opts.colors === "auto" ? countColors(img) : Math.max(2, Math.min(16, Math.round(opts.colors)));
  const { width: w, height: h, data } = img;
  const palette = pickPalette(img, want);
  // 1. Every pixel to its nearest palette colour (see-through pixels stay see-through).
  const idx = new Uint8Array(w * h);
  for (let p = 0, i = 0; p < idx.length; p++, i += 4) {
    if (data[i + 3] < 128 || !palette.length) {
      idx[p] = CLEAR;
      continue;
    }
    let best = 0;
    let bd = Infinity;
    for (let k = 0; k < palette.length; k++) {
      const c = palette[k];
      const d = (c[0] - data[i]) ** 2 + (c[1] - data[i + 1]) ** 2 + (c[2] - data[i + 2]) ** 2;
      if (d < bd) {
        bd = d;
        best = k;
      }
    }
    idx[p] = best;
  }

  // 1a. Smooth away noise before anything is measured.
  const passes = opts.cleanup === "strong" ? 2 : 1;
  for (let i = 0; i < passes; i++) majorityFilter(idx, w, h);

  // 1b. Fold away colours that are only thin blended edges (tiny share) or near-copies of another colour,
  //     so every colour the user sees is one that matters.
  {
    const n = new Array(palette.length).fill(0);
    let total = 0;
    for (const k of idx) if (k !== CLEAR) {
      n[k]++;
      total++;
    }
    const order = palette.map((_, k) => k).sort((a, b) => n[b] - n[a]);
    const keep: number[] = [];
    for (const k of order) {
      if (!n[k]) continue;
      const tiny = n[k] / (total || 1) < 0.003;
      const twin = keep.some((j) => dist2(palette[j], palette[k]) < 42 * 42);
      const blend = n[k] / (total || 1) < 0.06 && isBlend(palette[k], keep.map((j) => palette[j]));
      if (keep.length && (tiny || twin || blend)) continue;
      keep.push(k);
    }
    if (keep.length < palette.length) {
      const remap = palette.map((c, k) => {
        if (keep.includes(k)) return k;
        let best = keep[0];
        for (const j of keep) if (dist2(palette[j], c) < dist2(palette[best], c)) best = j;
        return best;
      });
      for (let p = 0; p < idx.length; p++) if (idx[p] !== CLEAR) idx[p] = remap[idx[p]];
    }
  }

  // 2. Background = the colour that frames the picture. Only the area connected to the edges is removed,
  //    so white lettering inside a logo on a white background is kept.
  const edge = new Array(palette.length).fill(0);
  let edgeN = 0;
  const edgeAt = (p: number) => {
    if (idx[p] !== CLEAR) {
      edge[idx[p]]++;
      edgeN++;
    }
  };
  for (let x = 0; x < w; x++) {
    edgeAt(x);
    edgeAt((h - 1) * w + x);
  }
  for (let y = 0; y < h; y++) {
    edgeAt(y * w);
    edgeAt(y * w + w - 1);
  }
  const bgIndex = edgeN ? edge.indexOf(Math.max(...edge)) : -1;
  const hasBackground = bgIndex >= 0 && edge[bgIndex] / edgeN > 0.6;
  if (opts.background !== "keep" && hasBackground) {
    // "Background-like" = that colour, or a pixel close to it in the picture (the light halo a JPG
    // leaves around shapes), so no pale rim is left behind.
    const bg = palette[bgIndex];
    const near = (p: number) => {
      if (idx[p] === bgIndex) return true;
      if (idx[p] === CLEAR) return false;
      const i = p * 4;
      return (data[i] - bg[0]) ** 2 + (data[i + 1] - bg[1]) ** 2 + (data[i + 2] - bg[2]) ** 2 < 56 * 56;
    };
    const stack: number[] = [];
    const take = (p: number) => {
      if (near(p)) {
        idx[p] = CLEAR;
        stack.push(p);
      }
    };
    if (opts.background === "all") {
      // Everywhere: also the background showing through letters and gaps inside the art.
      for (let p = 0; p < idx.length; p++) if (idx[p] === bgIndex) take(p);
    } else {
      for (let x = 0; x < w; x++) {
        take(x);
        take((h - 1) * w + x);
      }
      for (let y = 0; y < h; y++) {
        take(y * w);
        take(y * w + w - 1);
      }
    }
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w;
      if (x > 0) take(p - 1);
      if (x < w - 1) take(p + 1);
      if (p >= w) take(p - w);
      if (p < w * (h - 1)) take(p + w);
    }
  }

  // 2a. Patches the user clicked away (a white spot, the inside of an O).
  for (const pt of opts.erase ?? []) {
    const sx = Math.min(w - 1, Math.max(0, Math.floor(pt.x * w)));
    const sy = Math.min(h - 1, Math.max(0, Math.floor(pt.y * h)));
    const k = idx[sy * w + sx];
    if (k === CLEAR) continue;
    const stack = [sy * w + sx];
    idx[stack[0]] = CLEAR;
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
        if (q >= 0 && q < idx.length && idx[q] === k) {
          idx[q] = CLEAR;
          stack.push(q);
        }
      }
    }
  }

  // 2b. Specks: dots and slivers smaller than this are filled with what surrounds them.
  const speck = { light: 0.00004, normal: 0.00015, strong: 0.0005 }[opts.cleanup];
  removeSpecks(idx, w, h, Math.max(3, Math.round(w * h * speck)));

  // 3. Flat pixels in exactly the palette colours, traced as-is (no further colour guessing).
  const flat = new Uint8ClampedArray(w * h * 4);
  const counts = new Array(palette.length).fill(0);
  let shown = 0;
  for (let p = 0; p < idx.length; p++) {
    const k = idx[p];
    if (k === CLEAR) continue;
    const c = palette[k];
    flat[p * 4] = c[0];
    flat[p * 4 + 1] = c[1];
    flat[p * 4 + 2] = c[2];
    flat[p * 4 + 3] = 255;
    counts[k]++;
    shown++;
  }
  const pal = [...palette.map(([r, g, b]) => ({ r, g, b, a: 255 })), { r: 0, g: 0, b: 0, a: 0 }];
  const options = ImageTracer.checkoptions({
    pal,
    colorquantcycles: 1,
    mincolorratio: 0,
    pathomit: opts.detail === "low" ? 16 : opts.detail === "medium" ? 8 : 4,
    ltres: opts.detail === "high" ? 0.5 : 1,
    qtres: opts.detail === "high" ? 0.5 : 1,
    rightangleenhance: true,
    roundcoords: 1,
    blurradius: 0,
    layering: 0,
    scale: 1,
    linefilter: true,
  });
  const td = ImageTracer.imagedataToTracedata({ width: w, height: h, data: flat }, options);

  const groups: VectorGroup[] = [];
  for (let k = 0; k < palette.length; k++) {
    if (!counts[k]) continue;
    let d = "";
    for (let n = 0; n < td.layers[k].length; n++) {
      // Holes are listed again as their own outlines; they are already cut out of their parent path.
      if ((td.layers[k][n] as { isholepath?: boolean }).isholepath) continue;
      const m = /\sd="([^"]*)"/.exec(ImageTracer.svgpathstring(td, k, n, options));
      if (m) d += m[1];
    }
    d = d.trim();
    if (!d) continue;
    const color = hex(...palette[k]);
    groups.push({ color, original: color, d, share: counts[k] / (shown || 1) });
  }
  groups.sort((a, b) => b.share - a.share);
  return { vw: w, vh: h, groups, background: hasBackground ? hex(...palette[bgIndex]) : null, found: want };
}

/** Rough size of the traced art in the saved design, to warn before it gets heavy. */
export function vectorBytes(art: Pick<VectorArt, "groups">): number {
  return art.groups.reduce((n, g) => n + g.d.length, 0);
}
