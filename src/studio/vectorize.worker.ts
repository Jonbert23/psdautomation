import { vectorize, type PixelData, type VectorizeOptions } from "@shared/vectorize";

/** Traces in the background so the editor never freezes on a big logo. */
self.onmessage = (e: MessageEvent<{ id: number; pixels: PixelData; opts: VectorizeOptions }>) => {
  const { id, pixels, opts } = e.data;
  try {
    (self as unknown as Worker).postMessage({ id, ok: true, art: vectorize(pixels, opts) });
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: (err as Error).message || String(err) });
  }
};
