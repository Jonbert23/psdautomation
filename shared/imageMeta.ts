/**
 * Byte-level helpers for exact sizing: read a PNG/JPEG/PSD header back, and write DPI metadata.
 * Pure functions over Uint8Array so they run in Node (main process, tests) and the browser.
 */

export interface ImageInfo {
  format: "png" | "jpg" | "psd";
  width: number;
  height: number;
  /** null when the file carries no resolution. */
  dpi: number | null;
}

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const INCH_PER_METRE = 0.0254;

function u32(b: Uint8Array, o: number): number {
  return ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3]) >>> 0;
}
function u16(b: Uint8Array, o: number): number {
  return (b[o] << 8) | b[o + 1];
}
function put32(b: Uint8Array, o: number, v: number) {
  b[o] = (v >>> 24) & 255;
  b[o + 1] = (v >>> 16) & 255;
  b[o + 2] = (v >>> 8) & 255;
  b[o + 3] = v & 255;
}

let crcTable: Uint32Array | null = null;
export function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) c = crcTable[(c ^ bytes[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

const PNG_SIG = [137, 80, 78, 71, 13, 10, 26, 10];
export function isPng(b: Uint8Array): boolean {
  return PNG_SIG.every((v, i) => b[i] === v);
}

function pngChunks(b: Uint8Array): { type: string; start: number; length: number }[] {
  const out: { type: string; start: number; length: number }[] = [];
  let o = 8;
  while (o + 8 <= b.length) {
    const length = u32(b, o);
    const type = String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]);
    out.push({ type, start: o, length });
    o += 12 + length;
    if (type === "IEND") break;
  }
  return out;
}

export function pngDpi(b: Uint8Array): number | null {
  const phys = pngChunks(b).find((c) => c.type === "pHYs");
  if (!phys || b[phys.start + 16] !== 1) return null;
  const ppm = u32(b, phys.start + 8);
  return ppm > 0 ? Math.round(ppm * INCH_PER_METRE * 10) / 10 : null;
}

/** Returns a copy of the PNG with a pHYs chunk saying `dpi` (any old pHYs is replaced). */
export function withPngDpi(b: Uint8Array, dpi: number): Uint8Array {
  if (!isPng(b)) throw new Error("Not a PNG file.");
  const ppm = Math.round(dpi / INCH_PER_METRE);
  const chunk = new Uint8Array(21);
  put32(chunk, 0, 9);
  chunk.set([112, 72, 89, 115], 4); // "pHYs"
  put32(chunk, 8, ppm);
  put32(chunk, 12, ppm);
  chunk[16] = 1; // unit: metre
  put32(chunk, 17, crc32(chunk.subarray(4, 17)));

  const chunks = pngChunks(b);
  const ihdr = chunks[0];
  if (!ihdr || ihdr.type !== "IHDR") throw new Error("PNG has no IHDR chunk.");
  const parts: Uint8Array[] = [b.subarray(0, ihdr.start + 12 + ihdr.length), chunk];
  for (const c of chunks.slice(1)) {
    if (c.type === "pHYs") continue;
    parts.push(b.subarray(c.start, c.start + 12 + c.length));
  }
  const total = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(total);
  let o = 0;
  for (const p of parts) {
    out.set(p, o);
    o += p.length;
  }
  return out;
}

/** Sets the JFIF APP0 density to `dpi` (inserting an APP0 segment when the file has none). */
export function withJpegDpi(b: Uint8Array, dpi: number): Uint8Array {
  if (b[0] !== 0xff || b[1] !== 0xd8) throw new Error("Not a JPEG file.");
  const d = Math.max(1, Math.min(65535, Math.round(dpi)));
  const isJfif = b[2] === 0xff && b[3] === 0xe0 && String.fromCharCode(b[6], b[7], b[8], b[9]) === "JFIF";
  if (isJfif) {
    const out = b.slice();
    out[13] = 1; // dots per inch
    out[14] = d >> 8;
    out[15] = d & 255;
    out[16] = d >> 8;
    out[17] = d & 255;
    return out;
  }
  const app0 = new Uint8Array([0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1, 1, 1, d >> 8, d & 255, d >> 8, d & 255, 0, 0]);
  const out = new Uint8Array(b.length + app0.length);
  out.set(b.subarray(0, 2), 0);
  out.set(app0, 2);
  out.set(b.subarray(2), 2 + app0.length);
  return out;
}

function jpegInfo(b: Uint8Array): ImageInfo {
  let dpi: number | null = null;
  let o = 2;
  while (o + 4 <= b.length) {
    if (b[o] !== 0xff) {
      o++;
      continue;
    }
    const marker = b[o + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      o += 2;
      continue;
    }
    const len = u16(b, o + 2);
    if (marker === 0xe0 && String.fromCharCode(b[o + 4], b[o + 5], b[o + 6], b[o + 7]) === "JFIF") {
      const units = b[o + 11];
      const x = u16(b, o + 12);
      if (units === 1) dpi = x;
      else if (units === 2) dpi = Math.round(x * 2.54 * 100) / 100;
    }
    const isSof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isSof) return { format: "jpg", height: u16(b, o + 5), width: u16(b, o + 7), dpi };
    o += 2 + len;
  }
  throw new Error("JPEG has no frame header.");
}

function psdInfo(b: Uint8Array): ImageInfo {
  const height = u32(b, 14);
  const width = u32(b, 18);
  let o = 26;
  o += 4 + u32(b, o); // colour mode data
  const resEnd = o + 4 + u32(b, o);
  o += 4;
  let dpi: number | null = null;
  while (o + 12 <= resEnd) {
    if (String.fromCharCode(b[o], b[o + 1], b[o + 2], b[o + 3]) !== "8BIM") break;
    const id = u16(b, o + 4);
    const nameLen = b[o + 6];
    let p = o + 6 + ((nameLen + 2) & ~1);
    const size = u32(b, p);
    p += 4;
    if (id === 0x03ed) dpi = Math.round((u32(b, p) / 65536) * 100) / 100;
    o = p + ((size + 1) & ~1);
  }
  return { format: "psd", width, height, dpi };
}

export function readImageInfo(b: Uint8Array): ImageInfo {
  if (isPng(b)) {
    const ihdr = pngChunks(b)[0];
    if (!ihdr || ihdr.type !== "IHDR") throw new Error("PNG has no IHDR chunk.");
    return { format: "png", width: u32(b, ihdr.start + 8), height: u32(b, ihdr.start + 12), dpi: pngDpi(b) };
  }
  if (b[0] === 0xff && b[1] === 0xd8) return jpegInfo(b);
  if (String.fromCharCode(b[0], b[1], b[2], b[3]) === "8BPS") return psdInfo(b);
  throw new Error("Unknown image format.");
}

/**
 * Bounding box of pixels with alpha > 0: the area Photoshop's layer bounds report for a PNG preset.
 * `channels` is 4 for RGBA/BGRA; `alphaIndex` is where alpha sits in each pixel.
 */
export function alphaBounds(data: ArrayLike<number>, width: number, height: number, channels = 4, alphaIndex = 3): Rect | null {
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width * channels;
    for (let x = 0; x < width; x++) {
      if (data[row + x * channels + alphaIndex] > 0) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return null;
  return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
}

export interface SizeExpectation {
  width: number;
  height: number;
  dpi: number;
}

/** "" when the file matches, else a sentence for the run log. */
export function sizeMismatch(info: ImageInfo, expected: SizeExpectation): string {
  const problems: string[] = [];
  if (info.width !== expected.width || info.height !== expected.height) {
    problems.push(`${info.width} × ${info.height} px instead of ${expected.width} × ${expected.height} px`);
  }
  if (info.dpi === null || Math.abs(info.dpi - expected.dpi) > 0.5) {
    problems.push(`${info.dpi ?? "no"} DPI instead of ${expected.dpi} DPI`);
  }
  return problems.length ? `Size check failed (${info.format.toUpperCase()}): ${problems.join(", ")}.` : "";
}
