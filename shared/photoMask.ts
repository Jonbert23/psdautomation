import type { CropRect } from "./crop";
import { colourName } from "./vectorImport/styleName";

/**
 * "From a photo" › Remove text & logos: the brush strokes the user paints over sponsor text, numbers and logos, and
 * the mask sent with the crop (white = erase, black = keep, the exact size of the picture sent). Pure, so it is
 * unit-tested; the PNG itself is made on a canvas by the caller.
 */

/** One brush stroke, in the photo's own pixels. */
export interface MaskStroke {
  points: [number, number][];
  /** Brush diameter in the photo's pixels. */
  size: number;
}

/** Strokes are grown by this share of the sent picture's longer side: tight masks left logo fragments in testing. */
export const MASK_PAD = 0.035;
/** Brush sizes offered, as a share of the crop's longer side. */
export const BRUSH_MIN = 0.01;
export const BRUSH_MAX = 0.12;
export const BRUSH_DEFAULT = 0.04;

/** Where the crop sits in the picture sent: the canvas size and the box the crop is drawn into. */
export interface SentGeometry {
  width: number;
  height: number;
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

/**
 * The mask for the picture sent: 1 where any stroke (grown by `pad` × the longer side) covers a pixel centre, else 0.
 * Strokes are mapped from photo pixels into the sent picture (crop box → dx, dy, dw, dh). No strokes: all 0.
 */
export function strokeMask(strokes: MaskStroke[], crop: CropRect, g: SentGeometry, pad = MASK_PAD): Uint8Array {
  const { width: W, height: H } = g;
  const out = new Uint8Array(W * H);
  if (!strokes.length) return out;
  const kx = g.dw / crop.w;
  const ky = g.dh / crop.h;
  const k = (kx + ky) / 2;
  const grow = pad * Math.max(W, H);
  const map = ([x, y]: [number, number]): [number, number] => [(x - crop.x) * kx + g.dx, (y - crop.y) * ky + g.dy];
  for (const s of strokes) {
    if (!s.points.length) continue;
    const r = (s.size * k) / 2 + grow;
    const pts = s.points.map(map);
    const segs = pts.length === 1 ? [[pts[0], pts[0]]] : pts.slice(1).map((p, i) => [pts[i], p]);
    for (const [a, b] of segs) disc(out, W, H, a, b, r);
  }
  return out;
}

/** Marks every pixel whose centre is within r of the segment a–b (a round-capped thick line). */
function disc(out: Uint8Array, W: number, H: number, a: [number, number], b: [number, number], r: number) {
  const x0 = Math.max(0, Math.floor(Math.min(a[0], b[0]) - r));
  const x1 = Math.min(W - 1, Math.ceil(Math.max(a[0], b[0]) + r));
  const y0 = Math.max(0, Math.floor(Math.min(a[1], b[1]) - r));
  const y1 = Math.min(H - 1, Math.ceil(Math.max(a[1], b[1]) + r));
  if (x0 > x1 || y0 > y1) return;
  const vx = b[0] - a[0];
  const vy = b[1] - a[1];
  const len2 = vx * vx + vy * vy;
  const r2 = r * r;
  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5;
    for (let x = x0; x <= x1; x++) {
      const px = x + 0.5;
      let t = len2 ? ((px - a[0]) * vx + (py - a[1]) * vy) / len2 : 0;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const dx = px - (a[0] + vx * t);
      const dy = py - (a[1] + vy * t);
      if (dx * dx + dy * dy <= r2) out[y * W + x] = 1;
    }
  }
}

/** The mask as RGBA for a canvas: pure white (255) where erased, pure black (0) elsewhere, fully opaque. */
export function maskRgba(mask: Uint8Array): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(mask.length * 4);
  for (let p = 0, i = 0; p < mask.length; p++, i += 4) {
    const v = mask[p] ? 255 : 0;
    out[i] = v;
    out[i + 1] = v;
    out[i + 2] = v;
    out[i + 3] = 255;
  }
  return out;
}

/** What the server accepts as colour words. */
export const COLOUR_WORDS = /^[A-Za-z ,'-]{0,120}$/;

/**
 * The crop's main colours in words for the redraw prompt, most used first: "teal and white", "navy, white and gold".
 * Colours under `minShare` are left out, names are not repeated, 2–4 names when there are that many.
 */
export function colourWords(colours: { hex: string; share: number }[], minShare = 0.03): string {
  const names: string[] = [];
  const sorted = [...colours].filter((c) => /^#[0-9a-f]{6}$/i.test(c.hex)).sort((a, b) => b.share - a.share);
  for (const c of sorted) {
    if (names.length >= 4) break;
    if (c.share < minShare && names.length >= 2) break;
    const n = colourName(c.hex).toLowerCase();
    if (!names.includes(n)) names.push(n);
  }
  const words = names.length <= 1 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names[names.length - 1]}`;
  return COLOUR_WORDS.test(words) ? words : words.replace(/[^A-Za-z ,'-]/g, "").slice(0, 120);
}

const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const v = new DataView(out.buffer);
  v.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  v.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}

async function zlib(raw: Uint8Array): Promise<Uint8Array> {
  const stream = new Blob([raw as BlobPart]).stream().pipeThrough(new CompressionStream("deflate"));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/**
 * The mask as a true 8-bit grayscale PNG (colour type 0): white (255) where erased, black (0) elsewhere.
 * Image APIs reject RGB/RGBA masks, and a canvas always saves RGBA, so we write the PNG ourselves.
 */
export async function maskGrayPng(mask: Uint8Array, width: number, height: number): Promise<Uint8Array> {
  const raw = new Uint8Array((width + 1) * height);
  for (let y = 0; y < height; y++) {
    const row = y * (width + 1); // filter byte 0 (None), then the row
    for (let x = 0; x < width; x++) raw[row + 1 + x] = mask[y * width + x] ? 255 : 0;
  }
  const ihdr = new Uint8Array(13);
  const v = new DataView(ihdr.buffer);
  v.setUint32(0, width);
  v.setUint32(4, height);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // grayscale
  const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", await zlib(raw)), chunk("IEND", new Uint8Array(0))];
  const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0));
  let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; }
  return out;
}

/** {@link maskGrayPng} as a data URL. */
export async function maskGrayPngDataUrl(mask: Uint8Array, width: number, height: number): Promise<string> {
  const bytes = await maskGrayPng(mask, width, height);
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return "data:image/png;base64," + btoa(s);
}
