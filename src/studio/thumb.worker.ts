import type { FieldValues, PartDesign } from "@shared/design";
import { renderArtwork } from "@shared/render";

/** Draws template artwork (no lettering: fonts live in the page) off the main thread, so lists scroll smoothly. */
self.onmessage = (e: MessageEvent<{ id: number; part: PartDesign; w: number; h: number; dpr: number; values: FieldValues }>) => {
  const { id, part, w, h, dpr, values } = e.data;
  try {
    const canvas = new OffscreenCanvas(Math.round(w * dpr), Math.round(h * dpr));
    const ctx = canvas.getContext("2d")!;
    ctx.scale(dpr, dpr);
    renderArtwork(ctx, part, { w, h }, { w, h }, values, () => undefined);
    const bitmap = canvas.transferToImageBitmap();
    (self as unknown as Worker).postMessage({ id, ok: true, bitmap }, [bitmap]);
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, ok: false, error: (err as Error).message || String(err) });
  }
};
