import type { FieldValues, PartDesign } from "@shared/design";
import { clipBases } from "@shared/layerOps";
import { renderArtwork } from "@shared/render";
// Registers the bundled fonts in this page, so lettering drawn here can use any of them.
import "../fonts";

/**
 * Draws a thumbnail's artwork in background workers and its lettering in the page (the jersey fonts are loaded
 * there). The layers are split at the first text layer, never inside a clipping group, so the stacking order holds:
 * the worker draws everything below the split, the page draws the rest on top. Without workers it all draws here.
 */

interface Waiting {
  resolve: (b: ImageBitmap) => void;
  reject: (e: Error) => void;
}

let pool: Worker[] | null = null;
let turn = 0;
let nextId = 0;
const waiting = new Map<number, Waiting>();

function workers(): Worker[] {
  if (pool) return pool;
  pool = [];
  if (typeof Worker === "undefined" || typeof OffscreenCanvas === "undefined") return pool;
  const count = Math.max(1, Math.min(3, (navigator.hardwareConcurrency || 2) - 1));
  try {
    for (let i = 0; i < count; i++) {
      const w = new Worker(new URL("../thumb.worker.ts", import.meta.url), { type: "module" });
      w.onmessage = (e: MessageEvent<{ id: number; ok: boolean; bitmap?: ImageBitmap; error?: string }>) => {
        const job = waiting.get(e.data.id);
        if (!job) return;
        waiting.delete(e.data.id);
        if (e.data.ok && e.data.bitmap) job.resolve(e.data.bitmap);
        else job.reject(new Error(e.data.error || "thumbnail worker failed"));
      };
      pool.push(w);
    }
  } catch {
    pool = [];
  }
  return pool;
}

/** Where the page takes over: the first text layer, moved back to the start of its clipping group. */
export function splitAtLettering(part: PartDesign): number {
  const layers = part.layers;
  let k = layers.findIndex((l) => l.kind === "text");
  if (k < 0) return layers.length;
  const bases = clipBases(layers);
  if (bases[k] >= 0) k = bases[k];
  return k;
}

function inWorker(part: PartDesign, w: number, h: number, dpr: number, values: FieldValues): Promise<ImageBitmap> | null {
  const list = workers();
  if (!list.length) return null;
  const id = ++nextId;
  return new Promise<ImageBitmap>((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    try {
      list[turn++ % list.length].postMessage({ id, part, w, h, dpr, values });
    } catch (err) {
      waiting.delete(id);
      reject(err as Error);
    }
  });
}

/** Draws one side of a template into a new canvas, `w` × `h` at `dpr`. */
export async function drawPart(part: PartDesign, w: number, h: number, dpr: number, values: FieldValues): Promise<HTMLCanvasElement> {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const k = splitAtLettering(part);
  const below: PartDesign = { ...part, layers: part.layers.slice(0, k) };
  const above: PartDesign = { background: null, layers: part.layers.slice(k), groups: part.groups };
  let bitmap: ImageBitmap | null = null;
  const pending = inWorker(below, w, h, dpr, values);
  if (pending) {
    try {
      bitmap = await pending;
    } catch {
      bitmap = null;
    }
  }
  const ctx = canvas.getContext("2d")!;
  if (bitmap) {
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    if (above.layers.length) {
      ctx.save();
      ctx.scale(dpr, dpr);
      renderArtwork(ctx, above, { w, h }, { w, h }, values, () => undefined);
      ctx.restore();
    }
  } else {
    ctx.scale(dpr, dpr);
    renderArtwork(ctx, part, { w, h }, { w, h }, values, () => undefined);
  }
  return canvas;
}
