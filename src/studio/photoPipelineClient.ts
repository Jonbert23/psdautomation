import { runPhotoPipeline, type PipelineOut, type PipelineStep } from "./photoPipelineCore";

/**
 * Runs the "From a photo" clean-up (colour snap + Pen fit) on the redraw in a worker. The pictures are decoded here
 * (the worker has no <img>), both drawn at the size of the crop that was sent, so they line up with the mask.
 */

type Reply = { id: number; step?: PipelineStep; ok?: boolean; error?: string } & Partial<PipelineOut>;
let worker: Worker | null = null;
let next = 1;
const jobs = new Map<number, { resolve: (o: PipelineOut) => void; reject: (e: Error) => void; step: (s: PipelineStep) => void }>();

function getWorker(): Worker | null {
  if (worker) return worker;
  try {
    worker = new Worker(new URL("./photoPipeline.worker.ts", import.meta.url), { type: "module" });
  } catch {
    return null;
  }
  worker.onmessage = (e: MessageEvent<Reply>) => {
    const job = jobs.get(e.data.id);
    if (!job) return;
    if (e.data.step) return job.step(e.data.step);
    jobs.delete(e.data.id);
    if (e.data.ok) job.resolve(e.data as PipelineOut);
    else job.reject(new Error(e.data.error || "The shapes couldn't be drawn."));
  };
  worker.onerror = (e) => {
    for (const job of jobs.values()) job.reject(new Error(e.message || "The shape drawer stopped."));
    jobs.clear();
    worker?.terminate();
    worker = null;
  };
  return worker;
}

/** A picture's pixels drawn at exactly w × h. */
async function pixels(src: string, w: number, h: number): Promise<Uint8ClampedArray> {
  const img = new Image();
  img.src = src;
  await img.decode();
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);
  return ctx.getImageData(0, 0, w, h).data;
}

/**
 * The redraw as clean vector shapes in the photo's colours. `erased` is the photo with its text and logos erased;
 * without it the redraw's own colours are used.
 */
export async function cleanRedraw(
  o: { redraw: string; erased?: string; mask: Uint8Array; width: number; height: number; palette?: string[]; style?: "geometric" | "organic" | "mixed" },
  onStep: (s: PipelineStep) => void,
): Promise<PipelineOut> {
  const { width: w, height: h } = o;
  const shapes = await pixels(o.redraw, w, h);
  const photo = o.erased ? await pixels(o.erased, w, h) : new Uint8ClampedArray(shapes);
  const mask = o.mask.length === w * h ? new Uint8Array(o.mask) : new Uint8Array(w * h);
  const job = { w, h, photo: photo.buffer as ArrayBuffer, shapes: shapes.buffer as ArrayBuffer, mask: mask.buffer as ArrayBuffer, palette: o.palette, style: o.style, flat: !o.erased };
  const wk = getWorker();
  if (!wk) {
    // No worker: run here (the window waits a few seconds).
    await new Promise((r) => setTimeout(r, 0));
    return runPhotoPipeline(job, onStep);
  }
  return new Promise<PipelineOut>((resolve, reject) => {
    const id = next++;
    jobs.set(id, { resolve, reject, step: onStep });
    wk.postMessage({ id, ...job }, [job.photo, job.shapes, job.mask]);
  });
}
