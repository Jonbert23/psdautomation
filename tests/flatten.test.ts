// "Flatten shading" for Generate › From a photo: palette clustering, nearest mapping, the speckle filter, k chosen
// by merging, and the prepared crop size.
import { describe, expect, it } from "vitest";
import {
  choosePalette,
  despeckle,
  dominantColor,
  extractCanvasSize,
  flattenImage,
  kmeans,
  mapToPalette,
  mergePalette,
  rgbToLab,
  samplePixels,
  toHex,
  type PaletteColor,
} from "../shared/flatten";

/** A w × h RGBA picture from a colour function. */
function picture(w: number, h: number, at: (x: number, y: number) => [number, number, number]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [r, g, b] = at(x, y);
      const i = (y * w + x) * 4;
      out[i] = r;
      out[i + 1] = g;
      out[i + 2] = b;
      out[i + 3] = 255;
    }
  return out;
}
const shade = ([r, g, b]: number[], k: number): [number, number, number] => [r * k, g * k, b * k].map((v) => Math.max(0, Math.min(255, Math.round(v)))) as [number, number, number];
const NAVY = [30, 58, 138];
const GOLD = [242, 179, 61];
const distinct = (rgba: Uint8ClampedArray) => {
  const s = new Set<string>();
  for (let i = 0; i < rgba.length; i += 4) s.add(`${rgba[i]},${rgba[i + 1]},${rgba[i + 2]}`);
  return s.size;
};

describe("palette", () => {
  it("turns sRGB into Lab", () => {
    expect(rgbToLab(255, 255, 255)[0]).toBeCloseTo(100, 0);
    expect(rgbToLab(0, 0, 0)[0]).toBeCloseTo(0, 5);
    expect(toHex([30, 58, 138])).toBe("#1e3a8a");
  });

  it("a two-colour panel with a soft shading gradient collapses to two colours", () => {
    const W = 160;
    const H = 120;
    // Navy left, gold right; light falls off from 1.15 to 0.8 across the picture, like a fold in the fabric.
    const rgba = picture(W, H, (x, y) => shade(x < W / 2 ? NAVY : GOLD, 1.15 - (0.35 * (x + y)) / (W + H)));
    expect(distinct(rgba)).toBeGreaterThan(50);
    const palette = choosePalette(rgba);
    expect(palette).toHaveLength(2);
    const f = flattenImage(rgba, W, H);
    expect(distinct(f.rgba)).toBe(2);
    // Each half is a single colour.
    const at = (x: number, y: number) => Array.from(f.rgba.slice((y * W + x) * 4, (y * W + x) * 4 + 3)).join();
    expect(at(2, 2)).toBe(at(70, 110));
    expect(at(90, 2)).toBe(at(158, 110));
    expect(at(2, 2)).not.toBe(at(158, 110));
  });

  it("picks k by itself: clearly different colours stay apart (up to 10)", () => {
    const colours = [
      [255, 255, 255],
      [0, 0, 0],
      [200, 30, 30],
      [30, 160, 60],
      [30, 60, 200],
      [240, 200, 40],
    ];
    const rgba = picture(120, 60, (x) => colours[Math.floor(x / 20)] as [number, number, number]);
    expect(choosePalette(rgba)).toHaveLength(6);
    // One flat colour gives one.
    expect(choosePalette(picture(20, 20, () => [10, 20, 30]))).toHaveLength(1);
  });

  it("merges the closest clusters first and keeps the bigger one's weight", () => {
    // Coloured (a = 30), so lightness counts half.
    const c = (l: number, n: number): PaletteColor => ({ lab: [l, 30, 0], rgb: [l, l, l], count: n });
    const merged = mergePalette([c(50, 30), c(55, 10), c(90, 5)], 14);
    expect(merged).toHaveLength(2);
    expect(merged[0].count).toBe(40);
    expect(merged[0].lab[0]).toBeCloseTo(51.25, 5);
    // Lightness counts half: 40 L apart is 20 in the merge distance.
    expect(mergePalette([c(30, 1), c(70, 1)], 14)).toHaveLength(2);
    expect(mergePalette([c(30, 1), c(50, 1)], 14)).toHaveLength(1);
    // Two greys 20 L apart (white lettering on a light grey wall) stay apart.
    const g = (l: number): PaletteColor => ({ lab: [l, 0, 0], rgb: [l, l, l], count: 1 });
    expect(mergePalette([g(100), g(80)], 14)).toHaveLength(2);
    expect(mergePalette([g(100), g(88)], 14)).toHaveLength(1);
  });

  it("k-means is repeatable and samples only opaque pixels", () => {
    const rgba = picture(40, 40, (x) => (x < 20 ? [255, 0, 0] : [0, 0, 255]));
    for (let i = 3; i < 40 * 4; i += 4) rgba[i] = 0; // first row see-through
    const s = samplePixels(rgba, 10_000);
    expect(s.n).toBe(40 * 39);
    const a = kmeans(s.lab, s.rgb, s.n, 4);
    const b = kmeans(s.lab, s.rgb, s.n, 4);
    expect(a).toEqual(b);
    expect(a.reduce((t, c) => t + c.count, 0)).toBe(s.n);
  });

  it("maps every pixel to its nearest palette colour", () => {
    const palette = mergePalette(choosePalette(picture(10, 10, (x) => (x < 5 ? [0, 0, 0] : [255, 255, 255]))));
    const idx = mapToPalette(picture(3, 1, (x) => ([[20, 20, 20], [240, 240, 240], [100, 100, 100]] as const)[x] as unknown as [number, number, number]), palette);
    const black = palette.findIndex((p) => p.rgb[0] < 128);
    expect(idx[0]).toBe(black);
    expect(idx[1]).toBe(1 - black);
    expect(idx[2]).toBe(black);
  });

  it("reads the main colour without changing the picture", () => {
    const rgba = picture(30, 30, (x, y) => (x < 25 ? shade(NAVY, 0.9 + (y % 5) * 0.04) : [255, 255, 255]));
    const hex = dominantColor(rgba);
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    expect(b).toBeGreaterThan(r + 60);
    expect(g).toBeLessThan(90);
  });
});

describe("speckle filter", () => {
  const W = 40;
  const H = 40;
  it("removes lone specks and pairs", () => {
    const idx = new Uint8Array(W * H);
    idx[10 * W + 10] = 1;
    idx[20 * W + 20] = 1;
    idx[20 * W + 21] = 1;
    expect([...despeckle(idx, W, H, 2)].filter((v) => v === 1)).toHaveLength(0);
  });

  it("keeps 1 px and 2 px strokes (thin white text) — straight and diagonal", () => {
    const idx = new Uint8Array(W * H);
    for (let x = 5; x < 35; x++) idx[8 * W + x] = 1; // 1 px horizontal
    for (let y = 12; y < 36; y++) idx[y * W + 6] = 1; // 1 px vertical
    for (let i = 0; i < 20; i++) idx[(15 + i) * W + 12 + i] = 1; // 1 px diagonal
    for (let y = 14; y < 36; y++) {
      idx[y * W + 36] = 1; // 2 px vertical
      idx[y * W + 37] = 1;
    }
    let out: Uint8Array = idx;
    for (let i = 0; i < 2; i++) out = despeckle(out, W, H, 2);
    const before = idx.reduce((t, v) => t + v, 0);
    const after = out.reduce((t, v) => t + v, 0);
    // Only a stroke's very ends may wear down (at most 1 px per end per pass).
    expect(after).toBeGreaterThanOrEqual(before - 4 * 2 * 2);
    for (let x = 8; x < 32; x++) expect(out[8 * W + x]).toBe(1);
    for (let i = 3; i < 17; i++) expect(out[(15 + i) * W + 12 + i]).toBe(1);
    for (let y = 16; y < 34; y++) expect(out[y * W + 36] + out[y * W + 37]).toBe(2);
  });

  it("flattening keeps thin white strokes on a shaded panel", () => {
    const rgba = picture(W, H, (x, y) => (y === 20 || x === 30 || (y >= 10 && y <= 11) ? [255, 255, 255] : shade(NAVY, 0.85 + ((x * 7 + y * 3) % 11) / 40)));
    const f = flattenImage(rgba, W, H);
    expect(f.palette.length).toBe(2);
    const white = (x: number, y: number) => f.rgba[(y * W + x) * 4] > 200;
    for (let x = 2; x < 38; x++) {
      expect(white(x, 20)).toBe(true);
      expect(white(x, 10) && white(x, 11)).toBe(true);
    }
    for (let y = 2; y < 38; y++) expect(white(30, y)).toBe(true);
    expect(white(5, 5)).toBe(false);
  });

  it("is fast enough for a 1600 px crop", () => {
    const w = 1280;
    const h = 1600;
    const rgba = picture(w, h, (x, y) => shade(x % 300 < 150 ? NAVY : GOLD, 0.8 + ((x + y) % 200) / 500));
    const t = performance.now();
    flattenImage(rgba, w, h);
    expect(performance.now() - t).toBeLessThan(3000);
  });
});

describe("prepared crop size", () => {
  it("enlarges a small crop so the long side is 1600", () => {
    expect(extractCanvasSize(400, 500)).toMatchObject({ width: 1280, height: 1600, dx: 0, dy: 0 });
    expect(extractCanvasSize(3200, 2400)).toMatchObject({ width: 1600, height: 1200 });
  });
  it("never goes under 512 on the short side, nor over 2048 on the long side", () => {
    const r = extractCanvasSize(100, 1000);
    expect(Math.min(r.width, r.height)).toBeGreaterThanOrEqual(512);
    expect(r.height).toBeLessThanOrEqual(2048);
    expect(r.dx).toBeGreaterThan(0);
    expect(extractCanvasSize(300, 1200)).toMatchObject({ dw: 512, dh: 2048 });
  });
});
