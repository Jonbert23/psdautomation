import { traceSize, vectorize, type PixelData, type VectorArt, type VectorDetail, type VectorizeOptions } from "@shared/vectorize";
import { loadImage } from "./images";

/**
 * The picture's pixels at the size the tracer works best at. Big pictures are reduced; small,
 * low-quality ones are first enlarged (up to 4×, in smooth 2× steps), which turns their blocky
 * pixel edges into soft gradients that trace into smooth curves instead of stair-steps.
 */
export async function loadPixels(dataUrl: string, detail: VectorDetail): Promise<PixelData & { hasTransparency: boolean; upscaled: number }> {
  const img = await loadImage(dataUrl);
  const max = traceSize(detail);
  const longest = Math.max(img.naturalWidth, img.naturalHeight);
  const k = Math.min(4, max / longest);
  const width = Math.max(1, Math.round(img.naturalWidth * k));
  const height = Math.max(1, Math.round(img.naturalHeight * k));
  let source: CanvasImageSource = img;
  let sw = img.naturalWidth;
  let sh = img.naturalHeight;
  // Enlarge in 2× steps: one big jump with smoothing still leaves soft blocks.
  while (sw * 2 < width) {
    const step = document.createElement("canvas");
    step.width = sw * 2;
    step.height = sh * 2;
    const sctx = step.getContext("2d")!;
    sctx.imageSmoothingEnabled = true;
    sctx.imageSmoothingQuality = "high";
    sctx.drawImage(source, 0, 0, step.width, step.height);
    source = step;
    sw = step.width;
    sh = step.height;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  let hasTransparency = false;
  for (let i = 3; i < data.length; i += 4 * 7) {
    if (data[i] < 200) {
      hasTransparency = true;
      break;
    }
  }
  return { width, height, data, hasTransparency, upscaled: k > 1 ? Math.round(k * 10) / 10 : 1 };
}

let worker: Worker | null | undefined;
let nextId = 1;
interface Job {
  resolve: (a: VectorArt) => void;
  reject: (e: Error) => void;
  pixels: PixelData;
  opts: VectorizeOptions;
}
const waiting = new Map<number, Job>();

function traceHere(job: Pick<Job, "resolve" | "reject" | "pixels" | "opts">) {
  setTimeout(() => {
    try {
      job.resolve(vectorize(job.pixels, job.opts));
    } catch (e) {
      job.reject(e as Error);
    }
  }, 0);
}

function getWorker(): Worker | null {
  if (worker !== undefined) return worker;
  try {
    worker = new Worker(new URL("./vectorize.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (e: MessageEvent<{ id: number; ok: boolean; art?: VectorArt; error?: string }>) => {
      const job = waiting.get(e.data.id);
      if (!job) return;
      waiting.delete(e.data.id);
      if (e.data.ok) job.resolve(e.data.art!);
      else job.reject(new Error(e.data.error));
    };
    worker.onerror = () => {
      // The background tracer could not start or crashed: finish the waiting jobs here instead.
      worker = null;
      for (const job of waiting.values()) traceHere(job);
      waiting.clear();
    };
  } catch {
    worker = null;
  }
  return worker;
}

export function traceImage(pixels: PixelData, opts: VectorizeOptions): Promise<VectorArt> {
  const w = getWorker();
  // No worker (very old runtime): trace here; slower, but it still works.
  if (!w) return new Promise((resolve, reject) => traceHere({ resolve, reject, pixels, opts }));
  const id = nextId++;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject, pixels, opts });
    // A copy, so the caller can trace the same pixels again with other settings.
    w.postMessage({ id, pixels: { width: pixels.width, height: pixels.height, data: pixels.data.slice() }, opts });
  });
}
