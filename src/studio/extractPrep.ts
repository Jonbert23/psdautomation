import { extractCanvasSize, flattenImage, mainColours } from "@shared/flatten";
import type { CropRect } from "@shared/crop";
import { maskGrayPngDataUrl } from "@shared/photoMask";

/**
 * Prepares the crop for Generate › From a photo: cut from the full-size original, enlarged (or shrunk) so
 * its longest side is about 1600 px with high-quality smoothing, optionally flattened to its main colours (in a
 * worker), then encoded as PNG (JPEG only when the PNG is over the size cap). Also reads the crop's main colour,
 * used to fill parts that weren't cropped.
 */

export interface PreparedPart {
  dataUrl: string;
  /** The crop's most used colour, #rrggbb. */
  dominant: string;
  /** The crop's main colours, most used first (read from the crop as it is sent). */
  colours: { hex: string; share: number }[];
  width: number;
  height: number;
  /** Where the crop is drawn in the picture (a thin crop sits on white padding). */
  dx: number;
  dy: number;
  dw: number;
  dh: number;
}

type Colours = { hex: string; share: number }[];
type Reply = { id: number; ok: boolean; buf?: ArrayBuffer; dominant?: string; colours?: Colours; error?: string };
let worker: Worker | null = null;
let next = 1;
const pending = new Map<number, { resolve: (r: Reply) => void; reject: (e: Error) => void }>();

function getWorker(): Worker | null {
  if (worker) return worker;
  try {
    worker = new Worker(new URL("./flatten.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return null;
  }
  worker.onmessage = (e: MessageEvent<Reply>) => {
    const job = pending.get(e.data.id);
    if (!job) return;
    pending.delete(e.data.id);
    if (e.data.ok) job.resolve(e.data);
    else job.reject(new Error(e.data.error || "The photo couldn't be prepared."));
  };
  worker.onerror = (e) => {
    for (const job of pending.values()) job.reject(new Error(e.message || "The photo preparer stopped."));
    pending.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

/** Flattens (or only reads the main colour of) RGBA pixels in the worker, or here when no worker can start. */
function runPixels(data: ImageData, flatten: boolean): Promise<{ rgba?: Uint8ClampedArray; dominant: string; colours: Colours }> {
  const w = getWorker();
  if (!w) {
    if (!flatten) {
      const colours = mainColours(data.data);
      return Promise.resolve({ dominant: colours[0]?.hex ?? "#ffffff", colours });
    }
    const f = flattenImage(data.data, data.width, data.height);
    return Promise.resolve({ rgba: f.rgba, dominant: f.dominant, colours: [] });
  }
  const buf = data.data.slice().buffer;
  return new Promise<Reply>((resolve, reject) => {
    const id = next++;
    pending.set(id, { resolve, reject });
    w.postMessage({ id, buf, w: data.width, h: data.height, flatten }, [buf]);
  }).then((r) => ({ rgba: r.buf ? new Uint8ClampedArray(r.buf) : undefined, dominant: r.dominant ?? "#ffffff", colours: r.colours ?? [] }));
}

/** A decoded picture, kept while the same original is used. */
let cached: { src: string; img: Promise<HTMLImageElement> } | null = null;
export function decoded(src: string): Promise<HTMLImageElement> {
  if (cached?.src === src) return cached.img;
  const img = new Image();
  img.src = src;
  const p = img.decode().then(() => img);
  cached = { src, img: p };
  p.catch(() => {
    if (cached?.src === src) cached = null;
  });
  return p;
}

export async function preparePart(src: string, crop: CropRect, flatten: boolean, maxChars: number): Promise<PreparedPart> {
  const img = await decoded(src);
  let side = 1600;
  for (let round = 0; round < 4; round++) {
    const { width, height, dx, dy, dw, dh } = extractCanvasSize(crop.w, crop.h, side);
    const c = document.createElement("canvas");
    c.width = width;
    c.height = height;
    const ctx = c.getContext("2d", { willReadFrequently: true })!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, dx, dy, dw, dh);
    // The main colour is read from the crop itself (not the white padding of a thin crop).
    const inner = ctx.getImageData(dx, dy, dw, dh);
    const out = await runPixels(flatten ? ctx.getImageData(0, 0, width, height) : inner, flatten);
    if (out.rgba) ctx.putImageData(new ImageData(new Uint8ClampedArray(out.rgba), width, height), 0, 0);
    const png = c.toDataURL("image/png");
    const done = (dataUrl: string): PreparedPart => ({ dataUrl, dominant: out.dominant, colours: out.colours, width, height, dx, dy, dw, dh });
    if (png.length <= maxChars) return done(png);
    for (const q of [0.92, 0.85]) {
      const jpg = c.toDataURL("image/jpeg", q);
      if (jpg.length <= maxChars) return done(jpg);
    }
    side = Math.round(side * 0.8);
  }
  throw new Error("too big");
}

/** The text-and-logo mask as a grayscale PNG data URL (pure black and white, the size of the picture sent). */
export function maskPng(mask: Uint8Array, width: number, height: number): Promise<string> {
  return maskGrayPngDataUrl(mask, width, height);
}

/** A small picture of the crop as it is in the photo (for the photo row while the real one is being made). */
export async function cropThumb(src: string, crop: CropRect, side = 96): Promise<string> {
  const img = await decoded(src);
  const k = side / Math.max(crop.w, crop.h);
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(crop.w * k));
  c.height = Math.max(1, Math.round(crop.h * k));
  const ctx = c.getContext("2d")!;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.85);
}
